# 06 — Redis (Streams ingest + the general Q&A set)

The backend uses Redis **as an event transport** (`RedisStreamIngest`), not as a cache. There is
no Spring Cache/`@Cacheable` on repositories. That distinction is a favorite interview probe.

---

## 1. The ingest pipeline (the story to narrate)

```
ai-service  ──publish──▶  Redis stream "gate.transactions"
                                   │  (group: backend, consumer: backend-1)
backend RedisStreamIngest.poll() every 5 s
   ├─ ensure group exists (createGroup from offset "0", tolerate BUSYGROUP)
   ├─ read up to 20 records (XREADGROUP, ReadOffset.lastConsumed())
   ├─ for each: unwrap "body" field → JSON → TransactionMessage → IngestService.ingest()
   ├─ ack every record (XACK) only after handle() returns
   └─ on failure: record stays un-acked → Redis delivers it again (durable)
```

Code anchors to quote (all real, from `RedisStreamIngest`):

- `STREAM = "gate.transactions"`, `GROUP = "backend"`, `CONSUMER = "backend-1"`.
- `@Scheduled(fixedDelay = 5000)` + `@EnableScheduling` on the component.
- `@ConditionalOnProperty("ocrgate.ai.redis.enabled")` — bean absent in dev.
- `ensureGroup()` catches `BUSYGROUP` (group already exists on every boot) — walk the exception
  chain (`isBusyGroup` checks message + causes).
- `redis.opsForStream().acknowledge(STREAM, GROUP, record.getId())` — idempotent acks.
- `volatile boolean groupReady` — no per-poll `createGroup` chatter, still visible across threads.

---

## 2. Delivery semantics (the interview gels here)

- **At-least-once**: a record is acked only after ingest returns; a crash between ingest and ack
  → redelivery → duplicates possible → the **consumer must be idempotent** → ours is
  (`IngestService` returns `false` for a UUID it has already stored, FR-ING-02).
- **Backpressure**: `count(20)` per cycle keeps a slow DB from hoovering an unbounded batch.
- **Pending entries**: crashed-consumer work lands in the group PEL; tougher ops would add
  `XAUTOCLAIM` with a retry count + DLQ — name it as the improvement for horizontal scale.
- **Replay**: `createGroup(STREAM, ReadOffset.from("0"))` semantics = process the full history
  on a fresh group; production ops restart from `lastConsumed`.

---

## 3. Streams vs Pub/Sub vs Kafka (a question guaranteed to come)

| Axis | Redis Streams | Redis Pub/Sub | Kafka |
|---|---|---|---|
| Persistence | yes (in-memory, AOF/RDB snapshot) | no (fire-and-forget) | disk-first commit log |
| Consumer groups / ack / replay | yes | no | yes (log segments) |
| Ordering | per stream, per consumer | none | per partition |
| Ops model | one small container in our stack | same server, different datatype | cluster + storage tier |
| Choice here | single-node appliance, moderate rate (gate events), simple fan-out | too lossy for gate events | overkill for one site, ops + resource cost |

Say it plainly: "Streams give us Kafka-ideas (groups, acks, replay) at appliance scale — one
Redis container, no cluster, survives backend restarts, and the consumer-side UUID idempotency
covers the at-least-once duplicates."

---

## 4. "Other Redis things" — the general set (know cold)

- **Data structures**: String, Hash, List (LPUSH/BRPOP queues), Set, Sorted Set (score = time →
  leaderboards/sliding windows), Streams, Bitmap, HyperLogLog.
- **Cache patterns**: cache-aside (most common), read-through, write-through / write-behind,
  TTL eviction policies (`allkeys-lru`, `volatile-ttl`); stampede control via single-flight +
  jittered TTL.
- **Hot keys / big keys**: monitoring (bigkeys command), sharding the key by hash suffix.
- **Persistence**: RDB snapshots vs AOF (fsync choices), `appendonly yes` for event durability —
  in this appliance the trade-off stood: stream loss is acceptable only if the ai-service can
  re-generate the transaction after a reboot (it re-detects on camera), so compose keeps the
  default snapshot behaviour.
- **Why Lettuce here**: Spring Data Redis default client, thread-safe, netty-based async;
  Jedis = BIO, simpler, used elsewhere.
- **RedisTemplate vs StringRedisTemplate**: the latter works on String serializers — we chose it
  for the stream to keep raw field/value JSON clean of JDK serialization explosions.
- **Time-complexity you may be asked**: GET/SET O(1), LPUSH O(1), LRANGE O(n), SADD O(1),
  ZADD O(log n), KEYS O(N) — NEVER in prod (SCAN instead), HGETALL O(N).

---

## 5. Redis rapid-fire (with our answers)

| Q | A |
|---|---|
| How do you detect Redis is down? | poll() catches/log-warns every 5 s; groupReady stays false until connectivity returns |
| Why `read` grouped by CONSUMER "backend-1"? | one consumer = simple, no competing backends in this appliance; horizontal scale = different consumer names + XAUTOCLAIM |
| Duplicate protection? | UUID check in ingest + DB unique constraint ( defence in depth) |
| What if a message is malformed? | handle() logs an error, record gets acked (poison can't wedge the loop) — same philosophy as DLQ |
| Streams field map? | a record is `Map<Object,Object>` of field→value; we read field `body` |
| Ack semantics? | XACK removes the record from the consumer's pending list; non-acked means "will be redelivered" |
| Redis as a cache here? | No: small per-gate row counts; strong-consistency reads preferred; nothing benefits from a TTL cache at this scale |
| Idempotent consumer vs transactional consumer? | Both used: idempotent (duplicate suppression) not transactional (no multi-system commit) — matches our at-least-once + UUID design |
| What is BUSYGROUP? | createGroup when the group already exists — expected on every boot, tolerance is correct behavior |
| Sub-second latency for a dashboard query? | Not needed here; if introduced, cache-aside with distinct short TTL + explicit invalidation on writes |
