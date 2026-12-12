# 02 — Programming & Language Basics (Java · Python · TypeScript · Go)

> The JD says "Expert-level in Python, Java, or Go" + "Expert in TypeScript". At lead level you'll be asked *comparative* questions: "Why Python for the AI service but Java/Go for the gateway?" Know each language's runtime model, not just syntax.

---

## 1. Core concepts that transfer across all languages

### 1.1 Types
- **Static vs dynamic:** Java/Go/TS (compile-time) vs Python/JS (runtime). Python type hints + mypy/pyright give you static checks without runtime enforcement; Pydantic enforces at runtime.
- **Strong vs weak:** Python is strong-dynamic (`"1" + 1` errors); JS is weak (`"1" + 1 = "11"`).
- **Nominal vs structural:** Java is nominal (`implements`); TS and Go are structural (if it has the shape, it fits).
- **Value vs reference:** Java primitives vs objects; Go structs are values (copy) unless pointer; Python everything is a reference to an object (mutability matters).

### 1.2 OOP — four pillars + what seniors say about them
| Pillar | Meaning | Senior nuance |
|---|---|---|
| Encapsulation | Hide state behind behavior | Immutability is the strongest encapsulation |
| Abstraction | Expose what, hide how | Interfaces at module boundaries (e.g., `LLMProvider`) |
| Inheritance | Reuse via is-a | Prefer composition; deep hierarchies rot |
| Polymorphism | One interface, many impls | Strategy pattern for swapping OpenAI/Anthropic/local models |

### 1.3 SOLID (with an AI-app example each)
- **S**RP: `PromptBuilder` builds prompts; it doesn't call the model or log metrics.
- **O**CP: Add a new vector store by implementing `VectorStore`, not by editing an `if/else` chain.
- **L**SP: Every `LLMProvider.stream()` must honor cancellation and the same error contract.
- **I**SP: `Embedder` and `ChatModel` are separate interfaces; not every model does both.
- **D**IP: Services depend on `Retriever` interface; DI container injects `PgVectorRetriever` or `PineconeRetriever`.

### 1.4 Design patterns you'll be asked about (and where they show up in AI apps)
| Pattern | AI/full-stack usage |
|---|---|
| Strategy | Model routing (cheap model vs strong model) |
| Adapter | Wrapping each vendor SDK behind one interface |
| Factory / Abstract factory | Creating retrievers/agents from config |
| Chain of Responsibility | Middleware, guardrail pipelines (PII filter → injection detector → policy) |
| Decorator | Retry/caching/tracing wrapper around LLM client |
| Observer / Pub-Sub | Streaming tokens to subscribers, event bus |
| Template method | Base agent loop with overridable `plan()`/`act()` |
| Builder | Prompt construction, complex request objects |
| Circuit breaker | Failing over from provider A to provider B |
| Saga | Multi-step workflows with compensations |
| CQRS | Separate write (ingest docs) and read (query) paths |

### 1.5 Complexity analysis (Big-O)
- O(1) < O(log n) < O(n) < O(n log n) < O(n²) < O(2ⁿ) < O(n!)
- **Rule of thumb for 1 second in Java (~10⁸ simple ops):**

| n | Max acceptable complexity |
|---|---|
| ≤ 10–12 | O(n!) |
| ≤ 20–25 | O(2ⁿ), O(2ⁿ·n) bitmask DP |
| ≤ 100–500 | O(n³) |
| ≤ 5,000 | O(n²) |
| ≤ 10⁶ | O(n log n) |
| ≤ 10⁸ | O(n) |
| > 10⁹ | O(log n) / O(1) / math |

- **Amortized:** ArrayList append is O(1) amortized (doubling).
- **Space** counts recursion stack.

### 1.6 Error handling philosophy
- Fail fast at boundaries (validate inputs), recover at the top (central exception handler).
- Distinguish **retryable** (timeouts, 429, 503) from **non-retryable** (400, 401, validation). This one distinction drives your whole LLM resilience strategy.
- Never swallow exceptions; attach context (request id, tenant, model).

---

## 2. Java essentials (lead level)

- **JVM:** source → bytecode → class loading → interpreter → JIT (C1/C2) → native. Warmup matters for benchmarks.
- **Memory:** heap (young/old), metaspace, thread stacks. GC: G1 (default), ZGC (sub-ms pauses).
- **Collections:**
  - `ArrayList` (array, O(1) get), `LinkedList` (rarely right), `ArrayDeque` (stack + queue — use this, not `Stack`), `HashMap` (array of buckets → treeified at 8 collisions, O(1) avg), `TreeMap` (red-black, O(log n), `floorKey/ceilingKey`), `PriorityQueue` (binary heap), `LinkedHashMap` (LRU via `accessOrder=true` + `removeEldestEntry`).
  - `ConcurrentHashMap` (CAS + per-bin locking), `CopyOnWriteArrayList` (read-heavy).
- **equals/hashCode contract:** equal objects ⇒ equal hash. Records generate both.
- **Concurrency:** `ExecutorService`, `CompletableFuture` (compose async), `virtual threads` (Java 21: `Executors.newVirtualThreadPerTaskExecutor()`), `synchronized` vs `ReentrantLock`, `volatile` (visibility not atomicity), `AtomicInteger`, happens-before.
- **Modern Java:** records, sealed interfaces, pattern matching for `switch`, text blocks, `var`, streams.
- **Spring Boot:** IoC/DI, auto-config, `@Transactional` proxies (self-invocation pitfall), WebFlux for reactive streaming (`Flux<ServerSentEvent<String>>`), Spring AI for LLM integration.

```java
// Streaming LLM tokens with Spring WebFlux (SSE)
@GetMapping(value = "/chat/stream", produces = MediaType.TEXT_EVENT_STREAM_VALUE)
public Flux<ServerSentEvent<String>> stream(@RequestParam String q) {
    return llmClient.streamTokens(q)                // Flux<String>
        .map(tok -> ServerSentEvent.builder(tok).event("token").build())
        .concatWith(Flux.just(ServerSentEvent.builder("[DONE]").event("done").build()))
        .timeout(Duration.ofSeconds(60));
}
```

---

## 3. Python essentials (the AI language)

- **Data model:** everything is an object; `__dunder__` methods; mutable defaults bug (`def f(x=[])`).
- **Iterators/generators:** `yield` → lazy pipelines (perfect for streaming tokens and chunking huge docs).
- **Decorators:** wrap functions (retry, timing, caching). `functools.lru_cache`, `functools.wraps`.
- **Context managers:** `with` for resources; `async with` for async clients.
- **asyncio:** event loop, `async def`/`await`, `asyncio.gather` (fan-out embeddings), `asyncio.Semaphore` (concurrency limit to respect rate limits), `asyncio.timeout`.
- **Typing:** `TypedDict`, `Protocol` (structural interfaces), generics; **Pydantic v2** for validation & structured LLM outputs.
- **Packaging:** `uv`/`poetry`, `pyproject.toml`, lock files, virtual envs.
- **FastAPI:** ASGI (Starlette + Pydantic), dependency injection via `Depends`, `StreamingResponse` / `EventSourceResponse`, background tasks.

```python
# Async fan-out with a concurrency cap — very common interview snippet
import asyncio, httpx

async def embed_all(texts: list[str], max_conc: int = 8) -> list[list[float]]:
    sem = asyncio.Semaphore(max_conc)
    async with httpx.AsyncClient(timeout=30) as client:
        async def one(t: str):
            async with sem:
                r = await client.post(EMBED_URL, json={"input": t})
                r.raise_for_status()
                return r.json()["embedding"]
        return await asyncio.gather(*(one(t) for t in texts))
```

---

## 4. TypeScript essentials (the frontend language)

- **Type system:** `type` vs `interface`, unions, intersections, literal types, discriminated unions (perfect for streaming events: `{type:"token"} | {type:"tool_call"} | {type:"done"}`), generics, `keyof`, mapped types, conditional types, `infer`, utility types (`Partial`, `Pick`, `Omit`, `Record`, `ReturnType`, `Awaited`).
- **`unknown` over `any`**; narrow with type guards; validate external data with **Zod** (runtime) and infer TS type from schema.
- **Strict mode** (`strict: true`, `noUncheckedIndexedAccess`).
- **JS runtime:** single-threaded event loop; microtasks (Promises) run before macrotasks (setTimeout); closures; `this` binding; prototype chain.

```ts
type StreamEvent =
  | { type: "token"; text: string }
  | { type: "tool_call"; name: string; args: unknown }
  | { type: "error"; message: string }
  | { type: "done"; usage: { input: number; output: number } };

function handle(e: StreamEvent) {
  switch (e.type) {
    case "token": return append(e.text);
    case "tool_call": return showTool(e.name);
    case "error": return toast(e.message);
    case "done": return finalize(e.usage);
    default: const _exhaustive: never = e; // compile error if a case is missed
  }
}
```

---

## 5. Go essentials (often used for gateways/infra)
- Goroutines (~2 KB stacks), channels, `select`, `context.Context` for cancellation/deadlines (propagate everywhere!), `sync.WaitGroup`, `errgroup`.
- Interfaces are implicit; errors are values (`if err != nil`).
- Great for: API gateways, proxies, high-concurrency streaming fan-out, CLIs, K8s operators.

---

## 6. Language choice — a lead-level answer
> "For the **AI service layer** I'd use **Python** because the ecosystem (LangChain, LlamaIndex, PyTorch, HF, evaluation tools) lives there and iteration speed matters. For the **edge/gateway and core business services** I'd use **Java (Spring Boot + virtual threads)** or **Go**, because of stronger typing, mature observability, predictable performance and our team's existing skills. The contract between them is an **OpenAPI/gRPC spec** so each side evolves independently. The **frontend** is **Next.js + TypeScript** with types generated from that same spec, so a breaking API change fails the frontend build, not production."

---

## 7. Self-check
1. Why is `ArrayDeque` preferred over `Stack` and `LinkedList` in Java?
2. How do you limit concurrency to 10 parallel LLM calls in Python, Java, and TS?
3. What is a discriminated union and why is it perfect for an LLM stream protocol?
4. Explain `@Transactional` self-invocation pitfall.
5. Given n = 2·10⁵, what complexities are acceptable?
