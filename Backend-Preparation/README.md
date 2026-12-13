# Backend Preparation — Java, Go, TypeScript, Architecture, LLM & RAG

> A short, visual study path for modern backend, architect and LLM/RAG engineering interviews. Each file goes **basics → diagram → code in Java / Go / TypeScript → internals → how to explain it like a solution architect → interview questions**.

---

## Study path

```mermaid
flowchart TB
  A["01 Roles<br/>backend, platform, architect,<br/>LLM + RAG engineer"] --> B["02 Backend fundamentals<br/>request lifecycle"]
  B --> C1["03 Java backend"]
  B --> C2["04 Go backend"]
  B --> C3["05 TypeScript / Node backend"]
  C1 & C2 & C3 --> D["06 Concurrency deep dive"]
  D --> E["07 API design + communication"]
  E --> F["08 Databases, caching, consistency"]
  F --> G["09 Scaling any system"]
  G --> H["10 Reliability, resilience, observability"]
  H --> I["11 Security"]
  I --> J["12 LLM + RAG engineering"]
  J --> K["13 Solution / software architect thinking"]
  K --> L["14 System design case studies"]
  L --> M["15 Interview playbook"]
  M --> N["16-17 Coding questions<br/>Java, Go, TS, SQL, concurrency,<br/>LLD, LLM + RAG"]
```

| # | File | You should be able to… |
|---|------|------------------------|
| 01 | [Modern backend & architect roles](01_modern-backend-architect-llm-roles.md) | Describe what backend, platform, architect, LLM and RAG engineers do in 2026 |
| 02 | [Backend fundamentals](02_backend-fundamentals.md) | Walk a request from load balancer to database and back |
| 03 | [Java backend](03_java-backend-spring.md) | Explain Spring Boot internals, JVM, virtual threads |
| 04 | [Go backend](04_go-backend.md) | Explain goroutines, channels, the scheduler, `context` |
| 05 | [TypeScript / Node backend](05_typescript-node-backend.md) | Explain the Node event loop, NestJS/Fastify, worker threads |
| 06 | [Concurrency deep dive](06_concurrency-deep-dive.md) | Compare concurrency models; fix race conditions, deadlocks, double-booking |
| 07 | [API design & communication](07_api-design-communication.md) | Choose REST / gRPC / GraphQL / events; idempotency, pagination, versioning |
| 08 | [Databases, caching, consistency](08_databases-caching-consistency.md) | Indexes, transactions, isolation, replication, sharding, cache patterns |
| 09 | [Scaling any system](09_scaling-any-system.md) | Take a system from 1K to 10M users step by step |
| 10 | [Reliability & observability](10_reliability-resilience-observability.md) | Timeouts, retries, circuit breakers, SLOs, tracing |
| 11 | [Backend security](11_backend-security.md) | AuthN/AuthZ, OAuth2/OIDC, secrets, OWASP API top risks |
| 12 | [LLM & RAG engineering](12_llm-rag-engineering.md) | Design a production RAG / agent system with evals and guardrails |
| 13 | [Architect thinking](13_solution-software-architect-thinking.md) | Talk in NFRs, trade-offs, ADRs, C4 diagrams |
| 14 | [System design case studies](14_system-design-case-studies.md) | URL shortener, rate limiter, chat, payments, RAG platform |
| 15 | [Interview playbook](15_interview-playbook.md) | Answer any backend question with a senior structure |
| 16 | [Coding questions: Java, Go, TS](16_coding-questions-java-go-typescript.md) | Language-core tasks, LRU, rate limiter, idempotent APIs, DSA favourites in all three languages |
| 17 | [Coding questions: SQL, concurrency, LLD, LLM/RAG](17_coding-questions-sql-concurrency-lld-llm.md) | Window-function SQL, producer-consumer, deadlock-free transfer, parking lot, RAG and agent code |

---

## The one-line mental model

> **Backend = accepting requests from untrusted clients, applying business rules correctly under concurrency, storing data durably, and staying fast and available as load and failures grow.**

| Part of the sentence | Topic |
|---|---|
| untrusted clients | security, validation (11) |
| business rules correctly | API design, domain modelling (07, 13) |
| under concurrency | threads, locks, transactions (06, 08) |
| storing data durably | databases, consistency (08) |
| fast | caching, async, performance (08, 09) |
| available as load and failures grow | scaling, resilience, observability (09, 10) |

## Same concept, three languages

| Concept | Java | Go | TypeScript (Node) |
|---|---|---|---|
| Web framework | Spring Boot 3 | `net/http`, Gin, Echo, Chi | NestJS, Fastify, Express, Hono |
| Concurrency unit | Platform / **virtual thread** | **goroutine** | Event loop + `async`/`await`, worker threads |
| Communication | `CompletableFuture`, `BlockingQueue` | **channels** | Promises, EventEmitter, queues |
| Cancellation | `Future.cancel`, structured concurrency | **`context.Context`** | `AbortController` |
| DB access | JPA/Hibernate, jOOQ, JDBC | `database/sql`, pgx, sqlc, GORM | Prisma, Drizzle, TypeORM, Kysely |
| Strength | Ecosystem, enterprise, mature tooling | Simple, fast startup, tiny memory, cloud tooling | Same language as frontend, fast I/O, great DX |
