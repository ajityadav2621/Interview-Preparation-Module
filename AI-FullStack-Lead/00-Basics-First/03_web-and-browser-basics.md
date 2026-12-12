# 03 — Web & Browser Basics (before React, before Next.js)

> React is "just" a smart way to update the DOM. If you don't understand the DOM, the event loop and the rendering pipeline, you can't explain *why* a chat UI janks when tokens stream at 80/sec.

---

## 1. HTML5 — what interviewers actually check
- **Semantic elements:** `header, nav, main, article, section, aside, footer, button` (not `div onClick`). Semantics = free accessibility + SEO.
- **Forms:** native validation, `label for`, `fieldset/legend`, input types.
- **Script loading:** `<script>` blocks parsing; `defer` (run after parse, in order); `async` (run when ready, any order); `type="module"` (deferred by default).
- **Resource hints:** `preload`, `prefetch`, `preconnect` (preconnect to your API/LLM-stream origin saves a TLS handshake).

## 2. CSS3 — the model
- **Box model:** content + padding + border + margin; `box-sizing: border-box`.
- **Layout:** Flexbox (1-D), Grid (2-D), positioning (`relative/absolute/fixed/sticky`).
- **Specificity:** inline > id > class/attr/pseudo-class > element. `!important` is a smell.
- **Stacking context / z-index** — modals and tooltips.
- **Responsive:** media queries, container queries, `clamp()`, fluid typography.
- **Tailwind CSS:** utility-first; JIT scans files and generates only used classes; design tokens in `tailwind.config` (colors, spacing); `@apply` sparingly; variants (`hover:`, `md:`, `dark:`); pairs well with headless libraries (Radix, Headless UI, shadcn/ui).

## 3. JavaScript runtime — the event loop (draw this)

```
 ┌───────────────────────────┐
 │        Call Stack         │  ← synchronous JS runs here
 └────────────┬──────────────┘
              │ empty?
              ▼
 ┌───────────────────────────┐
 │  Microtask queue          │  Promise.then, queueMicrotask, await continuation
 │  (drain ALL)              │
 └────────────┬──────────────┘
              ▼
 ┌───────────────────────────┐
 │  Render step (≈ every 16ms)│  requestAnimationFrame → style → layout → paint
 └────────────┬──────────────┘
              ▼
 ┌───────────────────────────┐
 │  Macrotask queue (ONE)    │  setTimeout, I/O, message, network callbacks
 └───────────────────────────┘
```

**Consequences:**
- A long synchronous task (> 50 ms) blocks rendering → janky typing indicator → bad INP.
- Appending each LLM token with a `setState` → potentially 80 re-renders/s. Solution: buffer tokens and flush once per animation frame (see `02-Frontend/03` and `02-Frontend/05`).
- Heavy work (markdown parsing of a long answer, syntax highlighting) → Web Worker.

```js
console.log(1);
setTimeout(() => console.log(2));
Promise.resolve().then(() => console.log(3));
console.log(4);
// 1 4 3 2
```

## 4. The browser rendering pipeline
```
HTML → DOM ┐
           ├→ Render tree → Layout (reflow) → Paint → Composite (GPU)
CSS → CSSOM┘
```
- **Reflow** (geometry change) is expensive; **repaint** cheaper; **composite-only** (`transform`, `opacity`) cheapest.
- **Layout thrashing:** read `offsetHeight` then write style in a loop → forced sync layout each iteration. Batch reads then writes.
- **Auto-scroll in chat:** use `scrollIntoView` inside rAF or CSS `overflow-anchor`, not on every token.

## 5. Core Web Vitals (Google's UX metrics)
| Metric | Measures | Good | Typical fixes |
|---|---|---|---|
| **LCP** Largest Contentful Paint | Load speed | < 2.5 s | SSR/SSG, image optimization, preload hero, CDN |
| **INP** Interaction to Next Paint | Responsiveness | < 200 ms | Break long tasks, `useTransition`, workers, less JS |
| **CLS** Cumulative Layout Shift | Visual stability | < 0.1 | Reserve space for images/ads/streaming content |
| TTFB | Server response | < 0.8 s | Edge caching, streaming SSR |

## 6. Browser storage & networking
| | Size | Lifetime | Use |
|---|---|---|---|
| Cookie | ~4 KB | Configurable | Session/auth (`HttpOnly; Secure; SameSite`) |
| localStorage | ~5 MB | Persistent, sync API | Preferences (never tokens — XSS) |
| sessionStorage | ~5 MB | Tab | Draft state |
| IndexedDB | Large | Persistent, async | Offline chat history, caching |
| Cache API | Large | SW-controlled | PWA offline |

- **fetch + ReadableStream:** read a streaming response chunk by chunk (works with POST — EventSource is GET only).
- **EventSource (SSE):** auto-reconnect, `Last-Event-ID`, text only, GET only.
- **WebSocket:** full duplex, binary, custom protocol; you own reconnect/heartbeat.
- **AbortController:** cancel fetch → "Stop generating" button → server must propagate cancellation to the LLM call to stop billing.

## 7. Web security in the browser
- **XSS:** never `dangerouslySetInnerHTML` LLM output unsanitized. LLM output is *untrusted input*. Render markdown with a sanitizer (DOMPurify / rehype-sanitize).
- **CSRF:** SameSite cookies + CSRF token for cookie auth.
- **CSP:** restrict script sources; blocks many XSS payloads.
- **Clickjacking:** `frame-ancestors`.

## 8. Accessibility (a11y) basics
- **WCAG 2.2 POUR:** Perceivable, Operable, Understandable, Robust.
- Keyboard: everything reachable via Tab, visible focus ring, focus trap in modals, `Esc` closes.
- ARIA only when no native element works; `aria-live="polite"` for streaming chat answers (screen readers announce new content), `aria-busy` during generation.
- Color contrast ≥ 4.5:1 for text.

## 9. Self-check
1. Order of output for mixed `setTimeout`/`Promise`/`await` code — explain via the loop.
2. Why can't you use `EventSource` for a chat POST with a long body? What do you use instead?
3. What causes CLS in a streaming chat UI and how do you prevent it?
4. Why is rendering LLM markdown with `innerHTML` a security bug?
5. Name three ways to keep INP under 200 ms in a token-streaming UI.
