# 01 — JavaScript Deep Concepts (read BEFORE TypeScript and React)

> React, Next.js, Zustand and every streaming UI are just JavaScript. Most "React bugs" (stale state, effects running twice, race conditions, re-renders) are really JavaScript bugs about **closures, references, and the event loop**. Master this file and React becomes obvious.

**Reading order in this folder:**
`01 JavaScript` → `02 TypeScript` → `03 Frontend runtime flow (how useState, rendering, sync/async connect)` → `04 React/Next.js` → `05 State/streaming/performance` → `06 Design systems/a11y`

---

## 0. The map of this module

```mermaid
flowchart TD
  A[Values & types<br/>primitives vs objects, coercion] --> B[Execution context<br/>creation + execution phase]
  B --> C[Scope & hoisting<br/>var/let/const, TDZ]
  C --> D[Closures<br/>functions remember their scope]
  B --> E[this binding<br/>4 rules + arrows]
  E --> F[Prototypes & classes]
  D --> G[Functions<br/>HOF, currying, pure, memoize]
  B --> H[Call stack]
  H --> I[Event loop<br/>macrotasks, microtasks, rendering]
  I --> J[Promises → async/await]
  J --> K[Fetch, streams, AbortController]
  I --> L[DOM events<br/>capture, bubble, delegation]
  A --> M[Memory & GC<br/>references, leaks]
  D --> N[React hooks & stale closures]
  I --> N
  A --> O[Immutability<br/>why React needs new references]
  O --> N
```

---

## 1. Values, types and references

### 1.1 The 8 types
| Primitive (immutable, compared by value) | Object (mutable, compared by reference) |
|---|---|
| `string`, `number`, `bigint`, `boolean`, `undefined`, `null`, `symbol` | `object` — includes arrays, functions, dates, maps, sets, class instances |

```js
typeof null          // "object"  (historical bug)
typeof []            // "object"  → use Array.isArray
typeof function(){}  // "function"
typeof NaN           // "number"  → use Number.isNaN
```

### 1.2 Value vs reference — the #1 concept for React
```js
let a = 1; let b = a; b++;            // a = 1 (copied value)
const o1 = { n: 1 }; const o2 = o1;
o2.n = 2;                             // o1.n === 2 (same object in memory)
({ n: 1 } === { n: 1 })               // false — different references
```
**Why it matters:** React decides "did state change?" with `Object.is(oldState, newState)`. If you **mutate** an object and pass the same reference, React thinks nothing changed → no re-render.

```js
// ❌ mutation: same reference, React bails out
state.items.push(x); setState(state);
// ✅ new references
setState({ ...state, items: [...state.items, x] });
```

### 1.3 Copying
| Method | Depth | Notes |
|---|---|---|
| `{...obj}`, `Object.assign({}, obj)`, `[...arr]`, `arr.slice()` | Shallow | Nested objects still shared |
| `structuredClone(obj)` | Deep | Handles Map/Set/Date/cycles; not functions/DOM nodes |
| `JSON.parse(JSON.stringify(obj))` | Deep-ish | Loses Dates, undefined, functions, Map/Set |
| Immer `produce` | Structural sharing | Write "mutating" code, get new references only for changed paths (used by Redux Toolkit) |

### 1.4 Equality & coercion
- `===` strict (no coercion). `==` coerces (`0 == ""` true, `null == undefined` true). Use `===` always, except `x == null` to check null-or-undefined.
- `Object.is(NaN, NaN)` true, `Object.is(0, -0)` false — React uses `Object.is`.
- Truthy/falsy: falsy = `false, 0, -0, 0n, "", null, undefined, NaN`. Everything else truthy (including `[]`, `{}`, `"0"`).
- **React gotcha:** `{count && <Badge/>}` renders `0` when count is 0. Use `{count > 0 && …}`.
- `??` (nullish: only null/undefined) vs `||` (any falsy): `0 || 10 → 10`, `0 ?? 10 → 0`.
- Optional chaining: `user?.profile?.name`, `fn?.()`, `arr?.[0]`.

### 1.5 Numbers
IEEE-754 doubles: `0.1 + 0.2 !== 0.3`; safe integers up to `2^53 − 1` (`Number.MAX_SAFE_INTEGER`) → IDs from backends (e.g., 64-bit snowflake) must be **strings** or `BigInt`. Token counts are fine; money → integers (cents) or decimal libraries.

---

## 2. Execution context & the call stack

When JS runs code it creates an **execution context** (global, then one per function call). Each has two phases:

1. **Creation phase:** memory allocated for variables & functions in that scope (hoisting), `this` determined, outer scope reference set.
2. **Execution phase:** code runs line by line.

```
Call stack (LIFO)
┌──────────────────────┐
│ formatPrice()        │ ← running
│ renderCart()         │
│ handleClick()        │
│ (global)             │
└──────────────────────┘
```
- One call stack per thread → JS is **single-threaded**; only one piece of code runs at a time.
- Too deep recursion → `RangeError: Maximum call stack size exceeded`.
- While the stack is busy, the browser **cannot render or respond to clicks** → long tasks = jank.

---

## 3. Scope, hoisting and the TDZ

| | `var` | `let` | `const` | `function` declaration |
|---|---|---|---|---|
| Scope | Function | Block | Block | Function/block |
| Hoisted | Yes, initialized `undefined` | Yes, but uninitialized (TDZ) | Yes, TDZ | Yes, fully (callable before) |
| Re-declare | Yes | No | No | — |
| Re-assign | Yes | Yes | No (but object contents mutable) | — |

```js
console.log(a); // undefined (var hoisted)
console.log(b); // ReferenceError: Cannot access 'b' before initialization (TDZ)
var a = 1; let b = 2;

hello();        // works — function declarations are hoisted with body
function hello() {}
greet();        // TypeError: greet is not a function (var greet = undefined at this point)
var greet = () => {};
```

**Lexical scope:** a function's accessible variables are decided by **where it is written**, not where it is called. Lookup walks outward: local → enclosing → … → global (the **scope chain**).

---

## 4. Closures (the concept behind every React hook)

A **closure** = a function + the variables from the scope where it was created, kept alive as long as the function is reachable.

```js
function makeCounter() {
  let count = 0;                       // lives on after makeCounter returns
  return { inc: () => ++count, get: () => count };
}
const c = makeCounter(); c.inc(); c.inc(); c.get(); // 2
```

### 4.1 Uses
Data privacy (module pattern), function factories, memoization, debounce/throttle, event handlers remembering data, **React hooks** (every render's handlers close over *that render's* state).

### 4.2 The classic loop bug
```js
for (var i = 0; i < 3; i++) setTimeout(() => console.log(i));   // 3 3 3 — one shared i
for (let i = 0; i < 3; i++) setTimeout(() => console.log(i));   // 0 1 2 — new i per iteration
```

### 4.3 Stale closures (preview of React)
```js
function setup() {
  let value = "old";
  const log = () => console.log(value);  // captures the binding
  setInterval(log, 1000);
  value = "new";                         // log sees "new" — same binding is updated
}
```
In React, each render creates **new `const` bindings** (`const [count] = useState()`), so an old callback keeps seeing the **old render's** `count` forever → the "stale closure" bug. Full explanation in `03_frontend-runtime-flow`.

### 4.4 Memoize with a closure
```js
function memoize(fn) {
  const cache = new Map();
  return (arg) => cache.has(arg) ? cache.get(arg) : (cache.set(arg, fn(arg)), cache.get(arg));
}
```

---

## 5. `this` — four binding rules (+ arrows)

| Rule (priority high → low) | Example | `this` is |
|---|---|---|
| 1. `new` binding | `new User()` | The new object |
| 2. Explicit | `fn.call(obj)`, `fn.apply(obj)`, `fn.bind(obj)` | `obj` |
| 3. Implicit | `obj.method()` | `obj` (the thing left of the dot) |
| 4. Default | `fn()` | `undefined` in strict mode / modules (globalThis in sloppy) |
| Arrow functions | `() => this` | **No own `this`** — uses enclosing lexical `this` |

```js
const user = { name: "Ajit", hi() { return this.name; } };
const hi = user.hi;
hi();                    // undefined (lost implicit binding) — classic callback bug
setTimeout(user.hi);     // same problem
setTimeout(() => user.hi()); // ✅
const bound = user.hi.bind(user); bound(); // "Ajit"
```
Why React function components + hooks avoid this entire category (class components needed `this.handleClick = this.handleClick.bind(this)`).

### Implement `bind` (interview favourite)
```js
Function.prototype.myBind = function (ctx, ...preset) {
  const fn = this;
  return function (...args) {
    return new.target ? new fn(...preset, ...args) : fn.apply(ctx, [...preset, ...args]);
  };
};
```

---

## 6. Prototypes & classes

Every object has a hidden `[[Prototype]]` link. Property lookup walks the **prototype chain** until found or `null`.
```js
const arr = [];
arr.__proto__ === Array.prototype;                 // true
Array.prototype.__proto__ === Object.prototype;    // true
Object.prototype.__proto__ === null;               // end of chain
```
`class` is syntax sugar over prototypes:
```js
class Animal { constructor(n) { this.name = n; } speak() { return `${this.name} makes a sound`; } }
class Dog extends Animal { speak() { return `${super.speak()} — woof`; } }
// Dog.prototype.__proto__ === Animal.prototype
```
Modern extras: private fields `#secret`, static blocks, `static` methods. Methods live on the prototype (shared), arrow-function class fields live on each instance (more memory, but auto-bound).

---

## 7. Functions: first-class, higher-order, pure

- **First-class:** functions are values (pass, return, store).
- **Higher-order function (HOF):** takes or returns a function — `map`, `filter`, `reduce`, middleware, HOCs, custom hooks factories.
- **Pure function:** same input → same output, no side effects. React render functions **must be pure** (that's why side effects go in `useEffect`/handlers).
- **Currying / partial application:**
```js
const curry = (fn) => function c(...a) { return a.length >= fn.length ? fn(...a) : (...b) => c(...a, ...b); };
const add3 = curry((a, b, c) => a + b + c); add3(1)(2)(3); // 6
```
- **Composition:** `const compose = (...fns) => (x) => fns.reduceRight((v, f) => f(v), x);`

### Array methods you must know cold
`map, filter, reduce, find, findIndex, findLast, some, every, flat, flatMap, includes, at, sort (mutates!), toSorted (non-mutating), toReversed, toSpliced, with, Array.from, Object.entries/fromEntries, Object.groupBy`.

```js
// reduce: group messages by role
const byRole = messages.reduce((acc, m) => ((acc[m.role] ??= []).push(m), acc), {});
```
⚠️ `sort`, `reverse`, `splice` **mutate** → never use them directly on React state; use `toSorted`, `toReversed`, or copy first.

---

## 8. Iterators & generators (how streaming parsers are written)

- **Iterable protocol:** object has `[Symbol.iterator]()` returning `{ next() → {value, done} }`. Used by `for…of`, spread, destructuring.
- **Generator:** `function*` pauses at `yield` and resumes later — lazy sequences.
- **Async generator:** `async function*` + `for await…of` — perfect for consuming a stream of tokens.

```js
function* ids() { let i = 0; while (true) yield `msg_${i++}`; }
const gen = ids(); gen.next().value; // "msg_0"

async function* lines(stream) {                 // stream: ReadableStream<string>
  const reader = stream.getReader(); let buf = "";
  while (true) {
    const { value, done } = await reader.read();
    if (done) { if (buf) yield buf; return; }
    buf += value;
    const parts = buf.split("\n"); buf = parts.pop();
    for (const p of parts) yield p;
  }
}
for await (const line of lines(res.body.pipeThrough(new TextDecoderStream()))) console.log(line);
```

---

## 9. Synchronous vs asynchronous — the core model

### 9.1 Synchronous
Code runs top-to-bottom; each line finishes before the next. Blocking: a 2-second loop freezes the page.

### 9.2 Asynchronous
JS hands slow work (timers, network, file, I/O) to the **host environment** (browser Web APIs / Node libuv). When done, a **callback is queued**. The **event loop** runs it later when the call stack is empty.

```mermaid
flowchart LR
  subgraph JS["JS engine (single thread)"]
    CS[Call Stack]
    HEAP[(Heap: objects)]
  end
  subgraph WEB["Browser Web APIs (other threads)"]
    T[Timers]
    N[fetch / XHR / network]
    D[DOM events]
  end
  CS -- "setTimeout / fetch / addEventListener" --> WEB
  WEB -- "callback ready" --> MQ[Macrotask queue<br/>timers, I/O, events, MessageChannel]
  WEB -- "promise settled" --> MIQ[Microtask queue<br/>promise reactions, queueMicrotask, MutationObserver]
  MIQ -- "drain ALL when stack empty" --> CS
  MQ -- "take ONE per loop turn" --> CS
  CS -. "between tasks" .-> R[Render: rAF → style → layout → paint]
```

### 9.3 One turn of the browser event loop (exact order)
1. Take **one** macrotask (e.g., a click handler, a timer callback, a network response callback) and run it to completion.
2. **Drain the microtask queue completely** (including microtasks added while draining).
3. If it's time to render (~every 16.7 ms at 60 Hz): run `requestAnimationFrame` callbacks → style → layout → paint.
4. (Optionally `requestIdleCallback` if idle.) Repeat.

**Consequences:**
- Microtasks can **starve** rendering (an infinite promise chain freezes the page).
- `setTimeout(fn, 0)` is ≥ 0 ms (nested timers clamp to ≥ 4 ms) and always after current microtasks.
- `await` splits a function: everything after `await` runs as a microtask continuation.

### 9.4 Output-prediction drills (practice until instant)
```js
console.log("A");
setTimeout(() => console.log("B"), 0);
Promise.resolve().then(() => console.log("C")).then(() => console.log("D"));
queueMicrotask(() => console.log("E"));
console.log("F");
// A F C E D B
```
```js
async function run() {
  console.log(1);
  await null;              // rest of function becomes a microtask
  console.log(2);
}
console.log(0); run(); console.log(3);
// 0 1 3 2
```
```js
setTimeout(() => console.log("t1"));
Promise.resolve().then(() => { console.log("p1"); setTimeout(() => console.log("t2")); });
setTimeout(() => console.log("t3"));
// p1 t1 t3 t2
```
```js
new Promise((res) => { console.log("executor"); res(); }).then(() => console.log("then"));
console.log("after");
// executor after then   ← the executor runs SYNCHRONOUSLY
```

### 9.5 Node.js differences (for full-stack)
Node phases: timers → pending callbacks → poll (I/O) → check (`setImmediate`) → close. `process.nextTick` runs **before** promise microtasks. Never block the Node event loop with CPU work (use worker_threads).

---

## 10. Promises (deep)

A Promise is an object representing a future value with 3 states: **pending → fulfilled | rejected** (settled once, immutable after).

```js
const p = new Promise((resolve, reject) => { /* runs synchronously */ });
p.then(onFulfilled, onRejected)   // returns a NEW promise → chaining
 .catch(onRejected)               // = then(undefined, onRejected)
 .finally(cleanup);               // runs either way, passes value through
```

### Chaining rules
- Return a value from `then` → next promise fulfills with it.
- Return a promise → next waits for it (flattening).
- Throw → next promise rejects → skips to nearest `catch`.
- Forgetting to `return` inside `then` breaks the chain (next step runs early with `undefined`).

### Combinators
| API | Resolves when | Rejects when | Use |
|---|---|---|---|
| `Promise.all` | All fulfill (array of values) | **First** rejection | Parallel required calls |
| `Promise.allSettled` | All settle (statuses) | Never | Parallel best-effort (e.g., multiple retrievers) |
| `Promise.race` | First settles | First settles with rejection | Timeouts |
| `Promise.any` | First fulfills | All reject (AggregateError) | Fastest healthy provider |
| `Promise.withResolvers()` | — | — | Get resolve/reject outside executor |

### Implement `Promise.all` (interview favourite)
```js
function promiseAll(items) {
  return new Promise((resolve, reject) => {
    const results = []; let done = 0; const list = [...items];
    if (list.length === 0) return resolve([]);
    list.forEach((item, i) => {
      Promise.resolve(item).then((v) => {
        results[i] = v;                      // keep original order
        if (++done === list.length) resolve(results);
      }, reject);
    });
  });
}
```

### Timeout wrapper & concurrency limiter
```js
const withTimeout = (p, ms) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error("timeout")), ms))]);

async function mapLimit(items, limit, fn) {            // run at most `limit` at once
  const results = new Array(items.length); let next = 0;
  async function worker() { while (next < items.length) { const i = next++; results[i] = await fn(items[i], i); } }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return results;
}
```

### Unhandled rejections
A rejected promise without a handler triggers `unhandledrejection` (browser) / crashes Node by default. Always `await` inside `try/catch` or attach `.catch`.

---

## 11. async/await

`async` function always returns a Promise. `await x` = "pause this function, let others run, resume as a microtask when `x` settles".

```js
// Sequential (slow): total = a + b
const user = await getUser(); const orders = await getOrders();
// Parallel (fast): total = max(a, b)
const [user2, orders2] = await Promise.all([getUser(), getOrders()]);
```
Pitfalls:
- `await` in `forEach` does nothing useful (forEach ignores returned promises) → use `for…of` (sequential) or `Promise.all(arr.map(...))` (parallel).
- Top-level `await` works in ES modules.
- `try/catch` around `await` catches rejections; `finally` for cleanup (e.g., `setLoading(false)`).

---

## 12. Network: fetch, streams, cancellation

```js
const ctrl = new AbortController();
const timer = setTimeout(() => ctrl.abort(new Error("timeout")), 30_000);
try {
  const res = await fetch("/api/chat", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text }), signal: ctrl.signal,
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);   // fetch only rejects on NETWORK errors, not 4xx/5xx!
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
  for (;;) { const { value, done } = await reader.read(); if (done) break; onChunk(value); }
} catch (e) {
  if (e.name === "AbortError") { /* user pressed stop */ } else throw e;
} finally { clearTimeout(timer); }
```
Key facts: `fetch` resolves on HTTP errors (check `res.ok`); body can be consumed once; `AbortSignal.timeout(ms)` and `AbortSignal.any([...])` exist; streams are **backpressured** (reader pulls).

---

## 13. DOM events: capture, target, bubble, delegation

```
Capture phase (window → document → … → parent)  ↓
Target phase (the clicked element)               ●
Bubble phase (parent → … → document → window)    ↑
```
```js
list.addEventListener("click", (e) => {           // event delegation: one listener for many items
  const btn = e.target.closest("button[data-id]");
  if (btn) remove(btn.dataset.id);
});
```
- `e.target` = element clicked; `e.currentTarget` = element the listener is on.
- `stopPropagation()` stops bubbling; `preventDefault()` stops default action (form submit, link nav).
- `{ passive: true }` for scroll/touch listeners (lets the browser scroll without waiting).
- **React uses delegation**: it attaches one listener per event type at the **root container** and dispatches "synthetic events" through its own tree (see `03`).

---

## 14. Timing utilities: debounce, throttle, rAF

```js
function debounce(fn, ms) {                        // run after the user STOPS for ms (search box)
  let t; return (...args) => { clearTimeout(t); t = setTimeout(() => fn(...args), ms); };
}
function throttle(fn, ms) {                        // run at most once per ms (scroll, resize)
  let last = 0, timer;
  return (...args) => {
    const now = Date.now(), remaining = ms - (now - last);
    if (remaining <= 0) { last = now; fn(...args); }
    else { clearTimeout(timer); timer = setTimeout(() => { last = Date.now(); fn(...args); }, remaining); }
  };
}
function rafBatch(flush) {                         // at most once per frame (token streaming!)
  let scheduled = false;
  return () => { if (!scheduled) { scheduled = true; requestAnimationFrame(() => { scheduled = false; flush(); }); } };
}
```

---

## 15. Memory management & leaks

- Garbage collection = **mark-and-sweep**: anything unreachable from roots (globals, stack, active closures) is freed.
- Common frontend leaks:
  1. Event listeners / intervals / subscriptions not removed on unmount (missing `useEffect` cleanup).
  2. Closures holding large objects (e.g., a handler capturing a 50 MB array).
  3. Detached DOM nodes still referenced from JS.
  4. Unbounded caches/maps (chat history growing forever) → LRU or `WeakMap`.
  5. Open streams/WebSockets never closed.
- `WeakMap`/`WeakSet`/`WeakRef`: keys don't prevent GC — metadata attached to objects without leaks.
- Find leaks: DevTools Memory → heap snapshots → compare, look for "Detached" nodes.

---

## 16. Modules

| | ES Modules (ESM) | CommonJS (CJS) |
|---|---|---|
| Syntax | `import/export` | `require/module.exports` |
| Loading | Static, analyzable → **tree-shaking** | Dynamic, runtime |
| Async | Yes, supports top-level await | Sync |
| Bindings | **Live** bindings | Copied values |
| Where | Browsers, modern Node, bundlers | Older Node packages |

Dynamic `import()` returns a promise → **code splitting** (`React.lazy`, `next/dynamic`). Modules are evaluated **once** and cached (singletons — careful with module-level state in SSR: shared across requests!).

---

## 17. Modern language features worth naming
Destructuring with defaults, rest/spread, optional chaining, nullish coalescing, logical assignment (`??=`, `||=`), template literals & tagged templates, `Map`/`Set` (ordered, any key type), `Symbol`, `Proxy`/`Reflect` (how Vue/MobX/Immer track changes), `Object.freeze` (shallow), getters/setters, labeled template, `Intl` (dates/numbers/plurals — i18n), `Array.prototype.at`, `structuredClone`, `AbortSignal.timeout`, `Array.fromAsync`, `Object.groupBy`.

```js
// Proxy: how Immer-like "draft" tracking works conceptually
const track = (obj, onSet) => new Proxy(obj, { set(t, k, v) { onSet(k, v); return Reflect.set(t, k, v); } });
```

---

## 18. Web Workers (true parallelism in the browser)
Workers run JS on another thread with **no DOM access**; communicate via `postMessage` (structured clone) or transfer `ArrayBuffer`s. Use for: markdown parsing + syntax highlighting of long LLM answers, tokenizing, client-side embeddings, CSV parsing. `SharedArrayBuffer` + `Atomics` for shared memory (requires cross-origin isolation).

---

## 19. Error handling
- `try/catch/finally` for sync and `await`; `.catch` for promise chains.
- Custom errors: `class RateLimitError extends Error { constructor(msg, retryAfter) { super(msg); this.name = "RateLimitError"; this.retryAfter = retryAfter; } }`; `error.cause` for chaining.
- Global handlers: `window.onerror`, `unhandledrejection` → send to Sentry.
- In React: **error boundaries** catch render errors only — not errors in event handlers or async code (handle those yourself).

---

## 20. Interview question bank (with one-line answers)
1. **Closure?** A function bundled with references to its lexical scope; keeps variables alive after the outer function returns.
2. **`var` vs `let` in loops with timeouts?** `var` shares one binding (3 3 3); `let` creates one per iteration (0 1 2).
3. **Microtask vs macrotask?** Microtasks (promises) fully drain after each macrotask and before rendering; macrotasks (timers, events) run one per loop turn.
4. **Why does `fetch` not throw on 404?** It only rejects on network failure; check `res.ok`.
5. **`==` vs `===`?** `==` coerces types; `===` doesn't.
6. **Arrow vs regular functions?** Arrows have lexical `this`, no `arguments`, can't be `new`-ed.
7. **Shallow vs deep copy?** Shallow copies top level only; nested objects are shared.
8. **Debounce vs throttle?** Debounce waits for quiet; throttle limits rate.
9. **Event delegation?** One listener on an ancestor handles events from many children via bubbling.
10. **How to cancel a fetch?** `AbortController.abort()` → fetch rejects with `AbortError`.
11. **Why is JS single-threaded but async?** The engine runs on one thread; the host does I/O elsewhere and queues callbacks for the event loop.
12. **What does `async` return?** Always a Promise.
13. **Promise.all vs allSettled?** `all` fails fast on the first rejection; `allSettled` waits for all and reports each outcome.
14. **What causes memory leaks in SPAs?** Un-removed listeners/intervals/subscriptions, retained closures, detached DOM, unbounded caches.
15. **Implement:** `debounce`, `throttle`, `Promise.all`, `bind`, `curry`, `deepClone`, `EventEmitter`, `flatten`, `memoize` — practice all nine by hand.

```js
// EventEmitter (pub/sub) — basis of stores like Zustand
class Emitter {
  #map = new Map();
  on(evt, fn) { (this.#map.get(evt) ?? this.#map.set(evt, new Set()).get(evt)).add(fn); return () => this.off(evt, fn); }
  off(evt, fn) { this.#map.get(evt)?.delete(fn); }
  emit(evt, ...args) { this.#map.get(evt)?.forEach((fn) => fn(...args)); }
}
```
