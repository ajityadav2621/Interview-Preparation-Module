# 09 — Backend Coding Questions (with dry runs)

Same format as the other folders: question → code (project-styled, Java 21 / Spring Boot 3.4) →
dry run → traps.

---

## Q1. Idempotent ingest (the project's core design — be able to write it)

```java
@Transactional
public boolean ingest(TransactionMessage msg) {
    if (!msg.isKnownSchema()) throw ApiException.badRequest("Unsupported schema version");
    UUID uuid = UUID.fromString(msg.getTransactionUuid());          // fail fast → 400
    if (txns.findByUuid(uuid).isPresent()) return false;            // duplicate → no-op
    GateTransaction txn = new GateTransaction();
    txn.setUuid(uuid);
    // ... map trucks/containers/images from msg ...
    txns.save(txn);
    // ... children saves ...
    broadcaster.broadcastNew(txn.getId());                          // after persistence
    return true;
}
```

**Dry run:** the AI service redelivers the same uuid after a backend restart → `findByUuid`
hits → return false → poller acks the record (no requeue storm). Crash between save and ack →
Redis redelivers → duplicate suppressed → exactly-once **effect** from at-least-once delivery.

**Traps:** uuid uniqueness enforced by DB index too (race window between check and commit is
covered), `@Transactional` present or the partial save becomes visible on later failure.

---

## Q2. Redis stream poll loop (with BUSYGROUP tolerance)

```java
@Scheduled(fixedDelay = 5000)
public void poll() {
    StringRedisTemplate redis = redisProvider.getIfAvailable();
    if (redis == null) return;                              // bean disabled in dev
    try { ensureGroup(redis, factory); }
    catch (Exception e) { log.warn("Redis ingest unavailable: {}", e.getMessage()); return; }
    List<MapRecord<String,Object,Object>> records = redis.opsForStream().read(
        Consumer.from(GROUP, CONSUMER), StreamReadOptions.empty().count(20),
        StreamOffset.create(STREAM, ReadOffset.lastConsumed()));
    for (var r : records) { handle(r); redis.opsForStream().acknowledge(STREAM, GROUP, r.getId()); }
}
private void ensureGroup(...) {
    try { factory.getConnection().close(); redis.opsForStream().createGroup(STREAM, ReadOffset.from("0"), GROUP); }
    catch (Exception e) { if (!isBusyGroup(e)) throw e; }   // BUSYGROUP = expected on reboot
    groupReady = true;                                       // volatile, skip next time
}
```

**Say:** "Read lastConsumed so idle polls return quickly (no spin when the stream is empty),
ack per record so a poison message can't pin the whole batch, and tolerate BUSYGROUP because a
reboot hits an existing group. `volatile` because @Scheduled can run on a different thread than
the boot thread that first called ensureGroup."

---

## Q3. JWT create + parse (HS256, JJWT 0.12 fluent API)

```java
public String createAccessToken(String username, Role role, Long siteId) {
    Instant now = Instant.now();
    return Jwts.builder()
        .issuer(props.getIssuer()).subject(username)
        .claim("role", role.name()).claim("siteId", siteId)
        .issuedAt(Date.from(now)).expiration(Date.from(now.plusSeconds(props.getAccessTtlSeconds())))
        .signWith(key).compact();
}
public PrincipalUser parseAccess(String token) {
    Claims c = Jwts.parser().verifyWith(key).requireIssuer(props.getIssuer())
                 .build().parseSignedClaims(token).getPayload();
    return new PrincipalUser(c.getSubject(), Role.valueOf(c.get("role", String.class)),
                             siteId(c));   // Number → longValue()
}
```

**Say:** "Signature verification, issuer check and expiry happen inside `parseSignedClaims` —
the method either gives me trusted claims or throws a `JwtException`; the filter translates a
throw into an unauthenticated request."

---

## Q4. Global exception handler → envelope

```java
@RestControllerAdvice
public class ApiExceptionHandler {
    @ExceptionHandler(ApiException.class)
    ResponseEntity<ApiResponse<Void>> handle(ApiException e) {
        return ResponseEntity.status(e.getStatus()).body(ApiResponse.fail(e.getMessage(), e.getStatus()));
    }
    @ExceptionHandler(Exception.class)
    ResponseEntity<ApiResponse<Void>> handleGeneric(Exception e) {
        log.error("Unhandled", e);                       // full stack: server logs only
        return ResponseEntity.internalServerError()
            .body(ApiResponse.fail("Internal error", 500));
    }
}
```

**Traps to name:** don't leak SQL/stack to the client; don't swallow 401 (let the security chain
produce it); return the same envelope so the frontend unwrap stays one-line.

---

## Q5. Login with lockout, BCrypt, token pair

```java
private static final int MAX_ATTEMPTS = 5;
private static final long LOCK_SECONDS = 300;

public TokenPair login(String username, String password) {
    User user = users.findByUsername(username).orElse(null);
    if (user == null || !encoder.matches(password, user.getPasswordHash())) {
        attempts.failure(username);                       // increment attempt record
        if (attempts.count(username) >= MAX_ATTEMPTS) lock(username, LOCK_SECONDS);
        throw ApiException.unauthorized("Invalid credentials");
    }
    String jti = jwt.newRefreshJti();                     // UUID, DB row for rotation
    tokens.save(new RefreshToken(jti, user.getUsername(), expires(12h)));
    String access = jwt.createAccessToken(user.getUsername(), user.getRole(), user.getSiteId());
    return new TokenPair(access, ttl, PrincipalUser.from(user), jti);
}
```

**Say:** "Same message for unknown user and wrong password (no user enumeration), lock window
fixed, and refresh issued server-side — the access token claims carry identity only."

---

## Q6. @Transactional self-invocation demo (write it, they love it)

```java
@Service
public class SelfInvoke {
    public void outer() { inner(); }          // ← NO proxy: transaction NOT started
    @Transactional public void inner() { ... } // only if called via the proxied bean reference
}
```

Fix options in one line each: (a) move `inner` into another bean, (b) inject the proxy
(`self` field of the same type), (c) `TransactionTemplate` for programmatic scope. Say: "The
annotation is read from the proxy metadata, and `this` is not the proxy."

---

## Q7. Repository query for the review queue (never N+1)

```java
interface GateTransactionRepository extends JpaRepository<GateTransaction, Long> {
    Optional<GateTransaction> findByUuid(UUID uuid);

    @Query("""
        select t from GateTransaction t
        join fetch t.containers c
        where t.status = io.sipl.ocrgate.common.TransactionStatus.NEEDS_REVIEW
        order by t.startedAt desc
        """)
    List<GateTransaction> findReviewQueue(Pageable p);
}
```

**Say:** "join fetch for the bounded graph; Pageable for offsets; the count query stays derived
(`count` by the same filter) and no lazy collection is ever serialized beyond the DTO mapping."

---

## Q8. Stream file download with Content-Disposition (server side)

```java
@GetMapping("/api/v1/exports/{id}/file")
public ResponseEntity<Resource> file(@PathVariable Long id) {
    ExportJob job = jobs.findById(id).orElseThrow(() -> ApiException.notFound("Export not found"));
    Resource res = evidence.loadAsResource(job.getFilePath());
    return ResponseEntity.ok()
        .header(HttpHeaders.CONTENT_DISPOSITION,
                ContentDisposition.attachment().filename(job.getFileName()).build().toString())
        .contentType(MediaType.APPLICATION_OCTET_STREAM)
        .contentLength(fileLength(res))
        .body(res);
}
```

**Say:** "the front-end parses exactly this header (incl. `filename*=UTF-8''` encodings) to name
its invisible `<a download>` blob — the two ends must agree on the convention."

---

## Q9. Flyway migration sample (one intent per numbered file)

```java
// V4__video_test_tag.sql  (a real migration from the repo)
alter table gate_transactions add column if not exists test boolean default false;
```

**Say:** "Idempotent-ish column adds (`if not exists`) keep migration reruns calm, but the
canonical rule stands: one migration = one intent, numbered, never edited after release — a fix
is V5, a rewrite of V4 is a posture violation."

---

## Q10. Concurrency dry run (volatile/lock) on a scheduler flag

Question: "why is `groupReady` a `volatile boolean` and not `AtomicBoolean` or `synchronized
switch`?"
- volatile: one writer (ensureGroup sets true), many readers, no atomic compound — cheapest.
- AtomicBoolean needed only if a check-then-act race (two `@Scheduled` instances creating a group
  concurrently) must be prevented by CAS; here BUSYGROUP tolerance already handles it.
- synchronized: no reason — no read-modify-write invariant on other data.
That trio of answers is a complete micro-interview on memory visibility.
