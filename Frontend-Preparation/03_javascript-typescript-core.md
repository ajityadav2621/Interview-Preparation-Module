# 03 — JavaScript & TypeScript Core (Short, With Internals)

> Interviewers test JS fundamentals to see whether you understand *why* the framework behaves the way it does.

**Go deeper:** [14 — JavaScript deep dive](14_javascript-deep-dive.md) · [15 — Async, promises & scheduling](15_async-javascript-promises.md) · [18 — TypeScript deep dive](18_typescript-deep-dive.md)

---

## 1. Execution context, scope and closures

```mermaid
flowchart TB
  G["Global execution context"] --> F1["makeCounter() context<br/>count = 0"]
  F1 --> R["returns increment()"]
  R -. "keeps a reference to" .-> ENV["Lexical environment<br/>count lives here, not on the stack"]
```

```js
function makeCounter() {
  let count = 0;                 // stays alive because of the closure
  return () => ++count;
}
const next = makeCounter();
next(); next(); // 2
```

**Internally:** each function stores a hidden `[[Environment]]` pointer to the scope where it was created. When the outer function returns, its variables stay on the heap because something still references them.

**Where closures appear in real work:** React hooks (stale closures!), debounce/throttle, module privacy, memoisation.

```js
// Stale closure bug in React
useEffect(() => {
  const id = setInterval(() => setCount(count + 1), 1000); // count is frozen at first render
  return () => clearInterval(id);
}, []);
// Fix: functional update
setCount(c => c + 1);
```

---

## 2. `this` in four rules

| Call style | `this` is |
|---|---|
| `obj.method()` | `obj` |
| `fn()` | `undefined` (strict) / `window` |
| `fn.call(x)` / `bind(x)` | `x` |
| `new Fn()` | the new object |
| Arrow function | inherited from the enclosing scope (never rebinds) |

---

## 3. Prototypes (what `class` compiles to)

```mermaid
flowchart LR
  o["dog object<br/>name: 'Rex'"] -- "__proto__" --> DP["Dog.prototype<br/>bark()"]
  DP -- "__proto__" --> AP["Animal.prototype<br/>eat()"]
  AP -- "__proto__" --> OP["Object.prototype<br/>toString()"]
  OP -- "__proto__" --> N["null"]
```

Property lookup walks this chain. `class` is syntax sugar on top of it.

---

## 4. Async: callbacks → promises → async/await

```js
async function loadUser(id, signal) {
  const res = await fetch(`/api/users/${id}`, { signal }); // cancellable
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

// Run independent requests in parallel, not one after another
const [user, orders] = await Promise.all([loadUser(1), loadOrders(1)]);

// Tolerate partial failure
const results = await Promise.allSettled([a(), b(), c()]);
```

| Combinator | Resolves when | Rejects when |
|---|---|---|
| `Promise.all` | all succeed | first failure |
| `Promise.allSettled` | all finish | never |
| `Promise.race` | first settles | first settles with error |
| `Promise.any` | first success | all fail |

**Internals:** `await` splits the function; the rest is scheduled as a **microtask** when the promise resolves. Always pass an `AbortController` signal for requests a user can abandon (typing in search, route change).

---

## 5. Must-code utilities

```js
// Debounce: run after the user stops typing
function debounce(fn, ms) {
  let t;
  return (...args) => { clearTimeout(t); t = setTimeout(() => fn(...args), ms); };
}

// Throttle: run at most once per interval (scroll, resize)
function throttle(fn, ms) {
  let last = 0;
  return (...args) => {
    const now = Date.now();
    if (now - last >= ms) { last = now; fn(...args); }
  };
}

// Retry with exponential backoff + jitter
async function retry(fn, tries = 3, base = 200) {
  for (let i = 0; ; i++) {
    try { return await fn(); }
    catch (e) {
      if (i >= tries - 1) throw e;
      await new Promise(r => setTimeout(r, base * 2 ** i + Math.random() * 100));
    }
  }
}
```

---

## 6. Memory & garbage collection

- V8 uses **generational GC**: short-lived objects in the young generation (fast scavenges), survivors promoted to old generation (mark-sweep-compact).
- Common frontend leaks: event listeners not removed, `setInterval` never cleared, detached DOM nodes kept in arrays, large caches without limits, closures holding big objects.
- Find them: Chrome DevTools → Memory → heap snapshots → compare → look for "Detached" nodes.

---

## 7. TypeScript — what seniors use

```ts
// Discriminated unions model UI states — impossible states become impossible
type Remote<T> =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "error"; error: string }
  | { status: "success"; data: T };

function render(r: Remote<User>) {
  switch (r.status) {
    case "success": return r.data.name;   // data is available only here
    case "error":   return r.error;
    default:        return "…";
  }
}

// Generics with constraints
function pluck<T, K extends keyof T>(items: T[], key: K): T[K][] {
  return items.map(i => i[key]);
}

// Utility types
type UserPreview = Pick<User, "id" | "name">;
type UserPatch   = Partial<Omit<User, "id">>;
type ReadonlyUser = Readonly<User>;

// satisfies: check shape without widening the type
const routes = { home: "/", user: "/u/:id" } satisfies Record<string, string>;

// Runtime validation at the boundary (types vanish at runtime!)
import { z } from "zod";
const UserSchema = z.object({ id: z.string(), name: z.string() });
type User = z.infer<typeof UserSchema>;
const user = UserSchema.parse(await res.json());
```

**Professional line:** "TypeScript protects me at compile time; Zod protects me at the network boundary. I model UI state as discriminated unions so components can't render data while still loading."

---

## 8. Interview questions

1. Explain closures with a real bug you fixed (stale closure in a hook).
2. `==` vs `===`; `null` vs `undefined`; why `typeof null === "object"`.
3. Event delegation — one listener on the parent, use `event.target`. Saves memory on big lists.
4. `var` / `let` / `const` and the temporal dead zone.
5. `interface` vs `type` — interfaces merge and extend; types handle unions, mapped and conditional types.
6. `unknown` vs `any` — `unknown` forces narrowing before use.
