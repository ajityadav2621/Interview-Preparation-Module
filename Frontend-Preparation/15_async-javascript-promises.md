# 15 — Async JavaScript, Promises & Scheduling

> Almost every frontend bug that looks like "React is slow" or "the API is flaky" is really a scheduling bug: work ran in the wrong order, a stale request won, a rejection was never handled, or the main thread was blocked. This note builds the async mental model from the event loop up, then applies it to real application code.

**Companion notes:** [14 — JavaScript deep dive](14_javascript-deep-dive.md) · [16 — API integration](16_api-integration-end-to-end.md) · [17 — React deep dive](17_react-deep-dive-data-flow.md)

---

## 1. The async mental model

```mermaid
flowchart TB
  CALL["Synchronous call"] --> STACK["Call stack<br/>runs to completion"]
  STACK --> HOST{"Needs async work?"}
  HOST -- "timer" --> TIMERS["Timer thread"]
  HOST -- "network" --> NET["Network stack"]
  HOST -- "DOM event" --> EVENTS["Browser event source"]
  HOST -- "promise" --> MICRO["Microtask queue"]
  TIMERS --> TASK["Task queue<br/>(macrotasks)"]
  NET --> TASK
  EVENTS --> TASK
  TASK --> LOOP["Event loop picks one task"]
  MICRO --> LOOP
  LOOP --> STACK
  LOOP --> RENDER["Render opportunity<br/>style, layout, paint"]
  RENDER --> LOOP
```

The browser event loop repeatedly:

1. Runs one **task** (script, timer callback, event handler, message).
2. Drains the **microtask queue** completely (promise callbacks, `queueMicrotask`, `MutationObserver`).
3. Gives the renderer a chance to update styles, layout and paint.
4. Picks the next task.

**Run-to-completion:** a task cannot be interrupted by another task. If a handler runs for 800 ms, clicks and rendering wait 800 ms. Microtasks have the same problem: an endless microtask chain starves rendering.

### Ordering rules

```js
console.log("1 — sync");

setTimeout(() => console.log("5 — task"), 0);

Promise.resolve()
  .then(() => console.log("3 — microtask"))
  .then(() => console.log("4 — microtask"));

queueMicrotask(() => console.log("3b — microtask"));

console.log("2 — sync end");

// 1, 2, 3, 3b, 4, 5
```

Why: the current task finishes all synchronous code first, then microtasks drain in order, then the timer task runs.

```js
setTimeout(() => console.log("timeout"), 0);
requestAnimationFrame(() => console.log("frame"));
Promise.resolve().then(() => console.log("promise"));
// promise, frame, timeout — usually; frame timing depends on the display refresh
```

**Do not build product logic on exact ordering between rAF and timers.** Use them for their intended purposes: animation frames and deferred work.

### `setTimeout(0)` is not zero

Browsers clamp nested timers (often to 4 ms after five levels) and throttle background tabs. A timeout is a **minimum delay**, not a guarantee. For visual updates, use `requestAnimationFrame`; for idle work, `requestIdleCallback` (with a timeout fallback); for microtask ordering, use `queueMicrotask`.

---

## 2. Promise anatomy

A promise is a state machine with three states:

```mermaid
stateDiagram-v2
  [*] --> Pending
  Pending --> Fulfilled: resolve(value)
  Pending --> Rejected: reject(error)
  Fulfilled --> [*]
  Rejected --> [*]
```

- Once settled, a promise never changes state.
- `resolve(thenable)` **adopts** the other promise's state.
- `.then` always returns a **new promise**.
- Callbacks are always invoked **asynchronously**, even if the promise is already settled.
- Errors thrown inside a `.then` callback reject the derived promise.

```js
const promise = new Promise((resolve, reject) => {
  // The executor runs synchronously.
  const ok = Math.random() > 0.5;
  if (ok) resolve("done");
  else reject(new Error("failed"));
});

promise
  .then((value) => {
    console.log(value);
    return value.length;       // becomes the next resolved value
  })
  .then((length) => console.log(length))
  .catch((error) => console.error(error))
  .finally(() => console.log("settled"));
```

### Chaining rules

| Returned from `.then` | Next promise |
|---|---|
| A value | Fulfilled with that value |
| A promise | Adopts its state |
| A thenable | Assimilated asynchronously |
| A thrown error | Rejected with that error |
| Nothing | Fulfilled with `undefined` |

**The nested-promise anti-pattern:**

```js
// Bad: the outer promise resolves before the inner work finishes
fetchUser().then((user) => {
  fetchOrders(user.id).then((orders) => render(user, orders));
});

// Good: return the inner promise so the chain waits
fetchUser()
  .then((user) => fetchOrders(user.id).then((orders) => ({ user, orders })))
  .then(({ user, orders }) => render(user, orders));
```

### `Promise.withResolvers`

Modern runtimes provide a cleaner way to expose `resolve`/`reject`:

```js
const { promise, resolve, reject } = Promise.withResolvers();
button.addEventListener("click", () => resolve("clicked"), { once: true });
const result = await promise;
```

Useful for adapting callback APIs. Do not use it where a normal `async` function is clearer.

---

## 3. `async` / `await` is syntax over promises

```js
async function loadUser(id) {
  const response = await fetch(`/api/users/${id}`);
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.json();
}
```

Mental translation:

```js
function loadUser(id) {
  return fetch(`/api/users/${id}`)
    .then((response) => {
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return response.json();
    });
}
```

Key facts:

- An `async` function **always returns a promise**. `return 5` resolves with 5; `throw` rejects.
- `await` pauses the function and schedules its continuation as a **microtask** when the awaited promise settles. It does not block the thread.
- `await promise` on a non-promise value still yields once.
- `try/catch` works across `await` because the rejection is delivered to the resumed function.
- `for await...of` consumes async iterables sequentially.

### Sequential vs parallel

```js
// Sequential: total latency = sum of latencies
const user = await getUser(id);
const orders = await getOrders(id);
const recommendations = await getRecommendations(id);

// Parallel: total latency = slowest call
const [user, orders, recommendations] = await Promise.all([
  getUser(id),
  getOrders(id),
  getRecommendations(id),
]);
```

Only parallelise independent work. If `getOrders` needs `user.id`, it must wait — but you can often fetch user and orders together with a single endpoint or a BFF.

### `await` in a loop

```js
// One request at a time — correct but slow
for (const id of ids) {
  await sendReminder(id);
}

// Bounded parallel — fast but controlled
await runWithConcurrency(ids, 5, sendReminder);

// Unbounded — dangerous for 10,000 IDs
await Promise.all(ids.map(sendReminder));
```

Unbounded `Promise.all` is a common production incident: it opens hundreds of sockets, trips rate limits, and makes the backend's tail latency worse.

---

## 4. Combinators and their failure modes

| Combinator | Resolves | Rejects | Use |
|---|---|---|---|
| `Promise.all` | All fulfil, with values in input order | First rejection | Required parallel data |
| `Promise.allSettled` | All settle, with `{status, value/reason}` | Never | Independent optional work |
| `Promise.race` | First settled | First settled rejection | Timeouts, first response |
| `Promise.any` | First fulfilment | `AggregateError` if all reject | Redundant providers / fallbacks |

```js
const results = await Promise.allSettled([a(), b(), c()]);
for (const result of results) {
  if (result.status === "fulfilled") use(result.value);
  else log(result.reason);
}
```

**`Promise.all` does not cancel the other requests when one fails.** They keep running and may still mutate state. If cancellation matters, pass an `AbortSignal` to each request and abort in a `catch`/`finally`.

**`Promise.race([])` never settles.** Guard against empty arrays.

**`Promise.any` throws `AggregateError`**, not the first error. Read `error.errors` when reporting.

### Timeout without leaking timers

```js
function withTimeout(promise, ms, message = "Timed out") {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(new Error(message)), ms);

  return Promise.race([
    promise,
    new Promise((_, reject) => {
      controller.signal.addEventListener(
        "abort",
        () => reject(controller.signal.reason),
        { once: true },
      );
    }),
  ]).finally(() => clearTimeout(timer));
}
```

Modern browsers also support `AbortSignal.timeout(ms)` and `AbortSignal.any([...])`, which compose cancellation signals cleanly:

```js
const signal = AbortSignal.any([
  userAbort.signal,
  AbortSignal.timeout(10_000),
]);
await fetch("/api/search", { signal });
```

---

## 5. Error handling that survives production

### Async errors do not bubble into React render

```tsx
function SaveButton() {
  async function handleClick() {
    await save(); // If this rejects, nothing catches it unless you catch it here.
  }

  return <button onClick={handleClick}>Save</button>;
}
```

React error boundaries do **not** catch:

- Event handler errors.
- Asynchronous errors after the handler returns.
- Server-side rendering errors in the same way.
- Errors in the boundary itself.

Handle them explicitly:

```tsx
async function handleClick() {
  setStatus({ kind: "saving" });
  try {
    await save();
    setStatus({ kind: "success" });
  } catch (error) {
    setStatus({ kind: "error", message: toUserMessage(error) });
    reportError(error);
  }
}
```

### Global safety nets are not a strategy

```js
window.addEventListener("unhandledrejection", (event) => {
  reportError(event.reason);
});
window.addEventListener("error", (event) => {
  reportError(event.error ?? event.message);
});
```

Use these for telemetry, not as the primary handling path. A user still needs a recovery UI.

### Error taxonomy for the UI

| Kind | Example | UI behaviour |
|---|---|---|
| Network / offline | `TypeError: Failed to fetch` | "Check your connection", retry |
| Timeout | Abort due to deadline | Retry, maybe with a longer timeout |
| Cancelled | User navigated away or typed again | **Do not show an error** |
| Auth | 401 / 403 | Refresh once, then redirect or show permission message |
| Validation | 422 with field errors | Attach errors to fields |
| Conflict | 409 / stale version | Explain and offer refresh |
| Rate limit | 429 with `Retry-After` | Back off, disable submit temporarily |
| Server | 5xx | Retry with backoff, keep the user's input |
| Parse | Invalid JSON / schema mismatch | Report, show a safe fallback |

The most common bug is treating a **cancelled** request as a failure. Check `error.name === "AbortError"` and ignore it.

---

## 6. Cancellation, race conditions and "latest wins"

### AbortController

```js
const controller = new AbortController();

fetch("/api/search?q=react", { signal: controller.signal })
  .then((response) => response.json())
  .then(setResults)
  .catch((error) => {
    if (error.name === "AbortError") return; // expected
    setError(error);
  });

// Later: the user typed another character
controller.abort();
```

`fetch` rejects with a `DOMException` named `AbortError`. The server may still finish the request; aborting only stops the client from waiting (unless the server also watches for disconnect).

### Search-as-you-type without stale results

```tsx
function useSearch(query: string) {
  const [state, setState] = useState<SearchState>({ kind: "idle" });

  useEffect(() => {
    if (!query.trim()) {
      setState({ kind: "idle" });
      return;
    }

    const controller = new AbortController();
    setState({ kind: "loading" });

    const timer = setTimeout(async () => {
      try {
        const response = await fetch(
          `/api/search?q=${encodeURIComponent(query)}`,
          { signal: controller.signal },
        );
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        setState({ kind: "success", results: await response.json() });
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") return;
        setState({ kind: "error", message: "Search failed" });
      }
    }, 250);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query]);

  return state;
}
```

Three protections work together:

1. **Debounce** — do not send a request for every keystroke.
2. **Abort** — cancel the previous request.
3. **Request identity** — even without abort, ignore a response whose query no longer matches. A query library does this with query keys.

### Request coalescing

If three widgets ask for the same user at the same time, send one request:

```js
const inFlight = new Map();

function getUser(id) {
  if (inFlight.has(id)) return inFlight.get(id);

  const promise = fetch(`/api/users/${id}`)
    .then((response) => {
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return response.json();
    })
    .finally(() => inFlight.delete(id));

  inFlight.set(id, promise);
  return promise;
}
```

TanStack Query and SWR implement this for you. Build it yourself only for a small, dependency-free layer.

### A concurrency pool

```js
async function runWithConcurrency(items, limit, worker) {
  const results = new Array(items.length);
  let nextIndex = 0;

  async function runner() {
    while (true) {
      const index = nextIndex++;
      if (index >= items.length) return;
      results[index] = await worker(items[index], index);
    }
  }

  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, runner),
  );
  return results;
}
```

This keeps at most `limit` promises in flight. Add `AbortSignal` support if the whole batch can be cancelled.

---

## 7. Retries, backoff and rate limits

Retry only when it is safe:

- **Safe/idempotent:** `GET`, `HEAD`, `PUT`, `DELETE` (by HTTP semantics), or a `POST` with an idempotency key.
- **Not safe by default:** `POST` that creates an order, charges a card, or sends an email.

```js
async function retry(fn, { attempts = 3, baseMs = 300, signal } = {}) {
  for (let attempt = 0; ; attempt++) {
    try {
      return await fn();
    } catch (error) {
      if (signal?.aborted) throw error;
      const retryable = isRetryable(error);
      if (!retryable || attempt >= attempts - 1) throw error;

      const retryAfter = getRetryAfterMs(error);
      const backoff = baseMs * 2 ** attempt;
      const jitter = Math.random() * baseMs;
      await sleep(retryAfter ?? backoff + jitter, signal);
    }
  }
}

function isRetryable(error) {
  if (error?.name === "AbortError") return false;
  if (error?.status === 429) return true;
  if (error?.status >= 500) return true;
  return error instanceof TypeError; // network failures in fetch
}
```

**Rules:**

- Exponential backoff with **jitter** prevents thundering herds.
- Honour `Retry-After` for 429/503.
- Cap attempts and total time.
- Never retry 400, 401, 403, 404 or validation errors.
- A retry is not free — each one costs the user time and the backend capacity.

**Circuit breaker (client-side):** after repeated failures, stop calling for a short window and show a degraded state. This protects both the user and the backend.

---

## 8. Streams and async iteration

`fetch` responses are streams. Reading them incrementally is how LLM tokens, progress events and large downloads stay responsive.

```js
const response = await fetch("/api/export");
if (!response.ok) throw new Error(`HTTP ${response.status}`);

const reader = response.body.getReader();
const decoder = new TextDecoder();
let text = "";

while (true) {
  const { value, done } = await reader.read();
  if (done) break;
  text += decoder.decode(value, { stream: true });
}
text += decoder.decode();
```

Modern browsers also implement async iteration for `ReadableStream`:

```js
for await (const chunk of response.body) {
  process(chunk);
}
```

Check support for your target browsers; the reader loop works everywhere.

### Server-Sent Events (SSE) parser

SSE is a text protocol: events are separated by a blank line, fields are `event:`, `data:`, `id:` and `retry:`.

```js
async function* parseSSE(stream) {
  const reader = stream.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    let boundary;
    while ((boundary = buffer.indexOf("\n\n")) !== -1) {
      const raw = buffer.slice(0, boundary);
      buffer = buffer.slice(boundary + 2);

      const event = { event: "message", data: "", id: undefined };
      for (const line of raw.split("\n")) {
        if (line.startsWith("event:")) event.event = line.slice(6).trim();
        else if (line.startsWith("data:")) event.data += line.slice(5).trimStart();
        else if (line.startsWith("id:")) event.id = line.slice(3).trim();
      }
      yield event;
    }
  }
}
```

Production SSE handling also needs: CRLF normalisation, reconnect with `Last-Event-ID`, heartbeat comments (`: ping`), `retry:` handling, and cleanup on unmount. The browser's native `EventSource` handles reconnection for you but only supports `GET` and cannot set custom headers; `fetch` + `ReadableStream` is common for authenticated LLM streams.

### Async generators for pagination

```js
async function* allPages(url) {
  let next = url;
  while (next) {
    const response = await fetch(next);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const page = await response.json();
    yield page.items;
    next = page.next;
  }
}

for await (const items of allPages("/api/orders?limit=100")) {
  renderPage(items);
}
```

---

## 9. Workers: concurrency without blocking the UI

The main thread also renders. A 300 ms JSON parse, image transform or crypto loop makes the page janky. Move it to a worker.

```js
// worker.js
self.onmessage = (event) => {
  const result = expensive(event.data);
  self.postMessage(result);
};

// main.js
const worker = new Worker(new URL("./worker.js", import.meta.url), {
  type: "module",
});
worker.postMessage(payload);
worker.onmessage = (event) => setResult(event.data);
```

Facts that matter in interviews:

- Workers have **no DOM access** and a separate global scope (`self`).
- Data crosses via **structured clone** unless you transfer ownership (`ArrayBuffer`, `MessagePort`).
- Workers can use `fetch`, IndexedDB and most Web APIs, but not `window` or `document`.
- Workers are not free: startup cost, memory duplication, serialization cost. Use them for **CPU-bound** work, not for every fetch.
- `SharedArrayBuffer` requires cross-origin isolation headers; avoid unless you truly need shared memory.
- A worker does not automatically make the network faster; it makes the UI responsive while work happens.

---

## 10. Scheduling patterns in real applications

### Autosave

```ts
function useAutosave(draft, save) {
  const saveRef = useRef(save);
  saveRef.current = save;

  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(() => {
      void saveRef.current(draft, controller.signal).catch((error) => {
        if (error.name !== "AbortError") reportError(error);
      });
    }, 800);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [draft]);
}
```

Debounce the write, cancel when the draft changes again, and never overwrite a newer draft with an older response.

### Polling

- Poll only while the tab is visible (`document.visibilityState`).
- Stop when the component unmounts.
- Use backoff after failures.
- Use conditional requests (`ETag`) or a query library's deduplication.
- For high-frequency updates, prefer SSE/WebSocket over polling.

### Optimistic update

```ts
const previous = cache.get(key);
cache.set(key, optimisticValue);
try {
  await api.update(input);
} catch (error) {
  cache.set(key, previous); // roll back
  showError(error);
} finally {
  revalidate(key);
}
```

The UI should be fast, but never lie permanently.

### Upload

- Use `FormData` for multipart uploads; do not set `Content-Type` manually (the browser must add the boundary).
- `fetch` does not expose upload progress in all browsers; `XMLHttpRequest` still does. Presigned direct-to-storage uploads avoid your API server entirely and support progress.
- Validate type and size on the client for UX, and again on the server for security.
- Abort on unmount or when the user cancels.

---

## 11. Predict-the-output exercises

**1.**

```js
async function f() {
  console.log("A");
  await null;
  console.log("B");
}
console.log("C");
f();
console.log("D");
```

`C, A, D, B` — the async function runs synchronously until the first `await`, then resumes as a microtask.

**2.**

```js
Promise.resolve().then(() => console.log("micro"));
setTimeout(() => console.log("macro"), 0);
console.log("sync");
```

`sync, micro, macro`.

**3.**

```js
setTimeout(() => console.log("t1"), 0);
Promise.resolve().then(() => {
  console.log("p1");
  setTimeout(() => console.log("t2"), 0);
});
console.log("end");
```

`end, p1, t1, t2` — the microtask runs before the timer queue; the timer scheduled inside it joins after `t1`.

**4.**

```js
async function main() {
  try {
    await Promise.reject(new Error("boom"));
  } catch (error) {
    console.log("caught", error.message);
  } finally {
    console.log("finally");
  }
}
main();
```

`caught boom, finally` — rejection is delivered to the `await`, caught, then `finally` runs.

**5.**

```js
const results = await Promise.allSettled([
  Promise.resolve(1),
  Promise.reject(new Error("x")),
  Promise.resolve(3),
]);
console.log(results.map((r) => r.status));
```

`["fulfilled", "rejected", "fulfilled"]` — `allSettled` never rejects.

---

## 12. Interview questions

1. **Is JavaScript multithreaded?** — The language executes one call stack per realm; the host provides concurrency (timers, network, rendering, workers). Workers are separate realms with message passing.
2. **Microtask vs macrotask?** — Microtasks (promise callbacks, `queueMicrotask`) run after the current task and before rendering; tasks (timers, events, network callbacks) run one at a time. Starving microtasks blocks rendering.
3. **Why does `await` not block the page?** — It suspends the async function and returns control to the event loop; the continuation is a microtask.
4. **`Promise.all` vs `allSettled`?** — Fail-fast vs wait for every result. `all` does not cancel the rest.
5. **How do you cancel a fetch?** — `AbortController` + `signal`; catch `AbortError` and treat it as expected.
6. **How do you prevent races in search?** — Debounce, abort the previous request, key results by the query (or use a query library), and ignore mismatched responses.
7. **How do you retry safely?** — Only idempotent operations, exponential backoff with jitter, honour `Retry-After`, cap attempts, and never retry validation/auth errors.
8. **How would you stream an LLM response?** — `fetch` + `ReadableStream`, decode with `TextDecoder`, parse SSE frames, update the UI incrementally, abort on unmount.
9. **When would you use a Web Worker?** — CPU-bound work that would block rendering; not for ordinary network requests.
10. **What happens to unhandled rejections?** — They surface as `unhandledrejection` and may crash Node processes; browsers report them to the console and error monitoring, but the UI still needs a recovery path.
11. **How do you run 100 requests without opening 100 sockets?** — A bounded concurrency pool, batching, or a query library with deduplication and caching.
12. **Why does `setTimeout(fn, 0)` run after a promise?** — The timer is a task; promise callbacks are microtasks drained first.

---

## 13. One-page summary

```mermaid
flowchart LR
  SYNC["Run sync code"] --> MICRO["Drain microtasks"]
  MICRO --> RENDER["Render opportunity"]
  RENDER --> TASK["Next task"]
  TASK --> SYNC
  MICRO --> P["Promises + async/await"]
  TASK --> T["Timers + events + network"]
  P --> API["API layer<br/>abort, retry, cache"]
  T --> API
  API --> UI["Predictable UI states"]
```

The four questions to ask about any async code:

1. **What is the current task?** Everything else waits.
2. **What is in the microtask queue?** It drains before paint.
3. **What can be cancelled?** Tie every request to a lifecycle.
4. **What happens if it fails or returns late?** Model loading, error, empty and stale states explicitly.
