# 12 — Frontend Interview Playbook

> How to answer — structure matters as much as knowledge.

---

## 1. The interview loop you will face

```mermaid
flowchart LR
  A["Recruiter screen"] --> B["JS / React fundamentals"]
  B --> C["Live coding<br/>build a widget or utility"]
  C --> D["Frontend system design"]
  D --> E["Behavioural / leadership"]
  E --> F["Hiring manager / architect round"]
```

---

## 2. Answer framework for any concept question — "DIET"

| Step | What you say | Example: "What is debouncing?" |
|---|---|---|
| **D**efine | One-sentence definition | "Delay running a function until events stop for N ms." |
| **I**nternals | How it works | "Each event clears the previous timer and starts a new one; only the last survives." |
| **E**xample | Real use from your work | "Search box — cut API calls by ~90 % while typing." |
| **T**rade-offs | When not to use / alternatives | "Adds latency; for scroll I'd throttle instead; for search I also cancel in-flight requests." |

This takes 45–60 seconds and always sounds senior.

---

## 3. Live coding — how to behave

```mermaid
flowchart LR
  A["Clarify<br/>inputs, edge cases, a11y?"] --> B["Plan out loud<br/>component tree + state"]
  B --> C["Build the simplest working version"]
  C --> D["Test it manually<br/>empty, error, loading, keyboard"]
  D --> E["Improve<br/>perf, a11y, refactor"]
```

**Common tasks:** debounce/throttle, `Promise.all` polyfill, deep clone, event emitter, infinite scroll, autocomplete, modal with focus trap, star rating, tabs, todo with filters, data table with sort/filter/paginate, file uploader with progress.

```tsx
// Typical autocomplete core — be ready to write this in 15 minutes
function Autocomplete() {
  const [q, setQ] = useState("");
  const dq = useDebouncedValue(q, 250);
  const { data = [], isFetching } = useQuery({
    queryKey: ["search", dq],
    queryFn: ({ signal }) => fetch(`/api/search?q=${encodeURIComponent(dq)}`, { signal }).then(r => r.json()),
    enabled: dq.length > 1,
  });
  return (
    <div role="combobox" aria-expanded={data.length > 0} aria-haspopup="listbox">
      <input aria-label="Search" value={q} onChange={e => setQ(e.target.value)} />
      {isFetching && <span aria-live="polite">Loading…</span>}
      <ul role="listbox">{data.map((d: any) => <li role="option" key={d.id}>{d.label}</li>)}</ul>
    </div>
  );
}
```

---

## 4. Behavioural — STAR with numbers

> **S**ituation (1 line) → **T**ask (1 line) → **A**ction (most of the time, "I" not "we") → **R**esult (metric + learning)

Prepare 6 stories that can be reused:
1. A performance win (metric before/after)
2. A production incident you debugged
3. A disagreement with design/product/backend and how you resolved it
4. A technical decision you'd make differently now
5. Mentoring / raising the team's bar (design system, code review standards)
6. Delivering under a deadline with trade-offs

---

## 5. Sounding like an architect — phrases that work

| Instead of… | Say… |
|---|---|
| "I used Redux." | "Server state lives in TanStack Query; the small amount of global UI state is in Zustand — it kept re-renders scoped and removed 40 % of our boilerplate." |
| "It was slow, I fixed it." | "INP p75 was 450 ms because of a 300 ms filter on the main thread; I moved it into a transition and a worker, now 140 ms." |
| "We used micro-frontends." | "We split by domain because six teams were blocked on a shared release train; the cost was duplicated deps, which we controlled with shared singletons and a per-app JS budget." |
| "It depends." | "It depends on X and Y. If X, I'd choose A because…; if Y, B. Here, given X, I'd go with A." |

---

## 6. Rapid-fire revision (answer each in one breath)

1. Event loop order: sync → microtasks → render → macrotask.
2. Reflow vs repaint: geometry vs pixels; animate transform/opacity.
3. Keys: identity for list reconciliation.
4. `useEffect` is for syncing with external systems, not deriving state.
5. RSC: server-only components, zero JS, can await data.
6. Hydration: attaching handlers to server HTML.
7. LCP / INP / CLS: 2.5 s / 200 ms / 0.1.
8. CSR vs SSR vs SSG vs ISR: where and when HTML is built.
9. XSS defence: escaping, sanitising, CSP, httpOnly cookies.
10. Cursor vs offset pagination: cursor is stable under inserts.
11. SSE vs WebSocket: one-way HTTP stream vs full-duplex.
12. Optimistic UI: update, snapshot, rollback, revalidate.
13. Accessibility first rule: semantic HTML before ARIA.
14. Design tokens: primitive → semantic → component.
15. Micro-frontends solve team scaling, not performance.

---

## 7. Questions to ask the interviewer

- "How do frontend and backend agree on API contracts here?"
- "What are your Core Web Vitals today, and who owns them?"
- "How is the design system governed — who can contribute?"
- "What does a frontend engineer's first 90 days look like?"
