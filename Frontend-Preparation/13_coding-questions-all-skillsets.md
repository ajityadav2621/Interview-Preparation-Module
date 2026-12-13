# 13 — Frontend Coding Questions (Every Skillset)

> Questions that are actually asked in frontend, UI/UX-engineer and full-stack interviews, grouped by skill. Each has a short, interview-ready solution and the points the interviewer is listening for.

```mermaid
flowchart LR
  JS["A. JavaScript<br/>polyfills + utilities"] --> TS["B. TypeScript<br/>types + generics"]
  TS --> R["C. React<br/>hooks + components"]
  R --> UI["D. HTML / CSS / UI"]
  UI --> A11Y["E. Accessibility"]
  A11Y --> PERF["F. Performance + browser"]
  PERF --> MC["G. Machine coding rounds"]
```

---

## A. JavaScript

### A1. Implement `debounce` with `cancel` and leading option
```js
function debounce(fn, wait, { leading = false } = {}) {
  let timer = null;
  function debounced(...args) {
    const callNow = leading && !timer;
    clearTimeout(timer);
    timer = setTimeout(() => {
      timer = null;
      if (!leading) fn.apply(this, args);
    }, wait);
    if (callNow) fn.apply(this, args);
  }
  debounced.cancel = () => { clearTimeout(timer); timer = null; };
  return debounced;
}
```
**Listen for:** preserving `this` and args, cancel, leading vs trailing.

### A2. Implement `throttle`
```js
function throttle(fn, wait) {
  let last = 0, timer = null, lastArgs;
  return function (...args) {
    const now = Date.now();
    const remaining = wait - (now - last);
    lastArgs = args;
    if (remaining <= 0) {
      clearTimeout(timer); timer = null;
      last = now; fn.apply(this, args);
    } else if (!timer) {
      timer = setTimeout(() => { last = Date.now(); timer = null; fn.apply(this, lastArgs); }, remaining);
    }
  };
}
```

### A3. Polyfill `Promise.all`
```js
function promiseAll(items) {
  return new Promise((resolve, reject) => {
    const results = new Array(items.length);
    let done = 0;
    if (items.length === 0) return resolve(results);
    items.forEach((item, i) => {
      Promise.resolve(item).then(v => {
        results[i] = v;                         // keep original order
        if (++done === items.length) resolve(results);
      }, reject);                               // first rejection wins
    });
  });
}
```
Follow-ups: `allSettled`, `any`, `race` — same skeleton, different completion rules.

### A4. Promise pool — run async tasks with a concurrency limit
```js
async function runWithLimit(tasks, limit) {
  const results = [];
  let next = 0;
  async function worker() {
    while (next < tasks.length) {
      const i = next++;                       // safe: JS is single-threaded between awaits
      results[i] = await tasks[i]();
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, tasks.length) }, worker));
  return results;
}
```

### A5. Deep clone (handles cycles, Date, Map, Set)
```js
function deepClone(value, seen = new WeakMap()) {
  if (value === null || typeof value !== "object") return value;
  if (seen.has(value)) return seen.get(value);
  if (value instanceof Date) return new Date(value);
  if (value instanceof Map) {
    const m = new Map(); seen.set(value, m);
    value.forEach((v, k) => m.set(deepClone(k, seen), deepClone(v, seen)));
    return m;
  }
  if (value instanceof Set) {
    const s = new Set(); seen.set(value, s);
    value.forEach(v => s.add(deepClone(v, seen)));
    return s;
  }
  const out = Array.isArray(value) ? [] : Object.create(Object.getPrototypeOf(value));
  seen.set(value, out);
  for (const key of Reflect.ownKeys(value)) out[key] = deepClone(value[key], seen);
  return out;
}
```
Mention `structuredClone()` exists natively.

### A6. Deep equal
```js
function deepEqual(a, b) {
  if (Object.is(a, b)) return true;
  if (typeof a !== "object" || typeof b !== "object" || !a || !b) return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  const ka = Object.keys(a), kb = Object.keys(b);
  if (ka.length !== kb.length) return false;
  return ka.every(k => Object.prototype.hasOwnProperty.call(b, k) && deepEqual(a[k], b[k]));
}
```

### A7. Flatten an array to depth `d`
```js
const flatten = (arr, d = Infinity) =>
  d < 1 ? arr.slice() : arr.reduce((acc, v) => acc.concat(Array.isArray(v) ? flatten(v, d - 1) : v), []);
```

### A8. Event emitter
```js
class EventEmitter {
  #events = new Map();
  on(name, fn) {
    if (!this.#events.has(name)) this.#events.set(name, new Set());
    this.#events.get(name).add(fn);
    return () => this.off(name, fn);           // return an unsubscribe function
  }
  once(name, fn) {
    const off = this.on(name, (...a) => { off(); fn(...a); });
    return off;
  }
  off(name, fn) { this.#events.get(name)?.delete(fn); }
  emit(name, ...args) { [...(this.#events.get(name) ?? [])].forEach(fn => fn(...args)); }
}
```

### A9. `curry`
```js
const curry = fn => function curried(...args) {
  return args.length >= fn.length ? fn.apply(this, args) : (...more) => curried.apply(this, [...args, ...more]);
};
// curry((a,b,c)=>a+b+c)(1)(2)(3) === 6
```

### A10. Memoize with a cache key
```js
function memoize(fn, keyFn = (...a) => JSON.stringify(a)) {
  const cache = new Map();
  return function (...args) {
    const key = keyFn(...args);
    if (!cache.has(key)) cache.set(key, fn.apply(this, args));
    return cache.get(key);
  };
}
```

### A11. Polyfill `Function.prototype.bind`, `Array.prototype.map`, `reduce`
```js
Function.prototype.myBind = function (ctx, ...pre) {
  const fn = this;
  return function (...args) {
    return new.target ? new fn(...pre, ...args) : fn.apply(ctx, [...pre, ...args]);
  };
};

Array.prototype.myReduce = function (cb, init) {
  let i = 0, acc = init;
  if (arguments.length < 2) {
    if (this.length === 0) throw new TypeError("Reduce of empty array with no initial value");
    acc = this[0]; i = 1;
  }
  for (; i < this.length; i++) if (i in this) acc = cb(acc, this[i], i, this);
  return acc;
};
```

### A12. Retry fetch with exponential backoff and timeout
```js
async function fetchWithRetry(url, { retries = 3, timeoutMs = 3000 } = {}) {
  for (let attempt = 0; ; attempt++) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(timeoutMs) });
      if (res.status >= 500) throw new Error(`Server ${res.status}`);   // retry only server errors
      return res;
    } catch (err) {
      if (attempt >= retries) throw err;
      await new Promise(r => setTimeout(r, 2 ** attempt * 200 + Math.random() * 100));
    }
  }
}
```

### A13. Output questions (predict the output)
```js
for (var i = 0; i < 3; i++) setTimeout(() => console.log(i));   // 3 3 3  (var is function-scoped)
for (let i = 0; i < 3; i++) setTimeout(() => console.log(i));   // 0 1 2  (new binding per iteration)

const obj = { name: "a", regular() { return this.name; }, arrow: () => this?.name };
obj.regular(); // "a"
obj.arrow();   // undefined (arrow takes `this` from module scope)

console.log([1, 2, 3] + [4]);     // "1,2,34"
console.log(0.1 + 0.2 === 0.3);   // false -> compare with Math.abs(a - b) < Number.EPSILON
```

### A14. Implement `get(obj, "a.b[0].c", default)`
```js
function get(obj, path, fallback) {
  const keys = path.replace(/\[(\w+)\]/g, ".$1").split(".").filter(Boolean);
  let cur = obj;
  for (const k of keys) { if (cur == null) return fallback; cur = cur[k]; }
  return cur === undefined ? fallback : cur;
}
```

---

## B. TypeScript

### B1. Implement utility types
```ts
type MyPartial<T>  = { [K in keyof T]?: T[K] };
type MyReadonly<T> = { readonly [K in keyof T]: T[K] };
type MyPick<T, K extends keyof T> = { [P in K]: T[P] };
type MyOmit<T, K extends keyof any> = { [P in keyof T as P extends K ? never : P]: T[P] };
type MyRecord<K extends keyof any, V> = { [P in K]: V };
type MyReturnType<F> = F extends (...args: any[]) => infer R ? R : never;
type MyAwaited<T> = T extends Promise<infer U> ? MyAwaited<U> : T;
type DeepPartial<T> = { [K in keyof T]?: T[K] extends object ? DeepPartial<T[K]> : T[K] };
```

### B2. Type-safe event emitter
```ts
type Events = { login: { userId: string }; logout: undefined };

class TypedEmitter<E extends Record<string, unknown>> {
  private handlers: { [K in keyof E]?: Array<(p: E[K]) => void> } = {};
  on<K extends keyof E>(event: K, fn: (payload: E[K]) => void) {
    (this.handlers[event] ??= []).push(fn);
  }
  emit<K extends keyof E>(event: K, payload: E[K]) {
    this.handlers[event]?.forEach(fn => fn(payload));
  }
}
const bus = new TypedEmitter<Events>();
bus.on("login", p => p.userId);   // p is typed
```

### B3. Exhaustive switch with `never`
```ts
type Shape = { kind: "circle"; r: number } | { kind: "square"; s: number };
function area(s: Shape): number {
  switch (s.kind) {
    case "circle": return Math.PI * s.r ** 2;
    case "square": return s.s ** 2;
    default: { const _exhaustive: never = s; return _exhaustive; }  // compile error if a case is missing
  }
}
```

### B4. Typed `groupBy`
```ts
function groupBy<T, K extends PropertyKey>(items: T[], key: (item: T) => K): Record<K, T[]> {
  return items.reduce((acc, item) => {
    (acc[key(item)] ??= []).push(item);
    return acc;
  }, {} as Record<K, T[]>);
}
```

---

## C. React

### C1. `useFetch` hook with abort and race-safety
```tsx
function useFetch<T>(url: string) {
  const [state, setState] = useState<{ data?: T; error?: Error; loading: boolean }>({ loading: true });
  useEffect(() => {
    const ctrl = new AbortController();
    setState({ loading: true });
    fetch(url, { signal: ctrl.signal })
      .then(r => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); })
      .then(data => setState({ data, loading: false }))
      .catch(error => { if (error.name !== "AbortError") setState({ error, loading: false }); });
    return () => ctrl.abort();                 // stale requests never overwrite new ones
  }, [url]);
  return state;
}
```

### C2. `usePrevious`, `useLocalStorage`, `useInterval`
```tsx
function usePrevious<T>(value: T) {
  const ref = useRef<T | undefined>(undefined);
  useEffect(() => { ref.current = value; }, [value]);
  return ref.current;
}

function useLocalStorage<T>(key: string, initial: T) {
  const [value, setValue] = useState<T>(() => {
    try { const s = localStorage.getItem(key); return s ? JSON.parse(s) : initial; }
    catch { return initial; }
  });
  useEffect(() => { localStorage.setItem(key, JSON.stringify(value)); }, [key, value]);
  return [value, setValue] as const;
}

function useInterval(cb: () => void, ms: number | null) {
  const saved = useRef(cb);
  useEffect(() => { saved.current = cb; }, [cb]);           // always call the latest callback
  useEffect(() => {
    if (ms === null) return;
    const id = setInterval(() => saved.current(), ms);
    return () => clearInterval(id);
  }, [ms]);
}
```

### C3. Counter bug — why does it only increase by 1?
```tsx
const [n, setN] = useState(0);
const addThree = () => { setN(n + 1); setN(n + 1); setN(n + 1); };   // n is the same snapshot -> +1
const fixed    = () => { setN(x => x + 1); setN(x => x + 1); setN(x => x + 1); }; // +3
```

### C4. Todo list with add / toggle / delete / filter
```tsx
type Todo = { id: string; text: string; done: boolean };
type Filter = "all" | "active" | "done";

export function Todos() {
  const [todos, setTodos] = useState<Todo[]>([]);
  const [text, setText] = useState("");
  const [filter, setFilter] = useState<Filter>("all");

  const visible = todos.filter(t => filter === "all" || (filter === "done" ? t.done : !t.done));

  function add(e: React.FormEvent) {
    e.preventDefault();
    if (!text.trim()) return;
    setTodos(ts => [...ts, { id: crypto.randomUUID(), text: text.trim(), done: false }]);
    setText("");
  }
  return (
    <section>
      <form onSubmit={add}>
        <label htmlFor="new-todo">New todo</label>
        <input id="new-todo" value={text} onChange={e => setText(e.target.value)} />
        <button>Add</button>
      </form>
      <div role="group" aria-label="Filter">
        {(["all", "active", "done"] as const).map(f => (
          <button key={f} aria-pressed={filter === f} onClick={() => setFilter(f)}>{f}</button>
        ))}
      </div>
      <ul>
        {visible.map(t => (
          <li key={t.id}>
            <label>
              <input type="checkbox" checked={t.done}
                onChange={() => setTodos(ts => ts.map(x => x.id === t.id ? { ...x, done: !x.done } : x))} />
              {t.text}
            </label>
            <button aria-label={`Delete ${t.text}`} onClick={() => setTodos(ts => ts.filter(x => x.id !== t.id))}>×</button>
          </li>
        ))}
      </ul>
    </section>
  );
}
```
**Listen for:** derived `visible` (not stored state), functional updates, stable ids as keys, labels.

### C5. Infinite scroll with `IntersectionObserver`
```tsx
function useInfiniteScroll(onLoadMore: () => void, enabled: boolean) {
  const sentinel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!enabled || !sentinel.current) return;
    const io = new IntersectionObserver(([entry]) => entry.isIntersecting && onLoadMore(), { rootMargin: "200px" });
    io.observe(sentinel.current);
    return () => io.disconnect();
  }, [onLoadMore, enabled]);
  return sentinel;     // render <div ref={sentinel} /> at the end of the list
}
```

### C6. Accessible modal with focus trap
```tsx
function Modal({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: React.ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current!;
    if (open && !d.open) d.showModal();        // native <dialog>: focus trap, Esc, inert background
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog ref={ref} aria-labelledby="modal-title" onClose={onClose}>
      <h2 id="modal-title">{title}</h2>
      {children}
      <button onClick={onClose}>Close</button>
    </dialog>
  );
}
```
Say: "I use native `<dialog>` with `showModal()` — it handles focus trapping, Escape and the inert background; the browser returns focus on close."

### C7. Star rating (keyboard accessible)
```tsx
function StarRating({ value, onChange, max = 5 }: { value: number; onChange: (v: number) => void; max?: number }) {
  const [hover, setHover] = useState(0);
  return (
    <div role="radiogroup" aria-label="Rating" onMouseLeave={() => setHover(0)}>
      {Array.from({ length: max }, (_, i) => i + 1).map(n => (
        <button key={n} role="radio" aria-checked={value === n} aria-label={`${n} star${n > 1 ? "s" : ""}`}
          onMouseEnter={() => setHover(n)} onClick={() => onChange(n)}>
          {(hover || value) >= n ? "★" : "☆"}
        </button>
      ))}
    </div>
  );
}
```

### C8. Tabs as a compound component
```tsx
const TabsCtx = createContext<{ active: string; setActive: (id: string) => void } | null>(null);

function Tabs({ defaultValue, children }: { defaultValue: string; children: React.ReactNode }) {
  const [active, setActive] = useState(defaultValue);
  return <TabsCtx.Provider value={{ active, setActive }}>{children}</TabsCtx.Provider>;
}
Tabs.List = ({ children }: { children: React.ReactNode }) => <div role="tablist">{children}</div>;
Tabs.Tab = ({ id, children }: { id: string; children: React.ReactNode }) => {
  const ctx = useContext(TabsCtx)!;
  return <button role="tab" id={`tab-${id}`} aria-selected={ctx.active === id} aria-controls={`panel-${id}`}
           tabIndex={ctx.active === id ? 0 : -1} onClick={() => ctx.setActive(id)}>{children}</button>;
};
Tabs.Panel = ({ id, children }: { id: string; children: React.ReactNode }) => {
  const ctx = useContext(TabsCtx)!;
  return ctx.active === id ? <div role="tabpanel" id={`panel-${id}`} aria-labelledby={`tab-${id}`}>{children}</div> : null;
};
```
Follow-up: add arrow-key navigation between tabs.

### C9. Optimistic like button with rollback
```tsx
function LikeButton({ postId, initial }: { postId: string; initial: { liked: boolean; count: number } }) {
  const [state, setState] = useState(initial);
  async function toggle() {
    const prev = state;
    const next = { liked: !prev.liked, count: prev.count + (prev.liked ? -1 : 1) };
    setState(next);                                        // optimistic
    try { await api.setLike(postId, next.liked); }
    catch { setState(prev); toast.error("Couldn't update like"); }   // rollback
  }
  return <button aria-pressed={state.liked} onClick={toggle}>♥ {state.count}</button>;
}
```

### C10. Render a nested file tree (recursion)
```tsx
type Node = { name: string; children?: Node[] };
function Tree({ nodes }: { nodes: Node[] }) {
  return (
    <ul>
      {nodes.map(n => (
        <li key={n.name}>
          {n.children ? <details><summary>{n.name}</summary><Tree nodes={n.children} /></details> : n.name}
        </li>
      ))}
    </ul>
  );
}
```

---

## D. HTML / CSS / UI

| # | Question | Short answer |
|---|---|---|
| D1 | Center a div both ways | `display:grid; place-items:center;` or flex + `justify-content` + `align-items` |
| D2 | Holy-grail layout | `grid-template: auto 1fr auto / 200px 1fr 200px;` with named areas |
| D3 | Responsive card grid without media queries | `grid-template-columns: repeat(auto-fill, minmax(240px, 1fr));` |
| D4 | Truncate text to 2 lines | `display:-webkit-box; -webkit-line-clamp:2; -webkit-box-orient:vertical; overflow:hidden;` |
| D5 | Specificity order | inline > id > class/attr/pseudo-class > element; `!important` overrides; later wins on ties |
| D6 | `position` values | static, relative (offset self), absolute (to nearest positioned ancestor), fixed (viewport), sticky |
| D7 | Make a 16:9 video box | `aspect-ratio: 16 / 9;` |
| D8 | Dark mode toggle | CSS variables on `:root` and `.dark`, plus `prefers-color-scheme` default |
| D9 | Component that adapts to its container | `container-type: inline-size;` + `@container (min-width: 400px) { … }` |
| D10 | Stacking context bug: z-index not working | A parent with `transform`/`opacity`/`position+z-index` creates a new stacking context |

```css
/* D11: build a skeleton loader */
.skeleton {
  background: linear-gradient(90deg, #eee 25%, #f5f5f5 50%, #eee 75%);
  background-size: 200% 100%;
  animation: shimmer 1.2s infinite;
  border-radius: 6px;
}
@keyframes shimmer { to { background-position: -200% 0; } }
@media (prefers-reduced-motion: reduce) { .skeleton { animation: none; } }
```

---

## E. Accessibility coding tasks

1. **Fix this:** `<div onclick="save()">Save</div>` → `<button type="button">Save</button>` (keyboard + role + focus for free).
2. **Add a label:** `<input placeholder="Email">` → `<label for="email">Email</label><input id="email" type="email" autocomplete="email">`.
3. **Announce async results:** `<div aria-live="polite">{count} results</div>`.
4. **Skip link:** `<a href="#main" class="skip-link">Skip to content</a>` visible on focus.
5. **Error message linked to field:** `aria-invalid="true" aria-describedby="email-error"`.
6. **Icon button:** `<button aria-label="Close"><svg aria-hidden="true">…</svg></button>`.

---

## F. Performance & browser coding

### F1. Virtualised list (core idea)
```tsx
function VirtualList({ items, rowHeight = 40, height = 400 }: { items: string[]; rowHeight?: number; height?: number }) {
  const [scrollTop, setScrollTop] = useState(0);
  const start = Math.floor(scrollTop / rowHeight);
  const count = Math.ceil(height / rowHeight) + 5;               // overscan
  const visible = items.slice(start, start + count);
  return (
    <div style={{ height, overflow: "auto" }} onScroll={e => setScrollTop(e.currentTarget.scrollTop)}>
      <div style={{ height: items.length * rowHeight, position: "relative" }}>
        {visible.map((item, i) => (
          <div key={start + i} style={{ position: "absolute", top: (start + i) * rowHeight, height: rowHeight }}>{item}</div>
        ))}
      </div>
    </div>
  );
}
```

### F2. Lazy-load images without a library
```js
const io = new IntersectionObserver(entries => entries.forEach(e => {
  if (e.isIntersecting) { e.target.src = e.target.dataset.src; io.unobserve(e.target); }
}), { rootMargin: "300px" });
document.querySelectorAll("img[data-src]").forEach(img => io.observe(img));
```
(Then mention native `loading="lazy"` is usually enough.)

### F3. Event delegation for a 10,000-row table
```js
table.addEventListener("click", e => {
  const btn = e.target.closest("button[data-action]");
  if (!btn || !table.contains(btn)) return;
  handle(btn.dataset.action, btn.closest("tr").dataset.id);
});
```

### F4. Simple LRU cache for API responses
```js
class LRU {
  constructor(max) { this.max = max; this.map = new Map(); }
  get(k) {
    if (!this.map.has(k)) return undefined;
    const v = this.map.get(k); this.map.delete(k); this.map.set(k, v);   // move to most-recent
    return v;
  }
  set(k, v) {
    this.map.delete(k); this.map.set(k, v);
    if (this.map.size > this.max) this.map.delete(this.map.keys().next().value);  // evict oldest
  }
}
```

---

## G. Machine-coding rounds (60–90 min) — what to build and what they grade

| Task | Must-haves the interviewer checks |
|---|---|
| Autocomplete / typeahead | debounce, abort stale requests, cache, keyboard nav (↑ ↓ Enter Esc), highlight match, ARIA combobox |
| Data table | sort, filter, paginate, sticky header, empty/loading/error states, virtualisation for 10k rows |
| Image carousel | prev/next, autoplay with pause on hover/focus, swipe, lazy loading, `aria-roledescription="carousel"` |
| Kanban board | drag and drop (pointer + keyboard), optimistic reorder, persistence |
| File uploader | drag-drop, progress (XHR/fetch streams), cancel, retry, size/type validation, chunked upload |
| Multi-step form | per-step validation (Zod), keep state across steps, back button, summary, accessible errors |
| Chat UI with streaming | SSE streaming, stop button, auto-scroll unless user scrolled up, Markdown, retry |
| Nested comments | recursion, collapse, reply inline, optimistic post |
| OTP input | auto-advance, paste whole code, backspace to previous, `autocomplete="one-time-code"` |
| Progress bar / stopwatch / countdown | `requestAnimationFrame` or interval with drift correction, pause/resume |

**How to run a machine-coding round**
1. Clarify scope (5 min) → 2. Component tree + state on paper (5 min) → 3. Working happy path → 4. Loading/empty/error states → 5. Keyboard + a11y → 6. Performance + cleanup → 7. Explain what you'd add with more time (tests, virtualisation, i18n).
