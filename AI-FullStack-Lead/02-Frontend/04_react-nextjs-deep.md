# 04 — React · Next.js (expert-level)

> Prerequisites: `01_javascript-deep-concepts.md`, `02_typescript-deep.md`, `03_frontend-runtime-flow-react-internals.md` (how useState, rendering and async connect).

## 1. React mental model
- **UI = f(state).** Components are functions; rendering = calling them to produce a virtual tree.
- **Reconciliation:** React diffs new vs previous tree. Same type at same position ⇒ update; different type ⇒ unmount/mount. Lists use `key` — never index keys for reorderable lists (state attaches to wrong rows).
- **Fiber:** work split into units; rendering is interruptible (concurrent rendering) → `useTransition`, `useDeferredValue`, Suspense.
- **Render vs commit:** render phase is pure (may run multiple times, StrictMode double-invokes in dev); commit phase applies DOM changes, then effects run.

### When does a component re-render?
1. Its state changes. 2. Its parent re-renders (unless memoized and props shallow-equal). 3. A context it consumes changes. 4. A subscribed external store changes (`useSyncExternalStore` — how Zustand/Redux work).

### Hooks — deep facts
| Hook | Expert notes |
|---|---|
| `useState` | Updates batched (React 18 auto-batches everywhere); functional updater `setX(x => x + 1)` for derived-from-previous |
| `useReducer` | Complex state transitions (chat state machine: idle → streaming → done/error) |
| `useEffect` | Synchronize with *external* systems. Not for derived state. Cleanup runs before re-run & unmount. Missing deps = stale closures |
| `useLayoutEffect` | Before paint — measuring DOM (scroll positions) |
| `useRef` | Mutable box that doesn't trigger render — token buffers, AbortControllers, previous values |
| `useMemo`/`useCallback` | Referential stability for memoized children / expensive calc; not free. React Compiler (React 19) auto-memoizes |
| `useContext` | Every consumer re-renders on value change → split contexts or use a store |
| `useTransition` | Mark non-urgent updates; keep input responsive |
| `useDeferredValue` | Defer expensive rendering of a fast-changing value (e.g., rendering streaming markdown) |
| `useSyncExternalStore` | Subscribe to external stores tear-free |
| `useOptimistic` (19) | Optimistic UI (show user message instantly) |
| `use` (19) | Read a promise/context in render with Suspense |

### Custom hook example — streaming chat
```tsx
export function useChatStream() {
  const [messages, setMessages] = useState<Msg[]>([]);
  const [status, setStatus] = useState<"idle" | "streaming" | "error">("idle");
  const ctrl = useRef<AbortController | null>(null);
  const buf = useRef(""); const raf = useRef<number>();

  const flush = () => {
    const chunk = buf.current; buf.current = ""; raf.current = undefined;
    if (!chunk) return;
    setMessages(m => { const last = m[m.length - 1];
      return [...m.slice(0, -1), { ...last, content: last.content + chunk }]; });
  };

  async function send(text: string) {
    ctrl.current?.abort();
    ctrl.current = new AbortController();
    setMessages(m => [...m, { role: "user", content: text }, { role: "assistant", content: "" }]);
    setStatus("streaming");
    try {
      const res = await fetch("/api/chat", { method: "POST", body: JSON.stringify({ text }),
        headers: { "Content-Type": "application/json" }, signal: ctrl.current.signal });
      if (!res.ok || !res.body) throw new Error(`HTTP ${res.status}`);
      for await (const evt of parseSSE(res.body)) {
        if (evt.event === "token") {
          buf.current += evt.data;
          raf.current ??= requestAnimationFrame(flush);   // ≤ 1 render per frame
        } else if (evt.event === "done") break;
      }
      flush(); setStatus("idle");
    } catch (e) {
      if ((e as Error).name !== "AbortError") setStatus("error"); else setStatus("idle");
    }
  }
  const stop = () => ctrl.current?.abort();
  useEffect(() => () => ctrl.current?.abort(), []);
  return { messages, status, send, stop };
}

async function* parseSSE(body: ReadableStream<Uint8Array>) {
  const reader = body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = "";
  while (true) {
    const { value, done } = await reader.read();
    if (done) return;
    buffer += value;
    let idx;
    while ((idx = buffer.indexOf("\n\n")) >= 0) {
      const raw = buffer.slice(0, idx); buffer = buffer.slice(idx + 2);
      let event = "message", data = "";
      for (const line of raw.split("\n")) {
        if (line.startsWith("event:")) event = line.slice(6).trim();
        else if (line.startsWith("data:")) data += line.slice(5).replace(/^ /, "");
      }
      yield { event, data };
    }
  }
}
```

## 2. Next.js (App Router) — what leads must explain
- **React Server Components (RSC):** run only on server, zero client JS, can `await` data directly; Client Components (`"use client"`) for interactivity. Push `"use client"` as low (leafy) as possible.
- **Rendering modes:** SSG (build time), ISR (revalidate N s / on-demand `revalidateTag`), SSR (per request), streaming SSR with Suspense, CSR. Partial Prerendering (static shell + dynamic holes).
- **Data fetching & caching layers:** request memoization, data cache (`fetch` cache options / `unstable_cache`/`"use cache"`), full route cache, router cache (client). Know how to opt out (`cache: "no-store"`, `dynamic = "force-dynamic"`).
- **Server Actions:** `"use server"` functions called from forms/clients — mutations with progressive enhancement; must validate inputs & authorize (they're public endpoints!).
- **Route Handlers:** `app/api/chat/route.ts` returning a streaming `Response` (good BFF for LLM streaming).
- **Middleware / Edge runtime:** auth redirects, geo, A/B; limited Node APIs.
- **Hydration errors:** server/client markup mismatch (dates, `Math.random`, `window` checks during render).
- **Optimizations:** `next/image`, `next/font`, dynamic imports, route segment config, bundle analyzer.

```ts
// app/api/chat/route.ts — BFF proxying an LLM stream to the browser
export const runtime = "nodejs";
export async function POST(req: Request) {
  const { text } = await req.json();
  const upstream = await fetch(process.env.ORCH_URL + "/chat/stream", {
    method: "POST", body: JSON.stringify({ text }),
    headers: { "Content-Type": "application/json", Authorization: await serviceToken() },
    signal: req.signal,                    // client abort → upstream abort
  });
  return new Response(upstream.body, {
    headers: { "Content-Type": "text/event-stream", "Cache-Control": "no-cache, no-transform",
               Connection: "keep-alive", "X-Accel-Buffering": "no" },
  });
}
```

## 3. TypeScript at expert level (summary — full depth in `02_typescript-deep.md`)
- Generics with constraints: `function pick<T, K extends keyof T>(o: T, ...k: K[]): Pick<T, K>`.
- Conditional & mapped types: `type Nullable<T> = { [K in keyof T]: T[K] | null }`.
- `satisfies` operator: validate shape while keeping literal inference.
- Branded types: `type UserId = string & { __brand: "UserId" }` prevent mixing ids.
- **End-to-end type safety:** OpenAPI → `openapi-typescript`, or tRPC, or GraphQL codegen; Zod schemas shared for forms + API.
- Exhaustive switch with `never` (see basics/02).

## 4. Component architecture
- **Container/presentational** (now: server component fetches, client component interacts).
- **Compound components** (`<Tabs><Tabs.List/>…`), **render props**/**headless hooks** for reusable logic.
- **Feature-sliced folders:** `features/chat/{components,hooks,api,store}`.
- **Error boundaries** per feature; Suspense boundaries per data dependency.
- **Forms:** React Hook Form + Zod.

## 5. Testing the frontend
- Unit/component: Vitest/Jest + React Testing Library (test behavior, query by role).
- Mock network: MSW (also can mock streaming responses).
- E2E: Playwright (cross-browser: Chromium, WebKit, Firefox — JD "cross-browser compatibility").
- Visual regression: Storybook + Chromatic/Playwright screenshots.
- A11y: axe-core in tests, Lighthouse CI.

## 6. Interview questions
1. Explain reconciliation and why keys matter. What breaks with index keys?
2. RSC vs SSR — they're not the same; explain.
3. How would you render 80 tokens/sec without dropping frames?
4. A Server Action is called by an attacker directly — what must the action do?
5. How do you share types between a FastAPI backend and a Next.js frontend?
6. How do you debug a hydration mismatch?
