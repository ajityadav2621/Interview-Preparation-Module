# 06 — State Management & Data Fetching

> The most common senior mistake is treating **server data** like **client state**. Separate them and most "state management" problems disappear.

**Go deeper:** [16 — API integration end-to-end](16_api-integration-end-to-end.md) · [17 — React deep dive](17_react-deep-dive-data-flow.md) · [19 — Application architecture](19_frontend-application-architecture.md)

---

## 1. The four kinds of state

```mermaid
flowchart TB
  ST["Application state"] --> SV["Server state<br/>users, orders, products<br/>owned by backend, can be stale"]
  ST --> CL["Client / UI state<br/>modal open, selected tab, theme"]
  ST --> URL["URL state<br/>filters, page, search query<br/>shareable + survives refresh"]
  ST --> FM["Form state<br/>draft values, validation errors"]
  SV --> T1["TanStack Query / SWR / RSC fetch"]
  CL --> T2["useState, Zustand, Jotai"]
  URL --> T3["searchParams, nuqs"]
  FM --> T4["React Hook Form + Zod, Server Actions"]
```

**Rule of thumb:** if it came from the server, it belongs in a **server-state cache**, not in Redux/Zustand.

---

## 2. How a server-state cache works internally (TanStack Query)

```mermaid
sequenceDiagram
  participant C as Component
  participant Q as Query cache
  participant A as API
  C->>Q: useQuery(['user', 1])
  alt cached and fresh
    Q-->>C: return cached data, no request
  else cached but stale
    Q-->>C: return stale data immediately
    Q->>A: background refetch
    A-->>Q: new data
    Q-->>C: re-render with fresh data
  else not cached
    Q->>A: fetch (deduplicated across components)
    A-->>Q: data
    Q-->>C: render
  end
```

Key ideas: **query keys**, **stale-while-revalidate**, **request deduplication**, **cache invalidation after mutations**, **garbage collection of unused queries**, **retry with backoff**.

```tsx
const { data, isPending, error } = useQuery({
  queryKey: ["orders", { status, page }],   // key includes every input
  queryFn: ({ signal }) => api.orders({ status, page }, { signal }),
  staleTime: 30_000,
});

const qc = useQueryClient();
const mutation = useMutation({
  mutationFn: api.updateOrder,
  // Optimistic update with rollback
  onMutate: async (next) => {
    await qc.cancelQueries({ queryKey: ["orders"] });
    const prev = qc.getQueryData(["orders", { status, page }]);
    qc.setQueryData(["orders", { status, page }], (old) => patch(old, next));
    return { prev };
  },
  onError: (_e, _next, ctx) => qc.setQueryData(["orders", { status, page }], ctx?.prev),
  onSettled: () => qc.invalidateQueries({ queryKey: ["orders"] }),
});
```

---

## 3. Client state: keep it small

```ts
// Zustand: tiny store, selector-based subscriptions (only re-render on the slice you read)
import { create } from "zustand";
type UI = { sidebarOpen: boolean; toggle: () => void };
export const useUI = create<UI>((set) => ({
  sidebarOpen: true,
  toggle: () => set((s) => ({ sidebarOpen: !s.sidebarOpen })),
}));
const open = useUI((s) => s.sidebarOpen);
```

| Tool | When |
|---|---|
| `useState` / `useReducer` | Local to a component tree |
| Context | Rarely-changing globals (theme, locale, current user) |
| Zustand / Jotai | Frequently-changing global UI state |
| Redux Toolkit | Large legacy apps, complex event logs, time-travel debugging needs |
| URL | Anything a user may want to share or bookmark |

---

## 4. Avoiding request waterfalls

```mermaid
flowchart LR
  subgraph Bad["Waterfall: 3 round trips in sequence"]
    a1["fetch user"] --> a2["then fetch orders"] --> a3["then fetch recommendations"]
  end
  subgraph Good["Parallel: 1 round trip of latency"]
    b1["fetch user"]
    b2["fetch orders"]
    b3["fetch recommendations"]
  end
```

Fixes: `Promise.all`, fetch in Server Components at the route level, prefetch on hover/viewport, a **BFF** endpoint that aggregates calls, GraphQL for shaped queries.

---

## 5. Real-time data

| Need | Use |
|---|---|
| Server → client updates (notifications, LLM tokens) | **SSE** — simple, HTTP, auto-reconnect |
| Two-way, low latency (chat, multiplayer cursors) | **WebSocket** |
| Infrequent updates | Polling with `refetchInterval` |
| Collaborative editing | CRDTs (Yjs, Automerge) over WebSocket |

---

## 6. Interview questions

1. **Redux vs React Query?** — Different jobs: React Query is a server-state cache; Redux is a client-state container. Most apps need far less Redux once server state moves out.
2. **How do you implement optimistic UI?** — Update cache immediately, keep a snapshot, roll back on error, re-validate on settle.
3. **How do you handle race conditions in search-as-you-type?** — Debounce, abort the previous request with `AbortController`, and/or key queries by the term so stale responses are ignored.
4. **Where do you keep filter state?** — In the URL, so it's shareable, back-button friendly and SSR-able.
