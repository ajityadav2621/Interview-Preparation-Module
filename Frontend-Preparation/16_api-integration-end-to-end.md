# 16 — API Integration End-to-End

> A frontend is only as reliable as its contract with the backend. "Calling an API" is not one step — it is a chain of decisions about HTTP semantics, authentication, caching, cancellation, retries, error shape, optimistic UI and observability. This note walks the whole chain and gives you the mental model to answer both coding and architecture rounds.

**Companion notes:** [06 — State & data fetching](06_state-and-data-fetching.md) · [15 — Async & promises](15_async-javascript-promises.md) · [17 — React deep dive](17_react-deep-dive-data-flow.md)

---

## 1. The end-to-end mental model

```mermaid
flowchart TB
  UI["Component / screen"] --> HOOK["Hook or query layer<br/>useOrders(), useMutation()"]
  HOOK --> CACHE["Server-state cache<br/>key, staleTime, retry, dedupe"]
  CACHE --> CLIENT["API client<br/>base URL, auth, headers, timeout"]
  CLIENT --> FETCH["fetch / generated client"]
  FETCH --> BROWSER["Browser HTTP stack<br/>cache, cookies, CORS"]
  BROWSER --> NET["Network<br/>DNS, TLS, HTTP/2 or /3"]
  NET --> API["Backend / BFF / gateway"]
  API --> DB["Database, queue, services"]
  DB --> API
  API --> NET
  NET --> BROWSER
  BROWSER --> FETCH
  FETCH --> PARSE["Parse + validate<br/>JSON, schema, errors"]
  PARSE --> CACHE
  CACHE --> STATE["Loading / error / empty / success"]
  STATE --> UI
```

Every box is a place where production bugs happen. The senior skill is knowing **which box owns which concern**:

| Concern | Owner |
|---|---|
| URL shape, status codes, idempotency | Backend contract |
| Auth token storage and refresh | Auth layer |
| CORS, cookies, HTTP cache | Browser + server headers |
| Retries, dedupe, stale data | Query cache |
| Loading/error/empty UI | Component |
| Business validation messages | API error contract + form layer |

---

## 2. HTTP essentials you must be fluent in

### Methods

| Method | Safe | Idempotent | Typical use |
|---|---|---|---|
| `GET` | Yes | Yes | Read a resource |
| `HEAD` | Yes | Yes | Metadata only |
| `POST` | No | No (unless idempotency key) | Create, action, search |
| `PUT` | No | Yes | Full replace |
| `PATCH` | No | Not guaranteed | Partial update |
| `DELETE` | No | Yes | Remove |

**Safe** means no intended state change. **Idempotent** means repeating the same request has the same effect. This matters for retries: a retried `POST /orders` can create two orders unless the server accepts an `Idempotency-Key`.

### Status codes that change UI behaviour

| Code | Meaning | Frontend action |
|---|---|---|
| 200 / 201 / 204 | Success / created / no body | Render or invalidate |
| 301 / 302 / 304 | Redirect / not modified | Follow or use cache |
| 400 | Malformed request | Bug or invalid client payload |
| 401 | Not authenticated | Refresh once, then login |
| 403 | Authenticated but forbidden | Show permission message, do not retry |
| 404 | Not found | Empty state, not a crash |
| 409 | Conflict / stale version | Explain, refetch, retry carefully |
| 422 | Validation failed | Attach field errors |
| 429 | Rate limited | Honour `Retry-After`, back off |
| 500 / 502 / 503 / 504 | Server / gateway failure | Retry with backoff, degrade gracefully |

**Do not treat all non-2xx as "something went wrong".** The status code is product behaviour: 401, 403, 404, 409 and 422 need different screens.

### Headers worth knowing

```http
Content-Type: application/json
Accept: application/json
Authorization: Bearer <access-token>
Cookie: session=...
X-Request-ID: 7f3c...
Idempotency-Key: 3b9a...
If-None-Match: "etag-value"
Cache-Control: no-store
```

- `Content-Type` describes the body you send.
- `Accept` describes what you can parse.
- `Authorization` is not cached by browsers the way cookies are; the app must attach it.
- `X-Request-ID` lets frontend logs and backend traces meet.
- `Idempotency-Key` makes a create/action safe to retry.
- `If-None-Match` enables conditional requests and 304 responses.

---

## 3. The request lifecycle in detail

```mermaid
sequenceDiagram
  autonumber
  participant U as User
  participant C as Component
  participant Q as Query cache
  participant A as API client
  participant B as Browser
  participant S as Server

  U->>C: opens Orders screen
  C->>Q: useQuery(orders, page)
  alt fresh cache
    Q-->>C: cached data, no request
  else missing or stale
    Q->>A: queryFn(signal)
    A->>A: attach auth, request id, timeout
    A->>B: fetch(url, signal)
    B->>S: GET /api/orders?page=1
    S-->>B: 200 JSON + ETag
    B-->>A: Response
    A->>A: check ok, parse, validate
    A-->>Q: typed data
    Q-->>C: success state
    C-->>U: render rows
  end
```

If the response is slow, the component should already be showing a skeleton. If it fails, the cache keeps the previous data and exposes an error. If the user navigates away, the signal aborts the request. If the same query is requested twice, the cache deduplicates it.

---

## 4. `fetch` without illusions

```ts
const response = await fetch("/api/orders", {
  method: "GET",
  headers: { Accept: "application/json" },
  credentials: "include",          // send cookies cross-origin
  signal: controller.signal,
  cache: "no-store",               // or default / reload / no-cache
});

if (!response.ok) {
  throw await toApiError(response);
}

const data = await response.json();
```

Facts that interviewers expect:

- `fetch` **resolves for HTTP errors** (404, 500). Only network failures, CORS failures and aborts reject.
- The body can be read **once**. `response.json()` consumes the stream; clone first if you need two reads.
- `response.ok` is `status >= 200 && status < 300`.
- `response.status === 0` usually means a network/CORS failure with an opaque response.
- `credentials: "include"` is required for cross-origin cookies; it also requires the server to allow credentials explicitly.
- `mode: "no-cors"` gives an opaque response you cannot read. It is not a CORS bypass.
- `keepalive: true` allows small requests to outlive the page (analytics, unload beacons).
- `AbortController` cancels the client wait; it does not guarantee the server stops work.

### Parsing responses safely

```ts
async function readJson<T>(response: Response, schema: ZodSchema<T>): Promise<T> {
  const text = await response.text();
  let json: unknown;

  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    throw new ApiError({
      kind: "parse",
      status: response.status,
      message: "The server returned an invalid response.",
    });
  }

  const parsed = schema.safeParse(json);
  if (!parsed.success) {
    throw new ApiError({
      kind: "contract",
      status: response.status,
      message: "The response did not match the expected schema.",
      cause: parsed.error,
    });
  }

  return parsed.data;
}
```

Types disappear at runtime. If the backend changes a field name, TypeScript will not save you at 2 a.m. — runtime validation at the boundary will.

### `fetch` vs XHR vs generated clients

| Tool | Use |
|---|---|
| `fetch` | Default; streams, AbortSignal, service workers |
| `XMLHttpRequest` | Upload progress in browsers that lack fetch upload progress |
| `axios` | Interceptors, older codebases, upload progress |
| Generated client (OpenAPI) | Contract-first teams, many endpoints, typed errors |
| tRPC | TypeScript-only full-stack, end-to-end types |
| GraphQL client | Shaped queries, normalized cache, many entity relationships |

The choice matters less than the **seam**: components should call a typed API module, not raw `fetch` scattered across the codebase.

---

## 5. Error handling as a first-class contract

Define one normalized error shape:

```ts
export type ApiErrorKind =
  | "network"
  | "timeout"
  | "cancelled"
  | "auth"
  | "forbidden"
  | "not_found"
  | "validation"
  | "conflict"
  | "rate_limit"
  | "server"
  | "parse"
  | "contract"
  | "unknown";

export class ApiError extends Error {
  kind: ApiErrorKind;
  status?: number;
  code?: string;
  fieldErrors?: Record<string, string>;
  requestId?: string;
  retryAfterMs?: number;

  constructor(input: {
    kind: ApiErrorKind;
    message: string;
    status?: number;
    code?: string;
    fieldErrors?: Record<string, string>;
    requestId?: string;
    retryAfterMs?: number;
    cause?: unknown;
  }) {
    super(input.message, { cause: input.cause });
    this.name = "ApiError";
    this.kind = input.kind;
    this.status = input.status;
    this.code = input.code;
    this.fieldErrors = input.fieldErrors;
    this.requestId = input.requestId;
    this.retryAfterMs = input.retryAfterMs;
  }
}

export async function toApiError(response: Response): Promise<ApiError> {
  const requestId = response.headers.get("x-request-id") ?? undefined;
  let body: unknown = null;

  try {
    body = await response.clone().json();
  } catch {
    // Some errors have no JSON body.
  }

  const payload = body as
    | { message?: string; code?: string; errors?: Record<string, string> }
    | null;

  const kind: ApiErrorKind =
    response.status === 401 ? "auth"
    : response.status === 403 ? "forbidden"
    : response.status === 404 ? "not_found"
    : response.status === 409 ? "conflict"
    : response.status === 422 ? "validation"
    : response.status === 429 ? "rate_limit"
    : response.status >= 500 ? "server"
    : "unknown";

  const retryAfter = response.headers.get("retry-after");
  const retryAfterMs = retryAfter ? Number(retryAfter) * 1000 : undefined;

  return new ApiError({
    kind,
    status: response.status,
    code: payload?.code,
    fieldErrors: payload?.errors,
    requestId,
    retryAfterMs,
    message: payload?.message ?? `Request failed with HTTP ${response.status}`,
  });
}
```

**Rules:**

- The backend should return a **machine-readable code** plus a human message. The UI should not parse prose.
- Include a `request_id` in every error response. Show it in the error UI ("Reference: 7f3c") so support can trace it.
- Validation errors should map to form fields, not a generic toast.
- Never show raw stack traces, SQL or internal URLs to users.
- Log the technical error; show a safe, actionable message.

---

## 6. CORS, cookies and authentication

### CORS is a browser rule, not a server security boundary

A cross-origin request is one where **scheme, host or port** differs.

- **Simple request:** `GET`/`HEAD`/`POST` with limited content types. The browser sends it and checks `Access-Control-Allow-Origin` on the response.
- **Preflight:** for `PUT`, `PATCH`, `DELETE`, custom headers or JSON content type. The browser sends `OPTIONS` first; the server must allow the method, headers and origin.
- With credentials, the server must send an exact origin and `Access-Control-Allow-Credentials: true`. Wildcard `*` is not allowed.
- Preflight results are cached with `Access-Control-Max-Age`.
- CORS protects **users** from a malicious site reading responses. It does not stop server-to-server calls or curl.

**Common false statement:** "CORS is blocking my API." The API works; the browser is refusing to expose the response because the server did not authorise the origin. Fix the server headers, or use a same-origin BFF.

### Cookies versus tokens

| Storage | XSS readable? | Sent automatically? | Best use |
|---|---|---|---|
| `HttpOnly` cookie | No | Yes, per scope | Session / refresh token |
| `Secure` cookie | No | HTTPS only | Production sessions |
| `SameSite=Lax` cookie | No | Same-site navigation | Default CSRF mitigation |
| `SameSite=Strict` | No | Same-site only | Sensitive actions |
| `localStorage` | **Yes** | No | Non-sensitive preferences |
| `sessionStorage` | **Yes** | No | Per-tab drafts |
| In-memory variable | Yes (during runtime) | No | Short-lived access token |
| IndexedDB | Yes | No | Offline data, never secrets |

**Recommended shape for many apps:**

- Refresh token in an `HttpOnly; Secure; SameSite=Lax` cookie, scoped to the refresh endpoint.
- Short-lived access token kept in memory (or not exposed at all), attached as `Authorization`.
- A BFF can hold tokens server-side and give the browser only a session cookie.

**CSRF:** cookie-auth requests are sent automatically by the browser, so a malicious site can trigger state-changing requests. Mitigate with `SameSite`, an origin check on the server, and a CSRF token for sensitive operations. `Authorization` headers are not automatically attached, which is why token auth is less CSRF-prone — but more XSS-exposed.

### Silent refresh without a refresh storm

```mermaid
sequenceDiagram
  autonumber
  participant C as API client
  participant A as Auth service
  participant R as Refresh endpoint

  C->>A: request with expired access token
  A-->>C: 401
  C->>R: POST /auth/refresh (cookie)
  alt refresh succeeds
    R-->>C: new access token
    C->>A: retry original request
    A-->>C: 200
  else refresh fails
    R-->>C: 401
    C->>C: clear session, redirect to login
  end
```

If ten requests receive 401 at once, **only one refresh call** should run. The others wait on the same promise (single-flight), then retry with the new token. Guard against infinite loops: never retry the refresh endpoint itself.

```ts
let refreshPromise: Promise<string> | null = null;

async function getFreshToken(): Promise<string> {
  refreshPromise ??= fetch("/auth/refresh", {
    method: "POST",
    credentials: "include",
  })
    .then(async (response) => {
      if (!response.ok) throw new ApiError({ kind: "auth", message: "Session expired" });
      const data = await response.json();
      return data.accessToken as string;
    })
    .finally(() => {
      refreshPromise = null;
    });

  return refreshPromise;
}
```

---

## 7. Designing the API client layer

Keep transport concerns in one place:

```ts
type RequestOptions = {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  body?: unknown;
  signal?: AbortSignal;
  headers?: Record<string, string>;
  timeoutMs?: number;
  retry?: { attempts: number; baseMs: number };
  idempotencyKey?: string;
};

export function createApiClient(config: {
  baseUrl: string;
  getToken?: () => string | null;
  onUnauthorized?: () => void;
}) {
  async function request<T>(
    path: string,
    schema: ZodSchema<T>,
    options: RequestOptions = {},
  ): Promise<T> {
    const controller = new AbortController();
    const timeout = setTimeout(
      () => controller.abort(new DOMException("Timeout", "TimeoutError")),
      options.timeoutMs ?? 15_000,
    );
    const signal = options.signal
      ? AbortSignal.any([options.signal, controller.signal])
      : controller.signal;

    const headers: Record<string, string> = {
      Accept: "application/json",
      ...options.headers,
    };
    if (options.body !== undefined) headers["Content-Type"] = "application/json";
    const token = config.getToken?.();
    if (token) headers.Authorization = `Bearer ${token}`;
    if (options.idempotencyKey) headers["Idempotency-Key"] = options.idempotencyKey;

    try {
      const response = await fetch(`${config.baseUrl}${path}`, {
        method: options.method ?? "GET",
        headers,
        body: options.body === undefined ? undefined : JSON.stringify(options.body),
        signal,
        credentials: "include",
      });

      if (response.status === 401) {
        config.onUnauthorized?.();
        throw await toApiError(response);
      }
      if (!response.ok) throw await toApiError(response);
      if (response.status === 204) return schema.parse(undefined);
      return readJson(response, schema);
    } catch (error) {
      if (error instanceof ApiError) throw error;
      if (error instanceof DOMException && error.name === "AbortError") {
        throw new ApiError({ kind: "cancelled", message: "Request cancelled" });
      }
      if (error instanceof DOMException && error.name === "TimeoutError") {
        throw new ApiError({ kind: "timeout", message: "Request timed out" });
      }
      throw new ApiError({
        kind: "network",
        message: "Network request failed.",
        cause: error,
      });
    } finally {
      clearTimeout(timeout);
    }
  }

  return {
    get: <T>(path: string, schema: ZodSchema<T>, options?: RequestOptions) =>
      request(path, schema, { ...options, method: "GET" }),
    post: <T>(path: string, body: unknown, schema: ZodSchema<T>, options?: RequestOptions) =>
      request(path, schema, { ...options, method: "POST", body }),
  };
}
```

In a real app you will also want:

- **Request ID** generation and response logging.
- **Telemetry** (status, duration, endpoint, retry count) without PII.
- **Auth refresh** inside the client with single-flight.
- **Schema validation** only in development or at trust boundaries, depending on cost.
- **Typed endpoints** grouped by domain: `api.orders.list()`, `api.orders.update()`.
- **Generated types** from OpenAPI so the contract is not hand-maintained.

**Anti-pattern:** components importing `fetch` directly and each inventing their own error handling, headers and retry rules. That is how one screen shows "Failed to fetch" while another crashes on `undefined`.

---

## 8. Server-state caching with TanStack Query

```tsx
const ordersQuery = useQuery({
  queryKey: ["orders", { status, page }],
  queryFn: ({ signal }) => api.orders.list({ status, page }, { signal }),
  staleTime: 30_000,
  gcTime: 5 * 60_000,
  placeholderData: keepPreviousData,
  retry: (failureCount, error) =>
    error instanceof ApiError &&
    ["network", "timeout", "server", "rate_limit"].includes(error.kind) &&
    failureCount < 3,
});
```

Mental model:

- The **query key** is the cache identity. Every input that changes the result belongs in the key.
- **`staleTime`** says how long data is considered fresh. Fresh data is not refetched on mount/focus.
- **`gcTime`** says how long unused cache entries survive.
- **Deduplication** happens by key: two components asking for the same key share one request.
- **Invalidation** marks queries stale and refetches active ones. Prefer targeted invalidation over clearing the whole cache.
- **Background refetch** gives stale-while-revalidate behaviour: show cached data immediately, update when fresh data arrives.
- **Cancellation**: the `signal` passed to `queryFn` is aborted when the query becomes unused.

### Query keys are an API

```ts
const keys = {
  orders: {
    all: ["orders"] as const,
    list: (filters: OrderFilters) => ["orders", "list", filters] as const,
    detail: (id: string) => ["orders", "detail", id] as const,
  },
  users: {
    all: ["users"] as const,
    detail: (id: string) => ["users", "detail", id] as const,
  },
};
```

Never build keys by string concatenation; objects and arrays are hashed deterministically, but `undefined` and default values must be normalised. A key that changes identity on every render causes an infinite refetch loop.

### When not to use a query cache

- Truly local UI state (`isOpen`, selected tab).
- Data that must always be fresh and is cheap to fetch (rare).
- Form drafts, which belong in form state.
- Secrets.

---

## 9. Loading, empty, error and stale states

Model the whole surface, not just "data or spinner":

```ts
type ScreenState<T> =
  | { kind: "loading" }
  | { kind: "error"; error: ApiError }
  | { kind: "empty" }
  | { kind: "success"; data: T; isRefreshing: boolean };
```

| State | What the user sees |
|---|---|
| First load | Skeleton that matches the final layout |
| Background refresh | Existing data + subtle progress, not a full-page spinner |
| Empty | Explanation + primary action |
| Error | What happened, what to do, retry button, request ID |
| Partial failure | The section that works stays; the failed section shows a local error |
| Offline | Cached data + offline banner, disable actions that need the network |
| Permission denied | Explain the role needed, not "error 403" |

**Suspense and error boundaries** can express this declaratively:

```tsx
<ErrorBoundary fallback={<OrdersError />}>
  <Suspense fallback={<OrdersSkeleton />}>
    <OrdersList />
  </Suspense>
</ErrorBoundary>
```

But boundaries do not catch event-handler or async errors; those still need local handling.

---

## 10. Pagination, filtering and search

### Offset pagination

`GET /orders?page=2&limit=20`

- Easy to implement and jump to page N.
- Suffers from drift when rows are inserted/deleted between pages.
- `COUNT(*)` on large tables is expensive.

### Cursor pagination

`GET /orders?after=eyJpZCI6MTIzfQ&limit=20`

- Stable under inserts.
- Efficient with an index.
- No random page access; "page 7" is not a product feature unless you keep cursors.

```tsx
const query = useInfiniteQuery({
  queryKey: ["orders", "infinite", filters],
  queryFn: ({ pageParam, signal }) =>
    api.orders.list({ ...filters, cursor: pageParam }, { signal }),
  initialPageParam: null,
  getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
});
```

**Search:**

- Debounce the input (250–400 ms).
- Put the committed query in the URL so it is shareable and survives refresh.
- Cancel or ignore stale responses.
- Keep the previous results visible while the next search loads (`placeholderData`).
- Show "no results" only after a completed search, not while typing.

**Filters:**

- Normalise defaults before building the query key.
- Reset the cursor when filters change.
- Use `URLSearchParams` and preserve unknown params when appropriate.

---

## 11. Mutations, optimism and conflicts

### Pessimistic update

```tsx
const mutation = useMutation({
  mutationFn: (input: UpdateOrder) => api.orders.update(input),
  onSuccess: (updated) => {
    queryClient.setQueryData(keys.orders.detail(updated.id), updated);
    queryClient.invalidateQueries({ queryKey: keys.orders.all });
  },
});
```

Simple, correct, but the user waits for the round trip.

### Optimistic update with rollback

```tsx
const mutation = useMutation({
  mutationFn: api.orders.update,
  onMutate: async (input) => {
    await queryClient.cancelQueries({ queryKey: keys.orders.detail(input.id) });
    const previous = queryClient.getQueryData(keys.orders.detail(input.id));
    queryClient.setQueryData(keys.orders.detail(input.id), (old) =>
      old ? { ...old, ...input } : old,
    );
    return { previous };
  },
  onError: (_error, input, context) => {
    if (context?.previous) {
      queryClient.setQueryData(keys.orders.detail(input.id), context.previous);
    }
    showError("Could not save the change. Your edit was restored.");
  },
  onSettled: (_data, _error, input) => {
    queryClient.invalidateQueries({ queryKey: keys.orders.detail(input.id) });
  },
});
```

**Conflict handling:**

- Send a version or `If-Match` ETag with updates.
- A 409/412 means someone else changed the record. Do not blindly overwrite; show the server version and let the user merge or refresh.
- For reorderable lists, send the full ordered ID list or a sequence number, not just "move item 3 up".
- Disable the submit button while the mutation is in flight, but keep the form data so the user can retry.

### Autosave

- Debounce writes.
- Serialise writes per document (or use a server version) to avoid out-of-order saves.
- Show "Saving…", "Saved", "Offline — will retry".
- On reconnect, flush the queue in order; the server must be idempotent.

---

## 12. File uploads and downloads

### Multipart upload

```ts
const form = new FormData();
form.append("file", file);
form.append("documentId", id);

await fetch("/api/documents/upload", {
  method: "POST",
  body: form,
  credentials: "include",
  signal: controller.signal,
});
```

Do **not** set `Content-Type` manually; the browser adds the multipart boundary.

### Direct-to-storage with a presigned URL

```mermaid
sequenceDiagram
  autonumber
  participant C as Client
  participant A as API
  participant S as Object storage

  C->>A: POST /uploads/presign (name, type, size)
  A-->>C: uploadUrl + fileKey
  C->>S: PUT uploadUrl (file bytes)
  S-->>C: 200
  C->>A: POST /uploads/complete (fileKey)
  A-->>C: document record
```

Benefits: the API server never handles large bodies; storage scales independently. Validate content type and size server-side, scan for malware, and never trust the client's claimed MIME type.

### Progress

`fetch` does not expose upload progress consistently. Use `XMLHttpRequest` or an upload library for a progress bar, or show an indeterminate state. For downloads, read the stream and track bytes against `Content-Length`.

---

## 13. Real-time: polling, SSE and WebSocket

| Need | Best fit | Why |
|---|---|---|
| Periodic status | Polling | Simple, cacheable, no persistent connection |
| One-way server events (tokens, notifications) | SSE | HTTP, auto-reconnect, simple text protocol |
| Two-way low latency (chat, cursors, games) | WebSocket | Full duplex, low overhead per message |
| Collaborative editing | WebSocket + CRDT | Conflict-free merging, presence |
| Background job completion | Polling or SSE | Depends on infrastructure and frequency |

### SSE

```ts
const source = new EventSource("/api/events");
source.onmessage = (event) => handle(JSON.parse(event.data));
source.onerror = () => {
  // EventSource reconnects automatically; show a reconnecting state.
};
return () => source.close();
```

`EventSource` only supports `GET` and cannot send custom headers. For authenticated streams, use `fetch` + `ReadableStream` and parse SSE yourself (note 15).

### WebSocket

- Authenticate during the handshake (cookie or short-lived ticket), not with a long-lived token in the URL.
- Implement heartbeat/ping and reconnect with exponential backoff + jitter.
- Re-authenticate on reconnect if the token expired.
- Deduplicate messages by ID; networks can deliver duplicates.
- Handle ordering per conversation/channel; do not assume global order.
- Clean up the socket on unmount and on logout.
- Do not put a WebSocket in every component; use one connection per app or per feature and fan out through a store.

---

## 14. Caching layers

```mermaid
flowchart LR
  M["Memory / query cache<br/>milliseconds to minutes"] --> SW["Service worker cache<br/>offline + asset strategy"]
  SW --> HTTP["Browser HTTP cache<br/>Cache-Control, ETag"]
  HTTP --> CDN["CDN / edge<br/>s-maxage, stale-while-revalidate"]
  CDN --> API["API / database"]
```

- **Query cache** — per session, per user. Invalidate after mutations.
- **HTTP cache** — shared by the browser; controlled by response headers. `Cache-Control: no-store` for private data; `private, max-age=...` for user-specific; `public, s-maxage=...` for CDN.
- **ETag / 304** — cheap revalidation; the browser keeps the body, the server confirms it is unchanged.
- **Service worker** — offline shell and asset caching; never cache authenticated API responses without a clear strategy.
- **CDN** — public assets and carefully selected public API responses.

**Cache invalidation is a product decision.** "Clear everything" after every mutation causes request storms; "cache forever" shows stale data. Use targeted keys and short stale times for volatile data.

---

## 15. Security at the API boundary

- **Never put secrets in frontend code.** Anything shipped to the browser is public, including `NEXT_PUBLIC_*` values.
- **Prefer `HttpOnly` cookies** for session/refresh tokens. If you must keep an access token in JS memory, keep it short-lived.
- **XSS beats token storage.** A successful XSS can call your API with the user's cookies. Sanitise HTML, avoid `dangerouslySetInnerHTML`, use a strict CSP.
- **CSRF** applies to cookie auth. Use `SameSite`, origin checks and CSRF tokens for state-changing requests.
- **CORS is not authentication.** It limits which origins can read responses in a browser; it does not stop direct HTTP clients.
- **Validate redirects** against an allowlist to prevent open redirects after login.
- **Do not log tokens, passwords, full PII or response bodies** to analytics.
- **Treat server error messages as untrusted**; render text safely, never as HTML.
- **Rate-limit and debounce** client actions, but enforce limits on the server too.
- **Use `Content-Security-Policy`** and `Trusted Types` where possible.

---

## 16. Observability for frontend API calls

Instrument the client once, not in every component:

```ts
type RequestMetric = {
  endpoint: string;
  method: string;
  status?: number;
  durationMs: number;
  retryCount: number;
  requestId?: string;
  outcome: "success" | "error" | "cancelled";
};
```

Track:

- p50/p95/p99 latency by endpoint.
- Error rate by status and error kind.
- Retry and refresh rates.
- Payload sizes (large responses hurt mobile).
- Cache hit rate (query cache and HTTP cache).
- Core Web Vitals correlation with slow APIs (a slow LCP may be a slow fetch).

Send a **request ID** from the client and log it on the server. In distributed systems, propagate `traceparent` (OpenTelemetry) so one trace shows the browser request, the gateway, the service and the database.

**Do not send PII** to analytics. Hash or redact emails, names, tokens and free-text fields.

---

## 17. Testing API integration

| Layer | Tool | What it proves |
|---|---|---|
| Unit | Vitest / Jest | Error mapping, key builders, normalisers |
| Component | Testing Library + MSW | Loading, success, empty, error, retry UI |
| Contract | Zod / OpenAPI schema tests | Backend response matches the client's assumptions |
| E2E | Playwright / Cypress | Login, pagination, mutation, refresh, offline |
| Performance | Lighthouse / RUM | Real-world latency and vitals |

Mock at the **network boundary** with MSW, not by mocking `fetch` in every test. You get realistic status codes, headers, delays and streaming.

Test the unhappy paths deliberately:

- 401 → refresh → retry once.
- Refresh fails → logout.
- 500 → retry with backoff → error UI.
- Abort → no error toast.
- Empty array → empty state.
- 422 → field errors.
- Slow response → skeleton, not layout shift.

---

## 18. Interview questions

1. **Walk me through what happens when a React screen calls an API.** — Component → hook/query → cache → API client → fetch → browser (cookies/CORS/HTTP cache) → server → response → parse/validate → cache → state → render. Mention cancellation, dedupe, retries and error mapping.
2. **Why does `fetch` not reject on 500?** — It only rejects on network errors, aborts and some CORS failures. Always check `response.ok` and map status to a typed error.
3. **How do you handle 401s across concurrent requests?** — Single-flight refresh: one refresh promise, queue the rest, retry once, then logout if refresh fails.
4. **Cookie vs localStorage for tokens?** — `HttpOnly` cookies are not readable by XSS but need CSRF protection; localStorage is readable by XSS. Prefer short-lived access tokens in memory plus a refresh cookie, or a BFF session.
5. **CORS vs CSRF?** — CORS controls which origins can read responses; CSRF abuses automatically attached cookies to perform state-changing requests. Different threats.
6. **How do you prevent stale search results?** — Debounce, abort the previous request, include the query in the cache key, ignore responses that no longer match.
7. **Optimistic update — how do you roll back?** — Snapshot the previous cache entry, apply the optimistic value, restore on error, invalidate on settle.
8. **How do you paginate a large list?** — Cursor pagination for stability, infinite query for UX, prefetch the next page near the viewport, and preserve filters in the URL.
9. **How do you upload a large file?** — Presigned URL direct to storage, multipart/resumable if needed, progress via XHR, server-side validation, abort support.
10. **SSE vs WebSocket?** — SSE is one-way over HTTP with reconnection; WebSocket is full duplex and needs its own reconnect/heartbeat/auth handling.
11. **How do you cache API data?** — Query cache with keys and invalidation; HTTP cache with `Cache-Control`/ETag; CDN for public data; service worker only with a deliberate strategy.
12. **How do you debug a slow API integration?** — Network panel (TTFB, download, payload), request ID, server trace, query cache state, retry counts, and RUM percentiles. Fix the largest contributor, not the average.
13. **How do you test error states?** — MSW handlers for 401/403/404/422/429/500, delayed and aborted responses; assert the exact UI for each.

---

## 19. Integration checklist

- [ ] Typed API module; no raw `fetch` in components.
- [ ] Runtime validation at the boundary.
- [ ] One normalized error type with status, code, field errors and request ID.
- [ ] Timeouts and `AbortSignal` on every request.
- [ ] Single-flight token refresh and a logout path.
- [ ] Query keys include every input; targeted invalidation.
- [ ] Loading, refreshing, empty, error, offline and permission states designed.
- [ ] Retries only for safe/idempotent requests, with backoff and jitter.
- [ ] Pagination and filters reflected in the URL.
- [ ] Mutations handle optimistic rollback and conflict.
- [ ] Auth tokens not stored in readable storage.
- [ ] CORS, cookies and CSRF configured deliberately.
- [ ] Request IDs and latency metrics in telemetry.
- [ ] MSW tests cover the unhappy paths.
- [ ] Contract tests or generated types keep frontend and backend aligned.

If you can defend this checklist with examples, you can carry an API-heavy frontend interview.
