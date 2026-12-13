# 09 — Scaling Any System (1K → 10M+ Users)

> Interviewers want to see that you scale **in steps, driven by measurements**, not jump straight to 40 microservices.

---

## 1. The scaling journey

```mermaid
flowchart TB
  S1["Stage 1 - 1K users<br/>one server: app + DB"] --> S2["Stage 2 - 10K<br/>separate DB, managed Postgres,<br/>CDN for static files"]
  S2 --> S3["Stage 3 - 100K<br/>load balancer + N stateless app servers,<br/>Redis cache + sessions"]
  S3 --> S4["Stage 4 - 1M<br/>read replicas, queues for async work,<br/>autoscaling, observability"]
  S4 --> S5["Stage 5 - 10M<br/>split hot domains into services,<br/>partition / shard data, multi-AZ"]
  S5 --> S6["Stage 6 - 100M+<br/>multi-region, edge compute,<br/>cell-based architecture"]
```

At every stage, the loop is: **measure → find the bottleneck → fix the bottleneck → measure again.**

---

## 2. The scaling toolbox

```mermaid
mindmap
  root((Scaling))
    Compute
      Vertical scaling
      Horizontal scaling
      Autoscaling on CPU or queue depth
      Stateless services
    Data
      Indexes
      Read replicas
      Partitioning
      Sharding
      CQRS read models
    Caching
      CDN
      Redis
      In-process
    Async
      Queues
      Event streaming
      Batch processing
    Traffic
      Load balancing
      Rate limiting
      Backpressure
      Load shedding
    Geography
      Multi-AZ
      Multi-region
      Edge
```

| Technique | Solves | Trade-off |
|---|---|---|
| Vertical scaling | Quick capacity | Ceiling + single point of failure |
| Horizontal (stateless + LB) | Compute capacity, availability | Needs externalised state |
| Caching | Read load, latency | Staleness, invalidation |
| Read replicas | Read-heavy DB | Replication lag |
| Queue / async | Spiky load, slow side effects | Eventual consistency, ops |
| Sharding | Write throughput, data size | Cross-shard queries, complexity |
| CQRS | Different read/write shapes | Two models to keep in sync |
| CDN / edge | Global latency, bandwidth | Cache invalidation |
| Multi-region | Global latency, disaster recovery | Data replication + conflicts, cost |

---

## 3. Load balancing

| Algorithm | Use |
|---|---|
| Round robin | Equal servers, similar requests |
| Least connections / least outstanding requests | Varying request cost (good for LLM / long requests) |
| Consistent hashing | Sticky routing to cache shards / stateful nodes |
| Weighted | Canary releases, mixed instance sizes |

L4 (TCP, fast, dumb) vs L7 (HTTP-aware: path routing, headers, retries, TLS termination).

---

## 4. Async processing with queues

```mermaid
flowchart LR
  API["API<br/>accept + validate<br/>return 202"] --> Q[["Queue"]]
  Q --> W1["Worker"]
  Q --> W2["Worker"]
  Q --> W3["Worker"]
  W1 & W2 & W3 --> DB[("DB")]
  Q -. "failed after N retries" .-> DLQ[["Dead-letter queue"]]
  AS["Autoscaler<br/>scale on queue depth / lag"] -.-> W1
```

Queues **absorb spikes**, **decouple** producers from consumers, and let you scale workers independently. Always have: retries with backoff, a dead-letter queue, idempotent workers, and lag alerts.

---

## 5. Rate limiting & load shedding

**Token bucket** (most common):
```mermaid
flowchart LR
  REF["Refill r tokens / sec"] --> B["Bucket<br/>capacity b"]
  REQ["Request"] --> CHK{"Token available?"}
  B --> CHK
  CHK -- yes --> OK["Take token, allow"]
  CHK -- no --> REJ["429 Too Many Requests<br/>Retry-After header"]
```

Distributed version: Redis + Lua script (atomic check-and-decrement) or a gateway feature (Envoy, Kong, API Gateway).

**Load shedding:** when overloaded, reject low-priority traffic early (return 503) so high-priority traffic survives. A fast "no" is better than a slow timeout for everyone.

---

## 6. Capacity estimation (do this out loud)

> "Design for 10M daily active users, each makes 20 requests/day."

```text
Requests/day = 10M x 20 = 200M
Average RPS  = 200M / 86,400 ≈ 2,300 req/s
Peak RPS     ≈ 3x average   ≈ 7,000 req/s
Per instance ≈ 500 req/s (measured)  -> ~14 instances + 30% headroom -> ~18-20
Storage      = 1M new records/day x 1 KB = 1 GB/day ≈ 365 GB/year (+ indexes, replicas x3)
Bandwidth    = 7,000 req/s x 10 KB response ≈ 70 MB/s at peak
```

Numbers don't need to be exact — the *method* is what's assessed.

---

## 7. Scaling patterns architects name

| Pattern | Idea |
|---|---|
| **CQRS** | Separate write model (normalised, transactional) from read models (denormalised, cached, search index) |
| **Event sourcing** | Store events as source of truth; rebuild state by replay (audit-heavy domains) |
| **Cell-based architecture** | Split users into independent "cells" (full stack each) → blast radius limited to one cell |
| **Bulkheads** | Separate pools per dependency so one slow dependency can't drain all threads |
| **Strangler fig** | Migrate a monolith piece by piece behind a router |
| **Fan-out on write vs read** | Precompute timelines for normal users; compute on read for celebrities |

---

## 8. The architect answer template for "How would you scale X?"

1. **Clarify** load: users, RPS, read/write ratio, data size, latency target, consistency needs.
2. **Find the bottleneck**: CPU, memory, DB connections, DB I/O, network, a downstream dependency.
3. **Apply the cheapest fix first**: index → cache → replicas → async → horizontal → partition/shard.
4. **State trade-offs** of each step.
5. **Make it observable**: metrics that tell you when the next step is needed.
6. **Protect it**: rate limits, timeouts, autoscaling, load shedding.

---

## 9. Interview questions

1. **Your API latency doubled after traffic grew 3×. What do you check?** — Saturation signals: CPU, pool wait time, DB slow queries, GC, downstream p99, queue lag. Then fix the bottleneck.
2. **Stateless vs stateful services — how do you scale a stateful one?** — Partition by key (consistent hashing), replicate, or move state out to a store.
3. **How do you handle a celebrity post with 50M followers?** — Hybrid fan-out: don't push to 50M timelines; merge celebrity posts at read time.
4. **How do you scale WebSockets?** — Sticky connections, a pub/sub layer (Redis/NATS/Kafka) between nodes, connection-count-based autoscaling.
