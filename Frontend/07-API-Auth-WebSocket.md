# 07 — API Layer, Auth Tokens, and the Realtime WebSocket

This is where frontend meets backend — questions here come straight from our architecture
(`lib/api.ts`, `lib/auth.ts`, STOMP live pages). Learn it well; it's resume-level material.

---

## 1. `api<T>()` — the one fetch everyone must use

```
No business fetch bypasses this module.
```

Shape:

```tsx
export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await rawFetch(path, init);          // adds Authorization: Bearer <memory-token>
  const body = await res.json().catch(() => null);
  if (!res.ok) {
    const message = body?.error?.message ?? `Request failed (${res.status})`;
    if (res.status === 401) {
      const refreshed = await tryRefresh();        // silent refresh via httpOnly cookie
      if (refreshed) return api<T>(path, init);    // replay ONCE with the new token
    }
    throw new Error(message);
  }
  return body?.data as T;
}
```

Design decisions each spot in an interview:

1. **Response envelope convention** `{"data", "error"}` (backend contract) — the wrapper unwraps
   `data` for callers; errors normalised to JS `Error(message)` so React Query's error state is
   uniform.
2. **`fetch(path, { ...init, cache: "no-store" })`** — we told Next/router not to layer caching
   on top of our own React Query cache; otherwise a server/router cache would hand back the same
   body for two "different" cache entries (double sources of truth — same disease as caching an
   aggregate on top of a Redis key without invalidation).
3. **`Headers` built fresh** per call so `init` can't leak/override Authorization.
4. **401 = token problem, not user problem** — the layer knows how to fix it; callers don't.

---

## 2. Token storage model — strong interview answer

| Choice | XSS risk | CSRF risk | Practical pain | Our call |
|---|---|---|---|---|
| localStorage | ✗ (stealable by any script) | ✓ | — | **No** |
| Access in cookie (JS-readable) | ✗ | ✗ | — | No |
| **Access in memory only** | ✓ | n/a | lost on reload | **Yes** |
| **Refresh in httpOnly, SameSite cookie** | ✓ | mitigated by SameSite + same-origin rewrites | needs same-origin proxy | **Yes** |

Consequence to narrate: "Refresh means POST `/auth/refresh` with the cookie; it can live ONLY
under our own origin, which is why the Next proxy (`/api/*` rewrites) exists." Then: on hard
reload we still have the cookie; `useAuthRedirect`/`api` call refresh once and continue.

### Refresh-and-replay details to quote

- Exactly **one** refresh attempt per 401 (no infinite loop: refreshed=false ends the story).
- Refresh **another** request arrives 401 during the first refresh → naive versions fire N
  parallel refreshes; production fix = **single-flight refresh** (cache the in-flight promise;
  all 401-awaiters await the same resolution). Say it: "we'd add a shared promise for
  concurrent 401s."
- `setToken(null)` on refresh failure → redirect to login (`useAuthRedirect` does routing).

---

## 3. Blob downloads (evidence images / exports) — the heap of subtle bits

Three real utilities — be able to explain each:

1. **`apiBlob(path)`** for evidence images: `<img src>` cannot carry `Authorization` headers,
   so we `fetch` → `res.blob()` → `URL.createObjectURL` → `<img src=blob:...>`;
   revoke with `URL.revokeObjectURL` on unmount (otherwise page memory/time — memory leak).
2. **`downloadFile(path, fallbackName)`** for authenticated exports:
   - same fetch→blob playbook, but hands the blob to an invisible `<a download>` created via
     `document.createElement("a")`, appended, `click()`, removed, and the object URL revoked
     after a timeout (4 s) so the browser's download dialog still owns it.
   - **`Content-Disposition` parsing** with a regex that supports `filename*=UTF-8''...` and
     plain `filename="..."` — name the file server-side-suggested or fall back.
   - Talking point: `window.location.href = url` or `<a href>` can't set headers → 403; that's
     WHY the blob step exists.
3. **Queue the attention-to-detail story**: revoking immediately after `click()` breaks Safari/
   Chrome — the snapshot isn't owned by the download yet; the timeout is the practical fix.

---

## 4. Stale-token race on load — `useAuthRedirect`

Real flow in `lib/auth.ts`:

1. `useAuthRedirect()` runs on shell mount — renders a fullscreen loader until `checked`.
2. Calls `/auth/me` with the memory token (`cache: 'no-store'`).
3. OK → land on the page; `isPublic && redirect to /dashboard` (login → dashboard if already authed).
4. 401 → try `refresh` once → OK → set token, continue; not OK → `router.replace("/login")`.
5. **`let cancelled = false` + `useEffect` cleanup** → async result doesn't apply after unmount
   (02 §1 race pattern). Interview gold: "we handle abort semantics same as the backend's
   deduplication — the late responder is dropped, not merged."

---

## 5. Realtime: STOMP over SockJS (live pages)

- **STOMP** = small text protocol over WebSocket providing pub/sub semantics (subscribe,
  publish, ack) instead of raw frame parsing. **SockJS** = fallback transports when corporate
  proxies block raw `ws://` (websocket → xhr-streaming...) — same-origin friendly.
- Client (`@stomp/stompjs`):
  - `client.configure({ brokerURL, connectHeaders, onConnect, onWebSocketClose, ... })`
  - In `onConnect`: `client.subscribe("/topic/alerts.{siteId}", (msg) => onMessage(JSON.parse(msg.body)))`
  - Auto-close handling → **exponential backoff reconnect** wrapper (with full restart, not stop)
  - Publish for UI commands if needed.
- Why not SSE: STOMP gives *subscription routing* + ack + re-publish semantics that the backend
  (Spring `@MessageMapping`/`@SendTo`) pushes natively. Why not plain WebSocket: protocol,
  heartbeat, URL routing, and pooled client code are already solved.
- Message handling in the live feed:
  - **Dedupe by event id** (idempotency on the consumption side: same alert ID may arrive after
    reconnect overlap) — update-into-map by key instead of `append`.
  - Trim the rendered ring buffer (keep last N=200 rows) to bound memory + DOM size.
  - Update zustand badges (unread count) and `queryClient.invalidateQueries` for list endpoints —
    push updates the *store*, components stay dumb.

**One-line story for interviews:** "Backend pushes via Spring STOMP topics; frontend keeps a
reconnecting client that dedupes by id, keeps a bounded ring buffer in store, and lets React
Query invalidate what's cached."

---

## 6. Camera streams — `MjpegStream.tsx`

- MJPEG (multi-part JPEG over HTTP) from the camera service rendered in `<img>`. `<img>` avoids
  WebRTC/WebSocket video stack for low-cost one-way feeds at low fps.
- Same auth problem as images: if the camera endpoint requires Authorization, a blob pipeline or
  a token-in-query from an approved, short-lived, single-use URL is used (never long-lived
  query-string tokens).

---

## 7. Q&A

**Q: Why not interceptors on axios instead?** The wrapper hides the fetch mechanics behind one
generic, typed call — same effect without a new dependency; errors flow as promises either way.

**Q: What happens when refresh itself 401s?** Refresh uses the cookie only; 401/except → clear
memory token, route to login — no loop.

**Q: How do you test a 401-replay client?** MSW/`vi.mock` global fetch: first call 401, refresh
endpoint 200 with a new token, assert second identical request got the new bearer → matches
"original replayed intact".

**Q: STOMP keep-alive?** Heartbeats configured in connect headers; missed heartbeats →
disconnected callback → backoff restart loop.

**Q: Where does state for live messages live?** zustand slices for counters/store caches +
React Query invalidation for lists — never the raw WebSocket hook state (that's the render
source antipattern).
