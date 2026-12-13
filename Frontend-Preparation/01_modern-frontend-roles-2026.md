# 01 — What Modern Frontend Developers Look Like (2026)

> The title "frontend developer" now covers several different jobs. Knowing which one you are interviewing for changes how you answer.

---

## 1. The role map

```mermaid
flowchart TB
  subgraph Design["Design side"]
    UX["UX Designer<br/>research, flows, wireframes"]
    UI["UI / Visual Designer<br/>Figma, tokens, motion"]
  end
  subgraph Bridge["The bridge"]
    DE["Design Engineer / UI Engineer<br/>components, motion, a11y,<br/>design system in code"]
  end
  subgraph Eng["Engineering side"]
    FE["Product Frontend Engineer<br/>features, state, APIs, tests"]
    FS["Full-stack Engineer<br/>FE + BFF + DB"]
    AIFE["AI Frontend Engineer<br/>streaming chat, agent UIs"]
  end
  subgraph Lead["Leadership"]
    FA["Frontend Architect / Staff<br/>platform, standards,<br/>performance budgets, MFEs"]
  end
  UX --> UI --> DE --> FE
  FE --> FS
  FE --> AIFE
  FE --> FA
  DE --> FA
```

| Role | Day-to-day | Typical interview focus |
|---|---|---|
| **UI/UX Engineer / Design Engineer** | Turns Figma into a reusable component library; owns motion, spacing, tokens, accessibility | Build a component live, CSS layout, a11y, design-system questions |
| **Product Frontend Engineer** | Ships features end to end: UI, state, API integration, tests, analytics | JS/React deep questions, coding a widget, debugging, performance |
| **Full-stack (TS) Engineer** | Frontend + BFF/API routes + DB with Next.js, tRPC, Prisma/Drizzle | Data flow, auth, SSR vs CSR, API design |
| **AI Frontend Engineer** | Chat UIs, token streaming, tool-call visualisation, citations, evals feedback | Streaming (SSE/WebSocket), state of long-running jobs, UX for uncertainty |
| **Frontend Architect / Staff** | Sets architecture, monorepo, build tooling, performance budgets, micro-frontends, mentoring | Frontend system design, trade-offs, migration plans, org scaling |

---

## 2. The modern skill stack (T-shaped)

```mermaid
flowchart TB
  subgraph Deep["Deep (the vertical bar of the T)"]
    J["JavaScript + TypeScript"]
    R["React 19 + Next.js App Router<br/>Server Components, Server Actions"]
    C["CSS: Flexbox, Grid, container queries,<br/>Tailwind, CSS variables"]
  end
  subgraph Broad["Broad (the horizontal bar)"]
    B["Browser internals + Web Vitals"]
    S["State: TanStack Query, Zustand, URL state"]
    A["Accessibility WCAG 2.2"]
    T["Testing: Vitest, Testing Library, Playwright"]
    D["Design systems: tokens, shadcn/ui, Radix, Storybook"]
    O["Observability: RUM, Sentry, OpenTelemetry web"]
    SEC["Security: XSS, CSP, auth flows"]
    AI["AI UX: streaming, Vercel AI SDK, MCP-style tool UIs"]
    BLD["Tooling: Vite, Turbopack, pnpm, monorepos"]
  end
```

**What changed vs. 5 years ago**

| Then | Now |
|---|---|
| SPA everywhere, `useEffect` + `fetch` | Server-first: Server Components, streaming SSR, Server Actions |
| Redux for everything | Server state in TanStack Query / RSC, small client store (Zustand) |
| Webpack configs | Vite / Turbopack, zero-config |
| CSS-in-JS runtime | Tailwind / CSS modules / zero-runtime, CSS variables for theming |
| "Accessibility later" | Accessibility is a release blocker (legal + EU Accessibility Act) |
| Lighthouse score | Real-user Core Web Vitals (LCP, **INP**, CLS) |
| Static forms | AI-assisted UIs: streaming text, tool calls, citations |
| Dev writes code alone | AI coding assistants; engineer reviews, designs, verifies |

---

## 3. What "senior" looks like in each role

```mermaid
flowchart LR
  J["Junior<br/>makes it work"] --> M["Mid<br/>makes it clean + tested"]
  M --> S["Senior<br/>makes it fast, accessible,<br/>observable, reusable"]
  S --> ST["Staff / Architect<br/>makes the whole org faster:<br/>platform, standards, trade-offs"]
```

| Level | Signal in an interview |
|---|---|
| Junior | Knows syntax and the framework API |
| Mid | Explains *why* the framework does something; writes tests |
| Senior | Talks about trade-offs, failure modes, metrics ("INP went from 400 ms to 120 ms") |
| Architect | Talks about **constraints, teams, budgets, migration paths and risk**, not just code |

---

## 4. How to introduce yourself (60-second template)

> "I'm a frontend engineer focused on **product UI at scale**. Most recently I built **[product]** with **Next.js App Router and TypeScript**, where I owned **[the design system / data layer / performance]**. A result I'm proud of: **[metric, e.g. cut LCP from 3.8 s to 1.9 s by moving the hero to SSR and preloading the LCP image]**. I like working at the boundary of **design and engineering** — turning Figma into accessible, reusable components — and lately I've been building **streaming AI chat interfaces**."

Structure: **role → stack → ownership → metric → current interest**. Interviewers remember metrics.

---

## 5. Interview questions for this section

1. *What's the difference between a UI engineer and a frontend engineer?* — UI engineer owns the visual + interaction layer and the component system; frontend engineer owns features end to end, including data and state.
2. *What does a frontend architect decide?* — rendering strategy, repo/build structure, shared libraries, performance budgets, API contracts with backend, team boundaries (micro-frontends or not), quality gates.
3. *What's the biggest change in frontend in the last 3 years?* — the move back to the server (RSC, streaming SSR, Server Actions) and AI-native interfaces.
