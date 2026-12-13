# 01 — What Modern Backend, Architect, LLM & RAG Engineers Look Like (2026)

> Know the role you're interviewing for — each one is judged on different signals.

---

## 1. The role map

```mermaid
flowchart TB
  BE["Backend Engineer<br/>APIs, business logic, data"] --> SBE["Senior Backend<br/>scaling, reliability, design"]
  SBE --> PE["Platform / Infra Engineer<br/>K8s, CI/CD, internal platforms"]
  SBE --> SWA["Software Architect<br/>one product: structure, patterns, quality"]
  SWA --> SOA["Solution Architect<br/>business problem to end-to-end solution<br/>across systems, vendors, cloud"]
  SOA --> EA["Enterprise Architect<br/>org-wide standards + roadmap"]
  SBE --> LLME["LLM / AI Engineer<br/>prompting, tool use, agents, evals"]
  LLME --> RAGE["RAG Engineer<br/>ingestion, retrieval, ranking, grounding"]
  LLME --> AIA["AI Architect<br/>AI platform, gateways, governance"]
```

| Role | Owns | Judged on |
|---|---|---|
| **Backend Engineer** | Services, APIs, DB schemas, tests | Correctness, clean code, SQL, concurrency basics |
| **Senior Backend** | A domain end to end, on-call, design docs | Trade-offs, scaling, failure handling, mentoring |
| **Platform Engineer** | Internal developer platform, K8s, pipelines, observability | Automation, reliability, developer experience |
| **Software Architect** | Internal structure of one or a few systems | Modularity, patterns, NFRs, tech-debt strategy |
| **Solution Architect** | Mapping a business need to a full solution (apps, integrations, cloud, security, cost) | Requirements → design → cost → risk → roadmap; communication with business |
| **LLM / AI Engineer** | Features built on LLMs: prompts, tool calling, agents, guardrails, evals | Evaluation discipline, latency/cost control, safety |
| **RAG Engineer** | The knowledge pipeline: ingest, chunk, embed, index, retrieve, rerank, cite | Retrieval quality metrics, freshness, permissions, grounding |
| **AI Architect** | AI platform: model gateway, vector infra, data governance, observability | Build vs buy, vendor strategy, compliance, cost at scale |

---

## 2. Software architect vs solution architect (common question)

```mermaid
flowchart LR
  subgraph SW["Software Architect - inside the box"]
    s1["Modules + layers"]
    s2["Design patterns"]
    s3["Code quality, testability"]
    s4["Tech stack within the app"]
  end
  subgraph SO["Solution Architect - across boxes"]
    o1["Business goals + constraints"]
    o2["Which systems, build vs buy"]
    o3["Integration, data flows, security"]
    o4["Cost, timeline, risk, compliance"]
  end
  SO -- "hands a solution blueprint to" --> SW
```

> "A software architect decides **how one system is built well**. A solution architect decides **which systems, integrations and trade-offs solve a business problem**, and is accountable for cost, risk and delivery across them."

---

## 3. The 2026 backend skill stack

```mermaid
flowchart TB
  subgraph Core["Core (must be deep)"]
    L["One primary language deeply<br/>Java 21+, Go, or TypeScript"]
    DB["SQL + PostgreSQL internals"]
    API["API design: REST, gRPC, events"]
    CC["Concurrency + transactions"]
  end
  subgraph Dist["Distributed systems"]
    K["Kafka / queues, outbox, sagas"]
    CA["Redis caching"]
    RS["Resilience patterns"]
  end
  subgraph Ops["Production"]
    CN["Docker, Kubernetes, Terraform"]
    OB["OpenTelemetry, SLOs"]
    SEC["OAuth2/OIDC, zero trust, secrets"]
  end
  subgraph AI["AI-era additions"]
    LLM["LLM APIs, tool calling, MCP"]
    VEC["Vector search + hybrid search"]
    EV["Evals, guardrails, AI gateways"]
  end
```

**What changed vs 5 years ago**

| Then | Now |
|---|---|
| Thread-per-request with huge pools (Java) | **Virtual threads** (Java 21), goroutines, async Node — cheap concurrency |
| Microservices by default | **Modular monolith first**, extract services when justified |
| Logs + dashboards | **OpenTelemetry** traces/metrics/logs, SLO-based alerting |
| VMs + scripts | Kubernetes, GitOps, serverless, Infrastructure as Code |
| Keyword search | **Hybrid search** (BM25 + vectors) + rerankers |
| Rule engines / ML teams only | Every backend team calls LLMs; needs evals, cost control, guardrails |
| Engineers write all code | AI assistants write a lot; engineers design, review, verify, own production |

---

## 4. Levels — what "senior" sounds like

| Level | You talk about… |
|---|---|
| Junior | How to implement the endpoint |
| Mid | Validation, tests, transactions, error handling |
| Senior | Concurrency, failure modes, idempotency, scaling, observability, on-call |
| Staff / Architect | Constraints, NFRs, trade-offs, cost, team boundaries, migration and risk, **why not the alternatives** |

---

## 5. 60-second intro template

> "I'm a backend engineer with **N years** building **[domain]** systems in **[Java/Spring Boot, Go, TypeScript]**. I recently owned **[service]**, handling **[X req/s, Y TB]**. I designed **[key decision, e.g. moved order processing to an outbox + Kafka pipeline]**, which **[result: cut p99 from 800 ms to 120 ms / removed double-charges]**. Lately I've been building **RAG-based assistants** — ingestion, hybrid retrieval and evaluation — and I enjoy the architecture side: turning requirements into designs that teams can actually operate."
