# 09 — Frontend System Design & Architecture

> This is where you sound like a **solution / software architect**: requirements first, then components, data, trade-offs, scaling, and risks.

---

## 1. The 45-minute framework (RADIO + NFRs)

```mermaid
flowchart LR
  R["R - Requirements<br/>functional + non-functional<br/>(5-8 min)"] --> A["A - Architecture<br/>high-level components<br/>(10 min)"]
  A --> D["D - Data model<br/>client state, cache, entities<br/>(5 min)"]
  D --> I["I - Interface<br/>API contracts, events<br/>(5 min)"]
  I --> O["O - Optimisations<br/>perf, a11y, i18n, offline,<br/>security, observability<br/>(15 min)"]
```

**Questions to ask first (shows seniority)**
- Who are the users and on what devices / networks? (mobile-first? emerging markets?)
- Scale: daily users, items per list, updates per second?
- SEO needed? Logged in or public?
- Real-time? Offline? Internationalisation? Accessibility level?
- Which metric defines success (conversion, time to first message, engagement)?

---

## 2. Worked example: "Design a news feed (like a social timeline)"

```mermaid
flowchart TB
  subgraph Client["Browser"]
    UI["Feed UI<br/>virtualised list, post composer"]
    QC["Query cache<br/>infinite query, normalised posts"]
    RT["Realtime client<br/>SSE / WebSocket for new posts"]
    SWK["Service Worker<br/>offline shell, image cache"]
  end
  subgraph Edge["Edge"]
    CDN["CDN<br/>static assets, images"]
  end
  subgraph Server["Server"]
    BFF["BFF / Next.js server<br/>SSR first page, auth, aggregation"]
    API["Feed API<br/>cursor pagination"]
  end
  UI <--> QC
  QC <--> BFF
  RT <--> BFF
  BFF --> API
  UI --> CDN
  SWK -.-> CDN
```

**Key decisions and how to say them**

| Decision | Choice | Why |
|---|---|---|
| Rendering | SSR the first page, client-fetch the rest | Fast LCP + SEO for public posts, cheap infinite scroll |
| Pagination | **Cursor-based** (`?after=postId`) | Offset breaks when new posts are inserted at the top |
| List | Virtualised | DOM stays ~50 nodes, not 5,000 |
| New posts | SSE push → "12 new posts" pill (don't auto-insert) | Avoids layout shift and losing reading position |
| Likes | Optimistic update + rollback | Feels instant |
| Images | Responsive `srcset`, lazy, blur placeholder, CDN | Bandwidth + CLS |
| Compose | Draft saved to IndexedDB | Survives refresh / offline |
| a11y | `role="feed"`, `aria-busy` while loading, keyboard shortcuts | Screen-reader users can navigate |

**API contract**
```ts
GET /api/feed?cursor=abc&limit=20
-> { items: Post[], nextCursor: string | null }

type Post = { id: string; author: UserRef; text: string; media: Media[];
              likeCount: number; likedByMe: boolean; createdAt: string };
```

---

## 3. Architecture styles for large frontends

```mermaid
flowchart LR
  M["Monolith SPA<br/>one repo, one deploy"] --> MM["Modular monolith<br/>monorepo, feature packages,<br/>enforced boundaries"]
  MM --> MFE["Micro-frontends<br/>independent deploy per team"]
```

| Style | Good when | Cost |
|---|---|---|
| Modular monolith in a **monorepo** (Turborepo / Nx, pnpm workspaces) | Up to many teams, one product | Needs lint rules for boundaries; shared release |
| **Micro-frontends** (Module Federation, route-based splits, iframes for isolation) | Many autonomous teams, different release cadences, legacy migration | Duplicate deps, inconsistent UX, harder perf, complex integration |

**Architect's honest answer:** "Micro-frontends solve an **organisational** problem — teams blocking each other on deploys — not a technical one. I start with a modular monorepo with enforced boundaries and only split deploys when team autonomy is the real bottleneck. If we do split, I'd split **by route/domain**, share the design system and auth shell, and set a JS budget per micro-frontend."

**Migration pattern — strangler fig**
```mermaid
flowchart LR
  P["Reverse proxy / edge router"] -- "/new-checkout/*" --> N["New Next.js app"]
  P -- "everything else" --> L["Legacy Angular app"]
```
Move route by route; both apps share session cookie and design tokens.

---

## 4. BFF (Backend for Frontend)

```mermaid
flowchart LR
  WEB["Web app"] --> BW["Web BFF"]
  MOB["Mobile app"] --> BM["Mobile BFF"]
  BW --> S1["User service"]
  BW --> S2["Order service"]
  BM --> S1
  BM --> S2
```
A BFF aggregates and reshapes microservice data for one client, keeps tokens server-side (httpOnly cookies), and removes waterfalls from the browser. In Next.js, Route Handlers / Server Components often *are* the BFF.

---

## 5. Scaling a frontend (the non-obvious parts)

| Dimension | How you scale it |
|---|---|
| **Traffic** | Static + CDN first, ISR/edge caching, SSR horizontally scaled (stateless), cache API responses |
| **Code size** | Route-level splitting, Server Components, bundle budgets per route |
| **Teams** | Monorepo with ownership (CODEOWNERS), module boundaries, design system, shared lint/tsconfig |
| **Quality** | CI: type-check, unit, e2e smoke, visual regression, a11y, bundle size |
| **Releases** | Feature flags, canary releases, instant rollback, preview deployments per PR |
| **Global users** | i18n (ICU messages), RTL, edge rendering near users, locale-aware formatting |

---

## 6. How to "explain like an architect" — the formula

> **Context → Options → Decision → Trade-offs → How we'd know it's working → What would make us change our mind.**

Example:
> "Context: public product pages, SEO-critical, prices change hourly. Options: CSR, SSR, ISR. Decision: ISR with on-demand revalidation when prices change. Trade-off: a few seconds of staleness in exchange for CDN-speed pages and 90 % less server load. Validation: LCP p75 under 2 s and price-mismatch rate near zero. We'd revisit if we add per-user pricing — then the price block becomes a dynamic streamed section."

---

## 7. Other common prompts to practise

- Autocomplete / typeahead (debounce, cancel, cache, keyboard a11y, highlight)
- Chat application (WebSocket, optimistic send, ordering, unread counts, virtualised history)
- Image carousel / gallery (lazy load, preload next, swipe, a11y)
- Collaborative doc editor (CRDT, presence, conflict-free merge, offline)
- Dashboard with live charts (sampling, web workers, canvas vs SVG, refresh strategy)
- AI chat assistant (see file 11)
