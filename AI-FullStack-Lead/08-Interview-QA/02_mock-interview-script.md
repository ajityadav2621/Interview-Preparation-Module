# 02 — Mock Interview Loop (run it on yourself, timed, recorded)

A typical loop for this role: **(1)** Coding/DSA · **(2)** System design (AI product) · **(3)** Frontend deep dive · **(4)** AI/LLM deep dive · **(5)** Leadership/behavioral · **(6)** Hiring manager / architecture discussion.

---

## Round 1 — DSA (60 min, 2 problems)
**Problem A (medium, 20 min):** Given an array of request timestamps and a window W, return the maximum number of requests in any window of length W. *(Sort + sliding window / two pointers.)*
**Problem B (medium-hard, 35 min):** Given n tasks with dependencies and durations, return the minimum time to finish all with unlimited parallel workers. *(Topological sort + DP on DAG — LC 2050.)*
**Extensions the interviewer asks:** "What if timestamps arrive as a stream?" (deque) · "What if workers are limited to k?" (NP-hard in general → heuristic/greedy with PQ) · complexity.

Self-score: pattern identified < 3 min? brute force stated? clean code? tested edges? complexity right?

---

## Round 2 — System Design (60 min)
**Prompt:** "Design an AI knowledge assistant for a 20,000-employee company. It answers questions from Confluence, SharePoint and Jira, respects permissions, streams answers with citations, and can create Jira tickets on request."

**Expected flow:**
1. Clarify: users, QPS (~20 peak), latency (TTFT < 2 s), freshness (< 15 min), permissions model, data residency, actions allowed.
2. Estimates: 2M docs → ~20M chunks → ~40 GB vectors fp16 + index; ingestion rate; token cost/day.
3. APIs: `POST /chat (SSE)`, `POST /feedback`, connector webhooks.
4. Architecture: Diagram 1 + ingestion pipeline (Diagram 3) + agent tool for Jira with HITL confirm (Diagram 4).
5. Deep dives (pick 2–3): ACL filtering & sync; retrieval quality & evaluation; streaming & resilience; action safety (idempotency, confirmation, scoped OAuth tokens).
6. Ops: SLOs, dashboards, incident runbooks, cost controls.
7. Rollout: pilot team → eval gates → canary → org-wide; feedback loop.

**Curveballs:** "Permissions changed 2 minutes ago and the user still sees the doc — fix." · "Costs are 3× budget." · "The model provider has a 2-hour outage." · "Legal requires no data leaves the EU."

---

## Round 3 — Frontend Deep Dive (45 min)
1. Build (talk through or code) `useChatStream` with stop, retry, and per-frame flushing.
2. "The chat page INP is 400 ms on low-end Android — find and fix."
3. "Design the component library for chat: what primitives and patterns, how versioned, how accessible?"
4. "SSR vs RSC vs CSR for the conversation list and the chat pane — choose."
5. "How do you keep frontend and backend types in sync?"

---

## Round 4 — AI/LLM Deep Dive (45 min)
1. "Walk me through how an LLM generates a token and why long prompts increase TTFT."
2. "Design a prompt management and evaluation pipeline."
3. "Our RAG accuracy is 68%. Get it to 85%." (Expect: error analysis buckets → targeted fixes: parsing, chunking, hybrid, rerank, query rewrite, prompt, model.)
4. "Multi-agent system for generating a weekly sales report from CRM + data warehouse — framework choice, control, testing."
5. "Vector DB selection for 300M vectors with heavy metadata filtering."
6. "When would you self-host an open model? Show the cost math."

---

## Round 5 — Leadership (45 min)
Use STAR stories 1–10 from `07-Leadership`. Expect follow-ups: "What would you do differently?", "How did you measure it?", "What did the team learn?"

---

## Round 6 — Hiring Manager / Architecture (45 min)
- "What does your ideal engineering process look like for an AI product team of 8?"
- "First 90 days in this role?" → 30: learn system, people, metrics, quick wins (observability gaps); 60: architecture review + top risks, standards (PR/eval gates), roadmap with PM; 90: deliver a measurable improvement (latency/cost/quality), team rituals stable, mentoring plans.
- "How do you assess usage trends and make scaling recommendations?" → see `05-DevOps-MLOps/03` §5.
- Your questions for them: eval maturity, model/provider strategy, on-call setup, team composition, how success is measured in 6 months, biggest technical debt.

---

## Final-week checklist
- [ ] Redraw Diagram 1 and Diagram 2 from memory in < 5 min each
- [ ] Explain RAG pipeline + debugging ladder without notes
- [ ] Explain HNSW, hybrid search, RRF, reranking
- [ ] Explain transformer generation, KV cache, prefill/decode
- [ ] Do a cost estimate out loud in < 2 min
- [ ] Write `useChatStream` + FastAPI SSE endpoint from scratch
- [ ] Write production Dockerfile + K8s Deployment + HPA from memory
- [ ] Describe a CI pipeline with LLM eval gate
- [ ] Solve 2 mediums in 45 min (timed) × 5 sessions
- [ ] Re-solve 10 DP problems from different families
- [ ] Rehearse 10 STAR stories with numbers
- [ ] Prepare 5 smart questions for interviewers
