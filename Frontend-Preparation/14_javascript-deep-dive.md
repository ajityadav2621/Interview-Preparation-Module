# 14 — JavaScript Deep Dive: The Mental Models

> JavaScript is small enough to learn in a week and deep enough to study for a decade. Interviews rarely test trivia; they test whether you can predict what the engine will do when state, closures, references and async meet real UI code. This note builds the mental models behind the bugs you will actually debug.

**Companion notes:** [03 — JS & TS core](03_javascript-typescript-core.md) · [15 — Async, promises & scheduling](15_async-javascript-promises.md) · [18 — TypeScript deep dive](18_typescript-deep-dive.md)

---

## 1. What actually runs your code

```mermaid
flowchart LR
  S["Source .js / .ts"] --> P["Parser<br/>tokens → AST"]
  P --> I["Ignition<br/>bytecode + interpreter"]
  I --> E["Execute on the call stack"]
  E --> H{"Function is hot?"}
  H -- yes --> O["Optimising compiler<br/>Maglev / TurboFan machine code"]
  H -- no --> E
  O --> D{"Assumptions break?"}
  D -- yes --> I
  D -- no --> O
```

- **ECMAScript** is the language specification. **V8** (Chrome, Node, Edge), **SpiderMonkey** (Firefox) and **JavaScriptCore** (Safari) implement it.
- A **realm** has one global object and one call stack. A page can have several realms: iframes, workers, the main thread.
- JavaScript is **single-threaded per realm**, but not single-threaded as a platform: the browser runs rendering, networking and worker threads alongside it.
- The stack holds **frames** (arguments, locals, return address). Objects and closures live on the **heap**.

> **Interview answer:** "JS does not have threads in the language; it has an event loop and a run-to-completion call stack. Concurrency comes from the host — network, timers, rendering and workers — not from running two JS functions at the same time on one thread."

---

## 2. Execution contexts, environment records and hoisting

When a function is called, the engine creates a **function execution context**:

1. **Creation phase** — create the environment, bind parameters, hoist declarations, set `this`.
2. **Execution phase** — run statements line by line.

The **environment record** is the bag of bindings a function can see:

- **Declarative record** — `let`, `const`, `class`, function declarations.
- **Object record** — `var` and function declarations in the global scope become properties of the global object.
- The **outer environment reference** creates the scope chain.

### What is hoisted

| Declaration | Hoisted? | Initial value | Scope |
|---|---|---|---|
| `function f() {}` | Yes, fully | The function | Enclosing scope |
| `var x` | Yes | `undefined` | Function / global |
| `let x` / `const x` | Created, not initialised | **TDZ** until the declaration runs | Block |
| `class C {}` | Created, not initialised | **TDZ** | Block |
| `function` inside a block | Block-scoped (with legacy web semantics) | The function | Block |

```js
console.log(a); // undefined — var is hoisted
var a = 1;

console.log(b); // ReferenceError — TDZ
let b = 2;

sayHi();        // works — function declarations are fully hoisted
function sayHi() { console.log("hi"); }

sayBye();       // TypeError — sayBye is undefined at call time
var sayBye = () => console.log("bye");
```

**Why TDZ exists:** `let` and `const` should not be usable before initialisation. The engine creates the binding but marks it uninitialised, so reading it throws instead of silently returning `undefined`.

```js
// The classic loop bug
for (var i = 0; i < 3; i++) {
  setTimeout(() => console.log(i)); // 3, 3, 3 — one shared var binding
}
for (let j = 0; j < 3; j++) {
  setTimeout(() => console.log(j)); // 0, 1, 2 — a new binding per iteration
}
```

> **Senior explanation:** "`var` is function-scoped and hoisted as `undefined`; `let`/`const` are block-scoped and live in the temporal dead zone. The loop difference is not a special rule — it is a fresh binding per iteration."

---

## 3. Closures: a function plus the environment it remembers

A closure is **not** "a function inside a function". It is a function together with the lexical environment in which it was created, even after that environment's stack frame is gone.

```mermaid
flowchart TB
  G["Global environment"] --> F["makeCounter() environment<br/>count = 0"]
  F --> C["increment function object<br/>[[Environment]] → F"]
  C --> H["Heap: count stays alive"]
  F -. "stack frame returns" .-> X["frame discarded"]
```

```js
function makeCounter() {
  let count = 0;
  return {
    increment() { return ++count; },
    value() { return count; },
  };
}

const counter = makeCounter();
counter.increment(); // 1
counter.increment(); // 2
counter.value();     // 2
```

The engine does not keep the whole stack frame — it keeps only the bindings that inner functions reference. That is why closures can be cheaper than people fear, and why holding one closure can still keep a large object alive.

### Where closures show up in application code

**1. Private module state**

```js
function createAuthStore() {
  let token = null;                       // not reachable from outside
  return {
    set(next) { token = next; },
    get() { return token; },
    clear() { token = null; },
  };
}
```

**2. Memoisation**

```js
function memoize(fn) {
  const cache = new Map();
  return function memoized(...args) {
    const key = args.length === 1 ? args[0] : JSON.stringify(args);
    if (cache.has(key)) return cache.get(key);
    const value = fn.apply(this, args);
    cache.set(key, value);
    return value;
  };
}
```

**3. Stale closures in React**

```tsx
function Timer() {
  const [count, setCount] = useState(0);

  useEffect(() => {
    const id = setInterval(() => {
      // This closure captured count from the render that installed it.
      setCount(count + 1); // always 0 + 1
    }, 1000);
    return () => clearInterval(id);
  }, []); // never re-runs, so the closure never updates

  return <p>{count}</p>;
}
```

Fix it with a functional update when the next state depends on the previous state:

```tsx
setCount((current) => current + 1);
```

Or re-subscribe when the value changes, or read the latest value through a ref. The key question is always: **which render created this function, and which variables did it capture?**

**4. Event listeners and memory**

```js
function attach(element) {
  const hugeData = loadHugeData();
  const handler = () => console.log(hugeData.length);
  element.addEventListener("click", handler);
  // If the element outlives the page section, the listener keeps hugeData alive.
  return () => element.removeEventListener("click", handler);
}
```

### Closures and `this` are different things

A closure captures **variables** lexically. `this` is a **call-site** binding (except for arrow functions, which capture `this` lexically). Do not explain one with the other.

---

## 4. `this`, `call`, `apply`, `bind`

`this` is determined by **how a function is called**, not where it is defined — with one exception, arrow functions.

| Call form | `this` |
|---|---|
| `obj.method()` | `obj` |
| `fn()` in strict mode | `undefined` |
| `fn()` in sloppy mode | global object |
| `fn.call(x, ...)` / `fn.apply(x, [...])` | `x` |
| `const g = fn.bind(x)` then `g()` | `x` |
| `new Fn()` | the newly created object |
| arrow function | lexical `this` from the enclosing scope |
| class method | instance when called as `instance.method()`; the class body is strict |

```js
const user = {
  name: "Ajit",
  greet() { return `Hi ${this.name}`; },
};

const greet = user.greet;
greet();                 // TypeError in strict mode / "Hi undefined" in sloppy mode
user.greet();            // "Hi Ajit"
greet.call(user);        // "Hi Ajit"
const bound = user.greet.bind(user);
bound();                 // "Hi Ajit"
```

**Precedence:** `new` beats `bind`. A bound function used with `new` ignores the bound `this` and returns a new instance.

```js
function Person(name) { this.name = name; }
const Bound = Person.bind({ name: "ignored" });
const p = new Bound("Ajit");
p.name; // "Ajit"
```

**React example:** passing `this.handleClick` without binding loses `this`. Class fields with arrow functions capture the instance:

```tsx
class Search extends React.Component {
  state = { value: "" };
  handleChange = (event) => this.setState({ value: event.target.value });
  render() {
    return <input value={this.state.value} onChange={this.handleChange} />;
  }
}
```

**`call` vs `apply` vs `bind`**

- `call(ctx, a, b)` — invoke now with arguments listed.
- `apply(ctx, [a, b])` — invoke now with an array-like.
- `bind(ctx, a)` — return a new function with `this` fixed (and optionally leading arguments).

**Modern guidance:** use arrow functions for callbacks that should keep the surrounding `this`, and avoid `this` entirely in functional React code.

---

## 5. Objects, prototypes and classes

### Everything is not "an object"

Primitives (`string`, `number`, `boolean`, `symbol`, `bigint`, `undefined`, `null`) are not objects. Property access on a primitive temporarily **boxes** it into a wrapper object (`String`, `Number`, ...). That is why `"abc".toUpperCase()` works.

### The prototype chain

```mermaid
flowchart LR
  D["dog instance<br/>own: name"] --> DP["Dog.prototype<br/>bark()"]
  DP --> AP["Animal.prototype<br/>eat()"]
  AP --> OP["Object.prototype<br/>toString(), hasOwnProperty()"]
  OP --> N["null"]
```

Property lookup:

1. Own properties of the object.
2. Its prototype.
3. The prototype's prototype.
4. ... until `null`.

```js
const animal = { eat() { return "eating"; } };
const dog = Object.create(animal);
dog.name = "Rex";

dog.eat();                       // inherited
Object.hasOwn(dog, "eat");       // false
Object.hasOwn(dog, "name");      // true
"eat" in dog;                    // true — checks the chain
Object.keys(dog);                // ["name"] — own enumerable only
for (const key in dog) { }       // includes inherited enumerable properties
```

### `class` is syntax sugar over prototypes

```js
class Animal {
  constructor(name) { this.name = name; }
  eat() { return `${this.name} eats`; }
  static create(name) { return new Animal(name); }
}

class Dog extends Animal {
  constructor(name) { super(name); this.kind = "dog"; }
  bark() { return `${this.name} barks`; }
}

const rex = new Dog("Rex");
Object.getPrototypeOf(rex) === Dog.prototype;        // true
Object.getPrototypeOf(Dog.prototype) === Animal.prototype; // true
```

Class methods are **non-enumerable** properties on the prototype. Instance fields are own properties. `super.method()` works because each method has a hidden `[[HomeObject]]` pointing at its class's prototype.

**`instanceof`** walks the prototype chain:

```js
rex instanceof Dog;    // true
rex instanceof Animal; // true
rex instanceof Object; // true
```

**Gotcha:** objects created with `Object.create(null)` have no prototype, so they have no `toString`, `hasOwnProperty`, etc. Useful for dictionary maps when you do not want inherited keys.

### Property descriptors

Every property has flags: `writable`, `enumerable`, `configurable`, plus a value or getter/setter.

```js
const user = {};
Object.defineProperty(user, "fullName", {
  enumerable: true,
  get() { return `${this.first} ${this.last}`; },
  set(value) { [this.first, this.last] = value.split(" "); },
});

user.fullName = "Ajit Yadav";
user.first; // "Ajit"
```

- `Object.freeze(obj)` — prevents adding/removing/changing properties (shallow).
- `Object.seal(obj)` — prevents adding/removing but allows changing values.
- `Object.preventExtensions(obj)` — prevents adding.
- Frozen objects can still contain mutable nested objects.

**Shallow freeze trap:**

```js
const config = Object.freeze({ retries: 3, headers: { auth: true } });
config.headers.auth = false; // still allowed — the nested object is not frozen
```

---

## 6. Values, references, copies and equality

### Primitives are copied, objects are shared by reference

```js
let a = 1;
let b = a;   // copies the value
b = 2;
a;           // 1

const first = { name: "Ajit" };
const second = first;       // copies the reference
second.name = "Changed";
first.name;                 // "Changed"
```

`const` prevents **rebinding** the variable, not mutating the object:

```js
const user = { name: "Ajit" };
user.name = "AJ";   // fine
user = {};          // TypeError
```

### Shallow versus deep copy

```js
const original = { name: "Ajit", address: { city: "Pune" } };

const shallow = { ...original };
shallow.address.city = "Mumbai";
original.address.city; // "Mumbai" — nested object shared

const deep = structuredClone(original);
deep.address.city = "Delhi";
original.address.city; // "Mumbai" — independent
```

**`structuredClone`** is the modern deep-clone primitive. It handles cycles, `Date`, `Map`, `Set`, `ArrayBuffer`, typed arrays, `RegExp` and `Error`. It does **not** clone functions, DOM nodes or class prototypes; those throw or lose their prototype.

**JSON clone pitfalls:**

```js
JSON.parse(JSON.stringify(undefined));        // throws
JSON.parse(JSON.stringify({ a: undefined })); // {} — property dropped
JSON.parse(JSON.stringify({ d: new Date() })); // string, not Date
JSON.stringify({ n: NaN, i: Infinity });      // {"n":null,"i":null}
JSON.stringify({ fn() {} });                  // {} — function dropped
```

Use `structuredClone` for data, a library or explicit copy for classes, and **immutable updates** for React state.

### Immutable updates without tears

```js
// Flat
const next = { ...state, status: "success" };

// Nested object
const next = {
  ...state,
  user: { ...state.user, name: "Ajit" },
};

// Array of objects
const next = state.items.map((item) =>
  item.id === id ? { ...item, done: true } : item,
);

// Add / remove
const added = [...items, newItem];
const removed = items.filter((item) => item.id !== id);

// Deep update helper (keep it small and explicit in real code)
function updateAtPath(obj, path, value) {
  if (path.length === 0) return value;
  const [head, ...rest] = path;
  return { ...obj, [head]: updateAtPath(obj[head], rest, value) };
}
```

### Equality

```js
{} === {};            // false — different references
[] === [];            // false
NaN === NaN;          // false
Object.is(NaN, NaN);  // true
Object.is(0, -0);     // false
0 === -0;             // true
```

`Object.is` differs from `===` only for `NaN` and signed zero. React uses `Object.is` to decide whether a state update changed.

**Reference equality is why memoisation fails** when you create a new object or function on every render:

```tsx
<Child options={{ pageSize: 20 }} /> // new object every render
<Child onSelect={(id) => select(id)} /> // new function every render
```

Fix with a constant outside the component, `useMemo`, `useCallback`, or a compiler that understands the Rules of React.

---

## 7. Coercion and equality without surprises

### ToPrimitive

When an operator needs a primitive, it calls `ToPrimitive(value, hint)`:

1. If `Symbol.toPrimitive` exists, call it.
2. Hint `"string"`: `toString()` then `valueOf()`.
3. Hint `"number"` / `"default"`: `valueOf()` then `toString()`.

```js
[] + [];          // ""
[] + {};          // "[object Object]"
({}) + [];        // "[object Object]"
1 + "2";          // "12"
1 - "2";          // -1
true + 1;         // 2
null + 1;         // 1
undefined + 1;    // NaN
```

### Truthiness

**Falsy values:** `false`, `0`, `-0`, `0n`, `""`, `null`, `undefined`, `NaN`.

Everything else is truthy — including `[]`, `{}`, `"0"`, `"false"`, `new Boolean(false)` and functions.

```js
if ([]) console.log("yes");        // yes
if ("0") console.log("yes");       // yes
Number("");                        // 0
Boolean("");                       // false
```

### `==` versus `===`

`===` checks type and value with no coercion (except `NaN`). `==` performs the abstract equality algorithm:

- `null == undefined` is `true`.
- No coercion between `null`/`undefined` and anything else.
- Number vs string → string converted to number.
- Boolean → number.
- Object vs primitive → object converted via `ToPrimitive`.
- `NaN` never equals anything.

```js
0 == "";        // true
0 == "0";       // true
"" == "0";      // false
null == 0;      // false
null == undefined; // true
[] == false;    // true  ([] -> "" -> 0, false -> 0)
```

**Rule:** use `===` (and `!==`) by default. Use `Object.is` when `NaN` or `-0` matters. Use explicit conversions (`Number(value)`, `String(value)`, `Boolean(value)`) at boundaries.

### Numbers worth remembering

```js
0.1 + 0.2;                 // 0.30000000000000004 — binary floating point
Number.isInteger(5.0);     // true
Number.isFinite("5");      // false — no coercion
isFinite("5");             // true — legacy, coerces
Number("12px");            // NaN
parseInt("12px", 10);      // 12 — parses until invalid
Number.MAX_SAFE_INTEGER;   // 9007199254740991
```

For money, use integer minor units or a decimal library — never binary floats.

---

## 8. Arrays and collections

### The methods that matter

| Method | Mutates? | Returns | Use |
|---|---|---|---|
| `map` | No | New array | Transform every item |
| `filter` | No | New array | Keep matching items |
| `reduce` | No | Accumulator | Sum, group, build object |
| `find` / `findLast` | No | Item or `undefined` | First/last match |
| `findIndex` | No | Index or `-1` | Position |
| `some` / `every` | No | Boolean | Any / all |
| `flat` / `flatMap` | No | New array | Flatten one level / map + flatten |
| `sort` | **Yes** | Same array | Ordering |
| `reverse` | **Yes** | Same array | Reverse |
| `splice` | **Yes** | Removed items | Insert/remove |
| `toSorted` / `toReversed` | No | New array | Immutable variants |

```js
const orders = [
  { id: 1, status: "paid", total: 120 },
  { id: 2, status: "pending", total: 80 },
  { id: 3, status: "paid", total: 200 },
];

const revenue = orders
  .filter((order) => order.status === "paid")
  .reduce((sum, order) => sum + order.total, 0); // 320

const byStatus = orders.reduce((groups, order) => {
  (groups[order.status] ??= []).push(order);
  return groups;
}, {});
```

**Sorting gotcha:** default `sort()` compares strings. Numbers sort lexicographically (`[10, 2, 1].sort()` → `[1, 10, 2]`). Always pass a comparator. `sort` is stable in modern engines.

```js
const newestFirst = [...orders].sort((a, b) => b.createdAt - a.createdAt);
```

### `Map`, `Set`, `WeakMap`, `WeakSet`

| Structure | Keys | Ordered | Size | Use |
|---|---|---|---|---|
| Object | Strings/symbols | Mostly insertion order for string keys | Manual | Records and JSON |
| `Map` | Any value, by identity | Insertion order | `.size` | Lookup tables, caches |
| `Set` | Values, unique | Insertion order | `.size` | Dedupe, membership |
| `WeakMap` | Objects/symbols only | Not iterable | Not exposed | Private metadata, caches tied to object lifetime |
| `WeakSet` | Objects only | Not iterable | Not exposed | Marking objects without preventing GC |

```js
const seen = new Set();
const unique = items.filter((item) => {
  if (seen.has(item.id)) return false;
  seen.add(item.id);
  return true;
});

const cache = new WeakMap();
function metadataFor(element) {
  if (!cache.has(element)) cache.set(element, { clicks: 0 });
  return cache.get(element);
}
```

`WeakMap` keys are held weakly, so when the DOM node or object is collected, the entry disappears. That is exactly what you want for attaching data to objects you do not own.

**Do not use an object as a map when keys are dynamic user input** — prototype pollution and inherited keys are real. Prefer `Map`, or `Object.create(null)`.

---

## 9. Iterators, generators and lazy sequences

The **iteration protocol**:

```js
const iterable = {
  [Symbol.iterator]() {
    let i = 0;
    return {
      next() {
        return i < 3 ? { value: i++, done: false } : { value: undefined, done: true };
      },
    };
  },
};

[...iterable]; // [0, 1, 2]
for (const value of iterable) { }
```

Anything with `[Symbol.iterator]` works with `for...of`, spread, `Array.from`, `Map`, `Set` and destructuring.

**Generators** make custom iterators easy:

```js
function* range(start, end, step = 1) {
  for (let value = start; value < end; value += step) yield value;
}

[...range(0, 10, 2)]; // [0, 2, 4, 6, 8]
```

Generators are **lazy**: nothing runs until `next()` is called. That enables infinite sequences and pipelines:

```js
function* naturals() {
  let n = 0;
  while (true) yield n++;
}

function* take(iterable, count) {
  let taken = 0;
  for (const value of iterable) {
    if (taken++ >= count) return;
    yield value;
  }
}

[...take(naturals(), 5)]; // [0, 1, 2, 3, 4]
```

Generators can also receive values and return a final value:

```js
function* conversation() {
  const name = yield "What is your name?";
  const role = yield `Hello ${name}. What is your role?`;
  return `${name} is a ${role}`;
}

const it = conversation();
it.next();                 // { value: "What is your name?", done: false }
it.next("Ajit");           // { value: "Hello Ajit. What is your role?", done: false }
it.next("developer");      // { value: "Ajit is a developer", done: true }
```

**Async generators** (`async function*`) combine `await` and `yield`; they are consumed with `for await...of`. They are the natural shape for paginated APIs and streams (see note 15).

**Do not overuse generators in UI code.** Arrays and query caches are easier to debug; generators shine for parsers, streams and lazy pipelines.

---

## 10. Modules: ESM versus CommonJS

| Feature | ESM (`import` / `export`) | CommonJS (`require` / `module.exports`) |
|---|---|---|
| Loading | Static, asynchronous graph | Runtime, synchronous |
| Analysis | Bundlers can tree-shake | Harder to tree-shake |
| Bindings | **Live** read-only views | Copied values at require time |
| Top-level `await` | Yes (ESM) | No |
| Circular deps | Live bindings can resolve later | Partial `exports` object |
| Browser | Native `<script type="module">` | Needs a bundler |

```js
// math.js
export const PI = 3.14;
export function area(r) { return PI * r * r; }
export default function circle(r) { return { area: area(r) }; }

// app.js
import circle, { PI, area as circleArea } from "./math.js";
```

**Live bindings:** the imported name is a view of the exporter's binding, not a snapshot.

```js
// counter.js
export let count = 0;
export function increment() { count += 1; }

// view.js
import { count, increment } from "./counter.js";
increment();
console.log(count); // 1 — live binding
```

**Dynamic import** returns a promise and is the basis of route-level code splitting:

```js
const { Chart } = await import("./chart.js");
```

**Circular dependencies** are allowed but dangerous. If module A imports B and B imports A, one side may see an uninitialised binding or `undefined`. Fix the design: move shared code into a third module, or inject the dependency.

**Barrel files** (`index.ts` re-exporting everything) are convenient but can hurt build time and bundle size. Import directly from the module in performance-sensitive paths.

**Tree-shaking needs:** ESM syntax, no top-level side effects, and a bundler that understands `sideEffects`. A module that writes to `window` on import cannot be safely removed.

---

## 11. Memory, garbage collection and leaks

**Reachability:** an object stays alive if it is reachable from a root — the global object, the current stack, a closure environment, a DOM tree, or a pending callback.

V8 uses a **generational** collector:

- **Young generation** — short-lived objects, collected by a fast scavenger.
- **Old generation** — survivors, collected by mark-sweep-compact.
- Collection is **stop-the-world** in short pauses (with incremental/concurrent work in modern V8).

### Leaks you will actually create

| Leak | Why it stays alive | Fix |
|---|---|---|
| `setInterval` never cleared | Timer callback references component state | Clear in effect cleanup |
| Event listener not removed | DOM node and closure remain reachable | `removeEventListener` with the same function |
| Subscription not unsubscribed | Store/WebSocket keeps callback | Unsubscribe in cleanup |
| Growing cache | Map/array holds every result forever | Bound it (LRU), clear on logout |
| Detached DOM | JS array holds removed nodes | Remove references, use `WeakMap` |
| Closure over huge data | Handler keeps a large object alive | Capture only what you need |
| Global variable | Root keeps everything reachable | Avoid accidental globals, reset on teardown |

```tsx
useEffect(() => {
  const controller = new AbortController();

  async function load() {
    const response = await fetch("/api/orders", { signal: controller.signal });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    setOrders(await response.json());
  }

  void load();
  return () => controller.abort(); // stops the request and any later setState
}, []);
```

### Debugging memory

1. Chrome DevTools → **Memory**.
2. Take a heap snapshot, interact, take another.
3. Compare snapshots, filter by **Detached** nodes or constructor names.
4. Look for listeners in the **Event Listeners** panel.
5. Use the **Performance monitor** to watch nodes, listeners and JS heap over time.

**Do not guess.** A leak is a retained object graph; the snapshot shows exactly what retains it.

---

## 12. Utilities you should be able to write

### Debounce (with cancel and flush)

```js
function debounce(fn, wait = 300) {
  let timer = null;
  let lastArgs = null;
  let lastThis = null;

  function invoke() {
    const args = lastArgs;
    const context = lastThis;
    lastArgs = lastThis = null;
    timer = null;
    fn.apply(context, args);
  }

  function debounced(...args) {
    lastArgs = args;
    lastThis = this;
    if (timer) clearTimeout(timer);
    timer = setTimeout(invoke, wait);
  }

  debounced.cancel = () => {
    if (timer) clearTimeout(timer);
    timer = null;
    lastArgs = lastThis = null;
  };

  debounced.flush = () => {
    if (timer) {
      clearTimeout(timer);
      invoke();
    }
  };

  return debounced;
}
```

### Throttle (leading + trailing)

```js
function throttle(fn, wait = 200) {
  let last = 0;
  let timer = null;
  let lastArgs = null;

  return function throttled(...args) {
    const now = Date.now();
    const remaining = wait - (now - last);
    lastArgs = args;

    if (remaining <= 0) {
      if (timer) { clearTimeout(timer); timer = null; }
      last = now;
      fn.apply(this, args);
    } else if (!timer) {
      timer = setTimeout(() => {
        last = Date.now();
        timer = null;
        fn.apply(this, lastArgs);
      }, remaining);
    }
  };
}
```

### `once`

```js
function once(fn) {
  let called = false;
  let result;
  return function (...args) {
    if (!called) {
      called = true;
      result = fn.apply(this, args);
    }
    return result;
  };
}
```

### Event delegation

```js
document.querySelector("#list").addEventListener("click", (event) => {
  const row = event.target.closest("[data-id]");
  if (!row) return;
  select(row.dataset.id);
});
```

One listener instead of hundreds. It also works for rows added later — no rebinding.

### `groupBy`

```js
function groupBy(items, keyFn) {
  return items.reduce((groups, item) => {
    const key = keyFn(item);
    (groups[key] ??= []).push(item);
    return groups;
  }, {});
}
```

Modern runtimes also provide `Object.groupBy` and `Map.groupBy`; check your target browsers before using them.

---

## 13. Interview questions

1. **Explain the event loop in one minute.** — One call stack; synchronous code runs to completion; async work is handed to host APIs; callbacks return through task and microtask queues; microtasks drain after every callback and before rendering. (Full version in note 15.)
2. **What is a closure, really?** — A function plus the lexical environment it captured. The environment survives on the heap while the function is reachable. It enables private state, memoisation and hooks — and causes stale closures when a callback captures an old render.
3. **Why does `let` fix the `setTimeout` loop?** — Each iteration gets a fresh binding; `var` shares one function-scoped binding.
4. **`==` vs `===`?** — `===` avoids coercion. Use `Object.is` for `NaN` and `-0`. Use explicit conversion at input boundaries.
5. **What does `const` guarantee?** — No rebinding. Objects can still mutate; freeze shallowly if needed.
6. **How do you deep-clone an object?** — `structuredClone` for data, with known limits (no functions, prototypes, DOM). JSON clone loses `undefined`, dates, `NaN`, `Infinity` and functions.
7. **Prototype vs class?** — Classes are syntactic sugar over prototype-based inheritance. Methods live on the prototype; fields are own properties.
8. **How does `this` work?** — Call-site rules: method call, plain call, `call`/`apply`/`bind`, `new`, arrow lexical capture. `new` beats `bind`.
9. **What is the TDZ?** — The period between entering a scope and initialising a `let`/`const` binding. Reading it throws.
10. **When would you use a `WeakMap`?** — Attaching metadata to objects without preventing garbage collection, or caching derived data keyed by an object.
11. **How do you prevent memory leaks in a React app?** — Clean up effects, abort requests, remove listeners and timers, bound caches, avoid detached DOM references.
12. **ESM vs CommonJS?** — Static graph and live bindings vs runtime synchronous loading; ESM enables tree-shaking, top-level await and native browser modules.

---

## 14. One-page summary

```mermaid
flowchart TB
  JS["JavaScript"] --> EXEC["Execution<br/>contexts + scope chain"]
  EXEC --> CLO["Closures<br/>captured environments"]
  EXEC --> THIS["this<br/>call-site binding"]
  JS --> OBJ["Objects + prototypes"]
  OBJ --> COPY["References, copies,<br/>immutability"]
  JS --> ASYNC["Event loop + promises<br/>see note 15"]
  JS --> MOD["Modules<br/>ESM vs CJS"]
  JS --> MEM["Reachability + GC"]
  CLO --> REACT["Hooks + stale closures"]
  COPY --> REACT
  ASYNC --> API["API integration<br/>see note 16"]
```

If you can explain the arrows in that diagram with one concrete bug for each, you can hold a JavaScript deep-dive interview.
