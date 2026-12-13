# 15 — Backend, Architect & LLM Interview Playbook

> How to structure answers so you sound like a senior engineer or architect, every time.

---

## 1. The interview loop

```mermaid
flowchart LR
  A["Screen"] --> B["Coding / DSA"]
  B --> C["Language + framework deep dive<br/>Java / Go / TS"]
  C --> D["System design"]
  D --> E["Architecture / past project deep dive"]
  E --> F["Behavioural + leadership"]
```

---

## 2. Concept answers — "DIET" (Define, Internals, Example, Trade-offs)

**Q: What is a circuit breaker?**
- **Define:** "A wrapper around remote calls that stops calling a dependency once its failure rate crosses a threshold."
- **Internals:** "Closed → counts failures in a sliding window; Open → fails fast for a wait period; Half-open → lets trial calls through and decides."
- **Example:** "Our pricing service went down; the breaker opened in 5 s, we served cached prices, checkout stayed up."
- **Trade-offs:** "Thresholds need tuning; too sensitive causes flapping. Combine with timeouts and bulkheads; retries must not fight it."

---

## 3. Debugging / scenario answers — "SCOPE"

| Step | Say |
|---|---|
| **S**ymptoms | "First I'd confirm the impact: which endpoints, which users, since when, error rate or latency?" |
| **C**hanges | "What changed — deploy, config, traffic, data volume, a dependency?" |
| **O**bserve | "Dashboards (RED/USE), traces of slow requests, logs by trace id, DB slow-query log." |
| **P**rotect | "Mitigate first: rollback, feature flag off, scale out, shed load." |
| **E**liminate root cause | "Fix, add a test and an alert, write a blameless postmortem." |

**Q: "Orders API p99 jumped from 200 ms to 3 s."**
> "I'd check whether it's all endpoints or one, and whether it lines up with a deploy or traffic spike. Traces will show which span grew — say it's the DB. Then pool metrics: if wait time is high, connections are exhausted, maybe a new query is slow or a transaction now calls an external API. `EXPLAIN ANALYZE` on the top slow query might show a missing index after a data growth. Mitigation: rollback or add the index concurrently; long term: query review in CI and a p99 SLO alert."

---

## 4. Concurrency questions — answer in layers

**Q: "Two users buy the last item at the same time."**
1. **In memory**: not enough — we run many instances.
2. **Database**: atomic conditional update `UPDATE stock SET qty = qty - 1 WHERE id = ? AND qty > 0` → check rows affected.
3. **Retries**: idempotency key on the order so a retried request doesn't buy twice.
4. **Scale**: for flash sales, pre-allocate stock in Redis with atomic `DECR` and reconcile, or queue orders per item (single writer).
5. **UX**: return 409 with a clear message.

---

## 5. Language-specific rapid fire

**Java**
1. HashMap internals: array of buckets, hash → index, linked list → red-black tree after 8 collisions, resize at 0.75 load factor.
2. `volatile`: visibility + ordering, not atomicity.
3. Virtual threads: cheap threads unmounted on blocking I/O; still limited by pools of real resources.
4. `@Transactional` pitfalls: self-invocation, checked exceptions, private methods.
5. GC choice: G1 default, ZGC for low pause.

**Go**
1. Goroutine vs thread: M:N scheduling, 2 KB stacks.
2. Channels: unbuffered = hand-off, buffered = queue; closing signals completion.
3. `context`: cancellation + deadlines through the call tree.
4. Race detector: `go test -race`.
5. Interfaces are satisfied implicitly; accept interfaces, return structs.

**TypeScript / Node**
1. Event loop phases; microtasks between phases.
2. Never block the loop; worker threads or queues for CPU work.
3. Validate at runtime (Zod) — types vanish.
4. Bounded concurrency with `p-limit`.
5. Scale with multiple processes behind a load balancer.

---

## 6. LLM / RAG rapid fire

1. RAG vs fine-tune: knowledge vs behaviour.
2. Hybrid search: vectors for meaning, BM25 for exact terms.
3. Reranker: cross-encoder re-scores top candidates.
4. Chunking: by structure, with overlap and metadata.
5. Permissions: filter at retrieval time.
6. Hallucination control: grounding, citations, "I don't know", evals.
7. Cost: routing, caching, shorter context, batch.
8. Agents: tools with least privilege, approvals, step limits, traces.
9. Evals: retrieval metrics + faithfulness + regression gate in CI.
10. Prompt injection: treat retrieved and model text as untrusted data.

---

## 7. Behavioural — STAR with numbers and "I"

Prepare stories for: a scaling win, a production incident, a design you pushed back on, a migration (monolith → services, or DB migration), mentoring, a failure and what you changed, an AI feature you shipped and how you evaluated it.

---

## 8. Phrases that signal seniority

| Junior-sounding | Senior / architect-sounding |
|---|---|
| "I'd use Kafka." | "I'd make the side effects async so checkout latency doesn't depend on email or analytics; Kafka fits because we need replay and multiple consumers." |
| "Add a cache." | "The read/write ratio is 50:1 and staleness of 60 s is acceptable, so cache-aside with a 60 s TTL plus delete-on-write; I'd watch hit rate and protect against stampedes with single-flight." |
| "Use microservices." | "Start modular; extract a service when a module needs independent scaling or a separate team's release cadence." |
| "It's fast." | "p99 is 180 ms at 2,000 req/s, measured with production-like data." |
| "Make it secure." | "AuthN at the gateway with OIDC, object-level authZ in the service, tenant filter in every query, secrets in Vault." |

---

## 9. Final checklist before any answer

- Did I **clarify** requirements and scale?
- Did I state **trade-offs** and alternatives?
- Did I mention **failure modes** (timeouts, retries, idempotency)?
- Did I mention **observability** (how we'd know)?
- Did I mention **security** and **cost** where relevant?
- Did I use a **real example or a number**?

---

## 10. Questions to ask the interviewer

- "What are your biggest reliability or scaling pains right now?"
- "How are architecture decisions made and recorded?"
- "How do you evaluate LLM features before release?"
- "What does on-call look like, and what's your incident frequency?"
