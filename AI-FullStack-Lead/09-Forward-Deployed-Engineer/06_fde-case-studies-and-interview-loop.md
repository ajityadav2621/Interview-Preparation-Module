# 06 — FDE Case Studies & Interview Loop

## 1. What an FDE interview loop usually contains
| Round | Format | What's scored |
|---|---|---|
| Coding (practical) | 60–90 min: build a small working thing (API + data processing, or parse/transform messy data), often with an LLM API | Speed, correctness, pragmatism, code clarity |
| Decomposition / case | Ambiguous customer problem → plan | Structuring, questions, prioritization, success metrics |
| System design (with constraints) | Design an AI solution in a customer environment (VPC, no GPU, SSO, legacy APIs) | Realism, security, trade-offs |
| Customer role-play | Interviewer plays a skeptical VP/CISO/end user | Communication, empathy, handling pushback |
| Debugging | Broken repo/deployment or log analysis | Methodical approach under ambiguity |
| Behavioral | Ownership, ambiguity, travel/on-site, conflict | Bias to action, customer obsession |
| Take-home (sometimes) | 4–8 h build with a demo | End-to-end delivery, README, evals |

---

## 2. Case study 1 — Bank: "Analysts spend days reading credit memos"

**Clarify:** 300 analysts; 5k memos/month (PDF, 20–60 pages, many tables); outputs: risk summary + 25 extracted fields into the loan system; data can't leave Azure tenant; Azure OpenAI approved in their tenant; SSO via Entra ID.

**Plan:**
1. Discovery (1 wk): shadow 4 analysts, baseline 3.5 h/memo, collect 200 memos with completed field sheets (labels exist!).
2. POC (4 wks): Azure Document Intelligence for layout + tables → field extraction with structured outputs (Pydantic schema, per-field confidence & source page) → summary with citations → review UI with side-by-side PDF highlight → eval on 200 labeled memos.
3. Production (6 wks): AKS in their VNet, private endpoints, CMK, Entra groups → roles, write-back to loan system via its REST API behind approval, audit log to Sentinel.

**Metrics:** field accuracy ≥ 95% on critical fields (or route to review), time per memo −60%, 100% of extracted values with source page.
**Risks & mitigations:** table extraction errors → table-specific prompts + validation rules (sums match); model update drift → pinned model version + eval gate; regulator questions → audit trail + human sign-off.

---

## 3. Case study 2 — Manufacturer: "Field technicians can't find answers in 40k manuals"

Constraints: technicians on tablets with poor connectivity; manuals in 6 languages; many scanned; parts catalog in SAP.
Design: offline-capable PWA with cached recent answers; multilingual embeddings + hybrid search; OCR pipeline; part-number exact match via BM25 + SAP lookup tool; image upload of the faulty part → vision model → candidate parts; answers with diagram snippets and page links.
Eval: 300 real technician questions from support tickets, per-language accuracy, first-time-fix rate in pilot.
FDE twist: run sessions with senior technicians to label; discovered half the "wrong answers" came from outdated manual versions → version metadata + recency filter fixed 40% of errors.

---

## 4. Case study 3 — Hospital: "Summarize patient history for discharge" (high risk)

Constraints: PHI, HIPAA, on-prem EHR (HL7/FHIR), no data to public endpoints, clinicians' trust critical.
Design: on-prem/VPC deployment with self-hosted open-weight model on hospital GPUs (or BAA-covered cloud endpoint if allowed); FHIR API integration for structured data + notes; draft-only output, clinician must edit/sign; every sentence linked to source notes; hallucination check (NLI-based claim verification against sources); full audit log.
Metrics: clinician edit distance, time saved, factual error rate (must trend to ~0 on critical facts), adoption.
Key message in interview: **assistive, not autonomous**; safety evals with clinicians before any pilot.

---

## 5. Case study 4 — Retailer: "Agent that handles returns end-to-end"
Tools: order lookup, return policy RAG, label generation, refund API. Controls: refunds ≤ $X auto, else human; idempotency keys; fraud score tool; customer identity verification step; conversation handoff to human with context summary. Rollout: shadow mode (agent drafts, humans act) → 10% auto for low-risk cases → expand by measured error rate. Metrics: containment rate, wrong-action rate, CSAT, handle time, cost per contact.

---

## 6. Practical coding round — sample prompt & approach
**Prompt (75 min):** "Here's a folder of 50 messy vendor invoices (PDF/CSV/email text). Build a small service that extracts vendor, date, total, currency, line items; exposes `POST /extract` and `GET /invoices`; flags low-confidence results; and reports accuracy against the provided `labels.json`."

**Approach that scores well:**
1. 5 min: read samples, define the output schema (Pydantic), note edge cases (currencies, dates formats, multi-page).
2. 10 min: skeleton FastAPI + SQLite + one end-to-end path for one format.
3. 30 min: extraction (deterministic parsing for CSV, LLM structured output for PDFs/text with schema + validation rules like `sum(line_items) ≈ total`), confidence = validation passes + model self-reported + field presence.
4. 15 min: eval script → per-field accuracy table, print failures.
5. 10 min: README — how to run, results, known gaps, what you'd do next (OCR, retries, batching, PII).
6. Talk while coding: trade-offs, what you're skipping deliberately.

```python
class LineItem(BaseModel):
    description: str; quantity: Decimal; unit_price: Decimal; amount: Decimal
class Invoice(BaseModel):
    vendor: str; invoice_date: date; currency: Literal["USD", "EUR", "GBP", "INR"]
    total: Decimal; line_items: list[LineItem]
    @model_validator(mode="after")
    def totals_match(self):
        if self.line_items and abs(sum(i.amount for i in self.line_items) - self.total) > Decimal("0.05"):
            raise ValueError("line items do not sum to total")
        return self
```

---

## 7. Customer role-play — how to handle it
Scenario: "I'm the CISO. I don't want any of our data going to an LLM provider. Convince me."
- **Don't convince — understand:** "What specifically worries you — training on our data, retention, residency, or access by the vendor?"
- **Map concerns to controls:** zero-retention endpoints in your own tenant, private networking, CMK, no training on customer data (contractual), audit logs, data minimization/redaction, option for self-hosted models.
- **Offer evidence:** data flow diagram, SOC 2 report, pen-test summary, references from similar regulated customers.
- **Offer a low-risk path:** POC on non-sensitive/synthetic subset, security review before production data.
- **Agree next step:** "Can we schedule a 45-minute architecture review with your team next week?"

---

## 8. Behavioral question bank (FDE flavor) with what they're testing
| Question | Testing |
|---|---|
| Tell me about delivering under a hard deadline with incomplete requirements | Ambiguity, prioritization |
| A time you said no to a customer | Judgment, communication |
| A time you built something the core team later adopted | Leverage, product sense |
| A time you debugged something with limited access | Methodical problem solving |
| Learning a new domain fast (insurance, healthcare, manufacturing) | Curiosity, ramp-up |
| A deployment that failed | Ownership, learning |
| Working on-site / travel / customer time zones | Practical fit |
| Influencing a skeptical stakeholder | Influence without authority |

---

## 9. 30-60-90 plan as a new FDE (often asked)
- **30:** learn product deeply (deploy it yourself from scratch in a restricted cluster), shadow 2 customer calls, fix a field bug, read top 20 support tickets.
- **60:** own one customer workstream end-to-end (discovery → POC), build/improve one reusable asset (connector, eval harness template, Helm hardening).
- **90:** POC → production for one customer with measured ROI, publish field playbook, ship one product improvement upstream from field feedback.

---

## 10. FDE readiness checklist
- [ ] Can deploy your stack via Helm into a restricted K8s cluster (non-root, read-only FS, no egress, custom CA)
- [ ] Can explain a data flow diagram to a CISO in 10 minutes
- [ ] Built at least one connector with incremental sync + ACLs
- [ ] Can run an SME eval session and produce a scorecard
- [ ] Can build an end-to-end extraction/RAG app with tests + evals in a day
- [ ] Have 6 FDE-style STAR stories (ambiguity, customer conflict, field debugging, leverage, deadline, failure)
- [ ] Can do an ROI estimate on a whiteboard
- [ ] Can write a crisp escalation and a weekly sponsor status
