# 07 — Production Support & Scenario Questions (IDBI Intech App-Dev Role)

> **Why this doc matters most:** "Production Support" is an explicit key skill in the JD. In a bank-owned product house (i-Recon, i-AML, i@Connect-type products), the interviewer will test whether you can **diagnose calmly, mitigate safely, communicate clearly, and prevent recurrence**. This doc gives you: mindset fundamentals → 26 scenario playbooks → Java/DB debugging toolkits → comms templates → flash Q&A.

---

## 1. Production Mindset Fundamentals

### 1.1 Incident severity (typical banking-IT scale — org definitions vary slightly)
| Sev | Meaning | Example | Response expectation |
|---|---|---|---|
| **Sev1 / P1** | Business-critical, whole service/branch down or **financial impact** (payments not settling, CBS unreachable) | Payment gateway down across all users | Immediate war-room; hourly updates; leadership informed; bypass normal approvals for emergency change |
| **Sev2 / P2** | Major function degraded, workaround exists, single client/branch/tenant | One branch/reconciliation run failing; AML screening slow but running | Same-day response; updates every 2–4 h |
| **Sev3 / P3** | Minor function broken or moderate latency | One report wrong column, occasional timeout per specific table | Fix within days |
| **Sev4 / P4** | Cosmetic / enhancement | UI misalignment, log noise | Backlog |

### 1.2 Key metrics you should be able to define
- **MTTR** (Mean Time To Restore) — time from incident start → service restored. Reduction of MTTR via faster detection + runbooks = your selling point.
- **MTTD** (Mean Time To Detect) — how fast monitoring sees it.
- **MTBF** — Mean Time Between Failures.
- **SLA / uptime** — e.g., "99.5% during business hours" or "99.95% for payments". Banking EOD batch usually has hard **cut-off times** (NEFT/RTGF transmissions, ACH file windows), which often matter MORE than % uptime.
- **RTO/RPO** — how fast you must recover, and how much data loss is tolerable (DR context).

### 1.3 ITIL basics (interview bullets)
- **Incident** = unplanned interruption NOW; goal is **restore** service fast (workarounds welcome).
- **Problem** = underlying cause of one/more incidents; goal is **root cause elimination** (may spawn Change Requests).
- **Change** = controlled modification of CI/service. Types: **Standard** (pre-approved, low risk — e.g., log-level bump), **Normal** (CAB reviewed), **Emergency** (expedite for Sev1 with post-facto review).
- **Service Request** = routine user request (password reset, access, data extract) — not an incident.
- **CAB (Change Advisory Board):** meeting that approves riskier changes. Emergency change → you seek **verbal ECAB approval** from Change Manager despite the hour, record it, then submit formal CAB post-incident.
- **Postmortem / RCA (no blame):** timeline → trigger → root cause → impact → what worked → corrections of error (permanent fixes) → lessons & action items with owners and due dates.

### 1.4 On-call hygiene
- Keep runbook (guesswork under pressure = disaster), escalation matrix, Sev definitions with you.
- **Communicate BEFORE the fix is complete** ("we found X; mitigation started; next update in 30 min").
- Never prod-test in lunch break; never experiment on prod; always "bank hours" for non-urgent risk.
- After every incident: "what monitoring would have caught this earlier?" → propose an alert/dash improvement.

### 1.5 Monitoring layers (what to watch)
| Layer | What to watch |
|---|---|
| **App/business** | HTTP codes (5xx rate), latency p95/p99, request rate, **business KPI floods** — transactions/sec, payment-file success count, reconciliation matched vs unmatched count |
| **JVM** | Heap used/max, GC frequency + pause time, thread count & any BLOCKED threads, metaspace, direct buffers |
| **DB** | Connection pool utilization, slow query log, lock waits, tablespace/disk usage, replica lag |
| **Infra** | CPU, memory, **disk (esp. /var/log and mount**, load average, network throughput/errors, K8s pod restarts/evictions |
| **Middleware** | Kafka consumer lag, DLQ count, broker disk, connector status |
| **Cert/expiry** | TLS cert expiry monitor for client/server certs, JWT/secret rotation timers |

- **Logs:** levels severity hygiene (ERROR = actionable, WARN = suspicious, INFO = flow), **structured JSON logs with MDC correlation-ID (client request-id / transaction-id)** so one customer complaint can be traced across services.
- **Dashboards/alerts:** golden signals (latency, traffic, errors, saturation); alerts page only when actionable (symptom-based), everything else goes to dashboard only.

---

## 2. Scenario Playbook (S1–S26)

> **Universal 6-step reflex you should say out loud in interviews:**
> **1) Confirm & classify (Sev?, blast radius?) → 2) Communicate early → 3) Stabilize/mitigate (buy time) → 4) Root-cause (logs/metrics/tools) → 5) Permanent fix via change control → 6) Prevent (alert, runbook, test).**
> Mitigation is restoring service; root-cause fix comes after users are OK.

---

**S1. App suddenly throws HTTP 500 for all users**
- **Diagnosis (in order):** 1) Check dashboards — 5xx rate %, which endpoints/instances (one pod or all?). 2) `tail -f` app log for first 500's stack trace — is it systematic (e.g., `Could not open JPA EntityManager`, `connection refused` to DB) or one endpoint? 3) Check downstream deps: DB reachable? (`kubectl exec -t pod -- nc -zv dbhost 5432` or telnet), Kafka, third-party gateway. 4) Check recent deploys (`kubectl rollout history deploy/app` / release notes) — did a change ship in the last 30 min?
- **Root causes (ranked):** (i) DB connection/auth failure after deploy (ii) new code path NPE or missing config in prod (iii) cert/jwt key rotation mismatch (iv) downstream service down (v) memory/gc saturated causing chaos
- **Fix:** If deploy-correlated and cause unclear → **rollback** (`kubectl rollout undo deploy/app`) is the fastest, lowest-risk mitigation. For config issue, hotfix configmap/property and bounce. Only then root-cause offline.
- **Prevention:** smoke tests hitting critical endpoints pre-deploy; canary Deployment; alert on 5xx rate > threshold.

**S2. OOM crash (java.lang.OutOfMemoryError, app down)**
- Confirm error type: `Java heap space` (leak or oversized request) vs `Metaspace` (classloader leak) vs `unable to create native thread` (thread explosion) vs `Direct buffer memory`.
- Immediate: check container `kubectl describe pod` for **OOMKilled** (exit code 137) — Kubernetes SAYS the container breached limit, which may mean heap setting > container limit; restart pod to restore; check heap Xmx vs container memory limit relationships.
- Capture **heap dump before/next restart:** `-XX:+HeapDumpOnOutOfMemoryError -XX:HeapDumpPath=/dumps` (or `jmap -dump:live,format=b,file=heap.hprof <pid>`); analyze with **MAT (Leak Suspects)** for dominant retained set.
- Root causes ranked: (i) unbounded in-memory list/cache (ii) naive pagination loading whole table (iii) leaked listeners/SessionFactory (iv) heap mis-sized vs traffic (v) K8s limit < Xmx+overhead.
- Prevention: heap dump auto; memory alerts at 85% heap; load test at peak; cache limits (Caffeine with maxSize).

**S3. High CPU in JVM**
- Steps: `top -H -p PID` to see whether it's a **Java thread or GC thread** (JIT/GC threads named `C2 Compiler`/`Full GC`). If GC → go to S15. Else convert hot thread OS tid to hex, find in `jstack <pid>` the matching `nid=0x<hex>` thread and read the identified method stream.
- Common camps: tight loop, regex on huge input, Jackson serializing BigBlob, SQL called in an N+1 loop (usually shows high DB CPU too), thread spinning on a lock (S4).
- Immediate mitigation: restart the hot pod to shed load; **long-term:** fix the code path identified from jstack stack frame.

**S4. Thread pool exhaustion (Tomcat HTTP threads)**
- Symptom: requests hang and time out; health checks may pass (different worker). Log shows `Connection is not available, request timed after 30000ms` OR requests sit at "Accepted" without thread available.
- Verify: **`jstack`** — see Tomcat NIO threads `http-nio-8080-exec-#` all `WAITING` on a downstream call (DB lock/hang, slow HTTP client); thread dump is the verdict.
- Mitigation: increase max threads/pool ONLY if genuinely waiting long on a SLOW dependency — otherwise add **timeouts-with-fail-fast** (connect/read timeouts on RestTemplate/WebClient; Hikari `connectionTimeout`) and a **circuit breaker** (Resilience4j) so working threads release instead of piling up. Restart pods to release stuck threads immediately.
- Root causes: missing downstream timeouts, synchronized block on shared resource, blocking call in async path, DB lock (→ S6).

**S5. HikariCP connection pool exhausted**
- Log signature: `Connection is not available, request timed out after 30000ms` + live threads all Waiting.
- Diagnosis: Hikari metrics (`hikari.active/idle/pending`), DB side: who holds connections — Oracle: `SELECT sid,serial#,username,status,event,sql_id FROM v$session WHERE username='APP';` PostgreSQL: `SELECT pid, state, wait_event_type, query, now()-query_start FROM pg_stat_activity WHERE datname='appdb';`
- Root causes ranked: (i) long-running queries/locks holding connections (ii) one slow endpoint never releasing (iii) pool too small for concurrency (iv) leak — connections not closed (bad code, no `try-with-resources`) (v) transaction span too wide (`@Transactional` on a method that makes an HTTP call inside!)
- Fix: kill runaway session at DB level (safe, tested), restart app pods to flush pool, add pool metrics alert; permanent: fix leaky code path / move HTTP out of transaction / size pool (`maximumPoolSize` ~ cores×2 baseline).

**S6. DB locked / slow queries in prod**
- Steps: 1) slow-query log / `v$session` vs `pg_stat_activity` find the top query by time. 2) Oracle: blocking chain via `v$session.blocking_session`; PostgreSQL: `SELECT blocked.pid AS blocked_pid, blocked.query AS blocked_query, blocking.pid AS blocking_pid, blocking.query AS blocking_query FROM pg_stat_activity blocked JOIN pg_stat_activity blocking ON blocking.pid = pg_blocking_pids(blocked.pid)[1];` 3) EXPLAIN (ANALYZE) the query; missing index? bad plan after vacuum/stats refresh?
- Mitigation: terminate runaway session (`ALTER SYSTEM pg_terminate_backend(pid)` PG; `ALTER SYSTEM KILL SESSION 'sid,serial#' IMMEDIATE` Oracle) — after confirming it's not holding data integrity work; lock the table read-mostly during clearing.
- Prevention: index strategy reviews, per-app DB user with a sensible `statement_timeout` default, and a slow-query alert at p99 threshold so this class of incident is caught by dashboards before humans feel it.

**S7. Intermittent timeout calling third-party**
- Characteristic: works 99% of the time; certain window bursts. First suspect **their side**.
- Steps: add/verify connect & read timeouts; measure p95/p99 in metrics; check connection-per-host maxed (HTTP client pool); correlate with your traffic?  retries? TLS handshake hangs (cert renegotiation)?
- Mitigation: aggressive client timeouts + timeout-tolerant retry w/ **idempotency-safe** retries only; route around via secondary endpoint if available; alert their SEV/channel.
- Root causes: their latency, your DNS slow, connection pool/starvation, network jitter between DCs, TLS handshake slowness.
- Prevention: PuIPs of circuit-breaker + bulkhead + timeout + rate-limiter; vendor SLA.

**S8. Kafka consumer lag / backup**
- Steps: `kafka-consumer-groups.sh --bootstrap-server ... --describe --group mygroup` to see `LAG` per partition. Are all consumers running? (`kubectl get pods`) Consumer thread dying? Check for exception loops, deserialization errors (`spring.kafka.consumer.properties.value.deserializer`), processing time per message (metric), partition skew (one hot key → hot partition).
- Mitigations: 1) scale consumers up to partition count (max useful consumers = partitions). 2) Lower batch/poll config to the API's max poll safer values (`max.poll.records`, `max.poll.interval.ms` enlarged when per-message cost is high). 3) Park un-timeouts on downstream (S7). 4) DLQ for poison messages; re-set-offset only with business approval.
- Root causes: downstream slowness, hot key/partition skew, poison message crashing consumer (rebalance storm), consumer-group rebalances after deploys (`session.timeout` / `max.poll.interval.ms` tuned too aggressively).
- Prevention: consumer-lag alert + partition-key strategy docs, DLQ policy, rebalance tuning.

**S9. Batch job failed at 2 AM (duplicate-payment risk on rerun)**
- Banking special: nightly ACH/NACH/reconciliation files or loan EOD runs.
- Steps: 1) identify stage that failed (read business/table watermarks — did the insert of amt/loan/ledger happen? the file-generation? the transmission?). 2) Never blindly rerun; first look at transactional boundaries and DB watermark (e.g., `WHERE job_run_date=…` "processed" row exists?). 3) Engagement: is the job **restartable** (Spring Batch STEP restart) vs **non-idempotent** (right now double-debit risk)?
- Mitigation: **manual compensations/rollback** per ITIL change; rerun from last committed checkpoint; if duplicate payments already sent → customer IDR/reconciliation (→S19/S20).
- Root causes: data issue in one record, disk/temp full, DB lock by long query, dependency down at that time, GC/mem spike, network blip mid-transmission.
- Prevention: make jobs idempotent by `processed`/batch_id markers + unique constraints; checkpointing; auto-alert on batch failure with stage name; see your Product face: "segregating data load vs transaction post vs file transmission".

**S10. Scheduled job skipped after DST / deploy**
- Symptoms: job that runs daily at 02:00 didn't run on the day after DST change (or after a deploy that reset timezone/time).
- Steps: check scheduler logs; check job's `cron` semantics (Cron uses server TZ), does AWS/K8s workload have TZ set (`TZ=Asia/Kolkata`), `java.util.TimeZones` default vs `@Scheduled(cron="0 0 2 * * *")`; check if job "ran during the missing hour" but the wall clock skipped (e.g., 2:00→3:00 local jump forward in some zones); or failed due to its predecessor job still running at the time (overlap lock).
- Fix: re-trigger manually with approval; permanent fix — scheduler lock/idempotency & DST-safe crons, plus a "missed-run detector" alert.
- Root causes ranked: DST skip, server TZ change after migration, dependency overrun causing skip (cron `last-flag`-wave), clock drift on container, manual pause by ops that was forgotten.

**S11. Cert expiry / TLS handshake failure**
- Symptom: `javax.net.ssl.SSLHandshakeException` / `PKIX path building failed` / `unable to find valid certification path` / sudden failures after midnight or after vendor rotates.
- Steps: `openssl s_client -connect host:443 -servername host | openssl x509 -noout -dates` (or `-subject -issuer`) to view expiry/chain. `keytool -list -v -keystore cacerts -storepass changeit | grep -i <alias>` to check truststore import. Confirm if client truststore (JVM `cacerts` or app custom truststore) is stale vs server's new cert (new CA, new chain).
- Fix: import updated cert/intermediate into truststore (`keytool -importcert -alias vendor -file newcert.cer -keystore truststore.jks`), restart client; if app exposes its OWN cert (server-side TLS/HTTPS) expired → emergency standard-change to renew via cert-manager/Let's Encrypt/conventional process; update load balancer (if published there).
- Prevention: cert expiry monitor alerting at 30d/14d/3d; automation via cert-manager; annual review of truststore. **Brands love to see a cert-expiry dashboard — say you'd build it.**

**S12. Disk full from logs**
- Symptoms: app can't write: app slow/random failures, `No space left on device`, GC weirdness in JDK on Linux if `/tmp` filled.
- Diagnose: `df -h` → which mount; `du -h --max-depth=1 /var/log | sort -hr | head` (or `du -sh * | sort -hr`) to find offenders; confirm if it's log churn (`gc.log`, ERROR storms writing huge tracebacks, no rotation).
- Immediate: compress/move old logs (`gzip file; mv to archive` or tar to backup server); **truncate a still-open log safely with `rm -rf` avoided — use `truncate -s 0 app.log` or `: > app.log`** so the file handle isn't held (on Linux, deleting an open file doesn't free until process releases). If log dir is on the app mount, and free space not recoverable → restart app after archival.
- Root causes: ERROR-storm loop (repeated stack traces), missing log rotation (`logrotate`), verbose DEBUG turned on by mistake, gc.log unbounded.
- Prevention: logrotate policy + disk alerts at 75%/85%; ship logs to central (ELK/Loki) instead of holding locally; traceback dedupe.

**S13. Works in pre-prod, fails in prod (config drift)**
- Steps: compare profiles/env properties (`spring.profiles.active`, `application-prod.yml` vs `application-uat.yml`); compare feature flags, `@ConditionalOnProperty`; verify prod has correct secrets/config (**Configuration as code** in ConfigMap/external store vs hardcoded) once; check DB schema drift (flyway/liquibase versions differ); check user/roles/permission differences (prod stricter ACLs); check cluster/K8s env (image tag, environment variables, resource limits).
- Mitigation: apply the appropriate config in prod (via standard change) — not a hot code change if the delta is a config; document the drift.
- Root causes: missing prod profile property, different DB state/schema, prod-only data pattern triggering edge case, SSL/proxy/load balancer config difference, IAM/permission difference, missing DNS/firewall rules/egress.
- Prevention: **golden rule — same artifact across environments, only config differs**; config sync check in the pipeline; smoke test right after deploy; env-drift dashboard.

**S14. Memory leak detection & finding the leaky class (jmap + MAT flow)**
- Steps: 1) signals: heap creeping up after GC cycles (sawtooth not returning to same floor in `jstat -gcutil PID 1000`), OOM after days. 2) Take heap dump: `jmap -dump:live,format=b,file=/tmp/heap.hprof <pid>` (note: `-dump:live` triggers full GC; use during low traffic) or rely on `-XX:+HeapDumpOnOutOfMemoryError`. 3) Open in **Eclipse MAT** → run **Leak Suspects**; identify the biggest retained set; follow to dominator tree; note class-name & reference chain (`GC Root` path) — usually a static `Map`/`List`/Cache with no eviction, a ThreadLocal not removed in thread pools, or ClassLoader leak on redeploy. 4) Reproduce in perf env with soak test + memory profiling (VisualVM/JFR) as fix validation. 5) Fix: bounded cache (Caffeine), remove ThreadLocal residue in pool threads, explicit `clear()`, or use WeakReferences.
- Prevention: JFR/regular heap-growth dashboards; load/soak tests in pipeline; limits on caches.

**S15. High GC pause impacting latency**
- Check `jstat -gcutil <pid> 1000` — Young GC count/time vs **Full GC count/time**; FGC with high time = capacity problem or leak (S14). Check GC logs (add `-Xlog:gc*:file=gc.log:time` on JDK 11+ or `-verbose:gc` on JDK 8).
- Rank: heap too small → frequent GC; heap too big on old gen → long pauses; huge object sets (big XML/JSON, batch lists) promoting to old gen; use after-free; too many long-lived sessions.
- Mitigation: tune `-Xms=-Xmx` fixed, choose right GC for throughput-vs-latency (G1 with `-XX:MaxGCPauseMillis=200` default in JDK9+, or ZGC/Shenandoah for very-large heaps), reduce allocations on hot path (object pooling/streams optimization) & avoid building massive strings/lists.
- Interview gold: *"I correlate GC Pauses against p99 latency on the dashboard; if p99 spikes exactly at GC pauses, I tune gen sizes or move to a low-pause collector."*

**S16. Production-only NPE on a specific record**
- Steps: 1) get the failing record/ID from the log (`MDC txId`); 2) read the stack trace to the exact method & line — which variable? (e.g., `record.getCustomer().getName()`). 3) Pull that entity from DB and note the NULL column / missing row; compare with payload from caller. 4) Decide the contract: DB says null is possible → code must handle (`Optional.ofNullable(...)`, null-safe map); or data is bad → specify data-cleanup + DB constraint (`NOT NULL`) as a fix. 5) Write a regression test with the real-world null pattern.
- Root causes ranked: (i) data migration imported legacy nulls (ii) nullable column not modeled nullable in DTO (iii) caller sends unknown/missing enum (iv) join/leftJoin returns null entity (v) cache warmed without that column.
- Prevention: null-safety in DTO mapping; DB constraints where business demands presence; contract tests; a data-quality query run in CI (nightly) that flags nulls where business expects values.

**S17. Load spike / traffic surge handling**
- Steps: is the traffic genuine (campaign/batch day/EOD) or attack? Check WAF/rate limiting, `top`/HPA graphs of pods; check the system's biggest bottleneck first (CPU → S3, connections → S5, threads → S4), not everything.
- Mitigations: 1) **scale out** (`kubectl scale deploy app --replicas=10` / HPA) 2) enable graceful degradation: turn off non-critical flows, longer cache TTLs 3) **rate-limit/throttle** at gateway per client/IP 4) **queue** the burst (Kafka in between) 5) read-replica/CDN offloading if static content heavy.
- Root causes: surprise "viral" bot, partner replaying old failed payloads, batch job launched without notice, new feature over-promising normalization.
- Prevention: capacity tests; HPA policies documented; Load-shedding strategy doc per Sev.

**S18. Rollback vs fix-forward decision**
- Ask: 1) Was this deploy PROVEN to cause the regression (correlation over time)? 2) Rollback safe — any DB migration already applied / data written with new format? 3) Is the bug narrow (config/flag) so fix-forward is trivial?
- Heuristics: rollback if state changes are reversible & regression is wide; **fix-forward** if schema/data has advanced (rollback would corrupt) or bug is tiny — flip a feature flag, revert one commit. Banking note: always check that "rollback file" data exported/pushed for the day's payment batch doesn't get double-transmitted — a rollback shouldn't silently re-send payment files.
- Prevention: feature flags for risky changes, expand-contract DB migrations, blue-green deploys, automated smoke tests before promotion rollout, canary before 100% rollout.

**S19. "Customer says transaction failed (shows on UI) but account debited" — reconciliation incident**
- Framework: **the debit and "transaction status" live in two systems** (payment gateway vs core ledger) and one of the calls timed out mid-way; the customer is right, money moved somewhere.
- Steps: 1) Locate by customer txn / reference ID through correlation ID across gateway, ledger, and settlement DB rows (`SELECT status, txn_ref, amount, created_at FROM payment_txn WHERE ref_id=?` in each). 2) Determine the point-of-failure — was the debit committed but the ledger write confirmed-response to customer didn't reach? (gateway's "failed" may be because response timed out, but bank leg succeeded). 3) Check idempotency — could a retry double-credit? Look for existing successful entry for same ref. 4) Resolve via explicit reconciliation job/manual posting; never blind retry credit without checking the first entry. 5) Respond to the customer within SLA w/ business team.
- Root causes (ranked): 1) no **idempotency key** on payment creation; 2) non-atomic credit + status update; 3) missing downstream-acknowledgment timeout semantics (fire-and-forget); 4) missing reconciliation control.
- **Prevention:** idempotency-key design (the standard: same key → same result, no repeat side effect), a **reconciliation report every end-of-day** comparing gateway vs ledger, and a **pending-state TTL sweeper** which resolves ambiguous transactions to definitive settled/failed.

**S20. Duplicate payment — idempotency missing**
- Diagnosis: look for duplicated rows in ledger with different internal IDs but same `ref_key`/`external_txn_no`; ask what happened before — retry? double-click? Kafka re-delivery? network timeouts?
- Steps: enable **unique/upsert constraint** on idempotency key going forward; write backfill job to find & mark duplicates; design flows: 1) client supplies unique `Idempotency-Key` header or 2) server derives hash of payload+customerId+Narration+date. 3) If same key returns, return the **stored first response**, not a new transaction. 4) On consumer side, store processed-keys table with unique index; DO inflammatory idempotency for Kafka retries too (`at-least-once` delivery is the norm — the app must be idempotent, not the broker).
- **Prevention:** interview line — *"any side-effecting API must be safe-to-retry or idempotent; we bake an idempotency table + unique constraint at write time."*

**S21. Token/password expiry causing mass auth failures at midnight**
- Symptoms: 00:00–00:10 error storm of 401/403, then normal. Typically: token refresh jobs, JWT secret rotation, scheduled password expiry, oauth client secret rotation, batch job that calls an external API with hardcoded/rotated credentials, DB user password expiry.
- Steps: check `pn` auth server/expiry rowIndex on metrics; look at who is failing (all clients vs one service); check for secret/rotation event at midnight (vault/KMS rotation, scheduled `ALTER USER`); check Kafka-client auth (SASL/SSL) if brokers rotate.
- Mitigation: hot-rotate secret, restart offending pod, temporarily extend token TTL via change control, broadcast an emergency update of the client secret.
- Root causes: (i) rotated secret without updating all consumers (ii) expiry logic forgets forward `refresh_token` renew (iii) hardcoded credentials in env file that nobody tracks (iv) clock skew (NTP failure) making tokens "expired" prematurely.
- Prevention: secrets in Vault/KMS with automatic sync + zero-downtime rotation; refresh-token proactive renewal; monitoring "token age" as a metric; NTP skew alert.

**S22. App restart loop (K8s CrashLoopBackOff)**
- Steps: `kubectl get pods`; `kubectl describe pod X` → look at `Last State: Terminated, Reason: <OOM|Error> Exit Code` (OOM = 137 → S2; other codes → app failure); `kubectl logs X --previous` (get the log of the dead instance!) and compare to `startupProbe/livenessProbe/readinessProbe` settings — maybe the probe's threshold is too tight for JVM startup (slow DB init) OR app fatal (bad config/missing schema).
- Mitigation: fix the config issue and re-roll; if it's a probe too tight, temporarily relax liveness `initialDelaySeconds`/`failureThreshold`; if a dependency is down, fix the dependency first.
- Root causes: OOM (S2), fatal config (bad YAML env var), code exception in the Bean lifecycle (`@PostConstruct` with DB call throwing), dependency not ready at startup, probe too aggressive.
- Prevention: graceful startup (lazy init with health gating), readiness/gating, dependency-aware startup ordering (init container/wait-for-db script), canary deploy.

**S23. Slow response only for a specific branch / tenant (multi-tenant data volume)**
- Steps: identify what's different about the tenant — schema separation vs `tenant_id` column? Ask: does this tenant have the biggest table? For shared-tenant-column design: check whether **queries miss the tenant filter** (locking a whole table), missing index on `(tenant_id, …)` composite, partition strategy per tenant. For schema-per-tenant: whether that tenant's DB instance is the one with some skew/lock (check that DB's sessions/locks as in S6).
- Mitigation: add/fix composite index `CREATE INDEX ... ON txn (tenant_id, created_at);` for shared-table; add `WHERE tenant_id = ?` to the offending ORM/HQL query (JPQL missed condition); at DB level, partition the table by tenant or move heavy tenant to its own instance later.
- Root causes: (i) huge tenant dominating shared-table scans (ii) per-tenant config difference (caching disabled) (iii) that tenant's night batch runs during business hours due to TZ difference (iv) noisy-neighbor via lock contention (v) N+1 loop for that tenant's big child datasets.
- Prevention: per-tenant query metrics (identify per-tenet latency separately), tenant-aware indexing/partitioning policy, load test with largest-tenant data set.

**S24. Silent data corruption caught late**
- Characteristic: values wrong but no exception (e.g., rate truncated at 4 decimals, currency rounding, branch-code collides, date format misinterpreted). Often found by business reconciliation/reporting.
- Steps: 1) quantify blast radius via SELECT: `SELECT count(*), min(created_at), max(created_at) FROM tx WHERE ABS(amount_a - amount_b) > 0.001;` etc. based on clues; 2) find when introduced (git blame / release date / db row created_at); 3) determine **forward fix (correct code + script re-computes bad rows)** vs **backward compatibility** (data consumers already used wrong numbers — may need padded re-interpretation); 4) RCA with data-impact statement & whether an external/regulatory report was affected (AML/audit trail must be preserved).
- Mitigation: freeze overwriting; backup affected rows (`CREATE TABLE backup AS SELECT * FROM ...;`); fix code; run compensating UPDATE with evidence and change-control approval; verify each fix by before/after diff sample.
- Prevention: DB **CHECK constraints** and reasonable NOT NULL, unit tests with boundary inputs (dates around year-end, cross-currency rounding), referential integrity reconciliations as automated end-of-day job.

**S25. K8s pod OOMKilled / evictions**
- `kubectl get events --field-selector reason=Evicted,reason=OOMKilled`; `kubectl describe pod` — OOMKilled (exit 137) vs Evicted by node pressure. If JVM pod repeatedly OOMKilled: heap -Xmx too high relative to container memory limit (container limit must exceed Xmx + metaspace + threads + direct buffers + native, rule-of-thumb Xmx ≈ 70–75% of limit for JDK 8/11.
- Also check for pod EBS issue, node OutOfmemory, node NotReady pre-eviction. Fix: raise memory limit / lower Xmx / disable OS page-cache eating; set `resources.requests/limits` properly; implement PDB (pod disruption budget) for graceful evictions.
- Prevention: memory 84% alert; VPA recommendations in staging; JVM container-awareness (`-XX:+UseContainerSupport` on modern JDKs; `MaxRAMPercentage=75`).

**S26. Kafka DLQ growing / connector down (integration health)**
- Steps: 1) check DLQ count via `kafka-consumer-groups --describe`; examine message headers/keys in DLQ (use `kafka-console-consumer` with key/value formatter, or export via tooling) to see the record causing failure — is it a poison message (malformed JSON, new enum, oversize)? 2) check the consumer/producer app logs for the last DLQ entry trace; 3) if connector-based (e.g., Kafka Connect/Sink): `curl http://connect:8083/connectors/<name>/status` for TASK state; restart failed task via `POST /connectors/<name>/restart?includeTasks=true&onlyFailed=true`.
- Mitigation: 1) fix the deserialization/schema-change issue (schema-registry compatibility check!); 2) if poison message, park it (move to parking DLQ with note) after business approval; process parking queue with tooling, not manual SQL against prod topic; 3) for transient infrastructure (broker down) — durable offset was preserved so consumers resume automatically.
- **Banking angle:** often these are payment messages — DLQ count is a business metric, not only tech. Align DLQ processing SLA with business (e.g., aging > 30 min = Sev2 alert) so you never leave a failed payment sitting in a dead-letter queue silently.

---

## 3. Java Debugging Toolkit (cheat block)

| Tool | Command | What to do with output |
|---|---|---|
| Find JVM PID | `jps -l` / `jcmd` | Pick the right process before anything |
| Thread dump | `jstack <pid> > /tmp/tdump_$(date +%H%M).txt` (or `jcmd <pid> Thread.print`) | Analyze for stuck threads |
| Heap dump | `jmap -dump:live,format=b,file=/tmp/heap.hprof <pid>` (or rely on `-XX:+HeapDumpOnOutOfMemoryError -XX:HeapDumpPath=…`) | Analyze in Eclipse MAT |
| GC stats | `jstat -gcutil <pid> 1000 20` | Look at: `S0/S1 survivors, E Eden, O Old, M Meta, FGC count, FGCT time`. Red flags = O% ~90+ with rising FGC, FGCT/FGC per-GC seconds-high |
| GC log | run Java with `-Xlog:gc*:file=/gc.log:time,uptime,level,tags` (JDK9+) or `-verbose:gc` (JDK8) | Read GC cause & pause lengths (Allocation Failure vs System.gc()) |
| UI profiling | VisualVM (jvisualvm), Java Flight Recorder `jcmd <pid> JFR.start duration=60s filename=/tmp/rec.jfr settings=profile` → Java Mission Control | CPU/memory threads, sample hot methods |
|Dynamic watch | **Arthas** (if allowed): `watch` one method, `trace` request timings, `thread -b` find deadlocks | On-the-fly production diagnosis |
| K8s equivalents | `kubectl top pod`, `kubectl logs -f pod`, `kubectl exec -it pod -- jstack 1` (if tooling in image), `kubectl get events`, `kubectl describe pod` | Catch OOMKilled reasons etc. |

### How to READ a thread dump (say this method out in an interview)
1. **TOP OF FILE:** `java.lang.Thread.State:` summary — look at counts (RUNNABLE/BLOCKED/WAITING/TIMED_WAITING).
2. **Find the interesting thread types:** Tomcat `http-nio-8080-exec-*` (request handling), `pool-*-thread-*` (your executors), **`GC task thread`/`C2 Compiler`** (JVM-internal, high CPU may be GC — not app).
3. **CPU-bound app?** Convert a Linux `top -H` OS thread to hex → `nid=0x<hex>` — that's your hot thread; read its last stack frame = suspect code.
4. **Deadlock:** JVM prints `Found one Java-level deadlock:` automatically at the bottom — two threads hold+want each other's lock; the involved classes tell you which code section.
5. **BLOCKED vs WAITING:**
   - `BLOCKED (on object monitor)` → competing for `synchronized`/lock — usually app-design bottleneck or a hot resource.
   - `WAITING (on condition)` → waiting for someone else's signal (e.g., `queue.take()`, waiting for IO/pool). A group of exec-threads all WAITING on the SAME thing points at the **shared bottleneck** (DB connection via Hikari `getConnection`, slow downstream HTTP read, a pool checkout).
   - `parking` on `sun.misc.Unsafe.park` → common for thread-pool idle threads, not necessarily a problem.
6. **Take 3 dumps 5–10 s apart;** threads *recurring in the same stack* across dumps = the real suspect; one-off dumps are noisy.

> **Log hygiene (actually asked):** 1) stack traces at ERROR only when a *Human needs to act*; 2) append `MDC` keys: `txnId`, `customerId`, `branchCode`, `traceId` (slf4j `%X{txnId}`); 3) no PII/passwords in logs — banking-IT compliance flags that; 4) log volume = cost: sampling for repetitive messages.

---

## 4. DB-side Debugging Cheatsheet

### A. EXPLAIN PLAN reading (Oracle first, PG as backup)
```sql
-- Oracle
EXPLAIN PLAN FOR SELECT ...; -- or
SELECT * FROM TABLE(DBMS_XPLAN.DISPLAY);
-- PostgreSQL
EXPLAIN (ANALYZE, BUFFERS) SELECT ...;
```
- Read **from the innermost operation outward** (Oracle) / top-down cost (PG).
- Smells: `TABLE ACCESS FULL` on a big table in a point-lookup (missing index / optimizer hint?), high `COST`/`TIME` line, small index rows joined to a large scan-upstream step, `HASH JOIN` on huge sets with skew, `NESTED LOOP` repeated millions of times (N+1 at SQL level), PG `seq scan` with low `rows` estimate drift → stale stats.

### B. Who's waiting/Blocking?
```sql
-- Oracle: blocking chain
SELECT sid, serial#, blocking_session, username, status, event, sql_id, WAIT_CLASS, seconds_in_wait
FROM v$session WHERE username='APP';
-- lock waits
SELECT * FROM v$lock WHERE ctime > 30;

-- PostgreSQL: blocking chain (one-liner)
SELECT blocked.pid AS blocked_pid, blocked.usename, blocked.query, blocking.pid,
blocking.query FROM pg_stat_activity blocked JOIN pg_stat_activity blocking
ON blocking.pid = pg_blocking_pids(blocked.pid)[1];

-- PostgreSQL: who's running what — long queries first
SELECT pid, usename, state, wait_event_type, wait_event, query_start, now()-query_start AS runtime, query
FROM pg_stat_activity WHERE state <> 'idle' ORDER BY runtime DESC;
```

### C. Deadlock resolution
```sql
-- Oracle: find the deadlocked session (auto-detected ORA-00060), then
ALTER SYSTEM KILL SESSION '<sid>,<serial#>' IMMEDIATE;
-- PostgreSQL
SELECT pid FROM pg_stat_activity WHERE datname='appdb' AND appname=<offender>; -- gather context first
SELECT pg_terminate_backend(<pid>); -- graceful cancel first: pg_cancel_backend(<pid>)
```
- Order: 1) **pg_cancel_backend** / `ALTER SYSTEM CANCEL SESSION` (cancels just the query, keeps the session) — do this FIRST; escalate to terminate only if the session refuses; for Oracle KILL IMMEDIATE is the standard second step.
- **Before killing:** note `sql_id/query`, wait state, affected transaction (don't drop a payment batch mid-transaction without business knowledge).

### D. Safe kill + slow query triage checklist (say this flow)
1. Capture first: `sql_id`/`query`, wait event, run-time, blocking chain screenshot.
2. Cancel (not kill if possible) → observe log/messages; if business-impacting, confirm with lead that killing won't corrupt logic.
3. Identify the actual problem query via statistics views (Oracle `v$sqlstats`, PG `pg_stat_statements`), sort by total_time or **per-exec avg**.
4. For the top offender: run `EXPLAIN (ANALYZE, BUFFERS)` on the plan; look for: full scans, wrong join method, missing index, high rows-read vs rows-returned ratio (a great indicator of a bad index — find it via index on the join column).
5. Fix + verify: add index → re-run EXPLAIN, watch plan change; test in staging against a copy; deploy index as an online operations (`CREATE INDEX ... ONLINE` Oracle / `CREATE INDEX CONCURRENTLY` PG) to not block DML.
6. Prevent: query-to-index ownership in code review: every NEW query ships with its EXPLAIN PLAN in PR description. **Banking proud-line:** *"I treat a missing index on a high-frequency table like a P3 defect — measurable and fixable."*

---

## 5. Communication Templates

### 5.1 Generic "incident update" (chat/email)
```
[SEV2] <Product> — <short title>
Impact: <what customers/branch see, scale, money-flow affected — write in business language>
Started: <time> | Detected by: monitoring / customer
Current status: <mitigation started / mitigation applied / under root-cause investigation>
Action taken so far: <rollback? pod restart? workaround?>
Next update: <time, ≤30 min>
Contact: <your name/number> | Ticket: INC<xxxx>
```

### 5.2 RCA outline (after service restored)
```
[INC-xxxx] <Title>  |  Sev:  |  Owner:  |  Status date
1) Timeline (UTC)
   HH:MM alert raised → HH:MM triage → HH:MM mitigation → HH:MM resolved
2) Business impact (x customers/branches, money-at-risk, SLA breach?)
3) What happened (2–3 sentences, non-technical first)
4) Root Cause (chain of causes; no blame — process/code, not a person)
5) What went well / didn't
6) Corrective actions:
   a. Code fix: PR# | b. Monitoring: alert added | c. Runbook update: doc# | d. Change in process
7) Postmortem review date & attendees
```

---

## 6. 20 Flash-Interview Q&A (crisp model answers)

1. **"Tell me about a production issue you handled."** → *(Full STAR in Doc 00 §5-measured for this exact JD). Standard model:* "I had a Kafka consumer that lagged after an index miss — diagnosed with metrics then jstack, mitigation was scale-out, prevention was a composite index and a consumer-lag alert. I communicated hourly while working with the senior."

2. **"What is your incident-handling methodology?"** → "Confirm & classify → communicate early (even 'we're investigating') → stabilize (restart/rollback/feature-flag) → root-cause with evidence (logs, metrics, dumps) → permanent fix through change control → prevent with alerts/runbooks/tests."

3. **"When do you escalate?"** → Time-box it: "If I'm blocked past ~20 min, or the blast radius is Sev1 and beyond my authority, or it touches a domain I don't own (data, security, vendor), I escalate — with a status of 'what I tried, and what I need from the next person.'"

4. **"What would you NEVER do in production?"** → (a) run un-reviewed SQL/DML directly, (b) deploy without a change record or a rollback plan, (c) patch by blind restart and call it a "fix", (d) hide an incident or skip communication, (e) edit config/SQL manually in prod without backup/diff, (f) give up root-causing after a restart works.

5. **"Deploy on Friday?"** → "The best practice is scheduled, feature-flagged, low-risk changes per change-freeze calendar — for a banking system, that means release windows + approval, not a Friday evening free-for-all. If a business-critical fix CANNOT wait, I'd push for an emergency CAB and go canary-first."

6. **"Your fix didn't work — next steps?"** → "Stop compartmentalizing. Say 'mitigation attempt 1 failed at HH:MM' in the incident channel, re-run the evidence (logs/metrics changed?), reclassify (bigger Sev?), try plan B from the runbook, and escalate if two attempts fail. Never silently re-try in a web of unknown changes."

7. **"How do you debug a production-only issue you can't reproduce in dev?"** → "Correlation first (what changed, which records/users), then prod-safe observation: structured logs with a correlation id, metrics, jstack/jstat/JFR, DB-side data check — careful read-only SQL mirroring the prod data shape. Recreate the *condition* (data volume, concurrency, timezone), not necessarily the exact row."

8. **"How do you measure the impact of an incident?"** → "Users/systems affected + duration + business function (payments not running = money flow; report late = operational risk), plus SLA violation window. In banking I also state data-impact (was any record wrong or lost?)."

9. **"What's the difference between incident, problem and change?"** → "Incident = restore now (workaround OK); Problem = eliminate root cause (may take days); Change = controlled implementation of that fix. A Sev1 fix is usually reversible-with-postmortem so the process can be fast; a Problem's Fix goes through CAB."

10. **"What does MTTR mean to you?"** → "From detection to restoration — and I shorten it by improving detection (alerts), making mitigation boring (runbooks, feature flags, canary), and by clear comms so recovery isn't blocked by approval latency."

11. **"Your app is slow. First 3 things?"** → "1) Something changed? (deploy/config/data volume). 2) Where's the latency? (HTTP vs app-code vs DB vs downstream). 3) What does the evidence say? (latency percentiles, GC, thread dump, DB wait/slow log)."

12. **"How would you find a memory leak?"** → "Signal via `jstat -gcutil` sawtooth that doesn't return to the same floor, then heap dump with `jmap` + Eclipse MAT Leak Suspects, follow the dominator tree & GC-root path, and reproduce in a soak test to validate the fix."

13. **"What is your log hygiene in prod?"** → "Structured JSON with correlation IDs (txnId/customerId), ERROR means actionable, no PII/secrets, log volume awareness (sampling DEBUG in flows), and log retention/compliance settings per banking policy."

14. **"How do you handle a data-fix in prod tables?"** → "Backup affected rows first (`CREATE TABLE bak AS SELECT…`), get the list via a precise WHERE clause (window Test vs what should be), write the fix script with a count-assert, review, run as a standard change, verify with the same WHERE clause before/after, document in the ticket."

15. **"A business user says 'the system is slow'. Your first move?"** → "Ask when/where/what (branc? one report? whole app?), then blink-test what I can watch myself — app latency, DB wait. 'Slow' is a symptom; I need the boundary before I can act. On-call note: I can start diagnosis without waiting for the user's second reply."

16. **"How would you add monitoring to a service?"** → "Golden Signals (latency/error/traffic/saturation) + JVM + DB pool + Kafka lag, with alerts on SYMPTOMS (p99 > 2 s for 5 min, 5xx > 1%, consumer lag > 5 min) not micro causes, plus a business KPI dashboard (payment success rate per day)."

17. **"How do you test a prod-not-quite-fixed recurrence?"** → "Canary/feature-flag to a subset first; measure the same metric that alerted originally; ready-to-rollback within minutes; and I add an automated regression test for the exact edge so it can't silently return."

18. **"An urgent change is needed at 2 AM. What's the process?"** → "Verify impossibility of waiting until morning; get verbal emergency-CAB approval from Change Manager/on-call lead with two-person integrity (second pair reviews even the one-line SQL); document the change; smoke-test; prepare a rollback; then submit formal CAB retro-approval next morning."

19. **"How do you keep production credentials/logging safe?"** → "No plaintext secrets in code/YAML/logs — vault/KMS-managed + rotation; MDC placeholders not customer PII; access via least-privilege RBAC; audit-trail of who ran what in prod (four-eyes for DML)."

20. **"What makes a good RCA?"** → "Timeline with facts, business impact people actually care about, root cause chain (technical + process), corrective actions with owners + dates, and is blame-free. It should read in 5 minutes. A good RCA prevents the NEXT one — that's why I push alerts/runbooks out of it."

---

**Cross-refs:** 00 Overview · 01 Core Java · 02 Spring Boot/MVC · 03 SQL & PL/SQL · 04 React/Angular · 05 Resume Deep Dive · 06 Coding Dry Runs.
