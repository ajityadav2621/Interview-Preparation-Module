# 04 — Go Backend: Goroutines, Channels, Context

> Go is the language of cloud infrastructure (Kubernetes, Docker, Terraform) and high-throughput services. Interviews focus on **concurrency, simplicity and explicit error handling**.

---

## 1. Why companies pick Go

| Property | Why it matters |
|---|---|
| Compiles to one static binary | Tiny containers, fast cold starts |
| Goroutines (~2 KB stack, growable) | 100k+ concurrent connections on one box |
| Simple language, `gofmt` | Large teams read each other's code easily |
| Fast GC with low pauses | Predictable latency |
| Strong standard library (`net/http`, `context`, `encoding/json`) | Fewer dependencies |

---

## 2. The Go scheduler (G-M-P model)

```mermaid
flowchart TB
  subgraph P1["P - logical processor 1"]
    LRQ1["Local run queue<br/>G G G"]
  end
  subgraph P2["P - logical processor 2"]
    LRQ2["Local run queue<br/>G G"]
  end
  GRQ["Global run queue"] --> P1
  GRQ --> P2
  P1 --> M1["M - OS thread"]
  P2 --> M2["M - OS thread"]
  P2 -. "work stealing<br/>when idle" .-> LRQ1
  NP["Network poller<br/>epoll / kqueue"] -. "wakes Gs when I/O ready" .-> GRQ
```

- **G** = goroutine, **M** = OS thread, **P** = processor context (count = `GOMAXPROCS`, default = CPU cores).
- When a goroutine blocks on network I/O, it is parked on the **netpoller**; the thread runs other goroutines.
- Idle Ps **steal work** from busy ones.
- Since Go 1.14 goroutines are **preemptible**, so a busy loop can't starve others.

**Professional line:** "Go multiplexes millions of goroutines onto a few OS threads with an M:N scheduler and an integrated network poller, so you write simple blocking code and get event-loop-level efficiency."

---

## 3. Goroutines + channels

```go
// Fan-out / fan-in: fetch prices from many suppliers concurrently
func fetchAll(ctx context.Context, suppliers []Supplier, sku string) ([]Price, error) {
    g, ctx := errgroup.WithContext(ctx)   // golang.org/x/sync/errgroup
    g.SetLimit(10)                         // bounded concurrency
    prices := make([]Price, len(suppliers))
    for i, s := range suppliers {
        g.Go(func() error {
            p, err := s.Price(ctx, sku)
            if err != nil { return err }
            prices[i] = p                  // each goroutine writes its own index: no race
            return nil
        })
    }
    return prices, g.Wait()                // first error cancels ctx for the others
}
```

**Worker pool with channels**
```go
jobs := make(chan Job)
results := make(chan Result)
var wg sync.WaitGroup
for w := 0; w < 8; w++ {
    wg.Add(1)
    go func() {
        defer wg.Done()
        for j := range jobs { results <- process(j) }
    }()
}
go func() { wg.Wait(); close(results) }()
go func() { for _, j := range all { jobs <- j }; close(jobs) }()
for r := range results { handle(r) }
```

```mermaid
flowchart LR
  PROD["Producer"] -- "jobs chan" --> W1["worker 1"] & W2["worker 2"] & W3["worker N"]
  W1 & W2 & W3 -- "results chan" --> CONS["Consumer"]
```

> "Don't communicate by sharing memory; share memory by communicating." Use channels to pass ownership; use `sync.Mutex` when protecting a small shared struct is simpler.

---

## 4. `context.Context` — cancellation everywhere

```go
func (h *Handler) GetUser(w http.ResponseWriter, r *http.Request) {
    ctx, cancel := context.WithTimeout(r.Context(), 2*time.Second)
    defer cancel()
    user, err := h.repo.FindUser(ctx, r.PathValue("id"))   // DB driver honours ctx
    if errors.Is(err, context.DeadlineExceeded) {
        http.Error(w, "timeout", http.StatusGatewayTimeout)
        return
    }
    ...
}
```

```mermaid
flowchart TB
  REQ["Incoming request ctx<br/>cancelled if client disconnects"] --> T["WithTimeout 2s"]
  T --> DBQ["DB query"]
  T --> HTTPC["Downstream HTTP call"]
  T --> GOR["Spawned goroutines"]
```

Rule: **every function that does I/O takes `ctx` as its first parameter.** Cancellation then flows through the whole call tree.

---

## 5. Errors, not exceptions

```go
var ErrNotFound = errors.New("not found")

func (r *Repo) FindUser(ctx context.Context, id string) (*User, error) {
    var u User
    err := r.db.QueryRowContext(ctx, `SELECT id, name FROM users WHERE id=$1`, id).Scan(&u.ID, &u.Name)
    if errors.Is(err, sql.ErrNoRows) {
        return nil, ErrNotFound
    }
    if err != nil {
        return nil, fmt.Errorf("find user %s: %w", id, err)   // wrap with context
    }
    return &u, nil
}
```

---

## 6. Typical Go production stack

| Concern | Choice |
|---|---|
| HTTP | `net/http` (Go 1.22+ has method + path-param routing), Chi, Gin, Echo |
| RPC | gRPC + protobuf, Connect |
| DB | pgx, sqlc (type-safe generated code from SQL), GORM |
| Config | env vars, Viper |
| Observability | OpenTelemetry Go, Prometheus client, `log/slog` structured logs |
| Testing | `testing`, table-driven tests, testify, Testcontainers, `-race` flag |
| Profiling | `pprof` (CPU, heap, goroutine dumps) |

---

## 7. Interview questions

1. **Goroutine vs thread?** — Goroutines are user-space, ~2 KB growable stacks, scheduled by the Go runtime M:N onto OS threads.
2. **Buffered vs unbuffered channel?** — Unbuffered = synchronous hand-off; buffered = queue of N, sender blocks only when full.
3. **How do you find a goroutine leak?** — `pprof` goroutine profile; usual cause is a goroutine blocked forever on a channel nobody reads, or no `ctx` cancellation.
4. **How do you detect data races?** — `go test -race`; fix with mutex, channels, or `sync/atomic`.
5. **When is Go a better choice than Java?** — Infra tools, proxies, high-concurrency network services, small containers, fast startup. Java wins on enterprise ecosystem and rich domain frameworks.
