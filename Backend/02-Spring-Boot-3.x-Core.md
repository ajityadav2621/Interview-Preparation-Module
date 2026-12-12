# 02 — Spring Boot 3.x Core (as used in the backend)

Version = **Spring Boot 3.4.5**, Jakarta namespace (`jakarta.persistence`), Spring Security 6
lambda DSL. This file covers the boot/DI/config decisions the interview will drill.

---

## 1. Dependency injection — constructor injection, always

Every service class in the project uses **constructor injection** (`AuthService(...)`,
`IngestService(...)`, `SecurityConfig(...)`):

- Makes fields `final` → immutable wiring, no reflection surprises.
- Enables a plain `new` in unit tests without Mockito reflection cookbooks.
- Fails fast at context startup if a mandatory bean is missing (NPE while running beats NPE on
  a request 3 days later, at 2 am, alone).

`@Autowired` on fields is absent from the codebase — say that; it's a quality signal.

---

## 2. The layered wiring (name the actual classes)

```
@RestController (web) ──▶ @Service (service) ──▶ repository interfaces (repository)
                                     │
                                     ├─▶ @Component RedisStreamIngest   (scheduled poller)
                                     ├─▶ @RespondTo security beans      (SecurityConfig beans)
                                     └─▶ @Configuration WebSocketConfig (realtime)
```

- Components discovered via `@SpringBootApplication`'s component scan from
  `io.sipl.ocrgate.app` (the `Application` class sits one level above all packages — scan picks
  everything under it).
- `DevSeedRunner` — a `CommandLineRunner`-style bean that seeds dev data; in prod the profile
  doesn't create seed rows.

---

## 3. Profiles — the postgres profile pattern

`application.yml` + a second document:

```yaml
spring:
  config:
    activate:
      on-profile: postgres
  datasource:
    url: ${POSTGRES_URL:jdbc:postgresql://localhost:5432/ocrgate}
```

- Default document points at **H2 in PostgreSQL mode** (`MODE=PostgreSQL`,
  `DATABASE_TO_LOWER=TRUE`, `CASE_INSENSITIVE_IDENTIFIERS`) → identical SQL/Flyway behavior on a
  laptop without Postgres.
- Production runs `SPRING_PROFILES_ACTIVE: postgres` (set in compose).
- Interview line: "Same migration scripts, same dialect on dev and prod because the dev H2 is
  already in PostgreSQL mode — we never fork SQL between profiles."

---

## 4. Typed configuration properties

- `JwtProperties` binds `ocrgate.jwt.*` (secret, issuer, access/refresh TTLs, refresh cookie
  name) — constructor-bound, validated at startup, typed.
- `AiHttpProperties` binds `ocrgate.ai.http.*` (base-url, health-timeout-ms).
- Env override chain (Spring externalized config): `application.yml` default →
  `SPRING_DATA_REDIS_HOST` env in compose overrides it.
- Config-property rules to recite: kebab-case in YAML maps to camelCase fields; secrets come
  from env, never from the repo (`ocr gate.jwt.secret: dev-only-…` is dev-profile only —
  installer generates the 64-char prod secret).

---

## 5. Conditional beans + ObjectProvider — the graceful-degradation pattern

Two idioms from `RedisStreamIngest` worth reciting (this is a strong talking point):

```java
@Component
@ConditionalOnProperty(name = "ocrgate.ai.redis.enabled", havingValue = "true", matchIfMissing = false)
public class RedisStreamIngest { ... }
```

- Bean **doesn't exist** in dev (flag off) — Spring context boots cleanly whether Redis is there
  or not. It's exactly the property the compose file flips (`OCRGATE_AI_REDIS_ENABLED: "true"`).
- Inside the bean it still guards with
  `ObjectProvider<StringRedisTemplate>/ObjectProvider<RedisConnectionFactory>` + `getIfAvailable()`
  → double defense (config flag AND missing bean/connection) so one absent dependency can't take
  the app down.

Interview phrasing: "Graceful degradation is a design decision baked into the wiring: the optional integration
is an optional bean, so the health of the REST API never depends on the health of Redis."

---

## 6. @Scheduled — the poller lifecycle

- `poll()` runs every 5 s with `fixedDelay` (period measured AFTER last run finishes → no overlap
  if a cycle is slow).
- Scheduling runs on Spring's single-thread scheduler by default → our poller + any other
  `@Scheduled` don't run concurrently; fine for a single-node appliance; scale out would need a
  scheduler lock (ShedLock) — that's the gap to name in "what would you improve".

---

## 7. Bean lifecycle quick-fire

- **`@PostConstruct`** — after DI, before first request (we'd hit it for cache warm-up).
- Bean initializers vs `@PostConstruct` — annotation is clearer; ordering with `@DependsOn`.
- **`@Lazy`** — delays instantiation (we don't need it; say that).
- Prototype scope + how a web layer would get it (injection resolution at lookup).

---

## 8. Boot startup flow ( draws the picture interviewers ask for )

1. `SpringApplication.run` → create context, find beans, DI, `@PostConstruct`
2. Hibernate `ddl-auto: none` → schema unchanged; **Flyway** validates + applies `db/migration`
   (`V1__baseline … V6__camera_rtsp_credentials`) in order; `baseline-on-migrate` handles pre-existing DBs.
3. `@EnableScheduling` starts the scheduler pool → `RedisStreamIngest.poll()` starts.
4. `spring-boot-maven-plugin` re-packages the boot **fat jar** (`ocrgate-app-*.jar`) → the
   Docker `ENTRYPOINT java -jar`.
5. Tomcat starts on `server.port=8080` (exposed in Dockerfile `EXPOSE 8080`).

---

## 9. Spring Boot rapid-fire

| Q | A |
|---|---|
| Starter vs dependency? | Curated dependency bundle; `spring-boot-starter-web` pulls MVC + Tomcat + Jackson |
| Fat jar internals? | BOOT-INF/classes + libs, launched via `JarLauncher` (only side effect: `Class-Path` names off) |
| application.yml vs .properties? | Same source; YAML supports profiles documents in one file (we use multi-doc) |
| How to disable a bean in a profile? | `@ConditionalOnProperty` (our Redis) or profile-scoped `@Bean` |
| @Value vs @ConfigurationProperties? | First is per-field glue; the latter is typed/validated/grouped (ours) |
| Startup failure: TypeNotPresentException for `RedisConnectionFactory` bean? | Optionals: `ObjectProvider` — Spring can inject absent beans safely |
| Open-In-View? | `false` in our config; keep lazy loading explicit (Flag we set ourselves, interviewers nod) |
| What's `baseline-on-migrate`? | Flyway stamps an existing non-empty DB as version 1 to legitimize further migration |
