# 11 — Backend Security

> Security answers should be layered: **identity → authorisation → input → data → infrastructure → supply chain → monitoring**.

---

## 1. Authentication vs authorisation

```mermaid
flowchart LR
  REQ["Request"] --> AN["Authentication<br/>who are you?<br/>OIDC, JWT, session, mTLS"]
  AN --> AZ["Authorisation<br/>what may you do?<br/>RBAC, ABAC, ReBAC"]
  AZ --> RES["Resource"]
```

| Model | Idea | Example |
|---|---|---|
| RBAC | Permissions by role | `admin` can delete users |
| ABAC | Rules over attributes | user.dept == doc.dept AND time in office hours |
| ReBAC | Relationships (Google Zanzibar style) | user is `editor` of folder → can edit doc inside |

Policy engines: OPA, Cedar, OpenFGA / SpiceDB.

---

## 2. OAuth 2.0 / OIDC in one diagram

```mermaid
sequenceDiagram
  participant U as User browser
  participant APP as App backend (client)
  participant AS as Authorization server (IdP)
  participant API as Resource API
  U->>APP: login
  APP-->>U: redirect to AS with PKCE challenge
  U->>AS: authenticate (password, MFA, passkey)
  AS-->>U: redirect back with code
  U->>APP: code
  APP->>AS: code + verifier
  AS-->>APP: access token (JWT), refresh token, ID token
  APP->>API: Authorization Bearer access token
  API->>API: verify signature (JWKS), iss, aud, exp, scopes
  API-->>APP: data
```

**JWT checklist:** verify signature with the IdP's public keys (JWKS), check `iss`, `aud`, `exp`, short expiry (5–15 min), refresh-token rotation, never trust `alg: none`, don't put secrets in the payload (it's only base64).

**Service-to-service:** mTLS (service mesh) + OAuth client-credentials or workload identity (SPIFFE). **Zero trust:** never trust the network, authenticate every call.

---

## 3. OWASP API risks — and the fix

| Risk | Example | Fix |
|---|---|---|
| **Broken object-level authorisation (BOLA/IDOR)** | `GET /orders/123` returns someone else's order | Check ownership on *every* object access: `WHERE id = ? AND tenant_id = ?` |
| Broken authentication | Weak tokens, no rate limit on login | Use an IdP, MFA, rate limit, lockout |
| Mass assignment | Client sends `"role": "admin"` | Explicit DTOs, allow-list fields |
| Injection | SQL built by string concat | Parameterised queries / ORM |
| Unrestricted resource consumption | Huge page sizes, no rate limits | Limits, pagination caps, timeouts, quotas |
| SSRF | Server fetches attacker-provided URL (cloud metadata!) | Allow-list hosts, block internal ranges |
| Security misconfiguration | Debug endpoints, verbose errors | Hardened defaults, no stack traces to clients |

```java
// BOLA-safe repository method
Optional<Order> findByIdAndTenantId(UUID id, UUID tenantId);
```

---

## 4. Data protection

- Encrypt **in transit** (TLS 1.3) and **at rest** (KMS-managed keys, envelope encryption).
- Passwords: **Argon2id** or bcrypt, never reversible encryption.
- Secrets in a vault (HashiCorp Vault, AWS Secrets Manager), not in env files or git; rotate.
- PII: minimise, mask in logs, tokenise card data, data-residency rules (GDPR, India DPDP Act).
- Multi-tenancy isolation: tenant id in every query (or Postgres Row-Level Security), separate keys per tenant for high-security customers.

---

## 5. Supply chain & infrastructure

- Dependency scanning (Dependabot/Renovate, Snyk, `govulncheck`, `npm audit`, OWASP dependency-check).
- SBOMs and signed images (Sigstore/cosign); minimal/distroless base images; run as non-root.
- Least-privilege IAM per service; network policies in Kubernetes.
- Audit logs for sensitive actions (who did what, when).

---

## 6. LLM-specific security (new interview favourite)

| Risk | Fix |
|---|---|
| Prompt injection (direct or via retrieved docs) | Treat model output as untrusted; tool allow-lists; human approval for side effects; separate instructions from data |
| Data leakage across tenants in RAG | Enforce document ACLs at retrieval time (filter by user permissions), never after generation |
| Sensitive data sent to model providers | PII redaction, zero-retention agreements, self-hosted models for regulated data |
| Excessive agency | Scoped credentials per tool, rate limits, dry-run mode |

---

## 7. Interview questions

1. **How do you secure a multi-tenant API?** — Tenant from the token (never from the request body), tenant filter in every query or RLS, per-tenant rate limits, tests that try cross-tenant access.
2. **Session cookies vs JWT?** — Sessions: easy revocation, server state. JWT: stateless, hard to revoke → short expiry + refresh rotation + deny-list for emergencies.
3. **How would you store API keys you issue?** — Show once, store only a hash (like passwords), prefix for identification, scopes, expiry, rotation.
4. **What's SSRF and why is it dangerous in the cloud?** — Server fetches internal URLs like the metadata endpoint and leaks credentials; block private IP ranges, use IMDSv2.
