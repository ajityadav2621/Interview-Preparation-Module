# 05 — JPA, Flyway, PostgreSQL (as used in the backend)

20 repositories in `ocrgate-repository`, 21 domain entities in `ocrgate-domain`, migrations
`V1__baseline … V6__camera_rtsp_credentials` in `ocrgate-app/src/main/resources/db/migration`.

---

## 1. The data model (learn the 12 big ones + a few support tables)

- **Core flow**: `gate_transactions` (uuid unique) → `transaction_containers` (by transaction,
  position) → `transaction_images`, `damage_findings`, `hazard_placards`, `holds`, `alerts`.
- **Org**: `sites`, `gates`, `lanes`, `cameras`, `model_versions`, `system_settings`.
- **Ops**: `users` (+ `refresh_tokens`, `password_reset_tokens`, MFA columns in V3,
  `user_menus` in V5), `audit_logs`, `export_jobs`, `video_jobs`, `integration_endpoints`,
  `integration_deliveries`.
- Composite-vs-flat decisions to quote: transaction header kept flat where retrieval is frequent
  (list pages read it directly) and children kept in normalized tables.

---

## 2. The H2-for-dev trick (unusual — ask for it in projects)

```yaml
url: jdbc:h2:file:./data/ocrgate; MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE;CASE_INSENSITIVE_IDENTIFIERS=TRUE
```

- H2 booted **in PostgreSQL compatibility mode** so dev runs without Postgres but the same SQL
  rules apply (lower-case identifiers, PG types).
- `--spring.profiles.active=postgres` (or `SPRING_PROFILES_ACTIVE=postgres` in compose) swaps
  datasource to `jdbc:postgresql://ccrgate-postgres:5432/ocrgate`.
- Flyway migrations are single-source-of-truth for BOTH — `ddl-auto: none` everywhere; Hibernate
  never mutates schema, so application boots are deterministic (no "small drift in staging" bugs).

---

## 3. Transactions where they matter

`IngestService.ingest()` is `@Transactional` — one ingest = one DB transaction across 5 saves
(transaction header, containers, images, placards, damage, alerts).

- **Atomicity**: half a transaction must never be visible; alert counts in the dashboard and
  detail rows must agree.
- **Idempotency inside the tx**: first statement checks `findByUuid(uuid)` and returns `false`
  if seen (a second stream delivery short-circuits inside the same later-arriving tx).
- **Isolation**: default READ COMMITTED; uniqueness is enforced by the DB (unique index on
  `uuid`), so two racing ingests can't both commit the same record — the catch-and-return-early
  only optimises the common double-delivery path.
- **Anti-pattern alert for interviews**: `@Transactional` self-invocation does NOT open a
  transaction when a method calls `this.otherMethod()` directly — Spring proxies only external
  calls. That's why `ingest()` is the entry, helpers like `createAlerts()`/`statusOf()` are
  internal calls that don't need their own boundary (they're inside the same proxy call).

---

## 4. Spring Data JPA — the pieces used

- Interface-only repositories: `findByUuid(UUID)`, plus derived queries for the list filters.
- **Derived-name queries** for simple cases; **`@Query`** with explicit JPQL/SQL for aggregates
  (dashboard); prefer SQL-side aggregation for reports (say it: the DB does the math).
- `orElseThrow()` patterns for 404s from the service layer.
- **`open-in-view: false`** — sessions don't leak into the view layer; collection fields are
  explicitly mapped to DTOs in the service. This kills the classic "LazyInitializationException
  at serialization time" bug.
- First-level cache: one EntityManager per transaction; second-level cache NOT enabled — Redis
  is used for the ingest stream, not for read caching in this app (be ready to defend that:
  "the appliance reads pages from DB with small row counts per gate; a cache would be a second
  truth source with a taller invalidation problem").

---

## 5. Flyway mechanics (the ops questions)

| Q | A |
|---|---|
| Which folder? | `classpath:db/migration` (in `ocrgate-app`, the boot module) |
| Naming? | `V{n}__description.sql`, single numbered command per release; V6 = camera RTSP credentials |
| `baseline-on-migrate`? | Applies V1 cleanly on a pre-existing DB stamped as baseline |
| Rollback? | Flyway Community doesn't roll back; add a compensating `V{n+1}` — same policy as the repo |
| Drift detection? | `validate`/`migrate` on boot; schema mismatch at startup = app fails to boot with a clean error (infra catches it) |
| Concurrent instances racing migrations? | Flyway locks the schema history table; only one instance migrates, others wait |

---

## 6. Persistence Q&A (fast)

**Entity vs DTO?** Entity = persistent identity with lifecycle; DTO = projection for a screen.
Never return an entity straight from a controller (lazy fields + schema coupling).

**Why `ddl-auto: none` in prod?** Schema changes are reviewable migrations, not side effects of
mapping changes — release is reproducible.

**N+1 query — how to avoid here?** List pages fetch the header; aggregates/questions answered by
SQL (`JOIN FETCH` when a bounded graph is needed, e.g., one transaction with its containers).
Dashboard KPIs are separate grouped queries, not lazy traversal.

**Bulk insert?** `saveAll` with batching (`hibernate.jdbc.batch_size=20` - not enabled here but a
known knob for large ingests; the stream poller caps at 20 records per cycle).

**Optimistic vs pessimistic locking?** `@Version` where users edit shared rows (settings, model
registry is a candidate); `SELECT ... FOR UPDATE` would be used for the export-job claim
pattern; in this build the ingest path avoids contention via unique-key semantics instead.

**Lazy collection pitfalls?** Session per request is off (`open-in-view: false`); every parent→
children navigation is explicitly fetched or mapped in service — nothing lazy survives into
Jackson.
