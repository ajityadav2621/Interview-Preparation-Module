# 08 — Databases, Caching & Consistency

> Most backend performance and correctness problems are data problems. Know how the database works inside, and when (and how) to cache.

---

## 1. SQL vs NoSQL — pick by access pattern

```mermaid
flowchart TB
  Q{"What does the data look like<br/>and how is it queried?"} --> REL["Relationships, transactions,<br/>ad-hoc queries"] --> PG["PostgreSQL / MySQL"]
  Q --> KV["Key lookup at huge scale"] --> DY["DynamoDB / Cassandra / Redis"]
  Q --> DOC["Flexible documents,<br/>read whole aggregate"] --> MG["MongoDB"]
  Q --> TS["Time series, metrics"] --> TSDB["TimescaleDB / ClickHouse"]
  Q --> SR["Full-text + relevance"] --> ES["OpenSearch / Elasticsearch"]
  Q --> VEC["Semantic similarity"] --> VDB["pgvector / Qdrant / Milvus"]
  Q --> AN["Analytics over billions of rows"] --> OLAP["ClickHouse / BigQuery / Snowflake"]
```

**Architect default:** "Start with PostgreSQL — it covers relational, JSONB, full-text and vectors (pgvector). Add specialised stores only when a measured access pattern needs them."

---

## 2. Indexes — how they work

```mermaid
flowchart TB
  ROOT["B-tree root<br/>keys 50, 100"] --> L1["keys 10, 30"]
  ROOT --> L2["keys 60, 80"]
  ROOT --> L3["keys 120, 150"]
  L2 --> LEAF["Leaf: key 60 -> row pointer<br/>leaves linked for range scans"]
```

- B-tree: `O(log n)` lookups, supports `=`, `<`, `>`, `BETWEEN`, `ORDER BY`, prefix `LIKE 'abc%'`.
- **Composite index order matters**: index `(tenant_id, created_at)` serves `WHERE tenant_id = ? ORDER BY created_at` but not `WHERE created_at > ?` alone (leftmost prefix rule).
- **Covering index** (`INCLUDE` columns) → index-only scan, no table lookup.
- Costs: slower writes, more storage. Don't index everything.
- Always verify with `EXPLAIN (ANALYZE, BUFFERS)`.

```sql
CREATE INDEX CONCURRENTLY idx_orders_tenant_created
  ON orders (tenant_id, created_at DESC) INCLUDE (status, total);
```

---

## 3. Transactions & ACID (short)

| Letter | Means | How Postgres does it |
|---|---|---|
| Atomicity | All or nothing | Write-ahead log (WAL) + rollback |
| Consistency | Constraints hold | Constraints, FKs, triggers |
| Isolation | Concurrent txns don't interfere | **MVCC**: readers see a snapshot, don't block writers |
| Durability | Committed = survives crash | WAL fsync before commit returns |

**MVCC in one line:** an update writes a *new row version*; old versions stay visible to older snapshots until `VACUUM` cleans them.

---

## 4. Scaling the database

```mermaid
flowchart LR
  A["1. Optimise<br/>indexes, queries, pooling"] --> B["2. Vertical scale<br/>bigger machine"]
  B --> C["3. Read replicas<br/>route reads"]
  C --> D["4. Cache<br/>Redis"]
  D --> E["5. Partition tables<br/>by time or tenant"]
  E --> F["6. Shard<br/>split data across DB clusters"]
```

**Replication**
```mermaid
flowchart LR
  APP["App"] -- writes --> PR[("Primary")]
  PR -- "WAL stream (async)" --> R1[("Replica 1")]
  PR -- "WAL stream" --> R2[("Replica 2")]
  APP -- reads --> R1 & R2
```
Watch out for **replication lag**: a user writes then reads from a stale replica. Fixes: read-your-writes (route that user to primary for a few seconds), or session-level LSN tracking.

**Sharding**
| Strategy | Pros | Cons |
|---|---|---|
| Hash of key (e.g. `user_id`) | Even distribution | Range queries span shards; resharding hard (use consistent hashing / many virtual shards) |
| Range (e.g. by date) | Range scans easy | Hot shards |
| By tenant / geography | Isolation, data residency | Uneven tenant sizes |

Pick a shard key that matches **the most common query** so most queries hit one shard. Cross-shard joins and transactions are expensive — design to avoid them. Managed options: Citus, Vitess, CockroachDB, Spanner, Aurora Limitless.

---

## 5. Caching

```mermaid
sequenceDiagram
  participant A as App
  participant C as Redis
  participant D as DB
  A->>C: GET product:42
  alt hit
    C-->>A: value
  else miss
    A->>D: SELECT ... WHERE id = 42
    D-->>A: row
    A->>C: SET product:42 value EX 300
  end
```

| Pattern | How | Use |
|---|---|---|
| **Cache-aside** (above) | App reads cache, falls back to DB, fills cache | Default |
| Read-through | Cache library loads from DB | Simpler code |
| Write-through | Write to cache + DB together | Read-heavy, need fresh cache |
| Write-behind | Write cache, flush to DB later | Very write-heavy, risk of loss |

**Invalidation strategies:** TTL (always set one), delete-on-write (`DEL product:42` after DB commit), versioned keys, CDC-driven invalidation.

**Cache failure modes**
| Problem | What happens | Fix |
|---|---|---|
| **Stampede / thundering herd** | Hot key expires → 10k requests hit DB | Request coalescing (single-flight), lock on rebuild, early probabilistic refresh |
| **Penetration** | Requests for keys that don't exist always miss | Cache negative results briefly, Bloom filter |
| **Avalanche** | Many keys expire at once | Add random jitter to TTLs |
| **Hot key** | One key overloads one Redis node | Local in-process cache (Caffeine), key replication |
| **Inconsistency** | Cache shows stale data | Short TTL, delete after commit, accept bounded staleness explicitly |

```go
// Go: single-flight collapses concurrent misses into one DB call
var g singleflight.Group
v, err, _ := g.Do("product:"+id, func() (any, error) { return repo.Load(ctx, id) })
```

**Multi-level cache:** browser → CDN → in-process (Caffeine / LRU) → Redis → DB.

---

## 6. CAP & consistency models

```mermaid
flowchart LR
  P["Network partition happens"] --> CH{"Choose"}
  CH -- "C" --> CP["Consistency: reject some requests<br/>banking ledger, inventory counts"]
  CH -- "A" --> AP["Availability: serve possibly stale data<br/>social feed, product catalog"]
```

- **PACELC:** if Partition → choose A or C; Else → choose Latency or Consistency. More useful in practice.
- Models: strong (linearizable) → read-your-writes → monotonic reads → **eventual**.

**Architect line:** "Consistency is a per-feature decision, not per-system. The payment ledger is strongly consistent in Postgres; the product search index is eventually consistent via CDC, and we show 'updated a few seconds ago' in the UI."

---

## 7. Interview questions

1. **Query got slow in production — what do you do?** — `EXPLAIN ANALYZE`, check index usage, row estimates vs actual, recent data growth, locks, connection pool wait, then fix (index, rewrite, partition, cache).
2. **How do you keep cache and DB consistent?** — Write DB first, then delete cache key; short TTLs; CDC-based invalidation for critical paths; accept bounded staleness.
3. **When would you shard?** — After optimisation, vertical scaling, replicas and caching are exhausted for writes or data size; choose shard key by dominant query.
4. **Optimistic vs pessimistic locking?** — See file 06.
5. **What is MVCC?** — Multiple row versions so reads never block writes.
