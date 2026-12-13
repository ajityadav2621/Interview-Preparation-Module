# 03 — Frontend Runtime Flow: How Everything Connects (useState, rendering, sync/async, effects, stores, network)

> Prerequisites: `01_javascript-deep-concepts.md` (closures, references, event loop) and `02_typescript-deep.md`.
> Goal: be able to explain **exactly what happens** from "page requested" to "user clicks" to "pixels change", and where every hook, store, promise and stream fits in.

---

## 1. The whole frontend lifecycle on one diagram

```mermaid
flowchart TD
  subgraph Load["A. Page load (Next.js)"]
    REQ[Browser requests /chat] --> SRV[Next.js server:<br/>run Server Components, fetch data]
    SRV --> HTML[Stream HTML + RSC payload]
    HTML --> PARSE[Browser parses HTML → DOM, CSS → CSSOM<br/>first paint FCP/LCP]
    PARSE --> JSDL[Download JS chunks]
    JSDL --> HYD[Hydration: React attaches to existing DOM,<br/>builds fiber tree, attaches root event listeners]
  end
  subgraph Interact["B. Interaction loop"]
    EV[User event: click / keypress] --> DEL[Root listener → React synthetic event]
    DEL --> HANDLER[Your handler runs synchronously]
    HANDLER --> SET[setState / store.set / dispatch → enqueue update]
    HANDLER --> ASYNC[Start async work: fetch, timers]
    SET --> SCHED[React scheduler picks lane/priority, batches]
    SCHED --> RENDER[Render phase: call components, hooks read new state,<br/>build new virtual tree, diff = reconciliation]
    RENDER --> COMMIT[Commit phase: mutate DOM]
    COMMIT --> LAYOUT[useLayoutEffect / ref callbacks]
    LAYOUT --> PAINT[Browser style → layout → paint]
    PAINT --> EFFECT[useEffect runs → may start async work / subscribe]
  end
  subgraph Async["C. Async results"]
    ASYNC --> NET[Network / stream chunks / timers]
    EFFECT --> NET
    NET --> CB[Promise resolves → microtask continuation<br/>or macrotask callback]
    CB --> SET
  end
  HYD --> EV
```

Narrate it like this:
"Server renders HTML for fast first paint; JS hydrates to make it interactive. From then on everything is a loop: an event runs my handler synchronously; the handler enqueues state updates and kicks off async work; React batches the updates, re-runs the affected components (render), diffs, commits minimal DOM changes, the browser paints, then effects run. When async work finishes, its callback enqueues more updates, and the loop repeats."

---

## 2. What a "render" really is

- A **component is a function**. Rendering = React **calling** that function.
- Each call is a **snapshot**: props + state + the values derived from them **at that moment**.
- The return value (JSX → `React.createElement` objects) is a description, not DOM.
- React compares the new description with the previous one (**reconciliation**) and commits only the differences to the DOM.

```
Trigger (state/props/context change)
   → Render phase   (pure, can be paused/restarted/thrown away in concurrent mode)
   → Commit phase   (synchronous, mutates DOM, never interrupted)
   → Browser paint
   → Passive effects (useEffect)
```

### Fiber in one paragraph
React keeps a tree of **fiber nodes** (one per component/element). Each fiber stores: type, props, a pointer to the DOM node, `child/sibling/return` links, **`memoizedState` (the hooks linked list)**, pending updates, effect flags, and **lanes** (priorities). React maintains two trees — `current` (on screen) and `workInProgress` (being built) — and swaps them on commit (double buffering).

---

## 3. How `useState` actually works (step by step)

### 3.1 Hooks live on the fiber as a linked list
```
Fiber(ChatInput).memoizedState
   └─► Hook#1 (useState text)  → Hook#2 (useRef ctrl) → Hook#3 (useEffect) → null
          memoizedState: "hel"
          queue: { pending updates (circular list), dispatch }
```
React identifies hooks **by call order**, not by name. That's why the **Rules of Hooks** exist: never call hooks in conditions/loops — the order would shift and Hook #2 would read Hook #3's data.

### 3.2 First render (mount)
1. React calls `ChatInput()`.
2. `useState("")` → no existing hook → creates Hook#1 with `memoizedState = ""` and a `dispatch` function bound to this fiber + queue.
3. Returns `["", setText]`. Note: `setText` is **stable** across renders (same function identity).

### 3.3 Calling `setText("hello")` (the update path)
```mermaid
sequenceDiagram
  autonumber
  participant U as User
  participant DOM as Root listener
  participant H as onChange handler
  participant Q as Hook queue (fiber)
  participant S as Scheduler
  participant R as Render phase
  participant C as Commit phase
  participant B as Browser
  participant E as useEffect

  U->>DOM: types "o"
  DOM->>H: synthetic ChangeEvent (sync)
  H->>Q: setText("hello") → create Update{action, lane}
  Note over Q: state is NOT changed yet. `text` in this closure is still "hell"
  H->>Q: (any other setState calls in same handler are queued too)
  H-->>DOM: handler returns
  Q->>S: scheduleUpdateOnFiber(lane = discrete/sync)
  S->>R: process root (batched, once)
  R->>R: call ChatInput() again
  R->>Q: useState → walk queue → new state "hello"
  R->>R: diff new JSX vs old (reconcile)
  R->>C: effect list: update input value
  C->>B: mutate DOM, run useLayoutEffect
  B->>B: paint
  B->>E: run useEffect cleanups (old) then effects (new) if deps changed
```

### 3.4 Consequences you must be able to explain
**(a) State is a snapshot — setState doesn't change the variable you're holding**
```tsx
function Counter() {
  const [count, setCount] = useState(0);
  function handle() {
    setCount(count + 1);
    setCount(count + 1);
    setCount(count + 1);
    console.log(count);          // 0 — this render's snapshot
  }                              // next render: 1 (not 3!) — all three computed 0 + 1
}
```
**(b) Functional updates read the latest queued state**
```tsx
setCount(c => c + 1); setCount(c => c + 1); setCount(c => c + 1);   // next render: 3
```
React processes the queue in order: `0 → 1 → 2 → 3`. Use the updater form whenever the new state depends on the previous (token appends, counters, toggles).

**(c) Batching (React 18+ "automatic batching")**
All updates inside the same event handler, **and also** inside promises, timeouts, and native handlers, are batched into **one render**.
```tsx
async function send() {
  setStatus("streaming"); setInput("");             // → 1 render
  const res = await fetch(url);                     // ← await: function pauses, React renders now
  setMessages(m => [...m, reply]); setStatus("idle"); // → 1 more render (batched again)
}
```
Escape hatch: `flushSync(() => setX(...))` forces a synchronous render (e.g., need DOM updated before measuring/scrolling).

**(d) Bail-out:** if the new state is `Object.is`-equal to the current one, React skips re-rendering that component (it may still call the function once to confirm). Mutating objects defeats this — see JS §1.2.

**(e) Is setState sync or async?** Neither, precisely: it **enqueues** an update synchronously and React **schedules** the render. You can't read the new value on the next line; you read it in the **next render** (or compute it yourself).

**(f) Lazy initial state:** `useState(() => expensiveParse(localStorage.get("draft")))` — the function runs only on mount.

**(g) Resetting state:** state is tied to the component's **position in the tree + key**. `<Chat key={conversationId} />` gives a fresh state per conversation.

---

## 4. Re-render propagation: who renders when

```mermaid
flowchart TD
  A[App state change] --> P[Parent re-renders]
  P --> C1[Child A re-renders by default]
  P --> C2["Child B memo() with same props → skipped"]
  P --> C3[Child C receives new object/function prop → re-renders even if memo]
  CTX[Context value changes] --> ALL[ALL consumers re-render, regardless of memo]
  STORE[Zustand/Redux store change] --> SEL{selector result changed? Object.is}
  SEL -- yes --> RR[That component re-renders]
  SEL -- no --> SKIP[Skipped]
```
Rules:
1. A state change re-renders **that component and its whole subtree** (unless children are memoized with equal props).
2. Re-render ≠ DOM change. React only touches the DOM where output differs.
3. Props that are new objects/arrays/functions every render break `memo` → stabilize with `useMemo`/`useCallback` (or React Compiler auto-memoization).
4. Context: every consumer re-renders when the provider's `value` reference changes → memoize the value, split contexts by update frequency.
5. External stores (Zustand/Redux) use `useSyncExternalStore`: the component subscribes; on change React runs your **selector** and re-renders only if the selected slice changed.

---

## 5. Effects: when they run and why (sync with external systems)

| Hook | Runs | Blocks paint? | Use |
|---|---|---|---|
| Render body | During render | Yes (it IS rendering) | Pure calculations only |
| `useLayoutEffect` | After DOM mutation, **before paint** | Yes | Measure DOM, sync scroll position, prevent flicker |
| `useInsertionEffect` | Before layout effects | Yes | CSS-in-JS libraries only |
| `useEffect` | After paint (passive) | No | Subscriptions, fetching, timers, analytics, sockets |
| Event handlers | On user action | — | **Most side effects should live here** |

### Effect lifecycle
```
mount:   render → commit → paint → effect()
update:  render → commit → paint → (deps changed?) cleanup(prev) → effect(new)
unmount: cleanup()
StrictMode (dev): mount → cleanup → mount again  (to expose missing cleanups)
```

### Dependency array semantics
- `useEffect(fn)` → after every render.
- `useEffect(fn, [])` → after mount only (and cleanup on unmount).
- `useEffect(fn, [a, b])` → when `a` or `b` changed (`Object.is`).
- Missing deps = **stale closures**; objects/functions created in render as deps = effect runs every render.

### "You might not need an effect"
- Derived data → compute during render (or `useMemo`), don't `useEffect` + `setState`.
- Reacting to a user action → do it in the event handler.
- Resetting state on prop change → use `key`.
- Fetching → prefer RSC / TanStack Query; if `useEffect`, handle races.

---

## 6. Async inside components: the three classic bugs and fixes

### Bug 1 — Race condition (out-of-order responses)
User switches conversation A → B quickly; A's slower response arrives last and overwrites B.
```tsx
useEffect(() => {
  const ctrl = new AbortController();
  let active = true;
  (async () => {
    try {
      const res = await fetch(`/api/conversations/${id}`, { signal: ctrl.signal });
      const data = await res.json();
      if (active) setConversation(data);            // ignore stale responses
    } catch (e) { if ((e as Error).name !== "AbortError") setError(e as Error); }
  })();
  return () => { active = false; ctrl.abort(); };   // cleanup on id change/unmount
}, [id]);
```

### Bug 2 — Stale closure in intervals / subscriptions
```tsx
// ❌ count is frozen at 0 inside the interval closure
useEffect(() => { const t = setInterval(() => setCount(count + 1), 1000); return () => clearInterval(t); }, []);
// ✅ functional update — no dependency on the snapshot
useEffect(() => { const t = setInterval(() => setCount(c => c + 1), 1000); return () => clearInterval(t); }, []);
// ✅ or read latest value via ref ("latest ref" pattern)
const latest = useRef(value); useLayoutEffect(() => { latest.current = value; });
```
React 19.2 adds `useEffectEvent` for "event-like" logic in effects that should read latest props without re-subscribing.

### Bug 3 — setState after unmount / leaked subscriptions
Always return a cleanup: `clearInterval`, `removeEventListener`, `ws.close()`, `ctrl.abort()`, `unsubscribe()`.

---

## 7. Sync vs async across the frontend — complete map

| Thing | Sync or async? | Notes |
|---|---|---|
| Component render | Sync function call (may be interrupted between components in concurrent mode) | Must be pure |
| Event handler | Sync | Starts async work |
| `setState` | Enqueue sync, render scheduled | Batched |
| `useEffect` | Async relative to paint | Runs after paint |
| `useLayoutEffect` | Sync after DOM mutation | Before paint |
| `fetch` / `await` | Async (promise → microtask) | Continuations batch updates |
| `setTimeout` | Macrotask | |
| `requestAnimationFrame` | Before next paint | Use for visual batching |
| SSE/WebSocket messages | Macrotasks (one per message) | Buffer + rAF flush |
| `startTransition` | Low-priority (interruptible) render | Keeps input responsive |
| `useDeferredValue` | Renders deferred copy later | Expensive lists/markdown |
| Suspense | Render "throws" a promise; fallback shown; retried when resolved | Data + code splitting |
| Server Actions | Async RPC to server | Returns serialized result |

### React priorities (lanes) simplified
```
SyncLane / discrete (click, keypress, input)  → highest, render ASAP
ContinuousLane (scroll, mousemove)
DefaultLane (setState from fetch/timeouts)
TransitionLanes (startTransition)              → interruptible, can be abandoned
IdleLane / Offscreen
```
```tsx
const [isPending, startTransition] = useTransition();
function onFilter(q: string) {
  setQuery(q);                                   // urgent: input stays responsive
  startTransition(() => setFilter(q));           // non-urgent: big list re-render can be interrupted
}
```

---

## 8. Concurrent rendering & Suspense flow

```mermaid
sequenceDiagram
  participant R as React render
  participant C as <Conversation/>
  participant Cache as Data cache
  participant S as Suspense boundary
  R->>C: render
  C->>Cache: read data (use(promise) / query)
  Cache-->>C: not ready → throws promise
  C-->>S: suspended
  S->>R: show fallback (skeleton)
  Cache-->>R: promise resolves
  R->>C: retry render with data
  R->>R: commit, replace fallback
```
- With transitions, React may keep showing the **old UI** instead of a fallback while the new one prepares.
- Streaming SSR uses the same boundaries: server sends the shell + fallbacks, then streams each boundary's HTML when ready; hydration happens per boundary (selective hydration, prioritized by user interaction).

---

## 9. Refs: the escape hatch from the render cycle
- `useRef` returns the **same object** every render; changing `.current` **does not** trigger a render.
- Use for: DOM nodes, AbortControllers, timers, token buffers, previous values, "latest value" for callbacks.
- Don't read/write refs during render for values that affect output (breaks purity); read them in effects/handlers.
- `forwardRef` (≤18) / `ref` as a prop (19) to expose a child DOM node; `useImperativeHandle` to expose a limited API (`focus()`, `scrollToBottom()`).

---

## 10. Context, stores and data libraries — how updates flow

```mermaid
flowchart LR
  subgraph Server state
    Q[TanStack Query cache] -->|subscribe per query key| CQ[Components using useQuery]
    Q -->|stale-while-revalidate, refetch on focus| NETQ[(API)]
  end
  subgraph Client state
    Z[Zustand store<br/>plain JS object + listeners] -->|useSyncExternalStore + selector| CZ[Subscribed components]
    RD[Redux store<br/>reducers + middleware] -->|useSelector| CR[Subscribed components]
    CT[Context Provider value] -->|all consumers| CC[Consumers]
  end
  A[Event handler] -->|store.setState / dispatch / setQueryData| Z
  A --> RD
  A --> Q
```
- **Zustand internals:** a closure holding `state` and a `Set` of listeners; `set()` replaces state (new reference) and calls listeners; React hook subscribes via `useSyncExternalStore`, compares selector output with `Object.is`.
- **Redux flow:** `dispatch(action)` → middleware (thunks, listeners) → reducer (pure) → new state → subscribers' selectors recompute → changed components render.
- **TanStack Query:** cache keyed by query key; components subscribe; mutations → `invalidateQueries` → refetch; optimistic updates via `onMutate` + rollback.

---

## 11. End-to-end: sending a chat message (everything together)

```mermaid
sequenceDiagram
  autonumber
  participant User
  participant Input as <PromptInput/>
  participant Store as Zustand chat store
  participant Hook as useChatStream
  participant Net as fetch + ReadableStream
  participant BFF as Next.js /api/chat
  participant List as <MessageList/> (virtualized)
  participant Msg as <Message id/> (memo)

  User->>Input: Enter
  Input->>Hook: send(text) (event handler, sync)
  Hook->>Store: add(userMsg), add(assistantMsg{status:"streaming"})   [1 batched render]
  Store-->>List: order changed → render list
  Hook->>Net: fetch POST (AbortController)
  Net->>BFF: request
  BFF-->>Net: SSE chunks
  loop each chunk (macrotask)
    Net-->>Hook: reader.read() resolves (microtask)
    Hook->>Hook: parse SSE, buffer.current += token
    Hook->>Hook: schedule rAF flush (if not scheduled)
  end
  Note over Hook: once per frame (~16ms)
  Hook->>Store: appendToken(id, buffered)
  Store-->>Msg: selector(byId[id]) changed → only this message renders
  Msg->>Msg: incremental markdown render (useDeferredValue)
  Net-->>Hook: done event
  Hook->>Store: status="done", citations, usage
  User->>Input: clicks Stop (alternative path)
  Input->>Hook: ctrl.abort() → fetch rejects AbortError → status="idle" — server cancels LLM call
```
What the interviewer wants to hear: **one render per frame not per token**, only the streaming message re-renders, cancellation propagates to the server, state machine for status, cleanup on unmount.

---

## 12. Hydration flow & common errors
1. Server renders HTML with initial data.
2. Client downloads JS, React **re-renders in memory** and expects identical output.
3. It attaches listeners and reuses existing DOM nodes.
4. Mismatch → warning/error and client re-render of that subtree.

Causes: `Date.now()`, `Math.random()`, locale formatting differences, reading `window/localStorage` during render, invalid HTML nesting (`<div>` inside `<p>`), browser extensions modifying DOM. Fix: render such values in `useEffect` after mount, `suppressHydrationWarning` for timestamps, consistent locale/timezone, `dynamic(..., { ssr: false })` for client-only widgets.

---

## 13. Output-prediction drills for React (interview favourites)
```tsx
function A() {
  const [n, setN] = useState(0);
  console.log("render", n);
  useEffect(() => { console.log("effect", n); return () => console.log("cleanup", n); }, [n]);
  return <button onClick={() => { setN(n + 1); setN(n + 1); console.log("click", n); }}>+</button>;
}
// Mount:         render 0 → effect 0          (dev StrictMode: render 0, render 0, effect 0, cleanup 0, effect 0)
// Click once:    click 0 → render 1 → cleanup 0 → effect 1
```
```tsx
// Order of layout vs passive effects across parent/child
// Commit: child useLayoutEffect → parent useLayoutEffect → paint → child useEffect → parent useEffect
// (effects run children-first, because children commit before parents)
```
```tsx
const [items, setItems] = useState([1, 2]);
const add = () => { items.push(3); setItems(items); };   // no re-render: same reference
```

---

## 14. Self-check (answer out loud)
1. Walk through what happens between `setCount(1)` and the pixel changing.
2. Why are hooks stored by call order and what breaks if you call one conditionally?
3. Why does logging state right after `setState` show the old value?
4. When do you use the functional updater form?
5. What does automatic batching change in React 18 vs 17?
6. `useEffect` vs `useLayoutEffect` — what's visible to the user in each case?
7. How do you avoid race conditions when fetching in an effect?
8. How does Zustand avoid re-rendering every subscriber?
9. What does `startTransition` actually do to scheduling?
10. Explain Suspense in terms of "throwing a promise".
