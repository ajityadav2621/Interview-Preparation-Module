# 03 — Microservices · Distributed Systems · Event-Driven · Caching

> JD: "Superior understanding of distributed systems architecture, microservices, asynchronous event-driven programming, and caching strategies."

## 1. Microservices — when and how
**Split by business capability / bounded context (DDD)**, not by technical layer. Each service owns its data. Start with a **modular monolith** unless you have team-scale/independent-deploy/scale-isolation reasons.

| Benefit | Cost |
|---|---|
| Independent deploys & scaling | Network calls, latency, partial failure |
| Team autonomy | Distributed transactions, data consistency |
| Tech heterogeneity (Python AI + Java core) | Observability, versioning, operational overhead |

**AI-product decomposition example:** Identity · Conversation · Orchestration (AI) · Retrieval · Ingestion · LLM Gateway · Billing/Usage · Notification · Admin.

### Communication
- **Sync** (REST/gRPC) for queries needing immediate answers; keep chains short (A→B→C→D multiplies latency & failure).
- **Async** (events/commands over Kafka/RabbitMQ/SQS) for side effects, fan-out, workflows.
- **Service mesh** (Istio/Linkerd): mTLS, retries, traffic splitting, telemetry — without app code.

## 2. Distributed systems fundamentals
- **Fallacies:** network is reliable, latency is zero, bandwidth infinite, topology doesn't change…
- **Time:** clocks drift → use logical clocks / version vectors / DB sequences for ordering, not wall time.
- **Consensus:** Raft (etcd, Consul, KRaft in Kafka) — leader election, log replication, majority quorum (2f+1 tolerates f failures).
- **Replication:** leader-follower (replication lag → read-your-writes issues), multi-leader, leaderless (quorums R + W > N).
- **Partitioning/sharding:** hash (even, no range queries), range (hot spots), **consistent hashing** (minimal reshuffling when nodes change; virtual nodes).
- **Delivery semantics:** at-most-once, at-least-once (+ idempotent consumers = effectively once), exactly-once (Kafka transactions within Kafka only).
- **Idempotent consumer:** store processed event ids (or use natural upsert keys).

## 3. Event-driven architecture
### Kafka essentials
- Topic → partitions (ordered log) → offsets. Ordering guaranteed **per partition** → choose key = `conversationId` / `tenantId` / `docId`.
- Consumer groups: each partition consumed by one member → parallelism ≤ partitions.
- Retention (time/size) or **compaction** (latest value per key — good for "current state" topics).
- Producer: `acks=all`, idempotent producer, batching, compression.
- Consumer: commit after processing (at-least-once), handle rebalances, **DLQ / retry topics** with backoff.
- Schema registry (Avro/Protobuf/JSON Schema) + compatibility rules.

### Patterns
| Pattern | Use |
|---|---|
| Event notification | "DocumentUploaded" → ingestion picks it up |
| Event-carried state transfer | Event includes data so consumers don't call back |
| Event sourcing | State = fold of events (audit-heavy domains) |
| CQRS | Separate write model and read models (e.g., usage events → aggregated dashboards) |
| Transactional outbox | Reliable publish with DB write (Debezium CDC relay) |
| Saga (choreography/orchestration) | Multi-service workflows with compensating actions |
| Competing consumers | Scale workers on a queue (embedding workers) |
| Claim check | Put big payload in S3, pass reference in event |

### Saga example (agent-initiated refund)
```
Orchestrator: ReserveRefund(order) → ok → IssuePayment → fail → CompensateReservation → notify human
Each step idempotent, each has a compensation, state persisted (Temporal / state table).
```

## 4. Caching strategies (deep)
| Strategy | Read path | Write path | Trade-off |
|---|---|---|---|
| Cache-aside | App reads cache, on miss reads DB and fills | App writes DB, invalidates cache | Simple; brief staleness; most common |
| Read-through | Cache loads from DB itself | — | Library support needed |
| Write-through | — | Write cache + DB synchronously | Consistent, slower writes |
| Write-behind | — | Write cache, async flush DB | Fast, risk of loss |
| Refresh-ahead | Proactively refresh hot keys before expiry | — | Good for predictable hot keys |

**Hard problems & answers:**
- **Stampede:** single-flight (Redis `SET key lock NX PX`), request coalescing, stale-while-revalidate, jittered TTLs.
- **Hot keys:** local in-process cache (Caffeine) in front of Redis, key replication.
- **Consistency:** delete-on-write + short TTL; versioned keys; CDC-driven invalidation.
- **Penetration** (queries for non-existent keys): cache negatives briefly, Bloom filter.
- **Eviction:** LRU/LFU (`allkeys-lfu` for skewed workloads), memory limits.

### LLM-specific caches
1. **Exact response cache:** key = hash(model, prompt_version, normalized messages, params, tenant). Only for deterministic settings (temp 0) & non-personalized content.
2. **Semantic cache:** embed query → vector search in cache index → if similarity ≥ ~0.95 AND same tenant/context scope → return cached answer. Risks: wrong answer for subtly different questions ("cancel order" vs "don't cancel order"), staleness, permission leaks. Mitigate: high threshold, scope keys by tenant + ACL, TTL, only for FAQ-type intents, measure false-hit rate.
3. **Embedding cache:** hash(text, model) → vector. Huge win in ingestion re-runs.
4. **Retrieval cache:** query → chunk ids (short TTL).
5. **Provider prompt caching / KV cache:** keep static prefix (system prompt, tools, docs) first and identical → cheaper & faster TTFT.

## 5. Resilience recap
Timeouts · retries w/ jitter & budgets · circuit breakers · bulkheads · rate limiting · load shedding · fallbacks · idempotency · health checks · graceful degradation · chaos testing.

## 6. Interview questions
1. Why is the dual-write (DB then Kafka) a bug, and how does the outbox fix it?
2. How do you guarantee ordered processing of messages within a conversation while scaling consumers?
3. Design a semantic cache and tell me how you'd know if it's hurting quality.
4. Explain consistent hashing and where you'd use it in this system.
5. A downstream service is slow and your thread pools are exhausted — walk me through the fix stack.
6. Monolith or microservices for a new 8-engineer AI product team? Defend.

---

## 7. Deep Flows

> Full end-to-end microservices flows (sync request, outbox, sagas, CQRS, resilience, mesh security, strangler migration) are in `04_microservices-deep-flows.md`.

### 7.1 Cache-aside read & write with stampede protection
```mermaid
sequenceDiagram
  autonumber
  participant A as App instance
  participant R as Redis
  participant DB as Database
  A->>R: GET product:42
  alt hit
    R-->>A: value
  else miss
    A->>R: SET lock:product:42 NX PX 3000
    alt got lock
      A->>DB: SELECT …
      DB-->>A: row
      A->>R: SET product:42 value EX 300±jitter
      A->>R: DEL lock:product:42
    else lock held by another instance
      A->>A: wait 50ms, retry GET (or serve stale copy)
    end
  end
  Note over A,DB: WRITE path → UPDATE DB first, then DEL product:42 (not SET), so next read reloads fresh data
```

### 7.2 Kafka consumer group rebalance
```mermaid
sequenceDiagram
  participant C1 as Consumer 1
  participant C2 as Consumer 2 (new pod)
  participant GC as Group coordinator (broker)
  C2->>GC: JoinGroup
  GC-->>C1: rebalance triggered
  C1->>C1: finish in-flight, commit offsets (onPartitionsRevoked)
  C1->>GC: JoinGroup
  GC-->>C1: assignment P0,P1,P2
  GC-->>C2: assignment P3,P4,P5
  Note over C1,C2: Cooperative-sticky assignor moves only needed partitions (less stop-the-world)
```
Pitfalls: long processing > `max.poll.interval.ms` → consumer kicked out → endless rebalances; fix with smaller batches, async processing with pause/resume, or bigger interval.
