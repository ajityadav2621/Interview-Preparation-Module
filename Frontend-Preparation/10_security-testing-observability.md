# 10 — Frontend Security, Testing & Observability

> The "production-ready" trio. Mentioning these unprompted is a strong senior signal.

---

## 1. Security — the threats and the defences

```mermaid
flowchart LR
  XSS["XSS<br/>attacker script runs in your page"] --> X1["Escape output (React does by default)<br/>avoid dangerouslySetInnerHTML<br/>sanitize with DOMPurify<br/>strict CSP with nonces"]
  CSRF["CSRF<br/>another site triggers your POST"] --> C1["SameSite=Lax/Strict cookies<br/>CSRF tokens<br/>check Origin header"]
  TOK["Token theft"] --> T1["httpOnly + Secure cookies<br/>never store tokens in localStorage<br/>short-lived access, rotating refresh"]
  CJ["Clickjacking"] --> CJ1["frame-ancestors 'none' in CSP"]
  SC["Supply chain"] --> SC1["lockfiles, npm audit, Renovate,<br/>Subresource Integrity for CDN scripts"]
```

**Content Security Policy example**
```http
Content-Security-Policy:
  default-src 'self';
  script-src 'self' 'nonce-r4nd0m' 'strict-dynamic';
  img-src 'self' https://cdn.example.com data:;
  connect-src 'self' https://api.example.com;
  frame-ancestors 'none';
```

**Auth flow for SPAs/SSR apps (say it like this)**
```mermaid
sequenceDiagram
  participant B as Browser
  participant BFF as BFF / Next.js server
  participant IdP as Identity provider (OIDC)
  B->>BFF: GET /login
  BFF-->>B: redirect to IdP with PKCE challenge
  B->>IdP: user signs in
  IdP-->>B: redirect back with auth code
  B->>BFF: /callback?code=...
  BFF->>IdP: exchange code + verifier for tokens
  BFF-->>B: Set-Cookie session (httpOnly, Secure, SameSite)
  Note over B,BFF: Tokens never touch browser JavaScript
```

> "The browser never sees access tokens — the BFF holds them and the browser only has an httpOnly session cookie. That removes the biggest XSS payoff, token theft."

**Rule:** the frontend never *enforces* security. Hiding a button is UX; the server must authorise every request.

---

## 2. Testing strategy

```mermaid
flowchart TB
  E2E["E2E - Playwright<br/>few, critical user journeys"] --> INT["Integration - Testing Library<br/>components with real hooks + mocked network (MSW)"]
  INT --> UNIT["Unit - Vitest<br/>pure functions, reducers, utils"]
  STATIC["Static - TypeScript, ESLint"] --> UNIT
```

The "testing trophy": most value comes from **integration tests** that render a component and interact with it the way a user would.

```tsx
test("shows an error when login fails", async () => {
  server.use(http.post("/api/login", () => HttpResponse.json({}, { status: 401 })));
  render(<LoginForm />);
  await userEvent.type(screen.getByLabelText(/email/i), "a@b.com");
  await userEvent.type(screen.getByLabelText(/password/i), "wrong");
  await userEvent.click(screen.getByRole("button", { name: /sign in/i }));
  expect(await screen.findByRole("alert")).toHaveTextContent(/invalid credentials/i);
});
```

Queries by **role and label** = tests that also check accessibility.

| Layer | Tooling |
|---|---|
| Unit / integration | Vitest + Testing Library + MSW |
| E2E | Playwright (multi-browser, traces, parallel) |
| Visual regression | Chromatic / Playwright screenshots |
| Accessibility | axe-core in tests + CI |
| Contract | Typed API clients generated from OpenAPI, or tRPC |

---

## 3. Observability on the frontend

```mermaid
flowchart LR
  APP["Browser app"] --> ERR["Errors<br/>Sentry: stack traces + source maps<br/>+ session replay"]
  APP --> RUM["RUM<br/>Core Web Vitals per route,<br/>device, country"]
  APP --> AN["Product analytics<br/>funnels, feature adoption"]
  APP --> TR["Tracing<br/>OpenTelemetry: traceparent header<br/>links click to backend span"]
```

- Use an **error boundary** that reports to Sentry with release, route and user context (no PII).
- Send `traceparent` on API calls so a slow click can be traced to the exact backend service.
- Alert on **regressions** (INP p75 up 30 % after release) not just errors.

---

## 4. Interview questions

1. **Where should a JWT live?** — Preferably not in the browser at all (BFF + httpOnly cookie). If it must, in memory with short expiry, refresh via httpOnly cookie. Not `localStorage`.
2. **Does React prevent XSS?** — It escapes text content, but not `dangerouslySetInnerHTML`, `href="javascript:..."`, or injected third-party scripts.
3. **How do you test a component that fetches data?** — Mock the network with MSW, not the fetch function; assert on what the user sees.
4. **How do you know production is healthy after a release?** — Error rate, Web Vitals, key funnel conversion, compared to the previous release; feature-flag rollback ready.
