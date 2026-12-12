# 11 — Scenario-Based Backend Questions (real bugs & near-misses from this deploy)

Format: Problem → Diagnosis → Fix → The sentence to say in the interview.
Cases marked ★ are documented in this repo (compose comments / code comments) — use them as
"actually happened" stories.

---

## S1. ★ "Unable to connect to Redis" spam after deploy

- **Problem:** startup logs show the poller failing every cycle; the app still works.
- **Diagnosis:** `ocrgate.ai.redis.enabled=true` turned the stream consumer on, but
  `SPRING_DATA_REDIS_HOST` was unset → Spring's default tries `localhost:6379` **inside the
  backend container**, where nothing listens on 6379.
- **Fix:** set `SPRING_DATA_REDIS_HOST: ccrgate-redis` (and port) in compose; add "enabled" and
  "connected" as two orthogonal checks when reviewing integration config.
- **Say:** "The task decision to accept was right — the poller degraded instead of crashing the
  REST API — but ops friction at startup is a deploy bug, and config review must catch it."

## S2. ★ nginx 504 / slow uploads for video jobs

- **Problem:** the operator's 700 MB clip upload 504s on a busy host (AI worker hogging CPU).
- **Diagnosis:** nginx default proxies hold `proxy_read_timeout 60s` and **buffer the request to
  disk** before forwarding → both slow and double-write.
- **Fix:** `proxy_read_timeout 1800s`, `proxy_send_timeout 1800s`,
  `proxy_request_buffering off` for the APIs that stream uploads; backend multipart cap set to
  the same 900 MB so the two limits match.
- **Say:** "Body-size and timeouts must be set consistently at every hop (nginx → Spring → any
  downstream); they're one logical budget."

## S3. ★ Licence data written inside the container

- **Problem:** `LicenceService.archiveMaster` wrote to `data/licence` relative to the container
  CWD; after upgrade those masters vanished.
- **Diagnosis:** container-cwd-relative default; the compose had no bind for it.
- **Fix:** explicit absolute root `OCRGATE_PATHS_LICENCE_ROOT: /data/licence` + bind mount; the
  master directory is external and survives DB wipes/uninstall.
- **Say:** "Files must live under an explicitly configured ROOT that is mounted; defaults that
  happen to resolve inside a container are landmines on upgrade."

## S4. Duplicate transactions after backend restart

- **Problem:** stream replay pushed the same transactionUuid twice (redelivery after a crash
  between ingest and ack).
- **Diagnosis:** at-least-once delivery — by design of Streams.
- **Fix:** idempotent consumer: `findByUuid` check + unique index, single `@Transactional`
  ingest, then ack.
- **Say:** "In at-least-once systems, deduplication is a receiver-side concern; the sender only
  has to make duplicates possible, not probable."

## S5. Group creation failed on every deploy

- **Problem:** poller logs an exception "BUSYGROUP" and stops polling unless handled.
- **Diagnosis:** `XGROUP CREATE` on an existing group throws HYBRIDGROUP/BUSYGROUP.
- **Fix:** tolerate the BUSYGROUP error path and set a volatile flag to skip further attempts.
- **Say:** "Idempotent bootstrap is the baseline for any consumer that may start after Redis."

## S6. JWT expired but the UI keeps working (and one case where it broke)

- **Working case:** access token expires silently → the frontend's 401 → refresh via httpOnly
  cookie → replay (that's `lib/api.ts`).
- **Break case:** the process owning the cookie rotated the jti AND the session had been
  revoked server-side (logout in another tab) → refresh 401 → sign-out with the draft loss.
- **Talk frame:** "Session lifetime is a state machine: alive / refreshing / expired / revoked;
  every state change must land in the UI, not just in memory."

## S7. Dashboard shows numbers inconsistent with the list page

- **Problem:** dashboard aggregate computed over a different window than the filtered list.
- **Diagnosis:** two different queries with unclear windows (dashboard aggregate by site vs
  transaction by lane filter).
- **Fix aligning to spec:** dashboard aggregates grouped at the same date/site grain as the list
  endpoints (service-level SQL grouping), written via DTOs, and the front-end reproduces the
  same window on both views.
- **Say:** "Same data, two queries — the integration bug is the grain mismatch. Trailer: pick
  one grain per metric and derive the rest in SQL."

## S8. Deploy rollback drill (nobody asks "do you have one?")

- **Story:** old image tag still present → `VERSION` env pinned back one → `docker compose up
  -d` recreates with the older image (volumes persist). DB migrations, however, are
  forward-only (Flyway) → rollback means "old code with new schema" — for additive migrations
  this is fine (renames/columns only), for destructive ones a compensating migration is the plan.
- **Say:** "Additive, back-compatible migrations are the only kind that permit byte-safe
  rollback. Breaking migrations need a cutover plan (shadow write + switch)."

## S9. Multiple @Scheduled instances (scale-out drift)

- **Hypothetical scale-up:** two backend replicas → both consumers `backend-1` would fight over
  PEL entries and double-broadcast WS events.
- **Fix checklist (say all three):**
  1. unique consumer name per replica (`hostName-based`),
  2. external broker relay for STOMP (RabbitMQ/Redis) instead of a simple in-process broker,
  3. a scheduler lock (ShedLock) or single leader for housekeeping jobs.
- This is the standard "how would you make it multi-instance" answer.

## S10. CSRF probe: "you disabled CSRF — what protects /auth/refresh?"

- **Answer:** the refresh endpoint accepts only the httpOnly cookie with a valid DB-backed `jti`
  (which also rotates); SameSite=Lax stops third-party sites from driving the cookie; no
  wildcard origin trust is exposed to arbitrary sites that can call cookie-carrying XHR from a
  different origin — behind nginx the frontend and API share an origin.
- Then concede the hardening item: for defense-in-depth a `Sec-Fetch-Site`/Origin check or CSRF
  token on the refresh endpoint is cheap and on the list.

## S11.在我的 HackerRank-style question round: "10 slow endpoints?" triage

1. Timings per layer (nginx access log ↑, Spring MVC timer, SQL time).
2. Look for N+1 in list endpoints (`open-in-view: false` already limits lazy blowups).
3. Add/validate indexes supporting the WHERE/ORDER (uuid lookup, review queue status).
4. Shift aggregates from Java loops to SQL (`groupingBy` → `GROUP BY`).
5. Check `fetch` sizes and `-Xmx` behavior (`MaxRAMPercentage`) for cache pressure.
6. Then measure again — with numbers on the same route (curl + log timing).
