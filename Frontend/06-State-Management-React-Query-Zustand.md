# 06 — State Management: React Query (server) + Zustand (client)

One of the most-asked questions: "why did the project pick React Query AND Zustand?" →
because they solve **different state classes**.

---

## 1. The two classes of state (the big idea)

| Class | Example in the project | Owner |
|---|---|---|
| **Server state** | `/me`, transactions list, alerts, dashboards, evidence metadata | **TanStack React Query** |
| **Client state** | sidebar open, theme model, palette visible, form drafts | React state or **Zustand** |

Server state has *unique* problems plain `useState` can't solve: caching, dedupe of the same
request, background refetch, invalidation, retries, per-key race conditions, stale data.
Client state problems — sharing between distant components, minimising re-render scope — are
what a small store solves.

---

## 2. React Query essentials (project-truth version)

Setup (`app/providers.tsx`):

```tsx
const [queryClient] = useState(() => new QueryClient({
  defaultOptions: { queries: { refetchOnWindowFocus: false } },
}));
```

- **`useState(() => …)`** (lazy init) → one client per runtime. Creating it in an expression
  would create a fresh cache per render.
- **`refetchOnWindowFocus: false`** → we have a **STOMP WebSocket pushing live data**; focus
  refetching would just add redundant loads (single source of live truth — same discipline as
  "one write path" in the backend).

### The pieces, in interview order

1. **`queryKey`** = cache address, **hierarchical array**: `["me"]`, `["transactions", page,
   range]`, `["container", uuid]`. Order matters → change a key element = different cache entry
   = fresh fetch. Never put undetermined values (objects) directly in keys, use primitives.
2. **`queryFn`** returns a Promise (our `api<T>()`), throws on error → error state lands on
   `useQuery` → per-page error UI.
3. **`staleTime`** = how long data is *fresh* (no refetch while fresh).
   We set **`staleTime: 5 * 60_000` for `["me"]`** — user role changes rarely; dashboard numbers
   instead have short/no staleTime (live).
4. **`gcTime` / `cacheTime`**: how long unused cache entries survive after subscribers leave —
   lets you come back to a page and still see cached data while refetching.
5. **Lifecycle**: component mounts → useQuery subscribes → fetch if stale → data/error. On
   unmount, subscription ends; cache (not component) owns data. Re-mount while fresh → no refetch.
6. **Invalidation**: `queryClient.invalidateQueries({ queryKey: ["transactions"] })` marks stale +
   refetches active subscribers — used after mutations (approve a review, resolve an alert).
7. **Optimistic updates** (pattern for review flows): `onMutate` → snapshot cache → set new value;
   `onError` → rollback; `onSettled` → invalidate. The backend-idiom analogy: like comfortable
   WAL commit with rollback on failure.
8. **Retries** — default 3 with exponential backoff; we tuned it because `api()` already handles
   401-refresh-replay (07).

### Detail-page pattern with `useQuery` + `useParams`

```tsx
const { uuid } = useParams();
const { data, error } = useQuery({
  queryKey: ["transaction", uuid],
  queryFn: () => api(`/api/v1/transactions/${uuid}`),
  cacheTime: 5 * 60 * 1000,  // revisits show stale data while refetching (no ghost flash)
  enabled: !!uuid,
});
```

---

## 3. Zustand essentials (and why not Context/Redux)

- Store = one hook (no Provider wrapping = zero boilerplate):

```ts
type UiState = { sidebarOpen: boolean; paletteOpen: boolean;
                 toggleSidebar: () => void; setPaletteOpen: (b: boolean) => void; };
const useUi = create<UiState>()((set) => ({
  sidebarOpen: true, paletteOpen: false,
  toggleSidebar: () => set((s) => ({ sidebarOpen: !s.sidebarOpen })),
  setPaletteOpen: (b) => set({ paletteOpen: b }),
}));
```

- **Selector subscription**: `const open = useUi((s) => s.sidebarOpen);` → component re-renders
  **only when that slice changes** (Context re-renders all consumers on every value change; this
  is the killer reason we chose zustand).
- `get()`/`set()` outside components too (store actions in `CommandPalette` global hotkey
  listeners, WebSocket `onmessage` writers for alert badges).
- **`persist` middleware** (localStorage) for preference slices (theme, collapsed sidebar) — with
  keys using version migration. Never persist tokens.

**Discipline we mention in interviews:** zustand stores hold *state*, not server data. The
moment something is "a list from the API", it becomes a query, not a store field.

---

## 4. Put-it-together mapping table (learn to quote)

| App need | Solution used | Why |
|---|---|---|
| "who am I" across 20 pages | React Query `["me"]` + `useMe()` | one fetch, 5min staleTime |
| sidebar collapsed? | zustand `sidebarOpen` (+persist) | client-only, selector-render |
| dashboard KPIs | React Query, low/no staleTime | mostly-fresh data, shared cache |
| theme (dark/light) | zustand + `applyTheme()` writes `data-theme` on `<html>` | DOM attr + persist; FOUC solved via init script (09) |
| live alert counts | **STOMP push** → zustand badges / RQ invalidate | sockets own push semantics |
| command palette filter | zustand `paletteOpen` + local `useState` filter | cheap, local, ephemeral |
| login form fields | `useState` | truly local |

---

## 5. Q&A

**Q: What is "server state" and why not put it in Context?**
A: It's state that originates outside the app — caching/deduping/invalidating it is a library
problem, not business logic. React Query solves that generically; Context only ships values.

**Q: How do two pages show the same data without double-fetch?**
A: Same `queryKey` → same cache entry; React Query dedupes in-flight requests too.

**Q: invalidate vs setQueryData?**
A: invalidate = "ask the server" (post-write refetch, our default), setQueryData = "trust client"
(optimistic pattern, with rollback on error).

**Q: How to avoid over-render with big stores?**
A: Selector-per-field subscriber model, split stores by domain, don't subscribe to objects you
create inline in components.

**Q: zustand vs redux toolkit vs context?**
A: zustand ≈ external-store hook, selector subscriptions, no providers/actions middleware —
cheapest of the three for our scale; RTK when a team wants devtools, normalization, middleware,
and opinions; Context when state is low-frequency config-like (auth checkpoint, theme default).
