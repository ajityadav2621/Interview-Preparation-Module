# 04 — React & Angular Exposure (IDBI Intech — Application Development)

> **JD line:** *"Exposure to React JS and/or Angular JS"* — this is an **exposure-level** expectation, not expert-level.
> **Your honest positioning:** *"My production experience is React + TypeScript + Redux — REST API integration with typed frontends. I haven't worked on Angular, but I understand its architecture and how it differs, so switching would be a structured learning curve, not a restart."*
> Anchoring on what you **have** done (React/TS/Redux) and framing Angular as a mapped-out ramp-up is exactly what "exposure" questions reward.

---

# PART A — REACT FUNDAMENTALS (you are strong here — keep answers confident but not bloated)

## A1. What is React, and how does the Virtual DOM work (reconciliation, step by step)?
React is a JavaScript **library** (not a full framework) for building UIs out of **components**. It keeps its own lightweight in-memory DOM tree (the Virtual DOM) and only touches the real browser DOM when something actually changed.

Reconciliation steps:
1. You call `setState` / a state updater → React marks the component "dirty" and schedules a **re-render** (not immediate — batched).
2. React re-runs the component function → a **new Virtual DOM tree** for that component (JSX objects).
3. React **diffs** the new tree against the previous tree (old vs new VDOM), node by node.
4. Diff rules that make this O(n) cheap: two elements of different `type` (e.g., `<div>` → `<span>`) are torn down and rebuilt; children are compared positionally using `key`s; same type → React patches only changed props and recurses into children.
5. React computes a minimal set of **DOM mutations** and applies them to the real DOM in one pass.
6. After commit, React runs effects (`useEffect`) synchronously-batched, then the browser paints.

**Why it's fast:** real DOM mutations are expensive (layout/reflow); diffing JS objects is cheap, so writes stay minimal.

## A2. What does JSX compile to? What is the "new JSX runtime"?
JSX is syntax sugar; it is **not** HTML — it compiles to plain JavaScript function calls.
- **Old runtime:** `<h1 className="t">Hi</h1>` → `React.createElement('h1', {className:'t'}, 'Hi')`.
- **New runtime (React 17+, `jsx: "react-jsx"`):** compiles to `import {jsx as _jsx} from 'react/jsx-runtime'` → `_jsx('h1', {className:'t', children:'Hi'})` — no need to import `React` anymore, just to use JSX.
JSX must have exactly one root element (or use `<></>` fragment); `{}` embeds any JS expression (not statements); class → `className`, for → `htmlFor` (reserved-word collision).

```jsx
const el = <div className="card">{user.name}</div>;
// ≡ _jsx('div', { className: 'card', children: user.name })
```

## A3. Functional vs Class components — why is functional the standard now?
- **Class components:** extend `React.Component`, state via `this.state`/`this.setState`, logic scattered across lifecycle methods (`componentDidMount` duplicated concerns), `this` binding bugs, harder code reuse (HOC/render-props gymnastics).
- **Function components:** plain functions of props → UI; **Hooks** let one cohesive piece of logic (e.g., a subscription + its cleanup) live together in a custom hook instead of being split across three lifecycle methods; better TypeScript inference; official docs and all modern libraries target hooks.
It's not that classes are "broken" — hooks won on **reusability, readability, and TS ergonomics**. You only need to *read* class components for legacy code.
**Trap:** "In a class component, does `setState` replace or merge state?" → It's a **shallow merge**; `useState`'s setter **replaces** the value.

## A4. Props vs State
| | Props | State |
|---|---|---|
| Owned by | Parent (read-only for child) | Component itself |
| Mutable? | Never (child can't edit props) | Yes, via setter only |
| Purpose | Configuration / data flow **down** | Data that changes over time, owned **locally** |
| Update triggers | Parent re-render | `useState`/`useReducer` setter |

If a child needs to "change" a prop, the parent passes a **callback** — the impression of mutation, not actual mutation.

## A5. Why must state updates be immutable?
1. React decides "did anything change?" by **reference comparison** (`Object.is`) — mutating `obj.x = 5` keeps the same reference, so React skips the re-render (this is also why `useMemo`/`memo` compare by reference).
2. Immutability makes time-travel debugging and change history possible.
3. In Redux it's a hard rule — reducers must return **new** state objects.

```jsx
// Wrong
user.name = 'Ajit'; setUser(user);
// Right
setUser({ ...user, name: 'Ajit' });            // object
setItems(items.filter(i => i.id !== id));      // array (no push/splice)
```

## A6. Controlled vs Uncontrolled components
- **Controlled:** React state **is** the source of truth of the input. `<input value={name} onChange={e=>setName(e.target.value)} />`. Enables instant validation, formatting, enforcing patterns. Cost: re-render per keystroke.
- **Uncontrolled:** the DOM holds the value; you read it via a **ref** when needed (`<input defaultValue="x" ref={inputRef} />`). Simpler, better perf, needed for file inputs.
Corollary: a controlled input whose `value` never changes and has no `onChange` becomes effectively **read-only** — the top cause of "my input won't type."
**Trap:** "Unless you use file inputs, prefer controlled inputs." — False as a blanket rule; uncontrolled + refs is fine and often faster.

## A7. Keys — why are they needed, and what's the danger of using array index as key?
Keys give each item in a list a **stable identity** so the reconciler can match old↔new VDOM nodes and reuse DOM/state instead of rebuild-and-guess. Index-as-key breaks when the list is **reordered, sorted, inserted at the front, or deleted from the middle**: React thinks item 0 "became" a different item — state (input text, checkboxes, focus) gets attached to the **wrong row**, and DOM work is wasted.
Use a stable unique id (`item.id`); generate one at creation time if you must.

```jsx
{todos.map(t => <TodoRow key={t.id} todo={t} />)}
```

## A8. Conditional rendering, lists, events, forms — essentials
- **Conditional:** `{isLoading ? <Spinner/> : <Data/>}`, `{error && <ErrorMsg/>}`. `0 && <x/>` renders `0` (falsy *number* prints!) — use `!!count && ...` or ternaries. `null`/`undefined`/`false` render nothing.
- **Lists:** `.map()` + `key` (A7); empty-list guard: `{items.length ? items.map(...) : <Empty/>}`.
- **Events:** camelCase (`onClick`), pass a **function**, not a call: `onClick={handleClick}` vs the classic bug `onClick={handleClick(id)}` → fires on render. Fix: `onClick={() => handleClick(id)}`. Synthetic events are pooled-free wrappers with the same cross-browser interface; no `addEventListener` + manual cleanup needed.
- **Forms:** one state object for the form + `name` attribute keyed onChange, or uncontrolled/ref per A6; validate on submit; keep API-shaped errors next to the form.

## A9. Lifting state up & composition vs inheritance & children prop
- **Lifting state up:** when two sibling components need the same data, move the state to their **closest common parent**, pass values down as props and change-handlers up as callbacks. It's the origin of "prop drilling" — which is why Redux/Context exists (Part B).
- **Composition over inheritance:** React doesn't do inheritance between components. Reuse = composing components; specialization = passing props; layout wrapping = **children**:

```jsx
function Card({ title, children }) {
  return <div className="card"><h3>{title}</h3>{children}</div>;
}
<Card title="Beneficiary"> <TransferForm/> </Card>  // anything goes in children
```
`children` is just a special prop — the component's "body slot."

## A10. useState — functional updates and batching
- Setter **replaces** state (A3 trap). When new state depends on old state, use the **functional update** — this avoids stale-closure bugs inside callbacks/timeouts:
```jsx
setCount(c => c + 1);        // correct even in setTimeout/onInterval
setCount(count + 1);         // stale in async callbacks
```
- **Batching:** multiple `setState` calls in one event handler are **batched into one re-render** (React 18: batching also in timeouts, promises, native handlers). So `setA(1); setB(2);` = one render, not two.
- Lazy initial state: `useState(() => expensiveInit())` — runs the initializer only on first mount.

## A11. useEffect — the dependency array, cleanup, and infinite-loop causes
The effect body runs **after render (paint)**, for anything non-render: fetch, subscriptions, timers, logging.

| Dependency array | When effect runs |
|---|---|
| `useEffect(fn)` — none | after **every** render |
| `useEffect(fn, [])` — empty | once after **mount** (+ cleanup on unmount) |
| `useEffect(fn, [a, b])` | on mount + whenever `a` or `b` changes (by reference) |

- **Cleanup** = the function you return; runs before the effect re-runs and on unmount. Purpose: prevent **memory leaks / orphaned subscriptions** — clear intervals, `removeEventListener`, unsubscribe observers, `AbortController.abort()`.

```jsx
useEffect(() => {
  const id = setInterval(poll, 5000);
  return () => clearInterval(id);      // without this: interval leaks per remount
}, []);
```

- **Classic infinite re-render causes:**
  1. `useEffect(() => { setData([...data]) })` with no deps → setState → render → effect → setState…
  2. Object/array deps recreated every render: effect deps `[config]` where `const config = {userId}` is defined inline → new reference every render → effect re-runs each render. Fix: memoize (`useMemo`), move it inside the effect, or depend on the primitives (`[userId]`).
  3. Setting state derived directly from props in an effect without a guard.
  4. A `setX` directly in the render body (must be in effect/callback).
- Strict Mode (dev) double-invokes effects — by design, to surface missing cleanups.

## A12. useContext — and when it's enough vs not
`createContext(default)`, provider wrap, `useContext(Ctx)` inside a descendant. Solves **prop drilling** for low-frequency global-ish data: theme, auth user object, locale.
**Limitation:** every consumer re-renders whenever the context **value** changes by reference — high-frequency or wide state (forms, lists) drags the whole subtree. That's the boundary where Redux/zustand win (selective subscription + memoized selectors). The two-tier pattern: **Context for identity (who am I), Redux for transactional app state (what's happening)**.

## A13. useReducer vs useState — when?
`useReducer(reducer, initialState)` → `[state, dispatch]`. Prefer a reducer when:
- next state depends on previous state with branching logic (`if action.type === ...`),
- multiple fields change together (a form's steps),
- you want a single, testable, **pure** transition function (same discipline as Redux — great lab before Redux),
- several update triggers fan out to the same state shape.

```jsx
function reducer(s, a) {
  switch (a.type) {
    case 'loading':  return { ...s, loading: true, error: null };
    case 'success':  return { ...s, loading: false, items: a.items };
    case 'error':    return { ...s, loading: false, error: a.error };
    default:         return s;
  }
}
const [state, dispatch] = useReducer(reducer, { loading:false, items:[], error:null });
```
Trivial independent states (`[open]`, `[name]`) → stay with `useState`.

## A14. useMemo vs useCallback — when do they actually matter?
Both are **caches keyed by reference**:
- `useMemo(fn, deps)` — caches a computed **value**.
- `useCallback(fn, deps)` — caches the **function itself** (identity).

They *only* matter when identity/reference affects behavior:
1. Passing callbacks to children wrapped in `React.memo` (stable prop = child skips re-render).
2. Function/value used in another hook's dependency array (prevents effect storms — the A11 case).
3. Genuinely expensive computation (large list filtering/sorting on each render).

Stabilizing every function by default adds cache overhead + dependency-tracking complexity for zero gain. Rule: memoize at the **consumer boundary**, not habitually.

## A15. useRef — two jobs
1. **DOM handle:** `const el = useRef(null); <input ref={el}/>; el.current.focus()`.
2. **Mutable box that survives re-renders without triggering them:** interval ids, latest-value mirrors (`ref.current = props.value` inside an effect) to read fresh data inside stale callbacks, "mounted" flags.
Distinction vs `useState`: changing `ref.current` does **not re-render** — it's invisible to React; rendering must never *read* it for display. It's the escape hatch for "I need persistence, not reactivity."

## A16. Rules of Hooks
1. **Only at the top level** of a component/hook — never inside conditions, loops, or nested functions (early `return` counts). React identifies hooks by **call order** per component; a skipped call desynchronizes state across renders.
2. **Only from React function components or custom hooks** — not class components, not plain JS functions.
3. Custom hooks = functions named `useXxx` that call other hooks — reusable *stateful logic* sharing state but not state itself (each call site gets its own state). ESLint plugin `eslint-plugin-react-hooks` enforces all of this.

## A17. Lifecycle mapped to hooks
| Class era | Hooks era |
|---|---|
| `constructor` / lazy init | `useState(() => ...)` initializer |
| `componentDidMount` | `useEffect(fn, [])` |
| `componentDidUpdate` | `useEffect(fn, [deps])` |
| `componentWillUnmount` | cleanup returned from any effect |
| `didMount + didUpdate` runs | one effect without deps / with deps |
| `getDerivedStateFromProps` | derive during render (`useMemo`) — no hook needed |
| `shouldComponentUpdate` | `React.memo` wrapper |

Mental model: mount = effect runs, cleanup pending → update = cleanup of previous run then effect runs → unmount = final cleanup. One effect = one concern; five concerns = five effects.

**Interviewer follow-up traps (Part A):**
- "Why does mutating state directly fail silently?" → same reference, React skips re-render (A5).
- "Your list uses index keys and sorting breaks row inputs — why?" → A7.
- "setTimeout increments once instead of twice — why?" → stale closure; functional update (A10).
- "Are hooks inherited like HOCs?" → No — each component's hook list is positional and independent (A16).

---

# PART B — REACT INTERMEDIATE (what you'll actually be asked, given your resume)

## B1. Local vs lifted vs global state — the decision ladder
1. **Local** (`useState`) — only one component cares (input text, toggle).
2. **Lifted** — a few siblings care → nearest common parent (A9).
3. **Global** — many distant components care (logged-in user, permissions, cart), or prop drilling is now 3+ levels deep and polluting intermediate components.
Escalate only when drilling hurts; a whole app in Redux for a 5-screen app is over-engineering — interviewers like hearing the ladder.

## B2. Redux flow END-TO-END (narrate it in one breath)
**Component → dispatch(action) → middleware → reducer → new state → store notifies → subscribed components re-render.**
1. Component calls `dispatch({ type: 'TRANSFER_SUCCESS', payload })` (via a bound action creator).
2. Middleware intercepts first — **thunk**: if the action is a function, let it run to handle the API call and dispatch plain actions when it resolves.
3. The **store** runs the **root reducer** with `(currentState, action)`.
4. Reducers are **pure functions** — no API calls, no mutation, no `Date.now()` — and return **a new state object** (spread/`Object.assign`), never editing the old one (A5).
5. Store assigns the new state (**shallow-merges into the top-level object**), then notifies all subscribers.
6. Every component subscribing via `useSelector` re-runs its selector; those whose **selected slice** changed by reference re-render.

Say "one-way data flow, single store, state is read-only, changes only via dispatched actions" — that sentence is 80% of a Redux answer.

## B3. Redux Toolkit (RTK) — the modern default; slices
RTK kills the classic pain (action type strings, switch boilerplate, immutability discipline, store config):

```ts
// features/transfers/transferSlice.ts
const transferSlice = createSlice({
  name: 'transfer',
  initialState: { items: [] as Transfer[], status: 'idle' as Status },
  reducers: {
    received(state, action) { state.items = action.payload; },  // "mutable" — Immer makes it immutable
  },
  extraReducers: (b) => {
    b.addCase(fetchTransfers.pending,  s => { s.status = 'loading'; })
     .addCase(fetchTransfers.fulfilled, (s, a) => { s.status = 'succeeded'; s.items = a.payload; })
     .addCase(fetchTransfers.rejected, (s, a) => { s.status = 'failed'; });
  },
});
// Async thunk = action creator that can dispatch pending/fulfilled/rejected by itself
export const fetchTransfers = createAsyncThunk('transfer/fetch', async () => {
  const res = await axios.get('/api/transfers'); return res.data;
});
```
Name-drop: **Immer** (write "mutating" code, get immutability), `configureStore` (devtools + thunk pre-wired), slices auto-generate action creators/types. If they push for older style: **thunk** = async logic in dispatched functions; **saga** = generator-based (`takeLatest('FETCH', function*(){ yield call(api) })`) for complex cancellation/race rules — one-liner is enough.

## B4. Context API vs Redux — when which
| | Context API | Redux |
|---|---|---|
| Built for | Dependency injection of low-frequency values | App-wide state with many writers/readers |
| Re-render scope | **Everything below the provider** (whole-context granularity) | Per-`useSelector` slice |
| Devtools / time-travel | No | Yes (action log, state diff) |
| Async/middleware | DIY | Built-in patterns (thunk/saga) |

Choose Context for: theme, locale, auth identity. Choose Redux when many components **write** state, state transitions have business rules, or you need traceability ("why did this balance change?") — which in banking is a real audit-flavored argument.

## B5. Prop drilling — what and why avoid
Passing props through components that don't use them just to reach a deep descendant. Costs: every middle layer re-renders, signatures bloat, refactors ripple. Fix ladder: composition (pass **children** through the middle layer) → Context → Redux. Mentioning the *composition first* option signals depth.

## B6. fetch vs axios; adding a JWT automatically with interceptors
| | fetch | axios |
|---|---|---|
| Built-in? | Yes | npm package |
| JSON | `res.ok` check **then** `res.json()` (fetch does NOT throw on 404/500!) | throws on non-2xx, `.data` pre-parsed |
| Interceptors / base URL / timeout | manual | first-class |
| Cancel | `AbortController` | `AbortController` (or legacy CancelToken) |

Interceptor = centralized request/response middleware — the token and the 401 handling live in **one** place:

```ts
const api = axios.create({ baseURL: '/api' });

api.interceptors.request.use(cfg => {
  const token = sessionStorage.getItem('token');           // or from auth store
  if (token) cfg.headers.Authorization = `Bearer ${token}`;
  return cfg;
});

api.interceptors.response.use(
  r => r,
  err => {
    if (err.response?.status === 401) {                    // expired/invalid session
      sessionStorage.clear();
      window.location.href = '/login';
    }
    return Promise.reject(err);
  }
);
```
Say this in interviews: *"Every authenticated call gets the token stamped centrally — components never handle authorization."*

## B7. The loading/error/data pattern for API calls in useEffect
Three states, one reducer or object — never just "data":

```tsx
const [state, setState] = useState<{status:'idle'|'loading'|'error'|'success', data?:Tx[], error?:string}>({status:'idle'});

useEffect(() => {
  const ctrl = new AbortController();
  (async () => {
    try {
      setState({ status: 'loading' });
      const res = await api.get('/transactions', { signal: ctrl.signal });
      setState({ status: 'success', data: res.data });
    } catch (e) {
      if (!axios.isCancel(e)) setState({ status: 'error', error: 'Fetch failed' });
    }
  })();
  return () => ctrl.abort();   // cleanup (B8)
}, [accountId]);
```
Render: loading → skeleton/spinner; error → retry button + message; success → list. UX detail interviewers like: **progressive loading** (render last-known data with a subtle spinner on top) instead of blanking a populated screen.

## B8. Aborting stale requests (AbortController) — why the effect-deps dance bites
Scenario: user switches account quickly → two in-flight requests → **the slower, older one resolves last and clobbers the newer data**. Two fixes; say both:
1. **Abort on cleanup:** each effect run creates its own `AbortController`; unmount/deps-change aborts the stale one (code in B7).
2. **Ignore flag / latest-only guard:** `let active = true; ... if (active) setData(...); return () => { active = false; };`
3. (Advanced note: React 18 Strict Mode dev double-mount specifically surfaces the missing-abort bug — good "war story" line.)

## B9. Skeleton states
Skeletons = gray shimmering placeholders mimicking final layout (better than spinners for lists: perceived performance, no layout shift). Implement: `status === 'loading' && <SkeletonRows n={5}/>`. Mention tailwind shimmer/`<motion>` or simple CSS animation — the *why* (avoid content jump, reduce perceived latency) matters more than the library.

## B10. Performance: React.memo, virtualization, inline objects, list re-renders
- **React.memo(Component)** — shallow-compares props; re-render only if a prop changed by reference. Pairs with `useCallback`/`useMemo` on the props passed in (else memo is useless — every render makes fresh function/object props).
- **List virtualization** (react-window/virtuoso concept): a 10,000-row ledger renders only ~20 visible items + spacers; scrolling recycles DOM nodes → fast initial paint, low memory. Say "we'd virtualize the transactions table at a few hundred-plus rows."
- **Why lists re-render whole:** parent re-render recreates all item elements + new inline handler props (`onClick={() => ...}`) each time → memo on `Row` is defeated. Fix: memoized `Row` + `useCallback` handler + stable keys.
- **Inline objects/functions:** `style={{...}}` and arrow props create new identities per render → break memo comparisons. Hoist styles to constants; keep handlers referenced.
- Reconciliation itself is already key-diffing (A1) — keys help reuse; memo decides whether to re-render at all.
Anchor line: **"measure first — React DevTools Profiler flame chart, then memoize the hot nodes"** — never blanket-memoize.

## B11. TypeScript-flavored React (your resume's differentiator — lean on it)
- **Typing props:** an interface per component, readonly-friendly:

```tsx
interface TransferFormProps {
  accounts: Account[];                     // Account defined once in types.ts
  onSubmit: (t: NewTransfer) => void;
  disabled?: boolean;                      // optional
}
function TransferForm({ accounts, onSubmit, disabled = false }: TransferFormProps) { ... }
```
- **Typing state:** `useState<Account | null>(null)`; unions for status: `type Status = 'idle' | 'loading' | 'error'`; `useState<Status>('idle')` — the compiler now guards every branch.
- **Generics brief:** `<T,>(items: T[]) => ...` and hooks like `useSelector((s: RootState) => s)` typed by `RootState`; children typed as `React.ReactNode`. Typing the **Redux slice** (state + action payload) is where TS earns its salary — the dispatch payloads can't drift silently.

## B12. React Router essentials
```tsx
<BrowserRouter>
  <Routes>
    <Route path="/" element={<Layout/>}>
      <Route index element={<Dashboard/>} />
      <Route path="accounts/:accountId" element={<AccountDetail/>} />   // nested under Layout
      <Route element={<ProtectedRoute/>}>                              // guard wrapper (below)
        <Route path="transfers" element={<Transfers/>} />
      </Route>
      <Route path="*" element={<NotFound/>} />
    </Route>
  </Routes>
</BrowserRouter>

// in components
const { accountId } = useParams();        // string — Number() it
const navigate = useNavigate();           // navigate('/login', { replace: true })
<Link to="/transfers">Transfers</Link>
<Outlet/>                                 // renders the matched child route inside Layout
```
**Protected route pattern:**
```tsx
function ProtectedRoute() {
  const token = sessionStorage.getItem('token');
  const location = useLocation();
  return token ? <Outlet/> : <Navigate to="/login" replace state={{ from: location }} />;
}
```
Nested routes + `<Outlet/>` for shared layouts (sidebar shell) — plus role-based redirect for banking apps (D1 ties in).

## B13. Debugging Q&A — the war-room checks (memorize the checklists, they translate to any framework)

**Q. Blank/white screen — checklist?**
Console first (error type) → *Always check `npm start` output & the browser console before anything else.*
1. JS error killing the whole tree — undefined property of undefined (`user.name` when user not yet loaded → add optional chaining/loading guards).
2. Runtime error in render → React unmounts root (overlay/`ErrorBoundary` says which component).
3. Wrong env / port / dev-server crash — check terminal, `import` path typos (case!), missing default export.
4. Router `/` not matching → `<Routes>` misses index route.
5. CORS in dev — request failed, console Network shows CORS error.

**Q. Controlled input not updating?**
Value missing from state (typo in state key), not using functional update (stale), reading wrong variable name, `<input value={x}>` with **no onChange** → read-only, or re-mounting component each render (unstable `key`).

**Q. Stale state closure in setTimeout?** (A10 repeat)
Inside `setTimeout`/event handler the variable is the value **at render time**. Fix: functional update `setX(x => ...)` or a ref mirror (`latestRef.current = x` in effect).

**Q. "Cannot update a component while rendering a different component" warning?**
A render triggered another component's setState synchronously — typically calling `props.onSave()` / `setState` directly in the render body, or a parent callback invoked during render. Move the call into `useEffect`/event handlers.

**Q. Network caching gotchas?**
Browser/HTTP caching serving stale API data (dev: hard-refresh, `Cache-Control` on backend); React Query-style cache vs Redux cache; duplicated effects double-fetching; and the B8 stale-response race.

**Interviewer follow-up traps (Part B):**
- "Why do you need Redux if Context exists?" → per-slice subscriptions, devtools, middleware, many-writer state (B4).
- "fetch got a 500 and didn't throw — why?" → fetch only rejects on network failure; check `res.ok` (B6).
- "Two rapid account switches, wrong data shown — why?" → stale response race; AbortController (B8).
- "Debounce or throttle for a search box?" → debounce on input, throttle on scroll (D-list).

---

# PART C — ANGULAR CRASH COURSE (honest exposure level — say it, then show you understand it)

> Your script: *"I haven't worked on Angular in production. My experience is React + TypeScript + Redux. But since I already think in components, typed models, and service-layer API calls, I understand what Angular's pieces do — modules, DI services, RxJS streams — and the ramp-up is structured, not a restart."*

## C1. Angular vs AngularJS — the rewrite
AngularJS (v1.x, ~2010–2020, **EOL/unsupported since Jan 2022**): plain JavaScript, **MVC-ish with `$scope`**, two-way data binding by default, controllers + directives, digest cycle with watchers. Angular (2+, still versioned-to-date): a complete **rewrite** — **TypeScript**, component-based, strict unidirectional-ish data flow + explicit two-way only where declared, **hierarchical Dependency Injection**, **RxJS Observables**,NgModule-organized, actively versioned (v17+).
If the interviewer says "AngularJS" in the JD — acknowledge the legacy distinction; bank system landscapes often still carry AngularJS screens alongside Angular.

## C2. Why banks/enterprise still choose Angular
Full battery **in the box**: router, HTTP client, forms with validation, DI, testing (Jasmine/Karma) — one blessed way of doing things, which matters when 40 developers across teams/branches maintain an app for a decade. Strong typing end-to-end, a strict CLI and codemods across major versions, long-term support cadence, and structure that survives team churn. React gives you freedom; Angular gives you **conventions** — enterprises pay for predictability.

## C3. Components & templates (1-liner + minimal code)
Small units: a TypeScript class + a template (HTML + Angular syntax) + styles; the class holds state/logic, the template binds it.

```ts
@Component({
  selector: 'app-account-card',
  template: `<h3>{{account.name}}</h3><button (click)="view()">View</button>`,
})
export class AccountCardComponent {
  @Input() account!: Account;      // data in, like props
  @Output() view = new EventEmitter<void>();   // callback out
}
```

## C4. Modules (NgModule) & bootstrap flow
An NgModule declares which components/directives/pipes belong together, what it imports/exports, and (in the root module) what to **bootstrap**. Every app has one root `AppModule`; feature modules group screens (lazy-loadable). Boot order: `main.ts` → `platformBrowserDynamic().bootstrapModule(AppModule)` → module finds `bootstrap: [AppComponent]` (i.e., `<app-root>` in index.html) → router takes over. (Standalone components in v17+ can skip NgModules — mention as "the newer standalone API", a bonus point.)

## C5. Data binding — 4 types + the "banana in a box"
| Syntax | Name | Direction |
|---|---|---|
| `{{ account.balance }}` | Interpolation | class → view |
| `[balance]="a.balance"` / `[attr.aria-label]` | Property binding | class → view |
| `(click)="pay()"` | Event binding | view → class |
| `[(ngModel)]="form.amount"` | Two-way binding | both |

**Banana-in-a-box explanation:** `[(ngModel)]` is literally syntax sugar for `[ngModel]="x" (ngModelChange)="x = $event"` — property binding `[()]` *into* parentheses `()` = the banana inside the box. It's **not** AngularJS's indiscriminate dirty-checked two-way — you opt in per input, typically in template-driven forms.

## C6. Directives — structural `*` vs attribute
- **Attribute directives** change an element they sit on: `ngClass`, `ngStyle`, custom `[appHighlight]`.
- **Structural directives (`*`)** reshape the DOM by adding/removing elements: `*ngIf="error"`, `*ngFor="let t of txs; trackBy: trackTx"`, `ngSwitch`/`*ngSwitchCase`. The `*` signals that Angular wraps the element in an `<ng-template>` and conditionally instantiates it.
- `trackBy` in `*ngFor` ≈ React's `key` (A7) — without it, list identity churns on reorder. Mapping this is gold: *"React's keys — Angular's trackBy."*

## C7. Services & Dependency Injection — the heart of Angular
A `@Injectable()` class (e.g., `AccountService` with `HttpClient` calls); Angular **constructs and wires it for you** — you never `new` it. `constructor(private accountService: AccountService)` and the DI system supplies the instance. **Provider hierarchy:** registered in `inject: 'root'` → one **singleton** app-wide; registered in a module/component → new instance per scope. DI = testability (swap a mock service in tests) and clean separation: **components = view, services = data/logic**. React equivalent you know: hooks/custom hooks as the injection seam; Angular formalizes it.

## C8. Lifecycle hooks — `ngOnInit` vs `constructor` (the classic trap!)
- **constructor:** language-level class init — DI parameter assignment only. Services may not be fully ready; inputs (`@Input()`) not yet set.
- **ngOnInit:** Angular component lifecycle — after inputs are bound, **the right place** for fetch calls and initialization logic.
Full order: `ngOnChanges` (inputs) → `ngOnInit` → `ngDoCheck` → `ngAfterViewInit/ContentInit` → `ngOnDestroy` (unsubscribe! leak cleanup ≈ React's useEffect cleanup — C9).

## C9. Observables/RxJS — subscribe, unsubscribe, HttpClient, async pipe
An **Observable** is a lazy multi-value stream over time; you `subscribe()` and **must manage the subscription lifetime yourself**.

```ts
this.sub = this.http.get<Transfer[]>(`/api/transfers/${id}`)
  .pipe(catchError(e => { this.error = 'Failed'; return EMPTY; }))
  .subscribe(data => this.transfers = data);

ngOnDestroy() { this.sub.unsubscribe(); }   // leak cleanup — mirrors useEffect cleanup
```
- **Better—async pipe:** `<li *ngFor="let t of transfers$ | async">` subscribes/unsubscribes automatically; no manual lifetime management.
- **Observable vs Promise (map from what you know):** Promise = single value, always eager, no cancellation, `async/await`. Observable = many values over time, lazily executed **on subscribe, cancellable** (`unsubscribe()`/`takeUntil`), composable operators (`map/filter/switchMap` incl. auto-canceling prior requests — Angular's take on the B8 stale-race problem!), `async/await` via `firstValueFrom(toPromise)`.
- **HTTP in Angular:** `HttpClient` verbs preserved: `get/post/put/delete` — typed: `http.get<Account[]>(url)`; interceptors for JWT exist at the HTTP layer here just like axios (B6).

## C10. Forms — template-driven vs reactive + validators
| | Template-driven | Reactive |
|---|---|---|
| Where defined | In HTML `[(ngModel)]` | In the class: `FormGroup/FormControl` |
| Validation | Directives (`required`, `minlength`) | Code: `Validators.required, Validators.pattern` |
| Best for | Simple forms | Banking-grade complex/dynamic validation |

```ts
this.transferForm = this.fb.group({
  amount: [null, [Validators.required, Validators.min(1)]],
  ifsc:   ['', [Validators.pattern(/^[A-Z]{4}0[A-Z0-9]{6}$/)]],
});
```
Status flags `valid/invalid/touched/dirty`; disabled-while-submitting pattern is identical thinking to your React forms.

## C11. Routing + guards
`RouterModule` with `Routes`: `{ path: 'transfers', component: TransfersComponent, canActivate: [AuthGuard], loadChildren: () => import(...) }` — lazy modules. **Guard** (`canActivate`) = the Angular equivalent of your B12 `ProtectedRoute`: injectable returning `true`/`false`/`UrlTree` (e.g., check token in storage; redirect to `/login`). Plus `ActivatedRoute` for params (≈ `useParams`), `Router.navigate()` (≈ `useNavigate`).

## C12. Change detection — Angular zones vs React, the subtle diff
- **React:** explicit — you call a setter; React re-renders that component subtree (top-down).
- **Angular (default)**: after **any** async event (click, timer, XHR — monkey-patched via **Zone.js**), Angular checks **every component** in the tree, comparing bindings.
- **`ChangeDetectionStrategy.OnPush`:** component only re-checks when its `@Input()` **reference** changes, an event it emits, or an observable it marked with `async` emits/`markForCheck` — semantically closest to `React.memo` (B10), and the standard big-app optimization.
One-liner you can say: *"React re-renders when I tell it to; Angular by default re-checks everything on any event — OnPush narrows that like memo does, and I'd already think in those reference-comparison terms from React."*

## C13. Angular CLI — the commands to name-drop
`ng new app` scaffold, `ng serve` dev server, `ng generate component|service|guard|module transfer` (generates + wires files), `ng build --configuration production` (bundles, tree-shakes, budgets), `ng test` unit tests, `ng update` migrations. CLI-driven consistency is part of the enterprise pitch (C2).

## C14. React vs Angular — quick comparison table (memorize ~6 rows)
| | React 18 | Angular 17+ |
|---|---|---|
| Nature | Library (focus on view) | Full framework (batteries included) |
| Language | JS/TS (optional, you use TS) | TypeScript (first-class) |
| UI | JSX (JS that looks like HTML) | Templates + directives (HTML extended) |
| Structure | Components + hooks | Modules + components + services |
| Data flow | Props down, callbacks up; state via hooks | @Input/@Output, DI services, [(ngModel)] opt-in |
| Global state | Redux/Context | RxJS service stores/NGRX |
| Async data | Promises/fetch, effects | Observables/RxJS, HttpClient |
| DOM update | VDOM, diff engine | Zones + change detection (OnPush to narrow) |
| Routing | react-router (library) | Built-in @angular/router |
| Learning curve | Gentle start, freedom | Steeper start, enforced conventions |
| Typical footprint | SPAs, design systems, mixed stacks | Enterprise portals, banks, long-lived suites |

Note "AngularJS vs Angular" belongs in C1 — never blur them.

## C15. "How I'd ramp up" — the 1-week plan you can cite verbatim
- **Day 1:** TypeScript-first syntax I already know; tour of CLI (`ng new`, `ng generate`), boot flow `main.ts → AppModule → AppComponent` (C4, C13).
- **Day 2:** Components + templates + the four binding types (C3, C5), directives incl. `trackBy` (C6).
- **Day 3:** Services + DI hierarchy; move a fetch into a service; Nancy-style typed HttpClient with interceptors for the token (C7, C9).
- **Day 4:** Forms — convert a React form I know to Reactive Forms with validators (C10); lifecycle hooks, `ngOnInit` vs constructor, `ngOnDestroy` cleanup (C8).
- **Day 5:** Router — nested routes, `AuthGuard` = my `ProtectedRoute` pattern in Angular clothing (C11); OnPush change detection (C12).
- **Day 6:** RxJS deeper — `switchMap` for search-as-you-type, `takeUntil` cleanup, `async` pipe everywhere (C9).
- **Day 7:** Build a small CRUD screen against a real REST endpoint + one unit test — **end-to-end replica of something I've done in React**, so the interview can verify the ramp.
Line to use: *"A week gets me productive; the concepts aren't new — they're mapped to how I already work."*

**Interviewer follow-up traps (Part C):**
- "Do you know Angular?" → Honest + mapped: C-header script.
- "AngularJS and Angular — same thing?" → No! Rewrite (C1). Blurring this is the #1 tell of inexperience.
- "Why two-way binding is dangerous?" → Uncontrolled writes, hard-to-trace change origins; Angular makes it opt-in (C5).
- "Why banks use Angular over React?" → C2 — predictability/conventions/LTS, not raw capability.
- "ngOnInit vs constructor?" → C8. If hesitant here, the "exposure" claim collapses.

---

# PART D — FRONTEND IN BANKING CONTEXT + PRODUCTION SUPPORT ANGLE
*(This part is what makes the doc IDBI Intech-specific — they do app customization + support for BFSI clients; expect these sprinkled even for a 1-yr hire.)*

## D1. Frontend ↔ Spring Boot backend — CORS, JWT, roles
- **CORS:** browser blocks cross-origin JS calls unless the server allows them: Spring Boot side `@CrossOrigin` or a `CorsFilter`/WebMvc config allowing origin/methods/headers; dev proxy in Vite/webpack avoids it in dev. Know: **CORS is enforced by the browser, configured by the server** — a 401-with-CORS-error is usually the server, not your fetch.
- **JWT flow:** login → Spring (often Spring Security) returns a signed JWT → frontend stores it (D2) → every API call sends `Authorization: Bearer <token>` (interceptor in B6) → Spring validates signature + expiry → **roles/authorities inside the token** drive what the UI renders: `"maker" → canInitiate`, `"checker" → canApprove` — the maker-checker pattern is BFSI bread-and-butter, drop that phrase.
- **Token expiry:** reactively (401 interceptor → refresh-then-retry queue, else logout) or proactively (refresh slightly before expiry via a timer).

## D2. Where to store the token — sessionStorage vs localStorage vs httpOnly cookie
| Storage | XSS-readable? | Survives tab close | CSRF risk | Notes |
|---|---|---|---|---|
| localStorage | **Yes** | Yes | No inherent | Persistent; risky if any XSS; never store long-lived tokens there in high-security apps |
| sessionStorage | **Yes** | No (per tab) | No inherent | Common pragmatic choice for short-lived JWT; limits blast radius |
| httpOnly cookie | No (JS can't read) | Yes | **Yes** (needs `SameSite`/CSRF token) | Server-set (`Secure`, `HttpOnly`, `SameSite=Strict/Lax`) — best anti-XSS, but backend must handle CSRF |

Say: *"security tradeoff — readable-by-JS but CSRF-immune vs unreadable-but-CSRF-susceptible; in a bank I'd expect httpOnly cookie + SameSite, or short-lived JWT in sessionStorage with a refresh-token rotation scheme — I'd follow the team's standard."* Never claim plaintext localStorage is "fine."

## D3. Refresh-token flow (30-second version)
Access token short (5–30 min) + refresh token longer, presented on expiry: interceptor catches 401 → if a refresh isn't already running, call `/refresh` with the refresh token → swap in the new access token → **retry the original request (queue concurrent 401s meanwhile)** → if refresh itself fails: clear storage, redirect to login. Concurrent-request queuing detail = senior-sounding.

## D4. What "application customization" means on the frontend (their bread & butter per the JD)
Bank products are configured **per client / per LOCB (line of business)** rather than forked per bank:
- **Theming:** CSS variables/design tokens per client (colors, logo, fonts) — `:root { --primary: #0f4c81 }`.
- **Feature flags/toggles:** config from backend or launch-darkly-style service → `{ "upiEnabled": false, "beneciaryLimit": 50000 }` → UI conditionally renders/adjusts.
- **Config-driven UI:** screens defined by metadata (field list, validators, labels, workflow state) rendered generically — so a template change is a config change, not a deploy.
- **Localization:** label dictionaries (i18n), including number/date/currency formatting for Indian market (`new Intl.NumberFormat('en-IN')` → ₹, lakh/crore grouping).
Phrase it: *"same core, different customers — theming via design tokens, feature flags, and config-driven screens."*

## D5. Production-support Q&A — the ones support roles love

**Q. White screen in production — how do you debug?**
1. Scope it: all users or one? All browsers or one? After a release? (determines code vs data vs env).
2. Confirm the version actually deployed (build hash/`window.version`, release notes).
3. Open dev tools **console** → the thrown error + stack; enable/load **sourcemaps** (`x-source-mapping`, `.map` files, careful with prod exposure) to map minified code to source.
4. **Network tab:** are chunks 404ing (CDN/cache mismatch — old `index.html` cached, new chunk names missing → hard refresh/cache-invalidation fix), any failing auth/config call?
5. Replica locally with same data → ErrorBoundary/user context capture, optional error-monitoring (Sentry) breadcrumbs.
6. Immediate mitigations: roll back, feature-flag off the broken path, clear CDN cache.
Structure *scope → version → console → network → repro → mitigation* — that's a support-engineer answer.

**Q. Slow page load — how do you attack it?**
Lighthouse/Network waterfall first. Frontend levers: **bundle size** + **code splitting / lazy routes**:
```tsx
const Transfers = React.lazy(() => import('./pages/Transfers'));
<Suspense fallback={<Spinner/>}><Transfers/></Suspense>
```
Then: tree-shaking dead imports, image compression/webp, API pagination instead of 10k rows, caching headers, gzip/brotli at the server, CDN. Backend levers: N+1 queries, slow report endpoints (DBA's turf but you flag it). Never say "we upgrade the server" first.

**Q. Bug only in one browser / one user's machine, can't reproduce?**
Gather env: browser + version, OS, user role/branch data (D7!) — data-shape bugs reproduce only with their data. Remote session/screenshare (Teams), console screenshots, har file from user's Network tab, CPU/GPU quirks for rendering bugs (e.g., old Edge/IE-mode intranet setups — banks have these!). Compare working vs non-working **accounts/roles** to split code-vs-data.

**Q. Client/L mismatches — same screen behaves differently per line of business?**
Feature flags + role permissions (D4) → check the *config for that LOB* and the user's roles before suspecting code — config drift is the mundane answer, support people love it.

## D6. Core JS sprinkles (they ask these to 1-yr candidates; know them cold)

**Q. `==` vs `===`?**
`==` coerces types before comparing (`'1' == 1` → true, `null == undefined` → true); `===` compares type + value. Always `===` (and `!==`) in code reviews. Corner: `NaN !== NaN`; `Object.is` for strictest (used by React's comparison!). Trap: `0 == ''` is true; `'0' == false` is true — coercion rabbit holes; `===` avoids all of them.

**Q. `var` vs `let` vs `const`?**
`var` — function-scoped, hoisted (see below), redeclarable; `let` — block-scoped, no redeclare-in-same-scope, temporal dead zone (using before declaration throws); `const` — block-scoped, **can't be reassigned** (object *contents* still mutable — `const arr = []; arr.push(1)` is legal but `arr = []` is not). Default `const`, escalate to `let` when reassignment is required, `var` never (in modern code).

**Q. Hoisting, briefly?**
Declarations are processed before code runs: `var`/function declarations are hoisted (usable before their line, `undefined`/function value respectively); `let`/`const` are hoisted **but uninitialized** (TDZ error if read early). Function expressions/classes are not hoisted usable.

**Q. Closures — with the classic loop/setTimeout example?**
A closure = function + its outer lexical scope, alive after the outer function returned.

```js
// The classic bug
for (var i = 0; i < 3; i++) {
  setTimeout(() => console.log(i), 100);   // 3, 3, 3 — all closures share ONE var i
}
// Fix 1: let (new binding per iteration)
for (let i = 0; i < 3; i++) setTimeout(() => console.log(i), 100);  // 0, 1, 2
// Fix 2: IIFE capturing value
for (var i = 0; i < 3; i++) ((j) => setTimeout(() => console.log(j), 100))(i);
```
This exact question maps to React's stale closure (B13) — connect them out loud.
**Q. Event delegation?**
One listener on a parent instead of N on children, using `event.target`/`closest()` to identify the source — exploited by React's synthetic-event system (React attaches at root), and the trick for dynamic lists (re-rendered rows keep the parent's listener; addEventListener per row would need re-binding on every render). Memory + dynamic-friendly = the two selling points.

**Q. Flex vs Grid — one-liner each?**
**Flexbox = one-dimensional** — distribute along a row *or* a column; **Grid = two-dimensional** — define rows *and* columns simultaneously. Toolbars/nav/cards-in-a-row → flex; full-page layouts/dashboards → grid. Both compose in real apps.

**Q. Box model?**
content + padding + border + margin; `box-sizing: border-box` makes `width` include padding+border (default `content-box` inflates width — layout bugs).

**Q. Semantic HTML — why bother?**
`<header>/<nav>/<main>/<section>/<article>/<footer>` over div-soup → screen readers (a11y), SEO, maintainability. Buttons are `<button>` not `<div onClick>` (keyboard focus, role, forms).

**Q. async/await vs Promises?**
Same model, different syntax — `await` pauses inside an `async` function (no callback chains); errors via `try/catch` (vs `.catch()`); sequential vs **parallel**:
```js
// Wrong — sequential, doubles latency
const a = await getAccounts(); const b = await getTxns();
// Right — parallel
const [a, b] = await Promise.all([getAccounts(), getTxns()]);
```
Error handling gotcha: `Promise.all` rejects-fast (one failure loses the batch); `Promise.allSettled` collects all outcomes — name both.

**Q. Debounce vs throttle — with implementations (know both by heart):**
**Debounce** = run only after activity *stops* for N ms (search-as-you-type, form autosave). **Throttle** = run at most once per N ms *while* activity continues (scroll/resize handlers, analytics).

```js
function debounce(fn, ms) {
  let t;
  return (...args) => { clearTimeout(t); t = setTimeout(() => fn(...args), ms); };
}
function throttle(fn, ms) {
  let waiting = false;
  return (...args) => {
    if (waiting) return;
    waiting = true;
    fn(...args);
    setTimeout(() => { waiting = false; }, ms);
  };
}
```
Bonus React tie-in: a debounced search input avoids an API call per keystroke — and pairs with `switchMap` cancellation in Angular (C9) / `AbortController` in React (B8).

**Q. localStorage vs sessionStorage vs cookies?**
| | Size | Expiry | Sent to server? | API |
|---|---|---|---|---|
| localStorage | ~5-10MB | none (until cleared) | No | `setItem/getItem` |
| sessionStorage | ~5-10MB | tab close | No | same API |
| Cookies | ~4KB | configurable (`Expires`/`Max-Age`) | **Yes, every request (auto)** | `document.cookie` / `Set-Cookie` |

Choose: localStorage for theme/lang preference; sessionStorage for short-lived session-ish data; cookies for auth state the server must know on every request (or httpOnly variant per D2).
**Interviewer follow-up traps (Part D):**
- "Is localStorage safe for tokens?" → No, XSS-readable — D2.
- "CORS error — whose problem is it?" → Server config, browser-enforced (D1).
- "Maker-checker pattern — how would you render it?" → D1 roles/feature flags.
- "Same screen, different behavior per branch/LOB — first place you look?" → Config/feature flags per LOB, not code (D5).
- "== vs === in .5 == false?" → coercion; memorize a couple of examples (D6).
- "Promise.all vs allSettled?" → fast-fail vs collect-all (D6).

---

# RAPID REVISION CHEAT SHEET (the 15 golden bullets)
1. **VDOM reconciliation:** render → diff (type/keys/props) → minimal DOM patch → effects; O(n) via key-position heuristics.
2. **Hooks rules:** top-level only, React components/custom hooks only; hooks run **by call order** per component.
3. **`useEffect(fn, [])` = mount; `[deps]` by reference; return = cleanup (timers, subscriptions, AbortController).**
4. **Stale closure everywhere:** functional updates in timers/callbacks; ref-mirror for reads.
5. **Immutability is functional, not stylistic:** reference equality drives React & Redux updates.
6. **Redux one-liner:** dispatch → (thunk) → pure reducer → new state → subscribed selectors re-render; RTK + Immer is today's default.
7. **fetch gotcha:** `res.ok` before `.json()`; axios throws on 4xx/5xx, interceptors centralize JWT + 401.
8. **API pattern:** idle/loading/error/success + AbortController for stale races; skeletons over spinners for lists.
9. **Keys = stable ids (trackBy in Angular); index keys break with reorder/middle deletes.**
10. **Angular ≠ AngularJS:** rewrite — TS, DI, RxJS vs $scope/digest legacy; banks want Angular's conventions.
11. **Angular in your words:** components + templates bind 4 ways; services via DI (`inject:'root'` singleton); `HttpClient` Observables with `takeUntil`/async-pipe cleanup; Reactive Forms + validators; `canActivate` guards = your `ProtectedRoute`; boot: `main.ts → bootstrapModule → AppComponent`.
12. **`ngOnInit` not constructor** for initialization; `ngOnDestroy` = your useEffect cleanup.
13. **Tokens:** prefer httpOnly cookie or short-lived JWT in sessionStorage; 401 → refresh-and-retry-queue → logout.
14. **Bank customization = config-driven UI:** theming tokens, feature flags, LOB configs, i18n — not new code per bank.
15. **Prod white-screen triage order:** scope → version → console → network (chunk 404s!) → repro → rollback/flag fix; slow load = code-split lazy routes + bundle diet.

---

# LIKELIEST 10 QUESTIONS FOR THIS ROLE (ranked)
1. **"You've mostly used React — the JD mentions Angular too. Comfortable?"** → The C-header script verbatim: React+TS+Redux is my production stack; Angular I haven't used but here's the mapping + 1-week plan (C15). (*This question IS the whole doc.*)
2. **Walk me through your React project — what did you build, what was hardest?** → REST integration: typed models + axios interceptors + loading/error/skeleton states + Redux slice; hardest = stale-response races / error UX.
3. **Explain Redux flow end-to-end** → B2 narration, RTK + thunk (B3) on top.
4. **useEffect cleanup — why and what breaks without it?** → Timers/subscriptions leak + AbortController (A11, B8); StrictMode story.
5. **How do you call a protected backend API from React (Spring Boot)?** → B6 + D1: interceptor-stamped Bearer, CORS server-side, 401 → refresh (D2/D3).
6. **Controlled vs uncontrolled components** → A6 (the read-only trap first).
7. **Keys — why not array index?** → A7 (rows-with-state after sort as the concrete victim).
8. **What's Angular's equivalent of `<Route guard>` and of React keys?** → `canActivate` AuthGuard (C11) and `trackBy` (C6) — low-effort, huge-credibility crossover answers.
9. **where would you store a JWT and why?** → D2 table, tradeoff framing, "team standard" humility.
10. **White screen in production / slow load — what do you do?** → D5 triage order; lazy-route code splitting answer.

> Final delivery note for the interview: lead with React depth (A/B), volunteer the Angular map only when asked or on the JD beat (C), and sprinkle banking/production awareness (D) — that combination exactly matches "exposure to React and/or Angular" + support-ready junior hire.
