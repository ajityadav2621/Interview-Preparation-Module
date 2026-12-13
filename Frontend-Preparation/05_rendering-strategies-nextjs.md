# 05 — Rendering Strategies & Next.js App Router

> "Where and when is the HTML produced?" is the first architecture decision of any web app.

---

## 1. The strategies at a glance

```mermaid
flowchart LR
  subgraph Build["At build time"]
    SSG["SSG<br/>static HTML"]
  end
  subgraph Interval["Rebuilt on a timer or on demand"]
    ISR["ISR / revalidate<br/>static + refresh"]
  end
  subgraph Req["Per request on server"]
    SSR["SSR<br/>HTML per request"]
    STR["Streaming SSR<br/>HTML in chunks"]
    RSC["Server Components<br/>zero JS for static parts"]
  end
  subgraph Client["In the browser"]
    CSR["CSR / SPA<br/>empty shell + JS"]
  end
```

| Strategy | First paint | SEO | Fresh data | Server cost | Use for |
|---|---|---|---|---|---|
| **CSR** | Slow (wait for JS) | Weak | Yes | Low | Dashboards behind login |
| **SSG** | Fastest (CDN) | Great | No (until rebuild) | Lowest | Docs, marketing, blogs |
| **ISR** | Fast (CDN) | Great | Eventually | Low | Product pages, catalogs |
| **SSR** | Fast | Great | Yes | Higher | Personalised pages, search results |
| **Streaming SSR + RSC** | Fast shell, sections stream in | Great | Yes | Medium | Modern default for most apps |
| **Partial Prerendering** | Static shell from CDN + dynamic holes streamed | Great | Yes | Medium | Mixed pages (static layout + user-specific widgets) |

---

## 2. Hydration — the cost people forget

```mermaid
sequenceDiagram
  participant S as Server
  participant B as Browser
  S-->>B: HTML (visible but not interactive)
  B->>S: download JS bundles
  B->>B: hydrate: React attaches event handlers to existing HTML
  Note over B: Only now can the user click
```

- **Problem:** SSR shows content fast, but the page is "dead" until hydration finishes.
- **Fixes:** ship less JS (Server Components), **selective hydration** via Suspense, islands architecture (Astro), lazy-load below-the-fold widgets.
- **Hydration mismatch:** server HTML differs from client render (e.g. `Date.now()`, `window` checks). Fix by rendering time-dependent parts only on the client.

---

## 3. React Server Components (RSC)

```mermaid
flowchart TB
  subgraph Server["Server (never shipped to browser)"]
    P["page.tsx - Server Component<br/>await db.query(), secrets OK"]
    L["ProductList - Server Component"]
  end
  subgraph Browser["Browser (JS bundle)"]
    C["AddToCartButton - 'use client'<br/>useState, onClick"]
  end
  P --> L --> C
  P -- "RSC payload: serialised tree" --> Browser
```

| | Server Component (default) | Client Component (`"use client"`) |
|---|---|---|
| Runs | Server only | Server (for SSR) + browser |
| Can use | `async/await`, DB, secrets, file system | state, effects, event handlers, browser APIs |
| JS sent to browser | **None** | Yes |
| Rule | Can import Client Components | Cannot import Server Components (pass them as `children`) |

```tsx
// app/products/page.tsx — Server Component
export default async function ProductsPage() {
  const products = await db.product.findMany();       // direct DB access, no API layer needed
  return (
    <ul>
      {products.map(p => (
        <li key={p.id}>{p.name} <AddToCart id={p.id} /></li>
      ))}
    </ul>
  );
}

// app/products/add-to-cart.tsx — Client Component
"use client";
export function AddToCart({ id }: { id: string }) {
  const [pending, start] = useTransition();
  return <button disabled={pending} onClick={() => start(() => addToCart(id))}>Add</button>;
}

// app/products/actions.ts — Server Action
"use server";
export async function addToCart(id: string) {
  const user = await requireUser();           // ALWAYS authorise inside the action
  await db.cart.add(user.id, id);
  revalidatePath("/cart");
}
```

> This repo runs a newer Next.js than most tutorials — check `node_modules/next/dist/docs/` for current caching and API conventions before writing real code.

---

## 4. Streaming with Suspense

```tsx
export default function Dashboard() {
  return (
    <>
      <Header />                                   {/* sent immediately */}
      <Suspense fallback={<ChartSkeleton />}>
        <SlowRevenueChart />                       {/* streamed when its data is ready */}
      </Suspense>
    </>
  );
}
```

**Professional explanation:** "Instead of the slowest query blocking the whole page, I wrap slow sections in Suspense boundaries. The server flushes the shell immediately and streams each section as its data resolves — so TTFB and LCP no longer depend on the slowest backend call."

---

## 5. Decision flow (say this in interviews)

```mermaid
flowchart TB
  Q1{"Is the content the same<br/>for every user?"} -- yes --> Q2{"How often does it change?"}
  Q2 -- "rarely" --> SSG["SSG"]
  Q2 -- "minutes or hours" --> ISR["ISR / revalidate"]
  Q1 -- no --> Q3{"Needs SEO or fast first paint?"}
  Q3 -- yes --> SSR["Streaming SSR + RSC"]
  Q3 -- "no, behind login" --> Q4{"Heavy interactivity?<br/>e.g. editor, canvas"}
  Q4 -- yes --> CSR["CSR island inside an SSR shell"]
  Q4 -- no --> SSR
```

---

## 6. Interview questions

1. **SSR vs SSG vs ISR?** — Use the table; mention cost, freshness and CDN cacheability.
2. **What problem do Server Components solve?** — Less JS shipped, data fetching next to the component without waterfalls through an API, secrets stay on server.
3. **What's a hydration error and how do you fix it?** — Server/client output mismatch; avoid non-deterministic render output, use `useEffect` for browser-only values.
4. **Are Server Actions secure by default?** — No. They're public POST endpoints; validate input (Zod) and check authorisation inside every action.
5. **How does a page stay fast if one API is slow?** — Suspense + streaming, parallel fetching, caching, timeouts with fallbacks.
