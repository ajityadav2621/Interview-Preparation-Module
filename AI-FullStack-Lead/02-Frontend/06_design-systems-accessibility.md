# 06 — Design Systems · Component Libraries · Accessibility

> JD: "Collaborate with UI/UX and PMs to convert design systems and wireframes into reusable, accessible component libraries."

## 1. Layers of a design system
```
Design tokens (color, spacing, type, radius, shadow, motion)  ← single source (Figma Variables → Style Dictionary)
   ↓
Primitives (Box, Stack, Text, Icon)                            ← Tailwind utilities / CSS vars
   ↓
Headless behavior (Radix UI / React Aria / Headless UI)       ← focus, keyboard, ARIA handled
   ↓
Styled components (Button, Input, Dialog, Combobox, Toast)    ← variants via cva / tailwind-variants
   ↓
Patterns (ChatMessage, CitationCard, PromptInput, ToolCallTimeline, FeedbackBar)
   ↓
Product screens
```

### Tokens
- Semantic tokens over raw: `--color-bg-surface`, `--color-text-muted`, not `--gray-200`. Enables theming/dark mode/brands.
- Figma → JSON tokens → Style Dictionary → CSS variables + Tailwind config + TS constants.

### Variant API example (cva + Tailwind)
```tsx
import { cva, type VariantProps } from "class-variance-authority";
const button = cva("inline-flex items-center gap-2 rounded-md font-medium focus-visible:outline-none focus-visible:ring-2 disabled:opacity-50",
  { variants: {
      intent: { primary: "bg-brand-600 text-white hover:bg-brand-700", ghost: "hover:bg-surface-2", danger: "bg-red-600 text-white" },
      size: { sm: "h-8 px-3 text-sm", md: "h-10 px-4", lg: "h-12 px-6 text-lg" } },
    defaultVariants: { intent: "primary", size: "md" } });
type Props = React.ButtonHTMLAttributes<HTMLButtonElement> & VariantProps<typeof button> & { loading?: boolean };
export const Button = forwardRef<HTMLButtonElement, Props>(({ intent, size, loading, children, className, ...p }, ref) => (
  <button ref={ref} className={button({ intent, size, className })} aria-busy={loading || undefined} disabled={loading || p.disabled} {...p}>
    {loading && <Spinner aria-hidden />}{children}
  </button>));
```

## 2. Library engineering practices
- **Monorepo** (Turborepo/Nx, pnpm workspaces): `packages/ui`, `packages/tokens`, `apps/web`.
- **Storybook** as the catalog + docs + interaction tests + a11y addon; **Chromatic** visual regression on PRs.
- **API design:** composition over config (avoid 30 boolean props), forward refs, spread native props, `asChild` (Radix Slot) pattern, controlled + uncontrolled modes.
- **Versioning:** semver + Changesets; deprecation warnings; codemods for breaking changes.
- **Bundle:** ESM, tree-shakable, `sideEffects: false`, peer-deps React.
- **Governance:** design-eng review, contribution guide, RFC for new components.

## 3. Accessibility deep dive (WCAG 2.2 AA)
| Requirement | Practice |
|---|---|
| Keyboard operable | Tab order = visual order; no keyboard traps except modals (with Esc); roving tabindex in menus/lists |
| Focus management | Move focus into dialog on open, return to trigger on close; visible `:focus-visible` |
| Names & roles | Native elements first; icon buttons need `aria-label`; `role` only when necessary |
| Live regions | Chat answer container `aria-live="polite"`; errors `role="alert"` |
| Contrast | 4.5:1 text, 3:1 UI components |
| Motion | Respect `prefers-reduced-motion` (typing animations!) |
| Forms | Labels, `aria-describedby` for errors, don't rely on color only |
| Target size | ≥ 24×24 px (WCAG 2.2) |
| Testing | axe-core in unit & Playwright tests, keyboard-only walkthrough, NVDA/VoiceOver smoke |

### AI-specific UX patterns (good to mention)
- Show sources/citations and confidence; make AI content visually distinguishable.
- Feedback controls (👍/👎 + reason) wired to eval datasets.
- Editable prompts, regenerate, stop, copy, "explain this".
- Progressive disclosure of agent steps (tool timeline).
- Error states that guide recovery (rate limit → countdown).

## 4. Interview questions
1. How would you take a Figma design system and turn it into a versioned React library used by 5 teams?
2. Build an accessible combobox — what keyboard interactions and ARIA attributes are required?
3. How do you stop design drift between Figma and code?
4. How do you make a streaming chat accessible to screen-reader users?
