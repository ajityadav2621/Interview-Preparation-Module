# 04 — REST API Design (as used in the backend)

15 controllers in `ocrgate-web`: Auth, Transaction, Alert, Damage, Hold, Dashboard, Report,
Settings, Cameras, Org (sites), User via OrgController, Audit, Integration, Model, Ref
(reference data), VideoJob, Live, System.

---

## 1. The response envelope — one contract for every endpoint

`common/ApiResponse.java` + `ApiError.java` + `ApiException.java`:

```json
// success
{ "data": { ... } }
// failure
{ "error": { "message": "transactionUuid is missing or not a UUID", "status": 400 } }
```

- Every controller returns `ApiResponse.ok(payload)`; never a raw map.
- **Why an envelope instead of raw payloads** (interview push-back to be ready for): a stable
  error channel means the frontend can unwrap with one line (`body?.data as T`,
  `body?.error?.message`) — that's literally what `frontend/lib/api.ts` does. Returns/responses
  are a versioning point: adding fields never breaks older clients; the envelope shape is the
  only coupled part.

---

## 2. `ApiExceptionHandler` — `@RestControllerAdvice`

- `@ExceptionHandler(ApiException.class)` → maps business exceptions to their `status`.
- `@ExceptionHandler(Exception.class)` → generic 500 (`Internal error`) without leaking stack
  traces to the wire (logs full stack server-side).
- Client never sees a Hibernate/Lombok quirk — only the envelope.
- Talking point: "One global handler = every 4xx/5xx looks the same on the wire; the frontend
  logic never branches by endpoint."

---

## 3. Versioning & endpoint conventions

- All under `/api/v1/...` — URL versioning (biggest-bang version change guaranteed).
- Collections use **query params** for filters/paging (`?page=0&q=abc&siteId=1`), never POST
  casts; that keeps GET caches/dedupes work for the frontend React Query keys.
- IDs are database keys (`/api/v1/transactions/{uuid}` for ingest identity, `/api/v1/containers
  /{no}` for the unique container number).
- Status codes: `200` for reads/updates, `201` where created, `204` where no content, `400` for
  validation (from `ApiException.badRequest`), `401/403` from the security chain, `404` from
  `orElseThrow` in repos.

---

## 4. The multipart + download problem (stick out — real numbers)

- **Upload**: video evidence clips up to ~900 MB — `spring.servlet.multipart.max-file-size:
  900MB` (must match nginx `client_max_body_size 900m`); streamed through the backend to the
  AI service (`AiHttpClient`), not spooled twice.
- **Download**: exports/receipts (`ExportService`, `PdfReceiptService`) stream with
  `Content-Disposition` (the frontend parses it — see 07 in the Frontend module).
- **Evidence images**: served from `/api/v1/evidence/**` by the backend; both containers mount
  the SAME host dir (`OCRGT_DATA_DIR/evidence`) so DB-stored paths resolve (see 10/11 — file
  paths vs file servers trade-offs).

---

## 5. DTO/entity separation

- Repositories speak entities; controllers receive `TransactionMessage` (ingest schema) or DTO
  shapes and respond with flattened view classes.
- Missing fields never NPE a persist: `IngestService` deliberately maps malformed values to safe
  enums (`direction null → IN`, `Side.valueOf failure → REAR`, confidence thresholds →
  statusOf()) — "never fail an ingest over a malformed direction" is literally a code comment
  that interviewers love.
- Validation entry: schema version check (`msg.isKnownSchema()`), UUID parse, envelope sanity —
  fail fast with 400-rich messages.

---

## 6. Idempotency & blocking semantics at the API layer

- Ingest double-delivery: return `false` when UUID already present → HTTP layer maps to `200`
  with `data.duplicate` (not an error — same behavior as an ingest range re-play).
- Blocking/lockout errors from auth failures return 401/429 (5-attempt lock = brute-force
  guard; say "we chose a fixed window lock instead of exponential backoff because the operator
  UI is human-driven").
- Audit: `AuditService` writes `audit_logs` for admin actions — API layer is the audit boundary
  (services never skip it because they all route through controllers).

---

## 7. REST rapid-fire

| Q | A |
|---|---|
| REST Richardson maturity? | Level 2: resources + verbs + status codes; no HATEOAS needed for a UI-driven appliance |
| PUT vs PATCH? | PUT replaces the full resource; PATCH partial (we use PUT for simple edit forms) |
| Why version in path not header? | Debuggability (see version in access logs), cache co-process friendliness, appliance ops |
| Type-safe many-to-one? | `@RequestParam` typed/validated in Spring; enums from `common/Enums` convert + default |
| How to expose pagination metadata? | `data: { rows: [...], total, page, size }` inside the envelope; UI builds page keys from total |
| CORS: why `*` pattern with credentials? | Only in a single-tenant appliance behind TLS. In multi-origin SaaS it would require an explicit origin allow-list — say both halves. |
| HEAD/OPTIONS? | OPTIONS handled by the CORS processor; preflight only for non-simple requests |
| What never goes in the URL? | Tokens, per-user secrets, PII — audit + browser history + referrer leakage |
