# 19 — Frontend Application Architecture & Feature Delivery

> Knowing JavaScript, React and TypeScript is not enough to ship a product. Applications fail at the seams: state lives in the wrong place, the API contract drifts, loading and error states are forgotten, auth is bolted on late, and nobody can explain how a feature gets from a ticket to production. This note is the end-to-end playbook for those seams.

**Companion notes:** [06 — State & data fetching](06_state-and-data-fetching.md) · [09 — Frontend system design](09_frontend-system-design-architecture.md) · [16 — API integration](16_api-integration-end-to-end.md)

---

## 1. The lifecycle of a feature

```mermaid
flowchart LR
  T["Ticket / user story"] --> U["UX flow + states"]
  U --> C["API contract<br/>OpenAPI or schema"]
  C --> D["Domain model +<br/>typed client"]
  D --> S["State ownership<br/>server, client, URL, form"]
  S --> UI["Components +<br/>route"]
  UI --> TST["Tests<br/>unit, component, e2e"]
  TST --> OBS["Telemetry +<br/>error reporting"]
  OBS --> REL["Feature flag<br/>canary rollout"]
  REL --> LEARN["Metrics + feedback"]
  LEARN --> T
```

The arrows are the interview answer. Most candidates jump from "ticket" to "components"; seniors can name the contract, the states and the rollout.

---

## 2. Layers and responsibilities

```mermaid
flowchart TB
  APP["App shell<br/>routing, layout, providers, error boundaries"]
  FEAT["Feature modules<br/>screens, hooks, local state"]
  DOMAIN["Domain layer<br/>types, validation, formatting, business rules"]
  DATA["Data layer<br/>API client, query keys, cache, auth"]
  UIKIT["Design system<br/>tokens, primitives, patterns"]
  PLATFORM["Platform<br/>browser APIs, storage, i18n, telemetry"]

  APP --> FEAT
  FEAT --> DOMAIN
  FEAT --> DATA
  FEAT --> UIKIT
  DATA --> PLATFORM
  DOMAIN --> PLATFORM
```

| Layer | Owns | Must not own |
|---|---|---|
| App shell | Routing, providers, global boundaries, layout | Feature business rules |
| Feature | Screen composition, feature state, user flows | Transport details |
| Domain | Types, schemas, calculations, formatting | React or `fetch` |
| Data | Endpoints, cache, auth, retries, error mapping | UI copy or layout |
| Design system | Tokens, accessible primitives, interaction patterns | Data or routing |
| Platform | Browser APIs, storage, i18n, telemetry adapters | Product decisions |

**The dependency rule:** UI can depend on domain and data; domain must not depend on UI. A domain function that imports React or `fetch` is a design smell because it cannot be tested or reused on the server.

---

## 3. Folder structure by feature

```text
src/
  app/
    (dashboard)/
      orders/
        page.tsx
        loading.tsx
        error.tsx
  features/
    orders/
      components/
        orders-table.tsx
        order-status.tsx
      hooks/
        use-orders.ts
        use-update-order.ts
      api.ts
      schema.ts
      types.ts
      utils.ts
      __tests__/
  components/
    ui/                 # design-system primitives
  lib/
    api/
      client.ts
      errors.ts
      query-keys.ts
    auth/
    telemetry/
    utils/
  styles/
```

Rules that keep this maintainable:

- **Feature code stays inside the feature.** Cross-feature imports go through a public `index.ts` or shared domain modules, not deep relative paths.
- **Shared code is earned.** Do not move something into `components/ui` until at least two features need it.
- **Tests live next to the code** they cover.
- **Route files stay thin.** A page composes a feature screen; it does not contain 400 lines of business logic.
- **No barrel-file everything.** Direct imports keep build graphs smaller.

---

## 4. State ownership: the decision that prevents most bugs

```mermaid
flowchart TB
  Q{"Where does this data<br/>come from?"}
  Q -- "server" --> S["Server-state cache<br/>query key + invalidation"]
  Q -- "URL / shareable" --> U["Router search params"]
  Q -- "user input in a form" --> F["Form state"]
  Q -- "local UI" --> L["useState / useReducer"]
  Q -- "global client state" --> G["Store with selectors"]
  S --> S2["Do not copy into Redux"]
  U --> U2["Back button works"]
  F --> F2["Validate + submit"]
  L --> L2["Colocate near usage"]
```

| State | Examples | Owner |
|---|---|---|
| Server | Orders, users, permissions, prices | Query cache / RSC |
| URL | Filters, page, search, tab, sort | Router search params |
| Form | Draft values, touched fields, validation | Form library / local state |
| Local UI | Modal open, hover, selected row | Component state |
| Global client | Sidebar width, theme, unsaved draft across routes | Zustand / context / store |
| Auth session | Current user, token state | Auth provider + cookies |

**Anti-patterns:**

- Copying query data into `useState` and then forgetting to sync it.
- Putting filters only in component state so refresh loses them.
- Putting every UI toggle in a global store.
- Storing derived values (`fullName`, `total`) as state instead of computing them.
- Using context for high-frequency updates that re-render the whole app.

**Test:** if the user refreshes the page, what should survive? Put that in the URL or a server cache. If the user presses Back, what should restore? URL.

---

## 5. Contract-first API integration

```mermaid
sequenceDiagram
  autonumber
  participant P as Product + design
  participant FE as Frontend
  participant BE as Backend
  participant CI as CI

  P->>FE: user flow + states
  FE->>BE: propose request / response shapes
  BE-->>FE: OpenAPI or schema
  FE->>FE: generate types + client
  FE->>FE: map DTO to domain
  CI->>CI: typecheck + contract tests
  FE->>BE: integrate against mock or staging
```

**The contract includes more than fields:**

- Status codes per outcome (401, 403, 404, 409, 422, 429).
- Error body shape with a machine-readable `code`.
- Pagination style and cursor semantics.
- Idempotency requirements for writes.
- Cache headers.
- Nullability and optionality.
- Date/time format (ISO 8601 with timezone).
- Money representation (integer minor units + currency).
- Enum evolution policy (unknown values should not crash the UI).

**Defensive client rule:** parse enums with a fallback for unknown values. A backend adding `status: "partially_refunded"` should not blank the page.

```ts
const OrderStatus = z.enum(["pending", "paid", "shipped", "cancelled"]);
const status = OrderStatus.catch("pending").parse(dto.status);
```

---

## 6. Routing and URL state

- Every shareable view has a URL: `/orders?status=open&page=2`.
- Use `URLSearchParams` or the router's typed APIs; encode values.
- Preserve unknown query parameters when navigating within a feature.
- Reset pagination when filters change.
- Use route segments for resources (`/orders/123`) and query params for view state.
- Handle unknown routes with a useful 404, not a blank screen.
- Prefetch routes/data on hover or viewport when the framework supports it.
- Keep the back button meaningful: replace history for ephemeral changes, push for navigations.

**URL state is free persistence, shareability and analytics.** It is usually the right home for filters and tabs.

---

## 7. Authentication and permissions

```mermaid
flowchart TB
  R["Request"] --> S{"Session valid?"}
  S -- no --> L["Redirect to login<br/>preserve return URL"]
  S -- yes --> P{"Has permission?"}
  P -- no --> F["403 screen<br/>explain required role"]
  P -- yes --> D["Render feature"]
  D --> A["API enforces<br/>authorisation again"]
```

- **Authentication** answers "who are you"; **authorisation** answers "what may you do".
- Hide UI the user cannot use, but always enforce permissions on the server. Hiding a button is UX, not security.
- Model permissions as data (`can("orders:refund")`) rather than scattering role checks through components.
- Handle session expiry gracefully: preserve the current URL, refresh once, then redirect to login with a return path.
- Do not render protected content during the "unknown session" state; show a skeleton or redirect.
- On logout, clear the query cache, close sockets, clear user-scoped storage and cancel in-flight requests.

**Role checks in the client are a hint.** A user can call the API directly.

---

## 8. Forms and validation

A form is a small state machine:

```text
idle → editing → validating → submitting → success
                                  ↘ error → editing
```

- Validate on the client for fast feedback; validate again on the server for truth.
- Map server field errors (`422`) back onto the form.
- Disable submit while pending, but do not discard user input on failure.
- Show errors next to fields and a summary at the top for screen readers.
- Support keyboard submission and explicit labels.
- Warn before losing unsaved changes on navigation.
- Autosave with debounce and conflict handling if the form is long.
- Use `autocomplete` attributes and correct `inputMode`/`type` for mobile.

**Never trust client validation.** It is a UX feature. The server owns invariants.

---

## 9. Loading, empty, error and partial states

Every data-driven screen needs a designed state for each:

| State | Design |
|---|---|
| Initial loading | Skeleton matching final layout (no layout shift) |
| Refreshing | Existing data + subtle spinner; do not blank the screen |
| Empty | Explain why + primary action |
| Error | What happened, retry, support reference |
| Partial | Keep successful sections; isolate failures |
| Offline | Cached data + banner; disable actions needing network |
| Unauthorised | Explain the permission, offer a path |
| Not found | Helpful links, not a dead end |

**Error strategy by scope:**

- **Field** → inline message.
- **Section** → local error card with retry.
- **Route** → error boundary with a way back.
- **App** → global fallback with reload.
- **Async action** → toast or inline status, never a silent failure.

Do not use one global toast for everything. Context matters.

---

## 10. Browser storage: choose deliberately

| Storage | Capacity | Lifetime | Async | Sent to server | Use |
|---|---|---|---|---|---|
| In-memory | RAM | Tab lifetime | No | No | Tokens, caches, transient UI |
| `localStorage` | ~5–10 MB | Until cleared | No | No | Theme, preferences, non-sensitive drafts |
| `sessionStorage` | ~5–10 MB | Tab lifetime | No | No | Per-tab wizard state |
| IndexedDB | Large (quota-based) | Until cleared | Yes | No | Offline data, files, large caches |
| Cookies | ~4 KB each | Configurable | No | **Yes** | Sessions, server-readable flags |
| Cache API | Quota-based | Until evicted | Yes | No | Service-worker assets/responses |

**Rules:**

- Never store long-lived secrets in `localStorage` or `sessionStorage`; XSS can read them.
- Cookies are sent automatically; use `HttpOnly`, `Secure`, `SameSite` and scoped paths.
- Handle quota errors: `QuotaExceededError` is real, especially on mobile Safari.
- Version stored data; migrations are part of the schema.
- Clear user-scoped data on logout.
- Do not assume storage is available (private mode, disabled storage). Wrap access in try/catch.

```ts
function readJSON<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}
```

The cast is not validation. If the value crosses versions or users, validate it with a schema.

---

## 11. Browser platform APIs worth knowing

| API | Use | Watch out |
|---|---|---|
| `IntersectionObserver` | Lazy images, infinite scroll, visibility analytics | Cleanup; root margins |
| `ResizeObserver` | Responsive components, virtualised layouts | Loop errors if you resize the observed element |
| `MutationObserver` | Integrating with non-React widgets | Performance; prefer React state |
| `matchMedia` | Theme and responsive behaviour in JS | Listen to `change`, clean up |
| `BroadcastChannel` | Sync state across tabs | Same-origin only; version messages |
| `storage` event | React to `localStorage` changes in other tabs | Does not fire in the tab that wrote |
| `navigator.onLine` + `online`/`offline` | Offline UI | `onLine` is a hint, not proof |
| `navigator.sendBeacon` | Analytics on unload | Fire-and-forget, size limits |
| `Page Visibility` | Pause polling/timers in background | Do not assume it fires promptly |
| Service Worker | Offline shell, caching, background sync | Versioning and update UX |
| Web Worker | CPU-bound work | No DOM; structured clone |
| `requestIdleCallback` | Low-priority work | Not available everywhere; timeout fallback |
| `Intl` | Dates, numbers, currency, relative time | Locale comes from the user, not the server default |

**Principle:** prefer platform APIs over large dependencies, but wrap them behind a small hook/module so they are testable and replaceable.

---

## 12. Offline and real-time architecture

**Offline is a product decision, not a checkbox.** Decide:

- Which routes work offline?
- Which data is cached, for how long, and for which user?
- Can mutations be queued? In what order?
- How are conflicts resolved on reconnect?

```mermaid
flowchart LR
  UI["UI action"] --> Q["Mutation queue<br/>IndexedDB"]
  Q --> NET{"Online?"}
  NET -- yes --> API["Send in order"]
  NET -- no --> WAIT["Wait for online event"]
  WAIT --> API
  API --> OK{"Success?"}
  OK -- yes --> DONE["Remove from queue<br/>invalidate cache"]
  OK -- conflict --> RES["Surface conflict<br/>ask user"]
  OK -- permanent error --> DROP["Mark failed<br/>keep for retry/export"]
```

- Queue writes with an idempotency key.
- Process in order per entity.
- Show a clear offline indicator and pending count.
- Never silently drop a user's work.
- Service-worker caching needs versioned releases and an update prompt; a stale shell can break the app.

**Real-time:** one connection per app/feature, reconnect with backoff, heartbeat, auth refresh, dedupe, ordering per channel, and cleanup on logout. Do not open a socket per component (note 16).

---

## 13. Accessibility, internationalisation and responsiveness as architecture

These are not polish; they change component APIs.

**Accessibility:**

- Use semantic HTML first; ARIA only when necessary.
- Every interactive element is keyboard reachable and has a visible focus style.
- Forms have labels, descriptions and error associations.
- Modals trap focus, restore it on close, and close with Escape.
- Announce async status with `role="status"` / `aria-live` (sparingly).
- Respect `prefers-reduced-motion`.
- Test with keyboard and a screen reader, not only axe.

**Internationalisation:**

- Never concatenate sentences from fragments; use message templates with placeholders.
- Format dates, numbers and currency with `Intl`, using the user's locale and timezone.
- Support plural rules and RTL layout if the product requires it.
- Keep copy out of components where possible; translation keys are part of the contract.
- Do not assume English text length; layouts must flex.

**Responsive:**

- Mobile-first CSS, fluid type and spacing tokens.
- Touch targets at least 44×44 px.
- Test at 320 px width and with 200% zoom.
- Use container queries for component-level responsiveness where appropriate.

---

## 14. Testing strategy

```mermaid
flowchart TB
  E2E["Few E2E tests<br/>critical journeys"] --> INT["Integration / component tests<br/>MSW + Testing Library"]
  INT --> UNIT["Many unit tests<br/>domain logic, formatters, guards"]
  UNIT --> TYPES["Types + lint + build"]
```

| Layer | Test | Example |
|---|---|---|
| Domain | Unit | Money formatting, permission checks, reducers |
| Data | Unit + contract | Error mapping, query keys, schema parsing |
| Component | Integration | Loading → success → error with MSW |
| Route | Integration | Filters in URL, pagination, empty state |
| E2E | Playwright | Login, create order, refresh session, checkout |
| Accessibility | Automated + manual | axe, keyboard, screen reader |
| Performance | Lighthouse CI + RUM | Budgets on key routes |

**Test behaviour, not implementation.** Query by role and accessible name; assert what the user sees. Avoid testing internal state or CSS classes.

**Mock at the network boundary** with MSW. It keeps tests realistic and reusable across component and E2E layers.

**The test pyramid is not dogma.** For frontend, component/integration tests give the best confidence per minute; E2E is for critical paths and cross-browser behaviour.

---

## 15. Observability

Instrument the product, not just errors:

- **RUM / Core Web Vitals** by route and device.
- **JavaScript errors** with stack, component stack, release, request ID, user action breadcrumbs.
- **API latency and error rate** by endpoint.
- **Product analytics** for funnel completion (with consent and no PII).
- **Feature flag exposure** so metrics can be sliced by variant.
- **Session replay** only with privacy controls and redaction.

**Redact** tokens, passwords, emails, names, free text and query strings that may contain PII. Telemetry is a production data store; treat it like one.

**Alert on user impact**, not every console error: error rate, LCP p75, checkout failure rate, API 5xx rate.

---

## 16. Performance and security budgets

**Performance budget example:**

| Metric | Budget |
|---|---|
| LCP (p75, mobile) | < 2.5 s |
| INP (p75) | < 200 ms |
| CLS | < 0.1 |
| Initial JS (compressed) | < 200 KB per route |
| Route chunk | < 100 KB |
| API p95 | < 500 ms |

Enforce in CI with Lighthouse CI or bundle-size checks. A budget that is not enforced is a wish.

**Security checklist:**

- CSP, `X-Content-Type-Options`, `Referrer-Policy`, HSTS at the edge.
- No secrets in client bundles (`NEXT_PUBLIC_*` is public).
- Sanitise any HTML; avoid `dangerouslySetInnerHTML`.
- `rel="noopener noreferrer"` on external links.
- Validate redirects against an allowlist.
- `HttpOnly` session cookies; CSRF protection for cookie auth.
- Dependency audit and lockfile review.
- Principle of least privilege for tokens and API scopes.
- Rate limits and server-side validation.

---

## 17. Rollout: feature flags, canary and rollback

- **Feature flag** the risky path; keep the old path available.
- Roll out to internal users → 5% → 25% → 100%, watching error rate and vitals.
- Use **server-evaluated flags** for permissions and pricing; client flags are for UX.
- Log flag exposure with analytics events.
- Have a **kill switch** that does not require a deploy.
- Run database/API migrations in a backward-compatible order: expand → migrate → contract.
- Keep client and server versions compatible during rolling deploys; do not remove a field the old client still reads.
- Document the rollback procedure before launch.

**A feature is not done when it renders.** It is done when it is observable, reversible and tested under failure.

---

## 18. Code review checklist

- [ ] Does the change have a clear owner layer (UI, domain, data, platform)?
- [ ] Are loading, empty, error, offline and permission states handled?
- [ ] Is server state in the query cache, not copied into local state?
- [ ] Are filters and shareable view state in the URL?
- [ ] Are requests abortable and free of race conditions?
- [ ] Are errors normalised and actionable, with a request ID?
- [ ] Are auth and permissions enforced on the server?
- [ ] Is user input validated at the boundary and escaped in the UI?
- [ ] Are keys stable and lists virtualised if large?
- [ ] Are effects cleaned up (timers, listeners, sockets, observers)?
- [ ] Are expensive computations memoised only where measured?
- [ ] Are new strings translatable and dates/numbers locale-aware?
- [ ] Is the happy path tested, plus at least one failure path?
- [ ] Are telemetry events added without PII?
- [ ] Is the bundle impact acceptable?
- [ ] Can the feature be disabled or rolled back?

---

## 19. Whiteboard scenario: approvals dashboard

**Prompt:** "Build a dashboard where ops users review refund requests, approve or reject them, filter by status, and see updates from other reviewers."

A strong structure:

1. **Clarify** users, volume, permissions, SLAs, offline needs, audit requirements.
2. **Contract:** `GET /refunds?status=&cursor=`, `POST /refunds/:id/approve` with idempotency key and version, `POST /refunds/:id/reject` with reason, SSE for updates.
3. **State:** server data in a query cache keyed by filters; filters in the URL; modal/draft state local; auth in a provider.
4. **UI states:** table skeleton, empty queue, error with retry, conflict dialog for stale versions, permission-denied screen.
5. **Mutations:** optimistic status change with rollback, disable duplicate actions, invalidate list and detail, show a toast with an undo where safe.
6. **Real-time:** SSE invalidation, dedupe, pause when the tab is hidden, reconnect with backoff.
7. **Performance:** virtualise the list, prefetch the next page, keep the table shell stable, avoid re-rendering all rows on selection.
8. **Security:** server-side permission check, CSRF protection, audit log, no PII in analytics.
9. **Testing:** MSW for each status, Playwright for approve/reject/conflict, unit tests for permission and money formatting.
10. **Rollout:** flag for internal reviewers, canary by team, kill switch, dashboards for approval latency and error rate.

That answer demonstrates architecture, not just React.

---

## 20. Interview questions

1. **How do you decide where state lives?** — Server data in a cache keyed by request; URL for shareable view state; form state in the form; local UI close to the component; global client state only when truly cross-cutting.
2. **How do you structure a large frontend?** — Feature modules with clear layers: UI, domain, data, platform. Shared code is extracted only when reused. Routes compose features.
3. **How do you integrate a new API?** — Agree the contract, generate/validate types, map DTOs to domain models, define error and loading states, cache with keys, test with MSW, instrument latency.
4. **How do you handle auth?** — HttpOnly session/refresh cookie, short-lived access token, single-flight refresh, route guards as UX, server-side authorisation, clean logout.
5. **How do you make a page resilient?** — Explicit loading/empty/error/offline states, isolated error boundaries, retries with backoff, cached data during refresh, cancellation, request IDs.
6. **How do you keep performance from regressing?** — Budgets in CI, route-level code splitting, RUM, bundle analysis, virtualisation, image optimisation, and a review checklist.
7. **How do you test a feature end-to-end?** — Unit for domain, MSW component tests for states, Playwright for the critical journey, contract tests for the API, accessibility checks.
8. **How do you roll out riskily?** — Feature flag, internal/canary percentages, metrics and error alerts, kill switch, backward-compatible API changes, documented rollback.
9. **What would you do differently for a 10× larger app?** — Stronger module boundaries, ownership, design system governance, generated API clients, observability standards, performance budgets per team, and possibly micro-frontends only if team autonomy demands it.
10. **How do you handle offline?** — Decide which flows must work, cache reads, queue writes with idempotency keys, resolve conflicts, and show pending/failed states honestly.
11. **How do you make an app accessible?** — Semantic HTML, keyboard support, focus management, labels and live regions, contrast, reduced motion, automated plus manual testing.
12. **How do you keep frontend and backend from drifting?** — Contract-first schemas, generated types, runtime validation, contract tests in CI, versioning, and a policy for unknown enum values.

---

## 21. One-page summary

```mermaid
flowchart TB
  USERS["User + business goal"] --> FLOW["UX flow +<br/>states"]
  FLOW --> CONTRACT["API contract"]
  CONTRACT --> MODEL["Domain model +<br/>runtime schemas"]
  MODEL --> STATE["State ownership"]
  STATE --> UI["Accessible UI"]
  UI --> TEST["Tests + telemetry"]
  TEST --> FLAG["Flag + canary"]
  FLAG --> METRICS["Vitals, errors,<br/>product metrics"]
  METRICS --> FLOW
```

A senior frontend engineer is a **product engineer with systems instincts**:

- They can trace a feature from a user goal to a contract, a state owner, a component, a test and a metric.
- They design failure states before the happy path.
- They keep the client honest about what it knows and what the server owns.
- They make the next change cheaper, not just the current ticket done.
