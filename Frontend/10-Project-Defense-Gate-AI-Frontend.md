# 10 — Project Defense: ccr-gate-ai Frontend (say this in the interview)

This file is for the "explain your project" segment. Grounded in the real code
(`frontend/src/**`), in STAR-friendly phrasing.

---

## 1. The 30-second elevator version

> "The product is an AI gate-automation platform for container yards: cameras + machine learning
> identify trucks, containers and damage at the gate, and the React frontend is the operator's
> screen for reviewing AI decisions, managing sites, cameras, users, licences and live gate
> events. The frontend is a **Next.js 14 App Router app with React 18 and TypeScript**, styled
> with **Tailwind + shadcn/ui**, data through **React Query**, live push via **STOMP over
> SockJS**, tokens in memory with silent refresh, and Zustand for shell UI state."

Then: "I can walk you through the folder structure, the auth flow, or any tricky bug — pick one."

---

## 2. File/folder structure you can recite

```
src/app/
 ├ layout.tsx          # <html>, fonts (Geist via next/font), Providers
 ├ providers.tsx       # React Query client (useState lazy init)
 ├ login/page.tsx      # public page, outside the shell
 ├ not-found.tsx
 └ (app)/              # route group → authenticated shell
    ├ layout.tsx       # AppShell(Sidebar + TopBar) around every page
    ├ dashboard/page.tsx, alerts, review, damage, hazardous, holds,
    ├ transactions/[uuid]/page.tsx     # dynamic detail
    ├ containers/[no]/page.tsx
    ├ live/page.tsx                    # cameras, STOMP, MJPEG
    └ admin/{users,sites,cameras,models,licence,health,audit,integrations,settings}
src/components/
 ├ AppShell.tsx          # grid: Sidebar | TopBar | children
 ├ Sidebar.tsx / TopBar.tsx  # nav + user menu, licence/role-aware items
 ├ CommandPalette.tsx    # Ctrl+K navigation
 ├ AdminGate.tsx, LicenceGate.tsx   # role/feature render gates
 ├ StatusChip.tsx, DateRangeFilter.tsx, MiniChart.tsx, EvidenceImage.tsx,
 ├ MjpegStream.tsx       # camera live view
 └ ui/                   # shadcn: alert badge button card dialog dropdown-menu input label
                         #        separator skeleton table tooltip
src/lib/
 ├ api.ts                # fetch wrapper: envelope unwrap, 401→refresh→replay, blob/download
 ├ auth.ts               # useAuthRedirect, in-memory token store
 ├ useMe.ts              # useQuery(["me"], staleTime 5m)
 ├ theme.ts              # applyTheme/selectTheme (data-theme attribute)
 ├ nav.ts, iso6346.ts, utils.ts (cn)
src/styles/tokens.css    # CSS variables per theme — single source of truth
tailwind.config.ts       # semantic colors → var(--…), darkMode: selector [data-theme=dark]
```

**Phrase:** "App-code in `app/`, reusable primitives in `components/ui/`, domain widgets beside
them, and all side-effects in `lib/` — the layering mirrors backend layers: api/auth are our
services, ui components are our models."

---

## 3. The four flows to narrate (choose per interviewer)

### A. Login → shell flow
1. `login/page.tsx`: controlled form; POST `/auth/login` via `api()` → `{accessToken}` memory +
   refresh cookie (httpOnly, same-origin via Next rewrites) → `router.replace('/dashboard')`.
2. `(app)/layout.tsx` runs `useAuthRedirect()` on reload: `/auth/me` (mem token) → 401 → single
   refresh → in, or out to `/login`; a fullscreen loader hides the shell till `checked` so no
   content flash of broken state.
3. `useMe()` gives `{username, role, siteId}` with 5-min staleTime — reused by Sidebar, TopBar,
   `AdminGate`.

### B. Live gate feed (the differentiator — tell it slowly)
1. STOMP/SockJS client at module scope; `subscribe('/topic/gate-events.' + siteId)` in
   `onConnect`; heartbeats; reconnect with backoff on close.
2. Each message: normalize → **dedupe by event id** into a store (ring buffer of ~200) → badge
   counter update + targeted `invalidateQueries` for list pages.
3. Camera cell renders `MjpegStream` (blob/jpeg multipart `<img>`), with revoke-on-unmount, so
   the operator's dashboard stays under memory pressure.
4. Interview angle: "the state machine is external: socket owns push semantics, store owns
   bounded state, React owns rendering; nothing polls."

### C. Transaction review (CRUD + invalidations)
1. List: `useQuery(["transactions", page, range])` server-paginated (`keepPreviousData`) +
   `DateRangeFilter` (debounced) — no client-side giant arrays.
2. Detail `/transactions/[uuid]`: one query per record key + evidence images via `apiBlob` →
   object URL, revoked on unmount.
3. Actions (approve/flag): `useMutation` → `onSuccess` invalidate exact keys; optimistic for
   toggles, blocking for destructive ones; `downloadFile` for exports (Content-Disposition).

### D. Admin + licences (authorization UX)
1. Nav items filtered by role/licence; routes themselves wrapped in `AdminGate`/`LicenceGate` —
   client gating is UX, backend authorization is truth.
2. `health`/`audit`/`integrations` pages reuse table + badge token styles — consistency without
   new CSS.

---

## 4. Tricky things YOU personally worked on (pick 3 as your "war stories")

1. **Silent refresh + replay**: first request 401 mid-page → refresh → same request retried —
   no user-session interruption. Are you careful about concurrent 401s? Yes: single-flight
   refresh promise (described as backlog item).
2. **Blob URL memory discipline** on the gallery: revokeObjectURL lifecycle.
3. **STOMP dedupe + bounded buffer** after reconnect overlap.
4. **FOUC dark-theme fix** with init script before first paint.
5. **`downloadFile` Content-Disposition parsing** — the "invisible <a download>" trick.

---

## 5. What you'd improve / do with more time (say this proactively)

- Unit tests with React Testing Library for gates + auth redirect flows; Playwright for the
  login→shell path.
- Single-flight refresh + scheduled proactive refresh before token expiry.
- Virtualize long feed tables; add an error-boundary per widget.
- Move reviews flows to `useInfiniteQuery` for keyboard-driven reviewers.
- design-tokens pipeline: open-source theme vars consuming a design file (single generator).

Diffident honesty beats fake perfection — interviewers drill here.

---

## 6. Resume bullet phrasing (frontend)

> Built the operator frontend for an AI container-gate platform with **Next.js 14 (App Router),
> React 18, TypeScript, Tailwind CSS and shadcn/ui**; implemented token-based auth with silent
> refresh-and-replay, per-feature licence gates, live gate-event dashboards over STOMP/SockJS
> with dedupe and bounded buffers, and a file-download/evidence-image pipeline using Blob URLs
> with proper lifetime management.

---

## 7. Rapid defense Q&A

**"Why client components when Next has server components?"**
Dashboards are interactive on live data; RSC would re-render server-side anyway after state
changes. We keep server components for the static shell and hydrate interactive islands.

**"Why not Material UI / Ant Design?"**
Our design system is token-driven dark/light; shadcn keeps source in-repo, no theme override
wrestling, works with Tailwind utilities directly.

**"Why React Query at all — fetch in useEffect is fine?"**
Caching per key, dedupe of the same request, keepPreviousData, invalidations, retries, and error
states — hand-rolling that per screen is a mini-framework; consistency leaks otherwise.

**"Why in-memory token; is reload annoying?"**
Reload still works: httpOnly refresh cookie re-establishes the token via one refresh call in
`useAuthRedirect`; JS-visible storage disappears.

**"What if the socket reconnects and duplicates events?"**
Dedupe by id in the store (overwrite semantics), bounded ring buffer, server resends a bounded
recent set; React Query invalidates authoritative lists.
