# 04 — Vector Databases & Large-Scale Semantic Search

> JD: "Integrate and manage custom vector databases ensuring sub-second API responses through efficient indexing, caching, and database query optimization."

## 1. Landscape
| DB | Type | Highlights |
|---|---|---|
| **pgvector** (Postgres) | Extension | HNSW/IVFFlat, SQL joins, transactions, RLS, one less system; great up to ~10–50M vectors with tuning |
| **Qdrant** | Native (Rust) | Filtered HNSW (payload indexes), quantization, sharding/replication |
| **Weaviate** | Native (Go) | Hybrid search built in, modules, multi-tenancy |
| **Milvus / Zilliz** | Native, distributed | Billion-scale, many index types (HNSW, IVF_PQ, DiskANN, GPU) |
| **Pinecone** | Managed SaaS | Serverless, namespaces, low ops |
| **Elasticsearch/OpenSearch** | Search engine + kNN | BM25 + vectors + aggregations in one |
| **Redis (RediSearch)** | In-memory | Ultra-low latency, semantic cache |
| **Chroma / LanceDB / FAISS** | Embedded/lib | Prototyping, local, FAISS = library not DB |
| **Vespa** | Search platform | Hybrid + ranking at massive scale |

**Selection criteria:** scale (vectors, QPS), filtering needs, hybrid search, multi-tenancy, ops capacity, cost, existing stack, consistency/transactions, managed vs self-hosted, region/data residency.

## 2. Index algorithms (know the knobs)
### HNSW
- Layered graph; top layers sparse "highways", bottom layer all nodes.
- Build params: `M` (neighbors per node, 16–64; ↑ recall & memory), `ef_construction` (100–400; ↑ build quality & time).
- Query param: `ef_search` (≥ k; ↑ recall, ↑ latency). **Primary runtime tuning knob.**
- Memory: vectors + ~`M × 2 × 4 bytes` per node for links.
- Deletes are tombstones → periodic rebuild/compaction.

### IVF (Inverted File)
- k-means into `nlist` centroids (≈ √N); query probes `nprobe` lists. Needs training; less memory than HNSW; recall depends on nprobe.

### Quantization
- **Scalar (SQ8):** float32 → int8, 4× smaller, ~1% recall loss.
- **Product (PQ):** split vector into m subvectors, each coded by 256-centroid codebook → 1 byte each. 32–64× compression; rerank top candidates with full vectors.
- **Binary:** 1 bit/dim, 32×, Hamming distance + rescoring; works with some models.

### DiskANN / SPANN
Graph on SSD with compressed vectors in RAM → billions of vectors on one node.

## 3. Filtering — where real systems break
- **Post-filter:** ANN top-k then filter → may return far fewer than k for selective filters.
- **Pre-filter:** filter then brute-force/ANN on subset → accurate; slow if subset large unless supported.
- **Filtered ANN (in-traversal):** Qdrant/Weaviate/Milvus/pgvector 0.8+ iterative scans. Create **payload/metadata indexes** on filter fields (tenant_id, acl, doc_type, date).
- **Multi-tenancy:** namespace/collection per large tenant; shared collection + tenant filter (with index) for many small tenants; partition key in Milvus.

## 4. pgvector tuning recipe
```sql
CREATE EXTENSION IF NOT EXISTS vector;
CREATE TABLE chunks (id bigserial PRIMARY KEY, tenant_id uuid NOT NULL, doc_id uuid,
  content text, embedding vector(1024));
CREATE INDEX ON chunks USING hnsw (embedding vector_cosine_ops) WITH (m = 16, ef_construction = 128);
CREATE INDEX ON chunks (tenant_id);

SET hnsw.ef_search = 80;                 -- recall/latency knob per session
SET hnsw.iterative_scan = relaxed_order; -- pgvector ≥0.8: keep scanning when filters drop results

SELECT id, content, 1 - (embedding <=> $1) AS score
FROM chunks WHERE tenant_id = $2
ORDER BY embedding <=> $1 LIMIT 20;
```
- `<=>` cosine distance, `<->` L2, `<#>` negative inner product.
- Build index **after** bulk load; raise `maintenance_work_mem`; parallel builds.
- Keep the index in RAM (`shared_buffers`, instance size); watch `EXPLAIN` uses `Index Scan using … hnsw`.
- Hybrid in Postgres: `tsvector` + GIN for BM25-ish ranking (`ts_rank`) or ParadeDB/pg_search for real BM25, fuse with RRF in SQL CTE.
- Partition by tenant for very large tenants; halfvec (fp16) for 2× memory savings.

## 5. Achieving sub-second (actually sub-100 ms) retrieval
| Lever | Effect |
|---|---|
| Embedding cache for queries (Redis, hash→vector) | Skip 30–100 ms embed call on repeats |
| Local/fast embedding model (on GPU/CPU ONNX) | 5–20 ms vs API 100 ms |
| Tune `ef_search`/`nprobe` to recall target | Avoid over-searching |
| Quantization + rescoring | Fit in RAM, faster distance |
| Metadata indexes for filters | Avoid slow filtered scans |
| Parallel dense + sparse queries | Latency = max not sum |
| Limit candidates for reranker (≤ 50) and batch on GPU | Rerank 30–80 ms |
| Replicas for read QPS, shards for size | Horizontal scale |
| Retrieval result cache (short TTL) | Hot queries |
| Co-locate vector DB with app (same AZ) | Network RTT |
| Warm-up / keep index in memory | Avoid cold-page faults |

**Benchmark method:** build a labeled query set; measure recall@10 vs exact kNN and p50/p95/p99 at target QPS (load test with k6/Locust); plot recall-latency curve across ef values; pick the knee.

## 6. Operations
- Backups/snapshots, replication, rolling upgrades.
- Index versioning per embedding model: `chunks_v3_bge-m3` + alias.
- Monitoring: query latency, recall canaries (fixed queries with known answers), index size, memory, segment counts, ingestion lag.
- Data lifecycle: TTL for ephemeral (per-conversation uploads), GDPR deletes by doc/user id.

## 7. Semantic search beyond RAG
Product search, dedup/near-duplicate detection, clustering/topic discovery, recommendation candidate generation, anomaly detection, semantic caching, classification via kNN.

## 8. Interview questions
1. Explain HNSW and the effect of M, ef_construction, ef_search.
2. pgvector or a dedicated vector DB for 5M vectors and 200 QPS? For 500M?
3. Filtered queries return 3 results instead of 10 — why and fix?
4. How do you reduce memory by 8× with < 2% recall loss?
5. Design benchmarking to prove "sub-second at p99".

---

## 9. Deep Flows

### 9.1 HNSW search, step by step
```mermaid
flowchart TD
  Q[Query vector q] --> TOP[Enter at top layer L_max entry point]
  TOP --> G1[Greedy: move to neighbor closer to q until no improvement]
  G1 --> DOWN[Drop to next layer, start from current best]
  DOWN --> MORE{Layer 0 reached?}
  MORE -- no --> G1
  MORE -- yes --> BEAM[Beam search on layer 0 with candidate list size ef_search]
  BEAM --> FILT[Apply metadata filter during traversal if supported]
  FILT --> TOPK[Return top-k by distance]
```

### 9.2 Zero-downtime re-index for a new embedding model
```mermaid
flowchart LR
  A[alias chunks_live → idx_v3] --> B[Create idx_v4 with new model dims]
  B --> C[Dual-write: new/changed docs → v3 and v4]
  C --> D[Backfill v4 from doc store, rate-limited workers]
  D --> E[Shadow queries: compare recall/eval on v4 vs v3]
  E --> F{v4 ≥ v3 on eval & latency OK?}
  F -- yes --> G["Switch alias → idx_v4, query embedder switched in same release"]
  F -- no --> H[Tune / abort, drop v4]
  G --> I[Stop dual-write, keep v3 for rollback window, then delete]
```
