# 04 — React Internals & Patterns

> Seniors don't just use hooks — they can explain **when React renders, why, and how to stop it rendering when it shouldn't**.

**Go deeper:** [17 — React deep dive](17_react-deep-dive-data-flow.md) · [16 — API integration end-to-end](16_api-integration-end-to-end.md)

---

## 1. Mental model in one line

> **UI = f(state).** You describe what the UI should look like for a given state; React works out the minimum DOM changes.

```mermaid
flowchart LR
  S["State / props change"] --> R["Render phase<br/>call components, build new virtual tree<br/>(pure, can be paused)"]
  R --> D["Reconcile / diff<br/>old fiber tree vs new"]
  D --> C["Commit phase<br/>apply DOM changes<br/>(sync, cannot be paused)"]
  C --> E["Run effects<br/>useLayoutEffect then useEffect"]
```

---

## 2. Fiber — how it works internally

- Each component instance is a **fiber node**: a JS object with `type`, `props`, `state`, pointers to `child`, `sibling`, `return` (parent).
- React keeps **two trees**: `current` (on screen) and `workInProgress` (being built). On commit they swap — "double buffering".
- Rendering is split into **units of work**, so React can pause, yield to the browser, and resume — this is what makes **concurrent rendering** (`startTransition`, `Suspense`) possible.
- Updates have **priority lanes**: a keystroke (sync lane) beats a transition (low lane).

```mermaid
flowchart TB
  App["App fiber"] -- child --> Header["Header fiber"]
  Header -- sibling --> List["List fiber"]
  List -- child --> Item1["Item fiber"]
  Item1 -- sibling --> Item2["Item fiber"]
  Item2 -- return --> List
```

**Professional explanation:** "React 16+ replaced the recursive stack reconciler with Fiber — a linked-list tree that can be walked incrementally. That lets React interrupt low-priority rendering to handle user input, which is the foundation for transitions and Suspense."

---

## 3. Reconciliation rules (the diff)

1. Different element **type** → throw away the subtree and rebuild.
2. Same type → keep the DOM node, update changed props.
3. Lists → match children by **`key`**.

```jsx
// BAD: index as key — reordering corrupts input state
{todos.map((t, i) => <TodoRow key={i} todo={t} />)}
// GOOD: stable id
{todos.map(t => <TodoRow key={t.id} todo={t} />)}
```

---

## 4. When does a component re-render?

```mermaid
flowchart TB
  A["Its own state changes"] --> RR["Component re-renders"]
  B["Its parent re-renders<br/>(even if props are equal!)"] --> RR
  C["A context it reads changes"] --> RR
  D["A store it subscribes to changes"] --> RR
```

**How to stop unnecessary renders — in order of preference**
1. **Move state down** (keep state close to where it's used).
2. **Lift content up** — pass expensive children as `children` props so they don't re-render.
3. Split contexts (one context per concern) or use a selector-based store (Zustand).
4. `React.memo` + stable props (`useCallback`, `useMemo`).
5. React Compiler (React 19 era) auto-memoises — know it exists, and that it relies on following the Rules of React.

---

## 5. Hooks — what each is really for

| Hook | Use it for | Common mistake |
|---|---|---|
| `useState` | Local UI state | Storing derived data (compute it instead) |
| `useReducer` | Complex state transitions | — |
| `useEffect` | **Syncing with external systems** (subscriptions, DOM APIs) | Using it to fetch data or derive state |
| `useLayoutEffect` | Measure DOM before paint | Overuse blocks paint |
| `useRef` | Mutable value that doesn't trigger render, DOM refs | Reading `ref.current` during render |
| `useMemo` / `useCallback` | Expensive calc / stable identity for memo children | Wrapping everything "just in case" |
| `useTransition` | Mark an update as non-urgent | — |
| `useDeferredValue` | Lagging copy of a value for heavy UIs | — |
| `useOptimistic` (19) | Show result before server confirms | Forgetting rollback |
| `use` (19) | Read a promise or context, works with Suspense | — |
| `useActionState` (19) | Form + Server Action state | — |

**Custom hook example**

```tsx
function useDebouncedValue<T>(value: T, ms = 300) {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);   // cleanup = cancel the stale timer
  }, [value, ms]);
  return v;
}
```

---

## 6. Patterns architects talk about

| Pattern | Idea | Example |
|---|---|---|
| **Composition over config** | Pass components, not 30 boolean props | `<Card><Card.Header/>…</Card>` |
| **Compound components** | Parent shares state via context | `<Tabs><Tabs.List/><Tabs.Panel/></Tabs>` |
| **Headless components** | Logic without styles; you bring the markup | Radix UI, TanStack Table |
| **Container / presentational** | Data fetching separate from rendering | Server Component fetches, Client Component renders interaction |
| **Error boundaries** | Isolate crashes | One per route + one per widget |
| **Suspense boundaries** | Isolate loading | Stream slow sections independently |

```tsx
<ErrorBoundary fallback={<WidgetError />}>
  <Suspense fallback={<WidgetSkeleton />}>
    <RevenueWidget />
  </Suspense>
</ErrorBoundary>
```

---

## 7. Interview questions

1. **Virtual DOM — is it fast?** — It's not faster than hand-written DOM updates; it's a *predictable* way to get *good enough* updates from declarative code. The real win is the programming model.
2. **Why are keys important?** — They give list items identity across renders so state and DOM are preserved correctly.
3. **Why does `useEffect` run twice in dev?** — StrictMode mounts, unmounts and remounts to expose missing cleanups.
4. **Controlled vs uncontrolled inputs?** — Controlled: React state is the source of truth. Uncontrolled: DOM holds it, read via ref or `FormData` (common again with Server Actions).
5. **How would you debug a slow React page?** — React Profiler → find components with long or frequent renders → check why (parent render, context, new object props) → fix with state colocation, memo, virtualisation, transitions.
