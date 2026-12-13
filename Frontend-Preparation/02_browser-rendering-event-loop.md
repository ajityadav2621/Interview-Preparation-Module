# 02 — Browser Internals: Rendering Pipeline & Event Loop

> If you can draw these two diagrams and narrate them, you can answer most "why is my page slow / janky" questions.

---

## 1. From URL to pixels (basics in short)

```mermaid
sequenceDiagram
  participant U as User
  participant B as Browser
  participant DNS
  participant S as Server / CDN
  U->>B: types example.com
  B->>DNS: resolve domain
  DNS-->>B: IP address
  B->>S: TCP + TLS handshake (or QUIC for HTTP/3)
  B->>S: GET /
  S-->>B: HTML (streamed)
  B->>B: parse HTML, build DOM
  B->>S: fetch CSS, JS, fonts, images
  B->>B: build CSSOM, run JS
  B->>B: style, layout, paint, composite
  B-->>U: first pixels on screen
```

**How to explain it professionally:** "The request goes through DNS, connection setup and TLS, then the server streams HTML. The browser parses incrementally, discovers sub-resources, and builds two trees — DOM and CSSOM. Rendering is blocked by CSS and by synchronous scripts, so my job is to shorten that critical path."

---

## 2. The critical rendering path

```mermaid
flowchart LR
  HTML["HTML"] --> DOM["DOM tree"]
  CSS["CSS"] --> CSSOM["CSSOM tree"]
  DOM --> RT["Render tree<br/>visible nodes + computed styles"]
  CSSOM --> RT
  RT --> L["Layout / Reflow<br/>sizes + positions"]
  L --> P["Paint<br/>pixels into layers"]
  P --> CO["Composite<br/>GPU combines layers"]
  JS["JavaScript"] -. "can modify" .-> DOM
  JS -. "can modify" .-> CSSOM
```

| Stage | Triggered by | Cost |
|---|---|---|
| **Layout** | Changing `width`, `height`, `top`, font size, adding DOM nodes | Expensive (can cascade to whole page) |
| **Paint** | Changing `color`, `background`, `box-shadow` | Medium |
| **Composite only** | Changing `transform`, `opacity` | Cheap (GPU) — use for animations |

**Blocking rules to remember**
- CSS is **render-blocking** (browser won't paint without it).
- `<script>` without `defer`/`async` is **parser-blocking**.
- `defer` = download in parallel, run after parse, in order. `async` = run as soon as downloaded, order not guaranteed. `type="module"` is deferred by default.

**Layout thrashing example (bad → good)**

```js
// BAD: read-write-read-write forces layout on every iteration
items.forEach(el => {
  const h = el.offsetHeight;          // read  -> forces layout
  el.style.height = h * 2 + "px";     // write -> invalidates layout
});

// GOOD: batch reads, then batch writes
const heights = items.map(el => el.offsetHeight);   // all reads
items.forEach((el, i) => { el.style.height = heights[i] * 2 + "px"; }); // all writes
```

---

## 3. The event loop

JavaScript runs on **one main thread**. The event loop decides what runs next.

```mermaid
flowchart TB
  CS["Call stack<br/>runs one task to completion"] --> Q{"Stack empty?"}
  Q -- yes --> MQ["Drain ALL microtasks<br/>Promise.then, queueMicrotask,<br/>MutationObserver"]
  MQ --> RAF["Rendering opportunity<br/>requestAnimationFrame, style, layout, paint<br/>(about every 16.6 ms at 60 Hz)"]
  RAF --> TQ["Take ONE macrotask<br/>setTimeout, I/O, click event, message"]
  TQ --> CS
```

**Classic interview snippet**

```js
console.log("1");
setTimeout(() => console.log("2"), 0);
Promise.resolve().then(() => console.log("3"));
queueMicrotask(() => console.log("4"));
console.log("5");
// Output: 1 5 3 4 2
```

Why: synchronous code first (1, 5), then all microtasks (3, 4), then the next macrotask (2).

**Professional explanation:** "A long task — anything over 50 ms on the main thread — blocks input handling and rendering. That's what hurts **INP**. I break work into chunks with `scheduler.yield()` or `setTimeout`, move heavy compute to a **Web Worker**, and use `startTransition` in React so urgent updates (typing) win over non-urgent ones (filtering a big list)."

```js
// Yield to the browser inside long loops so input stays responsive
const yieldToMain = () =>
  globalThis.scheduler?.yield ? scheduler.yield() : new Promise(r => setTimeout(r, 0));

async function processBig(items) {
  for (let i = 0; i < items.length; i++) {
    doWork(items[i]);
    if (i % 500 === 0) await yieldToMain();
  }
}
```

---

## 4. Threads you actually have

```mermaid
flowchart LR
  M["Main thread<br/>JS, DOM, style, layout"] --- C["Compositor thread<br/>scrolling, transform/opacity animations"]
  M --- W["Web Workers<br/>CPU work, no DOM"]
  M --- SW["Service Worker<br/>network proxy, offline cache, push"]
  C --- G["GPU process<br/>rasterise + draw"]
```

---

## 5. Interview questions

1. **What happens when you type a URL?** — Use the sequence diagram; mention DNS, TLS, HTTP/2 multiplexing or HTTP/3, streaming HTML, CRP, CDN caching.
2. **Reflow vs repaint?** — Reflow recalculates geometry; repaint redraws pixels. Animate `transform`/`opacity` to skip both.
3. **Microtask vs macrotask?** — Microtasks drain fully after each task, before rendering; a promise loop can starve rendering.
4. **How do you keep a page responsive while doing heavy work?** — Chunk + yield, Web Worker, `useTransition`/`useDeferredValue`, virtualise long lists.
5. **`defer` vs `async`?** — Both download in parallel; `defer` keeps order and runs after parsing, `async` runs immediately when ready.
