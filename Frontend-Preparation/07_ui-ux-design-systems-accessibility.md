# 07 — UI/UX, Design Systems & Accessibility

> This is the "design engineer" part of the job: making interfaces that are consistent, usable by everyone, and cheap to build on.

---

## 1. UX basics every frontend engineer should know

| Principle | Meaning | Example |
|---|---|---|
| **Visibility of status** | Always show what's happening | Skeletons, progress, "Saving…" → "Saved" |
| **Feedback within 100 ms** | Every action needs an instant response | Button press state, optimistic UI |
| **Recognition over recall** | Show options instead of making users remember | Recent searches, autocomplete |
| **Error prevention + recovery** | Stop errors, and make them reversible | Inline validation, "Undo" toast instead of confirm dialog |
| **Consistency** | Same thing looks and behaves the same everywhere | Design system |
| **Progressive disclosure** | Show the basics, reveal advanced options when needed | "Advanced settings" section |
| **Fitts's law** | Bigger, closer targets are faster to hit | Touch targets at least 44×44 px |
| **Hick's law** | More choices = slower decisions | Limit primary actions per screen |

**Response time budgets (Nielsen):** 0.1 s feels instant, 1 s keeps flow, 10 s loses attention → show progress.

---

## 2. Design system architecture

```mermaid
flowchart TB
  T["Design tokens<br/>color, spacing, radius, type, motion<br/>(JSON / CSS variables)"] --> P["Primitives<br/>Box, Text, Stack, Icon"]
  P --> C["Components<br/>Button, Input, Dialog, Table<br/>(headless logic + styles)"]
  C --> PT["Patterns<br/>forms, empty states, data tables"]
  PT --> TPL["Templates / pages"]
  F["Figma library"] <-. "sync tokens" .-> T
  SB["Storybook + visual regression tests"] -.-> C
```

**Token layers**

```css
/* 1. Primitive tokens: raw values */
:root { --blue-600: #2563eb; --gray-900: #111827; --space-4: 1rem; }

/* 2. Semantic tokens: meaning, swapped by theme */
:root      { --color-primary: var(--blue-600); --color-text: var(--gray-900); }
.dark      { --color-primary: #60a5fa;         --color-text: #f9fafb; }

/* 3. Component tokens */
.button    { background: var(--color-primary); padding: var(--space-4); }
```

**Professional explanation:** "We separate *primitive* tokens from *semantic* tokens, so theming or a rebrand is a token change, not a code change. Components are built on headless primitives like Radix for behaviour and accessibility, styled with Tailwind using our tokens, documented in Storybook, and protected by visual regression tests."

**Modern stack example:** Figma variables → Style Dictionary → CSS variables → Tailwind theme → shadcn/ui (copied, owned components on Radix) → Storybook → Chromatic/Playwright screenshots.

---

## 3. A well-built component (API design)

```tsx
type ButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "ghost" | "danger";
  size?: "sm" | "md" | "lg";
  loading?: boolean;
  asChild?: boolean;          // render as <a> or Link while keeping styles
};

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ variant = "primary", size = "md", loading, disabled, children, ...rest }, ref) => (
    <button
      ref={ref}
      className={cn(buttonVariants({ variant, size }))}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...rest}
    >
      {loading && <Spinner aria-hidden />}
      {children}
    </button>
  )
);
```

Good component API: **native attributes pass through**, **variants not booleans**, **forwarded refs**, **composition (`asChild`, slots)**, **accessible by default**.

---

## 4. Accessibility (WCAG 2.2, POUR)

```mermaid
flowchart LR
  P["Perceivable<br/>alt text, contrast 4.5:1, captions"] --- O["Operable<br/>keyboard, focus visible,<br/>no traps, target size"]
  O --- U["Understandable<br/>labels, clear errors,<br/>predictable"]
  U --- R["Robust<br/>semantic HTML, valid ARIA"]
```

**Checklist you can say in an interview**
1. **Semantic HTML first** — `<button>`, `<nav>`, `<main>`, `<label>`. "No ARIA is better than bad ARIA."
2. **Keyboard** — everything reachable with Tab, operable with Enter/Space/Escape/arrows, visible focus ring.
3. **Focus management** — move focus into dialogs, trap it, return it on close.
4. **Labels** — every input has a `<label>`; icon buttons get `aria-label`.
5. **Live regions** — announce async results: `aria-live="polite"` (great for streaming AI responses and toasts).
6. **Contrast** — 4.5:1 for normal text, 3:1 for large text and UI parts.
7. **Motion** — respect `prefers-reduced-motion`.
8. **Test** — axe in CI, keyboard-only pass, screen reader (NVDA / VoiceOver) on key flows.

```tsx
// Bad
<div onClick={save}>Save</div>
// Good
<button type="button" onClick={save}>Save</button>

// Icon-only button
<button aria-label="Close dialog"><XIcon aria-hidden /></button>
```

---

## 5. Responsive & modern CSS

| Technique | Use |
|---|---|
| Flexbox | 1-D layouts (toolbars, rows) |
| Grid | 2-D layouts (pages, cards) |
| **Container queries** | Component adapts to its container, not the viewport |
| `clamp()` | Fluid type and spacing: `font-size: clamp(1rem, 2.5vw, 1.5rem)` |
| Logical properties | `margin-inline-start` — works for RTL languages |
| `:has()` | Parent selector — style a card that contains an image |
| View Transitions API | Native animated page/state transitions |

---

## 6. Interview questions

1. **How would you build a design system from scratch?** — Audit existing UI → define tokens → headless primitives → core components → docs + Storybook → versioning + changelog → adoption metrics → governance (contribution model).
2. **How do you make a custom dropdown accessible?** — Prefer native `<select>` or a tested headless lib; otherwise follow the WAI-ARIA combobox/listbox pattern: roles, `aria-expanded`, `aria-activedescendant`, arrow-key navigation, Escape closes, focus returns.
3. **How do you handle dark mode?** — Semantic CSS variables swapped by a class or `prefers-color-scheme`, set before first paint to avoid a flash.
4. **How do you measure UX?** — Task success rate, time on task, error rate, Core Web Vitals, funnel analytics, usability tests, NPS/CSAT.
