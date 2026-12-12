# 08 — Frontend Coding Questions (with dry runs)

Practice set in the style of our other folders (question → code → dry run → traps).
All answers assume the project's stack: React 18 hooks + Next App Router + React Query +
Zustand + shadcn/Tailwind.

---

## Q1. `useDebounce(value, delay)` hook

```tsx
export function useDebounce<T>(value: T, delay = 300): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(t);   // ← cleanup resets the timer on every value change
  }, [value, delay]);
  return debounced;
}
```

**Dry run** (delay 300): input "he" → effect schedules fire@t300 → keypress "hel" at t120
→ cleanup cancels t300 timer, new timer @t420 … → "" typing pauses 300ms → fires with "hello".
Consumers watch `useQuery({ queryKey: ["filters", debounced] })` — one request per pause.

**Traps:** forgetting cleanup (= fires per keystroke anyway), non-latest closure → deps `[value]`,
timer leaks on unmount → all covered by the cleanup return.

---

## Q2. Race-safe fetch hook **without** React Query

```tsx
function useQueryish<T>(url: string) {
  const [state, setState] = useState<{ data?: T; error?: Error; loading: boolean }>({ loading: true });
  useEffect(() => {
    const ctrl = new AbortController();
    let cancelled = false;
    setState((s) => ({ ...s, loading: true }));
    fetch(url, { signal: ctrl.signal, cache: "no-store" })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((data) => !cancelled && setState({ data, loading: false }))
      .catch((e) => { if (e.name !== "AbortError" && !cancelled) setState({ error: e, loading: false }); });
    return () => { cancelled = true; ctrl.abort(); };
  }, [url]);
  return state;
}
```

**Dry run:** rapid route change /1 → /2: effect#1 aborted at fetch level; late resolve is also
blocked by `cancelled`. **Then say:** "In the project we don't hand-roll this — React Query
supplies it per queryKey; I can still write it because interviews ask the primitives."
Mention axios `CancelToken` (old) vs `AbortController` (standard).

---

## Q3. Modal component with focus management (shadcn/Radix-style skills)

```tsx
function Modal({ open, onClose, children }: { open: boolean; onClose: () => void; children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const prev = document.activeElement as HTMLElement | null;
    ref.current?.focus();                                        // move focus in
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "Tab") trapFocus(e, ref.current!);           // cycle inside
    };
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";                     // scroll lock
    return () => {                                              // restore everything
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
      prev?.focus();                                            // ← focus the trigger again
    };
  }, [open, onClose]);
  if (!open) return null;
  return createPortal(
    <div className="fixed inset-0 z-50 grid place-items-center bg-background/80" onClick={onClose}>
      <div role="dialog" aria-modal="true" ref={ref} tabIndex={-1}
           className="rounded-lg bg-card p-4 shadow-lg" onClick={(e) => e.stopPropagation()}>
        {children}
      </div>
    </div>,
    document.body
  );
}
```

**Dry run:** open → focus moves into panel; Tab cycles (trapFocus wraps at first/last focusable);
ESC → onClose → cleanup runs → focus back on the button that opened. Overlay click closes,
child click doesn't (stopPropagation).
**Say:** "In the project, shadcn `Dialog` gives us exactly this — I can list the parts it is
responsible for."

---

## Q4. `CommandPalette` filter (our real widget) — computed filtering

```tsx
const [q, setQ] = useDebouncedState("", 120);
const results = useMemo(
  () => COMMANDS.filter((c) => c.label.toLowerCase().includes(q.toLowerCase())).slice(0, 8),
  [q]
);
useEffect(() => {
  const onKey = (e: KeyboardEvent) => {
    if (e.key === "k" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); setPaletteOpen(true); }
  };
  window.addEventListener("keydown", onKey);
  return () => window.removeEventListener("keydown", onKey);
}, [setPaletteOpen]);
```

**Interviewable pieces:** global hotkey with cleanup, debounced filter, `useMemo` for a stable
list, slice for bounded render, arrow-key navigation with `aria-activedescendant`.

---

## Q5. Countdown / polling timer that doesn't leak

```tsx
function useInterval(cb: () => void, ms: number | null) {
  const ref = useRef(cb);
  ref.current = cb;                        // latest-callback mirror
  useEffect(() => {
    if (ms == null) return;
    const id = setInterval(() => ref.current(), ms);
    return () => clearInterval(id);
  }, [ms]);                                // effect re-runs only when ms changes
}
```

**Dry run:** parent re-renders every tick do NOT recreate the interval (deps `[ms]`) — no jitter,
no leak. Classic Dan Abramov hook; explain the ref-mirror for "stale closure".
**Project tie-in:** refetch dashboards with `refetchInterval` option instead of hand-rolling
when React Query is already there.

---

## Q6. Mirror React Query basics (they WILL ask you to write these)

```tsx
// list with slice+filter
const { data: rows, isLoading } = useQuery({
  queryKey: ["transactions", page, { q: debouncedQ, siteId }],
  queryFn: () => api<PageDto>(`/api/v1/transactions?page=${page}&q=${encodeURIComponent(debouncedQ)}&siteId=${siteId}`),
  keepPreviousData: true,           // ← non-blocking pagination, no flash
});
// mutation with invalidation
const qc = useQueryClient();
const resolve = useMutation({
  mutationFn: (id: string) => api(`/api/v1/reviews/${id}/resolve`, { method: "POST" }),
  onSuccess: (_d, id) => {
    qc.invalidateQueries({ queryKey: ["transactions"] });
    qc.invalidateQueries({ queryKey: ["transaction", id] });
  },
});
```

**Say:** "I key by primitives, keep fetch params encoded, and read invalidation points from the
backend's write paths." Optimistic variant: `onMutate` (snapshot+set) / onError (rollback) /
onSettled (invalidate).

---

## Q7. Infinite scroll (bounded, deduped)

```tsx
const anchorRef = useRef<HTMLDivElement>(null);
const [seenPages, setPages] = useState<string[]>([]);      // or useInfiniteQuery
useEffect(() => {
  const io = new IntersectionObserver((entries) => {
    if (entries[0].isIntersecting && hasNext && !isFetching) fetchNext();
  }, { rootMargin: "400px" });
  if (anchorRef.current) io.observe(anchorRef.current);
  return () => io.disconnect();
}, [hasNext, isFetching, fetchNext]);
<div ref={anchorRef}>{hasNext && <Skeleton className="h-24 w-full" />}</div>
```

**Traps:** double-fire on intersect while loading (guard `isFetching`), unique keys by row id +,
early unobserve on full page with no next, mobile rootMargin.

---

## Q8. Controlled form with validation (login-style)

```tsx
const [state, setState] = useState({ user: "", pass: "" });
const [touched, setTouched] = useState<Record<string, boolean>>({});
const errors = { user: state.user || "Required", pass: state.pass.length < 8 || "Min 8" };
const onSubmit = async (e: FormEvent) => {
  e.preventDefault();                       // ← must say out loud
  setTouched({ user: true, pass: true });
  if (errors.user || errors.pass) return;
  setSubmitting(true);
  try { const res = await api<LoginResponse>("/api/v1/auth/login", { method: "POST", body: JSON.stringify(state) });
        setToken(res.accessToken); router.replace("/dashboard"); }
  finally { setSubmitting(false); }
};
```

**Traps:** e.preventDefault is what stops the full page reload; disable submit while pending to
prevent double POST (idempotency on the client!); touch-based error display so field doesn't
scream before the user visited it.

---

## Q9. Deduped live feed reducer (STOMP consumption side)

```tsx
type Feed = Map<string, Event>;                      // id → event
setFeed((prev) => {
  const next = new Map(prev);                        // copy (immutability!)
  next.set(ev.id, ev);                               // dedupe by id (reconnect overlap)
  const arr = [...next.values()].sort((a, b) => b.ts - a.ts);
  return new Map(arr.slice(0, 200).map((e) => [e.id, e]));   // bounded ring buffer
});
```

**Dry run:** same `id` arrives twice → set overwrites → count unchanged; the 200-row cap keeps DOM
and memory bounded. **Say:** "Same principle as the backend idempotency-key pattern."

---

## Q10. Download helper (project's own — explain it, don't rewrite it)

Point at `lib/api.ts::downloadFile`: fetch with auth → blob → invisible `<a download>` click →
parse `Content-Disposition` (incl. `filename*=UTF-8''`) → revokeObjectURL with 4s delay.
**Interview value:** shows you understand why `<a href>` doesn't carry Authorization headers.

---

## Q11. Error boundary in 8 lines (the class you might be asked for)

```tsx
class Boundary extends React.Component<{ children: React.ReactNode }, { error?: Error }> {
  state = {} as { error?: Error };
  static getDerivedStateFromError(error: Error) { return { error }; }
  componentDidCatch(e: Error, info: React.ErrorInfo) { reportToBackend(e, info.componentStack); }
  render() { return this.state.error ? <Alert variant="destructive" ... /> : this.props.children; }
}
```

Boundary catches **render errors in children**; not effects, not events, not server handlers.

---

## Q12. Persist a Zustand slice safely (hydration-safe)

```ts
const usePrefs = create<Prefs>()(persist(
  (set) => ({ theme: "system", setTheme: (t) => set({ theme: t }) }),
  { name: "prefs", version: 1, partialize: (s) => ({ theme: s.theme }) }
));
```

**Say:** "persist only preferences, never tokens, never server data; version bump + migrate
otherwise."
