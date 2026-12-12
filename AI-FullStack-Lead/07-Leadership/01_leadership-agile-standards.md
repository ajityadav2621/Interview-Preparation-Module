# 01 — Engineering Leadership · Agile · Standards · Mentoring

> JD: "3+ years leading technical teams", "leading engineering sprints, mentoring mid-to-senior frontend and backend developers, ultimate system-level SME", "establish rigorous engineering standards", "SOPs".

## 1. What "Lead/Architect" interviewers are scoring
| Dimension | Evidence they want |
|---|---|
| Technical judgment | Trade-off reasoning, reversible vs irreversible decisions, simplicity |
| Ownership | You drove outcomes end-to-end, including production |
| Influence | Aligned PMs/design/other teams without authority |
| Raising the bar | Standards, reviews, tooling that made *everyone* better |
| People growth | Mentees promoted / took ownership |
| Delivery | Predictable sprints, scope management, risk handling |
| Communication | Clear written docs (RFCs/ADRs), crisp exec summaries |

## 2. Standards you should be able to describe as "what I put in place"
### Code quality
- Style automation (Prettier/ESLint, ruff/black, Spotless/Checkstyle) → no style debates in review.
- Strict typing (TS strict, mypy, Java nullness annotations).
- Architecture rules as tests (ArchUnit, dependency-cruiser, import-linter).
- PR size guideline (< 400 LOC), PR template, CODEOWNERS, 1–2 required reviewers.

### Code review guidelines (share with team)
1. Correctness & tests first; then design; then readability; nits last and labeled "nit:".
2. Review within 1 business day; author responds to all comments.
3. Ask questions, don't command ("What happens if the provider times out here?").
4. Approve with suggestions when risk is low; block only for correctness/security/architecture.
5. For AI code: check prompt changes have eval results; check untrusted-input handling; check cost implications (max_tokens, loops).

### Testing strategy (test pyramid + AI layer)
```
            ▲ Few     E2E (Playwright) — critical journeys
            │         LLM eval suites — golden sets, judge scores, regression thresholds
            │         Contract tests (Pact / OpenAPI diff)
            │         Integration (Testcontainers: Postgres/pgvector, Kafka, Redis; WireMock for LLM APIs)
            ▼ Many    Unit tests — pure logic, prompt builders, parsers, reducers
```
Plus: load tests (k6/Locust) before launches, chaos tests for fallbacks, security tests (SAST/DAST, prompt-injection red-team set).

### Version control & release
Trunk-based, short-lived branches, feature flags, conventional commits, semantic versioning, automated changelog, protected main.

### Documentation
- **ADR (Architecture Decision Record):** context → decision → alternatives → consequences. One per significant decision.
- **RFC/design doc** for cross-team changes: problem, goals/non-goals, design, alternatives, risks, rollout, metrics.
- **Runbooks** per service; **onboarding guide**; API docs generated from OpenAPI.

```markdown
# ADR-012: Use pgvector instead of a dedicated vector DB for v1
Status: Accepted (2026-03-02)
Context: 3M chunks, 40 QPS peak, team already operates Postgres, need ACL joins and transactions.
Decision: pgvector HNSW (m=16, ef_construction=128) on a dedicated read replica.
Alternatives: Qdrant (better filtering at scale, new ops burden), Pinecone (cost, data residency).
Consequences: + one datastore, SQL joins for ACL; − scaling ceiling. Revisit trigger: > 30M vectors or p95 > 120 ms.
```

## 3. Agile delivery as a lead
- **Sprint ceremonies:** planning (capacity-based, include tech debt ~20%), daily standup (blockers, not status theater), refinement (acceptance criteria, spikes for unknowns), review/demo, retro (1–2 actionable improvements, tracked).
- **Estimation:** story points or t-shirt sizes; track velocity for forecasting, not performance evaluation.
- **AI work is uncertain:** use **time-boxed spikes** and **eval-driven milestones** ("reach 85% faithfulness on golden set") rather than fixed feature deadlines.
- **Metrics (DORA):** deployment frequency, lead time for changes, change failure rate, MTTR. Plus product metrics and AI quality metrics.
- **Managing scope:** MoSCoW, cut scope not quality, communicate early with options ("we can ship X by Friday or X+Y by next Wednesday").
- **Technical debt:** debt register, tie paydown to business risk, "boy-scout rule".

## 4. Mentoring mid-to-senior engineers
- Growth plans tied to career ladder competencies; quarterly goals.
- Delegate **ownership** of meaningful areas (e.g., "you own the retrieval service and its SLOs").
- Pair on design docs; let them present at architecture review.
- Feedback: SBI model (Situation-Behavior-Impact), timely, specific, private for critique.
- Grow seniors into leads: have them run incident reviews, lead RFCs, mentor juniors.
- Create learning loops: brown-bags on RAG/evals, internal hack weeks, reading groups.

## 5. Being the system-level SME
- Maintain the **architecture map** and the **why** behind decisions (ADRs).
- Run a weekly **architecture/design review** forum.
- Own **non-functional requirements** across teams (SLOs, security, cost).
- Be the escalation point in incidents; write the postmortems that change systems.
- Translate between business and engineering: cost per feature, risk, timelines.

## 6. STAR stories to prepare (write each with numbers)
| # | Theme | Prompt they'll use |
|---|---|---|
| 1 | Shipped an AI/LLM feature to production | "Tell me about an AI product you took to prod." |
| 2 | Hard architecture decision with trade-offs | "Biggest technical decision you made?" |
| 3 | Production incident you led | "Worst outage you handled?" |
| 4 | Performance/latency/cost win | "Tell me about an optimization." |
| 5 | Raised engineering standards | "How did you improve quality/velocity?" |
| 6 | Mentoring success | "Someone you grew?" |
| 7 | Disagreement / conflict with PM or senior engineer | "Tell me about a conflict." |
| 8 | Failure and learning | "A project that failed?" |
| 9 | Ambiguity — spec unclear, you shaped it | "Ambiguous problem?" |
| 10 | Influencing without authority across teams | "Cross-team alignment?" |

**STAR template:**
- **S**ituation (1–2 sentences, scale + stakes)
- **T**ask (your responsibility)
- **A**ction (what *you* did — decisions, trade-offs, how you brought people along) — 60% of the time
- **R**esult (numbers: latency −60%, cost −$18k/month, incidents −70%, NPS +12; and what you learned / changed after)

Example skeleton:
> "Our support copilot had p95 TTFT of 4.2 s and $38k/month LLM cost (S). As tech lead I owned both (T). I instrumented per-stage tracing, found 1.8 s in query rewriting and 40% of tokens in redundant history; I introduced a router to a small model for rewrite, rolling summaries for history, and a semantic cache for top intents, gated by an eval suite so quality couldn't silently regress (A). TTFT p95 dropped to 1.3 s, monthly cost to $21k, and faithfulness stayed at 0.91 vs 0.92 baseline; the eval gate became the team standard for all prompt changes (R)."

## 7. Behavioral questions bank
1. How do you decide build vs buy for AI components?
2. How do you handle an engineer who consistently ships low-quality code?
3. A PM wants to launch an AI feature next week; your evals show 70% accuracy. What do you do?
4. How do you balance innovation (new models every month) with stability?
5. How do you onboard a new senior engineer onto a complex AI system?
6. How do you run a postmortem so it's blameless but still drives change?
7. Tell me about a time you were wrong about a technical decision.
8. How do you keep up with the AI landscape and decide what to adopt?

---

## 8. Deep Flows

### 8.1 Technical decision flow (RFC → ADR)
```mermaid
flowchart LR
  P[Problem / opportunity] --> R{Reversible two-way door?}
  R -- yes, small --> D1[Decide in team, note in PR]
  R -- no / cross-team --> RFC[Write RFC: goals, non-goals, options, trade-offs, rollout]
  RFC --> REV[Async review 3–5 days + architecture forum]
  REV --> DEC[Decision by owner, disagree-and-commit]
  DEC --> ADR[ADR committed to repo]
  ADR --> IMPL[Implement behind flag, measure]
  IMPL --> RET[Revisit trigger met? → new ADR supersedes]
```

### 8.2 Sprint flow for an AI feature
```mermaid
flowchart LR
  BL[Backlog: user problem + success metric] --> REF[Refinement: acceptance criteria + eval criteria + spike if unknown]
  REF --> PLAN[Sprint planning: capacity, 20% tech debt]
  PLAN --> BUILD[Build: small PRs, flags, tests + evals]
  BUILD --> REV[Review/demo with PM/design, show eval deltas]
  REV --> REL[Release: canary, monitor SLO + quality + cost]
  REL --> RETRO[Retro: 1–2 actions tracked]
  RETRO --> BL
```
