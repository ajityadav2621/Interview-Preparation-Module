# 01 — Forward Deployed Engineer (FDE): Role, Mindset, Engagement Flow

> A **Forward Deployed Engineer** is a senior software engineer embedded with a customer (or a small set of customers) who **builds and ships real production software on the customer's data, systems and constraints**, then feeds what they learn back into the core product. Popularized by Palantir; now standard at AI companies (LLM labs, AI platforms, data/AI startups) because enterprise AI value is unlocked in the last mile: messy data, legacy systems, security reviews, and workflow change.

This module turns everything else in this folder (frontend, backend, RAG, agents, K8s, CI/CD) into **field execution**.

---

## 1. FDE vs neighbouring roles

| Role | Primary output | Writes production code? | Owns customer outcome? |
|---|---|---|---|
| **Forward Deployed Engineer** | Working deployed solution + product feedback | **Yes, a lot** | Yes (technical) |
| Solutions Engineer / Sales Engineer | Demos, technical win in sales cycle | Demos/POCs | Partially (pre-sale) |
| Solutions Architect | Reference architectures, guidance | Some | Advisory |
| Customer Success Manager | Adoption, renewals | No | Commercial relationship |
| Consultant / SI | Project delivery per SOW | Yes | Per contract, not product |
| Core Product Engineer | Generalizable product features | Yes | Product metrics |

**The FDE tension to articulate:** "Ship the bespoke thing this customer needs *now*, while making sure most of it becomes reusable product, not a one-off fork."

---

## 2. What great FDEs do (competency model)

| Competency | Looks like |
|---|---|
| **Customer problem decomposition** | Turns "we want AI for claims" into 3 workflows, measurable outcomes, and data requirements |
| **Full-stack velocity** | Builds UI + API + pipelines + infra in days, not quarters |
| **AI engineering judgment** | Knows when RAG vs agents vs classic ML vs a SQL query; evaluates with customer data |
| **Integration under constraints** | Gets through SSO, firewalls, legacy APIs, VPC-only deployments, air-gapped networks |
| **Debugging in foreign environments** | Fixes issues where you lack admin access, logs are restricted, and every change needs a ticket |
| **Communication** | Explains trade-offs to a CISO, a VP, and an end-user in the same day |
| **Ownership & bias to action** | Unblocks themselves, writes the missing connector, schedules the meeting |
| **Product sense & feedback** | Spots patterns across customers → writes crisp feature requests/PRs to core product |
| **Trust & security posture** | Handles customer data correctly; knows SOC 2 / GDPR / HIPAA basics; never cuts corners on access |

---

## 3. The engagement lifecycle (master flow)

```mermaid
flowchart LR
  subgraph Pre["Pre-sale / Discovery (1–3 wks)"]
    D1[Discovery: stakeholders, workflows, pains] --> D2[Data & systems audit]
    D2 --> D3[Use-case prioritization: value × feasibility]
    D3 --> D4[Success criteria & eval plan signed off]
  end
  subgraph POC["POC / Pilot (2–8 wks)"]
    P1[Environment & access: SSO, VPC, keys] --> P2[Thin vertical slice on real data]
    P2 --> P3[Eval vs baseline with SMEs]
    P3 --> P4[Demo to exec sponsor + decision]
  end
  subgraph Prod["Production (1–3 months)"]
    R1[Hardening: security review, scale, monitoring] --> R2[Integrations into real workflow]
    R2 --> R3[Rollout: pilot users → department]
    R3 --> R4[Runbooks, SLAs, support handoff]
  end
  subgraph Grow["Expansion & Productization"]
    G1[Adoption & ROI measurement] --> G2[New use cases]
    G1 --> G3[Generalize: connectors, templates → core product]
  end
  D4 --> P1
  P4 -- go --> R1
  P4 -- no-go --> L[Learnings → product / re-scope]
  R4 --> G1
```

### Exit criteria for each phase
| Phase | Exit criteria |
|---|---|
| Discovery | Named exec sponsor, 1–2 prioritized use cases, written success metrics, data access path agreed |
| POC | Eval shows ≥ target (e.g., 85% correct vs 60% baseline, or 40% handling-time reduction) on agreed test set; security blockers known |
| Production | Passed security review, SSO, monitoring + alerting, runbook, support model, users actually using it weekly |
| Expansion | ROI documented, second use case scoped, reusable components upstreamed |

---

## 4. A week in the life (realistic)
- **Mon:** stakeholder sync; triage blockers (VPN access still pending → escalate via sponsor).
- **Tue:** build connector to customer's ServiceNow; write ingestion pipeline; unit + integration tests.
- **Wed:** eval session with 3 SMEs — label 150 answers, find that retrieval misses scanned PDFs → add OCR path.
- **Thu:** security review call — explain data flow diagram, encryption, retention, model provider terms.
- **Fri:** demo progress to sponsor with metrics; write internal product feedback doc ("4th customer asking for per-document ACL sync from SharePoint").

---

## 5. Success metrics an FDE is judged on
- **Customer outcome:** hours saved, cost reduced, revenue/throughput increased, error rate reduced, adoption (WAU/MAU of target users).
- **Time to value:** days from kickoff to first production user.
- **Technical health:** uptime, latency, incident count, eval scores over time.
- **Commercial:** POC → contract conversion, expansion, renewal (shared with sales/CS).
- **Leverage:** % of work merged into core product/reusable libraries; time saved on next deployment.

---

## 6. FDE principles (say these in interviews)
1. **Start from the workflow, not the model.** Shadow the user; measure the baseline before building.
2. **Thin vertical slice on real data in week 1–2.** Synthetic demos don't survive contact with customer data.
3. **Evals are the contract.** Agree the test set and threshold with the customer *before* building.
4. **Design for their constraints, not your ideal stack.** Their identity provider, their cloud, their network rules.
5. **Leave it operable.** Runbooks, dashboards, alerts, and a named owner on the customer side.
6. **Every bespoke line of code is a product question.** Ask "will customer #2 need this?"
7. **Over-communicate risk early.** Bad news early is a feature.
8. **Security is a feature, not a phase.** Least privilege, data minimization, audit logs from day 1.

---

## 7. Self-check
1. Explain the difference between an FDE and a Solutions Engineer in one sentence.
2. What are the exit criteria of a POC, and who signs off?
3. How do you avoid becoming a "custom software shop" for one customer?
4. What metrics would you put on a 1-page engagement status report?
