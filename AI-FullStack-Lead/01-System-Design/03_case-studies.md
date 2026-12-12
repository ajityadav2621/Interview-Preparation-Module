# 03 — System Design Case Studies (practice these out loud, 45 min each)

Each case: requirements → estimates → design → deep dives → failure modes → what interviewers probe.

---

## Case 1 — Design a ChatGPT-style enterprise assistant (multi-tenant, streaming)

**Clarify:** 200 enterprise tenants, 50k DAU, 20 msgs/user/day, SSO, chat history, file upload, answers grounded in company docs, 99.9% availability, TTFT p95 < 1.5 s, data must not leave region.

**Estimates:** 1M msgs/day ≈ 12 QPS avg, ~60 peak. Avg stream 12 s ⇒ ~720 concurrent streams at peak. Tokens: 3k in + 400 out ⇒ 3B in + 400M out/day ⇒ ~ $9k + $6k = $15k/day at $3/$15 — **cost is a first-class design concern** → routing + caching + prompt caching.

**Design:** Diagram 1. Next.js UI; gateway with SSO (OIDC); Chat API (FastAPI async or Spring WebFlux) streams SSE; orchestrator; LLM gateway with regional Azure OpenAI / Bedrock deployments + fallback; Postgres for conversations; pgvector/Qdrant per-tenant collections; Redis; Kafka for usage events.

**Deep dives:**
1. **Streaming at scale** — async server; LB least-connections; idle timeout > 120 s + heartbeats; on pod shutdown, drain streams (`preStop` sleep + grace period 120 s); persist partial assistant message every N tokens so a reconnect can resume.
2. **Conversation memory** — last K turns verbatim + rolling summary of older turns + retrieved long-term memories; token budgeter allocates: system 10%, history 25%, context 50%, answer 15%.
3. **Cost control** — router (small model for chit-chat/classification), semantic cache for FAQ-like questions, provider prompt caching on long static system prompts, per-tenant budgets.
4. **File upload** — pre-signed S3 upload → async ingestion → per-conversation ephemeral index; UI shows "processing" via WebSocket/SSE status events.

**Failure modes:** provider 429 storm (backoff + fallback deployment), vector DB slow (timeout → answer without context but disclose), runaway long answers (max_tokens), injection via uploaded doc (treat as data, output filters).

---

## Case 2 — Enterprise RAG over 10M documents with permissions

**Clarify:** SharePoint/Confluence/Jira/Drive, 10M docs → ~100M chunks, ACLs per doc, freshness < 15 min, citations required, 5k QPS? (No — usually ≤ 50 QPS; *ask*!)

**Estimates:** 100M × 1024 dims × 2 bytes (fp16) ≈ 200 GB + graph ⇒ needs sharded vector DB (Milvus/Qdrant cluster/Pinecone/Vespa) or PQ compression; BM25 in OpenSearch.

**Design:** connectors (webhooks + periodic delta sync) → Kafka → parse/chunk/embed workers (autoscale on lag) → vector DB sharded by tenant/space, metadata = ACL principals → query: resolve user's groups (cached 5 min) → filtered hybrid search → rerank → generate with citations.

**Deep dives:**
- **ACL filtering:** store `allowed_principals` array; at query time filter by user's principal set. For users in thousands of groups, use **group expansion caching** or **ACL hash buckets**. Never rely on LLM to hide content.
- **Freshness & deletes:** CDC events; tombstone chunks immediately on delete/permission change (security > freshness).
- **Quality:** structure-aware chunking (headings), parent-child retrieval, query rewriting, reranker, evals per source.
- **Re-embedding with a new model:** dual-write to new index, backfill, shadow-evaluate, flip alias, drop old.

**Probe questions:** "Permissions changed 1 minute ago — can the user still see the doc?", "How do you evaluate retrieval quality?", "How do you handle tables in PDFs?"

---

## Case 3 — Multi-agent platform (customer-support automation)

**Clarify:** agents read tickets, look up orders, issue refunds < $100 autonomously, escalate others; audit required; 10k tickets/day.

**Design:** event-driven — `ticket.created` → triage agent (classify intent, urgency) → supervisor routes to specialist agents (orders, billing, tech) → tools via MCP servers with service accounts *scoped per action* → policy engine (OPA) checks refund amount → HITL queue for above-threshold actions → response drafted → QA critic agent → send or human review.
**Durability:** LangGraph with Postgres checkpointer or Temporal workflows (retries, timeouts, signals for human approval).
**Guardrails:** max 15 steps, token budget per ticket, idempotency key per tool action, allow-listed tools per agent, full trace stored for audit.
**Evaluation:** replay 500 historical tickets nightly; metrics: resolution accuracy, wrong-action rate (must be ~0), escalation rate, cost/ticket, CSAT.

**Probe:** "Agent loops forever?", "Refund issued twice?" (idempotency), "How do you test agents?" (simulation with mocked tools + scenario suites + LLM judge + golden trajectories).

---

## Case 4 — Real-time AI code-review / document-copilot (collaborative editor)

WebSocket for presence & edits (CRDT — Yjs), separate SSE/WS channel for AI suggestions; debounce triggers (idle 800 ms); cancel stale requests via AbortController + server cancellation; small fast model for inline completions (TTFT < 300 ms), larger model on demand; cache by content hash; diff rendering.

---

## Case 5 — Predictive + generative: personalized recommendations with explanations

Two-stage recsys: candidate generation (embeddings/ANN, collaborative filtering) → ranking model (GBDT / deep ranking in PyTorch) → re-ranking business rules → LLM generates natural-language "why this" explanation (cached per item-segment pair, not per user — cost!). Feature store for online/offline consistency; A/B testing; drift monitoring.

---

## Case 6 — LLM evaluation & prompt-management platform (internal tooling)

Prompt registry (versioned, environments, approvals) → dataset management (golden sets, production samples with PII scrubbed) → eval runners (parallel, cached) → scorers (exact match, regex, embedding similarity, LLM-judge with rubric, RAGAS) → reports diffed against baseline → CI gate → online monitoring (sampled production traces scored nightly) → feedback loop to datasets.

---

## Case 7 — Usage analytics & capacity planning (from the JD: "assess usage and utilization trends")

Every request emits a `usage` event (tenant, feature, model, tokens, latency, cost, cache hit) → Kafka → stream aggregation (Flink / ksqlDB) for real-time budgets → warehouse for trends. Dashboards: tokens/day per tenant, cost per feature, p95 by model, cache hit rate, GPU utilization (if self-hosted). Recommendations framework: when monthly token spend on a model > $X and quality of a cheaper/self-hosted model within 2% on evals → migrate; when GPU utilization < 30% → consolidate; when p95 driven by retrieval → add replicas/tune ef.

---

## Universal deep-dive probes (prepare an answer for each)
1. How do you make streaming survive deploys and pod restarts?
2. How do you version prompts and roll them out safely? (Feature flag + canary + online eval.)
3. How do you guarantee tenant isolation in every layer?
4. What happens when the LLM returns malformed JSON? (Structured outputs / constrained decoding → validate → repair-retry once → fallback.)
5. How do you cut cost by 50% without hurting quality?
6. How do you detect quality regressions in production?
7. How do you handle a 10× traffic spike from one customer?
