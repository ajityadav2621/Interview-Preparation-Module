# 08 — Performance & Core Web Vitals

> Performance answers must be **measured**: "I improved X from A to B by doing C." Never "I optimised it."

---

## 1. The metrics that matter (2026)

| Metric | Measures | Good | Main causes when bad |
|---|---|---|---|
| **LCP** — Largest Contentful Paint | Loading: when the main content appears | ≤ 2.5 s | Slow server, render-blocking CSS/JS, unoptimised hero image, client-side rendering |
| **INP** — Interaction to Next Paint | Responsiveness of every interaction | ≤ 200 ms | Long tasks, heavy event handlers, big re-renders, hydration |
| **CLS** — Cumulative Layout Shift | Visual stability | ≤ 0.1 | Images without size, late-injected ads/banners, web fonts swapping |
| TTFB | Server response | ≤ 0.8 s | Slow backend, no CDN, no caching |
| FCP | First content | ≤ 1.8 s | Blocking resources |

Measured at the **75th percentile of real users** (field data), not just Lighthouse (lab data).

---

## 2. Where the time goes — and the fix for each part

```mermaid
flowchart LR
  A["TTFB<br/>server + network"] --> B["Resource load<br/>CSS, JS, fonts, LCP image"]
  B --> C["Render<br/>parse, layout, paint"]
  C --> D["Hydrate<br/>JS makes it interactive"]
  D --> E["Interact<br/>event handlers + re-render"]
  A -. fix .-> A1["CDN, edge cache,<br/>streaming SSR, DB indexes"]
  B -. fix .-> B1["preload LCP image, AVIF/WebP,<br/>font-display swap, code split"]
  C -. fix .-> C1["inline critical CSS,<br/>avoid layout thrash"]
  D -. fix .-> D1["Server Components,<br/>less JS, lazy hydrate"]
  E -. fix .-> E1["yield, Web Workers,<br/>transitions, virtualise"]
```

---

## 3. The optimisation toolbox

**Loading**
```html
<!-- Preload the LCP image and give it priority -->
<link rel="preload" as="image" href="/hero.avif" fetchpriority="high">
<img src="/hero.avif" width="1200" height="600" alt="..." fetchpriority="high">

<!-- Lazy-load below-the-fold images -->
<img src="/card.webp" loading="lazy" width="300" height="200" alt="...">

<!-- Warm up connections to critical origins -->
<link rel="preconnect" href="https://api.example.com">
```

**JavaScript**
```tsx
// Route- and component-level code splitting
const Chart = dynamic(() => import("./Chart"), { loading: () => <ChartSkeleton /> });
```
- Analyse bundles (`@next/bundle-analyzer`), remove heavy deps (moment → date-fns / Temporal), tree-shake, import only what you use.
- Third-party scripts: load after interaction or with `strategy="lazyOnload"`; move to a Web Worker (Partytown) when possible.

**Rendering**
- Virtualise long lists (TanStack Virtual) — render only the ~30 visible rows of 10,000.
- `content-visibility: auto` for long off-screen sections.
- Animate only `transform` and `opacity`.

**Stability (CLS)**
- Always set `width`/`height` or `aspect-ratio` on media.
- Reserve space for ads, banners, embeds.
- `font-display: optional` or size-adjusted fallback fonts (`next/font` does this).

**Caching**
```mermaid
flowchart LR
  B["Browser cache<br/>Cache-Control immutable<br/>for hashed assets"] --> SW["Service Worker cache"]
  SW --> CDN["CDN / edge cache<br/>s-maxage, stale-while-revalidate"]
  CDN --> APP["App server cache<br/>data cache, Redis"]
  APP --> DB["Database"]
```

---

## 4. Performance budgets (architect-level)

```text
Per route, enforced in CI:
  JS (compressed)       <= 170 KB for initial load
  LCP (p75, mobile)     <= 2.5 s
  INP (p75)             <= 200 ms
  CLS (p75)             <= 0.1
  Third-party scripts   <= 3, all deferred
```

Fail the build (Lighthouse CI / size-limit) when a PR breaks the budget. This turns performance from "hero work" into a **process**.

---

## 5. Example story (use this STAR shape)

> **Situation:** Product listing page had LCP 4.1 s and INP 450 ms on mid-range Android.
> **Task:** Hit "good" Core Web Vitals before the sale campaign.
> **Action:** Moved listing to streaming SSR with Server Components (−140 KB JS), preloaded and resized the hero image to AVIF, virtualised the 500-item grid, moved filtering into `useTransition`, deferred analytics scripts.
> **Result:** LCP 1.9 s, INP 140 ms, CLS 0.02 at p75; conversion +6 %.

---

## 6. Interview questions

1. **How do you find what's slow?** — Field data (CrUX, RUM) to find *which* pages and metrics, then DevTools Performance panel / Lighthouse to find *why* (long tasks, waterfall, layout shifts).
2. **How do you improve INP?** — Find long tasks during interactions, split them (yield), reduce re-render scope, move work off main thread, show immediate visual feedback before heavy work.
3. **Why might Lighthouse be 100 but users complain?** — Lab is a single device/network; real users have slower phones, more data, logged-in state, third-party scripts.
4. **What's your approach to images?** — Modern formats, responsive `srcset`/`sizes`, explicit dimensions, lazy below the fold, priority for LCP, an image CDN.
