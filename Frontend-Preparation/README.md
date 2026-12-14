# Frontend Preparation — From Basics to Architect

> A short, visual study path for modern (2026) frontend interviews: UI/UX-minded engineers, product frontend engineers, design engineers and frontend architects. Every file follows the same shape: **basics in short → diagram → example → how it works internally → how to explain it like an architect → interview questions**.

---

## How to use this folder

```mermaid
flowchart LR
  A["01 Roles<br/>what the industry expects"] --> B["02 Browser<br/>rendering + event loop"]
  B --> C["03 JS + TS core"]
  C --> C2["14 JS deep dive<br/>15 async + promises<br/>18 TypeScript deep dive"]
  C2 --> D["04 React internals"]
  D --> D2["17 React deep dive<br/>rendering, hooks, data flow"]
  D2 --> E["05 Rendering strategies<br/>Next.js, RSC, streaming"]
  E --> F["06 State + data fetching"]
  F --> F2["16 API integration<br/>end-to-end"]
  F2 --> G["07 UI/UX, design systems,<br/>accessibility"]
  G --> H["08 Performance<br/>Core Web Vitals"]
  H --> I["09 Frontend system design<br/>+ architecture"]
  I --> I2["19 Application architecture<br/>+ feature delivery"]
  I2 --> J["10 Security, testing,<br/>observability"]
  J --> K["11 AI / LLM frontend UX"]
  K --> L["12 Interview playbook"]
  L --> M["13 Coding questions<br/>every skillset"]
```

**How to read the folder**

- **01 → 13** is the core path. Read it once end to end.
- **14 → 19** are deep dives. Read them next to the core note they expand: 14/15/18 with 03, 17 with 04, 16 with 06, and 19 after 09.
- The deep dives are the "why" behind the summary notes: mental models, internals, production failure modes and end-to-end flows.

| # | File | You should be able to… |
|---|------|------------------------|
| 01 | [Modern frontend roles](01_modern-frontend-roles-2026.md) | Describe what UI/UX engineer, frontend engineer, design engineer and frontend architect do today |
| 02 | [Browser & rendering internals](02_browser-rendering-event-loop.md) | Draw the critical rendering path and the event loop from memory |
| 03 | [JavaScript & TypeScript core](03_javascript-typescript-core.md) | Explain closures, `this`, promises, types and generics with examples |
| 04 | [React internals & patterns](04_react-internals-patterns.md) | Explain fiber, reconciliation, hooks and when React re-renders |
| 05 | [Rendering strategies & Next.js](05_rendering-strategies-nextjs.md) | Pick CSR / SSR / SSG / ISR / RSC / streaming and defend the choice |
| 06 | [State & data fetching](06_state-and-data-fetching.md) | Separate server state from client state, explain caching and optimistic UI |
| 07 | [UI/UX, design systems, a11y](07_ui-ux-design-systems-accessibility.md) | Talk like a design engineer: tokens, components, WCAG, UX heuristics |
| 08 | [Performance & Core Web Vitals](08_performance-core-web-vitals.md) | Diagnose LCP / INP / CLS problems and fix them |
| 09 | [Frontend system design](09_frontend-system-design-architecture.md) | Run a 45-minute frontend system design round, micro-frontends, scaling teams |
| 10 | [Security, testing, observability](10_security-testing-observability.md) | Cover XSS/CSRF/CSP, the testing pyramid and RUM |
| 11 | [AI / LLM frontend UX](11_ai-llm-frontend-ux.md) | Build streaming chat, citations for RAG, tool-call UIs |
| 12 | [Interview playbook](12_interview-playbook.md) | Answer any question with a clear, senior structure |
| 13 | [Coding questions — every skillset](13_coding-questions-all-skillsets.md) | Solve JS polyfills, TS types, React hooks/components, CSS, a11y, performance and machine-coding tasks |
| 14 | [JavaScript deep dive](14_javascript-deep-dive.md) | Explain execution contexts, closures, prototypes, copies, coercion, modules, memory and the utilities you will be asked to write |
| 15 | [Async JavaScript & promises](15_async-javascript-promises.md) | Reason about the event loop, microtasks, promises, cancellation, retries, streams and workers, and debug race conditions |
| 16 | [API integration end-to-end](16_api-integration-end-to-end.md) | Design the client, auth, CORS/cookies, errors, caching, pagination, optimistic UI, uploads, real-time and telemetry |
| 17 | [React deep dive](17_react-deep-dive-data-flow.md) | Explain fiber, hook internals, batching, stale closures, effects, context, memoisation, Suspense, RSC, forms and performance |
| 18 | [TypeScript deep dive](18_typescript-deep-dive.md) | Model domains with unions and generics, write utility/conditional types, and type React and API boundaries without `any` |
| 19 | [Application architecture & delivery](19_frontend-application-architecture.md) | Take a feature from ticket to contract, state ownership, UI states, tests, telemetry, rollout and rollback |

---

## The one-line mental model

> **Frontend = turning data into pixels, fast, accessibly and safely, on a device you don't control, over a network you can't trust.**

Every topic in this folder is one part of that sentence:

| Part of the sentence | Topic |
|---|---|
| data | state, data fetching, APIs (06) |
| into pixels | browser rendering, React, CSS, design systems (02, 04, 07) |
| fast | rendering strategies, performance (05, 08) |
| accessibly | a11y, UX (07) |
| safely | security (10) |
| device you don't control | responsive design, progressive enhancement, low-end phones (08) |
| network you can't trust | caching, retries, offline, streaming (06, 11) |

Use that sentence to open almost any "explain frontend architecture" answer.
