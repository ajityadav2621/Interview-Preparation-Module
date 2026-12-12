# 00 — IDBI Intech: Role & Interview Overview
*Candidate: Ajit Yadav · ~1 yr experience · Java/Spring Boot full-stack · Target role: Application Development (Core Java, Spring Boot/MVC, SQL/PL-SQL, React/Angular exposure, Production Support)*

> **How to use this document:** Read this FIRST. It frames everything: who the company is, what the day job actually looks like, how the interview typically runs, and a 7-day plan that points you to the sibling docs (01–07).

---

## 1. Company Snapshot — IDBI Intech Ltd (IIL)

**Facts below are from the company's official website (idbiintech.com), its LinkedIn page, and Wikipedia. Anything not verified is marked — always confirm the latest on the careers page before the interview.**

| Item | Detail |
|---|---|
| Full name | **IDBI Intech Ltd (IIL)** |
| Relationship | **Wholly-owned subsidiary of IDBI Bank** (which is itself majority-held by GoI + LIC; IDBI Bank is undergoing privatisation to Fairfax as of 2026 — background context, not your interview topic) |
| Incorporated | **March 2000** (CIN: U72200MH2000GOI124665) |
| HQ | **IDBI Building, Plot 39–41, Sector 11, CBD Belapur, Navi Mumbai** |
| Positioning (their words) | *"Technology-led business transformation organisation for the BFSI vertical"* / digital banking & fintech solutions provider |
| Certifications | **ISO 9001:2015 and ISO 27001** certified (per official site). Historically also a CERT-In empanelled IT security auditing organisation — *verify current status* |
| Size | Reported ~**1,750 employees as of Oct 2021** (Wikipedia — dated figure; *verify current on LinkedIn/careers page*) |
| Org type | Product + services hybrid in-house tech subsidiary: builds its **own "i-" product line** AND does **implementation/system integration** for banks, insurers, and government-linked clients |

### What IDBI Intech actually does (verified from their own site)

Five service pillars:
1. **Financial Crime & Compliance** — KYC/AML, customer due-diligence, onboarding, regulatory reporting
2. **Payments** — reconciliation automation, exception management, NACH/e-NACH processing
3. **Digital Journeys** — i-Quick (paperless account opening app), i-Mobot (WhatsApp/social-media banking bot)
4. **Banking Solutions** — liquidity management, connected banking / Open Banking API framework
5. **Insurance & Risk Management** — i-ERM (enterprise risk management)

**Their product line (know a few names — it shows real research):**
- **i-Recon©** — Reconciliation & Settlement System (PA-DSS certified; flagship payments product)
- **i-AML©** — Anti-Money-Laundering solution
- **i@Connect®** — Middleware for **RTGS / NEFT / SFMS / SWIFT** integration
- **i-NACH / e-NACH** — National Automated Clearing House products
- **i-IRAC** — NPA management (Income Recognition & Asset Classification)
- **i-PFMS** — Public Financial Management System
- **i-ERM** — Enterprise Risk Management (widely adopted by insurers)
- Others: i-RISE (regulatory intelligence), i-AMS (audit mgmt), i-OMS (off-site monitoring), i-CCM (currency chest), i-LMS (locker mgmt), i-TBML (trade-based money laundering), i-GLMS (government liquidity mgmt)

**Scale claims (company-stated, from official site — quote them as "as stated on their site"):**
- Processing **~1,825 million annual transactions for a leading bank**
- **~16 million daily transactions** for an insurance customer
- End-to-end banking system integrator for two decades; public news items show work with regional rural banks (e.g., enabling NEFT/RTGS for J&K Grameen Bank)

**Historical services to be aware of:** IT consultancy, system integration, system implementation & support, application & server hosting, managed services, and (historically) BPO/call-centre and data-centre management + specialised training ("Utkarsh" programme).

> **Interview takeaway:** This is NOT a product-startup or an outsourcing body-shop. It is a **bank-owned BFSI product house**. Your Java code will sit behind things like reconciliation, AML screening, payment middleware, or account opening. **Downtime = money movement stops = regulator-visible.** That is why "Production Support" is explicitly in the JD.

---

## 2. Role Decode — What the Day Job Looks Like

### JD requirement → what to sharpen (map each line)

| JD line | What it actually means day-to-day | Skill to sharpen |
|---|---|---|
| "Core Java (Java 8 and above)" | Product code is likely Java 8–11 era; Java 8 features (streams, Optionals, lambdas) used heavily; collections & concurrency asked in interviews | **Doc 01** |
| "Spring Boot, Spring MVC" | REST controllers, validations, exception handling, profiles per client/bank, scheduling | **Doc 02** |
| "SQL and PL/SQL" | Banking products lean HEAVILY on stored procedures, packages, batch SQL; you will debug/rebuild DB objects, not just write queries | **Doc 03** |
| "Exposure to React JS and/or Angular JS" | Fix-level frontend ability: read component code, fix a form/validation, adjust API wiring. Not expected to architect | **Doc 04** |
| "Application Development, Customization and Production Support" | The core truth: **one product, many clients (banks/branches) → per-client customization → your code runs in prod → you carry pager duty** | **Docs 05, 07** |
| "Database development and debugging" | Writing/correcting procedures, indexes, NPE-causing data fixes, EXPLAIN PLAN | **Doc 03** |
| "Support testing, deployment and production issues" | Release notes, smoke tests, UAT support, deployment windows (usually post-11pm for banks), incident triage | **Doc 07** |
| "Contribute to product development and enhancements" | Feature tickets on the standard product; raise the product so you stop firefighting the same issue twice | — |

### A realistic day in the life (typical for this org profile)

- **Morning:** scan overnight batch logs/alerts (AML screening, reconciliation runs happen nightly); triage any Sev tickets from L1/branch users
- **Midday:** customization or enhancement ticket — e.g., add a field to cheque reconciliation because one bank's branch codes have 4 digits instead of 3; write the SP + Java mapping + expose via Spring MVC endpoint
- **Afternoon:** UAT support for client testers; code review; RCA writeup for yesterday's incident
- **Night windows (rotational):** deployments, EOD batch support, on-call | "prod is down" is Sev1 even at 2 AM, especially for payment files that must reach the clearing house by cut-off

### L1/L2/L3 — where you sit
- **L1:** generic monitoring/scripted first response
- **L2 (you):** knows the product code and DB objects; reads logs, restarts services per runbook, fixes configs
- **L3 (you as you grow):** changes code to fix root cause; owns architectural fixes
Interviewers for this role love the phrase: *"Developer with production ownership"* — every STAR answer should show you closing that loop (see Doc 07).

---

## 3. Expected Interview Process (typically)

> ⚠️ **Generalised pattern for bank-owned BFSI product companies at 0–2 yrs exp. Verify on Glassdoor/AmbitionBox or ask HR. Do not treat as confirmed.**

| Round | Content | What they screen |
|---|---|---|
| 0 | **HR screening call** (10 min) | Notice period, willingness to relocate to Navi Mumbai, salary, openness to banking domain + support duties |
| 1 | **Technical 1 — Core Java/OOP** (~45–60 min) | OOP pillars, String/immutability, Collections (HashMap internals vs), Java 8 (streams, Optional, functional interfaces), exceptions, threads basics, small live-coding |
| 2 | **Technical 2 — Spring/SQL/scenario** (~45–60 min) | Spring Boot annotations, dependency injection, MVC request flow, REST design, **SQL joins + PL/SQL procedure writing on screen**, plus situational Qs ("prod application hangs — your steps?") |
| 3 | **Managerial/Project deep-dive** (~30–45 min) | Your resume walkthrough; **they will grill one project end-to-end** (expect the Kafka/API/K8s project); how you handled prod issues; on-call attitude |
| 4 | **HR/Compensation** | Stability ("why leave after 1 year?"), relocation, culture fit |
| (5) | Possible **client/panel round** for client-deployed roles | Similar to Round 2 but with a banking product manager |

**Coding rounds expected:** MCQ-style basics (OOP, collections, Java 8) + 2–3 whiteboard/logic problems (string manipulation, array tricks, SQL joins, simple recursion). **Rarely hard LeetCode** for this profile — but be solid enough to do 2 medium DSA problems and flawless SQL (that's a bigger differentiator here than DSA). → **Doc 06（Coding dry runs）**.

**Banking-IT flavor they test that trendy startups skip:**
- Writing a **stored procedure / merge SQL** on the spot
- What is NEFT/RTGS/UPI/ACH — surface-level only; shows curiosity about the domain
- Idempotency, reconciliation and "what if payment processed twice?" thinking
- Comfort with **rotational on-call presence and night deployments**

---

## 4. Study Plan — 7-Day Sprint (+ 30-Day Optional)

### Day-by-day (assuming D-Day is Day 8)

| Day | Focus | Document | Must-do drill |
|---|---|---|---|
| **D1** | Core Java refreshers: OOP pillars, String immutability, Collections (write HashMap behavior from memory), exceptions, Java 8 (streams, Optional, functional interfaces, method refs) | **01** | Hand-write a Stream-mapping from List<User> → Map<city, List<User>>; say HashMap internals aloud |
| **D2** | Concurrency basics + JVM: threads vs executor, synchronized vs Lock, volatile, **Heap vs Stack, GC basics** (needed for prod-support questions too) | **01 + 07 §3** | Take a fake thread-dump; identify one BLOCKED + one WAITING thread |
| **D3** | Spring Boot + MVC: annotations (@RestController, @Service, @Transactional, @Value, profiles), bean scopes, DI tricks, exception handling via @ControllerAdvice, request lifecycle, Actuator endpoints | **02** | Draw the Spring Boot request flow (DispatcherServlet → Controller → Service → Repository → DB) on paper |
| **D4** | SQL + PL/SQL deep-day: joins, group-by-having, window functions; **write a basic stored procedure + cursor + exception block**; EXPLAIN PLAN reading; isolation levels & locking basics | **03 + 07 §4** | Solve 5 join Qs and write 1 SP with a cursor + error handling, unaided |
| **D5** | React/Angular exposure pass: component/data-fetch/props patterns, know lifecycle hooks & routing names so you can converse; then resume deep dive — be ready to defend every resume line | **04 + 05** | Verbal 3-min walkthrough of each resume project, twice |
| **D6** | Coding day: 6–8 medium problems — string reversal/palindrome/anagrams, array two-pointer, matrix rotation, hashmap counting, recursion (fibonacci/factorial/tower), simple OOP design (Employee hierarchy) | **06** | Whiteboard one problem fully with a friend (or aloud) incl. complexity |
| **D7** | **Production support scenarios day** + behavioral STAR polish. Then full mock: 45-min self-run of Rounds 1+2 with a timer | **07 §1–§6** | Say aloud your modeled STAR answer (production issue end-to-end) with timings |

### Optional 30-day plan (if D-Day is ~Month end)
- **Week 1 = D1–D3 above** (Java + Spring)
- **Week 2 = D4–D6 above** (SQL/PLSQL + coding + frontend exposure)
- **Week 3 = Production support mastery + one fake RCA you author** on your own project. Add: read up basics of NEFT/RTGS/UPI/ACH modes + one newsletter on banking IT
- **Week 4 = DRILLS**: 20 quick SQL Qs, 20 Java Qs rapid-fire and 10 STAR answers out loud; one full mock with a peer; final-30-min checklist on the morning of D-Day.

---

## 5. HR & Behavioral Prep (1-yr-experience specific)

### Typical HR curveballs → honest, positive framings

| Question | Suggested honest framing (audio-friendly short) |
|---|---|
| "Why leave after only 1 year?" | *“I have built a solid base — Spring Boot microservices, Kafka pipelines, CI/CD with GitHub Actions/Harness and real prod ownership. My next goal is to apply these in a domain product where technology standards are higher and decisions are long-term. IDBI Intech lets me specialise in BFSI products, which I find the most challenging and meaningful space and I want a 3–5 year run here.”* (Stability-quantified: mention onboarding, timelines delivered, and continuing-momentum, not grievances.) |
| "Open to banking domain?" | *“Yes — banking is where correctness, compliance and audit trails matter; that appeals to me as an engineer. I've already handled reconciliation-style concerns (debit/credit validation, Kafka dead-letter handling) and I want to go deep into AML/reconciliation/middleware products.”* |
| "Notice period" | Give exact statutory/HR-stated days + a polite "I can negotiate/serve out fully." Do NOT say "can leave immediately" — it reads as low-commitment |
| "Relocation to Navi Mumbai" | Confirm whether role is on-site; "Willing to relocate and settle at short notice" + past relocation if any |
| "Salary expectation" | Never give a bare number first. *“My current CTC is ₹X. Given the role's prod-support responsibility and my Java+Kafka+CI/CD exposure, I expect around ₹Y–Z. Open to discussing your band.”* Ask their range first if polite. |
| "Are you ready for 24x7 on-call?" | Don't over-promise. *“Yes — with prior experience of rotating CI/CD executors and being reachable at prod incidents, I understand the rhythm and would follow the runbook discipline.”* |

### 10 STAR-style behavioral questions (tailored for a developer-with-prod-support profile)

1. **Tell me about a production issue you fixed end-to-end.** (Recommended headline story — below.)
2. **Tell me about a disagreement in a code review** — how you resolved it without ego.
3. **Describe a period you were behind a delivery deadline** — what you cut, kept, and communicated.
4. **A technology/tool you had to learn very quickly** — e.g., K8s/Harness/kubectl debugging in a live context.
5. **A bug you missed / something you shipped that broke** — insight + process change after.
6. **How do you handle repeat/recurring escalations on the same theme?** (show pattern→automation→fix)
7. **Tell me about cross-team debugging** — e.g., tracing an issue that spanned service A → Kafka → service B (this one you OWN from Suraj Informatics).
8. **Time you pushed back on a risky request** (e.g., someone wanted an unsafe hotfix direct-to-prod without testing).
9. **Tell me about ownership beyond your ticket** — documentation, runbooks, tests, onboarding a new joiner.
10. **Internship story (GAOTek)** — how you scaled learning from internship to real deadlines.

### Fully-modeled STAR answer (adapt from YOUR real experience)

> **Q: "Tell me about a production issue you fixed end-to-end."**
>
> **S (Situation)** — *At Suraj Informatics, we ran a Spring Boot microservices estate on Kubernetes with Kafka pipelines and CI/CD via GitHub Actions/Harness. One of the ingestion pipelines (for our ticket/ERP project) started lagging — consumers fell behind, downstream dashboards went stale, and the client flagged it as P1 during business hours because their ticket updates were delayed.*
>
> **T (Task)** — *As the closest engineer on the pipeline, I was to diagnose root cause, mitigate, and prevent it, while coordinating with the lead — without blindly "restart the service" fixes.*
>
> **A (Action)** — *Diagnosis first: checked Actuator metrics and Grafana-style dashboards — app errors were fine but consumer lag kept growing. So the bottleneck was not HTTP; it was either Kafka consumers or our processing. kubectl logs / describe pod on one consumer pod showed slow commit timings without exceptions — pointing to a downstream slowness, not the broker. Checked the DB thread pool / connection pool, and did thread dumps (jstack) — many threads WAITING on a DB call inside our consumer loop. Root cause: one of our DB queries had no index on a growing composite column path, so per-message processing time grew as count grew. Immediate mitigation: scaled consumer pods (respecting partition count) and temporarily bumped Hikari maximum pool size, which brought lag down. Permanent fix: added a proper composite index, wrote a concise + tested migration, validated EXPLAIN PLAN before/after, and shipped it via the normal CI/CD pipeline — no direct prod change.*
>
> **R (Result)** — *Lag returned to zero in ~30 minutes after mitigation, stayed at zero after the index rollout, and I updated the runbook so future incidents follow a checklist (I also wrote a reusable Actuator/Dashboard checklist note in the repo README). I never bypassed change control, and I closed the loop with RCA in our sprint.*
>
> **Delivery tips:** calm, not dramatic — the interviewer should hear "metrics-first → hypothesis-driven → disciplined escalation." Name tools (kubectl, jstack, EXPLAIN PLAN) — for this JD they signal exactly what they need.

---

## 6. "Day-1 ... Day-90" Expectations (what THEY will want to hear and what you should say you'd do)

| Window | Realistic expectation |
|---|---|
| **Day 1–30** | Understand the product estate you are assigned to (e.g., i-Recon / i-AML / i@Connect); read architecture, prod runbooks, past RCAs, SDLC/deployment SOPs; shadow a senior on 1–2 tickets, learn terminology (SEVs, CAB, cut-off windows) |
| **Day 31–60** | Take tickets with guidance; when a Sev3/4 hits, handle end-to-end with senior review; know your module's nightly batch and what "green" looks like |
| **Day 61–90** | Self-sufficient on L2 work: own a module's enhancement/customization + on-call; co-author RCAs; propose at least one automation/prevention idea (e.g., better alerting, lookup caching, log hygiene) |

*(Frame it as "my expectations of myself" in interviews, not as if curating the company's plan.)*

## 7. Questions to Ask the Interviewer (8–10 good ones)

1. Which product(s) would I be working on — e.g., i-Recon, i-AML, or i@Connect — and for which kind of client (bank/insurance/government)?
2. How does a typical customization for a bank client flow — from requirement to DB change to release? Who owns the code review?
3. What does the deployment cadence look like — release windows, environments, CI/CD tooling in use (Jenkins? GitLab? Harness?)
4. What is the production-support model — ratio of L1/L2/L3, and does a fresher like me start at L2 with L3 mentorship?
5. What did the last two Sev1/Sev2 incidents look like — and what were the learnings?
6. How is code modernization approached — is there a roadmap to newer Java/Spring versions and any planned serverless/cloud move?
7. What would you say distinguishes your best 1–2-year engineer from an average one, six months in?
8. Training & mentoring structure — any formal onboarding/banking-domain training in the first quarter?
9. Overall cloud/infra landscape — on-premises data centres, or hybrid/any public cloud?
10. Next steps / timeline for the decision & joining.

## 8. "Final 30 Minutes Before Interview" One-Pager Checklist

**12:20 → 12:30 before interview — VERIFY the environment**
- [ ] Laptop/phone charged; log-in link tested; backup dial-in ready; quiet room
- [ ] Water, notepad + pen (or clean scratchpad) within reach

**12:30 → 12:50 — refresh in this order (10–15 min, not more)**
- [ ] Read the JD once more and immediately list the 3 skills you will steer to (Core Java, Spring Boot/REST, SQL/PL-SQL + prod-support attitude)
- [ ] Company 30-seconds: IDBI Intech = bank-owned BFSI tech subsidiary, Navi Mumbai, products like i-Recon/i-AML/i@Connect (Doc 00 §1)
- [ ] Re-listen (mentally) to your modeled STAR answer and your "why 1-yr switch" 60-second script
- [ ] Java flash: HashMap internals, Java-8 stream verbs, heap-vs-stack
- [ ] Spring flash: @RestController vs @Controller, @Transactional pitfall, Profiles
- [ ] SQL flash: join types, GROUP BY vs HAVING, EXPLAIN PLAN reading
- [ ] Prod-support flash: Sev1/Sev2, MTTR, RCA (no-blame), "mitigate first, root-cause next"

**12:50 → 12:58 — mental state**
- [ ] Drop the "I know only 1 year" mindset — you own railway tickets like prod-incident handling, Kafka & CI-CD debug stories that map exactly to this JD
- [ ] Slow speech; pause before answering; repeat the question in your head
- [ ] If a question's technical unknown — say so and show method, never bluff on a banking-domain term you don't know (say, "I've read of it in context of X but I'd want to learn the exact semantics — what's your expectation in this role?")

**Go-time sentence (say to yourself, not aloud):**
> *My one-year of production ownership is precisely the ad they wrote for. I'll show competence by speaking calmly and methodically, not by rattling off.*

---

*Cross-references: 01 Core Java · 02 Spring Boot/MVC · 03 SQL & PL/SQL · 04 React/Angular · 05 Resume Deep Dive · 06 Coding Dry Runs · **07 Production Support & Scenario Questions**.*
