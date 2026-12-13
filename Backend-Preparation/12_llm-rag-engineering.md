# 12 — LLM & RAG Engineering (Production View)

> LLM and RAG engineers are backend engineers with extra failure modes: **non-determinism, hallucination, cost per token, latency, and prompt injection**. Interviews test whether you can make that reliable.

---

## 1. The basics in short

| Term | One-liner |
|---|---|
| **LLM** | A model that predicts the next token given previous tokens |
| **Token** | A piece of text (~¾ of an English word); you pay and wait per token |
| **Context window** | Max tokens the model can read at once (prompt + documents + history) |
| **Embedding** | A vector of numbers representing meaning; similar texts → nearby vectors |
| **RAG** | Retrieve relevant documents at query time and put them in the prompt so answers are grounded and current |
| **Tool / function calling** | Model outputs a structured request to call your function; you run it and return the result |
| **Agent** | A loop: model plans → calls tools → observes → repeats until done |
| **MCP** | Model Context Protocol — a standard way to expose tools and data sources to AI apps |
| **Evals** | Automated tests for LLM behaviour (accuracy, groundedness, safety) |
| **Fine-tuning** | Changing model weights for style/format/domain behaviour — not the default way to add knowledge |

**RAG vs fine-tuning vs long context**

| Need | Best tool |
|---|---|
| Fresh / private / changing knowledge, with citations | **RAG** |
| Consistent format, tone, narrow task, smaller cheaper model | Fine-tuning |
| A few documents for one task | Put them in a long context (with prompt caching) |

---

## 2. RAG architecture — two pipelines

```mermaid
flowchart TB
  subgraph Ingest["Offline / async: ingestion pipeline"]
    SRC["Sources<br/>PDFs, Confluence, DB, tickets"] --> PARSE["Parse + clean<br/>OCR, tables, layout"]
    PARSE --> CHUNK["Chunk<br/>by structure, 300-800 tokens, overlap"]
    CHUNK --> META["Attach metadata<br/>doc id, title, section, ACL, date"]
    META --> EMB["Embed chunks"]
    EMB --> IDX[("Vector index + keyword index")]
  end
  subgraph Query["Online: query pipeline"]
    Q["User question"] --> RW["Query rewrite<br/>use chat history, expand"]
    RW --> RET["Hybrid retrieve<br/>vector + BM25, filtered by ACL"]
    IDX --> RET
    RET --> RR["Rerank<br/>cross-encoder, keep top 5-10"]
    RR --> PR["Build prompt<br/>instructions + context + question"]
    PR --> LLM["LLM generate (stream)"]
    LLM --> GR["Guardrails + citation check"]
    GR --> ANS["Answer with sources"]
  end
```

**Professional explanation:** "RAG is two systems. The ingestion pipeline turns messy documents into well-chunked, permission-tagged, embedded records — and is where most quality is won or lost. The query pipeline rewrites the question, runs hybrid retrieval filtered by the user's permissions, reranks, and asks the model to answer *only* from the provided context with citations."

---

## 3. Why each step exists (the internals)

| Step | Why | Common failure |
|---|---|---|
| Chunking by structure (headings, paragraphs) | Chunks must be self-contained units of meaning | Fixed 512-char splits cut tables and sentences |
| Metadata + ACLs | Filtering, citations, security | Leaking other teams' documents |
| **Hybrid search** | Vectors catch meaning; BM25 catches exact terms (error codes, product names) | Pure vector misses "ERR-4012" |
| **Reranking** | Cross-encoder scores (query, chunk) pairs precisely | Top-k from ANN alone is noisy |
| Query rewriting | "What about the second one?" needs history to be searchable | Retrieval on vague follow-ups |
| Grounded prompt | Reduce hallucination | Model answers from its own memory |

**Vector index internals:** ANN algorithms — **HNSW** (graph, fast, memory-heavy), **IVF** (clusters, scan nearest clusters), **PQ** (compress vectors). Trade recall vs latency vs memory. Stores: pgvector, Qdrant, Weaviate, Milvus, OpenSearch, Pinecone.

---

## 4. A minimal query pipeline (TypeScript-like pseudocode)

```ts
async function answer(question: string, user: User, history: Msg[]) {
  const q = await rewriteQuery(question, history);                       // small fast model
  const [vec, kw] = await Promise.all([
    vectorStore.search(await embed(q), { k: 40, filter: { aclGroups: user.groups } }),
    keywordIndex.search(q, { k: 40, filter: { aclGroups: user.groups } }),
  ]);
  const candidates = reciprocalRankFusion(vec, kw);                       // merge rankings
  const top = (await reranker.rank(q, candidates)).slice(0, 8);
  const prompt = buildPrompt({
    system: "Answer only from the context. Cite sources as [n]. If not found, say you don't know.",
    context: top.map((c, i) => `[${i + 1}] ${c.title}\n${c.text}`).join("\n\n"),
    question,
  });
  return llm.stream(prompt, { maxTokens: 800, temperature: 0.2 });
}
```

The same pipeline is built in **Java** with Spring AI / LangChain4j and in **Go** with provider SDKs + pgvector — the architecture is language-independent.

---

## 5. Agents and tool calling

```mermaid
sequenceDiagram
  participant U as User
  participant O as Orchestrator (your backend)
  participant L as LLM
  participant T as Tools (APIs, DB, MCP servers)
  U->>O: "Refund order 123 if it arrived damaged"
  O->>L: messages + tool definitions
  L-->>O: tool_call getOrder(123)
  O->>T: getOrder(123) with user's permissions
  T-->>O: order data
  O->>L: tool result
  L-->>O: tool_call createRefund(123)
  O->>U: confirmation required (side effect)
  U->>O: approve
  O->>T: createRefund(123)
  O->>L: result
  L-->>O: final answer
  O-->>U: "Refund issued"
```

**Production rules for agents:** max steps and budget per run, per-tool permissions using the *user's* identity, human approval for irreversible actions, idempotent tools, full trace of every step, timeouts, and durable execution (Temporal / queues) for long tasks.

---

## 6. LLM platform architecture (what an AI architect draws)

```mermaid
flowchart LR
  APPS["Product services"] --> GW["AI / LLM gateway<br/>auth, quotas, routing, fallback,<br/>caching, PII redaction, cost tracking"]
  GW --> P1["Hosted model A"]
  GW --> P2["Hosted model B"]
  GW --> P3["Self-hosted model<br/>vLLM on GPUs"]
  APPS --> RAG["Retrieval service"]
  RAG --> VDB[("Vector + keyword index")]
  GW --> OBS["LLM observability<br/>traces, tokens, latency, cost"]
  OBS --> EVAL["Eval pipeline<br/>offline datasets + online sampling"]
```

**Cost & latency levers**
| Lever | Effect |
|---|---|
| Model routing (small model for easy queries, large for hard) | 5–20× cheaper |
| Prompt caching (stable system prompt + docs first) | Lower cost and time-to-first-token |
| Semantic / exact response cache | Skip the model for repeats |
| Streaming | Lower *perceived* latency |
| Shorter context (better retrieval, fewer chunks) | Cheaper, often more accurate |
| Batch APIs for offline jobs | Cheaper per token |

---

## 7. Evaluation — the most senior signal

```mermaid
flowchart LR
  DS["Golden dataset<br/>questions + expected answers + sources"] --> RUN["Run pipeline"]
  RUN --> RM["Retrieval metrics<br/>recall at k, MRR, nDCG"]
  RUN --> GM["Generation metrics<br/>faithfulness, answer relevance,<br/>citation accuracy"]
  RM & GM --> CI["CI gate: block regressions"]
  PROD["Production"] --> FB["User feedback + sampled traces"] --> DS
```

- **Evaluate retrieval separately from generation** — if the right chunk isn't retrieved, no prompt will fix it.
- LLM-as-judge for faithfulness/relevance, calibrated against human labels.
- Every prompt/model/chunking change runs the eval suite before release — prompts are code.

---

## 8. Interview questions

1. **Answers are wrong in your RAG system — how do you debug?** — Check retrieval first (was the right chunk in top-k?), then reranking, then prompt/grounding, then the model. Fix chunking/metadata/hybrid search before touching prompts.
2. **How do you handle document permissions in RAG?** — Store ACLs as metadata at ingestion; filter at retrieval with the user's groups; sync ACL changes; never rely on the model to hide data.
3. **How do you keep the index fresh?** — Event/CDC-driven incremental ingestion, content hashes to skip unchanged docs, delete propagation, re-embedding when the embedding model changes (versioned indexes).
4. **How do you reduce hallucinations?** — Better retrieval, "answer only from context / say I don't know", citations with verification, lower temperature, structured outputs, evals.
5. **How would you defend against prompt injection in retrieved documents?** — Treat retrieved text as data, delimit it, restrict tools, require approval for side effects, scan/flag suspicious content, least-privilege credentials.
6. **When would you self-host a model?** — Data residency/compliance, predictable high volume (cost), latency control, customisation; trade-off is GPU ops burden.
