# 01 — LLM Engineering & Prompt-Engineering Pipelines

## 1. Prompt anatomy (production)
```
[System]   role, goals, constraints, output format, refusal policy, safety rules   ← stable → cacheable prefix
[Tools]    JSON schemas of callable functions                                       ← stable
[Context]  retrieved chunks with ids, delimited (<doc id="..."> … </doc>)           ← per request
[Examples] few-shot pairs (optional, can be retrieved dynamically)
[History]  summarized older turns + last K turns
[User]     current question
```
**Principles:** be explicit and specific; give the model an out ("If the answer isn't in the documents, say so"); specify format (JSON schema); put instructions before content and restate key ones at the end for long contexts; delimit untrusted content; prefer positive instructions; use examples that cover edge cases.

## 2. Prompting techniques
| Technique | When |
|---|---|
| Zero-shot with clear instructions | Default |
| Few-shot | Format/style consistency, classification |
| Chain-of-thought / "think step by step" / reasoning models | Multi-step reasoning (hide reasoning from users if needed) |
| Self-consistency | Sample N, majority vote — accuracy ↑, cost ×N |
| Decomposition / prompt chaining | Break task into steps (extract → verify → write) |
| ReAct | Reasoning + tool use |
| Reflection / critique-revise | Quality-critical outputs |
| Structured outputs (JSON schema / function calling / constrained decoding) | Anything parsed by code |
| Role/persona | Tone |
| Meta-prompting / DSPy-style optimization | Automatically tune prompts against an eval set |

## 3. Structured output pipeline
```python
from pydantic import BaseModel, Field
class Ticket(BaseModel):
    category: Literal["billing", "tech", "account", "other"]
    urgency: int = Field(ge=1, le=5)
    summary: str = Field(max_length=280)

resp = client.chat(model=M, messages=msgs, response_format=json_schema(Ticket))  # constrained if supported
try:
    t = Ticket.model_validate_json(resp.text)
except ValidationError as e:
    resp = client.chat(model=M, messages=msgs + [assistant(resp.text), user(f"Fix to match schema: {e}")])
    t = Ticket.model_validate_json(resp.text)      # 1 repair attempt, then fallback/escalate
```

## 4. "Prompt engineering pipelines" — treat prompts like software
```mermaid
flowchart LR
  A[Prompt template in repo<br/>Jinja + variables + version] --> B[PR review]
  B --> C[Offline eval in CI<br/>golden set + LLM judge + regressions]
  C --> D[Prompt registry<br/>version → env]
  D --> E[Feature flag rollout<br/>5% → 50% → 100%]
  E --> F[Online eval + feedback<br/>sampled traces scored]
  F --> G[Failure cases → dataset] --> C
```
- Store: template, model, params, tools, version, owner, changelog.
- Every trace logs `prompt_version` so quality/cost can be sliced by version.
- Tools: LangSmith, Langfuse, PromptLayer, Humanloop, or in-house (Postgres + Git).

## 5. Context engineering & memory
- **Token budgeting:** allocate per section; truncate history first, then low-ranked chunks.
- **Conversation memory:** buffer window; summary memory; entity/fact memory (extract facts → store → retrieve); vector memory of past conversations.
- **Lost-in-the-middle:** order best chunks first/last; fewer, better chunks beat more chunks.
- **Prompt caching:** keep prefix identical across requests (don't inject timestamps at top!).

## 6. Model selection & routing
| Criterion | Questions |
|---|---|
| Quality | Eval score on *your* dataset, not leaderboards |
| Latency | TTFT, tokens/sec for your prompt sizes |
| Cost | $/1M in/out, caching discounts, batch APIs (~50% off for async) |
| Context length | Needed? Or better retrieval? |
| Capabilities | Tool calling reliability, JSON mode, vision, reasoning |
| Compliance | Region, data retention, BAA/DPAs, self-hosting needs |

**Routing strategies:** rules by task type; classifier/small-LLM router predicts difficulty; cascade (try cheap model → verify confidence → escalate); per-tenant tier.

## 7. Safety & security (OWASP LLM Top 10 essentials)
- **Prompt injection (direct & indirect):** can't be fully solved by prompting. Defense in depth: privilege separation (LLM has least-privileged tools), treat all retrieved/tool content as untrusted, input classifiers, output validation, HITL for sensitive actions, never put secrets in prompts, separate "planner sees untrusted data" from "executor with privileges" (dual-LLM pattern).
- **Insecure output handling:** escape/sanitize HTML, never `eval` model output, parameterized SQL for text-to-SQL (read-only role, allow-listed tables, row limits).
- **Sensitive data disclosure:** PII redaction before sending, zero-retention endpoints, tenant-scoped retrieval.
- **Excessive agency:** minimal tools/permissions, confirmations.
- **Unbounded consumption:** max_tokens, rate limits, budgets, timeouts, input size limits.
- **Jailbreaks / harmful content:** moderation APIs, policy classifiers.

## 8. Evaluation (LLMOps core)
| Layer | Metrics | How |
|---|---|---|
| Unit-level | JSON validity, regex, exact match, classification F1 | Deterministic checks |
| RAG retrieval | Recall@k, MRR, nDCG, context precision | Labeled query→relevant-chunk pairs |
| RAG generation | Faithfulness/groundedness, answer relevance, citation accuracy | LLM-as-judge (RAGAS, DeepEval), human spot checks |
| Task success | Resolution rate, tool-call correctness, trajectory match | Scenario suites, simulators |
| Safety | Injection success rate, toxicity, PII leaks | Red-team datasets |
| Ops | TTFT, p95, cost, error/refusal rate | Telemetry |
| User | 👍/👎, edits, retention, CSAT | Product analytics |

**LLM-as-judge hygiene:** clear rubric with scores defined, pairwise comparisons for A/B, randomize order (position bias), use a strong judge model, calibrate against human labels (agreement ≥ 0.8), watch verbosity bias.

## 9. Latency optimization checklist
Stream; smaller/faster model for sub-steps; parallelize independent calls; reduce prompt tokens (prefill time); prompt caching; limit max_tokens; speculative/parallel tool calls; colocate region; semantic cache; precompute (summaries at ingestion); skip query rewrite for first turns.

## 10. Cost optimization checklist
Routing/cascades, caching (all layers), prompt compression (shorter system prompts, fewer chunks, summarizing history), batch API for offline jobs, distillation/fine-tune small model for high-volume narrow tasks, self-host when volume justifies (GPU utilization > ~50% sustained), budgets & alerts per tenant/feature.

## 11. Interview questions
1. How do you version, test, and roll out a prompt change?
2. How do you defend against indirect prompt injection in a RAG + tools system?
3. The model returns invalid JSON 3% of the time. Fix it.
4. Cut LLM spend 40% without quality loss — your plan.
5. How do you validate that an LLM-as-judge is trustworthy?

---

## 12. Deep Flow: one call through the LLM gateway
```mermaid
sequenceDiagram
  autonumber
  participant O as Orchestrator
  participant G as LLM Gateway
  participant B as Budget/quota (Redis)
  participant C as Cache (exact + semantic)
  participant RTR as Router
  participant P1 as Provider A
  participant P2 as Provider B
  participant T as Telemetry (Kafka/OTel)
  O->>G: chat(model_alias="smart", messages, tenant, feature, max_tokens)
  G->>G: PII redaction + input size limits
  G->>B: reserve est. tokens for tenant (atomic)
  B-->>G: ok (or 429 budget exceeded)
  G->>C: lookup hash / semantic
  C-->>G: miss
  G->>RTR: resolve alias "smart" → [A:large, B:large, A:small] by health, cost, region
  G->>P1: stream request (timeout TTFT 3s)
  P1-->>G: 429 Retry-After 2
  G->>G: breaker A failure++ ; failover
  G->>P2: stream request
  P2-->>G: tokens…
  G-->>O: tokens… (normalized event format)
  P2-->>G: done(usage)
  G->>B: reconcile actual tokens
  G->>C: store if cacheable
  G->>T: usage event {tenant, feature, model, tokens, cost, ttft, provider, fallback=true}
```
