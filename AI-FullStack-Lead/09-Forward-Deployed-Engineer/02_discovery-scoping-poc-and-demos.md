# 02 — Discovery, Scoping, POCs and Demos

## 1. Discovery flow

```mermaid
flowchart TD
  K[Kickoff with sponsor] --> MAP[Stakeholder map: sponsor, users, IT, security, data owners, legal]
  MAP --> SH[Shadow 3–5 end users doing the task today]
  SH --> BASE[Measure baseline: time per task, error rate, volume, cost]
  BASE --> DATA[Data audit: sources, formats, volume, quality, access, sensitivity]
  DATA --> SYS[Systems audit: identity, cloud, network, APIs, deployment rules]
  SYS --> UC[Use-case list → score value × feasibility × risk]
  UC --> PICK[Pick 1 primary + 1 backup use case]
  PICK --> SC[Write success criteria + eval plan + timeline]
  SC --> SIGN[Sponsor sign-off]
```

### 1.1 Discovery question bank
**Business**
- What decision or task are we improving? How often, by whom, at what cost today?
- What happens if we do nothing for 12 months?
- How will you measure success in 90 days? Who signs off?
- What's been tried before, and why did it fail?

**Workflow / users**
- Walk me through the last time you did this task — every screen, every system.
- Where do you lose the most time? Where do mistakes happen?
- What does a "perfect" output look like? Can you show 10 examples?
- Who must approve the output before it's used?

**Data**
- Where does the data live (systems, file shares, DBs)? Formats (scanned PDFs? emails? tables)?
- Volume and growth? How fresh must it be?
- Who owns it, who can grant access, how long does access take?
- Sensitivity: PII, PHI, financial, export-controlled? Residency rules?
- Is there labeled historical data (past answers, decisions, tickets)?

**Technical / security**
- Identity provider (Entra ID/Okta/Ping)? SSO protocol (SAML/OIDC)? SCIM provisioning?
- Cloud(s) and accounts? Is SaaS allowed, or VPC/on-prem only? Internet egress allowed?
- Approved LLM providers / model hosting (Azure OpenAI in their tenant, Bedrock, on-prem GPUs)?
- Security review process, timelines, questionnaires (SIG, CAIQ), pen test requirements?
- Change management: CAB approvals, deployment windows, ticketing?

### 1.2 Use-case scoring matrix
| Use case | Value (1–5) | Data readiness | Integration effort | Risk (errors, compliance) | Time to POC | Score |
|---|---|---|---|---|---|---|
| Claims document triage | 5 | 4 | 3 | 3 | 3 wks | **High** |
| Customer-facing chatbot | 4 | 2 | 4 | 5 (brand risk) | 6 wks | Medium |
| Contract clause extraction | 4 | 5 | 2 | 2 | 2 wks | **High** |
Pick a use case with **high value, available data, contained blast radius** first — win trust, then expand.

---

## 2. Success criteria & eval plan (the "contract")

```markdown
## Use case: Insurance claims document triage
Baseline: adjusters spend 18 min/claim classifying documents & extracting 12 fields; 7% field error rate.
Target (POC): ≥ 90% field-level accuracy on 300-claim test set; ≥ 50% time reduction in pilot of 10 adjusters.
Test set: 300 historical claims, stratified by line of business; labels from 2 senior adjusters; disagreements adjudicated.
Metrics: per-field accuracy, document-type F1, % routed to human review, latency p95 < 30 s/claim, cost < $0.15/claim.
Guardrails: any field confidence < 0.8 → human review; no auto-decisions on payout.
Out of scope: fraud detection, payout recommendation.
Decision date: 6 weeks from data access.
```

---

## 3. POC design: thin vertical slice

```mermaid
flowchart LR
  A[Real data sample<br/>200–500 records] --> B[Minimal ingestion: parse, chunk, OCR]
  B --> C[Core AI step: extraction/RAG/agent]
  C --> D[Simple UI in their workflow: web app, Teams/Slack bot, or plugin]
  D --> E[Human review + feedback capture]
  E --> F[Eval harness: automatic scoring vs labels]
  F --> G[Weekly metrics report to sponsor]
  G -->|iterate| C
```
**Rules:**
- Use their **real data** and their **real identity** (SSO) as early as possible.
- Hard-code what's not being evaluated (config, minimal admin UI) — polish later.
- Instrument from day 1: every request traced, every output scored.
- Keep a **decision log** of shortcuts taken (to fix before production).
- Timebox: 2-week sprints with a demo at the end of each.

### POC tech stack template (fast but production-shaped)
| Layer | Choice | Why |
|---|---|---|
| UI | Next.js + shadcn/ui, or a Teams/Slack bot | Meet users where they work |
| API | FastAPI | Fast iteration, AI ecosystem |
| AI | LLM via customer-approved provider; LangGraph/LlamaIndex as needed | Their compliance |
| Data | Postgres + pgvector | One store, easy to run anywhere |
| Jobs | Simple queue (Redis/RQ, Celery) | Async ingestion |
| Deploy | Docker Compose → Helm on their K8s | Portability |
| Observability | OpenTelemetry + Langfuse (self-hosted if needed) | Traces & evals |

---

## 4. Demo craft (executive demos)
1. **Open with the business problem & baseline number** (1 min).
2. **Show a real user's real task end-to-end** with their data (5 min) — not a feature tour.
3. **Show the hard case** (scanned doc, ambiguous question) and how the system handles uncertainty (human review, citations).
4. **Show the numbers:** eval results vs baseline, cost per task, latency.
5. **Show the path to production:** security, integration, rollout plan, what you need from them.
6. **Ask for the decision** and next step with dates.

Demo hygiene: rehearse; have a recorded backup; seed caches; don't live-code; know which questions fail and say so honestly.

---

## 5. ROI model (back-of-envelope you build in a spreadsheet)
```
Volume: 40,000 claims/year
Time saved: 18 min → 8 min = 10 min/claim → 6,667 hours/year
Loaded cost: $55/hour → $366,700/year saved
Error reduction: 7% → 3% field errors; rework cost $12 each × 40,000 × 4% → $19,200/year
AI run cost: $0.15/claim × 40,000 = $6,000/year + infra $24,000/year
Net annual benefit ≈ $356k; payback < 3 months on a $90k deployment
```
State assumptions explicitly; let the customer change them.

---

## 6. Scoping documents
- **One-page brief:** problem, users, success metric, scope / out of scope, timeline, owners, risks.
- **Data flow diagram** (for security): sources → processing → storage → model provider → outputs, with encryption, retention, and access per hop.
- **RACI:** who's Responsible/Accountable/Consulted/Informed for access, labeling, security review, deployment, support.
- **Risk register:** access delays, data quality, model quality, change management, scope creep — each with owner & mitigation.

---

## 7. Interview questions
1. A VP says "we want to use GenAI across the company." What do you do in your first two weeks?
2. How do you choose the first use case at a new customer?
3. Write success criteria for an AI customer-support assistant.
4. The POC hits 78% vs a 90% target with 2 weeks left — what do you do and say?
5. How do you run an executive demo that leads to a decision?
