# 10 — Deployment, Docker, Compose, Nginx (the whole production story)

This is the file to memorize before an ops-flavored interview. All content is real, from
`backend/Dockerfile`, `installer/package/compose/docker-compose.yml`, `deployment/nginx/
nginx.conf`, `.env.example`, and the compose file's inline comments (which document REAL bugs
that were hit — gold for war stories).

---

## 1. The stack (name every service and why it exists)

```yaml
name: ccrgate-ai                 # unique compose project → never collides with older stacks
services:
  ccrgate-postgres  (postgres:16-alpine)   volume pgdata, env from .env
  ccrgate-redis     (redis:7-alpine)       no persistence config change (defaults)
  ccrgate-ai        (sipl/ccrgate-ai)      REDIS_URL + cameras.yaml RO + evidence RW
  ccrgate-backend   (sipl/ccrgate-backend) every OCRGT_* env + 4 bind mounts
  ccrgate-frontend  (sipl/ccrgate-frontend) NEXT_PUBLIC_API_URL
  ccrgate-nginx     (nginx:1.25-alpine)    the ONLY service with host ports (443, 80)
volumes: pgdata
```

- Internal traffic is on the **compose network** (expose, not publish) — only nginx faces the
  host/lan. Quote the security posture: "The database and Redis are unreachable from the LAN;
  nginx is the single entry point."
- **`restart: unless-stopped`** on every service so a rebooted appliance self-heals (Windows
  host + Docker Desktop auto-start is the target machine; that's why uniqueness of the project
  name matters too).

---

## 2. Backend Dockerfile anatomy (recite the 5 ideas)

```dockerfile
FROM maven:3.9-eclipse-temurin-21 AS build
WORKDIR /src
COPY pom.xml + all 9 module/pom.xml          (1)
RUN mvn dependency:go-offline || true        (2)
COPY .../*.src                               (3) sources only later
RUN mvn package -DskipTests                  (4)
FROM eclipse-temurin:21-jre-alpine           (5)
RUN addgroup/adduser ocrgate && mkdir /app/data && chown
USER ocrgate
COPY --from=build target/ocrgate-app-*.jar app.jar
VOLUME ["/app/data"]
EXPOSE 8080
ENTRYPOINT ["java","-XX:MaxRAMPercentage=75","-jar","app.jar"]
```

Talking points, in order:

1. **Dependency layer caching**: copying only POMs and running `dependency:go-offline` first
   means the slow "download half of Maven Central" layer is reused until a POM actually
   changes — source edits rebuild in seconds.
2. **Multi-stage**: build keeps JDK+Maven (~800 MB); the runtime image ships just the JRE jar
   (alpine) — smaller attack surface, faster offline installs (FR-INS-02: images pre-built and
   shipped inside the installer package).
3. **Non-root**: `USER ocrgate` — an RCE in the app can't write outside its volumes.
4. **Memory**: `-XX:MaxRAMPercentage=75` container-aware heap bound — on a 4 GB allocation it
   uses ~3 GB max, leaves room for OS + Redis/postgres in separate containers (say: containers
   don't share the heap budget, so an explicit % beats absolute -Xmv boxes).
5. **`VOLUME /app/data`** for H2 dev files/generated data; prod data comes from bind mounts.

---

## 3. Environment matrix (the operational params)

| App concern | Env in compose | Spring property |
|---|---|---|
| DB dialect | `SPRING_PROFILES_ACTIVE: postgres` | activates the postgres profile doc |
| DB URL/creds | `POSTGRES_URL`, `POSTGRES_USER/PASSWORD` | spring.datasource.* |
| Redis host | `SPRING_DATA_REDIS_HOST: ccrgate-redis` | spring.data.redis.* |
| Stream ingest on | `OCRGATE_AI_REDIS_ENABLED: "true"` | `ocrgate.ai.redis.enabled` (gate on the @ConditionalOnProperty) |
| JWT secret | `OCRGT_JWT_SECRET` (64 chars by installer) | `ocrgate.jwt.secret` |
| AI HTTP probe | `OCRGT_AI_HTTP_URL: http://ccrgate-ai:8123` | `ocrgate.ai.http.base-url` |
| Filesystem roots | `OCRGATE_PATHS_EVIDENCE/EXPORT/LICENCE_ROOT` | ocrgate.paths.* |
| Camera YAML | `OCRGATE_CAMERAS_YAML_PATH: /app/cameras.yaml` | regenerates on every camera change |

**The war story built into the compose file:** initial deploys log-spammed *"Unable to connect
to Redis"* because `ocrgate.ai.redis.enabled=true` turned the poller on while
`spring.data.redis` still defaulted to `localhost:6379` — inside the backend container. Fix:
point `SPRING_DATA_REDIS_HOST` at the compose service name. Quote it: "an enabled feature with
an unwired connection fails permissively (log warn every cycle) — but the real bug was config:
enabled and connected are two different settings."

---

## 4. nginx reverse proxy (the TLS edge)

- TLS terminated at nginx (`listen 443 ssl`, certs bind-mounted `:ro`), HTTP 80 → 301 redirect.
- **`/`** → `frontend` (Next standalone).
- **`/api/`** → `backend` with `X-Forwarded-Proto/For`, `client_max_body_size 900m` matching the
  backend multipart cap, **`proxy_request_buffering off`** (streams the upload through instead
  of spooling to disk), `proxy_read_timeout 1800s` (a busy AI host 504'd at the default 60 s —
  real comment in the file).
- **`/ws/`** → `backend` with `proxy_http_version 1.1` + `Upgrade/Connection: $connection_upgrade`
  (map at the top of the file — quote it: "connection upgrade via map keeps the raw keepalive
  from closing a live STOMP socket"), read timeout **3600 s**.
- `/api/v1/evidence/` → backend (file paths stored in DB resolve on the backend's bind mount).
- Upstreams are **service names** (`ccrgate-backend:8080`) — Docker DNS, no external discovery
  needed; that's deployment-detected service discovery (compose networks) vs Consul/ETCD in
  bigger shops — a good "explain service discovery" pivot.

---

## 5. Secrets & config discipline

- `.env` (generated by installer, per-site) holds `POSTGRES_USER/PASSWORD`,
  `OCRGT_JWT_SECRET` (64 chars), `VERSION`, camera/licence roots. The repo contains only
  `.env.example` with `change-me` values.
- Images: `sipl/ccrgate-backend:${VERSION}` — deploy = bump VERSION + `docker compose up -d`
  (pull strategy: the installer either ships the tar or pulls).
- Windows appliance realities the config shows: path roots under `C:\ProgramData\SIPL\CCRGate`,
  admin-only ACL on the licence master dir, camera YAML staged by install.ps1 on first boot and
  editable by the operator.

---

## 6. Observability / health (name what exists today + what you'd add)

- Exists: `GET /api/v1/system/version` (permitAll, the installer's "is it up" check), Spring's
  started-up log lines, Redis poller warn logs, audit_logs table for user actions.
- Absent but easy to name as next steps: actuator `/actuator/health` (liveness/readiness with
  rebuilt readiness probes), Prometheus metrics endpoint, log shipping (currently file/journal),
  `X-Request-Id` propagation from nginx into the app + Spring Cloud Sleuth-like MDC — say them
  as a coherent "phase-2 observability" plan (matches the Frontend module's StatusFooter page).

---

## 7. Backup/restore (the ops half-question that trips candidates)

- `deployment/scripts/backup.sh` — pg_dump based backup of `ocrgate` DB; licence masters live in
  a separate host dir (`OCRGT_DATA_DIR/licence`) so they survive a DB wipe/uninstall
  (documented in compose: "masters survive DB wipes/uninstall").
- Restore = restore DB + re-point evidence/export bind mounts; no image state lives in volumes.

---

## 8. Deployment rapid-fire

| Q | A |
|---|---|
| Why not `restart: always`? | `unless-stopped` respects an intentional `docker stop` (no boot loop after ops stop) |
| How to scale the backend horizontally? | Add a second `replica` behind nginx upstreams (or multiple upstream entries); switch the simple STOMP broker → external relay + ShedLock for @Scheduled + distinct stream CONSUMER ids — list all three or they'll probe the socket overlap |
| Where does config versioning live? | The `VERSION` env + the VERSION file in the repo; images are immutable artefacts |
| Image build order in CI? | backend.jar multi-stage → frontend standalone → installer packager (compose + nginx + ps1) → offline bundle |
| What is `expose` vs `ports`? | expose = network-internal visibility; ports = host binding — only nginx binds |
| How do you ship an offline install? | Volumes + image tars pre-staged by install.ps1; compose runs with `--env-file .env -f compose\docker-compose.yml up -d` |
| What logs would you check first on a 500? | backend container logs (ApiExceptionHandler logged with stack), then nginx access log (upstream), then postgres logs |
| How would you canary in this stack? | tag-pinned images per service (PROD/STAGING composes) — not true canary; would need a second upstream + weighted split |
| Why Windows containers are absent? | Linux containers on Docker Desktop with the WSL backend; only paths/volumes touch the Windows host |
