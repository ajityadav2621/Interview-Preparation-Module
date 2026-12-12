# 08 — Multi-Module Maven Architecture (the layer rules)

9 modules, `io.sipl.ocrgate` group, parent `ocrgate-parent` (packaging `pom`, version 0.2.0,
`spring-boot-dependencies` BOM imported in `dependencyManagement`).

---

## 1. The module graph — dependencies only flow downward

```
                ┌────────────┐
                │   app      │ boot jar: Application, Flyway, DevSeedRunner (organizes runtime)
                └─────┬──────┘
                      │ wires everything
   ┌──────────────────┼────────────────────────────┐
   │                  │                            │
web (controllers)  service (use-cases)          realtime (STOMP config)
   │                  │        \                  │
   │                  │         \─ TxnBroadcaster (interface lives in service)
   │                  │
security  ────────────┤ (JwtService used by AuthService; filter on web chain)
   │                  │
repository  ──────── domain  ──────── common  (shared enums/ApiResponse, zero deps)
```

- **Rules**: `common` depends on nothing. `domain` depends on `common`.
  `repository` depends on `domain`. `security` depends on `common` (+ its JJWT libs).
  `service` depends on `domain/repository/security/common`. `web` depends on `service` +
  `security` + `common`. `integration` depends on `service`-level abstractions.
  `realtime` implements a `service` interface. `app` depends on everything but is the only
  module with the Jetty-managed `main`.
- Nothing imports upward: **the service layer never imports controllers**; websocket code never
  imports repositories; domain never imports Spring Data (`ocrgate-domain/pom.xml` pulls only
  `jackson-databind`; entities are plain JPA annotations — actually JPA annotations come from
  `spring-boot-starter-data-jpa` brought in as `provided` by the repository module, so the
  domain remains framework-light).

---

## 2. The parent POM practices (say these)

- **`<packaging>pom</packaging>`** parent holds only module order, shared properties, source
  encoding (UTF-8), plugin management (`maven-compiler-plugin 3.13.0`, surefire 3.2.5,
  `spring-boot-maven-plugin` for repackage).
- **BOM import**: `spring-boot-dependencies` inside `dependencyManagement` → all modules get
  compatible versions without repeating them; explicit versions live ONLY in the parent
  (`jjwt.version = 0.12.6`).
- **`<parameters>true</parameters>`** on the compiler → method param names preserved → Spring
  can resolve `@PathVariable` names without `-parameters` surprises.
- The final artefact is produced by `ocrgate-app` (the only `spring-boot-maven-plugin`
  `repackage` target) → one runnable jar: `ocrgate-app-*.jar`.

---

## 3. Why not a single module? (the architect-level answer)

1. **Enforced layering by the compiler.** package-private isn't portable across teams; Maven
   modules fail at build time when a `web` class tries to import a repository directly —
   the dependency tree IS the architecture diagram, CI-visible.
2. **Compile isolation** — change in `common` is 30 s of build; change in `service` doesn't
   demand re-compiling `security` consumers faster than full single-module builds.
3. **Library future** — `ocrgate-common` could be published as a shared contract jar
   (`Iso6346`, ApiResponse shapes) to other SIPL services, selecting only `common`.
4. **Test surface** — module tests run at layer scope (repository tests spin H2; service tests
   mock repositories; web tests use MockMvc) — clear boundaries = cheap tests.
5. **Trade-off (say it yourself before they ask)**: multi-module adds ceremony (pom per module,
   cross-module refactors touch more files); for a 6-person codebase it stays manageable. A
   single-module monolith with strong package discipline is equally valid early on — the
   deciding factor here was enforcing the service layer never reaches for controllers.

---

## 4. Layer rapid-fire

| Q | A |
|---|---|
| Circular dependency between modules? | Build fails: modules must form a DAG; the fix is extracting a shared interface into `common`/`domain` or inverting via a port |
| This is onion/hexagonal-lite? | Yes: domain-core dep-light, repositories/infra around it, web+realtime+integration as delivery adapters |
| Where would a Kafka consumer live? | a new module (e.g., `ocrgate-ingest`) implementing a `service` port — same pattern as `RedisStreamIngest`今天 |
| Test strategy per module? | unit at `service` (mocks), repository tests on H2 PG-mode, web layer via `@WebMvcTest` + mock services, one `app` smoke test for boot |
| Where do cross-cutting beans live? | `security` (filter chain), `web` (AiHttpClient/OpenAPI), `app` (schedulers enabled via `@EnableScheduling` in `RedisStreamIngest`) |
| Why `common` separate from `domain`? | `common` holds enums + envelope used by web + (possibly) other services; `domain` holds persistable entities with JPA annotations |
