# 05 — Field Debugging, Escalations, and Turning Field Work into Product

## 1. Debugging in an environment you don't control

Constraints: no admin access, logs only via screen-share, changes need tickets, sensitive data you can't copy, time-zone gaps.

```mermaid
flowchart TD
  R[Issue reported] --> T[Triage: impact, users, since when, severity]
  T --> REP{Reproducible in our env with synthetic data?}
  REP -- yes --> LOCAL[Debug locally, fix, ship patch]
  REP -- no --> DIAG[Run support bundle / diagnostics command in customer env]
  DIAG --> CMP[Compare against known-good: versions, config, network, identity, data shape]
  CMP --> HYP[Form 1–3 hypotheses, cheapest test first]
  HYP --> TEST[Ask customer to run specific checks<br/>curl, nslookup, openssl s_client, kubectl describe]
  TEST --> FOUND{Root cause?}
  FOUND -- no --> HYP
  FOUND -- yes --> MIT[Mitigate within their change process<br/>config/flag first, code patch second]
  MIT --> PM[Write-up + product fix + add check to diagnostics]
```

### Support bundle (build it into the product)
```bash
./app-support-bundle --namespace ai-app --since 2h --redact
# collects: versions, helm values (secrets redacted), pod status/events, last N log lines per pod,
# connectivity checks (DB, Redis, model endpoint, IdP), cert expiry, DNS resolution, proxy settings,
# queue depths, recent error traces IDs → tar.gz with checksum
```

### Top field failure causes (check these first)
| Symptom | Usual cause | Check |
|---|---|---|
| SSO login loop | Wrong redirect URI, clock skew, cookie SameSite behind proxy | IdP app config, NTP, `X-Forwarded-Proto` |
| "Certificate verify failed" | TLS-inspecting corporate proxy | Custom CA bundle mounted & env vars set |
| Model calls time out | Egress blocked / proxy not configured / private endpoint DNS | `curl -v` from pod, `nslookup` private zone |
| Works for admin, not users | Group claims missing/too many groups (overage claim in Entra) | Token contents, Graph lookup fallback |
| Empty search results | Connector scope wrong, ACL mapping mismatch (UPN vs email), index not built | Sync logs, principal mapping |
| Slow after week 2 | Index growth, missing DB index, no autoscaling, log volume | Metrics, `EXPLAIN`, HPA |
| Pods crash on start | Read-only FS, non-root policy, missing secret | `kubectl describe`, PSA events |
| Garbled answers in one language | Tokenizer/embedding model not multilingual | Eval per language |

---

## 2. Escalation flow (customer → FDE → core engineering)

```mermaid
sequenceDiagram
  autonumber
  participant Cust as Customer champion
  participant FDE as FDE
  participant Sup as Support / on-call
  participant Eng as Core product engineering
  participant PM as Product manager
  Cust->>FDE: "Answers are wrong for HR policies since Monday"
  FDE->>FDE: Triage with traces + eval rerun → retrieval regression after v2.3 upgrade
  FDE->>Sup: Open SEV2 ticket with evidence (trace IDs, eval delta, versions)
  FDE->>Cust: Ack + workaround (pin previous chunking config via flag) + next update time
  Sup->>Eng: Escalate with reproducible case (sanitized)
  Eng-->>FDE: Root cause: new parser drops table headers
  Eng->>Eng: Fix + regression test with sanitized sample
  Eng-->>FDE: Hotfix v2.3.1
  FDE->>Cust: Upgrade in change window, rerun eval, confirm
  FDE->>PM: Product feedback: need per-customer eval gate before upgrades
```
**Escalation quality bar:** what/impact/since when, versions, exact repro or trace IDs, what you've ruled out, what you need, by when. Never forward raw customer data — sanitize.

**Customer communication rhythm during incidents:** acknowledge fast, give a next-update time, share workaround, never guess root cause publicly, close with a written summary.

---

## 3. From bespoke to product (the leverage loop)

```mermaid
flowchart LR
  F1[Customer 1: custom connector + prompt + eval] --> PAT{Seen at ≥ 2–3 customers?}
  F2[Customer 2: similar need] --> PAT
  F3[Customer 3] --> PAT
  PAT -- no --> KEEP[Keep as customer-specific config/plugin, documented]
  PAT -- yes --> RFC[Write product proposal: problem, evidence, design]
  RFC --> BUILD[Build into core: configurable, tested, documented]
  BUILD --> TPL[Templates / solution accelerators / reference configs]
  TPL --> FASTER[Next deployment 2–4× faster]
```

**Ways to keep custom work reusable:**
- **Extension points** in the product: plugins for connectors, custom tools for agents, prompt templates per tenant, custom post-processors — no forks.
- **Configuration over code:** YAML/JSON configs (schemas validated) for pipelines, routing, guardrails.
- **Solution accelerators:** repo templates (Helm values, eval harness, sample UI) per industry use case.
- **Field notes → docs:** every hard-won fix becomes a doc page or diagnostic check.
- **Product feedback doc format:** customer(s), problem, frequency, workaround cost, proposed solution, revenue at stake.

---

## 4. Managing stakeholders as an FDE
| Stakeholder | What they care about | How you engage |
|---|---|---|
| Exec sponsor | Business outcome, risk, timeline | Weekly 1-page status: metrics, risks, asks |
| End users | Does it save time today? | Shadowing, office hours, fast fixes |
| IT/platform | Stability, standards, effort | Clear requirements, IaC, runbooks |
| Security/legal | Data protection, compliance | Security pack, early involvement |
| Data owners | Data misuse, quality | Scoped access, data quality reports |
| Your sales/CS team | Renewal, expansion | Shared account plan |
| Your product team | Generalizable insights | Structured feedback, PRs |

### Weekly status template
```
Use case: Claims triage | Week 4 of 8 | Status: 🟡 (data access delay)
Metrics: field accuracy 86% (target 90%) ↑ from 79%; pilot users 6/10 active; p95 latency 21s
Done: OCR path for scanned docs (+5pts), SSO live, Teams bot in pilot
Next: table extraction fix, expand to 10 users, security review session Thu
Risks: Policy docs v2023 vs v2025 conflict → need SME ruling (owner: J. Doe, due Fri)
Asks: Read access to claims archive bucket (IT ticket #4411, pending 9 days)
```

---

## 5. Hard conversations (practice answers)
1. **"Can you just add this one feature?" (scope creep):** acknowledge value → show impact on timeline/success criteria → offer trade (swap scope) or phase 2 → log decision.
2. **"The model gave a wrong answer to our CFO":** take it seriously, get the trace, explain root cause in plain language, show fix + eval added, show guardrail (citations/HITL) — never blame the model.
3. **"Why can't this run without GPUs / internet?":** lay out options with cost/quality trade-offs and let them choose.
4. **"We need it by next week for the board":** propose a scoped demo on real data with honest limitations vs a rushed production release.
5. **Disagreement with your own product team:** bring data from multiple customers, propose the smallest generalizable change.

---

## 6. Interview questions
1. Tell me about a time you debugged a problem without direct access to the system.
2. How do you decide what goes into the core product vs stays customer-specific?
3. How do you write an escalation that engineering will act on immediately?
4. A customer champion goes silent for 3 weeks — what do you do?
5. Describe your weekly status report to an executive sponsor.
