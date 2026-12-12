# 01 — React Fundamentals (as used in our project)

Everything below is anchored to **React 18** in the ccr-gate-ai frontend.

---

## 1. What React actually does

- **UI = f(state)**. A component is a function of the current data; React re-runs it whenever
  data changes and patches the DOM to match.
- **JSX** is compiled by Babel/SWC to `jsx(...)` calls → plain JS objects. That's why JSX must
  return **one root element** (the object can only have one top node) and why `class` became
  `className` (reserved word in JS).
- **The render pipeline**: *Render* (call the function, build the element tree) → *Reconcile*
  (diff new tree vs old tree) → *Commit* (apply the minimal DOM patch).

**Interview line:** "React renders my functional component, diffs the resulting tree against the
previous one using reconciliation heuristics, and commits only the difference to the real DOM."

---

## 2. Reconciliation — the 2 rules you must quote

Diffing a tree naively is O(n³). React gets O(n) with two heuristics:

1. **Different element type → destroy the subtree, rebuild from scratch** (`<div>` → `<span>`
   or `Home` → `Admin` remounts everything, losing state).
2. **Same type → diff attributes in order; for lists, match by `key`.**

Why this matters in our project: `AppShell` wraps route group `(app)`; navigating between
`dashboard` → `transactions` keeps the shell (same type, layout not remounted) while the page
content changes — and no full page reload / re-auth happens on navigation.

### Keys — the #1 trap

- `key` must be **stable, unique among siblings** (we key transaction rows by `uuid`).
- **Never use array index** when the list can reorder/insert/delete: React matches by key +
  position, so an index shifts meaning → state/edit-focus/end up in wrong row.
- Keys are also used intentionally to **force a remount**: our `[uuid]` detail page and modals
  rely on "new key = fresh internal state".

**Dry run:** rows `[A, B, C]` keyed by index → delete `A` → now `B` occupies index 0. React only
sees key 0 (old `A` content, now `B` data) — checkbox state of A is reused. With `key={uuid}`,
React knows `A` left, `B` didn't change — one DOM removal, state intact.

---

## 3. State and one-way data flow

- **Props** flow down (parent controls), **state** is private to the component; changes are
  scheduled → re-render.
- State updates are **changes in a snapshot**: `setCount(count + 1)` twice in one handler still
  sets `1` because both read the same render-snapshot. Use the updater form `setCount(c => c+1)`
  to queue against the latest state. (React behaves like our Kafka consumer offsets — batched
  application of a log of updates.)
- **Automatic batching** (React 18): all `setState` calls inside a handler/async/promise callback
  are batched into one render.

### Lifting state up (we did it with `DateRangeFilter`)

`DateRangeFilter` owns nothing — the **parent page owns the range** in `useState`, passes value +
`onChange` down. One owner, many consumers, single source of truth. This is the classic
"controlled component" idea in reverse.

### Composition over inheritance

- Use **props/children, not inheritance**. Our `Card`, `AppShell`, `TopBar` are built by
  composition: `AppShell` puts `Sidebar` + `TopBar` around `children`.
- `props.children` = slot API.

---

## 4. State that survives re-renders vs re-mounts

| Tool | Survives re-render | Survives unmount | Our use |
|---|---|---|---|
| `useState` | ✔ | ✘ | form fields, toggles |
| `useRef` | ✔ (mutable box) | ✘ | DOM focus, latest-value mirror |
| React Query cache | ✔ | ✔ (for `gcTime`) | `/me`, transactions |
| `localStorage` | ✔ | ✔ | we deliberately do **not** store tokens here |

---

## 5. Controlled vs uncontrolled inputs

- **Controlled** = value lives in state (`value={email} onChange={setEmail}`); React is the
  source of truth. Used in `login` page → instant validation, easy disable on submit.
- **Uncontrolled** = value lives in the DOM, read via `ref` (or `defaultValue`). Good for file
  inputs and perf-heavy forms.
- Mixed mode footgun: setting only `defaultValue` and ALSO onChange without state can lock input
  (because value prop wins when present). Rule: **stateless forms → uncontrolled; forms with
  validation/disable logic → controlled.**

Our login form is controlled so the submit button can be disabled until both fields are valid.

---

## 6. Conditional rendering & lists

- `cond && <X/>` — beware `0`/`""` leaking: `{rows.length && <List/>}` prints `0`. Use
  `rows.length > 0 && ...` or ternaries.
- Fragments `<></>` to avoid wrapper divs — keeps flex/grid layout intact (used in table rows):
  fragments don't take a DOM node.

---

## 7. Re-render triggers — know them by heart

A component re-renders when:
1. its own state changes,
2. its parent re-renders (always, unless memoized),
3. a consumed context value changes.

Note: parent re-render re-executes children functions **even if props are identical** — that's
why `React.memo` + stable callbacks (`useCallback`) exists (see 02).

---

## 8. Interview Q&A (rapid)

**Q: What's the difference between element and component?**
A: Component = function/type; element = the plain object describing what to render at a point in
time (the output of calling the component's JSX).

**Q: Why does React use a virtual DOM?**
A: Reading/writing the real DOM is costly; diffing an in memory tree and committing the minimal
patch is cheaper and keeps imperative DOM code out of business components.

**Q: Why can't I await inside JSX / useEffect body directly?**
A: JSX is synchronous rendering; an effect callback must stay sync — the async function's
promise is ignored, so we define `async () => {...}` inside and call it (exactly what
`useAuthRedirect` does), guarding with a `cancelled` flag (see 02).

**Q: Why is prop mutation forbidden?**
A: Props are the parent's copy; mutating breaks one-way data flow and React may not re-render.
Mutate parent state via callbacks.

**Q: state vs useState's updater — when the functional form?**
A: Whenever the next value depends on the previous (or batched events), e.g. toggles, counters.

**Q: What does `key={uuid}` on `<Dialog key={id}>` buy?**
A: Forced remount → fresh internal state per record, no stale form values between records.
