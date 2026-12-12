# 12 — Project Defense: ccr-gate-ai Backend (the interview walk-through)

Talk track for the "explain your project" segment — Java/Spring, Redis ingest, deployment.

---

## 1. The 30-second elevator version

> "The backend is the Oracle for a container-gate AI appliance: the AI service watches RTSP
> cameras and publishes transactions (container numbers, ISO codes, weights, placards, damage)
> to a Redis stream; the Spring Boot backend consumes that stream with a durable consumer group,
> persists each transaction in one atomic Postgres transaction with UUID-based idempotency,
> evaluates review rules, creates alerts, then pushes new events to operators over STOMP
> WebSocket. On top of the process sits a stateless JWT REST API with DB-backed rotating refresh
> tokens, bcrypt + TOTP-ready accounts, audit logs, licence gating and PDF/export jobs. It's a
> 9-module Maven build (Java 21, Spring Boot 3.4) shipped as a Docker image behind nginx TLS in
> a five-service compose stack with an offline installer."

Then: "I can go deep on the ingest path, the auth chain, or the deploy packaging — where do you
want to start?"

---

## 2. Choose-your-flow deep dives

### A. The ingest flow (the one that defines the system)
1. **Arrival**: ai-service `XADD gate.transactions * body <json>`; backend polls every 5 s in a
   consumer group (`backend` group, `backend-1` consumer) reading at `lastConsumed`, batch of 20.
2. **Exactly-once effect from at-least-once delivery**: `@Transactional ingest()` first checks
   `findByUuid`; duplicates return early and get acked — no requeue storm.
3. **Tolerant mapping**: malformed enums degrade to safe defaults (direction→IN, side→REAR,
   severity→MINOR); confidence < 0.75 flags NEEDS_REVIEW; ISO-6346 check digit validation adds
   `INVALID_CHECK_DIGIT`; missing fields flag `MISSING_FIELD`.
4. **Rules → state**: OK vs NEEDS_REVIEW (with joined reason list) + alerts (HAZARDOUS/HIGH,
   DAMAGE/MEDIUM) written in the same tx.
5. **Fan-out**: broadcast transaction id over `/topic/transactions`; dispatch outbound webhooks
   (`OutboundDispatcher`/`WebhookDispatcher`) separately.

### B. The auth chain
5 min access / 12 h rotated refresh (httpOnly cookie) / 5-attempt lock / BCrypt / TOTP column
set / `JWT auth filter` mapping claims to `PrincipalUser` / `@PreAuthorize` for admin-only
modules.

### C. Deployment
Multi-stage Docker build with a Maven dependency cache layer → non-root alpine JRE runtime →
compose stack `ccrgate-ai` (postgres 16, redis 7, ai, backend, frontend, nginx) → nginx TLS
443 with websocket upgrade, 900 MB body budget shared across hops, streaming uploads → offline
installer for Windows appliances with `.env` secrets and backup/restore scripts.

---

## 3. Trade-off questions with prepared answers

**"Why Redis Streams instead of Kafka?"**
Appliance scale: one Redis container, consumer groups + acks + replay without a cluster; the
AI service already speaks the stream API. If multi-site fan-out or a	temporal replay window
matters, Kafka becomes worth its ops cost — say the criteria, not the preference.

**"Why poll every 5 s instead of a streaming subscribe?"**
Durability of the consumer group across crashes matters more than latency here; batch reads are
cheap and calm; a streaming XREADGROUP loop is the mechanical change if latency became a KPI.

**"Why a separate realtime module for one interface?"**
`TxnBroadcaster` is a port defined where the service layer needs it; the WebSocket
implementation lives in `realtime`, so service tests inject a no-op and the dependency direction
stays clean — inversion, not clutter.

**"Why no Redis as a cache?"**
The appliance reads transaction pages from Postgres with small row counts and needs consistency;
a Redis cache would add a second source of truth + invalidation for little gain. The Redis we
do run is load-bearing for ingest semantics, not decoration — say that sentence; it lands.

**"How would you test the ingest path?"**
Message-contract tests for `TransactionMessage` (schemas I-01..I-04), repository tests on H2 in
PG-mode (same migrations), one service test per rule branch (LOW_CONFIDENCE,
INVALID_CHECK_DIGIT, HAZARDOUS), and an integration test that runs a real Redis (Testcontainers)
pushing a batch and asserting ack/idempotency.

---

## 4. War stories to have ready (pick 2–3)

1. **★ Redis env mismatch**: enabled-but-unreachable poller → introduced the "enabled ≠
   connected" review rule; fix is one env var plus a logging heuristic that tells you within a
   render cycle.
2. **★ nginx 504 on upload**: the timeout + `proxy_request_buffering off` pair — the lesson is
   "large transfers are an end-to-end budget, not a per-hop default".
3. **★ container-cwd-relative licence root** — the case for explicit absolute roots + covered
   backups: masters survive DB wipe.
4. **BUSYGROUP tolerance** on reboot — idempotent bootstrap.
5. **MaxRAMPercentage**: container-aware heap to protect same-box Redis/PG (on a 4–8 GB
   appliance), so OOM kill warriors never trigger for the backend.

---

## 5. What you'd improve (proactive, name 4)

1. **Actuator + metrics**: `/actuator/health` with readiness/liveness groups and a Prometheus
   registry (poller lag, ingest rate, alert fanout), plus `X-Request-Id` from nginx into MDC.
2. **Testcontainers CI for ingest + auth flows** (real Redis + real Postgres, not only H2).
3. **Single-flight refresh + proactive token refresh** near expiry to remove the last 401 blip.
4. **XAUTOCLAIM + retry-count DLQ** for the stream consumer (poison handling now is log-and-ack).
   Then virtual threads (`spring.threads.virtual.enabled`) behind a pinning review for the
   controller tier.

---

## 6. Resume bullet phrasing (backend)

> Built the Java 21 / Spring Boot 3.4 backend of an AI container-gate appliance as a 9-module
> Maven system: PostgreSQL 16 with Flyway-managed schema (20+ repositories, 21 entities), a
> Redis Streams consumer group that ingests AI gate events with UUID idempotency and atomic
> multi-table persistence, STOMP/SockJS realtime fan-out, stateless JWT auth with rotating
> httpOnly refresh tokens, BCrypt/TOTP security, audit + licence + export/PDF services, and a
> Dockerized (multi-stage, non-root) deployment behind nginx TLS with an offline installer.

---

## 7. Rapid defense Q&A

**"Which request takes the longest in your system?"** The 900 MB video upload → timed at nginx
(1800 s read timeout), backend streams to AI service; everything else is sub-second SQL.

**"One thing you'd delete?"** The H2 fallback once Testcontainers is everywhere — one DB engine
less to reason about in CI (keep the profile only for cold-start demos).

**"Security headline of this system?"** short-lived bearer + revocable rotating refresh + rate
lock + audit log; TLS at the edge only (the appliance IS the perimeter).

**"One metric you'd chart on day 1?"** `ingest lag`: newest message ts in stream vs acked —
catches consumer wedges before operators do.
