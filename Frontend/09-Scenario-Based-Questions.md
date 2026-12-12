# 09 — Scenario-Based Frontend Questions (debug & production stories)

Format matches our other folders: **Problem → Diagnosis → Fix → What I'd say in the interview.**

---

## S1. Theme flash on reload (FOUC) — flash of wrong theme

- **Problem:** user picks dark; reload shows white → dark after JS loads (flicker).
- **Diagnosis:** `data-theme` attribute is applied **after hydration** (in an effect); HTML paints
  first. Classic "CSS is applied before JS" artifact.
- **Fix:** tiny inline script in `layout.tsx` inside `<head>` that reads the stored preference and
  writes `document.documentElement.dataset.theme` **before first paint**; Tailwind's dark
  strategy reads the attribute, so colors match instantly. Server-render no theme classes; the
  attribute is runtime.
- **Say:** "Theme decided before first paint by deferring to a blocking init script — same idea
  as our backend reading config before serving."

---

## S2. Hydration mismatch warnings after deploying a language toggle

- **Problem:** `<time>{new Date(ts).toLocaleDateString()}</time>` renders differently on server
  vs client → React 18 resets the subtree (perf hit + SSR console errors in dev).
- **Diagnosis:** hydration must be **deterministic** — locale/timezone/Date.now()/random are
  environment-dependent values used during render.
- **Fix:** pass a pre-formatted string from data layer (backend ISO → format inside effect, or
  fixed locale in a util), or defer to `useEffect` + render placeholder during SSR; a `key`-based
  remount is NOT a solution (loses state). Peeking features behind `mounted` state needs a
  reason — we prefer deterministic formatting in `lib/format.ts`.

---

## S3. Typing in the table search re-renders every row

- **Problem:** 1,000-row table, each keystroke re-renders all rows (~500ms).
- **Diagnosis:** parent re-render → children re-render by default; inline handlers break memo
  props anyway (`onClick={() => go(id)}` new identity each render).
- **Fix stack (in interview order):**
  1. debounce the query value (Q1) — most value, least code;
  2. `React.memo(Row)` + stable row callbacks (`useCallback` in parent),
  3. extract row to a component so React can skip rendering unchanged props,
  4. if still slow on device → virtualization OR server-side pagination with `keepPreviousData`
     (our actual pattern is server pagination, don't hand-render 1,000 rows).
- **Say:** "We fixed it at the data layer first — pagination + debounce — then cell rendering."

---

## S4. Stale data after a mutation

- **Problem:** user approves a review; the list still shows "pending" until manual reload.
- **Diagnosis:** client cache didn't know the server changed; nothing invalidated `["transactions"]`.
- **Fix:** invalidate after success (`queryClient.invalidateQueries`), scoped to affected keys —
  not `invalidateQueries()` blanket (refetch storm). Where two caches hold the same fact
  (badge + list), invalidate both or use one source (live badge from zustand, list from query).
- **Say:** "Invalidation is our single write-through rule — exactly one place per edit flow."

---

## S5. Duplicate subscriptions after navigating away and back (live page)

- **Problem:** navigating /live → /alerts → /live double-applies each message.
- **Diagnosis:** STOMP subscription created in `useEffect` **without unsubscribe cleanup** →
  first subscription survives; component unmount didn't tear the socket layer down.
- **Fix:** `return () => sub.unsubscribe();` and the socket client is a module/singleton with
  ref-counting, or a per-page client with full disconnect in cleanup. Then dedupe messages by id
  (belt) + enforce single handler in store (braces).
- **Say:** "Cleanup discipline for external systems is the first thing I audit in a live screen."

---

## S6. The 401-refresh loop (every candidate gets this)

- **Problem:** `/auth/refresh` also returns 401 → app calls refresh from refresh → infinite.
- **Diagnosis:** the replay path treats ANY 401 (including from the refresh endpoint itself) as
  "try again".
- **Fix:** refresh call bypasses the retry wrapper; on its failure `setToken(null)` and route to
  login. Single-flight refresh promise shared by concurrent 401s. Cap replay at one (07 §2).
- **Say:** "Refresh escalation is solved the same way we disable recursion in backend retry
  policies: classify the call, don't let the retrier catch itself."

---

## S7. Memory grows on the evidence gallery page

- **Problem:** 100+ images in a dialog; browser tab memory climbs; devtools shows detached nodes.
- **Diagnosis:** `URL.createObjectURL` handles never revoked; blobs live until GC can free them
  (document dependency), and listeners in dialogs aren't unbound.
- **Fix:** create blob URLs per open lifecycle; revoke on unmount/dialog close and on each row
  change; passive listeners freed in cleanup. Our `downloadFile` revokes with a delay because an
  instant revoke races the browser's download handoff — new to most reviewers.
- **Say:** "Blob URLs are a raw resource like a JDBC connection — acquire, use, close."

---

## S8. The bundle is 1.2 MB gzipped

- **Fix ladder:** analyze with `next build` stats → lazy-load heavy widgets (`next/dynamic` for
  chart/qr/monaco-like libs) → verify `next/font` instead of remote font pack; check icons are
  name-imports not barrel-imports; ensure only one chart lib; util splitting beyond modals.
- **Say:** "Bundle hygiene is a build step we own — the same way we run dependency audits on the
  backend."

---

## S9. Handling "waiting on a 3-second backend" in the UI

- **Fix narrative (in the order the project does it):** skeleton in place of content rows
  (perceived speed) → React Query cache hit on revisit (`gcTime`) → `keepPreviousData` for
  filters → optimistic updates where domain-safe (toggles, status chips) → explicit "stale"
  banner when the client refuses to guess (money-like fields). Show the ERROR state too: React
  Query error + our api envelope message.
- **Say:** "Every load state has a designed UI; we don't blank a full screen for a spinner."

---

## S10. Two clicks on "Submit" create two records

- **Diagnosis:** no client-side guard; double-submit possible on slow networks.
- **Fix (client):** disable while pending (`isPending` from React Query mutation) + debounce
  click if danger of double-tap. **Say the collaboration line:** "and the backend still
  enforces idempotency keys — the frontend guard is UX, not correctness." That sentence makes the
  architecture interviewers nod.

---

## S11. WebSockets die behind the corporate proxy

- **Diagnosis:** plain `ws://` blocked/nonpersistent.
- **Fix:** SockJS fallback transports or HTTP long-poll fallback; heartbeats tuned; on close →
  exponential backoff + full `client.reconnect`. Backend (Spring) treats clients as ephemeral and
  resends last-N state on reconnect via a `since` cursor parameter.
- **Say:** "Realtime needs the same durability thinking as messaging: redelivery, dedupe by id,
  bounded buffers."

---

## S12. Features hidden behind the licence flag must also hide nav

- **Fix:** `LicenceGate` wraps menu items AND routes: nav item rendered conditional on the
  feature licence + `AdminGate` for admin-only entries; route still guarded at API layer (the
  client hide is UX; the server authorization is correctness — say that!).
- **Say:** "Client gates are hints, never trust boundaries."

---

## S13. "Token expired right after submit" UX story

- **Narrative:** user fills a long form; token dies silently in the background; we refresh
  transparently on 401 via the `api()` wrapper replay → user sees nothing; if refresh fails,
  we keep form state in zustand and route to login, then restore the draft after re-login. The
  point isn't the mechanism, it's the "session survives user work" outcome.

---

## S14. The diagnosis ladder (memorize for live debugging interviews)

1. Reproduce in dev with React DevTools profiler — find the *actual* re-render source.
2. Network tab: duplicated requests? waterfall? cache policy?
3. Elements tab: hydration mismatch? attribute state (data-theme, data-state)?
4. React Query DevTools: cache entries, stale flags, orphan subscribers.
5. Bundle analyzer for size regressions.
6. Console for unhandled rejections — our `api()` throws Error with the backend message; check
   the backend envelope too.
