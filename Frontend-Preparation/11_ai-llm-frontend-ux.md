# 11 — AI / LLM Frontend Engineering

> Almost every product now has an AI surface. Frontend engineers are expected to build **streaming, interruptible, trustworthy** AI interfaces.

---

## 1. How an AI chat request flows

```mermaid
sequenceDiagram
  participant U as User
  participant UI as Chat UI (client)
  participant S as Server route / BFF
  participant R as Retrieval (RAG)
  participant L as LLM provider
  U->>UI: types question, presses Enter
  UI->>UI: optimistic user message + "thinking" state
  UI->>S: POST /api/chat (messages, conversationId)
  S->>S: auth, rate limit, input checks
  S->>R: search relevant documents
  R-->>S: top chunks + source metadata
  S->>L: prompt + context (stream = true)
  loop token stream
    L-->>S: token delta
    S-->>UI: SSE event: text delta
    UI->>UI: append to message, keep scroll pinned
  end
  S-->>UI: SSE event: sources + usage + done
  UI-->>U: final answer with citations
```

**Why the server in the middle?** API keys stay secret, you enforce auth/rate limits/quotas, add RAG context, log for evaluation, and can switch model providers without touching the client.

---

## 2. Streaming on the client

```ts
async function streamChat(messages: Msg[], onDelta: (t: string) => void, signal: AbortSignal) {
  const res = await fetch("/api/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ messages }),
    signal,                                   // lets the user press "Stop"
  });
  const reader = res.body!.pipeThrough(new TextDecoderStream()).getReader();
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    onDelta(value);                            // parse SSE lines in a real app
  }
}
```

In practice, use the **Vercel AI SDK** (`useChat`) or similar — it handles SSE parsing, message state, tool calls, abort and retry. Know what it does internally (above) so you can debug it.

**Rendering streamed text well**
- Batch token updates per animation frame — don't re-render on every token.
- Render Markdown incrementally; handle half-finished code blocks.
- Keep scroll pinned to the bottom **unless** the user scrolled up.
- Announce completion (not every token) with `aria-live="polite"`.

---

## 3. UX patterns for AI features

| Problem | Pattern |
|---|---|
| Latency (first token 1–3 s) | Show "thinking" state, stream tokens, show retrieval steps ("Searching 3 documents…") |
| Hallucinations / trust | **Inline citations** linking to source chunks, "View sources" panel, confidence cues |
| Long agent tasks | Step timeline: plan → tool calls → results; allow cancel; resume after refresh |
| Tool calls with side effects | **Human-in-the-loop confirmation card**: "Send this email to X?" [Approve] [Edit] [Cancel] |
| Bad answers | Thumbs up/down + reason → feeds evaluation datasets |
| Cost / limits | Show usage, graceful "limit reached" states |
| Prompt failures | Retry, edit-and-resend, branch conversation |
| Generative UI | Model returns structured data (JSON) → you render real components (charts, tables, forms), never raw HTML |

```mermaid
flowchart LR
  M["Model output"] --> T{"Type?"}
  T -- "text delta" --> TXT["Markdown renderer"]
  T -- "tool call" --> TC["Tool card<br/>pending / running / done"]
  T -- "structured data" --> GUI["Typed component<br/>Chart, Table, Form"]
  T -- "citation" --> CIT["Source chip -> side panel"]
```

---

## 4. Safety on the frontend side

- Treat model output as **untrusted input**: sanitise Markdown, no raw HTML, no auto-following links, no auto-executing actions.
- Don't let the model pick URLs to fetch or actions to execute without server-side allow-lists and user confirmation.
- Never put API keys or system prompts in client code.

---

## 5. Interview questions

1. **SSE or WebSocket for LLM streaming?** — SSE: one-way server → client, works over plain HTTP, simple reconnects; ideal for token streams. WebSocket when you need two-way real-time (voice, collaborative agents).
2. **How do you let a user stop generation?** — `AbortController` on fetch; server detects disconnect and cancels the upstream LLM call to save cost.
3. **How do you show RAG citations?** — Server sends source metadata (doc id, title, chunk, URL) as a separate event; the UI renders numbered markers linked to a sources panel.
4. **How do you make an AI feature feel fast?** — Stream, show progress steps, prefetch likely context, cache common answers, use a smaller model for first response.
