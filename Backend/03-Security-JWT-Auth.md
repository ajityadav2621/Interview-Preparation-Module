# 03 — Security: JWT, Refresh Tokens, Spring Security 6 (as used in the backend)

Files: `ocrgate-security/{JwtService, JwtProperties, JwtAuthFilter, SecurityConfig, PrincipalUser,
CurrentUser, Totp}` + `AuthService` (5-attempt lock, DB-backed refresh `jti`, revoke).

---

## 1. The login flow (tell it step by step)

1. `POST /api/v1/auth/login {username,password}` → AuthController → `AuthService.login()`.
2. **Brute-force lock**: 5 failed attempts → 300 s lock (`MAX_ATTEMPTS = 5`, `LOCK_SECONDS = 300`).
3. Password verified with **BCrypt** (`PasswordEncoder` bean in SecurityConfig) — salted + slow
   by design (cost factor default 10); say "we NEVER store plaintext, and BCrypt's salt is
   inside the hash string, not a separate column".
4. Success → `JwtService.createAccessToken(username, role, siteId)`:
   - **HS256** HMAC with a Symmetric key from `ocr gate.jwt.secret`;
   - claims: `iss: sipl-ocr-gate`, `sub: username`, `role`, `siteId`, `iat`, `exp`
     (access TTL **900 s = 15 min**);
5. Refresh token: **random `jti` (UUID)** persisted in `refresh_tokens` (long TTL **43200 s =
   12 h**) and returned to the frontend as an **httpOnly cookie `OCRGATE_REFRESH`**.
6. Response: `{ accessToken, expiresIn, user }` — token lives in **memory only** on the client.

**Say out loud:** "Stateless access token for identity, server-state refresh token for
revocability. The access token is *fake stateless* in production because we still authorise per
request from its claims only — no DB hit — while refresh tokens let us kill a session."

---

## 2. JwtAuthFilter — the per-request chain

- Registered before `UsernamePasswordAuthenticationFilter`
  (`securityConfig.addFilterBefore(jwtAuthFilter, ...)`) so it overrides default auth.
- Reads `Authorization: Bearer <token>`, calls `jwtService.parseAccess(token)`:
  - verify signature (HMAC, same key), verify issuer, verify `exp` — JJWT throws
    `JwtException` subtypes (`SignatureException`, `ExpiredJwtException`, ...);
  - maps claims → `PrincipalUser(username, role, siteId)`;
  - wraps into an `Authentication` and puts it on the **SecurityContextHolder** (thread-local
    for that request).
- No session, no server hit on `users` → **stateless** (`SessionCreationPolicy.STATELESS`).
- On invalid token: clears context and the request proceeds unauthenticated → matched by
  `.requestMatchers("/api/**").authenticated()` → 401 (dispatcher compensation, no leakage).

---

## 3. SecurityFilterChain — recite the matchers

```java
http.csrf(csrf -> csrf.disable())
    .cors(cors -> cors.configurationSource(corsConfigurationSource()))
    .sessionManagement(sm -> sm.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
    .authorizeHttpRequests(auth -> auth
        .requestMatchers("/api/v1/auth/login", "/auth/refresh", "/auth/logout",
                         "/api/v1/system/version").permitAll()
        .requestMatchers("/ws/**", "/topic/**", "/queue/**").permitAll()
        .requestMatchers("/api/**").authenticated()
        .anyRequest().permitAll())
    .addFilterBefore(jwtAuthFilter, UsernamePasswordAuthenticationFilter.class);
```

Walking through each line in the interview:

- **CSRF disabled** — because auth is a `Bearer` header, not ambient cookies for API calls.
  (Refresh cookie exists but is only consumed by `/auth/refresh` which also validates `jti` in
  DB — that's why CSRF is not the primary risk; say it, don't just disable it.)
- **CORS explicit** — `allowedOriginPatterns("*")` + `allowCredentials(true)` (needed for the
  refresh cookie), methods list explicit.
- **STATELESS** — no JSESSIONID ever set.
- **Permit-all list is minimal**: login/refresh/logout/version + the STOMP socket paths.
- Everything under `/api/**` requires authentication.
- Role-based access: `@EnableMethodSecurity` → controllers can use
  `@PreAuthorize("hasRole('ADMIN')")` / role checks in services.

---

## 4. Refresh flow and single-use rotation

- `POST /api/v1/auth/refresh` (cookie carries `jti`) → `AuthService.refresh(jti)`:
  1. look up `refresh_tokens` by `jti`;
  2. if missing → reject (already used or revoked);
  3. issue a **new access token + a new refresh `jti`** and persist it (rotation);
- `revoke(jti)` (logout) removes/invalidates the row → the cookie alone is worthless after.
- Rotation defends against replay: a stolen refresh token consumed once invalidates the old;
  thief and victim then race and the DB exposes the anomaly.
- Interview question ready: "Why store jti in DB instead of a JWT refresh token?" — "Because I
  want server-side revocation and rotation history; a stateless refresh JWT can be revoked only
  via a blacklist, which is the same problem in disguise."

---

## 5. Passwords, MFA, TOTP

- `Totp` class — RFC 6238 time-based one-time password (30 s window, HMAC-SHA1/SHA256) available
  for MFA columns (`V3__mfa_columns.sql` migration).
- Password reset: `PasswordResetToken` entity (single-use, expiring token rows) — say "separate
  table, not a JWT, so it dies server-side on first use".

---

## 6. Auth rapid-fire (the set that WILL come)

| Q | A |
|---|---|
| JWT parts? | `header.payload.signature` (base64url); signature = HMAC over header+payload — **asymmetric?** no, we use HS256 with a shared secret; RS256 would be the choice for multi-service verification without a shared secret |
| Where to store the secret? | Env var (`OCRGT_JWT_SECRET`), generated 64 chars by the installer, dev-only default in yaml |
| Why short access + long refresh? | Small auth blast radius (15-min), long convenience (12-h) with revocation |
| How does 401 reach the client? | Filter leaves SecurityContext empty → chain matchers → 401; envelope via `ApiExceptionHandler` |
| Where is role checked? | JWT claim `role` + `@PreAuthorize`/service-side checks; role enum in `common.Role` |
| How are tokens transported? | Access: `Authorization: Bearer`; Refresh: `httpOnly SameSite=Lax` cookie set by backend |
| XSS vs CSRF with this design? | XSS can't read the token out of memory easily; CSRF doesn't apply to `Bearer` APIs; refresh cookie is CSRF-protected by SameSite + jti check |
| Logout? | Revoke `jti` server-side + clear cookie; old access token keeps working up to 15 min — accepted trade-off (we'd shorten if it mattered) |
| Why BCrypt not SHA-256? | Slow-by-design + auto-salt; defeats rainbow tables and GPU-scale cracking |

---

## 7. War story to use (from this repo)

> "The refresh cookie had to be SameSite-safe across origins, so the Next.js proxy rewrites
> `/api/*` to the backend **same-origin behind nginx** — no CORS-carrying cookie issues in
> production. It also means the frontend never touches the cookie directly; the backend sets it
> only during refresh."
> And on the failure side: "A dev token revocation bug (rotated `jti`) was caught because the
> frontend replayed requests after refresh — it exposed an off-by-one state where two refresh
> calls raced. Fix: rotation writes the new row before clearing the old one, and the client has
> a single-flight guard."
