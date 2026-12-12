# Frontend — React → Next.js → Tailwind CSS → shadcn/ui

Interview preparation notes for the **frontend stack actually used in the ccr-gate-ai project**.
Everything here is grounded in the real code we shipped (`frontend/src/...`), not generic theory —
so every answer can be backed with "in my project we did X, here's why".

## Stack used in the project (memorise this table)

| Layer | Tech | Where it lives in the project |
|---|---|---|
| Framework | **Next.js 14 (App Router)** + React 18 + TypeScript 5 | `frontend/src/app`, route group `(app)` |
| Styling | **Tailwind CSS 3.4** + CSS-variable design tokens | `tailwind.config.ts`, `src/styles/tokens.css` |
| UI kit | **shadcn/ui** (Radix + CVA + cn) | `src/components/ui/*` (button, dialog, table, card, badge, tooltip…) |
| Icons | lucide-react | everywhere |
| Server state | **TanStack React Query 5** | `src/app/providers.tsx`, `src/lib/useMe.ts` |
| Client state | **Zustand 5** | nav/theme store |
| Auth | in-memory access token + httpOnly refresh cookie | `src/lib/auth.ts`, `src/lib/api.ts` |
| Realtime | **STOMP over SockJS (WebSocket)** | live/alerts pages |
| Streaming video | MJPEG camera streams | `src/components/MjpegStream.tsx` |
| Fonts | next/font (Geist + Geist Mono) | `src/app/layout.tsx`, `src/app/fonts/` |
| Deploy | Docker (standalone output), eslint-config-next | `frontend/Dockerfile` |

## Pages we actually shipped (resume ammo)

- Route group `(app)`: `dashboard`, `transactions/[uuid]`, `containers/[no]`, `trucks`,
  `damage`, `hazardous`, `holds`, `alerts`, `review`, `live` (cameras), `video-analysis`,
  `reports`, `analytics`, `profile`, `admin/*` (users, sites, cameras, models, licence,
  health, audit, integrations, settings)
- Public: `login`, root `not-found.tsx`
- Shared shell: `AppShell`, `Sidebar`, `TopBar`, `CommandPalette`, `AdminGate`, `LicenceGate`,
  `StatusChip`, `DateRangeFilter`, `MiniChart`, `EvidenceImage`

## Learning path (read in this order)

1. **01-React-Fundamentals.md** — JSX, virtual DOM, reconciliation, keys, state, controlled inputs
2. **02-React-Advanced-Hooks.md** — effects & race conditions, custom hooks, memo, refs, portals
3. **03-Next.js-App-Router.md** — RSC vs client components, route groups, dynamic routes, layouts
4. **04-Tailwind-CSS.md** — utility-first, tokens, dark mode, `cn()` and tailwind-merge
5. **05-shadcn-UI.md** — Radix + CVA anatomy, `asChild`/Slot, theming with CSS variables
6. **06-State-Management-React-Query-Zustand.md** — server vs client state split
7. **07-API-Auth-WebSocket.md** — `api()` wrapper, silent token refresh + replay, STOMP live feed
8. **08-Frontend-Coding-Questions.md** — hands-on code questions with dry runs
9. **09-Scenario-Based-Questions.md** — debugging / production scenarios, exactly like our Java folders
10. **10-Project-Defense-Gate-AI-Frontend.md** — how to talk about the project in the interview
11. **11-Rapid-Fire-Top-50.md** — one-liners for the last-minute sweep

## The 5 answers you must be able to give cold

1. **"Why React Query + Zustand?"** → server state (fetch + cache + invalidation) vs client/UI
   state (local, small) are different problems; React Query handles dedupe, staleTime, retries;
   Zustand replaces Context for stores with selector-level subscriptions.
2. **"Why Next.js App Router?"** → file-system routing with layouts that don't remount, server
   components for a smaller bundle, route groups to keep `/login` outside the app shell…
3. **"Why shadcn/ui, not a component library?"** → the code is copied into the repo and owned by
   us; Radix supplies accessibility & behaviour; CVA + Tailwind supplies variants & theming.
4. **"Why is the access token in memory, not localStorage?"** → XSS-proof (no token in
   stealable storage), refresh token in an httpOnly cookie; on 401 we refresh once and replay
   the original request, so no code path needs to know about tokens.
5. **"Why `refetchOnWindowFocus: false` and `cache: 'no-store'`?"** → live data arrives via the
   STOMP WebSocket; we don't bet on double sources of truth, same as our backend: explicit,
   measurable invalidation.
