# 14 — System Design Case Studies (Short & Visual)

> For each: requirements → estimate → diagram → key decisions → deep-dive points. Practise drawing each in 10 minutes.

---

## 1. URL shortener

**Requirements:** create short link, redirect fast, 100M new links/month, 10:1 read/write, links never collide.

```mermaid
flowchart LR
  U["User"] --> CDN["CDN / edge cache<br/>hot redirects"]
  CDN --> LB["Load balancer"]
  LB --> API["Shortener API (stateless)"]
  API --> C["Redis<br/>code -> long URL"]
  API --> DB[("Key-value / Postgres<br/>code PK")]
  API --> IDG["ID generator<br/>ranges per instance"]
  API -. "click events" .-> K[["Kafka"]] --> AN["Analytics"]
```

| Decision | Choice |
|---|---|
| Code generation | Counter-based IDs (each instance leases a range of 1,000) → **base62** encode → no collisions, 7 chars = 3.5 trillion |
| Redirect | `301` (cacheable, less analytics) vs `302` (every click tracked) |
| Reads | Cache-aside in Redis + CDN for hot links |
| Analytics | Async via Kafka, never on the redirect path |

---

## 2. Distributed rate limiter

```mermaid
flowchart LR
  C["Client"] --> GW["API gateway"]
  GW --> RL{"Rate limit check<br/>Redis Lua: token bucket<br/>key = apiKey + route"}
  RL -- allowed --> SVC["Service"]
  RL -- denied --> R429["429 + Retry-After"]
```

- Algorithms: fixed window (simple, bursty at edges), sliding window log (accurate, memory), sliding window counter (good balance), **token bucket** (allows bursts, most common).
- Atomicity: Lua script in Redis so check-and-decrement is one step.
- Failure mode: if Redis is down → **fail open** for normal APIs, **fail closed** for login/OTP endpoints.
- Return headers: `RateLimit-Limit`, `RateLimit-Remaining`, `Retry-After`.

---

## 3. Chat / messaging system

```mermaid
flowchart TB
  A["Client A"] <-- "WebSocket" --> G1["Gateway node 1"]
  B["Client B"] <-- "WebSocket" --> G2["Gateway node 2"]
  G1 --> MS["Message service"]
  MS --> DB[("Messages store<br/>Cassandra / Postgres partitioned<br/>by conversation_id")]
  MS --> PS[["Pub/Sub: Redis / NATS / Kafka"]]
  PS --> G2
  PS --> PUSH["Push notifications<br/>if B offline"]
  PRES["Presence service<br/>heartbeats in Redis with TTL"] --- G1 & G2
```

Key points: ordering per conversation (sequence numbers per conversation), at-least-once delivery + client de-dup by message id, acks for sent/delivered/read, history via cursor pagination, connection registry mapping user → gateway node.

---

## 4. Payment / wallet system

```mermaid
sequenceDiagram
  participant C as Client
  participant P as Payment API
  participant L as Ledger (Postgres)
  participant PSP as Payment provider
  C->>P: POST /payments (Idempotency-Key)
  P->>L: create payment PENDING
  P->>PSP: charge (with same idempotency key)
  PSP-->>P: success
  P->>L: double-entry: debit customer, credit merchant, status SUCCEEDED (one transaction)
  P-->>C: 201
  PSP--)P: webhook confirms (handled idempotently)
```

Non-negotiables: **idempotency** end to end, **double-entry ledger** (every movement has equal debit and credit; balances derived, never edited), strong consistency (serializable or row locks on accounts), reconciliation jobs against provider reports, full audit trail, amounts as integers in minor units (paise/cents) — never floats.

---

## 5. News feed / timeline

```mermaid
flowchart LR
  POST["New post"] --> FO{"Author followers"}
  FO -- "normal user<br/>fan-out on write" --> TL[("Precomputed timelines<br/>Redis lists per follower")]
  FO -- "celebrity<br/>fan-out on read" --> CEL[("Celebrity posts store")]
  READ["Read feed"] --> MERGE["Merge timeline + celebrity posts<br/>rank"]
  TL --> MERGE
  CEL --> MERGE
```

---

## 6. Enterprise RAG assistant ("chat with company documents")

**Requirements:** 50k employees, 5M documents across Confluence/SharePoint/Jira, answers with citations, respect document permissions, p95 first token < 2 s, cost-aware.

```mermaid
flowchart TB
  subgraph Ingestion
    CON["Connectors<br/>Confluence, SharePoint, Jira"] --> Q1[["Ingest queue"]]
    Q1 --> PW["Parse + chunk workers"]
    PW --> EMBW["Embedding workers<br/>batched"]
    EMBW --> IDX[("Hybrid index<br/>vectors + BM25 + ACL metadata")]
    ACL["ACL sync from IdP + sources"] --> IDX
  end
  subgraph Serving
    UI["Chat UI"] -- "SSE stream" --> API["Chat API"]
    API --> AUTH["AuthN + user groups"]
    API --> RET["Retrieval service<br/>rewrite, hybrid, ACL filter, rerank"]
    RET --> IDX
    API --> GW["LLM gateway<br/>routing, caching, quotas"]
    GW --> LLM["Models"]
    API --> HIST[("Conversation store")]
  end
  subgraph Quality
    API --> TR["Traces + feedback"] --> EV["Eval pipeline"]
  end
```

Deep-dive talking points: ACL filtering at retrieval, incremental re-indexing via webhooks/CDC, chunking strategy per document type, hybrid + rerank, citations, eval dataset from real questions, model routing for cost, per-team quotas, PII redaction, prompt-injection defence.

---

## 7. Notification system

```mermaid
flowchart LR
  SRC["Services emit events"] --> K[["Kafka"]]
  K --> NS["Notification service<br/>templates, user preferences,<br/>dedupe, rate limit per user"]
  NS --> QE[["Email queue"]] --> E["Email provider"]
  NS --> QS[["SMS queue"]] --> S["SMS provider"]
  NS --> QP[["Push queue"]] --> P["APNs / FCM"]
  E & S & P -. "delivery status" .-> NS
```

Separate queues per channel (a slow SMS provider doesn't block email), retries with backoff, DLQ, quiet hours and preferences, idempotency per (user, event).

---

## 8. Template to run any design round

```text
1. Requirements (functional, NFR, scale)          5 min
2. Estimates (RPS, storage, bandwidth)            3 min
3. API + data model                               5 min
4. High-level diagram                             10 min
5. Deep dives (2-3 hardest parts)                 15 min
6. Bottlenecks, failures, scaling, monitoring     5 min
7. Trade-offs + what you'd do next                2 min
```
