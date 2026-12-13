# 02 — Backend Fundamentals: The Life of a Request

> Every backend question is a zoom-in on some part of this journey.

---

## 1. The journey

```mermaid
flowchart LR
  C["Client"] --> DNS["DNS"]
  DNS --> CDN["CDN / WAF<br/>cache, DDoS, TLS"]
  CDN --> LB["Load balancer<br/>L4 / L7"]
  LB --> GW["API gateway<br/>auth, rate limit, routing"]
  GW --> APP["App instance<br/>(stateless)"]
  APP --> CA["Cache<br/>Redis"]
  APP --> DB[("Database")]
  APP --> MQ[["Queue / Kafka"]]
  MQ --> WK["Workers<br/>async jobs"]
```

## 2. Inside one app instance

```mermaid
flowchart TB
  IN["HTTP request arrives on socket"] --> TH["Assigned to a thread / goroutine / event-loop tick"]
  TH --> MW["Middleware / filters<br/>logging, tracing, auth, CORS"]
  MW --> RT["Router -> controller / handler"]
  RT --> VAL["Validate + deserialise input"]
  VAL --> SVC["Service layer<br/>business rules, transaction boundary"]
  SVC --> REPO["Repository / data access"]
  REPO --> POOL["Connection pool"]
  POOL --> DBX[("DB")]
  SVC --> RESP["Map to response DTO"]
  RESP --> OUT["Serialise JSON + status code"]
```

**Layered architecture (works in any language)**

| Layer | Responsibility | Must NOT |
|---|---|---|
| Controller / handler | HTTP in/out, validation, status codes | Contain business rules |
| Service / use case | Business logic, transactions, orchestration | Know about HTTP |
| Repository | Persistence | Contain business rules |
| Domain model | Entities, invariants | Depend on frameworks |

Clean / hexagonal architecture is the same idea with ports (interfaces) and adapters (implementations) so the domain doesn't depend on infrastructure.

---

## 3. The same endpoint in three languages

**Java (Spring Boot)**
```java
@RestController
@RequestMapping("/api/orders")
class OrderController {
  private final OrderService service;
  OrderController(OrderService service) { this.service = service; }

  @PostMapping
  ResponseEntity<OrderDto> create(@Valid @RequestBody CreateOrder req,
                                  @RequestHeader("Idempotency-Key") String key) {
    OrderDto created = service.create(req, key);
    return ResponseEntity.status(HttpStatus.CREATED).body(created);
  }
}
```

**Go**
```go
func (h *Handler) CreateOrder(w http.ResponseWriter, r *http.Request) {
    var req CreateOrder
    if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
        http.Error(w, "invalid body", http.StatusBadRequest)
        return
    }
    order, err := h.svc.Create(r.Context(), req, r.Header.Get("Idempotency-Key"))
    if err != nil {
        writeError(w, err)
        return
    }
    w.Header().Set("Content-Type", "application/json")
    w.WriteHeader(http.StatusCreated)
    json.NewEncoder(w).Encode(order)
}
```

**TypeScript (Fastify + Zod)**
```ts
const CreateOrder = z.object({ productId: z.string(), qty: z.number().int().positive() });

app.post("/api/orders", async (req, reply) => {
  const body = CreateOrder.parse(req.body);
  const key = req.headers["idempotency-key"] as string;
  const order = await orderService.create(body, key);
  return reply.code(201).send(order);
});
```

Notice the same shape: **parse → validate → call service → map errors → respond**.

---

## 4. Numbers every backend engineer should know (approx.)

| Operation | Time |
|---|---|
| L1 cache / main memory reference | ~1 ns / ~100 ns |
| Redis GET in same data centre | ~0.2–1 ms |
| Simple indexed Postgres query | ~1–5 ms |
| Round trip within a region | ~0.5–2 ms |
| Cross-continent round trip | ~100–150 ms |
| Read 1 MB sequentially from SSD | ~0.2–1 ms |
| LLM first token | ~300 ms – 2 s |

**Capacity math:** 1M requests/day ≈ 12 req/s average; peak ≈ 3–10× average. 100M/day ≈ 1,150 req/s average.

**Little's Law** (the most useful formula in backend interviews):
`concurrent requests = throughput × latency`
→ 1,000 req/s × 0.2 s = **200 requests in flight** → you need ~200 threads/connections (or async I/O).

---

## 5. HTTP essentials

| Topic | Remember |
|---|---|
| Methods | GET (safe, idempotent), PUT/DELETE (idempotent), POST (not idempotent), PATCH (partial) |
| Status codes | 200, 201, 204 · 400, 401 (not authenticated), 403 (not allowed), 404, 409 (conflict), 422, 429 (rate limited) · 500, 502, 503, 504 |
| HTTP/1.1 vs 2 vs 3 | Keep-alive → multiplexed streams on one TCP connection → QUIC over UDP (no head-of-line blocking) |
| Caching headers | `Cache-Control`, `ETag` + `If-None-Match` → 304 |

---

## 6. Interview questions

1. **Walk me through what happens when a request hits your service.** — Use the two diagrams; mention TLS termination, LB algorithm, middleware, transaction, pool, serialisation.
2. **Why should app servers be stateless?** — Any instance can serve any request → horizontal scaling, rolling deploys, easy failover. State goes to DB/cache/session store.
3. **How many threads/connections do you need?** — Little's Law.
4. **401 vs 403?** — Who are you vs you're not allowed.
