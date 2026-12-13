# 07 — API Design & Service Communication

> APIs are contracts that outlive implementations. Design them for clients, evolution and failure.

---

## 1. Choosing the style

```mermaid
flowchart TB
  Q{"Who calls it and how?"} --> PUB["Public / partner / browser"] --> REST["REST + JSON<br/>OpenAPI spec"]
  Q --> FE["Many UIs needing different shapes"] --> GQL["GraphQL or a BFF"]
  Q --> INT["Internal service to service,<br/>low latency, typed"] --> GRPC["gRPC + protobuf"]
  Q --> ASYNC["Fire-and-forget, fan-out,<br/>decoupled teams"] --> EVT["Events: Kafka / SNS / queues"]
  Q --> RT["Live updates to clients"] --> WS["SSE / WebSocket"]
```

| Style | Pros | Cons |
|---|---|---|
| REST | Simple, cacheable, universal | Over/under-fetching, chatty |
| GraphQL | Client picks fields, one round trip | Caching harder, N+1 resolvers (use DataLoader), query cost limits needed |
| gRPC | Fast binary, streaming, generated clients | Not browser-native, harder debugging |
| Events | Loose coupling, scalable fan-out | Eventual consistency, harder tracing, schema evolution |

**Sync vs async rule:** *synchronous for queries the user is waiting for, asynchronous for side effects* (emails, analytics, search indexing, downstream updates).

---

## 2. REST design checklist

```text
GET    /v1/orders?status=paid&cursor=abc&limit=20   list (cursor pagination)
GET    /v1/orders/{id}                               read
POST   /v1/orders               Idempotency-Key: ... create
PATCH  /v1/orders/{id}          If-Match: "etag"     partial update with optimistic concurrency
DELETE /v1/orders/{id}                               delete
POST   /v1/orders/{id}/cancel                        action that isn't plain CRUD
```

- Nouns for resources, plural, nested only one level.
- Consistent error format (RFC 9457 Problem Details):
```json
{ "type": "https://api.example.com/errors/insufficient-funds",
  "title": "Insufficient funds", "status": 409,
  "detail": "Balance 20.00 is less than 50.00", "traceId": "4bf92f..." }
```
- **Cursor pagination** over offset for large/changing data.
- Versioning: URL (`/v1`) or header; prefer **additive, backward-compatible changes** — add fields, never rename/remove without a deprecation window.

---

## 3. Idempotency (the most asked API topic)

```mermaid
sequenceDiagram
  participant C as Client
  participant API
  participant S as Idempotency store
  participant DB
  C->>API: POST /payments (Idempotency-Key k1)
  API->>S: insert k1 as IN_PROGRESS (unique)
  API->>DB: charge + save payment
  API->>S: k1 = DONE, store response
  API--xC: response lost (network timeout)
  C->>API: retry POST /payments (Idempotency-Key k1)
  API->>S: k1 exists and DONE
  API-->>C: return stored response, no second charge
```

Implementation: unique constraint on the key, store request hash (reject same key with different body), TTL (e.g. 24 h), and handle the IN_PROGRESS case (return 409 or wait).

---

## 4. Reliable events — the outbox pattern

Problem: "save to DB **and** publish to Kafka" — if one succeeds and the other fails, systems diverge (dual-write problem).

```mermaid
flowchart LR
  APP["Service"] -- "one DB transaction" --> T1[("orders table")]
  APP -- "same transaction" --> OB[("outbox table")]
  OB --> RELAY["Relay / CDC<br/>Debezium or poller"]
  RELAY --> K[["Kafka"]]
  K --> C1["Consumers<br/>(must be idempotent:<br/>at-least-once delivery)"]
```

**Delivery semantics:** at-most-once (may lose), **at-least-once** (may duplicate — the practical default; make consumers idempotent), exactly-once (only within limited scopes like Kafka transactions).

---

## 5. Sagas for multi-service workflows

```mermaid
flowchart LR
  O["Order created"] --> P["Reserve payment"]
  P --> I["Reserve inventory"]
  I --> SH["Create shipment"]
  I -. "fails" .-> CP["Compensate: refund payment"]
  CP --> CO["Cancel order"]
```

- **Choreography:** services react to each other's events — simple, but flow is hard to see.
- **Orchestration:** a coordinator (Temporal, Camunda, a state machine) drives steps — explicit, easier to monitor.

---

## 6. Same gRPC contract, three languages

```protobuf
service OrderService {
  rpc GetOrder (GetOrderRequest) returns (Order);
  rpc StreamOrderUpdates (OrderId) returns (stream OrderEvent);
}
```
Generate stubs → Java (`grpc-java`), Go (`protoc-gen-go-grpc`), TS (`@connectrpc` / `grpc-js`). The `.proto` file is the contract; use `buf` to lint and detect breaking changes in CI.

---

## 7. Interview questions

1. **How do you make POST idempotent?** — Idempotency key + unique store + stored response.
2. **How do you version an API without breaking clients?** — Additive changes, tolerant readers, deprecation headers, contract tests, `/v2` only for breaking changes.
3. **REST vs gRPC for internal calls?** — gRPC for low-latency typed internal traffic and streaming; REST where simplicity, caching or browser access matter.
4. **How do you publish an event reliably after a DB write?** — Transactional outbox + CDC/relay + idempotent consumers.
5. **Offset vs cursor pagination?** — Offset is slow on deep pages and skips/duplicates on inserts; cursor uses an indexed key and is stable.
