# 04 — Tailwind CSS (as used in the project)

Tailwind **3.4** + `tailwind.config.ts` + `tailwindcss-animate` + CSS-variable design tokens.
Styling is utility-first: class names in JSX, no bespoke component CSS files.

---

## 1. Utility-first — why we chose it

- No dead CSS (every class maps to a real style in real files; JIT scanner reads `content`).
- Co-located with markup → review changes with the component, not in a second file.
- Consistency by constraint: the design system is the config (spacing, colors, radii are tokens),
  so nobody hardcodes `margin: 13px`.
- Cost: long class lists → solved with CVA/component extraction (05) and `cn()`.

**Interview line:** "Tailwind made our theme a config file and our design system literal — the
cost is verbose markup, which we pay down by extracting shadcn-style CVA components."

---

## 2. `content` & JIT

```ts
content: [
  "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
  "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
  "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
]
```

- Utilities are generated **on demand per used combination** — classes are found by scanning for
  complete literal strings.
- **Never build class names dynamically**: `bg-${color}-500` won't exist in the output because
  the scanner can't see it. Use full names or a mapping object, or `safelist`.

---

## 3. Dark mode strategy — our exact config

```ts
darkMode: ["selector", "[data-theme=dark]"],
```

- Default strategy is `class`/`media`; ours keys off a **`data-theme` attribute on `<html>`** so
  the theme switcher is an attribute write (`lib/theme.ts`), not a class-list surgery.
- Tokens describe **semantic colors**; dark mode just swaps variable values. Components never
  say "dark:", they say `bg-card text-foreground` — the variable flip does the work.
- Themed areas: border/input/ring/background/foreground + primary/secondary/destructive/muted/
  accent/popover/card pairs (+hover/active string vars we defined for primary).

---

## 4. Design tokens → CSS variables → Tailwind

Single source of truth: `src/styles/tokens.css` defines semantic variables per theme; config
maps them:

```ts
colors: {
  border: "var(--border)",
  ...
  primary: { DEFAULT: "var(--primary)", foreground: "var(--primary-foreground)" },
},
borderRadius: { lg: "var(--radius-lg)", ... },
```

Why this layering (say it exactly like this):
1. Theme switches at runtime **without recompiling** (CSS var read time, not build time).
2. shadcn components compile against semantic names once, then any theme works.
3. Same trick as Java profile properties — one consumer, many environment values.

---

## 5. `cn()` — clsx + tailwind-merge (the shadcn glue)

```ts
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
```

- `clsx` = conditional classes (`cn("px-2", isWide && "px-8", className)`).
- `tailwind-merge` = **dedupes conflicting utilities, last one wins**:
  `twMerge("px-4 p-2")` → `p-2` (p IS px's parent group);
  `twMerge("bg-card hover:bg-accent")` → both kept (different variants/sides).

Why every component accepts `className` and passes through `cn(...)`: consumers can override
**without duplicates biting them**. Without merge, `bg-primary bg-red-500` = race by CSS order.

**Dry run** (say out loud in the interview):
`cn("border border-input bg-card hover:bg-accent", className)` with `className="bg-emerald-600"` →
`border border-input hover:bg-accent bg-emerald-600` — conflicting `bg-*` collapsed to the last.

---

## 6. Variants & composition in real markup

- State variants: `hover:`, `focus-visible:`, `disabled:` (button disabled has
  `disabled:pointer-events-none disabled:opacity-50`), `data-[state=open]:` (Radix attributes via
  arbitrary data variant), responsive `sm:/md:/lg:` (mobile-first min-width by default).
- Arbitrary values where tokens don't exist: `bg-[var(--color-primary-hover)]`,
  `h-[3.5rem]`, `<img>` sizes as tokens elsewhere.
- Shadows/rings/focus showcase: `focus-visible:ring-2 focus-visible:ring-ring
  focus-visible:ring-offset-1 focus-visible:ring-offset-background` → a11y-visible focus that
  still respects theming.

---

## 7. Animations

- `tailwindcss-animate` plugin (opacity/transform/scale keyframes consumed by shadcn), plus our
  own keyframes (`accordion-down` reading `--radix-accordion-content-height` set by Radix at
  runtime) — classic pattern: JS measures, CSS animates, no JS animation loop.
- Transitions: 150–200ms ease-out, applied to color/transform only (GPU-cheap).

---

## 8. Performance & maintainability knobs

- **Production CSS is tiny** because JIT emits only used utilities (a page's CSS is units of
  KB, not the full library), and it's a single immutable sheet — one cache entry, no CSS-in-JS
  runtime on the main thread.
- Cost-type tradeoffs to name: no runtime cost (vs emotion/styled-components), but markup is
  denser; teams coordinate through CVA components to keep JSX readable (same idea as keeping
  inline SQL under query builders in backend).

---

## 9. Q&A

**Q: How do dark themes work with Tailwind?**
A: Either `dark:` variant strategies (media/class/selector) + style duplication, or — what we
did — semantic tokens bound to CSS variables, then dark is just token aliasing.

**Q: Why twMerge instead of clsx alone?**
A: clsx concatenates; twMerge resolves conflicting property groups deterministically (last
wins), so overrides behave predictably.

**Q: How to share style fragments?**
A: Extract to CVA variants (button size/variant), a `@apply`-less TS util, or className passthrough.
We prefer explicit CVA components (visible in one place, typed).

**Q: How does Tailwind affect anti-CSS-a11y resets?**
A: Preflight resets normalize; we still use `focus-visible:` rings, aria props, and Radix which
owns focus for dialogs/menus.
