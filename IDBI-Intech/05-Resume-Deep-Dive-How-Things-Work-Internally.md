# 05 · Resume Deep-Dive — How Everything on THIS Resume Works Internally

> **File purpose:** Your resume (`AjitYadav_27102026_Resume.pdf`) is your *own ground truth* — the interviewer will attack every line of it. This file decodes each line into "what they'll ask", "how the thing actually works internally", and "the narrative you must be able to narrate without notes."

---

## 0. Resume ↔ JD Alignment Table (memorize this mapping)

| JD Requirement | Your Resume Evidence | Your One-Line Bridge at Interview |
|---|---|---|
| Core Java (Java 8+) | Java 17/21, Spring Boot, multi-threading | "I work on modern Java; I also know exactly what Java 8 introduced because those features are the foundation — streams, lambdas, Optionals are in my daily code." |
| Spring Boot, Spring MVC | Spring Boot/Node.js backends, REST APIs | "I own REST features end-to-end in Spring Boot — controller → service → JPA → DB." |
| SQL & PL/SQL | Complex SQL + optimization, PostgreSQL/Oracle/MySQL, multi-tenant schemas | "Complex joins, window functions, EXPLAIN-plan-driven optimization across 3 databases." |
| React/Angular exposure | React, TypeScript, Redux (React project work) | "React + TypeScript + Redux in production projects; Angular I understand conceptually and can pick up fast — plus my TS experience is a direct bridge." |
| Application Development | End-to-end ownership in Agile/Scrum | "I own stories from clarification → code → test → deploy." |
| Customization | Feature ownership, API changes documented | "I've built config-driven, multi-tenant features — customization is what multi-tenancy is." |
| Production Support | Troubleshooting cross-service issues, debugging, root-cause communication | "I've debugged across API + DB + frontend and written the root-cause notes." |

**Three gaps to pre-plan honesty answers for:**

1. **Java 21 vs JD's "Java 8":** Don't oversell 21; don't undersell 8. Say: *"Java 8's core introduces (lambdas, functional interfaces, Stream API, Optional, new Date-Time API, default methods, CompletableFuture, method references) — I use those daily. The syntax is the same. 11/17/21 added ergonomics (var), records, sealed classes, pattern matching, virtual threads — the everyday working set is the same."*
2. **No explicit PL/SQL on resume (JD explicitly lists it):** Frame: *"I've written imperative DB logic — procedures/functions in Postgres and Oracle-compatible exposures, triggers, cursors, bulk operations. PL/SQL's specific blocks I've practiced and can be productive in quickly, since SQL + procedure-building is the same muscle."* (Revise `03-SQL-and-PLSQL.md` Part C before the interview.)
3. **No Angular, JD says React OR Angular:** You satisfy "or". But prepare the 30-second crash-course answer: *"I haven't shipped production Angular, but I understand it's TypeScript-based, component + modules with a DI container, RxJS observables for async, and template binding vs JSX. From TS+React experience the ramp is contexts I already know — components, props vs state → @Input/@Output, useEffect ↔ lifecycle hooks, Redux ↔ NgRx/services. I'm confident within a sprint."*

---

## 1. "I developed/maintained/supported REST APIs and web applications"

This is your headline. The interviewer will say: **"Walk me through what happens when a request hits your API."** You must narrate it like a story, in layers.

### 🔧 Internal flow you must narrate (Spring Boot REST request journey)

```
HTTP Request (JSON)
  → Tomcat/Netty embedded server (accept, parse HTTP, create Request/Response objects)
    → Filter chain (servlet-level) — e.g. CORS filter, JWT "OncePerRequestFilter"
      → DispatcherServlet (Front Controller)
        → HandlerMapping — finds which @RequestMapping method matches URL + method + headers
        → HandlerAdapter
          → Interceptor.preHandle()
          → ArgumentResolver: @RequestBody → HttpMessageConverter (Jackson: JSON → DTO object)
            (also reads @RequestParam, @PathVariable, headers)
          → Your Controller method → returns DTO
        → if @RestController: HttpMessageConverter serializes back (Jackson DTO → JSON)
          (if not: goes to ViewResolver → JSP/Thymeleaf)
        → Interceptor.postHandle()
      → Exception path: thrown anywhere → @ControllerAdvice @ExceptionHandler → error response
    → Filter chain back (logging, timing)
  → Tomcat writes HTTP response
```

**Say this**: "My controllers stay thin — validate + delegate; business logic lives in the service; @Transactional boundaries live at service level; DTOs define the API contract, entities never leak to the API."

### ⚡ Follow-up traps they'll fire at you

| Trap question | The crux of your answer |
|---|---|
| "Why DTOs and not expose entities?" | Isolation of contract from persistence (no lazy-loading serialization explosions), versioning the API safely, explicit contracts, security (don't leak internal columns). |
| "Jackson choked on lazy proxy — why?" | Entity graph serialized → Hibernate proxy → Jackson can't resolve; fix with DTO mapping. This is exactly why layer separation exists. |
| "Where does validation happen?" | Bean Validation (@Valid → MethodArgumentNotValidException → advice), then business validation in service, then DB constraints as the final safety net. |
| "How do you version an API without breaking clients?" | URL versioning (/v2), additive-by-default changes, deprecation window — this maps directly to the JD bullet "application customization and enhancements." |
| "What is Jackson doing, really?" | Reflection-based serialization: reads getters/getFields of DTO ↔ JSON keys; polymorphism needs type info (`@JsonTypeInfo`) or it types things as the base class — related bugs I've seen. |

---

## 2. "Spring Boot" — what's actually going on under `@SpringBootApplication`

### 🔧 Internals (say each of these out loud in the interview)

- `@SpringBootApplication` = `@SpringBootConfiguration` + `@ComponentScan` + `@EnableAutoConfiguration`.
- `@EnableAutoConfiguration` pulls candidate auto-configurations; each one is guarded by conditions: `@ConditionalOnClass` (classpath has it), `@ConditionalOnMissingBean` (you didn't define one), `@ConditionalOnProperty` (property flag). That's why **adding `spring-boot-starter-data-jpa` auto-creates DataSource + EntityManagerFactory + repositories** — conditions on the classpath are met and you haven't overridden them.
- Config discovered via `META-INF/spring/org.springframework.boot.autoconfigure.AutoConfiguration.imports` (Boot 2.7+/3.x; older = `spring.factories`).
- **Embedded Tomcat** = a jar dependency (`spring-boot-starter-web`) started inside `main()` (`SpringApplication.run` → context refresh → `Tomcat` bean starts listening on `server.port`). War-free deployment; container image = `java -jar`.
- Property precedence (high → low): **CLI args → profile-specific YAML → application.yml → env vars** — interviewers love asking "how do you override port in prod without touching code?" (env var `SERVER_PORT`, CLI `--server.port=...`).

### ⚡ Follow-up traps

| Trap | Crux |
|---|---|
| "Your bean isn't being created — dead-end or explainable?" | Wrong package outside `@SpringBootApplication`'s scan root; missing @Component annotation; it's an interface needing impl + @Component; @Configuration missing proxyBeanMethods vs static @Bean methods. |
| "Spring vs Spring Boot — in one line?" | Spring = DI container + MVC; Boot = opinionated auto-configuration + starters + embedded server + production features (Actuator, externalized config). |
| "Circular dependency error — how would you fix?" | Restructure the design (extract shared logic into a third bean) > `@Lazy` on one side > setter injection (last resort). |
| "How would you customize auto-config behavior?" | Define your own bean (auto-config backs off via `@ConditionalOnMissingBean`) or exclude via `spring.autoconfigure.exclude`. This maps DIRECTLY to JD "application customization." |

---

## 3. "Hibernate/JPA" — what actually happens inside

### 🔧 The core internal machine (narrate in this order)

1. **Session / EntityManager ↔ Persistence Context** — a first-level cache: `Map<entity-id, entity>`. `find()` hits the map BEFORE the DB. `persist()` doesn't (necessarily) fire INSERT immediately — it queues.
2. **Entity lifecycle states**: `transient` (new) → `persist()` → `managed/persistent` → `detach()`/session close → `detached` → `merge()` → managed again; `remove()` → removed.
3. **Dirty checking**: at commit (flush), Hibernate compares each managed entity against its load-time snapshot; dirty ones get `UPDATE` in order. **This is why setting a field on a managed entity is enough — no save() call needed.** (Great interview flex.)
4. **Flush timing**: `commit()` of the transaction (default for `@Transactional`), `flush()`, and before some queries (JPQL flush mode AUTO, so queries see pending changes).
5. **Transaction flow with `@Transactional`**: proxy intercepts → `getTransaction().begin()` → binds EntityManager (via TransactionSynchronizationManager thread-local) → method runs → no exception → **commit** (flush + SQL) → `RuntimeException`/Error → rollback → checked exceptions → still COMMIT (unless you set `rollbackFor`) → **this is a top-trap: `@Transactional(rollbackFor = Exception.class)`**.

### ⚡ Follow-up traps

| Trap | Crux |
|---|---|
| "What is N+1? Have you fixed it?" (they WILL ask this from your optimization claim) | 1 query brings N rows; iterating a lazy collection triggers 1 extra query per row. Fixes: `JOIN FETCH` / `@EntityGraph` / `@BatchSize` on the association / DTO projection query. I've done this in my ticket ERP for loading tickets+parts. |
| "findById vs getReferenceById?" | findById = immediate SELECT; getReference = returns an uninitialized proxy, lazy — no DB round-trip until field access (great when you only set a FK). |
| "Self-invoking @Transactional method — works?" | No — the proxy is bypassed when calling `this.method()` from inside the same bean, so the transaction never begins. Move to another bean or self-injection proxying. |
| "Why is lazy-loading outside the session the famous `LazyInitializationException`?" | Persistence context closed → collection/proxy not initialized. Fix: same-transaction service method, JOIN FETCH, DTO projection. |
| "Store time correctly" | `TIMESTAMP WITH TIME ZONE` for audit fields; don't store local-time strings. |
| "First-level vs second-level cache?" | L1 = per-session persistence context (always on); L2 = session-factory-wide (configurable, Redis/other providers), enabled per entity/entity-group; great for read-mostly reference data. |

---

## 4. "Complex SQL + optimization (PostgreSQL/Oracle/MySQL) & multi-tenant schemas"

### 🔧 What SQL optimization actually means (the story you tell)

1. **Noticed slow report/list endpoint** (e.g., dashboard query with many JOIN + GROUP BY).
2. Reproduced locally with production-shaped data; **measured**: `EXPLAIN (ANALYZE)` on PostgreSQL / `EXPLAIN PLAN FOR` + `DBMS_XPLAN.DISPLAY` on Oracle.
3. **Diagnosis heuristics** I name at will: full table scan on a large table where an index should apply; function on the indexed column killing the index (`UPPER(email)` → fix: functional index or store normalized); `SELECT *` dragging wide rows; N+1 from app-side; scale-destroying correlated subquery → rewrite with `JOIN` or window function; missing composite index for `WHERE tenant_id = ? AND created_at >= ?`; pagination with `OFFSET` deep paging → keyset pagination (`WHERE id > :last ORDER BY id LIMIT :n`).
4. **Fix** → re-measured (rows, cost, time) → committed + added the query to a regression test loop.
5. Name command: **`pg_stat_statements`** (Postgres slow-query view) / Oracle `V$SQL`-aware ASH views.

### 🔧 Multi-tenant data model (your Ticket ERP claim) — know the three variants cold

| Pattern | How | When right | Risk |
|---|---|---|---|
| **Shared schema, tenant_id column** | Every row tagged; ALL queries filtered; DB-level enforced via Row-Level Security (Postgres policy / Oracle VPD) or app-layer filter (Hibernate 6 `@TenantId` / `@Filter`) | SaaS at scale, cheap, one deploy | Loud query-filter discipline bug 🔫 — leak one tenant's data and it's P0 |
| **Schema-per-tenant** | Same tables, N schemas; connection picks schema via search_path (PG) / session schema (Oracle) | Strict isolation + easy per-tenant backup | Migration fan-out across N schemas |
| **Database-per-tenant** | Separate DB per customer | Regulated/enterprise/one-big-whale | Cost + ops sprawl |

**You likely did a hybrid** (shared schema + `tenant_id` + roles/permissions model). Say you did that and explain: tenant tagging + row-level isolation + composite indexes on `(tenant_id, entity_pk or status or created_at)` + request-scoped tenant resolution (` tenant → SecurityContext/request header` → set filter).

### ⚡ Follow-up traps

- "Show the query that got fastest and the numbers." Prepare ONE real example with rough numbers ("~2.4s → ~180ms after composite index + removing a correlated subquery").
- "WHERE vs HAVING decided anything for you?" — HAVING is for aggregates after GROUP BY — but can be melted into WHERE when not aggregate (perf win).
- "UNION vs UNION ALL gap-perf." — UNION deduplicates via a sort/distinct — expensive at scale; UNION ALL when no dupes possible.
- "What's an isolation issue you've seen?" — e.g., reporting query reading uncommitted → fixed via READ COMMITTED default +  `SELECT ... FOR UPDATE` for accuracy on write paths.

---

## 5. "JWT-based authentication" — narrate the machine

### 🔧 Full flow (draw this in the interview if allowed)

**Login:**
```
POST /auth/login {user, pass}
  → load user, BCrypt.matches(password, storedHash)
  → mint access token (HS256/RS256 signed; claims: sub, roles, tenantId, iat, exp ~15min)
  → mint refresh token (longer exp, stored/minimal state)
  ← {accessToken, refreshToken}
```
**Every request after:**
```
Authorization: Bearer <jwt>
  → OncePerRequestFilter (e.g., JwtAuthenticationFilter)
    → parse + verify signature & exp (crypto check, no session lookup)
    → build Authentication (authorities from roles claim)
    → SecurityContextHolder.setAuthentication(...)
  → Authorization rules evaluate (hasRole / @PreAuthorize)
```

### ⚡ Follow-up traps

| Trap | Crux |
|---|---|
| "JWT is stateless — how do you log a user out?" | Short-lived access + refresh-rotation; server-side denylist (Redis) or token versioning claim per user; explain trade-offs honestly. |
| "Where do you store it on the client — XSS/CSRF?" | localStorage = XSS-exposed; httpOnly cookie = CSRF surface; trade-off answer + short expiry + CSRF tokens for cookie mode + never storing it in `window` scope or URL. |
| "JWT vs session ID — why one over the other?" | Session = server-side lookup always; JWT = self-contained, scaled horizontally without shared storage, but revocation is harder. For banking apps, expect the interviewer to push "so which do you choose in a bank?" — honest answer: often both (session/SAML/OAuth2 internally + JWT for the API). |
| "How is CORS involved?" | Preflight OPTIONS with `Access-Control-Allow-*` headers from the Spring CORS config; JWT headers in non-simple requests trigger preflight — a super-common client-integration bug. |

---

## 6. "WebSocket" — how it differs at the transport layer

- WebSocket starts as **HTTP Upgrade** handshake (`Upgrade: websocket` → `101 Switching Protocols`) → then a **persistent, full-duplex TCP** channel — same connection, both directions, no per-message HTTP overhead.
- Spring: `@EnableWebSocket` + WebSocketHandler; or **STOMP** over WebSocket (message broker semantics: subscribe/publish to destinations like `/topic/updates`, `@MessageMapping` handlers).
- When I'd choose what: REST for request/response CRUD; **WebSocket for server-push / live dashboards (my RealTime Analytics monitoring!), SSE for one-way server→client streams, long-polling as legacy fallback.**
- Production annoying basics: proxies/load balancers must pass Upgrade; reconnect with backoff on drop; auth token on connect (WebSocket can't set per-message headers).

---

## 7. "Event-driven data pipelines with Apache Kafka" — narrate like an architect

### 🔧 Internal model to be able to explain

- **Topic = named stream; partition = ordered immutable append-only log** → offset 0,1,2…
- **Producer**: choose partition by `hash(key) % partitions` (or round-robin/sticky batching) → **same key always lands in the same partition → per-key ordering guaranteed.** (Your bank-like use: `customerId` as key → per-customer order preserved.)
- **Consumer group**: partitions are divided among members of one group; **one partition → only one consumer within a group** (scale-out ceiling = partition count). Rebalance when membership changes (the rebalance/regroup story).
- **Offset = consumer's cursor.** Delivery semantics: at-least-once (commit after processing — may reprocess), at-most-once (commit early — may lose), exactly-once (idempotent producers + transactions; or make the consumer idempotent — the practical stance).
- **Reliability plumbing you can quote**: `acks=all` + `min.insync.replicas≥2` for durability; **DLQ (dead-letter topic)** for poison messages; **retry topic with backoff**; consumer lag = odometer of "we're falling behind" (dashboarded).

### 🔧 My pipeline narrative (fill from real project)

> "Upstream systems (CRM/ERP/TMS/DMS writes) → producers emit domain events keyed by entity id → Kafka topic (N partitions) → downstream consumers transform → sink to analytics store / notify other services → monitoring via consumer lag + DLQ alert."
> Then the honest deep story: *"Our interesting design decision was [idempotent consumer + DLQ + retention policy] because events can duplicate after consumer restart. We designed consumers to be safe on re-delivery."*

### ⚡ Follow-up traps

| Trap | Crux |
|---|---|
| "Kafka vs RabbitMQ?" | Kafka = distributed log, replay/history, high throughput, consumer-pull; Rabbit = broker queues, routing, ACK/delete semantics. |
| "What happens when a consumer dies?" | Group rebalance reassigns partitions; offset committed → resume. If never committed → old offset processed again (duplicates!) → consumer idempotency. |
| "How does Kafka 'not lose' messages?" | Replication factor + ISR + producer acks=all + min.insync replicas + retention. |
| "Backpressure — consumers keep up how?" | Scale consumers up to partition count; batch; async processing; or more partitions. Consumer lag alerts. |
| "Order 100% guaranteed?" | Only within a partition (and only if single-key + retries with idempotent producer; `enable.idempotence=true`). Global order = one partition = one consumer = no scale. |

---

## 8. "Scheduler-based orchestration" — the honest gotchas

- Spring: `@EnableScheduling`, `@Scheduled(cron="...")`.
- **Default scheduler = single-threaded** — a long job blocks all other `@Scheduled` jobs (configure `TaskScheduler` pool via `spring.task.scheduling.pool.size`).
- On **multiple app instances**, every instance fires the job → duplicates. Fixes: ** ShedLock-style DB/Redis lock + lease, or partition work by instance, or centralize in a dedicated orchestration service / Quartz clustered mode.**
- Job idempotency: keys like `runId + rowId` upsert (MERGE) by unique constraint → re-runs harmless. This is **exactly** the statement interviewers want from your Kafka + scheduler + duplicate-avoidance design.

---

## 9. "Third-party / enterprise system integration" — the integration engineering bullet

Interviewers probe: "how do you call a flaky partner system reliably?" Your answer:

1. **Timeouts set explicitly** (connect + read) — default infinite is how incidents start.
2. **Retry only on idempotent verbs/operations** + **exponential backoff + jitter**; retry budget/circuit-breaker on repeated failure.
3. **Idempotency keys** for non-idempotent ops (POST payment) → partner can dedupe safely on replay.
4. **Contract-first**: agreed schema + version; treat *their* payload as hostile input (defensive mapping; map unknown values to 'OTHER' slots).
5. **Bulkheads**: partner slowness must not exhaust my Tomcat/DB pool (timeouts + pool isolation — this connects directly to `07-Production-Support` HikariPool exhaustion scenario).
6. **Observability**: correlation id propagated both directions (trace id into partner headers so their ticket references ours).

Node.js interop narrative (GAOTek line): async patterns = Promises/`async/await`, non-blocking I/O event loop, concurrency-friendly; while CPU-heavy work goes to worker threads — one honest sentence covers this.

---

## 10. "Docker, Kubernetes, Git-based CI/CD (GitHub Actions, Harness)"

### 🔧 Docker internals (say these)
- Image = stack of read-only layers (each Dockerfile instruction ≈ a layer), container = those + a thin writable layer; layer caching is why you **copy `pom.xml` + resolve + compile in separate steps** (dependency layer cached while source changes).
- Multi-stage build: stage 1 (Maven/JDK) compiles → stage 2 copies only the jar into a slim JRE image (small, fewer CVEs).
- ENTRYPOINT vs CMD: ENTRYPOINT = the binary; CMD = default args (limber for `kubectl exec ... -- args` overrides).

### 🔧 Kubernetes: narrate `kubectl apply`, then `kubectl rollout`

```
kubectl apply -f deploy.yaml
  → kubectl → kube-apiserver (validation, auth)
    → etcd stores desired state
      → Deployment controller notices desired≠actual → creates new ReplicaSet pods
        → scheduler assigns nodes by resources/affinity
          → kubelet on node pulls image (imagePullSecrets) → container runtime starts it
            → probes: startup/readiness/liveness decide traffic + restarts
              → Service/ClusterIP + kube-dns route traffic
```
- **readiness vs liveness:** readiness gates traffic (pod not ready = pulled from Endpoints, not restarted); liveness = restart on deadlock. Probe failure looping is a classic "why is my app restarting" story. Graceful shutdown: `preStop` + enabled `server.shutdown=graceful` so in-flight requests finish.

### 🔧 CI/CD flow I can narrate
```
git push → branch/PR CI: compile → unit tests (JUnit) → coverage gate → lint/Scan
  → merge to main → CD: build image → push registry (tag = build id/commit SHA)
    → deploy dev environment → smoke tests → (manual/approval gate) → prod deploy (Harness)
      → post-deploy verification: /health, business metric check, rollback on failure
```
- Git hygiene I can claim truthfully: feature branches, small PRs reviewed by code review, conventional commits, trunk/protected main, tagging releases.

---

## 11. "Redis caching + ElasticSearch" (don't oversell; one shared internal story each)

- **Redis in cache-aside**: read → cache first; miss → DB → populate with TTL. Writes: **update DB → invalidate/update cache** (delete-not-write-both trade-off: invalidation is simpler & safer vs UPSERT-keeping-hot).
- Name the classic: **cache stampede** (thundering herd) — many threads miss + hit DB at once → mitigation: single-flight mutex/probabilistic early refresh; and preventing the "depends if key expires at same time" issue with jittered TTL.
- **ElasticSearch internals with honesty:** inverted index: on ingest, text → analyzer (tokenizer + lowercase/stop/filter) → postings: term → doc id list → query `match` (analyzed, relevance-scored) vs `term` (exact); near-real-time via in-memory segments + refresh; index ≠ relational joins (denormalized/grouted documents).

---

## 12. Projects — the "own your own story" kit

> Use this pattern every time: **Pitch (30 sec) → Architecture (1 min, draw if possible) → 2 hard things + how I solved → what I'd do differently.**

### 🎫 Ticket Management ERP (SaaS — multi-tenant, RBAC)

- **Pitch:** "A SaaS-style ticketing ERP: multiple tenant companies share one deployment; RBAC decides who in each tenant sees/edits what; typed REST API + React frontend, optimized relational schema."
- **Hard things I claim:** (1) tenant isolation enforcement at every layer (request → tenant context → Hibernate filter/`@TenantId` → row-level policy backup), (2) RBAC: roles → permissions mapping enforced at API + hide UI by same permissions (defense-in-depth: UI hiding is NOT security, server is), (3) pagination + filtered index schema.
- **Likely questions:** schemas for `Tenant / User / Role / Permission / Ticket` (user M:1 tenant, user M:N role, role M:N permission, ticket belongs to tenant + assigned user + status enum + audit fields) — see also `06-Coding-Questions` nested dry runs; "what stops tenant A reading tenant B?" (multiple layers), "how do you add a new tenant?" (insert banner + slug + default roles — config-driven onboarding).

### 📈 RealTime Analytics Platform

- **Pitch:** "Analytics backend over multiple real-time sources; Kafka carries events; consumers aggregate & serve live dashboards over WebSocket/REST; builds for correctness and reprocessing."
- **Internal explanations I get grilled on:** event ordering per key (partition hash), idempotent aggregation (re-derivable from source-of-truth or exactly-once design), late data windows handling, consumer lag observability, backpressure from slow dashboard DB.
- **Strong analogy to banking:** "This is structurally how a bank's fraud/monitoring pipeline works: card swipe events → Kafka → pattern-check consumers → alert dashboard. Same primitives — keying, ordering, idempotency, lag monitoring." This sentence impresses bank-IT interviewers.

### 🌳 ASCII Folder Tree Generator

- **Pitch:** "Small but end-to-end-owned full-stack utility; tree walking + pretty printing; recursion practice" — and it maps to classic algorithm questions (see recursion dry-runs in `06-Coding-Questions` — recursion call-stack trace of tree traversal, cycles/loop guard, sorting children before printing, Unicode box-drawing chars, depth limiting).
- **The trap they love:** "your folder tree hits a symlink loop — what breaks?" (infinite recursion → StackOverflowError; guard: visited-set / depth cap / on-disk cycle flag).

### 💼 GAOTek internship (Node.js + async edge cases)

- **Event loop narrative (1 min):** single JS thread runs the loop; non-blocking I/O off-thread (libuv thread pool + OS poll); callbacks/microtasks (promise `.then` → microtask queue processed after current macrotask) → `setTimeout(fn,0)` ≠ next line of code (macrotask vs microtask ordering); edge cases I handled = rejecting promises (unhandled rejections), race conditions on shared mutable state, stream backpressure.

---

## 13. Cross-cutting interview traps about your resume

| They may say | Your prepared, honest stance |
|---|---|
| "Only one year of experience." | "One year on the exact skills in this JD, doing the full cycle — develop, customize, debug, deploy, support. My surface area is wide because I owned end-to-end features, not tickets in one layer." |
| "Two jobs in 2 years (internship + job)?" | Internship ≠ job-hop; and my current role is a full ownership role — this opportunity is a domain + scale upgrade. Keep it neutral & short. |
| "You've done Node.js AND Java — which do you prefer?" | "Java's ecosystem is where I'm deepest — Spring, JPA, JVM tuning; Node was great for integration glue and async I/O; I'm happy being Java-first." |
| "AI-assisted tools — is that cheating?" | "It's the same as compilers/DRY — a productivity tool. I use it for test scaffolding and docs; correctness points remain mine, and I code-review everything AI writes like any junior's PR." |
| "Why banking/IDBI Intech?" | "Banking is where correctness, reliability, and production support are first-class — that's exactly the kind of work I've been practicing: reconciliation-style correctness, event pipelines, prod debugging. IDBI Intech lets me apply my stack to a domain with real stakes." |
| "What don't you know?" | Bullet honesty: deeper PL/SQL proprietary Oracle internals, Angular production, and I'd want to learn the specific bank product line here. Frame as concrete ramp-up plan, not weakness. |

---

## 14. Banking-domain 60-minute primer (so you can talk the house language)

- **CBS** = Core Banking Solution (the central system of accounts/branches). Banks implement/upgrade these — a real IDBI Intech-style core work area.
- **Payments rails (India):** UPI (24×7 instant, NPCI), IMPS, NEFT (batch-ish, near-real), RTGS (large value, real, high minimum), SWIFT (cross-border messaging), card networks (RuPay/Visa/MC), NACH/mandates.
- **Key artifacts:** IFSC (branch code for electronic payments, e.g., `IDIB000X...`), MICR (cheque clearing), UTR/RRN (transaction reference), customer id / CIF.
- **KYC / AML:** identity verification + transaction-monitoring rules; runs as periodic/batch + event-driven jobs.
- **EOD / batch jobs:** end-of-day interest accrual, statement generation, reconciliation — heavy PL/SQL + scheduler territory (ties to `03` + `07` files).
- **Reconciliation:** comparing our record vs channel/partner record — correction often via maker-checker (two-person rule) data fixes.
- **Regulatory reporting prompts:** IR/session logs, audit trails on critical changes — hence banker fluency with audit columns (`created_by/at`, `updated_by/at`) and history tables.

---

## 15. Golden 20 — questions they'll ask straight from THIS resume (anchor answers)

1. **"What's your role on the current project?"** → end-to-end feature ownership: clarification, code, tests, deploys, and prod support; plus cross-service debugging.
2. **"What stack exactly?"** → Java (17/21) + Spring Boot + Hibernate/JPA + PostgreSQL/Oracle/MySQL + React/TS/Redux + Kafka + Redis/ES + Docker/K8s + GitHub Actions/Harness.
3. **"Pick one feature: how did you take it from requirement to prod?"** → STAR: clarify with PO → API contract + DTO design → schema/indices → service wiring + @Transactional → JUnit + integration tests → pipeline → feature-flagged deploy → post-prod verification.
4. **"Hardest bug?"** → cross-service: one incident format — what users saw → what I isolated layer by layer → root cause → fix → prevention.
5. **"Why microservices/why not?"** → deploy & scale independence + failure isolation costs vs network/distributed-data complexity: match by team + domain, not fashion.
6. **"Your multi-tenant model — how did you isolate data?"** → three-pattern table from §4, name which one you shipped and why.
7. **"One SQL perf improvement, concretely."** → §4 story with numbers.
8. **"How did Kafka help?"** → decoupling + replay + scale; explain partitioning + consumer groups.
9. **"How is your auth done?"** → JWT filter-chain, refresh flow, role claims; the pitfall of logout/revocation.
10. **"WebSockets where?"** → live notification/monitoring push; handshake + STOMP-over-WS.
11. **"How did CI/CD change your team's release?"** → from manual/less frequent to safe, small, reversible changes; pipeline gates; rollback-on-failure.
12. **"Tell me you use Kubernetes — why not docker run?"** → self-healing, scaling, service discovery, probes, config/secrets, rolling deploys.
13. **"What did you automate with scripts/GenAI?"** → test generation scaffolds, doc stubs, log-triage helpers — with human review.
14. **"Code reviews — what do you actually look for now?"** → naming, boundaries, transactionality, test coverage of edge cases, no accidental tenant/data leaks, observability (logs+metrics).
15. **"What's the difference between testing you do vs QA does?"** → mine = unit/integration contract checks pre-merge; QA = E2E flows/regression/UAT; I avoid shifting duties, I shift feedback left.
16. **"How do you handle a production issue while busy?"** → severity first, stabilize, then root-cause; communicate every N minutes; never silent-fix (this maps to `07` TEMPLATES).
17. **"What's missing in your profile for THIS role?"** → PL/SQL depth at scale + Angular exposure + banking product internals; then the ramp plan.
18. **"Where do you want to be in 3 years?"** → backend expert → product-touching senior → mentoring; banking domain depth is the path I'm choosing deliberately.
19. **"Do you have questions for us?"** → use the Q-list in `00-...-Overview.md`.
20. **"Rate yourself 1–10 on Java/SQL."** → honest mid-anchored self-assessment with evidence of both strengths AND weaknesses ("7/10 Java — strong on collections/JVM spring internals, still fresh on heavy tuning at bank-scale loads; that's exactly what I want here").

---

## 16. Final self-check (can you do all of these without notes?)

- [ ] Narrate the full request journey: socket → Tomcat → filters → DispatcherServlet → controller → service → JPA → DB → back.
- [ ] Explain `@SpringBootApplication` + why adding a starter changes beans.
- [ ] Explain Hibernate's persistence context + dirty checking + why `save()` matters/not.
- [ ] Explain the multi-tenancy pattern you shipped and its backups.
- [ ] Narrate JWT flow + its logout problem.
- [ ] Explain Kafka: partitions, groups, offsets, at-least-once, DLQ.
- [ ] Explain Docker layers + what `kubectl apply` triggers.
- [ ] Present one SQL optimization story with numbers.
- [ ] Present two projects in Pitch → Architecture → Hard parts → Differently.
- [ ] Answer the three gap questions honestly (Java 8 vs 21 · PL/SQL · Angular).

If all boxes tick — you, not your resume, are the interview.
