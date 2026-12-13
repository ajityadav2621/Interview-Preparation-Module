# 02 — Backend Implementation: Python (FastAPI) · Java (Spring) · Go

## 1. FastAPI production service for LLM streaming

```python
# app/main.py
import asyncio, json, time, uuid
from contextlib import asynccontextmanager
from fastapi import FastAPI, Depends, Request, HTTPException
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field
import httpx

class ChatIn(BaseModel):
    conversation_id: uuid.UUID
    message: str = Field(min_length=1, max_length=8000)

@asynccontextmanager
async def lifespan(app: FastAPI):
    app.state.http = httpx.AsyncClient(timeout=httpx.Timeout(connect=5, read=60, write=10, pool=5),
                                       limits=httpx.Limits(max_connections=200, max_keepalive_connections=50))
    yield
    await app.state.http.aclose()

app = FastAPI(lifespan=lifespan)

def sse(event: str, data) -> bytes:
    payload = data if isinstance(data, str) else json.dumps(data)
    return f"event: {event}\ndata: {payload}\n\n".encode()

@app.post("/v1/chat/stream")
async def chat_stream(body: ChatIn, request: Request, user=Depends(current_user)):
    await enforce_token_budget(user.tenant_id, estimate=4000)
    context = await retrieve(body.message, user)              # hybrid search, ACL-filtered
    prompt = build_prompt(body.message, context, await history(body.conversation_id))

    async def gen():
        started, first, out = time.perf_counter(), None, []
        yield sse("meta", {"traceId": request.state.trace_id})
        try:
            async for tok in llm_stream(request.app.state.http, prompt):
                if await request.is_disconnected():            # client stopped → stop paying
                    break
                first = first or time.perf_counter()
                out.append(tok)
                yield sse("token", json.dumps(tok))
            yield sse("citations", [c.ref for c in context])
            yield sse("done", {"ttft_ms": int(((first or started) - started) * 1000)})
        except ProviderRateLimited as e:
            yield sse("error", {"code": "RATE_LIMIT", "retryAfter": e.retry_after})
        finally:
            asyncio.create_task(persist_and_publish(body, "".join(out)))  # don't block stream
    return StreamingResponse(gen(), media_type="text/event-stream",
                             headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"})
```

**Points to call out:** shared pooled client (lifespan), granular timeouts, Pydantic validation, auth via `Depends`, budget check before work, disconnect detection, structured events, persistence off the hot path, never block the event loop (CPU work → `run_in_threadpool` / process pool).

### Resilient LLM call with retries + fallback
```python
from tenacity import retry, stop_after_attempt, wait_random_exponential, retry_if_exception_type

RETRYABLE = (httpx.ConnectError, httpx.ReadTimeout, ProviderRateLimited, ProviderOverloaded)

@retry(retry=retry_if_exception_type(RETRYABLE), wait=wait_random_exponential(min=0.5, max=8),
       stop=stop_after_attempt(3), reraise=True)
async def call_model(client, model, messages): ...

async def complete_with_fallback(messages):
    for model in ("primary-large", "secondary-provider-large", "small-fast"):
        if breaker[model].is_open: continue
        try:
            return await call_model(client, model, messages)
        except RETRYABLE as e:
            breaker[model].record_failure(); last = e
    raise ServiceDegraded() from last
```
Note: retry only *before the first token is streamed*; once tokens reached the user, a retry must restart the message visibly.

### Python backend structure
```
app/
  api/ (routers, schemas)      domain/ (pure logic)      services/ (orchestration)
  adapters/ (llm, vectorstore, db, cache — interfaces + impls)
  core/ (config via pydantic-settings, logging, telemetry, security)
  workers/ (Celery/Arq/Dramatiq consumers)   tests/ (unit, integration w/ testcontainers, evals)
```
Run: `uvicorn`/`gunicorn -k uvicorn.workers.UvicornWorker -w <cores>`; async DB via SQLAlchemy 2.0 async + asyncpg; migrations with Alembic.

## 2. Java / Spring Boot for core services & gateways
- **Spring MVC + virtual threads** (`spring.threads.virtual.enabled=true`) → blocking style, high concurrency. Or **WebFlux** (Reactor) for end-to-end reactive streaming.
- **Spring AI**: `ChatClient` abstraction across providers, advisors (RAG, memory), vector store abstraction, structured output.
- **Resilience4j**: `@CircuitBreaker`, `@Retry`, `@RateLimiter`, `@Bulkhead`, `@TimeLimiter`.
- **Data:** Spring Data JPA (watch N+1, use fetch joins/entity graphs), jOOQ for complex SQL, Flyway migrations.
- **Messaging:** Spring Kafka (`@KafkaListener`, manual ack, DLT), transactional outbox.
- **Observability:** Micrometer + OpenTelemetry, Actuator health/readiness.
- **Testing:** JUnit 5, Mockito, Testcontainers (Postgres, Kafka, Redis), WireMock for LLM APIs, ArchUnit for layering rules.

```java
@Service
class ChatService {
  private final ChatClient chat;
  ChatService(ChatClient.Builder b, VectorStore store) {
    this.chat = b.defaultAdvisors(QuestionAnswerAdvisor.builder(store)
                 .searchRequest(SearchRequest.builder().topK(6).build()).build()).build();
  }
  @CircuitBreaker(name = "llm", fallbackMethod = "degraded")
  public Flux<String> stream(String q, String tenant) {
    return chat.prompt().user(q)
        .advisors(a -> a.param(QuestionAnswerAdvisor.FILTER_EXPRESSION, "tenant == '" + tenant + "'"))
        .stream().content();
  }
  Flux<String> degraded(String q, String tenant, Throwable t) {
    return Flux.just("The assistant is temporarily degraded. Please retry shortly.");
  }
}
```
(Build filter expressions with the API's builder, not string concat, in real code — injection.)

## 3. Go for gateways / high-concurrency proxies
```go
func streamHandler(w http.ResponseWriter, r *http.Request) {
    ctx, cancel := context.WithTimeout(r.Context(), 90*time.Second)  // client disconnect cancels too
    defer cancel()
    flusher, ok := w.(http.Flusher)
    if !ok { http.Error(w, "streaming unsupported", 500); return }
    w.Header().Set("Content-Type", "text/event-stream")
    w.Header().Set("Cache-Control", "no-cache")
    tokens, errc := llm.Stream(ctx, buildPrompt(r))
    for {
        select {
        case t, ok := <-tokens:
            if !ok { fmt.Fprint(w, "event: done\ndata: {}\n\n"); flusher.Flush(); return }
            fmt.Fprintf(w, "event: token\ndata: %q\n\n", t); flusher.Flush()
        case err := <-errc:
            fmt.Fprintf(w, "event: error\ndata: %q\n\n", err.Error()); flusher.Flush(); return
        case <-ctx.Done():
            return
        }
    }
}
```

## 4. Cross-cutting backend standards (what you enforce as lead)
- Config via env + typed settings; secrets from vault; 12-factor.
- Structured logging (JSON) with `traceId`, `tenantId`, never full prompts with PII in prod logs (or redact + sample).
- Health: liveness (process alive) vs readiness (can serve — DB, cache reachable; *don't* include LLM provider in readiness or one provider blip takes all pods out).
- Timeouts on every outbound call; connection pools sized from Little's Law (`concurrency = throughput × latency`).
- Input validation at the edge; authorization in the service layer (resource-level).
- Testing pyramid: many unit, some integration (Testcontainers), few e2e, plus LLM eval suite.

## 5. Interview questions
1. Your FastAPI service's p99 jumps when someone uploads a big PDF. Why? (CPU-bound parsing on event loop.) Fix?
2. How do you size the DB connection pool for 200 RPS at 20 ms average query time? (Little: 4 concurrent + headroom ≈ 10–20.)
3. When do you pick WebFlux vs MVC + virtual threads?
4. How do you test code that calls an LLM deterministically?
5. Should readiness probes check the LLM provider? Why not?

---

## 6. Deep Flows (how each framework processes a request)

### 6.1 FastAPI / ASGI request flow
```mermaid
flowchart LR
  G[Gunicorn master] --> W[Uvicorn worker process<br/>one event loop each]
  W --> ASGI[ASGI app call scope, receive, send]
  ASGI --> MW[Starlette middleware stack<br/>CORS, GZip, auth, tracing]
  MW --> RT[Router → endpoint]
  RT --> DEP[Dependency injection graph<br/>Depends: db session, current_user, settings]
  DEP --> PYD[Pydantic validates body/query → models]
  PYD --> EP{async def or def?}
  EP -- async def --> LOOP[Runs on event loop<br/>MUST not block]
  EP -- def --> TP[Runs in threadpool]
  LOOP --> RESP[Return model → serialize<br/>or StreamingResponse async generator]
  TP --> RESP
  RESP --> SEND[send http.response.body chunks]
  SEND --> DEPX[Dependency teardown: yield-cleanups close DB session]
```
Key: blocking calls (requests, heavy CPU, sync DB driver) inside `async def` freeze **every** request on that worker.

### 6.2 Spring Boot (MVC) request flow
```mermaid
flowchart LR
  T[Tomcat connector thread / virtual thread] --> F[Servlet filters<br/>Spring Security chain, tracing]
  F --> DS[DispatcherServlet]
  DS --> HM[HandlerMapping → @RestController method]
  HM --> HA[HandlerAdapter: argument resolvers, @Valid → MethodArgumentNotValidException]
  HA --> PX[AOP proxy: @Transactional, @Cacheable, @Retry]
  PX --> SVC[Service bean]
  SVC --> JPA[Repository → Hibernate → HikariCP connection]
  SVC --> PX
  PX --> CONV[HttpMessageConverter: Jackson → JSON]
  CONV --> ADV["@ControllerAdvice for exceptions"]
```
`@Transactional` works through the **proxy**: calling another `@Transactional` method on `this` bypasses the proxy → no new transaction (self-invocation pitfall).

### 6.3 Spring WebFlux (reactive) flow
Netty event loop → `WebFilter` chain → `RouterFunction`/controller returns `Mono`/`Flux` (a **recipe**, nothing runs yet) → framework **subscribes** → operators execute as data arrives → backpressure via `request(n)` → `Flux<ServerSentEvent>` written as chunks. Never call blocking code on the event loop; use `Schedulers.boundedElastic()` if unavoidable.

### 6.4 Go net/http flow
Listener accepts → **one goroutine per connection** → `ServeMux` route → middleware chain (`func(http.Handler) http.Handler`) → handler with `r.Context()` (cancelled on client disconnect) → write + `Flush()` for streaming.
