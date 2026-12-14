# 17 — React Deep Dive: Rendering, Hooks & Data Flow

> React is easy to use and hard to reason about at scale. The difference between a mid-level and a senior React engineer is not knowing more hooks — it is being able to answer **why did this render, why did this effect run, and why is this value stale?**

**Companion notes:** [04 — React internals](04_react-internals-patterns.md) · [06 — State & data fetching](06_state-and-data-fetching.md) · [16 — API integration](16_api-integration-end-to-end.md)

---

## 1. The model: UI is a function of state

```mermaid
flowchart LR
  S["State + props"] --> R["Render phase<br/>call components<br/>pure calculation"]
  R --> F["Fiber work-in-progress tree"]
  F --> D["Reconcile<br/>compare old and new"]
  D --> C["Commit phase<br/>mutate DOM"]
  C --> E["Layout effects<br/>useLayoutEffect"]
  E --> P["Paint"]
  P --> PE["Passive effects<br/>useEffect"]
```

- **Render** must be pure: same inputs → same output, no side effects, no mutation of props/state.
- **Commit** applies the minimal DOM changes.
- **Effects** run after commit; layout effects before paint, passive effects after paint.
- A render can be **thrown away** (concurrent rendering). That is why render must not cause side effects.

**One-line answer:** "React is a scheduling and reconciliation engine around pure render functions. State changes schedule work; React builds a new tree, diffs it against the current one, commits the DOM changes, then runs effects."

---

## 2. Fiber, lanes and why rendering can pause

A **fiber** is the unit of work for a component instance:

```ts
type Fiber = {
  type: Function | string;
  key: string | null;
  pendingProps: unknown;
  memoizedProps: unknown;
  memoizedState: Hook | null; // linked list of hooks
  child: Fiber | null;
  sibling: Fiber | null;
  return: Fiber | null;       // parent
  alternate: Fiber | null;    // other tree (current / work-in-progress)
  flags: number;
  lanes: number;              // priority
};
```

- React keeps **two trees**: `current` (on screen) and `workInProgress` (being built). On commit, the root's `current` pointer swaps — double buffering.
- Work is split into units, so React can yield to the browser and resume. That is what makes **concurrent rendering** possible.
- Updates carry **lanes**: discrete input (click, keypress) gets higher priority than a transition.
- **Tearing** is when different components read different versions of the same external store during a concurrent render. `useSyncExternalStore` exists to prevent it.

**Interview trap:** "Fiber makes React faster." Not exactly — Fiber makes rendering **interruptible and prioritised**. The virtual DOM diff is still work; the win is scheduling and a declarative model.

---

## 3. Hooks are a linked list, not magic

Each fiber has a `memoizedState` linked list. Every hook call appends a node **in call order**:

```mermaid
flowchart LR
  F["Fiber"] --> H1["Hook 1<br/>useState"]
  H1 --> H2["Hook 2<br/>useEffect"]
  H2 --> H3["Hook 3<br/>useRef"]
  H3 --> N["null"]
```

That is why the **Rules of Hooks** exist:

- Only call hooks at the top level of a component or custom hook.
- Do not call them inside conditions, loops or nested functions.
- Custom hooks must start with `use`.

```tsx
// Breaks the linked-list order between renders
if (isLoggedIn) {
  const [name, setName] = useState("");
}

// Correct: always call the hook, decide what to render later
const [name, setName] = useState("");
if (!isLoggedIn) return <Login />;
```

The dispatcher (mount vs update) decides whether a hook initialises state or reads the existing hook node. This is also why the **order and number of hooks must be stable**.

---

## 4. State updates: queues, batching and functional updates

```tsx
setCount(count + 1);
setCount(count + 1);
// Renders once with count + 1, not + 2 — both updaters captured the same count.

setCount((current) => current + 1);
setCount((current) => current + 1);
// Renders once with count + 2 — updaters are applied in order to the queue.
```

- **Automatic batching** (React 18+): updates in promises, timeouts, native event handlers and React events are batched into one render.
- **`flushSync`** forces a synchronous render; use it only when you must read layout immediately after a state change (rare).
- **Eager bailout:** if the new state is `Object.is`-equal to the current state, React may skip re-rendering that component. It may still render once before bailing out, so do not rely on "zero renders" for equal values.
- **State is a snapshot per render.** The `count` variable inside a handler belongs to the render that created the handler, not to the latest state.

```tsx
function Counter() {
  const [count, setCount] = useState(0);

  function handleClick() {
    setCount(count + 1);
    console.log(count); // still the old value — state updates are async from this closure's view
  }

  return <button onClick={handleClick}>{count}</button>;
}
```

---

## 5. Stale closures: the bug behind half of React questions

A function created during render closes over that render's props and state. If it is stored somewhere that outlives the render, it keeps the old values.

```tsx
function Chat({ roomId }) {
  const [messages, setMessages] = useState([]);

  useEffect(() => {
    const socket = connect(roomId);
    socket.on("message", (message) => {
      setMessages([...messages, message]); // messages is frozen at the effect's render
    });
    return () => socket.disconnect();
  }, [roomId]); // messages is missing from deps

  return <MessageList messages={messages} />;
}
```

Fixes, in order of preference:

1. **Functional update** when the next state depends on the previous:
   ```tsx
   setMessages((current) => [...current, message]);
   ```
2. **Include the dependency** and re-subscribe, if that is cheap and correct.
3. **Read the latest value through a ref** when re-subscribing would be expensive.
4. **Move the logic out of the effect** — e.g. a reducer or an external store.

The same bug appears in `setInterval`, `setTimeout`, event listeners, WebSocket handlers and async callbacks. The question to ask: **which render owns this closure, and what does it capture?**

---

## 6. Effects: synchronisation, not lifecycle

`useEffect` is for **synchronising with external systems**: DOM APIs, subscriptions, analytics, timers, non-React widgets. It is not a general "after render" hook and not a data-fetching API.

```tsx
useEffect(() => {
  const connection = createConnection(roomId);
  connection.connect();
  return () => connection.disconnect();
}, [roomId]);
```

Mental model:

- The effect function runs **after commit and paint** (passive).
- The cleanup runs before the next effect run and on unmount.
- The dependency array is compared with `Object.is` per element.
- An empty array means "run on mount, clean up on unmount" — but in StrictMode development it runs mount → cleanup → mount to expose missing cleanup.
- Missing dependencies cause stale values; lying about dependencies causes subtle bugs and lint suppressions that hide them.

**`useLayoutEffect`** runs synchronously after DOM mutations but before paint. Use it for measurement and synchronous DOM correction. It blocks paint, so use it sparingly.

**Do not use an effect to derive state:**

```tsx
// Unnecessary extra render and a possible flicker
const [fullName, setFullName] = useState("");
useEffect(() => setFullName(`${first} ${last}`), [first, last]);

// Better: derive during render
const fullName = `${first} ${last}`;
```

**Do not use an effect for an event reaction.** If the user clicked a button, do the work in the handler:

```tsx
// Bad: an effect watching a flag
useEffect(() => {
  if (submitted) sendOrder();
}, [submitted]);

// Good: the event is the cause
function handleSubmit() {
  sendOrder();
}
```

**Fetching in an effect** is possible but full of edge cases (races, cancellation, caching, retries, dedupe). Use a query library or fetch on the server. If you must, abort and ignore stale responses (note 15 and 16).

### Effect ordering

React runs effects after commit. The exact parent/child ordering of passive effects is an implementation detail — **do not build product logic that depends on it**. If two effects must coordinate, lift the state or use a single effect.

---

## 7. Refs: the escape hatch

`useRef` gives you a mutable box that survives renders and does **not** trigger a render when changed.

```tsx
function VideoPlayer() {
  const videoRef = useRef<HTMLVideoElement>(null);

  function play() {
    videoRef.current?.play();
  }

  return <video ref={videoRef} src="/demo.mp4" />;
}
```

Use refs for:

- DOM nodes and imperative APIs (focus, scroll, play, measure).
- Timer IDs, socket instances, previous values.
- "Latest value" boxes for callbacks.
- Values that must not participate in rendering.

Do **not** read or write refs during render (except lazy initialisation), and do not use a ref as a substitute for state the UI must display.

```tsx
function useLatest<T>(value: T) {
  const ref = useRef(value);
  ref.current = value; // safe in an effect, not during render in concurrent mode
  return ref;
}
```

`forwardRef` lets a component pass a ref to a child. In React 19, `ref` can be a regular prop for function components, but `forwardRef` remains common in libraries.

`useImperativeHandle` exposes a controlled imperative API:

```tsx
const Input = forwardRef<HTMLInputElement, Props>(function Input(props, ref) {
  return <input ref={ref} {...props} />;
});
```

---

## 8. Context: dependency injection, not a state manager

Context passes a value down without prop drilling. It does **not** optimise renders by itself.

```tsx
const ThemeContext = createContext<Theme | null>(null);

function useTheme() {
  const theme = useContext(ThemeContext);
  if (!theme) throw new Error("useTheme must be used inside ThemeProvider");
  return theme;
}
```

- Every component that calls `useContext` re-renders when the provider's `value` changes by `Object.is`.
- The provider's parent re-rendering does not automatically re-render consumers if the value is unchanged.
- **A new object/array/function in `value` changes every render.** Memoise it:
  ```tsx
  const value = useMemo(() => ({ theme, toggle }), [theme, toggle]);
  ```
- Split contexts by concern (auth, theme, feature flags) so unrelated changes do not wake every consumer.
- For high-frequency state, use a selector-based store (Zustand, Jotai) or `useSyncExternalStore` rather than a giant context.

Context is best for **stable dependencies**: theme, locale, router, current user, feature flags, design-system config.

---

## 9. Memoisation: measure first, then be precise

| Tool | Prevents | Cost |
|---|---|---|
| `React.memo(Component)` | Re-render when props are shallow-equal | Comparison on every parent render |
| `useMemo(fn, deps)` | Recomputing an expensive value | Memory + dependency comparison |
| `useCallback(fn, deps)` | New function identity | Same as `useMemo` |
| `useDeferredValue` | Blocking urgent updates | Extra render with stale value |
| `useTransition` | Blocking urgent updates | Scheduling overhead |
| React Compiler | Most manual memoisation | Build-time assumptions, Rules of React |

**When memoisation is worth it:**

- The component renders often with the same props.
- The computation is genuinely expensive (sorting/filtering thousands of rows).
- A stable identity is required by a dependency array or a memoised child.
- You measured a problem in the Profiler.

**When it is noise:**

- Wrapping every value "just in case".
- Memoising a cheap calculation.
- Adding `useCallback` to a function passed to a DOM element that does not care about identity.

```tsx
const visible = useMemo(
  () => rows.filter((row) => row.name.includes(query)),
  [rows, query],
);

const handleSelect = useCallback((id: string) => select(id), [select]);
```

**React Compiler** (React 19 era) can auto-memoise components that follow the Rules of React. It reduces the need for manual `useMemo`/`useCallback`, but it does not fix impure renders, mutated props or broken dependency logic.

**`useMemo` is not a semantic guarantee.** React may discard memoised values in some situations (for example, offscreen work). Never rely on it for correctness or cleanup.

---

## 10. Concurrent features: transitions, deferred values, Suspense

### `useTransition`

Mark an update as non-urgent so urgent input stays responsive:

```tsx
const [isPending, startTransition] = useTransition();

function handleSearch(next: string) {
  setQuery(next); // urgent: keep the input in sync
  startTransition(() => {
    setFilter(next); // non-urgent: can be interrupted
  });
}
```

The transition render can be interrupted by a new keystroke. React may render the old UI until the new tree is ready.

### `useDeferredValue`

Keep a lagging copy of a value for expensive UI:

```tsx
const deferredQuery = useDeferredValue(query);
const results = useMemo(() => search(deferredQuery), [deferredQuery]);
```

The input updates immediately; the results catch up. This is not a debounce — it is scheduling, and it does not reduce network requests.

### `Suspense`

```tsx
<Suspense fallback={<Skeleton />}>
  <Profile />
</Suspense>
```

- A component can "suspend" by throwing a promise (or using `use(promise)`).
- The nearest boundary shows the fallback while the promise is pending.
- Suspense does not catch errors; pair it with an error boundary.
- On the server, Suspense enables **streaming**: send the shell first, stream slow sections as they resolve.

### Server Components and client boundaries

- **Server Components** run on the server, can access the database/secrets, and send serialised UI. They cannot use state, effects, refs or browser APIs.
- **Client Components** (`"use client"`) run on the server for the initial HTML and then hydrate in the browser. They own interactivity.
- Props crossing the boundary must be serialisable. Functions can cross via Server Actions, not arbitrary callbacks.
- Keep the client boundary **as low as possible** so most of the tree stays server-rendered and out of the JS bundle.

```tsx
// app/orders/page.tsx (Server Component)
export default async function Page() {
  const orders = await db.orders.findMany();
  return <OrdersTable orders={orders} />;
}

// components/orders-table.tsx
"use client";
export function OrdersTable({ orders }: { orders: Order[] }) {
  const [selected, setSelected] = useState<string | null>(null);
  // ...
}
```

---

## 11. Forms and mutations

### Controlled vs uncontrolled

- **Controlled:** React state is the source of truth. Good for validation, dependent fields and formatting.
- **Uncontrolled:** the DOM holds the value; read it with a ref or `FormData`. Less re-rendering, good for simple forms and progressive enhancement.

```tsx
// Controlled
const [email, setEmail] = useState("");
<input value={email} onChange={(event) => setEmail(event.target.value)} />

// Uncontrolled
const formRef = useRef<HTMLFormElement>(null);
<form ref={formRef}>
  <input name="email" />
</form>;
const data = new FormData(formRef.current!);
```

### React Hook Form + Zod

For complex forms, uncontrolled inputs plus schema validation scale better than a `useState` per field:

```tsx
const schema = z.object({
  email: z.string().email(),
  amount: z.coerce.number().positive(),
});

type FormValues = z.infer<typeof schema>;

const form = useForm<FormValues>({
  resolver: zodResolver(schema),
  defaultValues: { email: "", amount: 0 },
});
```

### Server Actions and actions (React 19)

```tsx
async function updateProfile(formData: FormData) {
  "use server";
  const parsed = schema.parse(Object.fromEntries(formData));
  await db.users.update(parsed);
  revalidatePath("/profile");
}

<form action={updateProfile}>
  <input name="name" />
  <button type="submit">Save</button>
</form>
```

- The action runs on the server; the form works without client JS.
- `useActionState` gives you pending/error state.
- `useFormStatus` reads the status of the nearest form.
- Do not trust client validation; validate again on the server.

---

## 12. Data fetching patterns in React

| Pattern | Where | Use |
|---|---|---|
| Fetch in Server Component | Server | First paint, secrets, no client waterfall |
| Query library (`useQuery`) | Client | Cached server state, mutations, refetch |
| Server Action + `revalidatePath` | Server | Form mutations, simple invalidation |
| `use()` + Suspense | Client/Server | Reading an already-started promise, streaming |
| `useEffect` fetch | Client | Last resort; handle races and cancellation yourself |
| Route loader (framework) | Router | Data before render, framework-specific |

**The effect-fetch trap:**

```tsx
useEffect(() => {
  fetch(`/api/users/${id}`)
    .then((response) => response.json())
    .then(setUser);
}, [id]);
```

Problems: no cancellation, no dedupe, no cache, no retry policy, stale response can overwrite a newer one, and the component shows loading forever if the request never settles. Use a query library or server fetching unless the app is tiny.

---

## 13. Error boundaries

```tsx
class ErrorBoundary extends React.Component<
  { fallback: React.ReactNode; children: React.ReactNode },
  { hasError: boolean }
> {
  state = { hasError: false };

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    reportError(error, info);
  }

  render() {
    return this.state.hasError ? this.props.fallback : this.props.children;
  }
}
```

- Catch **render, lifecycle and constructor** errors in the subtree.
- Do **not** catch event handler errors, async errors, or errors in the boundary itself.
- Place boundaries at route level and around risky widgets.
- Give the user a recovery action (retry, go back), not just "Something went wrong".
- Log with component stack and request ID.

For function components, libraries such as `react-error-boundary` provide `resetKeys`, `onReset` and a hook-friendly API.

---

## 14. Lists, keys and reconciliation

React matches children by **type + key + position**.

- Different type → unmount the old subtree, mount a new one.
- Same type and key → reuse the fiber and DOM node, update props.
- Same type but different key → unmount/remount (state is lost).

```tsx
// Bad: index keys break when rows are reordered or inserted
items.map((item, index) => <Row key={index} item={item} />);

// Good: stable identity
items.map((item) => <Row key={item.id} item={item} />);
```

Index keys are acceptable only when the list is static, never reordered, and never filtered. Otherwise input state, focus, animations and component state attach to the wrong row.

`key` is not passed as a prop; if the child needs the ID, pass it separately.

---

## 15. Patterns worth knowing

| Pattern | Problem it solves | Example |
|---|---|---|
| **Compound components** | Share implicit state between related parts | `<Tabs><Tabs.List/><Tabs.Panel/></Tabs>` |
| **Headless components** | Logic and accessibility without styles | Radix UI, TanStack Table |
| **Render props** | Share behaviour with custom rendering | `<Query>{({data}) => ...}</Query>` |
| **HOC** | Cross-cutting concerns in legacy code | `withAuth(Page)` |
| **State reducer** | Let the consumer override internal transitions | `useToggle` with a reducer |
| **State machine** | Impossible states, explicit transitions | XState, a `useReducer` machine |
| **Slots / composition** | Avoid boolean-prop explosions | `header`, `footer`, `actions` props |

**Prefer composition over configuration.** A component with 15 boolean props is usually several components wearing a trench coat.

```tsx
// Configuration explosion
<Modal title="Edit" hasFooter hasClose showIcon isFullscreen ... />

// Composition
<Modal>
  <Modal.Header title="Edit" />
  <Modal.Body>...</Modal.Body>
  <Modal.Footer>...</Modal.Footer>
</Modal>
```

---

## 16. Performance debugging workflow

1. **Reproduce** with React DevTools Profiler.
2. **Record** the interaction; identify commits with long render times.
3. **Find the cause**: parent re-render, context change, new object props, expensive calculation, huge list, layout thrash.
4. **Fix the biggest cause first**:
   - Colocate state.
   - Pass children as props to preserve element identity.
   - Split context or use selectors.
   - Virtualise long lists.
   - Defer non-urgent updates with transitions.
   - Memoise only where measured.
5. **Verify** with the Profiler and a production build — development StrictMode and dev tools distort timings.

Common culprits:

| Symptom | Likely cause |
|---|---|
| Whole page re-renders on one input | State lives too high |
| Every row re-renders on selection | Context value changes or new callback per row |
| Slow typing in a big list | Filtering/sorting on every keystroke; virtualise + defer |
| Effect runs on every render | New object/array dependency or missing memoisation |
| Layout jank | Reading layout in a loop, forced synchronous layout |
| Huge initial bundle | Importing a chart/editor library eagerly; use dynamic import |

---

## 17. Common bugs and fixes

| Bug | Root cause | Fix |
|---|---|---|
| Stale state in interval | Closure captured an old render | Functional update or ref |
| Infinite fetch loop | Query key or dependency changes every render | Stabilise key/deps; move objects out of render |
| Effect runs twice in dev | StrictMode intentional remount | Write correct cleanup; do not disable StrictMode |
| State update after unmount warning | Async callback resolves late | Abort or guard with a mounted flag/ref |
| Input loses focus on every keystroke | Component defined inside another component | Move it outside; keep identity stable |
| Context consumer re-renders constantly | New `value` object every render | `useMemo` the value; split contexts |
| List state jumps after delete | Index key | Stable ID key |
| Hydration mismatch | Server and client render different values | Use deterministic initial render; move browser-only values to effects |
| Event handler sees old props | Handler stored in a subscription | Re-subscribe, use a ref, or include deps |
| `useMemo` didn't help | Props still change identity | Fix the prop source, not the consumer |

---

## 18. Interview questions

1. **What happens when you call `setState`?** — React schedules an update on the fiber, assigns a lane, may batch it with other updates, renders the affected subtree, reconciles, commits DOM changes, then runs effects.
2. **Why are hooks order-dependent?** — Hooks are stored as a linked list per fiber; each call must map to the same node on every render.
3. **Why does a component re-render when its parent does?** — React re-executes children by default. Bail out with `memo`, stable element identity, state colocation, or a compiler.
4. **`useEffect` vs `useLayoutEffect`?** — Passive effects run after paint; layout effects run before paint and block it. Use layout only for measurement/correction.
5. **Why does an effect run twice in development?** — StrictMode mounts, cleans up and remounts to surface missing cleanup. It is not a production bug.
6. **How do you fix a stale closure?** — Functional state updates, correct dependencies, a latest-value ref, or moving logic out of the effect.
7. **`useMemo` vs `useCallback`?** — Memoise a value vs memoise a function identity. Both are performance hints, not correctness guarantees.
8. **Context vs Redux/Zustand?** — Context is dependency injection; it re-renders all consumers on value change. A selector-based store is better for frequent, granular updates.
9. **What does Suspense do?** — Shows a fallback while a subtree is waiting on a promise; enables streaming and coordinated loading. It does not catch errors.
10. **Server Components vs Client Components?** — Server Components run on the server, can access data/secrets, and ship no JS; Client Components own state, effects and browser APIs. Props across the boundary must be serialisable.
11. **How do you debug unnecessary renders?** — Profiler, highlight updates, check parent renders, context changes, prop identity, and state colocation. Measure before memoising.
12. **Why not fetch in `useEffect`?** — No cache, dedupe, cancellation or retry policy by default; race conditions and waterfalls are easy. Prefer server fetching or a query library.
13. **What is tearing?** — Concurrent rendering can expose inconsistent snapshots of an external store. `useSyncExternalStore` subscribes safely.
14. **When would you use a state machine?** — When transitions and invalid states matter (checkout, wizard, media player); it makes impossible states impossible.

---

## 19. One-page summary

```mermaid
flowchart TB
  STATE["State + props"] --> PURE["Pure render"]
  PURE --> FIBER["Fiber tree + lanes"]
  FIBER --> COMMIT["Commit DOM"]
  COMMIT --> EFFECT["Effects / refs"]
  EFFECT --> STATE
  STATE --> CACHE["Server-state cache"]
  CACHE --> API["API client"]
  API --> STATE
```

The four questions that explain most React bugs:

1. **Which render created this closure?**
2. **What is the state snapshot this function sees?**
3. **Why did this component render?**
4. **Is this value server state, UI state, URL state or form state?**

Answer those consistently and the rest of React becomes mechanical.
