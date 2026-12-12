# 04 — Microservices Deep Dive with End-to-End Flows

> `03_microservices-event-driven-caching.md` gives the concepts. This file shows **how the pieces move**: request flows, data flows, failure flows, deployment flows. Every section has a diagram you should be able to redraw and narrate.

---

## 1. Reference microservices platform (the map)

```mermaid
flowchart TB
  C[Clients: web, mobile, partners] --> CDN[CDN + WAF]
  CDN --> GW[API Gateway<br/>authN, rate limit, routing, TLS]
  GW --> BFF[BFF per client]
  BFF -->|REST/gRPC| ID[Identity svc]
  BFF --> CONV[Conversation svc]
  BFF --> ORCH[AI Orchestrator svc]
  BFF --> BILL[Billing/Usage svc]
  ORCH --> RET[Retrieval svc]
  ORCH --> LLMGW[LLM Gateway svc]
  ORCH --> TOOLS[Tool/Integration svc]
  subgraph Mesh["Service mesh (Istio/Linkerd): mTLS, retries, timeouts, telemetry"]
    ID; CONV; ORCH; BILL; RET; LLMGW; TOOLS
  end
  CONV --> PG1[(Postgres: conversations)]
  BILL --> PG2[(Postgres: billing)]
  ID --> PG3[(Postgres: identity)]
  RET --> VDB[(Vector DB)] & OS[(OpenSearch)]
  CONV & BILL & ORCH --> K[[Kafka]]
  K --> ING[Ingestion workers]
  K --> AN[Analytics → warehouse]
  K --> NOTIF[Notification svc]
  REG[Service registry / K8s DNS] -.-> Mesh
  CFG[Config + secrets: Vault, ConfigMaps, feature flags] -.-> Mesh
  OBS[OTel collector → metrics, logs, traces] -.-> Mesh
```

**Principles behind the map**
1. **Database per service** — no service reads another's tables; integrate via APIs or events.
2. **Smart endpoints, dumb pipes** — business logic in services, not in the bus/ESB.
3. **Synchronous for queries, asynchronous for side effects.**
4. **Design for failure** — every network hop has a timeout, a retry policy, and a fallback.
5. **Independent deployability** — backward-compatible contracts, versioned events.

---

## 2. How to decompose (DDD flow)

```mermaid
flowchart LR
  ES[Event storming workshop<br/>domain events on a timeline] --> AGG[Find aggregates & commands]
  AGG --> BC[Group into bounded contexts<br/>language boundaries]
  BC --> CM[Context map<br/>upstream/downstream, ACL, shared kernel]
  CM --> SVC[Candidate services]
  SVC --> CHECK{Check: team ownership?<br/>independent scaling?<br/>change together?}
  CHECK -- "changes together" --> MERGE[Keep as module in same service]
  CHECK -- "independent" --> SPLIT[Separate service]
```
**Heuristics:** split by business capability (Billing, Identity, Conversations), not layers (no "DB service"); one team owns 1–3 services; if two services always deploy together, they're one service; start with a **modular monolith** and extract when pain is real.

**Anti-patterns:** distributed monolith (services share DB / lock-step deploys), chatty services (10 sync calls per request), nano-services, shared "common" library with domain models, synchronous chains deeper than 3.

---

## 3. Flow: a synchronous request through the platform

```mermaid
sequenceDiagram
  autonumber
  participant Cl as Client
  participant GW as API Gateway
  participant IdP as Identity (JWKS cached)
  participant BFF as BFF
  participant SD as Service discovery (K8s DNS / mesh)
  participant CV as Conversation svc
  participant DB as Conversation DB
  participant RC as Redis cache

  Cl->>GW: GET /v1/conversations?limit=20 (Bearer JWT)
  GW->>GW: TLS terminate, verify JWT signature with cached JWKS, check exp/aud
  GW->>GW: rate limit (tenant bucket), attach traceparent, X-Request-Id
  GW->>BFF: forward with user/tenant claims
  BFF->>SD: resolve conversation-svc
  SD-->>BFF: pod IPs (client-side or mesh load balancing)
  BFF->>CV: gRPC ListConversations(tenant, user, cursor) deadline=300ms
  CV->>RC: GET conv:list:{tenant}:{user}:{cursor}
  RC-->>CV: miss
  CV->>DB: SELECT … WHERE tenant_id=? AND user_id=? AND (created_at,id) < cursor ORDER BY … LIMIT 21
  DB-->>CV: rows
  CV->>RC: SET with TTL 30s
  CV-->>BFF: page + next cursor
  BFF-->>GW: JSON shaped for UI
  GW-->>Cl: 200 + ETag
```
**Narration keys:** auth once at edge then propagate identity (signed internal token or mTLS identity + claims header); deadlines propagate and shrink at each hop; cache-aside at the owning service; keyset pagination.

### Service discovery & load balancing options
| Approach | How | Example |
|---|---|---|
| Server-side | LB in front of service | K8s Service (kube-proxy/iptables/IPVS), AWS ALB |
| Client-side | Client fetches instance list & balances | Eureka + Spring Cloud LoadBalancer, gRPC xDS |
| Mesh sidecar | Envoy sidecar balances, retries, mTLS | Istio, Linkerd |
gRPC + plain K8s Service = **one long-lived HTTP/2 connection pinned to one pod** → uneven load. Fix: headless service + client-side LB, or a mesh.

---

## 4. Flow: asynchronous event-driven processing

```mermaid
sequenceDiagram
  autonumber
  participant CV as Conversation svc
  participant DB as Conversation DB
  participant OB as Outbox relay (Debezium CDC)
  participant K as Kafka topic conversation.events (key = conversationId)
  participant BI as Billing svc (consumer group billing)
  participant AN as Analytics (consumer group analytics)
  participant EV as Eval sampler (consumer group evals)
  participant DLQ as conversation.events.DLQ

  CV->>DB: BEGIN; INSERT message; INSERT outbox(event MessageCompleted); COMMIT
  OB->>DB: read WAL (CDC)
  OB->>K: produce (idempotent producer, acks=all)
  par fan-out to independent consumer groups
    K-->>BI: MessageCompleted{tokens, model, tenant}
    BI->>BI: upsert usage by eventId (idempotent), commit offset
  and
    K-->>AN: same event → warehouse
  and
    K-->>EV: sample 2% → LLM judge
  end
  BI--xBI: processing fails 3x (poison message)
  BI->>DLQ: publish with error metadata
  Note over DLQ: alert + replay tool after fix
```
**Must-say points:** outbox prevents dual-write; partition key = ordering scope; each consumer group gets every event; consumers are idempotent (dedupe by event id or natural upsert); retries with backoff via retry topics; DLQ + replay; schema registry with backward-compatible evolution.

### Event design checklist
```json
{
  "eventId": "01JF3…ULID", "type": "conversation.message.completed", "version": 2,
  "occurredAt": "2026-12-09T10:15:00Z", "producer": "conversation-svc",
  "tenantId": "t_42", "traceparent": "00-…",
  "data": { "conversationId": "c_9", "messageId": "m_77", "model": "x-large", "inputTokens": 2310, "outputTokens": 412, "costUsd": 0.0131 }
}
```
Past-tense names, immutable, versioned, carry enough data to avoid call-backs (event-carried state transfer) but no secrets/PII unless needed, trace context included.

---

## 5. Flow: distributed transactions with Sagas

### 5.1 Orchestration saga (central coordinator) — e.g., "Upgrade plan & provision AI quota"
```mermaid
sequenceDiagram
  autonumber
  participant O as Saga orchestrator (Temporal / state table)
  participant B as Billing svc
  participant Q as Quota svc
  participant N as Notification svc
  O->>B: ChargeCard(tenant, plan) [idempotencyKey=saga-123-step1]
  B-->>O: Charged
  O->>Q: IncreaseQuota(tenant, +5M tokens) [key=saga-123-step2]
  Q-->>O: Failed (quota svc down after retries)
  O->>B: RefundCharge(saga-123) — compensation
  B-->>O: Refunded
  O->>N: Notify("Upgrade failed, you were not charged")
  Note over O: state persisted after every step → survives orchestrator crash
```

### 5.2 Choreography saga (events only)
```mermaid
flowchart LR
  A[Order svc: OrderPlaced] --> B[Payment svc: PaymentCaptured / PaymentFailed]
  B -->|PaymentCaptured| C[Inventory svc: StockReserved / StockFailed]
  C -->|StockFailed| D[Payment svc: refund → PaymentRefunded]
  D --> E[Order svc: OrderCancelled]
  C -->|StockReserved| F[Order svc: OrderConfirmed]
```
| | Orchestration | Choreography |
|---|---|---|
| Visibility | One place shows workflow state | Spread across services |
| Coupling | Orchestrator knows all steps | Services know events only |
| Best for | Complex, long-running, human approvals, AI agent workflows | Simple 2–4 step flows |
| Risk | Orchestrator becomes "god service" | Cyclic event spaghetti, hard debugging |

**Saga rules:** every step idempotent; every step has a compensation (or is a pivot after which only forward recovery); semantic locks/pending states ("PENDING_UPGRADE") to handle isolation anomalies; timeouts per step.

---

## 6. Flow: CQRS + read models

```mermaid
flowchart LR
  CMD[Commands: SendMessage, Feedback] --> W[Write model<br/>Conversation svc + Postgres]
  W --> OBX[Outbox → Kafka events]
  OBX --> P1[Projector: usage dashboard<br/>ClickHouse/BigQuery]
  OBX --> P2[Projector: search index<br/>OpenSearch]
  OBX --> P3[Projector: per-user recent list<br/>Redis]
  Q[Queries: dashboards, search, sidebar] --> P1 & P2 & P3
```
Read models are **eventually consistent** → UI handles lag (optimistic updates, "read your own writes" by reading from write model for the author for a few seconds, or version tokens).

### Event sourcing (when it fits)
State = fold(events). Snapshots every N events. Great for audit-heavy domains (billing ledgers, agent action logs), temporal queries ("what did the agent know at step 5?"). Costs: schema evolution of old events, projections rebuild time, complexity — don't use it by default.

---

## 7. Flow: resilience when a dependency fails

```mermaid
flowchart TD
  REQ[Incoming request] --> BH{Bulkhead: pool for LLM calls free?}
  BH -- no --> SHED[429 + Retry-After / queue with limit]
  BH -- yes --> CB{Circuit breaker for provider A}
  CB -- open --> FB1[Fallback: provider B]
  CB -- closed/half-open --> CALL[Call A with timeout TTFT 3s, total 60s]
  CALL -- success --> OK[Return / stream]
  CALL -- retryable error --> RETRY{Retry budget left?<br/>backoff + jitter}
  RETRY -- yes --> CALL
  RETRY -- no --> REC[Record failure → may open breaker]
  REC --> FB1
  FB1 -- fails --> FB2[Fallback: smaller model or cached answer]
  FB2 -- fails --> DEG[Graceful degraded response + incident metric]
```
Circuit breaker states: **closed** (normal, count failures) → **open** (fail fast for cool-down) → **half-open** (allow N probes) → closed/open. Configure by failure-rate % over a sliding window, not single errors.

**Timeout budget example (deadline propagation):** gateway 30 s → BFF 29 s → orchestrator 28 s → retrieval 300 ms, LLM rest. Each hop passes remaining deadline (gRPC deadlines / `X-Request-Deadline`).

**Retry storm math:** 3 layers × 3 retries = 27× load on the failing service. Retry at **one** layer (usually closest to the failing dependency), use retry budgets.

---

## 8. Flow: security inside the mesh (zero trust)

```mermaid
sequenceDiagram
  participant U as User
  participant GW as Gateway
  participant A as Service A (sidecar)
  participant B as Service B (sidecar)
  participant OPA as Policy engine (OPA)
  U->>GW: JWT (user identity)
  GW->>A: forwards user JWT (or exchanges for internal token: RFC 8693 token exchange)
  A->>B: mTLS (SPIFFE identity spiffe://cluster/ns/ai/sa/orchestrator) + user context
  B->>B: verify peer identity is allowed caller (AuthorizationPolicy)
  B->>OPA: can user u (tenant t) read doc d?
  OPA-->>B: allow/deny
```
Layers: edge authN, service-to-service mTLS identity, per-request user authZ in the owning service, network policies default-deny, secrets from Vault with short-lived credentials, audit logs for sensitive actions (agent tool calls!).

---

## 9. Flow: data consistency patterns cheat-sheet
| Problem | Pattern |
|---|---|
| Update DB and publish event atomically | Transactional outbox / CDC |
| Consume at-least-once without duplicates | Idempotent consumer (processed-ids table / upsert) |
| Multi-service business transaction | Saga with compensations |
| Read data owned by another service often | Local read replica via events (cache/projection) |
| Query joins across services | API composition in BFF or CQRS read model |
| Ordering per entity | Partition by entity key |
| Exactly-once side effect to external API | Idempotency keys + dedupe at receiver |
| Avoid lost updates | Optimistic locking (version) / ETags |

---

## 10. Flow: deploying & evolving services safely

```mermaid
flowchart LR
  PR[PR with contract change] --> CT[Contract tests<br/>Pact / OpenAPI diff / schema registry compat]
  CT --> BUILD[Build image, scan, sign]
  BUILD --> DEV[Deploy dev]
  DEV --> STG[Staging: e2e + load]
  STG --> CAN[Canary 5% via mesh traffic split]
  CAN --> ANALYZE{Error rate, p95, business KPIs OK?}
  ANALYZE -- yes --> PROMOTE[100%]
  ANALYZE -- no --> ROLLBACK[Auto rollback]
```
**Contract evolution rules:** add fields, never rename/remove in place; tolerant readers (ignore unknown fields); new required behavior behind versioned endpoint or flag; **expand → migrate → contract** for DB and API changes; consumer-driven contract tests so providers know who they'll break.

---

## 11. Migration flow: monolith → microservices (Strangler Fig)

```mermaid
flowchart LR
  U[Users] --> P[Routing layer / gateway]
  P -->|/billing/*| NB[New Billing svc]
  P -->|everything else| M[Monolith]
  M -. "events / CDC" .-> NB
  NB -. "anti-corruption layer" .-> M
```
Steps: put a proxy in front → pick a seam with clear boundaries & high change rate → build new service + ACL → sync data (CDC) → shadow traffic / compare → switch routes gradually → delete dead code in monolith → repeat.

---

## 12. Observability flow across services

```mermaid
flowchart LR
  SVC[Services with OTel SDK<br/>auto + manual spans] -->|OTLP| COL[OTel Collector<br/>batch, sample, redact]
  SIDE[Mesh sidecars: L7 metrics] --> COL
  COL --> PROM[(Prometheus / Mimir: metrics)]
  COL --> TEMPO[(Tempo / Jaeger: traces)]
  COL --> LOKI[(Loki / Elastic: logs)]
  PROM & TEMPO & LOKI --> GRAF[Grafana: dashboards, exemplars link metric → trace → logs]
  PROM --> AM[Alertmanager: burn-rate alerts → PagerDuty]
```
Trace context (`traceparent`) must flow through HTTP, gRPC **and Kafka headers**, so an async consumer's span links back to the original request. Use tail-based sampling to keep all error/slow traces.

---

## 13. Testing strategy for microservices
| Level | What | Tools |
|---|---|---|
| Unit | Domain logic | JUnit/pytest |
| Component | One service with real DB/Kafka in containers, mocks for other services | Testcontainers, WireMock |
| Contract | Consumer expectations vs provider | Pact, schema registry compatibility |
| Integration | Few critical paths across services | Docker Compose / ephemeral env |
| E2E | User journeys | Playwright |
| Resilience | Kill pods, inject latency/faults | Chaos Mesh, Toxiproxy, Istio fault injection |
| Performance | Throughput/latency under load | k6, Gatling |

---

## 14. Interview drills (answer with a diagram)
1. Draw what happens when a user sends a chat message, including sync and async parts.
2. Payment succeeds but quota service fails — show the saga and compensation.
3. How do events stay ordered per conversation while scaling consumers to 30 pods?
4. A downstream is slow and threads pile up — draw your resilience stack.
5. How does trace context survive a hop through Kafka?
6. Migrate the billing module out of a monolith with zero downtime.
7. Prove the system doesn't double-charge on retries.
