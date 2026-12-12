# 04 — Data & Database Basics (relational, NoSQL, vector, cache)

> JD: "modern database stacks", "vector databases", "large-scale semantic search", "sub-second responses via indexing, caching, database query optimization". Vector DBs are just *another index type* — learn normal indexes first.

---

## 1. Relational fundamentals
- **Normalization:** 1NF (atomic), 2NF (no partial dependency), 3NF (no transitive dependency). Denormalize deliberately for read performance.
- **Keys:** primary, foreign, composite, surrogate (UUIDv7/ULID — time-ordered, index-friendly) vs natural.
- **Joins:** inner, left, right, full; join algorithms — nested loop (small/indexed), hash join (large, equality), merge join (sorted).

## 2. Indexes — how they actually work
- **B+Tree** (default in Postgres/MySQL): sorted, balanced, leaves linked → range scans. O(log n) lookup.
- **Hash index:** equality only.
- **GIN:** inverted index — full-text search, JSONB, arrays.
- **GiST / BRIN:** geo, ranges / huge append-only time series.
- **Vector indexes:** HNSW, IVFFlat (pgvector) — see section 6.

**Rules:**
- Composite index `(tenant_id, created_at)` supports `WHERE tenant_id=? ORDER BY created_at` — **leftmost prefix rule**.
- **Covering index** (`INCLUDE`) → index-only scan.
- Indexes speed reads, slow writes, cost storage. Low-cardinality columns rarely help alone.
- Functions on columns kill index use (`WHERE lower(email)=…` needs a functional index).

**Query optimization workflow:**
1. `EXPLAIN (ANALYZE, BUFFERS)` → look for Seq Scan on big tables, bad row estimates, nested loops on huge sets.
2. Add/adjust index; rewrite query (avoid `SELECT *`, `OFFSET` pagination → keyset pagination).
3. Fix N+1 (ORM eager loading / batch).
4. Update statistics (`ANALYZE`), consider partitioning.
5. Pool connections (PgBouncer); watch `max_connections`.

## 3. Transactions & ACID
- **Atomicity, Consistency, Isolation, Durability.**
- **Isolation levels & anomalies:**

| Level | Dirty read | Non-repeatable read | Phantom | Notes |
|---|---|---|---|---|
| Read Uncommitted | ✔ | ✔ | ✔ | |
| Read Committed | ✘ | ✔ | ✔ | Postgres default |
| Repeatable Read | ✘ | ✘ | ✔ (✘ in PG via snapshot) | MySQL InnoDB default |
| Serializable | ✘ | ✘ | ✘ | SSI in Postgres |

- **MVCC:** readers don't block writers; each txn sees a snapshot; vacuum cleans dead tuples.
- **Locking:** optimistic (version column, retry on conflict) vs pessimistic (`SELECT … FOR UPDATE`).
- **Outbox pattern:** write business row + event row in one txn; relay publishes to Kafka → no dual-write inconsistency.

## 4. CAP & PACELC
- **CAP:** under a network Partition choose Consistency or Availability.
- **PACELC:** Else (no partition) choose Latency or Consistency. DynamoDB/Cassandra = PA/EL; Spanner = PC/EC.
- **Consistency models:** strong, read-your-writes, monotonic reads, eventual.

## 5. NoSQL families
| Type | Examples | Use in AI products |
|---|---|---|
| Key-value | Redis, DynamoDB | Session, rate limit, semantic cache, token budgets |
| Document | MongoDB, Cosmos | Chat transcripts, flexible metadata |
| Wide-column | Cassandra, Bigtable | High-write event logs, telemetry |
| Search | Elasticsearch/OpenSearch | BM25 keyword search, hybrid search, logs |
| Graph | Neo4j | Knowledge graphs, GraphRAG |
| Time series | Timescale, Prometheus | Metrics |
| Vector | pgvector, Pinecone, Weaviate, Qdrant, Milvus, Chroma | Semantic search, RAG |

## 6. Vector basics (you must be able to explain from zero)
- **Embedding:** a model maps text/image → fixed-length float vector (e.g., 384–3072 dims) where *semantic similarity ≈ geometric closeness*.
- **Similarity metrics:** cosine (angle; most common for text), dot product (= cosine if normalized), Euclidean L2.
- **Exact kNN** = compare with every vector: O(N·d). 10M × 1536 dims = 15 billion float ops per query → too slow.
- **ANN (Approximate Nearest Neighbor)** trades a little recall for huge speed:
  - **HNSW:** multi-layer proximity graph; greedy search from top sparse layer down. Params: `M` (links/node), `ef_construction`, `ef_search` (recall↔latency knob). Fast, memory-heavy.
  - **IVF:** k-means clusters; search only `nprobe` nearest clusters.
  - **PQ (Product Quantization):** compress vectors (e.g., 1536 floats → 96 bytes) for memory; lower accuracy.
  - **DiskANN:** SSD-resident graph for billions.
- **Recall@k:** fraction of true top-k returned. Tune `ef_search`/`nprobe` to hit e.g. 0.95 recall at < 20 ms.
- **Metadata filtering:** pre-filter (filter then search — accurate but can break graph traversal), post-filter (search then filter — may return < k), or integrated filtered HNSW (Qdrant/Weaviate). Multi-tenant RAG *depends* on this.

## 7. Caching basics
- **Patterns:** cache-aside (lazy), read-through, write-through, write-behind, refresh-ahead.
- **Eviction:** LRU, LFU, TTL. **Invalidation** is the hard part — use versioned keys (`doc:{id}:v{ver}`).
- **Stampede/thundering herd:** many misses at once → single-flight lock / request coalescing / probabilistic early expiry.
- **Layers in an AI app:** CDN (static) → browser → API response cache → **exact prompt cache** (hash of model+prompt+params) → **semantic cache** (embedding similarity > 0.95 ⇒ reuse answer) → embedding cache (hash(text) → vector) → provider prompt caching (prefix KV cache).

## 8. Data pipelines (ETL/ELT) for RAG ingestion
Source connectors (S3, SharePoint, Confluence, DB) → parse (PDF, HTML, OCR) → clean → chunk → embed (batched) → upsert to vector DB + keyword index → record lineage (doc id, version, ACL, hash). Incremental: change data capture / content hash diffing so you re-embed only changed chunks.

## 9. Self-check
1. Why does `OFFSET 100000` get slow and what replaces it?
2. Explain HNSW in two sentences and name the knob you tune at query time.
3. Why is the outbox pattern needed and what problem does it solve?
4. What is a semantic cache, what threshold do you use, and what's the risk?
5. How do you enforce per-tenant isolation in a shared vector index?
