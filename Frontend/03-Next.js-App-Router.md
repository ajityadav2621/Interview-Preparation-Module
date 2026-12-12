# 03 — Next.js 14 App Router (as used in the project)

Project = Next.js **14.2.27**, App Router under `frontend/src/app`, React 18, TS 5,
standalone Docker output. This file = everything interviewable about App Router + our choices.

---

## 1. Why Next.js (over CRA / plain Vite SPA)

| Need | Next answer |
|---|---|
| Routing without a router config | file-system routing (`app/**/page.tsx`) |
| Pages that must be fast on first paint | server components / streaming |
| Shared shell that never remount | `layout.tsx` at any nesting level |
| One public URL per data record | dynamic routes `[uuid]`, `[no]` |
| Ops (docker, prod build, lint) baked in | `next build`, `output: 'standalone'` |
| Same origin for `/api/*` (cookie auth) | `rewrites` proxy in `next.config.mjs` |

Interview one-liner: "App Router gave us file-based routing, layouts, route groups for the auth
shell, and a same-origin API proxy for httpOnly refresh cookies — a plain SPA can't do cookie
auth cleanly without a reverse proxy anyway."

---

## 2. File conventions (know cold)

```
src/app/
 ├ layout.tsx        # root layout: <html>, fonts, Providers
 ├ not-found.tsx     # 404 UI (no route matches)
 ├ page.tsx          # localhost root
 ├ providers.tsx     # React Query provider (client)
 ├ fonts/            # next/font local: Geist VF + Geist Mono VF
 ├ login/page.tsx    # public page (outside shell)
 └ (app)/            # route group = no URL segment
    ├ layout.tsx     # AppShell + Sidebar + TopBar for ALL pages below
    ├ dashboard/page.tsx
    ├ transactions/[uuid]/page.tsx   # detail — url param from useParams()
    ├ containers/[no]/page.tsx
    ├ admin/{users,sites,cameras,models,licence,health,audit,integrations,settings}/page.tsx
    └ live/page.tsx
```

Conventions to recite: `page.tsx` = route UI; `layout.tsx` = **persisted across navigation**
(never unmounts for children); `template.tsx` = layout that *does* remount per navigation;
`loading.tsx` / `error.tsx` = automatic Suspense / ErrorBoundary per segment;
`not-found.tsx`; `route.ts` = server API handler.

Why our layout never flashes: `(app)/layout.tsx` holds the shell; navigating `/dashboard` →
`/alerts` keeps it mounted and only swaps the child page element.

---

## 3. Route groups `(app)` — the exact reason we used one

- `(parentheses)` in the segment name declares a route group that **does not appear in the URL**.
- We grouped everything that needs the authenticated shell under `(app)` and left `/login`
  outside → login cannot ever inherit the AdminGate/Sidebar chrome.
- Also forces the discipline: any page that needs `AppShell` must live in the group — newbie-
  proof.

Interview micro-story: "Route group `(app)` is purely organisational — same URL space, shared
layout, zero URL sprawl. It also let `login` stay outside the shell without a conditional
render inside the shell."

### Dynamic routes

- `transactions/[uuid]/page.tsx` → `/transactions/{uuid}`; `useParams()` (client) or
  `params` prop (server) gives the value. Same for `[no]` (container number).
- **Catch-all `[...slug]`** / optional `[[...slug]]` exist too (we didn't need them).
- Access control is layered: `AdminGate` (role) + `LicenceGate` (feature) components render
  blocking UI for admin sub-routes — client-side gating on top of backend authorisation.

---

## 4. Server components vs client components

| | Server Component | Client Component |
|---|---|---|
| Runs on | server (build or request) | browser |
| Can fetch secrets/db | ✅ | ✗ |
| Interactivity (state, effects, events) | ✗ | ✅ |
| JS shipped | none | whole bundle |
| Data-fetching | await directly | fetch in effects / React Query |

- **Everything interactive is client.** Our pages are client-heavy because almost every screen
  is a dashboard on live data — hence `"use client"` + React Query + STOMP rather than heavy
  server rendering. A server-rendered live dashboard would just re-hydrate into the same thing.
- Server components shine for static shells — our root `layout.tsx` is fine server-side while
  `providers.tsx` is `"use client"`.
- The rule: `"use client"` at the **boundary, not the leaf** — children imported by a client
  component become client automatically. The component stays "server" until it needs
  state/event/portal.

**Interview line:** "App Router is fully hybrid: shell server-rendered, interactive islands
client. Our data layer is explicit client fetches with `cache:'no-store'` because the data is
live-by-design; we deliberately didn't rent Next's HTTP cache for it."

---

## 5. Hydration & the `"use client"` boundary

1. Server sends HTML + serialized RSC payload → paint immediately (no JS needed).
2. React "hydrates" — attaches listeners to exactly those DOM nodes.
3. **Hydration mismatch** must be deterministic: no `Date.now()`, `Math.random()`,
   `new Date().toISOString()`, `localStorage` reads during render. Use effects or the
   `<script>` init trick for theme (see 09).

---

## 6. Providers at the root (`app/providers.tsx`)

```tsx
"use client";
export default function Providers({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(() =>
    new QueryClient({ defaultOptions: { queries: { refetchOnWindowFocus: false } } })
  );
  return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
}
```

Three interviewable details:
1. lazy `QueryClient` via `useState(() => …)` → one client per browser session (not per render),
   and it keeps references stable across re-renders.
2. `refetchOnWindowFocus: false` — live data comes from STOMP; focus refetch would double-charge.
3. Provider lives in its own file so the root layout (server) can import a client module with
   `children` prop pattern — the canonical App Router trick.

---

## 7. Fonts & images

- `next/font/local` self-hosts Geist/Geist Mono woff files → `font-family` swapped in via
  Tailwind (`sans: ["var(--font-sans)"]`). Big wins: no external GET and no FOIT/layout shift.
- Images: `next/image` gives formats/size/dimensions; evidence frames are a special case — see
  07 (they need Authorization headers, so we fetch→blob→`<img>`).

---

## 8. Config, proxy, build

- **`next.config.mjs`**: `output: "standalone"` → self-contained server bundle for Docker;
  `rewrites()` maps `source: '/api/:path*'` → backend → same-origin cookies & CORS-free API.
- **Env vars**: `NEXT_PUBLIC_*` is inlined into the **client** bundle (anyone can read it — never
  secrets); plain vars are server-only. (Same class of problem as our backend config profiles.)
- **Build outputs** (Interviews love this): dev compile-on-demand; `next build` static-or-SSR
  analysis, tree-shaken, minified per-route chunks; `next start` runs the built app.
- Tests via `next lint`/eslint-config-next: catches `<img>`, missing keys, hydration risks.

---

## 9. Q&A

**Q: layout vs page vs template?** Layout persists across child navigation; template remounts;
page defines route UI. `(app)/layout.tsx` persists — our shell never re-mounts per route.

**Q: how do you pass data down in App Router if layout is server and page client?** Children:
`<Layout><Providers>{children}</Providers></Layout>` — server can compose client.

**Q: what's an RSC payload / streaming?** The serialized server-rendered fragment; with
Suspense, Next ships the shell first and streams each boundary as it resolves.

**Q: When would you switch to SSR for our pages?** When live-push STOMP is gone or for SEO
public pages+LCP on first paint — dashboards with sockets don't benefit much beyond shell.

**Q: Why keep `not-found.tsx` instead of an error boundary?** URL-level fallback for unmatched
routes; render errors inside a route go to `error.tsx` — two distinct failure classes.
