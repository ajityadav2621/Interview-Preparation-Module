# 02 — React Advanced: Hooks, Effects, Memo, Portals (as used in the project)

---

## 1. useEffect — the parts interviews drill on

`useEffect(fn, deps)` runs after commit (asynchronously, doesn't block paint). It exists for
**synchronising with external systems**: HTTP, WebSocket, timers, DOM attributes.

Rules we actually follow (see `lib/auth.ts` and `lib/useMe.ts`):

1. **Deps = everything reactive inside.** Missing → stale closures; lies → bugs. Display-level
   re-renders don't need re-auth — `useAuthRedirect` depends on `[pathname, isPublic, router]`.
2. **Always clean up**: return a teardown (`cancelled = true`, unsubscribe, `clearInterval`,
   `revokeObjectURL`). STOMP subscriptions and intervals in `live` page MUST unsubscribe, or
   navigating away leaves a ghost subscription pushing updates into nowhere — a leak plus
   duplicate handlers on re-subscribe.
3. **Guard async race conditions** — the classic interview "tell me about race conditions in
   React": two requests in flight, the slower-first one overwrites newer state. Pattern:

```tsx
useEffect(() => {
  let cancelled = false;                  // per-instance flag
  (async () => {
    const res = await fetch(...);
    if (!cancelled) setState(res);        // apply only if still mounted/current
  })();
  return () => { cancelled = true; };     // cleanup flips it
}, [id]);
```

This exact pattern is in `useAuthRedirect`. The newer-effect-wins rule + cleanup = no out-of-order
state. (Same philosophy as the backend: dedupe/idempotency.)

4. **Dev-mode StrictMode double-invokes mount → unmount → mount** to surface effects that don't
   survive remount. Our code passes because cleanup exists.

**Diagram to draw in the interview:**

```
call page  →  effect #1 (subscribe)  →  user navigates
           →  cleanup #1 (unsubscribe, cancelled=true)
           →  effect #2 (new subscribe)   ← every async cb #1 returns into dead seq
```

---

## 2. Custom hooks = stateful logic extraction

A "hook" is any function starting with `use*` that itself calls hooks; Rules of Hooks apply:
only top level, only unconditional, only React functions (becuase hooks are index-addressed
slots in the fiber node — conditions would reorder them).

Real ones in the project:

- **`useMe()`** — current user via React Query (`["me"]`, staleTime 5 min). One cache entry per
  app → any "who am I?" consumer shares the request. Dedupe for free.
- **`useAuthRedirect()`** — validates token after reload + handles sign-out redirection.
- **`useDebounce(value, delay)`** — see 08; used by search inputs and `CommandPalette`.
- Theme helpers (`applyTheme`, `selectTheme`) live beside hooks in `lib/theme.ts`.

Interview framing: "custom hooks turned our auth/me/theme choreography into one-call, testable
units; pages stop caring how it works."

---

## 3. useContext — and its re-render cost

```tsx
const SiteContext = createContext("SG-01");
// provider sits high in (app)/layout.tsx: <SiteContext.Provider value={siteId}>
const siteId = useContext(SiteContext);   // consumer reads it
```

- Provide `value` → every consumer re-renders when the value object changes.
- Value identity matters: inline object `{ user, setUser }` recreates every render → all
  consumers re-render always. Split contexts (state/stable-callbacks) or memoize with useMemo.
- That re-render-for-all quirk is *why the project keeps stores in Zustand* — zustand subscribes
  at the selector level: only components whose selected slice changed re-render (see 06).

---

## 4. useMemo / useCallback / React.memo — and when NOT to use

| Tool | Memoises | Address the problem of |
|---|---|---|
| `useMemo(fn, deps)` | computed **value** | expensive compute + referential equality |
| `useCallback(fn, deps)` | function identity | child `React.memo` props / effect deps |
| `React.memo(Comp)` | rendered output | parent re-rendering children with same props |

Rules of thumb from the project:

- Don't sprinkle without cause: the dashboard computes small state chips; useMemo there would be
  noise. We memoize **measured** hot paths only (big tables, chart recomputation, context values).
- Referential equality is the real killer: an inline `onClick={() => ...}` passed to a memoized
  row still makes each row re-render → pair memo with `useCallback` or move handlers to a store.

"All memoization = performance cache. As with backend caches: measure, then add."

---

## 5. useRef — the escape hatch

- `useRef(initial)` returns a **mutable box** (`ref.current`), mutation does **not** re-render.
- Uses in project:
  1. **DOM focus** — `CommandPalette` focuses the input when opened; `MjpegStream` holds `video`
     element to attach/detach the live stream.
  2. **Latest value mirror** — classic "stale closure" fix:

```tsx
const latestRef = useRef();
latestRef.current = cb;            // update every render
useEffect(() => {
  const t = setInterval(() => latestRef.current(), 1000);
  return () => clearInterval(t);
}, []);                            // stable effect deps
```

  3. Store `URL.createObjectURL` handles in refs so we can `revokeObjectURL` on unmount (evidence
     image viewer prevents memory leak accumulation with the browser allocating a detached copy).

---

## 6. Portals — render outside the tree

`createPortal(children, domNode)` renders children into **another DOM node** while keeping the
React context tree (context flows normally!). Why we need it:

- Radix Dialog/shadcn `Dialog` portals into `document.body` → escapes parent `overflow/p/z-index`
  (app shell has stacking contexts from sidebars/top bars).
- CommandPalette (Ctrl+K) also mounts ABOVE the shell (see 05 for Radix part). Portals and
  modals: the visual tree ≠ React tree.

---

## 7. Error boundaries

Only **class components** implement `componentDidCatch`/`getDerivedStateFromError` → function
components can't be boundaries (as of React 18). Modern stack:

- Backend exceeds/error → HTTP-layer in `api()` throws Error; React Query surfaces `error`
  per-query (boundary not required for top banner design).
- Section-level `<ErrorBoundary>` for widgets (charts) that can break without killing the page.
- Global `not-found.tsx` for 404 routing (Next handles the route-level boundary).

Interview line: "We chose per-page error state (error object from React Query) over app-wide
boundaries: predictable, styled per context, and testable — similar trade-off to local try/catch
vs global handler in the backend."

---

## 8. lazy() + Suspense

- `React.lazy(() => import('./Heavy'))` + `<Suspense fallback>` code-splits below our initial
  path bundle; Next router already splits per route, so we lazy-load **heavy in-page widgets**
  only (charts, command palette).
- Next App Router's server components do their own streaming; `Suspense` boundaries give
  skeleton-resolved partial hydration.

---

## 9. Summary — hooks cheat sheet (print this)

| Need | Tool | Project example |
|---|---|---|
| Pure render math | `useMemo` | filtered rows for charts |
| Stable callback for memo child | `useCallback` | menu grid |
| read/update DOM | `useRef` | palette focus, MJPEG video |
| external world sync | `useEffect` (+cleanup) | STOMP subscribe, timers |
| "me" shared | `useQuery` in `useMe` | role-based AdminGate |
| async state machine | `useReducer`/RQ mutations | dialogs with pending/saved states |

---

## 10. Q&A

**Q: Why can't hooks live inside conditions or loops?**
A: Hooks are index-addressed invocation slots per fiber. Reordering breaks identity. It's also
why custom hooks MUST start with `use` — static analysis (eslint-plugin-react-hooks) enforces it.

**Q: What's a stale closure? Fix?**
A: Callback captured an old render's variable (e.g. effect dep list outdated). Fix with correct
deps, updater functions, refs-to-latest, or `useSyncExternalStore`.

**Q: Difference between `useEffect` and `useLayoutEffect`?**
A: Layout runs synchronously before paint after DOM mutation (measure/adjust DOM); the normal
one after paint (async world work). We avoid Layout except for measured overlays like tooltip pos.

**Q: What runs first: multiple effects in one component or child's?**
A: Effects run **bottom-up** (children first), and in declaration order per component; cleanups
run top-down before the next effect set.

**Q: When does memo actually help?**
A: Parent renders often, child is memoized-ish/has heavy render, props identity stable. Else noise.
