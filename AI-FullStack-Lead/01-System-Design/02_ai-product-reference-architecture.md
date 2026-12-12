# 02 — AI Product Reference Architecture (component-by-component deep dive)

> Use with `00-Basics-First/07_end-to-end-workflow-diagrams.md` Diagram 1. Here each box is opened up: responsibilities, design choices, failure modes, interview questions.

---

## 1. API Gateway
**Responsibilities:** TLS termination, JWT/OIDC validation, tenant resolution, rate limiting (per user/tenant/API key — requests AND tokens), request size limits, routing, WAF, request IDs.
**Choices:** Kong, Envoy/Istio gateway, AWS API Gateway, Nginx, Spring Cloud Gateway.
**Pitfalls:** idle timeouts killing SSE; buffering; per-instance rate limits (use Redis-backed distributed limiter).

### Token-aware rate limiting (common deep dive)
- Two buckets: requests/min and **tokens/min** per tenant.
- Pre-charge estimated tokens (`prompt_tokens + max_tokens`) at admission; reconcile with actual usage on completion.
- Redis Lua script for atomic token bucket:
```lua
-- KEYS[1]=bucket  ARGV: capacity, refill_per_sec, now_ms, cost
local b = redis.call('HMGET', KEYS[1], 'tokens', 'ts')
local tokens = tonumber(b[1]) or tonumber(ARGV[1])
local ts = tonumber(b[2]) or tonumber(ARGV[3])
local elapsed = (tonumber(ARGV[3]) - ts) / 1000
tokens = math.min(tonumber(ARGV[1]), tokens + elapsed * tonumber(ARGV[2]))
local allowed = tokens >= tonumber(ARGV[4])
if allowed then tokens = tokens - tonumber(ARGV[4]) end
redis.call('HMSET', KEYS[1], 'tokens', tokens, 'ts', ARGV[3])
redis.call('PEXPIRE', KEYS[1], 60000)
return allowed and 1 or 0
```

## 2. BFF (Backend-for-Frontend)
Shapes data per client (web, mobile), aggregates calls, owns the **streaming protocol** to the browser, hides internal service topology. Often Next.js Route Handlers / a Node or Spring service. GraphQL fits when the UI needs flexible aggregation; streaming chat stays REST+SSE.

## 3. AI Orchestration Service
**Responsibilities:** conversation memory, prompt assembly (templates + versioning), retrieval, tool/agent execution, guardrails, structured output parsing, streaming relay, telemetry.
**Design principles:**
- **Prompts are code:** stored in repo (or prompt registry) with version, reviewed, evaluated in CI.
- **Pipelines as explicit graphs** (LangGraph / LlamaIndex workflows / own DAG) — testable nodes, checkpoints, retries per node.
- **Stateless workers**, state in Redis/Postgres (conversation, agent checkpoints).
- **Cancellation propagation:** client disconnect → cancel LLM call (saves money).

## 4. LLM Gateway (central control point — very common interview topic)
| Feature | Why |
|---|---|
| Unified API across providers | Swap/route models without app changes (LiteLLM, Portkey, own) |
| Model routing | Cheap model for easy tasks; strong model for hard ones (classifier or rules) |
| Fallback chain | Provider A 5xx/429 → provider B → smaller model |
| Retries/backoff | Respect `Retry-After` |
| Caching | Exact + semantic + provider prompt caching |
| Quotas & budgets | Per tenant/team token budgets, hard stop or degrade |
| Observability | Tokens, cost, latency, TTFT, errors per model/tenant/feature |
| Security | Keys in vault, PII redaction, zero-retention endpoints, region pinning |
| Load balancing | Across multiple deployments/keys to multiply TPM limits |

## 5. Retrieval Service
Hybrid search (dense + BM25) → fusion (RRF) → rerank → context packing (dedupe, order, token budget) → citations. Details in `04-AI-LLM/02_rag-enterprise-deep.md`.

## 6. Agent Runtime
Tool registry (JSON schemas), per-tool authz (agent acts *as the user*, never with super-user creds), sandboxed code execution, step/time/token limits, human-in-the-loop for writes, durable state for long tasks. Details in `04-AI-LLM/03`.

## 7. Guardrails
- **Input:** PII detection/redaction (Presidio), prompt-injection classifiers, topic/policy filters, max length.
- **Retrieved content:** treat as untrusted (indirect injection inside documents!). Delimit and instruct the model that content is data.
- **Output:** schema validation (Pydantic/Zod), toxicity, PII leakage, grounding check (claims supported by citations), URL/code safety.
- **Action:** allow-lists, confirmation for irreversible actions.

## 8. Data stores
| Store | Holds |
|---|---|
| Postgres | Users, tenants, conversations, messages, feedback, prompt versions, eval results, documents registry |
| pgvector / Qdrant / Pinecone | Chunk embeddings + metadata (tenant, ACL, doc version) |
| OpenSearch | BM25 index, logs |
| Redis | Sessions, rate limits, semantic cache, pub/sub for stream fan-out, distributed locks |
| S3 | Raw documents, parsed text, eval datasets, model artifacts |
| Kafka | Domain events, usage events, ingestion triggers |
| Warehouse (Snowflake/BigQuery) | Analytics, cost reports, usage trends (JD: "assess usage/utilization trends") |

### Minimal schema
```sql
create table conversation (id uuid primary key, tenant_id uuid not null, user_id uuid not null,
  title text, created_at timestamptz default now());
create table message (id uuid primary key, conversation_id uuid references conversation(id),
  role text check (role in ('user','assistant','tool','system')), content text,
  model text, prompt_version text, input_tokens int, output_tokens int, latency_ms int,
  cost_usd numeric(10,6), trace_id text, created_at timestamptz default now());
create index on message (conversation_id, created_at);
create table chunk (id uuid primary key, tenant_id uuid, doc_id uuid, doc_version int,
  ord int, text text, acl text[], embedding vector(1024), embed_model text);
create index on chunk using hnsw (embedding vector_cosine_ops) with (m=16, ef_construction=200);
create index on chunk (tenant_id, doc_id);
```

## 9. Multi-tenancy models
| Model | Isolation | Cost | When |
|---|---|---|---|
| Shared tables + `tenant_id` filter (+ Postgres RLS) | Logical | Lowest | SMB SaaS |
| Schema/namespace/collection per tenant | Medium | Medium | Mid-market; vector DB namespaces |
| DB/cluster per tenant | Physical | Highest | Enterprise/regulated, data residency |
Always: tenant id from the **token**, never from the request body; filter in the data layer; test for cross-tenant leakage in CI.

## 10. Predictive ML alongside LLMs
Feature store (Feast) → model registry (MLflow) → serving (BentoML/Triton/KServe/SageMaker) → monitoring (drift). LLM may *call* a predictive model as a tool ("get churn risk for account X").

## 11. Interview questions on this architecture
1. Why put an LLM gateway in front instead of calling providers directly from each service?
2. How do you prevent one tenant from consuming all your TPM quota?
3. How do you scale SSE across 20 pods when a reconnect lands on a different pod? (Resume from Redis stream/`Last-Event-ID`, or persist message progress.)
4. Where do you enforce document ACLs and why not post-filter in the LLM prompt?
5. Your provider has an outage. Walk me through what users experience and what your system does.
