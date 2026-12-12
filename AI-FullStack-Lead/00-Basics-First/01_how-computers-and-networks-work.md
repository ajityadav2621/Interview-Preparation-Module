# 01 — How Computers & Networks Work (the floor everything stands on)

> Why this matters for the JD: "sub-second API responses", "real-time streaming", "troubleshoot escalated production issues" — every one of those is ultimately an OS/network question. When a p95 spikes, the answer is usually a thread pool, a connection pool, a TCP setting, a DNS issue, or GC — not "the LLM is slow".

---

## 1. CPU, memory, and the latency ladder

Memorize this order of magnitude table. It powers every back-of-envelope estimate.

| Operation | Approx latency | Mental model |
|---|---|---|
| L1 cache reference | ~1 ns | instant |
| Branch mispredict | ~3 ns | |
| L2 cache | ~4 ns | |
| Mutex lock/unlock | ~17 ns | |
| Main memory (RAM) reference | ~100 ns | 100x L1 |
| Compress 1 KB (Snappy) | ~2 µs | |
| Read 1 MB sequentially from RAM | ~3 µs | |
| SSD random read | ~16 µs | |
| Read 1 MB sequentially from SSD | ~50 µs | |
| Round trip within same datacenter | ~0.5 ms | |
| Redis GET (in-DC, network incl.) | ~0.2–1 ms | |
| Postgres indexed lookup | ~1–5 ms | |
| HNSW vector search (1M vectors) | ~1–10 ms | |
| Read 1 MB from disk (HDD) | ~1 ms (seek ~5–10 ms) | |
| Cross-region round trip (US↔EU) | ~80–150 ms | |
| Embedding API call | ~50–300 ms | |
| LLM time-to-first-token (TTFT) | ~200 ms – 2 s | |
| LLM full answer (500 tokens @ 50 tok/s) | ~10 s | why we STREAM |

**Key insight:** An LLM call is 4–6 orders of magnitude slower than everything else in your stack. So:
- Everything *around* the LLM must be async/non-blocking.
- Caching an LLM answer saves more than optimizing any SQL query.
- Streaming changes *perceived* latency from 10 s to ~500 ms.

---

## 2. Processes, threads, and concurrency models

```
Process  = isolated address space (own heap, code, file descriptors)
  └─ Thread = unit of execution sharing the process heap; own stack + registers
        └─ (Virtual thread / coroutine / goroutine) = user-space scheduled, cheap
```

| Model | Example | Good for | Bad at |
|---|---|---|---|
| Thread-per-request (blocking) | Spring MVC on Tomcat, Flask/gunicorn sync | Simple code, CPU work | Thousands of slow I/O calls (LLM!) exhaust threads |
| Event loop (single thread, non-blocking) | Node.js, Python asyncio, Netty | Many concurrent I/O waits | CPU-bound work blocks everyone |
| Virtual threads | Java 21 Loom | Blocking-style code with event-loop scalability | Pinning on `synchronized` + native calls |
| Goroutines + channels | Go | Massive concurrency, simple | Need discipline on leaks/cancellation |
| Multi-process | gunicorn workers, Python multiprocessing | Bypass GIL for CPU work | Memory overhead, IPC cost |

**Python GIL:** only one thread executes Python bytecode at a time. I/O releases the GIL, so threads are fine for I/O; use processes (or native libs like NumPy/PyTorch which release the GIL) for CPU.

**Why this matters for LLM backends:** an LLM proxy holds a connection open for 10–60 s while streaming. With 200 Tomcat threads you serve ~200 concurrent users. With asyncio/virtual threads you serve tens of thousands on the same box.

### Context switch, locks, and the classic bugs
- **Race condition:** two threads read-modify-write the same variable. Fix: lock, atomic, or confine state.
- **Deadlock:** A holds L1 waits L2; B holds L2 waits L1. Fix: global lock ordering, timeouts (`tryLock`).
- **Starvation / priority inversion.**
- **Thread pool exhaustion:** downstream slow → all threads blocked → service appears dead. Fix: timeouts, bulkheads, async.

---

## 3. Memory: stack vs heap, GC

- **Stack:** per-thread, function frames, primitives/references. Fast, auto-freed. `StackOverflowError` on deep recursion (important in DSA — recursive DFS on 10^5 nodes in Java can overflow; use iterative or bigger stack thread).
- **Heap:** objects. Managed by GC (Java, Go, Python ref-counting + cyclic GC, JS V8).
- **Java GC basics:** generational (young/old). G1 default; ZGC/Shenandoah for low pause. Watch: allocation rate, pause time, `OutOfMemoryError`, memory leaks via static maps/caches without eviction.
- **Python memory:** ref counting → immediate free; big lists of objects are expensive (~28+ bytes per int). Use NumPy arrays for vectors.

---

## 4. Storage basics
- **Sequential >> random** I/O. This is why Kafka (append-only log), LSM trees (Cassandra, RocksDB), and WAL exist.
- **Page cache:** OS caches file pages in RAM. Your "disk read" is often a RAM read.
- **fsync:** durability costs latency. Databases batch it (group commit).

---

## 5. Networking — the OSI you actually need

| Layer | What | Things you debug |
|---|---|---|
| L7 Application | HTTP/1.1, HTTP/2, HTTP/3, gRPC, WebSocket, DNS | Status codes, headers, timeouts, keep-alive |
| L6/5 | TLS | Cert expiry, SNI, handshake latency |
| L4 Transport | TCP, UDP, QUIC | Connection reset, SYN backlog, TIME_WAIT, port exhaustion |
| L3 Network | IP, routing | Security groups, CIDR, NAT |
| L2/1 | Ethernet | (rarely you) |

### TCP in 60 seconds
- **3-way handshake:** SYN → SYN-ACK → ACK (1 RTT before data).
- **Reliable, ordered** via sequence numbers + ACKs + retransmission.
- **Flow control** (receiver window) and **congestion control** (slow start, CUBIC/BBR).
- **Head-of-line blocking:** one lost packet stalls the whole stream → HTTP/3 uses QUIC over UDP to fix it.
- **Keep-alive & connection pooling:** reuse TCP+TLS connections. Creating a new TLS connection per LLM call wastes ~2–3 RTT. Always use a pooled HTTP client (`httpx.AsyncClient`, OkHttp, Java `HttpClient`, Go `http.Client`).

### TLS 1.3
1 RTT handshake (0-RTT resumption). Server presents cert → client verifies chain → ECDHE key exchange → symmetric encryption (AES-GCM / ChaCha20). mTLS = both sides present certs (service mesh).

### DNS
Browser cache → OS cache → resolver → root → TLD → authoritative. TTL controls caching. Failures: stale records after failover, low TTL storms, K8s `ndots:5` causing extra lookups.

### HTTP versions

| | HTTP/1.1 | HTTP/2 | HTTP/3 |
|---|---|---|---|
| Transport | TCP | TCP | QUIC (UDP) |
| Multiplexing | No (one req per conn at a time) | Yes, streams over one conn | Yes, no TCP HoL blocking |
| Header compression | No | HPACK | QPACK |
| Server push | No | Yes (deprecated in practice) | — |
| Relevance | SSE limited to ~6 conns/domain in browsers | SSE fine, gRPC needs it | Mobile/lossy networks |

### "What happens when you type a URL" (have a 5-minute version ready)
1. URL parse → HSTS check → DNS resolution (caches → resolver).
2. TCP handshake → TLS handshake (ALPN negotiates h2).
3. HTTP request through CDN edge → (cache hit? return) → load balancer → reverse proxy (Nginx/Envoy) → app.
4. App: auth middleware → router → controller → service → DB/cache/LLM.
5. Response → compressed (gzip/br) → back through CDN.
6. Browser: parse HTML → build DOM; CSS → CSSOM; JS download/parse/execute; render tree → layout → paint → composite.
7. Next.js twist: server-rendered HTML arrives first (fast FCP), then JS **hydrates** to make it interactive; RSC payload streams in chunks.

---

## 6. Load balancing & proxies
- **L4 LB** (NLB): routes TCP connections; fast; no HTTP awareness.
- **L7 LB** (ALB, Nginx, Envoy): routes by path/header; TLS termination; retries; can break long-lived streams if idle timeout is low (classic SSE bug: ALB idle timeout 60 s kills a stream that pauses → send heartbeat comments every 15 s).
- **Algorithms:** round robin, least connections (good for LLM streaming: connections are long), consistent hashing (sticky caches), weighted.
- **Reverse proxy buffering:** Nginx buffers responses by default → your SSE tokens arrive all at once. Fix: `proxy_buffering off;` or header `X-Accel-Buffering: no`.

---

## 7. Security basics you must speak fluently
- **AuthN vs AuthZ:** who you are vs what you can do.
- **OAuth2 / OIDC:** Authorization Code + PKCE for SPAs; client credentials for service-to-service; ID token (who), access token (what).
- **JWT:** header.payload.signature; verify signature + `exp` + `aud` + `iss`; don't put secrets in it; short TTL + refresh tokens.
- **OWASP Top 10:** injection, broken access control, SSRF, XSS, CSRF, insecure deserialization, misconfig.
- **LLM-specific (OWASP LLM Top 10):** prompt injection, insecure output handling, data leakage, excessive agency, model DoS (token exhaustion), supply chain (poisoned models).
- **CORS:** browser-enforced; server returns `Access-Control-Allow-Origin`. Not a security control for servers.

---

## 8. Self-check (answer without looking)
1. Why does an LLM-proxy built on blocking threads fall over at 300 concurrent users, and name 3 fixes.
2. Why do SSE tokens sometimes arrive in one burst at the end? (Two causes.)
3. What does HTTP/2 multiplexing fix and what does it not fix?
4. Explain the latency ladder from L1 to cross-region in one breath.
5. What's the difference between a GIL-bound workload and an I/O-bound one, and how do you scale each in Python?
