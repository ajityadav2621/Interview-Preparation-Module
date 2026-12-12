# 07 — End-to-End Workflow Diagrams (how every module connects)

> This is the single most important "basics" file. In the interview, when asked *"walk me through your architecture"*, you should be able to redraw **Diagram 1** and narrate **Diagram 2** step by step, then zoom into any box. Diagrams are Mermaid (renders in GitHub / VS Code / IntelliJ Markdown preview) plus ASCII fallbacks.

---

## Diagram 1 — The big picture: a production AI product (all modules on one page)

```mermaid
flowchart TB
  subgraph Client["① Frontend (02-Frontend)"]
    U[User] --> UI[Next.js + React + TS<br/>Zustand/Redux · Tailwind · design system]
    UI -->|HTTPS / SSE / WebSocket| CDN
  end

  subgraph Edge["② Edge"]
    CDN[CDN / WAF] --> GW[API Gateway<br/>AuthN · rate limit · routing]
  end

  subgraph App["③ Backend services (03-Backend)"]
    GW --> BFF[BFF / API layer<br/>REST · GraphQL · WS]
    BFF --> CORE[Core business services<br/>Java/Go/Python]
    BFF --> ORCH[AI Orchestration service<br/>Python · LangChain/LlamaIndex/LangGraph]
  end

  subgraph AI["④ AI layer (04-AI-LLM)"]
    ORCH --> GUARD[Guardrails<br/>PII · injection · policy]
    ORCH --> RET[Retriever<br/>hybrid search + rerank]
    ORCH --> AGENT[Agent runtime<br/>tools · planner · memory]
    ORCH --> LLMGW[LLM Gateway<br/>routing · fallback · caching · token budgets]
    LLMGW --> P1[(Hosted LLMs<br/>OpenAI/Anthropic/Azure/Bedrock)]
    LLMGW --> P2[(Self-hosted<br/>vLLM/TGI on GPU)]
    AGENT --> TOOLS[Tools / MCP servers<br/>CRM · DB · search · code]
    ORCH --> ML[Predictive models<br/>PyTorch/TF/XGBoost serving]
  end

  subgraph Data["⑤ Data layer (00-Basics/04 · 04-AI-LLM/04)"]
    RET --> VDB[(Vector DB<br/>pgvector/Qdrant/Pinecone)]
    RET --> KW[(Keyword index<br/>OpenSearch BM25)]
    CORE --> SQL[(Postgres)]
    BFF --> CACHE[(Redis<br/>session · semantic cache · rate limit)]
    LLMGW --> CACHE
  end

  subgraph Async["⑥ Async & ingestion"]
    CORE --> BUS[[Kafka / queue]]
    BUS --> INGEST[Ingestion workers<br/>parse · chunk · embed]
    INGEST --> VDB
    INGEST --> KW
    BUS --> ANALYTICS[Analytics / feedback / evals]
  end

  subgraph Ops["⑦ Platform (05-DevOps-MLOps)"]
    CI[GitHub Actions / GitLab CI / Jenkins] --> REG[(Image registry)] --> K8S[Kubernetes + Helm/ArgoCD]
    OBS[OpenTelemetry · Prometheus · Grafana · Langfuse] -.-> App
    OBS -.-> AI
  end
```

**How to narrate it (60 seconds):**
"The user hits a Next.js app served via CDN. Requests go through a gateway that authenticates, rate-limits per tenant, and routes. A BFF shapes data for the UI and opens an SSE stream. AI requests go to an orchestration service that runs guardrails, retrieves context via hybrid search from a vector DB and BM25 index, optionally runs an agent loop calling tools, and calls models through an LLM gateway that handles routing, fallback, caching and cost budgets. Core business data lives in Postgres; Redis handles sessions, rate limits, and semantic cache. Documents are ingested asynchronously through Kafka workers that chunk and embed. Everything is containerized, deployed via CI/CD to Kubernetes, and observed with OpenTelemetry plus LLM-specific tracing and evals."

---

## Diagram 2 — Life of ONE chat request (sequence, with latency budget)

```mermaid
sequenceDiagram
  autonumber
  participant B as Browser (React)
  participant G as Gateway
  participant A as BFF / Chat API
  participant R as Redis
  participant O as Orchestrator
  participant V as Vector DB + BM25
  participant RR as Reranker
  participant L as LLM Gateway → Provider
  participant K as Kafka

  B->>G: POST /chat (JWT, message, conversationId)  [Accept: text/event-stream]
  G->>G: verify JWT, tenant rate limit (token bucket in Redis)
  G->>A: forward (+ traceId)
  A->>R: load session/memory, check exact cache
  R-->>A: miss
  A->>O: run(query, history, tenant, user ACL)
  O->>O: guardrails: PII redact, injection check (~20ms)
  O->>O: query rewrite (condense follow-up w/ history) (~300ms, small model)
  O->>R: semantic cache lookup (embedding sim > 0.95)
  R-->>O: miss
  par hybrid retrieval (~50ms)
    O->>V: kNN(embedding, filter tenant+ACL, k=50)
    O->>V: BM25(query, filter, k=50)
  end
  O->>O: Reciprocal Rank Fusion
  O->>RR: rerank top-50 → top-6 (~100ms)
  O->>L: stream(prompt = system + context + history + question)
  L-->>O: token… token… (TTFT ~500ms, ~60 tok/s)
  O-->>A: tokens (async generator)
  A-->>B: SSE: event: token / data: "..."
  B->>B: buffer → flush per animation frame → render markdown
  L-->>O: done (usage)
  O->>O: output guardrails, attach citations
  A-->>B: SSE: event: done (citations, usage)
  A->>K: publish ChatCompleted(trace, tokens, cost, latency)
  K-->>K: consumers: analytics, cost metering, eval sampling, cache warm
```

**Latency budget (target: TTFT < 1.5 s p95):**
| Step | Budget |
|---|---|
| Gateway + auth + rate limit | 10 ms |
| Session/cache lookups | 5 ms |
| Guardrails | 20–50 ms |
| Query rewrite (small fast model, optional) | 200–400 ms |
| Embedding the query | 30–100 ms |
| Hybrid retrieval | 30–80 ms |
| Rerank | 50–150 ms |
| LLM TTFT | 300–800 ms |
| **Total to first token** | **~0.7–1.6 s** |

Talking points: parallelize what you can (retrieval legs, cache + guardrails), skip query rewrite on first-turn questions, cache embeddings, put reranker on GPU, choose provider region near your servers.

---

## Diagram 3 — Document ingestion pipeline (RAG indexing)

```mermaid
flowchart LR
  S[Sources<br/>S3 · SharePoint · Confluence · DB · web] --> C[Connector<br/>+ ACL capture]
  C --> Q[[Queue: doc.changed]]
  Q --> P[Parser<br/>PDF/HTML/DOCX · OCR · tables]
  P --> CL[Clean & normalize<br/>dedupe · boilerplate removal]
  CL --> CH[Chunker<br/>structure-aware · 300–800 tokens · overlap]
  CH --> EN[Enricher<br/>title · section path · summary · metadata]
  EN --> HASH{content hash<br/>changed?}
  HASH -- no --> SKIP[skip]
  HASH -- yes --> EMB[Embed in batches<br/>rate-limited · retried]
  EMB --> UP[(Upsert vector DB<br/>+ BM25 index)]
  UP --> REG[(Doc registry<br/>version · lineage · ACL)]
  REG --> EV[Eval: retrieval smoke test]
```

Key points: idempotent upserts keyed by `(doc_id, chunk_idx, version)`, deletes propagate (tombstones), ACLs stored as metadata for filter-at-query-time, embedding model version stored per vector for blue/green re-indexing.

---

## Diagram 4 — Agent loop with tools (multi-agent orchestration)

```mermaid
flowchart TD
  IN[User goal] --> SUP[Supervisor / Planner agent]
  SUP -->|plan: steps| ST{Next step?}
  ST -->|research| RA[Research agent<br/>tools: search, RAG]
  ST -->|data| DA["Data agent<br/>tools: SQL read-only, API"]
  ST -->|action| AA[Action agent<br/>tools: create ticket, email]
  AA --> HITL{High-risk action?}
  HITL -- yes --> HUMAN[Human approval]
  HITL -- no --> EXEC[Execute tool]
  HUMAN --> EXEC
  RA --> MEM[(Shared state / memory<br/>LangGraph checkpoint)]
  DA --> MEM
  EXEC --> MEM
  MEM --> SUP
  ST -->|done| CRIT[Critic / verifier] --> OUT[Final answer + trace]
  SUP -. guard .-> LIM[Limits: max steps, max tokens, timeout, budget]
```

---

## Diagram 5 — Frontend streaming internals

```mermaid
flowchart LR
  F["fetch(POST /chat, signal)"] --> RS[response.body.getReader]
  RS --> DEC[TextDecoder + SSE parser<br/>split on blank line]
  DEC --> BUF[Token buffer<br/>useRef]
  BUF -->|requestAnimationFrame flush| ST[Zustand store<br/>messages, status]
  ST --> MSG[Message component<br/>memoized]
  MSG --> MD[Markdown render<br/>sanitized · code highlight in worker]
  STOP[Stop button] --> AB[AbortController.abort] --> F
  ST --> LIVE[aria-live region]
```

---

## Diagram 6 — CI/CD + MLOps pipeline (code, prompts, and models are all versioned artifacts)

```mermaid
flowchart LR
  DEV[PR opened] --> L[Lint · typecheck · unit tests]
  L --> SEC[SAST · dependency · secret scan]
  SEC --> B[Build Docker images<br/>multi-stage · SBOM]
  B --> IT[Integration tests<br/>testcontainers]
  IT --> EVAL[LLM eval suite<br/>golden set · faithfulness · regressions vs main]
  EVAL -->|score ≥ threshold| MERGE[Merge to main]
  MERGE --> PUSH[(Registry: image@sha256)]
  PUSH --> GITOPS[Update Helm values in env repo]
  GITOPS --> ARGO[Argo CD sync → staging]
  ARGO --> SMOKE[Smoke + e2e]
  SMOKE --> CAN[Canary 5% prod<br/>Argo Rollouts]
  CAN --> SLO{SLOs + online eval OK?}
  SLO -- yes --> FULL[100%]
  SLO -- no --> RB[Auto rollback]
```

---

## Diagram 7 — Break-fix / incident workflow (the "SOP" in the JD)

```mermaid
flowchart TD
  AL[Alert: p95 TTFT > 3s / error rate > 2%] --> TRI[On-call triage<br/>ack in 5 min, severity]
  TRI --> COMMS[Open incident channel<br/>IC · comms · scribe]
  TRI --> MIT{Can mitigate fast?}
  MIT -- yes --> ACT[Rollback / feature flag off / failover provider / scale out]
  MIT -- no --> DIAG[Diagnose: dashboards → traces → logs<br/>what changed? deploy, config, provider, traffic]
  DIAG --> ACT
  ACT --> VER[Verify SLO recovered]
  VER --> PM[Blameless postmortem<br/>timeline · root cause · 5 whys · actions]
  PM --> RUN[Update runbook + alerts + tests]
```

---

## Module-wise "what you must know before touching it" checklist

| Module | Know BEFORE you start | You're ready when you can… |
|---|---|---|
| Frontend | DOM, event loop, CSS layout, HTTP, fetch, TS types | explain why a component re-renders and how streaming text avoids jank |
| Backend APIs | HTTP semantics, status codes, idempotency, auth, SQL | design a REST resource set + error model + pagination for a chat product |
| Microservices/events | Networking, transactions, CAP, queues | explain outbox, idempotent consumer, saga, and when NOT to split services |
| LLM engineering | Tokens, context window, sampling, cost formula | estimate cost & latency of a feature and design fallbacks |
| RAG | Embeddings, similarity, indexes, chunking | debug "the answer is wrong" by isolating retrieval vs generation |
| Agents | Function calling, JSON schema, state machines | bound an agent (steps, budget, permissions, HITL) and test it |
| Vector DB | ANN, HNSW params, filtering, recall | hit 95% recall @ < 50 ms with tenant filtering |
| PyTorch/TF | Tensors, training loop, inference vs training | serve a model behind an API with batching and versioning |
| Docker/K8s | Linux processes, namespaces, networking | write a production Dockerfile + Deployment with probes, limits, HPA |
| CI/CD | Git, testing, artifacts | design a pipeline with quality gates including LLM evals |
| Observability/SRE | Metrics/logs/traces, SLOs | define SLOs and run an incident end-to-end |
| DSA | Big-O, recursion, core structures | identify the pattern from constraints within 2 minutes |
| Leadership | Your own project history | tell 8 STAR stories with numbers |
