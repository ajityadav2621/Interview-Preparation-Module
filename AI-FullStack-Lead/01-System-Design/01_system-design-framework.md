# 01 — System Design Framework (how a Lead/Architect runs a 45–60 min design round)

## 1. The 7-step script (use it every time)

| Step | Time | What you do | What you say |
|---|---|---|---|
| 1. Clarify | 5 min | Functional reqs, users, non-functional (scale, latency, availability, compliance, cost) | "Before drawing, let me pin down who uses it and what 'fast' means." |
| 2. Estimate | 3–5 min | QPS, storage, tokens, cost, bandwidth | "~5k DAU × 20 msgs = 100k msgs/day ≈ 1.2 QPS avg, 10 QPS peak." |
| 3. API & data model | 5 min | Key endpoints, events, entities | `POST /conversations/{id}/messages` (SSE) |
| 4. High-level design | 10 min | Boxes & arrows, happy path | Diagram 1 from basics/07 |
| 5. Deep dives | 15 min | 2–3 hardest parts (interviewer usually picks) | RAG quality, streaming, multi-tenancy, cost |
| 6. Scale & reliability | 5–10 min | Bottlenecks, caching, sharding, failure modes, observability | "If provider A 429s, gateway fails over to B within 200 ms." |
| 7. Wrap-up | 2–3 min | Trade-offs, what you'd do next, rollout plan | "V1 ships hosted LLM; V2 evaluates self-hosted for cost at > X tokens/day." |

## 2. Non-functional requirement checklist for AI products
- **Latency:** TTFT p95, full-response p95, retrieval p95.
- **Throughput:** concurrent streams, tokens/min against provider TPM/RPM limits.
- **Availability:** 99.9% = 43 min downtime/month. Provider outages are *your* outages unless you have fallbacks.
- **Quality:** groundedness, accuracy on golden set, hallucination rate.
- **Cost:** $/request, $/user/month, budget alarms.
- **Security & compliance:** tenant isolation, PII, data residency, audit logs, model provider data-retention terms (zero-retention agreements).
- **Explainability:** citations, traces.
- **Evolvability:** swap models/vector stores without rewrites.

## 3. Back-of-envelope cheat sheet
- 1 day ≈ 86,400 s ≈ 10⁵ s. 1M/day ≈ 12 QPS. Peak ≈ 2–5× avg.
- 1 token ≈ 4 chars. 1 page ≈ 500 tokens. 1 PDF of 20 pages ≈ 10k tokens ≈ 20 chunks of 500.
- 1M chunks × 1536 dims × 4 bytes = **6.1 GB** raw vectors (+ ~1.5–2× for HNSW graph). With 768 dims and float16 → ~1.5 GB.
- Embedding cost: 1M chunks × 500 tokens = 500M tokens × $0.02/M ≈ **$10** (cheap!). Re-indexing is cheap in $, expensive in time & rate limits.
- Concurrent streams = QPS × avg stream duration. 10 QPS × 15 s = **150 concurrent open connections**.
- Provider limits: e.g., 2M TPM → at 3k tokens/request ⇒ ~660 requests/min ≈ 11 QPS. **Rate limits are often your real ceiling** → multiple deployments/regions/providers.

## 4. Core building blocks & when to reach for them
| Need | Block | Notes |
|---|---|---|
| Absorb spikes / decouple | Queue (SQS, RabbitMQ) | Work queues, retries, DLQ |
| Event log / replay / fan-out | Kafka | Partitions, consumer groups, ordering per key |
| Fast reads | Cache (Redis) | Cache-aside, TTL, stampede control |
| Search text | OpenSearch/Elastic | BM25, filters, aggregations |
| Semantic search | Vector DB | ANN + filters |
| Durable workflows | Temporal, Step Functions, LangGraph checkpoints | Long-running agents, retries, human approvals |
| Large files | Object storage + CDN | Pre-signed URLs |
| Real-time push | SSE / WebSocket + pub/sub (Redis) | Sticky sessions or shared pub/sub across pods |
| Config/feature rollout | Feature flags (LaunchDarkly, Unleash) | Prompt/model rollouts too |

## 5. Scaling playbook
1. **Vertical** first (cheap, simple).
2. **Stateless app tier** + horizontal scaling behind LB (move session to Redis).
3. **Cache** hot reads; **CDN** static.
4. **Read replicas**; then **partition/shard** (by tenant id — natural for B2B AI SaaS).
5. **Async** anything not needed for the response (analytics, eval, indexing).
6. **Bulkheads**: separate pools/queues for interactive chat vs batch summarization so batch can't starve chat.
7. **Backpressure**: bounded queues, 429 with `Retry-After`, admission control by token budget.

## 6. Reliability patterns
- **Timeouts** everywhere (connect + read + total). LLM: separate TTFT timeout from total timeout.
- **Retries** with exponential backoff + jitter, only on retryable errors, with **retry budgets** (≤ 10% extra load).
- **Circuit breaker** (closed → open → half-open).
- **Fallbacks:** secondary provider, smaller model, cached answer, graceful "degraded mode" message.
- **Idempotency keys** for POSTs that trigger side effects (agent actions!).
- **Hedged requests** for tail latency (send second request after p95 delay — careful: doubles LLM cost; use for retrieval, not generation).
- **Graceful degradation:** reranker down → skip rerank; vector DB down → BM25 only.

## 7. Trade-off phrases that sound senior
- "This is a **one-way door**, so I'd spend more time here; that one is a **two-way door**, ship and iterate."
- "I'd start with **pgvector** because we already run Postgres and are under 10M vectors; the **migration trigger** to a dedicated vector DB is p95 > 100 ms or > 50M vectors."
- "**Consistency** for billing/token quotas, **eventual** for analytics."
- "We **buy** the LLM, **build** the orchestration and evals — that's our moat."

---

## 8. Deep Flow: how to move through a design round
```mermaid
flowchart TD
  S[Prompt given] --> C1[Clarify functional scope<br/>who, what, top 3 use cases]
  C1 --> C2[Clarify NFRs<br/>scale, latency, availability, cost, compliance]
  C2 --> EST[Estimate: QPS, concurrency, storage, tokens, $]
  EST --> API[APIs + data model + events]
  API --> HLD[High-level diagram: happy path end to end]
  HLD --> ASK{Ask: which area to deep dive?}
  ASK --> DD1[Deep dive 1: hardest component]
  ASK --> DD2[Deep dive 2: data/consistency]
  ASK --> DD3[Deep dive 3: AI quality / cost]
  DD1 & DD2 & DD3 --> FAIL[Failure modes + observability]
  FAIL --> SCALE[10× scale: what breaks first?]
  SCALE --> WRAP[Trade-off summary + rollout + next steps]
```
