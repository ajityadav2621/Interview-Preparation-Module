# 11 — Rapid-Fire Top 50 (one-liners for the final sweep)

Use as a self-test: cover the answer, recite from memory.

## React (1–16)

1. **Reconciliation?** Diffing new vs old element tree with O(n) heuristics: type change = rebuild
   subtree; lists matched by key.
2. **Keys?** Stable identity for siblings; index keys break on reorder/insert — we key by uuid.
3. **Render vs commit?** Render = call functions & diff; commit = minimal DOM patch.
4. **Why one root element?** JSX compiles to a single parent object.
5. **Controlled input?** Value from state, onChange writes state — React is source of truth.
6. **Automatic batching?** Multiple setStates in one tick (even async callbacks) collapse into one
   render (React 18).
7. **Props vs state?** Props = passed/readonly from parent; state = component-private.
8. **Lifting state up?** Move sharing state to the closest common parent; children controlled.
9. **When does a component re-render?** Own state change, parent re-render, consumed context change.
10. **useEffect for?** Sync with external systems (fetch, sockets, timers, DOM attributes).
11. **Cleanup in effect?** Cancel async guards, clear timers, unsubscribe, revoke object URLs.
12. **Stale closure?** Callback captured old render's value → fix deps, updater form, refs-to-latest.
13. **StrictMode double render?** Dev-only mount→unmount→mount to expose effect bugs.
14. **forwardRef why?** Pass refs through wrapper components (all shadcn components do).
15. **Portal why?** Render DOM elsewhere but keep React context (modals above shell).
16. **Error boundary catches?** Render-phase errors in children — NOT events/effects/async.

## Hooks deep (17–24)

17. **Rules of hooks?** Top-level only, unconditional, only in React functions.
18. **Why?** Hooks are index-addressed slots on the fiber.
19. **useMemo vs useCallback?** Value identity vs function identity.
20. **React.memo when?** Frequent parent renders + heavy child + stable props.
21. **useReducer when?** Multi-field/transition-dependent updates; reducer = pure state machine.
22. **useRef use?** DOM access, latest-value mirror, retain IDs — no re-render on change.
23. **useLayoutEffect when?** Measure/mutate DOM before paint; rare.
24. **useSyncExternalStore for?** Subscribing to external stores (zustand built on this pattern).

## Next.js (25–36)

25. **App Router layout vs page?** Layout persists across child navigations; page swaps.
26. **Route group?** `(app)` = shares layout, invisible in URL.
27. **Dynamic segment?** `[uuid]/page.tsx` → `useParams()`/`props.params`.
28. **"use client" where?** At the boundary component; leaves of it are client automatically.
29. **Server components can't?** useState/useEffect/event handlers/browser APIs.
30. **Hydration?** Attaching React listeners to server-rendered HTML; must be deterministic.
31. **loading.tsx / error.tsx?** Auto Suspense/ErrorBoundary per route segment.
32. **not-found.tsx?** 404 UI for unmatched routes.
33. **NEXT_PUBLIC_?** Inlined into the client bundle — no secrets there.
34. **next/font?** Self-hosted, preloaded, zero layout shift; we use Geist + Geist Mono.
35. **output: standalone?** Self-contained production server bundle for Docker.
36. **Why the /api proxy rewrites?** Same origin for httpOnly refresh cookie + no CORS pain.

## Tailwind (37–44)

37. **content?** Globs defining files the JIT scanner reads for class names.
38. **Never do what with classes?** Dynamic template strings (`bg-${c}-500`) — the scanner can't
    see generated literals.
39. **cn()?** clsx + tailwind-merge → conditional classes with conflict resolution (last wins).
40. **Our dark mode strategy?** `darkMode: ["selector", "[data-theme=dark]"]` + token swap.
41. **Token layering?** CSS variables define semantic colors; Tailwind maps utilities to vars;
    components use utilities — theme swap without recompilation.
42. **focus-visible?** a11y ring style only for keyboard focus, not mouse click.
43. **tailwindcss-animate?** Plugin keyframes used by Radix `data-state` transitions.
44. **Arbitrary value?** Square brackets (`bg-[var(--primary-hover)]`, `h-[3.5rem]`).

## shadcn/ui (45–50)

45. **shadcn/ui is not?** A npm component library — CLI-copied source you own.
46. **Radix role?** Headless, accessible, keyboard-managed behavior primitives.
47. **CVA?** Typed variant matrix (variant × size) → className function.
48. **asChild/Slot?** Render the child element with the component's props/classes merged.
49. **Dialog gives you?** Portal, focus trap + restore, ESC/overlay close, aria roles, scroll lock.
50. **Why forwardRef + displayName in every ui/ file?** Ref passing + correct name in devtools/
    a11y tree.

## Bonus — data & auth (51–56)

51. **queryKey?** Cache address; hierarchical primitive arrays; change = different entry.
52. **staleTime vs gcTime?** Fresh window vs how long unused cache survives.
53. **invalidateQueries?** Mark stale + refetch active subscribers (post-mutation default).
54. **Optimistic update?** onMutate sets cache → onError rolls back → onSettled invalidates.
55. **Why memory token?** XSS can't exfiltrate JS memory; httpOnly refresh cookie restores it.
56. **STOMP over raw WS?** Pub/sub semantics, subscription routing, acks — Spring native.

---

## Table answers ready to expand

| One-liner trigger | First sentence, then story |
|---|---|
| "Tell me about React Query." | Server-state cache with keyed entries… |
| "Why zustand?" | Selector-level subscriptions without provider ceremony… |
| "Explain your auth flow." | Memory token + httpOnly refresh + replay… |
| "What did you add for live data?" | STOMP… dedupe… bounded buffer… invalidate… |
| "How would you improve it?" | Tests, single-flight refresh, virtualization… |
