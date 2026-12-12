# 05 — shadcn/ui (as used in the project)

shadcn/ui = a **CLI that copies component source into your repo** (`src/components/ui/*`), built
on **Radix UI primitives + Tailwind + CVA**. It is NOT a npm dependency you style from outside —
we own the code.

---

## 1. Why shadcn/ui and not a component library (MUI/Ant/Bootstrap)

| Aspect | Loader library (npm dep) | shadcn approach (ours) |
|---|---|---|
| Styling control | theme objects, CSS overrides, `!important` wars | edit the component source directly |
| Bundle | whole lib or suboptimal imports tree | only what we copied (12 files, tree-shakable) |
| Accessibility | lib-provided | Radix primitives with WAI-ARIA baked in |
| Version risk | lib redesign breaks app | we merge upgrades at our pace |
| Theming | constrained | Tailwind tokens (04) — dark mode free |

**Interview line:** "shadcn swaps dependency risk for source ownership — our `Button`, `Dialog`,
`Table` are ours, built on Radix accessibility primitives, styled with semantic Tailwind tokens.
Upgrading is a diff, not a migration."

---

## 2. What we use

Radix packages imported: `@radix-ui/react-dialog`, `react-dropdown-menu`, `react-label`,
`react-slot`, `react-tooltip`. Copied shadcn components in `src/components/ui/`:

`alert, badge, button, card, dialog, dropdown-menu, input, label, separator, skeleton, table, tooltip` +
icons via `lucide-react`.

---

## 3. Anatomy of the Button (real code — be able to explain each line)

```tsx
const buttonVariants = cva("inline-flex ... focus-visible:ring-2 focus-visible:ring-ring ...", {
  variants: {
    variant: { default: "bg-primary text-primary-foreground shadow-sm hover:bg-[var(--color-primary-hover)] ...",
               outline: "border border-input bg-card ...", ghost: "hover:bg-accent ...", destructive, secondary, link },
    size: { default: "h-9 px-4 py-2", sm: "h-8 px-3 text-xs", lg: "h-10 px-6", icon: "h-9 w-9" },
  },
  defaultVariants: { variant: "default", size: "default" },
});

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> { asChild?: boolean; }

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : "button";
    return <Comp className={cn(buttonVariants({ variant, size, className }))} ref={ref} {...props} />;
  }
);
Button.displayName = "Button";
```

Each piece = one interview point:

1. **CVA** turns "style + variant matrix" into a typed function. Greenfield API:
   `<Button variant="outline" size="sm">`. `VariantProps<typeof buttonVariants>` gives TS
   autocomplete for the literal union — zero extra types to maintain.
2. **`asChild` + Radix `Slot`**: render the *child element* as the button so you can compose:
   `<Button asChild><a href="/x">Go</a></Button>` → an `<a>` with button classes and handlers.
   Without Slot you'd get `<button><a>…` (invalid HTML, nested interactive elements break a11y).
3. **`forwardRef` + `displayName`**: callers can pass refs through, and devtools show "Button"
   (matches React A11y requirements for focus/scroll-into-view).
4. **`cn(buttonVariants({ variant, size, className }))`**: defaults first, caller's `className`
   LAST — so tailwind-merge lets callers override any utility conflict (04 §5).
5. Focus ring lives in base classes: a11y isn't optional per-variant.

---

## 4. Dialog (why Radix does what we can't)

What we would have to hand-roll with a plain modal, Radix/shadcn `Dialog` gives us:

- **Portal** into `document.body` → escapes parent z-index/overflow contexts (02 §6).
- **Focus trap** within open dialog (Tab cycles inside), initial focus, and focus restore to the
  trigger on close.
- **`aria-modal`, `role="dialog"`, labelled by title** → screen readers announce context.
- ESC key close, overlay click close (configurable), scroll-lock of the background page.
- Animation finished-time detection via `data-state=open/closed` + tailwindcss-animate
  (`data-[state=open]:animate-in` etc.) so exit animations don't clip.

---

## 5. Other components worth naming in an interview

- **Table** — semantic `<table>` skill: sticky header via `thead` `bg-background sticky top-0`,
  hover rows, right-aligned numeric columns; we pair it with `StatusChip` badges for state.
- **Skeleton** — the loading "placeholder blocks" pattern; big, fast perceived perf, not a
  spinner (perceived speed story: skeletons look like the final layout).
- **Dropdown-menu / Tooltip** — Radix keyboard nav (arrow keys, ESC), hover-intent for tooltips;
  dropdown used by `TopBar` + `Sidebar` user menu.
- **Badge/Alert** — status colors come from token classes (`bg-destructive/90`) so semantic and
  consistent across screens (damage/hazardous/holds all formatted the same).

---

## 6. Adding a new component — the honest workflow (know this)

1. `npx shadcn-ui@latest add <component>` → source lands in `src/components/ui/`.
2. It compiles against our Tailwind tokens automatically (semantic classes).
3. If design differs (e.g., `MiniChart`, `StatusChip` are fully custom) → we build our own
   component with the same CVA recipe rather than forcing shadcn.
4. `CommandPalette` and gates (`AdminGate`, `LicenceGate`) are custom app components built on the
   same primitives (dialog + input + lucide) — proof we can go beyond the kit.

---

## 7. Q&A

**Q: What is CVA and why use it?** Class Variance Authority — declarative variant map → typed
className function. It replaces hand-written string concatenation with a single source of truth
per component (variants × sizes × defaults).

**Q: Why is shadcn/ui "not a component library"?** You install components by copying code into
your repo; implementation + styling is yours; Radix stays a real dependency but Tailwind+tokens
do the styling. The advantage: ownership, no styling limits, no versioning breakage.

**Q: asChild vs className-only approach?** asChild composes with semantic elements (`<a>`, `next/Link`)
instead of hacking extra wrappers; keeps accessibility intact.

**Q: Where do you draw the line between shadcn and custom widgets?** shadcn for primitives the
user interacts with (buttons, dialogs, tables). Domain widgets (StatusChip, MiniChart) build on
the same tokens for consistent theming.

**Q: How is focus handled across the Dialog?** Radix focus-scope: trap inside, initial focus,
focus restore to trigger; ESC/overlay close.
