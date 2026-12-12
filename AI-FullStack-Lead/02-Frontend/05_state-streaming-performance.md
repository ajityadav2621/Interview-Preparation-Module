# 05 — State Management · Real-time Streaming · Performance

## 1. Classify state first (the senior move)
| Kind | Example | Tool |
|---|---|---|
| Server/cache state | Conversations list, user profile, documents | TanStack Query / SWR / RSC (not Redux!) |
| Global client UI state | Sidebar open, theme, active model, streaming status | Zustand / Redux Toolkit / Jotai |
| Local component state | Input text, hover | `useState` |
| URL state | Selected conversation, filters | Router search params |
| Form state | Settings form | React Hook Form |
| Real-time stream state | Tokens in flight | Ref buffer + store |

## 2. Redux Toolkit vs Zustand vs others
| | Redux Toolkit | Zustand | Jotai | Context |
|---|---|---|---|---|
| Boilerplate | Medium (slices) | Minimal | Minimal | Minimal |
| Devtools/time travel | Excellent | Via middleware | Some | No |
| Re-render control | Selectors (`useSelector`) | Selectors | Atom-level | All consumers re-render |
| Middleware/side effects | Thunks, RTK Query, listener middleware | Simple middleware | — | — |
| Best for | Large teams, strict patterns, complex flows | Most apps; fast streaming updates | Fine-grained derived state | Rarely-changing values (theme, auth) |

```ts
// Zustand chat store with fine-grained selectors
import { create } from "zustand";
import { immer } from "zustand/middleware/immer";
type Msg = { id: string; role: "user" | "assistant"; content: string; status?: "streaming" | "done" | "error" };
type ChatState = { byId: Record<string, Msg>; order: string[];
  appendToken: (id: string, t: string) => void; add: (m: Msg) => void; };
export const useChat = create<ChatState>()(immer(set => ({
  byId: {}, order: [],
  add: m => set(s => { s.byId[m.id] = m; s.order.push(m.id); }),
  appendToken: (id, t) => set(s => { s.byId[id].content += t; }),
})));
// Only the streaming message re-renders:
const Message = memo(({ id }: { id: string }) => {
  const msg = useChat(s => s.byId[id]); return <Markdown text={msg.content} />;
});
```

```ts
// Redux Toolkit equivalent slice
const chatSlice = createSlice({
  name: "chat", initialState: chatAdapter.getInitialState({ status: "idle" as Status }),
  reducers: {
    tokenReceived(state, a: PayloadAction<{ id: string; token: string }>) {
      const m = state.entities[a.payload.id]; if (m) m.content += a.payload.token;  // Immer
    },
  },
});
```

## 3. Real-time transport choice (classic question)

| | SSE | WebSocket | fetch + ReadableStream | Long polling | WebTransport |
|---|---|---|---|---|---|
| Direction | Server → client | Bi-directional | Server → client (per request) | Simulated | Bi-dir |
| Protocol | HTTP | Upgrade → WS | HTTP | HTTP | HTTP/3 |
| Auto-reconnect | Yes (EventSource) | DIY | DIY | — | DIY |
| POST body | No (EventSource) | N/A | Yes | Yes | — |
| Proxies/LB friendly | Very | Needs config | Very | Very | New |
| Best for | Token streaming, notifications | Collaborative editing, voice, agents needing mid-stream user input | Token streaming with POST (most chat apps) | Legacy | Future |

**Lead answer:** "For LLM token streaming I use **HTTP streaming with SSE framing over a POST fetch** — simple, proxy-friendly, works with HTTP/2 multiplexing, and cancellation is just aborting the request. I switch to **WebSockets** when the session is truly bi-directional — voice, live collaboration, or an agent that asks the user mid-run."

### Streaming protocol design (event types)
```
event: meta      data: {"messageId":"m_1","model":"gpt-x","traceId":"..."}
event: token     data: "Hello"
event: tool      data: {"name":"search","status":"running"}
event: citation  data: {"id":"doc_7#c3","title":"Policy.pdf","page":4}
event: error     data: {"code":"RATE_LIMIT","retryAfter":3}
event: done      data: {"usage":{"in":2310,"out":412},"finish":"stop"}
: heartbeat (comment line every 15s to keep proxies alive)
```

### Streaming UX & robustness checklist
- Optimistic user message; skeleton/typing indicator until first token (TTFT).
- Buffer tokens, flush per rAF; memoize finished messages; virtualize long conversations (`react-virtuoso`, TanStack Virtual).
- Auto-scroll only if user is at bottom ("stick to bottom"), otherwise show "↓ new content".
- Incremental markdown: re-parse only the last block; unfinished code fence handling; highlight code after completion or in a worker.
- Stop button → `AbortController` → server cancels upstream LLM call.
- Retry with backoff on network errors; resume via `Last-Event-ID` if server supports it.
- `aria-live="polite"`, announce completion rather than every token.
- Show citations/tool progress as structured events, not parsed from text.

## 4. Performance engineering
### Measure first
Chrome DevTools Performance (long tasks), React DevTools Profiler ("why did this render"), Lighthouse / Web Vitals (`web-vitals` lib → RUM to analytics), bundle analyzer.

### Load performance
- Code splitting: route-level (automatic in Next), component-level `dynamic(() => import(...))` for heavy editors/charts/markdown highlighters.
- Tree-shaking (ESM imports), avoid barrel files that pull everything.
- RSC to keep data-fetching code and big libs off the client.
- Images: `next/image`, AVIF/WebP, sizes, lazy; fonts: `next/font` (no layout shift).
- HTTP caching: immutable hashed assets (`Cache-Control: public, max-age=31536000, immutable`), CDN.
- Preconnect to API/stream origin.

### Runtime performance
- Avoid unnecessary renders: colocate state, selectors, `memo`, stable callbacks, split contexts.
- Virtualize lists > 100 items.
- `useTransition` for filtering big lists; `useDeferredValue` for rendering streaming markdown.
- Web Workers for parsing/highlighting/tokenizing; `OffscreenCanvas` for charts.
- Avoid layout thrashing; animate `transform/opacity`.

### Cross-browser compatibility
- Browserslist target → Babel/SWC transpile + polyfills only as needed.
- Test on Safari (WebKit quirks: `ReadableStream` / `TextDecoderStream` support historically lagged; date parsing; flex gap in old versions), Firefox, Chromium via Playwright.
- Feature detection over UA sniffing.

## 5. Interview questions
1. Would you store server data in Redux? Why/why not?
2. Design the client architecture of a chat app that streams, supports stop/regenerate/edit, and has 10k-message histories.
3. SSE vs WebSocket — pick for (a) chat streaming (b) voice agent (c) collaborative doc. Justify.
4. INP is 450 ms on the chat page — how do you find and fix it?
5. How does Zustand avoid unnecessary re-renders compared with Context?
