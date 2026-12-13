# 10 — Reliability, Resilience & Observability

> "Everything fails, all the time." Seniors design for failure and can **prove** the system is healthy.

---

## 1. Resilience patterns on every network call

```mermaid
flowchart LR
  REQ["Outgoing call"] --> TO["Timeout<br/>always"]
  TO --> RT["Retry<br/>only idempotent ops,<br/>exponential backoff + jitter,<br/>retry budget"]
  RT --> CB["Circuit breaker<br/>stop calling a failing service"]
  CB --> BH["Bulkhead<br/>separate pool per dependency"]
  BH --> FB["Fallback<br/>cached / default / degraded"]
```

**Circuit breaker states**
```mermaid
stateDiagram-v2
  [*] --> Closed
  Closed --> Open: failure rate over threshold
  Open --> HalfOpen: after wait duration
  HalfOpen --> Closed: trial calls succeed
  HalfOpen --> Open: trial calls fail
```

**In each language**

```java
// Java: Resilience4j
@CircuitBreaker(name = "pricing", fallbackMethod = "cachedPrice")
@Retry(name = "pricing")
@TimeLimiter(name = "pricing")
public CompletableFuture<Price> price(String sku) { return client.price(sku); }
```

```go
// Go: timeout via context + sony/gobreaker
cb := gobreaker.NewCircuitBreaker(gobreaker.Settings{Name: "pricing"})
ctx, cancel := context.WithTimeout(ctx, 300*time.Millisecond)
defer cancel()
p, err := cb.Execute(func() (any, error) { return client.Price(ctx, sku) })
```

```ts
// TypeScript: cockatiel / opossum
const policy = wrap(retry(handleAll, { maxAttempts: 3, backoff: new ExponentialBackoff() }),
                    circuitBreaker(handleAll, { halfOpenAfter: 10_000, breaker: new ConsecutiveBreaker(5) }),
                    timeout(300, TimeoutStrategy.Aggressive));
const price = await policy.execute(({ signal }) => client.price(sku, { signal }));
```

**Why retries can make outages worse:** 3 layers × 3 retries = 27× load on a struggling service. Retry at one layer, with jitter, with a budget (e.g. max 10 % extra traffic).

**Timeout budget:** if the user-facing SLA is 1 s, downstream timeouts must add up to less — e.g. gateway 1 s → service 800 ms → DB 300 ms.

---

## 2. SLI, SLO, SLA, error budgets

| Term | Meaning | Example |
|---|---|---|
| SLI | What you measure | % of requests < 300 ms and non-5xx |
| SLO | Internal target | 99.9 % over 30 days |
| SLA | Contract with customers (with penalties) | 99.5 % |
| Error budget | Allowed failure = 1 − SLO | 0.1 % ≈ 43 min/month |

> "When we burn the error budget, we pause feature releases and spend on reliability. That makes reliability a shared, data-driven decision with product."

| Availability | Downtime / year |
|---|---|
| 99 % | 3.65 days |
| 99.9 % | 8.8 hours |
| 99.99 % | 52.6 minutes |
| 99.999 % | 5.3 minutes |

---

## 3. Observability — three signals, one context

```mermaid
flowchart LR
  SVC["Services with OpenTelemetry SDK"] --> COL["OTel Collector"]
  COL --> M["Metrics<br/>Prometheus / Mimir"]
  COL --> L["Logs<br/>Loki / Elastic"]
  COL --> T["Traces<br/>Tempo / Jaeger"]
  M & L & T --> G["Grafana dashboards + alerts"]
  T -. "trace_id in every log line" .-> L
```

- **Metrics** — RED for services (Rate, Errors, Duration), USE for resources (Utilisation, Saturation, Errors).
- **Logs** — structured JSON, include `trace_id`, no PII/secrets.
- **Traces** — one request across services; find *which hop* is slow.
- **Alert on symptoms** (SLO burn rate, p99 latency) not causes (CPU 80 %).

---

## 4. Deployments without downtime

| Strategy | How | Rollback |
|---|---|---|
| Rolling | Replace instances gradually | Roll forward/back gradually |
| Blue/green | Two full environments, switch traffic | Instant switch back |
| **Canary** | 1 % → 10 % → 100 % with automated metric checks | Stop + revert canary |
| Feature flags | Deploy dark, release by flag | Turn flag off |

**DB migrations:** expand → migrate → contract (add column, dual-write, backfill, switch reads, drop old) so old and new code versions both work during rollout.

Kubernetes basics: **readiness probe** (ready for traffic?) vs **liveness probe** (should I be restarted?) — never make liveness depend on the DB, or a DB blip restarts every pod.

---

## 5. Incident response (how to talk about it)

```mermaid
flowchart LR
  D["Detect<br/>alert fires"] --> T["Triage<br/>impact, severity, incident commander"]
  T --> M["Mitigate first<br/>rollback, flag off, scale, failover"]
  M --> R["Resolve root cause"]
  R --> P["Blameless postmortem<br/>timeline, why x5, action items"]
```

> "My first goal in an incident is to **stop the bleeding** — rollback or disable the feature — not to find the root cause. Root cause analysis happens once users are safe."

---

## 6. Interview questions

1. **Retry vs circuit breaker?** — Retry handles transient blips; circuit breaker stops hammering a service that is down. Use together, carefully.
2. **How do you find which service causes latency?** — Distributed trace of a slow request; look at the longest span; correlate with metrics of that service.
3. **What is graceful degradation?** — Core function survives when non-core dependencies fail (show product page without recommendations).
4. **How do you design for 99.99 %?** — Multi-AZ, no single points of failure, automated failover, canary deploys, fast rollback, tested DR, dependencies with higher availability or fallbacks.
