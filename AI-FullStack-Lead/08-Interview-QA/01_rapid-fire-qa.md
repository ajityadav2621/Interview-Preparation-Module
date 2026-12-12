# 01 — Rapid-Fire Q&A (model answers, 30–90 seconds each)

## Architecture & System Design
**Q: Why an LLM gateway?**
A: Single control point for routing, fallback across providers, caching, per-tenant quotas and budgets, key management, observability of tokens/cost/latency, and policy (PII, region). Without it, every service re-implements retries and nobody knows the bill until month-end.

**Q: How do you get TTFT under 1.5 s?**
A: Stream; parallelize retrieval legs and guardrails; skip query rewrite on first turns or use a small fast model; cache query embeddings; cap rerank candidates; keep prompts lean and cacheable (static prefix first); co-locate region; route to faster models for simple intents; measure per-span with traces.

**Q: Monolith or microservices for a new AI product?**
A: Modular monolith for the core plus a separate Python AI service because of language/runtime differences and independent scaling. Split further only when team boundaries or scaling profiles demand it.

**Q: How do you ensure tenant isolation?**
A: Tenant id from the auth token, never the body; enforced in data access layer (RLS in Postgres, mandatory filter in vector queries, namespaces per tenant for large ones); cache keys scoped by tenant; automated cross-tenant leakage tests; audit logs.

**Q: SSE or WebSocket for chat?**
A: SSE-framed HTTP streaming over POST — simple, proxy-friendly, cancel via abort. WebSocket when bi-directional mid-stream interaction is needed (voice, collaboration, interactive agents).

## Frontend
**Q: Rendering 80 tokens/s without jank?**
A: Buffer tokens in a ref, flush once per animation frame into a store; memoize completed messages; only the streaming message subscribes; incremental markdown parsing; heavy highlighting in a worker after completion; virtualize long histories.

**Q: Redux vs Zustand?**
A: Server state goes to TanStack Query/RSC regardless. For client state, Zustand for most apps (minimal API, selector-based subscriptions); Redux Toolkit for large teams needing strict patterns, devtools/time-travel and middleware-heavy flows.

**Q: RSC vs SSR?**
A: SSR renders client components to HTML on the server and hydrates them; RSC are components that only ever run on the server and ship zero JS, streaming a serialized tree. They complement each other in the App Router.

## Backend
**Q: Idempotency for agent actions?**
A: Each tool call carries an idempotency key derived from run id + step id; the tool service stores key → result; retries return the stored result. Combined with approvals for high-risk actions.

**Q: Outbox pattern?**
A: Write the business row and the event row in the same DB transaction; a relay (polling or Debezium CDC) publishes events to Kafka; consumers are idempotent. Eliminates dual-write inconsistency.

**Q: Retries for LLM calls?**
A: Only retryable errors (timeouts, 429, 5xx), exponential backoff with jitter, respect Retry-After, cap attempts, retry budget, and never retry silently after tokens have been streamed to the user. Fallback to another provider/model via circuit breaker.

## AI / RAG / Agents
**Q: The RAG bot answers wrongly — debug.**
A: Isolate: is the answer in the corpus → parsed correctly → retrieved in top-50 → survives rerank → used faithfully by the model. Check traces for retrieved chunks; run the retrieval eval set; fix the earliest failing stage.

**Q: Hybrid search — why?**
A: Dense embeddings capture meaning; BM25 captures exact tokens like IDs, error codes, names. Fuse with RRF, then rerank with a cross-encoder.

**Q: Chunk size?**
A: Start 300–800 tokens with structure-aware splitting and section headers; validate via retrieval recall on a labeled set; consider parent-child retrieval to decouple match precision from context richness.

**Q: Fine-tune vs RAG?**
A: RAG for knowledge that changes, needs citations or permissions. Fine-tune for behavior: format, tone, domain style, or distilling a large model into a small cheap one for a narrow high-volume task.

**Q: Prevent prompt injection?**
A: Can't be prompted away; defense in depth: least-privilege tools acting as the user, treat retrieved/tool content as data with delimiters, input/output classifiers, schema-validated outputs, HITL for side effects, egress allow-lists, and red-team test suites in CI.

**Q: When not to use agents?**
A: When the steps are known — use a deterministic workflow with LLM calls at specific nodes. Agents for open-ended tasks, always bounded by steps, budget, permissions and approvals.

**Q: How do you evaluate LLM features?**
A: Golden datasets per feature, deterministic checks + LLM-as-judge calibrated to human labels, RAG metrics (context recall/precision, faithfulness), safety suites, CI regression gates, online sampling of production traces and user feedback loops.

**Q: HNSW knobs?**
A: M (graph degree, memory/recall), ef_construction (build quality), ef_search (query-time recall/latency). Tune ef_search to hit target recall at the latency budget.

**Q: Semantic cache risks?**
A: False hits on subtly different questions, stale answers, cross-tenant leakage. Mitigate with high threshold, tenant/ACL-scoped keys, TTLs, intent allow-list, and measuring false-hit rate via sampled judge evaluation.

## DevOps / MLOps
**Q: Deploy without dropping streams?**
A: preStop sleep for LB deregistration, readiness flips to false, server stops accepting new streams but finishes in-flight ones within a long terminationGracePeriod, maxUnavailable 0, clients can resume via persisted partial messages.

**Q: Scale on what metric?**
A: For streaming proxies: active connections/streams or in-flight requests, not CPU. For ingestion workers: queue lag via KEDA. For GPU inference: queue depth / GPU utilization / tokens per second.

**Q: Quality gate on prompts in CI?**
A: Small fixed golden set run on prompt/model changes, compared to main's baseline with a tolerance; full suite nightly; results posted to PR; failure blocks merge.

## DSA (verbal)
**Q: When does sliding window fail?** When the window condition isn't monotonic — e.g., sums with negative numbers. Use prefix sums + hash map.
**Q: Combinations vs permutations in coin change?** Coins in the outer loop counts combinations; amount in the outer loop counts permutations.
**Q: Why Dijkstra fails with negative edges?** A finalized node could later be improved via a negative edge; use Bellman-Ford (or Johnson's).
**Q: How to detect a cycle in a directed graph?** Three-color DFS (gray = in stack) or Kahn's algorithm (processed count < n).
