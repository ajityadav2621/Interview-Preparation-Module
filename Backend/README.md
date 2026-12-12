# Backend — Java 21 + Spring Boot 3.4, Redis, Deployment (from the ccr-gate-ai project)

Interview notes for the **Java backend of the ccr-gate-ai project** (`backend/**`), including
Redis ingestion and the whole deployment story. The AI service itself is intentionally
**excluded** — we treat it as a black box that publishes events; that boundary is actually an
interview talking point.

## Stack actually used (memorise)

| Layer | Tech | Evidence in the repo |
|---|---|---|
| Language | **Java 21** | `<maven.compiler.release>21`, `eclipse-temurin:21-jre-alpine` |
| Framework | **Spring Boot 3.4.5** (parent BOM import) | `backend/pom.xml` |
| Packaging | **Multi-module Maven** (9 modules) | `ocrgate-*` folders |
| Web | Spring MVC + `@RestController`, `ApiExceptionHandler` | `ocrgate-web` |
| Security | Spring Security 6 (stateless), **JJWT 0.12.6**, BCrypt, TOTP | `ocrgate-security` |
| Persistence | **JPA/Hibernate**, `ddl-auto: none`, **Flyway** (V1..V6), | `ocrgate-app`, `ocrgate-repository` |
| Databases | **PostgreSQL 16** prod, **H2 in PostgreSQL mode** dev | `application.yml`, compose |
| Messaging | **Redis 7 Streams** with a consumer group (`gate.transactions`) | `RedisStreamIngest` |
| Realtime | **STOMP over SockJS** (`/ws`, simple broker `/topic`) | `WebSocketConfig` |
| Config | Profiles (`postgres`), typed `@ConfigurationProperties`, env vars | `JwtProperties`, `AiHttpProperties` |
| Deployment | Docker multi-stage build, **docker-compose**, **nginx TLS** reverse proxy, offline installer | `backend/Dockerfile`, `deployment/**`, `installer/**` |

## The 30-second architecture to quote

> PostgreSQL (JPA + Flyway) + Redis Streams ingest (ai-service → `gate.transactions` →
> consumer group → idempotent, transactional persist → alerts + WebSocket push) + REST API
> behind a stateless JWT filter, all wrapped in a 9-module Maven build shipped as a Docker
> image behind nginx TLS in a compose stack.

## Module map (the dependency story)

```
ocrgate-common      enums (Role, TransactionStatus…), ApiResponse/ApiError, Iso6346
ocrgate-domain      entities (GateTransaction, User, RefreshToken, Alert, Camera, Lane…)
ocrgate-repository  20+ Spring Data repositories
ocrgate-security    JwtService/JwtAuthFilter/SecurityConfig/Totp/PrincipalUser
ocrgate-service     AuthService, IngestService, RedisStreamIngest, Transaction/Alert/…
                    ExportService, PdfReceiptService, LicenceService, EvidenceStore
ocrgate-realtime    WebSocketConfig (STOMP/SockJS) + TxnBroadcaster/RealtimeGateway
ocrgate-integration WebhookDispatcher (outbound deliveries)
ocrgate-web         15 controllers + AiHttpClient (health probe, MJPEG proxy)
ocrgate-app         Application boot + Flyway migrations + DevSeedRunner → THE boot jar
```

## Files in this module (read in order)

1. **01-Java-21-Language.md** — records, sealed, pattern matching; Java 21 rapid Q&A
2. **02-Spring-Boot-3.x-Core.md** — DI, profiles, properties, conditional beans, ObjectProvider
3. **03-Security-JWT-Auth.md** — the whole auth chain, from login to filter restart
4. **04-REST-API-Design.md** — envelope, exception handler, versioning, multipart, downloads
5. **05-JPA-Flyway-Postgres.md** — entities, transactions, migrations, H2-for-dev trick
6. **06-Redis-Streams.md** — consumer group ingest + general Redis Q&A (the "and other things")
7. **07-WebSocket-STOMP.md** — server-side STOMP config and broadcast flow
8. **08-Layered-Multi-Module-Architecture.md** — why 9 modules, dependency rules
9. **09-Coding-Questions.md** — hands-on Java/Spring coding with dry runs
10. **10-Scenario-Based-Questions.md** — real bugs fixed in this repo (great war stories)
11. **11-Deployment-Docker-Nginx.md** — Dockerfile anatomy, compose stack, nginx, backup
12. **12-Project-Defense-Backend.md** — how to narrate the backend in the interview

## The 5 answers you must give cold

1. **"How do you guarantee no duplicate transactions?"** → idempotency by `transactionUuid`
   (unique check + DB unique index) at the top of a single `@Transactional` ingest (FR-ING-02).
2. **"Why Redis Streams and not Kafka?"** → durability + consumer groups + replay when the
   backend is down, single node appliance, no extra cluster to operate (compose runs one Redis).
3. **"Why is the access token short (15 min) and the refresh long (12 h)?"** → server-side state
   dissipation; refresh `jti` is stored in DB, revocable at logout (FR-SEC).
4. **"What happens when Redis/ai-service is down?"** → `RedisStreamIngest` logs "unavailable"
   every 5 s and keeps retrying; REST + frontend keep running — the poller is a
   `@ConditionalOnProperty` bean that degrades, not fails.
5. **"How is it deployed?"** → multi-stage Docker build (Maven deps cached in layer 1), non-root
   alpine JRE runtime, compose project `ccrgate-ai` (unique names so it never collides with an
   older ocrgate stack), nginx terminates TLS on 443 and proxies `/api/`, `/ws/`, `/`.
