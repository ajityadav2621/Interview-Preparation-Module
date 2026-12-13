# 13 — Thinking & Talking Like a Solution / Software Architect

> Architects are hired for **judgment**: turning vague business needs into designs with explicit trade-offs that teams can build, run and afford.

---

## 1. The architect's process

```mermaid
flowchart LR
  B["Business goal<br/>why are we doing this?"] --> R["Requirements<br/>functional + NFRs + constraints"]
  R --> O["Options<br/>2-3 candidate designs"]
  O --> E["Evaluate<br/>trade-offs, cost, risk, team skills"]
  E --> D["Decide + document<br/>ADR, C4 diagrams"]
  D --> V["Validate<br/>spike, PoC, load test"]
  V --> G["Govern<br/>fitness functions, reviews, metrics"]
  G -. "learn + revisit" .-> R
```

---

## 2. Non-functional requirements (quality attributes)

| NFR | The question to ask | Typical design levers |
|---|---|---|
| **Performance** | p95/p99 latency target? | Caching, async, indexes, colocation |
| **Scalability** | Peak load? Growth in 2 years? | Stateless, partitioning, queues |
| **Availability** | Allowed downtime? RTO / RPO? | Redundancy, multi-AZ, failover |
| **Security** | Data sensitivity? Compliance (PCI, HIPAA, GDPR, DPDP)? | Zero trust, encryption, audit |
| **Consistency** | Can users see stale data? For how long? | Transactions vs eventual |
| **Maintainability** | How many teams? Change frequency? | Modularity, clear boundaries |
| **Observability** | How do we know it works? | SLOs, tracing |
| **Cost** | Budget per month / per transaction? | Right-sizing, serverless vs reserved |
| **Time to market** | When must v1 ship? | Buy vs build, managed services |

> "Architecture is mostly about NFRs. Any design can do the functional requirements; NFRs decide *which* design."

**RTO** = how long to recover. **RPO** = how much data you can lose.

---

## 3. C4 model — how architects draw

```mermaid
flowchart TB
  subgraph L1["Level 1 - Context: system + users + external systems"]
    U["Customer"] --> SYS["Order Platform"]
    SYS --> PAY["Payment provider"]
    SYS --> ERP["Legacy ERP"]
  end
  subgraph L2["Level 2 - Containers: deployable units"]
    WEB["Web app<br/>Next.js"] --> API["Order API<br/>Spring Boot"]
    API --> DB[("Postgres")]
    API --> K[["Kafka"]]
    K --> INT["ERP integration worker<br/>Go"]
  end
  L1 -.-> L2
```

Level 3 (components inside a container) and level 4 (code) only when needed. **Always label arrows** with protocol and purpose.

---

## 4. Architecture Decision Record (ADR) template

```markdown
# ADR-012: Use transactional outbox for order events

## Status
Accepted (2026-03-14)

## Context
Order service must publish OrderPlaced to Kafka. Dual writes caused 0.3% missing events last quarter.

## Options
1. Publish to Kafka after DB commit (current) - simple, loses events on crash
2. Transactional outbox + Debezium CDC - reliable, more infrastructure
3. Event sourcing - reliable, large rewrite

## Decision
Option 2.

## Consequences
+ No lost events, ordering per aggregate
- Operate Debezium; consumers must be idempotent (at-least-once)
Revisit if: we move to a database with native change streams we can consume directly.
```

---

## 5. Classic trade-offs to have opinions on

| Decision | Choose A when… | Choose B when… |
|---|---|---|
| **Monolith vs microservices** | Small team, unclear domain, speed matters → modular monolith | Many teams, independent scaling/deploys, clear bounded contexts |
| **Sync vs async** | User waits for the answer | Side effects, spikes, long work |
| **SQL vs NoSQL** | Relationships, transactions, ad-hoc queries | Massive scale with simple key access patterns |
| **Build vs buy** | Core differentiator | Commodity (auth, payments, search, email) |
| **Strong vs eventual consistency** | Money, inventory, permissions | Feeds, analytics, search, recommendations |
| **Serverless vs containers** | Spiky, event-driven, small team | Steady load, long-running, special runtimes, cost at scale |
| **Java vs Go vs TS** | Java: rich domain, enterprise ecosystem. Go: infra, high-concurrency network services. TS: full-stack teams, BFFs, I/O APIs | |
| **Self-hosted LLM vs API** | Compliance, steady high volume | Speed to market, best quality, variable volume |

---

## 6. The explanation formula (use it everywhere)

> **"Given [context and constraints], I'd choose [option] because [the NFR it optimises]. The trade-off is [what we give up], which is acceptable because [reason]. We'll know it's working when [metric], and we'd revisit if [trigger]."**

Example:
> "Given six teams and a domain we understand well, I'd keep a **modular monolith** with enforced module boundaries, and extract only the **notification service** because it has a very different scaling profile. The trade-off is one deployment pipeline for most teams, acceptable because our deploys take 10 minutes. We'll know it works if lead time stays under a day; we'd revisit if teams start waiting on each other's releases."

---

## 7. Solution architect specifics

```mermaid
flowchart TB
  SA["Solution Architect"] --> BIZ["Business<br/>goals, KPIs, budget, timeline"]
  SA --> INTG["Integration<br/>legacy systems, vendors, APIs, data migration"]
  SA --> CLOUD["Cloud + cost<br/>services, regions, FinOps"]
  SA --> SECC["Security + compliance<br/>data classification, audits"]
  SA --> DEL["Delivery<br/>phases, MVP, risks, team plan"]
```

What they produce: solution blueprint, integration map, cost estimate, risk register, phased roadmap (MVP → v1 → scale), and they **present to non-technical stakeholders**.

**Talking to business people:** translate tech into risk, cost and time.
> Not: "We need Kafka and CDC." → Say: "Today about 3 in 1,000 orders don't reach the warehouse system. This change makes that zero, costs ~₹X/month, and takes two sprints."

---

## 8. Patterns catalogue (name-drop with purpose)

| Area | Patterns |
|---|---|
| Structure | Layered, hexagonal/clean, modular monolith, microservices, cell-based |
| Data | Database-per-service, CQRS, event sourcing, outbox, CDC, saga |
| Integration | API gateway, BFF, anti-corruption layer, strangler fig, pub/sub |
| Resilience | Timeout, retry, circuit breaker, bulkhead, rate limit, load shedding |
| Deployment | Blue/green, canary, feature flags, GitOps |
| AI | RAG, LLM gateway, agent orchestrator, guardrails, eval pipeline |

---

## 9. Interview questions

1. **Tell me about an architecture decision you regret.** — Show learning: context then, what you'd do now, how you'd detect it earlier.
2. **How do you handle a stakeholder who wants microservices because "everyone uses them"?** — Ask which problem they solve; compare cost; propose modular monolith with extraction criteria.
3. **How do you ensure the architecture is followed?** — ADRs, architecture reviews, fitness functions (ArchUnit, dependency-cruiser, lint rules), paved-road templates, metrics.
4. **How do you estimate cloud cost for a design?** — Per-component unit costs × expected load; identify the top 3 cost drivers; design levers (caching, reserved capacity, tiering).
