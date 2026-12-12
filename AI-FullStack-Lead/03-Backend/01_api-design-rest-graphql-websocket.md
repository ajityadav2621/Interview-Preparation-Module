# 01 — API Design: REST · GraphQL · WebSockets · gRPC

## 1. REST done right
- **Resources are nouns:** `/v1/conversations/{id}/messages`. Verbs come from HTTP methods.
- **Method semantics:**

| Method | Safe | Idempotent | Use |
|---|---|---|---|
| GET | ✔ | ✔ | Read |
| POST | ✘ | ✘ (make it with `Idempotency-Key`) | Create / trigger action |
| PUT | ✘ | ✔ | Full replace |
| PATCH | ✘ | ✘ (can be) | Partial update |
| DELETE | ✘ | ✔ | Delete |

- **Status codes:** 200, 201 (+Location), 202 (accepted async job), 204, 400 (validation), 401 (no/invalid auth), 403 (authz), 404, 409 (conflict/version), 412 (precondition/ETag), 422, 429 (+`Retry-After`), 500, 502/503/504.
- **Error model (RFC 9457 Problem Details):**
```json
{ "type": "https://api.example.com/errors/token-budget-exceeded", "title": "Token budget exceeded",
  "status": 429, "detail": "Tenant acme used 100% of monthly budget", "instance": "/v1/chat/abc",
  "traceId": "4bf92f3577b34da6", "retryAfter": 3600 }
```
- **Pagination:** cursor/keyset (`?after=<opaque>&limit=50`) over offset for large/real-time data.
- **Filtering/sorting:** `?status=active&sort=-created_at`.
- **Versioning:** URI (`/v1`) for public APIs; header/media-type alternative; additive changes are non-breaking; deprecate with `Sunset` header.
- **Concurrency control:** ETag + `If-Match` → 412 on lost update.
- **Idempotency:** client sends `Idempotency-Key`; server stores key → response for 24 h; replays return the same result. Critical for payments and agent actions.
- **Long-running work:** `202 Accepted` + `Location: /jobs/{id}`; poll or webhook or SSE for status (document ingestion, batch summarization).
- **Contract-first:** OpenAPI 3.1 spec → codegen for server stubs and TS clients; lint with Spectral; breaking-change detection in CI (oasdiff).
- **Security:** OAuth2 scopes, input validation, output encoding, rate limits, request size limits, no sensitive data in URLs.

### AI API surface example
```
POST   /v1/conversations                         → 201 {id}
POST   /v1/conversations/{id}/messages           → 200 text/event-stream (stream) | 200 JSON (?stream=false)
POST   /v1/conversations/{id}/messages/{mid}/regenerate
POST   /v1/conversations/{id}/cancel             → 202
POST   /v1/messages/{mid}/feedback               → 204 {rating, reason}
POST   /v1/documents                             → 202 {jobId} (async ingestion)
GET    /v1/jobs/{jobId}                          → {status, progress}
GET    /v1/usage?from=&to=&groupBy=model         → aggregates
```

## 2. GraphQL
- **Schema-first**, single endpoint, client selects fields → no over/under-fetching; strong typing; introspection.
- **Resolvers** per field → **N+1 problem** → **DataLoader** (batch + per-request cache).
- **Subscriptions** (over WebSocket / SSE) for real-time.
- **Federation** (Apollo) to compose subgraphs owned by different teams.
- **Risks:** expensive queries → depth/complexity limits, persisted queries, query cost analysis; caching harder than REST (no URL-level HTTP caching) → normalized client cache (Apollo/urql), persisted GET queries for CDN.
- **When:** aggregating many backends for varied UIs (dashboards, mobile + web). **When not:** simple CRUD, file upload heavy, or token streaming (use REST/SSE alongside).

```graphql
type Conversation { id: ID!, title: String, messages(first: Int, after: String): MessageConnection! }
type Message { id: ID!, role: Role!, content: String!, citations: [Citation!]!, usage: Usage }
type Subscription { messageStream(conversationId: ID!): StreamEvent! }
```

## 3. WebSockets
- HTTP Upgrade handshake → persistent full-duplex frames (text/binary), ping/pong.
- **You must design:** message envelope `{type, id, payload}`, auth (token at connect + re-auth on expiry), heartbeats, reconnect with backoff + resume, backpressure (drop/merge updates when client slow), ordering, max message size.
- **Scaling:** connections are sticky to a pod → fan-out across pods with Redis Pub/Sub / NATS / Kafka; connection gateway tier (e.g., Socket.IO with Redis adapter, AWS API Gateway WebSockets, Centrifugo, Ably/Pusher).
- **Graceful deploys:** drain + tell clients to reconnect elsewhere.

## 4. gRPC (internal service-to-service)
Protobuf (binary, schema, codegen), HTTP/2, streaming (server, client, bidi), deadlines propagate, great for polyglot internal APIs (Python AI service ↔ Java core). Not browser-native (grpc-web / Connect).

## 5. Choosing (lead answer)
| Interface | Protocol |
|---|---|
| Public/partner API | REST + OpenAPI |
| Web/mobile BFF with diverse views | GraphQL (or REST BFF) |
| LLM token streaming to browser | HTTP streaming / SSE |
| Bi-directional real-time (voice, collab, interactive agents) | WebSocket |
| Internal high-throughput service calls | gRPC |
| Async integration | Events (Kafka) / webhooks |

## 6. Webhooks (outbound)
Sign payloads (HMAC + timestamp), retries with backoff, idempotent event ids, dead-letter, customer-visible delivery logs.

## 7. Interview questions
1. Design the API for regenerate/edit/branching conversations.
2. How do you make "create refund" safe to retry over a flaky network?
3. GraphQL N+1 — explain and fix.
4. How do you scale WebSocket connections to 500k concurrent users?
5. How do you prevent breaking the frontend when the backend team changes an API?

---

## 8. Deep Flows (redraw these)

### 8.1 Life of a REST request inside the server
```mermaid
flowchart LR
  IN[HTTP request] --> TLS[TLS terminated at LB/gateway]
  TLS --> MW1[Middleware: request id + trace context]
  MW1 --> MW2[AuthN: verify JWT → principal]
  MW2 --> MW3[Rate limit / quota]
  MW3 --> RT[Router: match method + path]
  RT --> VAL[Validate & deserialize body → DTO<br/>400/422 on failure]
  VAL --> AZ[AuthZ: can principal act on this resource?<br/>403]
  AZ --> SVC[Service layer: business logic, transactions]
  SVC --> REPO[Repository / clients: DB, cache, other services]
  REPO --> SVC
  SVC --> MAP[Map domain → response DTO]
  MAP --> SER[Serialize JSON, set status, ETag, cache headers]
  SER --> LOG[Access log + metrics + span end]
  LOG --> OUT[HTTP response]
  SVC -. exception .-> EH[Central exception handler → Problem Details]
  EH --> SER
```

### 8.2 Idempotency-Key flow (safe retries of POST)
```mermaid
sequenceDiagram
  autonumber
  participant C as Client
  participant API as API
  participant ST as Idempotency store (Redis/Postgres)
  participant SVC as Business service
  C->>API: POST /refunds  Idempotency-Key: K1
  API->>ST: SETNX K1 = IN_PROGRESS (TTL 24h)
  alt first time
    ST-->>API: OK
    API->>SVC: create refund
    SVC-->>API: 201 {id: r_1}
    API->>ST: K1 = COMPLETED + response + request hash
    API-->>C: 201 {id: r_1}
  else retry after timeout
    ST-->>API: exists COMPLETED
    API-->>C: replay stored 201 {id: r_1}
  else concurrent duplicate
    ST-->>API: exists IN_PROGRESS
    API-->>C: 409 Conflict (retry later)
  end
  Note over API,ST: Same key + different body hash → 422
```

### 8.3 GraphQL execution flow with DataLoader
```mermaid
flowchart TD
  Q[Query document] --> P[Parse → AST]
  P --> V[Validate against schema<br/>depth/complexity limits]
  V --> E[Execute: resolve root field conversations]
  E --> R1[Resolver: conversations → 20 rows]
  R1 --> R2[Field resolver messages for each conversation]
  R2 --> DL[DataLoader collects 20 keys in one tick]
  DL --> B[One batched SQL: WHERE conversation_id IN 20 ids]
  B --> R2
  R2 --> RES[Assemble response tree, partial errors in errors array]
```

### 8.4 WebSocket connection lifecycle at scale
```mermaid
sequenceDiagram
  autonumber
  participant C as Client
  participant LB as LB (sticky or not)
  participant P1 as WS pod 1
  participant PS as Redis Pub/Sub / NATS
  participant P2 as WS pod 2
  participant SVC as Domain service
  C->>LB: GET /ws Upgrade: websocket (token)
  LB->>P1: route
  P1->>P1: validate token, register conn → channel user:42
  P1->>PS: SUBSCRIBE user:42
  loop every 25s
    P1-->>C: ping
    C-->>P1: pong
  end
  SVC->>PS: PUBLISH user:42 {type:"job.done"}
  PS-->>P1: message
  P1-->>C: frame
  Note over P1: pod drains on deploy → sends close 1012 (service restart)
  C->>LB: reconnect with backoff + lastEventId
  LB->>P2: route
  P2->>PS: SUBSCRIBE user:42 and replay missed from stream/log
```
