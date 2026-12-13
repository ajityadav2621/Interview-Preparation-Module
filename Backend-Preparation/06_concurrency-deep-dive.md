# 06 — Concurrency Deep Dive (Java vs Go vs TypeScript)

> Concurrency questions separate mid-level from senior engineers. Learn the **models**, the **bugs**, and the **fixes at every layer** — in-process, database, and distributed.

---

## 1. Concurrency vs parallelism

```mermaid
flowchart LR
  subgraph Conc["Concurrency: dealing with many things"]
    A1["Task A"] --> B1["Task B"] --> A2["Task A"] --> B2["Task B"]
  end
  subgraph Par["Parallelism: doing many things at once"]
    C1["Core 1: Task A"]
    C2["Core 2: Task B"]
  end
```

- **Concurrency** = structure (interleaving tasks, e.g. while waiting on I/O).
- **Parallelism** = execution (multiple cores at the same instant).
- Backends are mostly **I/O-bound** → concurrency matters more than raw parallelism.

---

## 2. The three models

```mermaid
flowchart TB
  subgraph J["Java"]
    J1["Thread per request<br/>platform or virtual threads"]
    J2["Shared memory + locks<br/>synchronized, ReentrantLock, atomics"]
  end
  subgraph G["Go"]
    G1["Goroutine per request"]
    G2["CSP: channels + mutex when simpler"]
  end
  subgraph T["Node / TypeScript"]
    T1["Single-thread event loop"]
    T2["async/await, no shared-memory races in JS,<br/>but logical races across awaits"]
  end
```

| | Java | Go | Node |
|---|---|---|---|
| Unit | Thread / virtual thread | Goroutine | Callback / promise |
| Cost per unit | 1 MB (platform), KBs (virtual) | ~2 KB | ~bytes (closure) |
| CPU parallelism | Yes | Yes | Only via worker threads / processes |
| Data race possible | Yes | Yes | Not in plain JS (yes with SharedArrayBuffer) |
| Logical race possible | Yes | Yes | **Yes** |

---

## 3. Classic bugs

### Race condition (lost update)

```mermaid
sequenceDiagram
  participant T1 as Thread 1
  participant M as balance = 100
  participant T2 as Thread 2
  T1->>M: read 100
  T2->>M: read 100
  T1->>M: write 100 - 30 = 70
  T2->>M: write 100 - 50 = 50
  Note over M: Final 50, should be 20. One update is lost.
```

**Fix in each language**

```java
// Java: atomic or lock
private final AtomicLong counter = new AtomicLong();
counter.incrementAndGet();

private final ReentrantLock lock = new ReentrantLock();
void withdraw(long amt) {
  lock.lock();
  try { if (balance >= amt) balance -= amt; } finally { lock.unlock(); }
}
```

```go
// Go: mutex (or atomic.Int64)
type Account struct { mu sync.Mutex; balance int64 }
func (a *Account) Withdraw(amt int64) bool {
    a.mu.Lock(); defer a.mu.Unlock()
    if a.balance < amt { return false }
    a.balance -= amt
    return true
}
```

```ts
// Node: no data race in memory, but the DB race is real across awaits
const acc = await db.account.findUnique({ where: { id } });   // another request can run here
await db.account.update({ where: { id }, data: { balance: acc.balance - amt } });  // lost update!

// Fix: make the DB do it atomically
await db.$executeRaw`UPDATE account SET balance = balance - ${amt}
                      WHERE id = ${id} AND balance >= ${amt}`;
```

### Deadlock

```mermaid
flowchart LR
  T1["Thread 1<br/>holds Lock A"] -- "waits for" --> LB["Lock B"]
  T2["Thread 2<br/>holds Lock B"] -- "waits for" --> LA["Lock A"]
  LB -. "held by" .-> T2
  LA -. "held by" .-> T1
```

**Prevention:** always acquire locks in a **global order** (e.g. by account id), use timeouts (`tryLock`), keep critical sections small, avoid I/O while holding locks. Databases detect deadlocks and abort one transaction — **your code must retry**.

### Other bugs to name
- **Starvation / livelock** — threads never get the lock or keep backing off forever.
- **Visibility** — one thread's write not seen by another (Java `volatile` / happens-before).
- **Check-then-act** — `if (!map.containsKey(k)) map.put(k, v)` → use `putIfAbsent` / `computeIfAbsent`.
- **Thread-pool exhaustion** — all threads blocked on a slow dependency → bulkheads + timeouts.
- **Goroutine / promise leaks** — work never cancelled → use `context` / `AbortSignal`.

---

## 4. Concurrency in the database (most real bugs live here)

```mermaid
flowchart TB
  Q{"Two users book the<br/>last seat at once"} --> P["Pessimistic locking<br/>SELECT ... FOR UPDATE<br/>second waits"]
  Q --> O["Optimistic locking<br/>version column<br/>second gets conflict, retries"]
  Q --> A["Atomic conditional update<br/>UPDATE ... WHERE seats > 0"]
  Q --> U["Unique constraint<br/>DB rejects duplicate"]
```

**Optimistic locking**
```sql
UPDATE seat SET booked_by = :user, version = version + 1
WHERE id = :seatId AND version = :expectedVersion AND booked_by IS NULL;
-- 0 rows updated -> someone else won -> return 409 Conflict
```

```java
@Entity class Seat { @Id Long id; @Version long version; String bookedBy; }
// Hibernate throws OptimisticLockException on conflict -> retry or 409
```

| Strategy | Best when | Cost |
|---|---|---|
| Pessimistic (`FOR UPDATE`) | High contention, short transactions | Blocking, deadlock risk |
| Optimistic (version) | Low contention | Retries on conflict |
| Atomic SQL update | Counters, stock, balances | Logic must fit one statement |
| Unique constraint | "Only one X per Y" | Must handle the constraint error |

**Isolation levels (short)**

| Level | Prevents | Still possible |
|---|---|---|
| Read committed (Postgres default) | Dirty reads | Non-repeatable reads, lost updates without locks |
| Repeatable read / snapshot | + non-repeatable reads | Write skew |
| Serializable | Everything | More aborts → must retry |

---

## 5. Distributed concurrency (many instances)

In-process locks don't work across 10 pods.

| Tool | Use |
|---|---|
| DB row lock / advisory lock | Simplest if all instances share the DB |
| Redis lock (`SET key val NX PX 30000`) | Short leader election, job de-duplication; add a **fencing token** for safety |
| Idempotency keys | Make retries safe instead of preventing concurrency |
| Partitioned queue (Kafka key = accountId) | All events for one entity processed **in order by one consumer** — no lock needed |
| Single-writer principle | Route all writes for an entity to one owner |

```mermaid
flowchart LR
  P["Producers"] -- "key = accountId" --> K[["Kafka topic<br/>partitions 0..N"]]
  K -- "partition 3" --> C1["Consumer A<br/>owns accounts in p3<br/>sequential, no locks"]
  K -- "partition 7" --> C2["Consumer B"]
```

**Architect line:** "Instead of fighting concurrency with distributed locks, I prefer to **remove the contention**: partition by entity so one consumer owns each key, use atomic conditional writes in the database, and make every operation idempotent so retries are harmless."

---

## 6. Backpressure & bounded concurrency

Never let unbounded work in: bounded thread pools/queues (Java), `errgroup.SetLimit` / buffered channels (Go), `p-limit` (Node), rate limits at the gateway, and **reject early (429/503)** rather than queue forever.

---

## 7. Interview questions

1. **How do you prevent double-booking / overselling?** — Atomic conditional update or optimistic lock + unique constraint + idempotency key; explain each layer.
2. **`synchronized` vs `ReentrantLock`?** — Lock adds `tryLock`, timeouts, fairness, interruptibility, multiple conditions.
3. **`ConcurrentHashMap` internals?** — Per-bin CAS + synchronized on bin head (Java 8+), lock-free reads.
4. **How does Node handle 10k concurrent requests on one thread?** — Non-blocking I/O; each request is mostly waiting; the loop runs callbacks when I/O completes.
5. **When is a distributed lock a bad idea?** — When clock drift/GC pauses can let two holders think they own it; use fencing tokens or redesign for single-writer/idempotency.
