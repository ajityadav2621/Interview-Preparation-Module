# 16 — Backend Coding Questions: Java, Go, TypeScript

> The coding questions backend interviewers actually ask — the same problem solved in **Java, Go and TypeScript** where it helps, so you can answer in whichever language the interview uses. SQL, concurrency, low-level design and LLM/RAG coding are in [file 17](17_coding-questions-sql-concurrency-lld-llm.md).

```mermaid
flowchart LR
  A["A. Language core<br/>Java / Go / TS"] --> B["B. Classic backend utilities<br/>LRU, rate limiter, retry"]
  B --> C["C. API + service code<br/>endpoints, validation, idempotency"]
  C --> D["D. DSA that backend rounds favour"]
```

---

## A. Language core

### Java

**A1. Implement `equals` and `hashCode` correctly — why both?**
```java
public final class Money {
  private final long minorUnits; private final String currency;
  public Money(long minorUnits, String currency) { this.minorUnits = minorUnits; this.currency = currency; }
  @Override public boolean equals(Object o) {
    if (this == o) return true;
    if (!(o instanceof Money m)) return false;
    return minorUnits == m.minorUnits && currency.equals(m.currency);
  }
  @Override public int hashCode() { return Objects.hash(minorUnits, currency); }
}
// Or simply: public record Money(long minorUnits, String currency) {}
```
Equal objects must have equal hash codes, otherwise `HashMap`/`HashSet` lookups fail.

**A2. Streams: top 3 customers by total order value**
```java
Map<String, BigDecimal> totals = orders.stream()
    .collect(Collectors.groupingBy(Order::customerId,
             Collectors.reducing(BigDecimal.ZERO, Order::amount, BigDecimal::add)));

List<String> top3 = totals.entrySet().stream()
    .sorted(Map.Entry.<String, BigDecimal>comparingByValue().reversed())
    .limit(3)
    .map(Map.Entry::getKey)
    .toList();
```

**A3. Thread-safe Singleton (and why enum is best)**
```java
public enum Config { INSTANCE; private final Properties props = load(); public String get(String k) { return props.getProperty(k); } }

// Lazy holder idiom
public class Registry {
  private Registry() {}
  private static class Holder { static final Registry INSTANCE = new Registry(); }
  public static Registry get() { return Holder.INSTANCE; }   // class init is thread-safe
}
```

**A4. Immutable class checklist:** `final` class, `private final` fields, no setters, defensive copies of mutable inputs/outputs (`List.copyOf`), or just use a `record`.

**A5. Find the first non-repeating character**
```java
static Character firstUnique(String s) {
  Map<Character, Integer> count = new LinkedHashMap<>();
  for (char c : s.toCharArray()) count.merge(c, 1, Integer::sum);
  return count.entrySet().stream().filter(e -> e.getValue() == 1).map(Map.Entry::getKey).findFirst().orElse(null);
}
```

**A6. `CompletableFuture`: call 3 services in parallel with a timeout**
```java
var price = CompletableFuture.supplyAsync(() -> pricing.get(sku), executor).orTimeout(300, MILLISECONDS)
                             .exceptionally(ex -> Price.unknown());
var stock = CompletableFuture.supplyAsync(() -> inventory.get(sku), executor).orTimeout(300, MILLISECONDS);
var reviews = CompletableFuture.supplyAsync(() -> reviewSvc.get(sku), executor)
                               .completeOnTimeout(List.of(), 200, MILLISECONDS);   // degrade gracefully
ProductView view = price.thenCombine(stock, ProductView::new).thenCombine(reviews, ProductView::withReviews).join();
```

### Go

**A7. Reverse words, count frequencies (maps + slices)**
```go
func topWords(text string, k int) []string {
    counts := map[string]int{}
    for _, w := range strings.Fields(strings.ToLower(text)) {
        counts[w]++
    }
    words := make([]string, 0, len(counts))
    for w := range counts { words = append(words, w) }
    sort.Slice(words, func(i, j int) bool {
        if counts[words[i]] != counts[words[j]] { return counts[words[i]] > counts[words[j]] }
        return words[i] < words[j]
    })
    if len(words) > k { words = words[:k] }
    return words
}
```

**A8. Interfaces + dependency injection for testability**
```go
type UserStore interface {
    Get(ctx context.Context, id string) (User, error)
}
type Service struct{ store UserStore }

func (s *Service) DisplayName(ctx context.Context, id string) (string, error) {
    u, err := s.store.Get(ctx, id)
    if err != nil { return "", fmt.Errorf("display name: %w", err) }
    return strings.TrimSpace(u.First + " " + u.Last), nil
}

// test fake
type fakeStore struct{ u User }
func (f fakeStore) Get(context.Context, string) (User, error) { return f.u, nil }
```

**A9. Table-driven test**
```go
func TestDisplayName(t *testing.T) {
    tests := []struct{ name string; u User; want string }{
        {"both", User{First: "Ada", Last: "Lovelace"}, "Ada Lovelace"},
        {"no last", User{First: "Ada"}, "Ada"},
    }
    for _, tt := range tests {
        t.Run(tt.name, func(t *testing.T) {
            got, _ := (&Service{store: fakeStore{tt.u}}).DisplayName(context.Background(), "1")
            if got != tt.want { t.Errorf("got %q, want %q", got, tt.want) }
        })
    }
}
```

**A10. Slice gotcha — predict the output**
```go
a := []int{1, 2, 3, 4}
b := a[:2]          // shares the backing array
b = append(b, 99)   // overwrites a[2]!
fmt.Println(a)      // [1 2 99 4]
// Fix: b := slices.Clone(a[:2]) or a[:2:2] (full slice expression limits capacity)
```

**A11. Nil interface trap**
```go
func find() error {
    var e *MyErr = nil
    return e            // non-nil interface holding a nil pointer!
}
fmt.Println(find() == nil)  // false -> return a literal nil instead
```

### TypeScript / Node

**A12. Promisify a callback API, and stream a large file line by line**
```ts
import { createReadStream } from "node:fs";
import { createInterface } from "node:readline";

async function countErrors(path: string) {
  const rl = createInterface({ input: createReadStream(path), crlfDelay: Infinity });
  let errors = 0;
  for await (const line of rl) if (line.includes("ERROR")) errors++;   // constant memory
  return errors;
}
```

**A13. Typed result instead of throwing**
```ts
type Result<T, E = Error> = { ok: true; value: T } | { ok: false; error: E };

async function safe<T>(p: Promise<T>): Promise<Result<T>> {
  try { return { ok: true, value: await p }; }
  catch (e) { return { ok: false, error: e as Error }; }
}
```

**A14. Predict the output (event loop)**
```ts
console.log("A");
setTimeout(() => console.log("B"), 0);
setImmediate(() => console.log("C"));
process.nextTick(() => console.log("D"));
Promise.resolve().then(() => console.log("E"));
console.log("F");
// A F D E, then B/C (order between timeout and immediate varies in main module)
```

---

## B. Classic backend utilities (asked everywhere)

### B1. LRU cache — O(1) get/put

**Java** (LinkedHashMap access order)
```java
class LRUCache<K, V> extends LinkedHashMap<K, V> {
  private final int capacity;
  LRUCache(int capacity) { super(16, 0.75f, true); this.capacity = capacity; }
  @Override protected boolean removeEldestEntry(Map.Entry<K, V> eldest) { return size() > capacity; }
}
```
Be ready to also build it from scratch: **HashMap + doubly linked list**.

**Go** (container/list)
```go
type entry struct{ key string; val int }
type LRU struct {
    cap int
    ll  *list.List
    m   map[string]*list.Element
}
func NewLRU(c int) *LRU { return &LRU{cap: c, ll: list.New(), m: map[string]*list.Element{}} }
func (c *LRU) Get(k string) (int, bool) {
    if e, ok := c.m[k]; ok { c.ll.MoveToFront(e); return e.Value.(*entry).val, true }
    return 0, false
}
func (c *LRU) Put(k string, v int) {
    if e, ok := c.m[k]; ok { e.Value.(*entry).val = v; c.ll.MoveToFront(e); return }
    c.m[k] = c.ll.PushFront(&entry{k, v})
    if c.ll.Len() > c.cap {
        last := c.ll.Back()
        c.ll.Remove(last)
        delete(c.m, last.Value.(*entry).key)
    }
}
```

**TypeScript** (Map keeps insertion order)
```ts
class LRU<K, V> {
  private map = new Map<K, V>();
  constructor(private capacity: number) {}
  get(k: K) {
    if (!this.map.has(k)) return undefined;
    const v = this.map.get(k)!; this.map.delete(k); this.map.set(k, v); return v;
  }
  put(k: K, v: V) {
    this.map.delete(k); this.map.set(k, v);
    if (this.map.size > this.capacity) this.map.delete(this.map.keys().next().value!);
  }
}
```
Follow-ups: make it thread-safe (Java `synchronized`/`ReentrantLock`, Go `sync.Mutex`), add TTL.

### B2. Token-bucket rate limiter (in-memory)

**Java**
```java
class TokenBucket {
  private final long capacity; private final double refillPerNano;
  private double tokens; private long last = System.nanoTime();
  TokenBucket(long capacity, double perSecond) { this.capacity = capacity; this.tokens = capacity; this.refillPerNano = perSecond / 1e9; }
  synchronized boolean tryAcquire() {
    long now = System.nanoTime();
    tokens = Math.min(capacity, tokens + (now - last) * refillPerNano);
    last = now;
    if (tokens >= 1) { tokens -= 1; return true; }
    return false;
  }
}
```

**Go**
```go
type Bucket struct {
    mu       sync.Mutex
    tokens   float64
    capacity float64
    rate     float64      // tokens per second
    last     time.Time
}
func (b *Bucket) Allow() bool {
    b.mu.Lock(); defer b.mu.Unlock()
    now := time.Now()
    b.tokens = math.Min(b.capacity, b.tokens+now.Sub(b.last).Seconds()*b.rate)
    b.last = now
    if b.tokens >= 1 { b.tokens--; return true }
    return false
}
// Production: golang.org/x/time/rate
```

**TypeScript (Redis, distributed, atomic via Lua)**
```ts
const script = `
local tokens = tonumber(redis.call('HGET', KEYS[1], 't') or ARGV[1])
local last   = tonumber(redis.call('HGET', KEYS[1], 'ts') or ARGV[3])
local now, cap, rate = tonumber(ARGV[3]), tonumber(ARGV[1]), tonumber(ARGV[2])
tokens = math.min(cap, tokens + (now - last) / 1000 * rate)
local allowed = 0
if tokens >= 1 then tokens = tokens - 1 allowed = 1 end
redis.call('HSET', KEYS[1], 't', tokens, 'ts', now)
redis.call('PEXPIRE', KEYS[1], 60000)
return allowed`;
const allowed = await redis.eval(script, 1, `rl:${apiKey}`, 100, 10, Date.now());
```

### B3. Retry with exponential backoff + jitter (Go)
```go
func Retry(ctx context.Context, attempts int, fn func() error) error {
    var err error
    for i := 0; i < attempts; i++ {
        if err = fn(); err == nil { return nil }
        backoff := time.Duration(1<<i) * 100 * time.Millisecond
        jitter := time.Duration(rand.Int63n(int64(backoff / 2)))
        select {
        case <-time.After(backoff + jitter):
        case <-ctx.Done(): return ctx.Err()
        }
    }
    return fmt.Errorf("after %d attempts: %w", attempts, err)
}
```

### B4. Consistent hashing ring (TS)
```ts
import { createHash } from "node:crypto";
const h = (s: string) => parseInt(createHash("md5").update(s).digest("hex").slice(0, 8), 16);

class HashRing {
  private ring: { hash: number; node: string }[] = [];
  constructor(nodes: string[], private vnodes = 100) { nodes.forEach(n => this.add(n)); }
  add(node: string) {
    for (let i = 0; i < this.vnodes; i++) this.ring.push({ hash: h(`${node}#${i}`), node });
    this.ring.sort((a, b) => a.hash - b.hash);
  }
  get(key: string) {
    const kh = h(key);
    let lo = 0, hi = this.ring.length;
    while (lo < hi) { const mid = (lo + hi) >> 1; this.ring[mid].hash < kh ? (lo = mid + 1) : (hi = mid); }
    return this.ring[lo % this.ring.length].node;     // first node clockwise
  }
}
```
Why: adding/removing a node moves only ~1/N of keys; virtual nodes balance load.

### B5. Generate short codes (base62)
```java
static final String ALPHABET = "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ";
static String base62(long n) {
  if (n == 0) return "0";
  StringBuilder sb = new StringBuilder();
  while (n > 0) { sb.append(ALPHABET.charAt((int) (n % 62))); n /= 62; }
  return sb.reverse().toString();
}
```

---

## C. API & service code

### C1. Idempotent "create payment" endpoint (Spring Boot)
```java
@PostMapping("/payments")
public ResponseEntity<PaymentDto> create(@RequestHeader("Idempotency-Key") String key,
                                         @Valid @RequestBody CreatePayment req) {
  return idempotency.execute(key, req.hash(), () -> payments.create(req));
}

@Transactional
public <T> ResponseEntity<T> execute(String key, String requestHash, Supplier<T> action) {
  try {
    store.insert(key, requestHash, Status.IN_PROGRESS);          // unique constraint on key
  } catch (DuplicateKeyException e) {
    IdemRecord rec = store.find(key);
    if (!rec.requestHash().equals(requestHash)) throw new ConflictException("Key reused with different body");
    if (rec.status() == Status.IN_PROGRESS)  throw new ConflictException("Request in progress");
    return ResponseEntity.status(rec.httpStatus()).body(rec.responseAs());   // replay stored response
  }
  T result = action.get();
  store.complete(key, 201, result);
  return ResponseEntity.status(201).body(result);
}
```

### C2. Paginated list endpoint with cursor (Go)
```go
func (h *Handler) ListOrders(w http.ResponseWriter, r *http.Request) {
    limit := min(parseIntOr(r.URL.Query().Get("limit"), 20), 100)    // cap page size
    cursor := r.URL.Query().Get("cursor")                              // last seen id
    rows, err := h.db.QueryContext(r.Context(),
        `SELECT id, total, created_at FROM orders
         WHERE tenant_id = $1 AND ($2 = '' OR id < $2)
         ORDER BY id DESC LIMIT $3`, tenantID(r), cursor, limit+1)
    if err != nil { writeError(w, err); return }
    defer rows.Close()
    var items []Order
    for rows.Next() { var o Order; rows.Scan(&o.ID, &o.Total, &o.CreatedAt); items = append(items, o) }
    next := ""
    if len(items) > limit { next = items[limit-1].ID; items = items[:limit] }   // fetched one extra to know if more exist
    json.NewEncoder(w).Encode(map[string]any{"items": items, "nextCursor": next})
}
```

### C3. Validation + error mapping middleware (TypeScript / Fastify)
```ts
class AppError extends Error { constructor(public status: number, public code: string, msg: string) { super(msg); } }

app.setErrorHandler((err, req, reply) => {
  if (err instanceof z.ZodError)
    return reply.code(400).send({ title: "Validation failed", status: 400, errors: err.flatten().fieldErrors });
  if (err instanceof AppError)
    return reply.code(err.status).send({ title: err.message, status: err.status, code: err.code });
  req.log.error({ err }, "unhandled");
  return reply.code(500).send({ title: "Internal error", status: 500, traceId: req.id });   // never leak stack traces
});
```

### C4. Graceful shutdown (Go) — frequently asked
```go
srv := &http.Server{Addr: ":8080", Handler: mux}
go func() { if err := srv.ListenAndServe(); err != nil && err != http.ErrServerClosed { log.Fatal(err) } }()

stop := make(chan os.Signal, 1)
signal.Notify(stop, syscall.SIGTERM, os.Interrupt)
<-stop                                                       // Kubernetes sends SIGTERM
ctx, cancel := context.WithTimeout(context.Background(), 20*time.Second)
defer cancel()
srv.Shutdown(ctx)                                            // stop accepting, finish in-flight requests
```

### C5. Webhook signature verification (TS)
```ts
import { createHmac, timingSafeEqual } from "node:crypto";
function verify(rawBody: Buffer, signature: string, secret: string) {
  const expected = createHmac("sha256", secret).update(rawBody).digest("hex");
  const a = Buffer.from(expected), b = Buffer.from(signature);
  return a.length === b.length && timingSafeEqual(a, b);     // constant-time compare
}
```

---

## D. DSA that backend rounds favour

| Problem | Pattern | Backend relevance |
|---|---|---|
| Two Sum / subarray sum = K | Hash map + prefix sum | Fast lookups |
| Top K frequent elements | Heap / bucket sort | Trending items, top errors |
| Merge K sorted lists | Min-heap | Merging sorted shards / log files |
| Merge intervals / meeting rooms | Sort + sweep | Booking, scheduling, rate windows |
| LRU / LFU cache | Map + linked list | Caching |
| Course schedule | Topological sort | Dependency resolution, build/DAG jobs |
| Number of islands / connected components | BFS / DFS / union-find | Service dependency graphs |
| Sliding window maximum / longest substring | Deque / two pointers | Rate limits, streaming metrics |
| Design hit counter (last 5 min) | Circular buffer | Metrics |
| Serialize / deserialize tree | DFS + delimiter | Wire formats |
| Kth largest in a stream | Min-heap of size K | Leaderboards |

**Top K frequent (Java)**
```java
static List<Integer> topK(int[] nums, int k) {
  Map<Integer, Integer> freq = new HashMap<>();
  for (int n : nums) freq.merge(n, 1, Integer::sum);
  PriorityQueue<Map.Entry<Integer, Integer>> heap = new PriorityQueue<>(Map.Entry.comparingByValue());
  for (var e : freq.entrySet()) { heap.offer(e); if (heap.size() > k) heap.poll(); }   // O(n log k)
  return heap.stream().map(Map.Entry::getKey).toList();
}
```

**Merge intervals (Go)**
```go
func merge(iv [][]int) [][]int {
    sort.Slice(iv, func(i, j int) bool { return iv[i][0] < iv[j][0] })
    out := [][]int{}
    for _, cur := range iv {
        if n := len(out); n > 0 && cur[0] <= out[n-1][1] {
            out[n-1][1] = max(out[n-1][1], cur[1])
        } else {
            out = append(out, cur)
        }
    }
    return out
}
```

**Topological sort — job scheduler (TS)**
```ts
function order(jobs: string[], deps: [string, string][]): string[] {   // [a, b] = a depends on b
  const indeg = new Map(jobs.map(j => [j, 0]));
  const next = new Map<string, string[]>(jobs.map(j => [j, []]));
  for (const [a, b] of deps) { next.get(b)!.push(a); indeg.set(a, indeg.get(a)! + 1); }
  const queue = jobs.filter(j => indeg.get(j) === 0), out: string[] = [];
  while (queue.length) {
    const j = queue.shift()!; out.push(j);
    for (const n of next.get(j)!) { indeg.set(n, indeg.get(n)! - 1); if (indeg.get(n) === 0) queue.push(n); }
  }
  if (out.length !== jobs.length) throw new Error("Cycle detected");
  return out;
}
```

**Hit counter for the last 300 seconds (Java)**
```java
class HitCounter {
  private final int[] times = new int[300], hits = new int[300];
  public synchronized void hit(int ts) {
    int i = ts % 300;
    if (times[i] != ts) { times[i] = ts; hits[i] = 1; } else hits[i]++;
  }
  public synchronized int count(int ts) {
    int total = 0;
    for (int i = 0; i < 300; i++) if (ts - times[i] < 300) total += hits[i];
    return total;
  }
}
```
