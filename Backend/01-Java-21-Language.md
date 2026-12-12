# 01 — Java 21 Language Features (as used in the backend)

The project compiles with `--release 21` and runs on Temurin 21. Recite features in the
"used in my project" framing, not as a syntax tour.

---

## 1. Records — used for DTOs/messages

```java
public record TokenPair(String accessToken, long expiresIn, PrincipalUser user, String refreshJti) {}
```

- Immutable tuple with auto-generated constructor, accessors (`accessToken()` no `get`),
  `equals`/`hashCode`/`toString`.
- Where we use them: auth results (`LoginResult`, `TokenPair` in `AuthService`), message payload
  classes in `TransactionMessage`, check-digit results in `Iso6346.check()`.
- **Rules:** records can't extend a class (they already extend `Record`), can implement
  interfaces, can declare static/final compact fields; perfect for value carriers.
- Interview point: records + Jackson work for deserialization as long as field names match
  (constructor auto-binding); with optional JSON fields Jackson calls a compact canonical ctor.

---

## 2. Sealed classes / interfaces (know the why)

```java
public sealed interface Event permits TransactionEvent, AlertEvent {}
```

- Compiler-checked hierarchy: exhaustive `switch` over the permitted subtypes without `default`.
- Talking point: "When I need a closed domain state machine (transaction status transitions), a
  sealed hierarchy + exhaustive switch gives compile-time safety where we'd otherwise rely on
  enum tricks."

---

## 3. Pattern matching for switch / instanceof (16/21 incremental)

```java
// Java 21 pattern matching: value flows into the branch variable, typed, no cast
if (obj instanceof MapRecord<String, Object, Object> rec && rec.toMap() != null) { ... }
switch (severity) {
  case CRITICAL -> { alert.setSeverity("CRITICAL"); }
  default -> { alert.setSeverity("LOW"); }
}
```

- "Type, null and condition checked in one expression" — replaces the old
  `instanceof + explicit cast` two-step.

---

## 4. Text blocks, var, switch expressions, streams

- **Text blocks** (`"""`) for SQL/XML snippets in tests.
- **`var`** for long generic types (`var records = redis.opsForStream().read(...)`).
- **Switch expressions** with `->` / `yield` — expression context, no fall-through.
- **Streams**: `.toList()` (Java 16+, gives immutable list), `Collectors.toMap` merge functions
  for duplicate keys, `groupingBy` for reports.

---

## 5. Virtual threads (Java 21) — say it with a caveat you can defend

- Project runs on Spring Boot **3.4.5** which supports `spring.threads.virtual.enabled=true`;
  we didn't flip it on — the appliance backend is mostly I/O-light per request except uploads,
  and correctness first: our benchmarks didn't show blocking issues with the existing pool sizing.
- If asked "why not": "Alpine JRE 21 + MaxRAMPercentage sizing; virtual thread pinning reports
  for `synchronized` blocks hadn't been reviewed, so enabling it is on the improvement list —
  same discipline as enabling an unused cache."
- Know the concept cold: vthreads are cheap, they park instead of blocking OS threads, good for
  1:1-request concurrency; pinning happens when a thread holds a carrier monitor (e.g.,
  `synchronized`) during I/O.

---

## 6. Java 21 rapid-fire

| Question | One-liner |
|---|---|
| String vs text block? | Literal multiline, no escapes for quotes/newlines |
| Records vs Lombok? | Language-level, shallowly immutable, no annotation processor needed |
| Sealed permits? | Compile-time restricted class extension list |
| Virtual threads? | User-space threads scheduled onto carrier threads; JVM parks on blocking I/O |
| Structured concurrency | ScopedValue + task scopes (preview) — model parallel tasks as one unit of work |
| ZGC/G1 on 21? | G1 default; Appliance runs default GC (see 12 — we'd tune with -Xmx on fixed 16 GB host) |
| Pattern matching pros? | Fewer casts, exhaustive safety, cleaner `equals` / dispatch |
| Why `release 21` not source/target? | Compiler-level API/bytecode alignment: you cannot accidentally call APIs newer than the floor, and the JVM behavior matches |

---

## 7. Stream API bits interviewers drill

- `.toList()` vs `collect(toList())` — former = immutable, Java 16+; the latter may return
  mutable collections.
- `groupingBy` with downstream `mapping`/`counting` for report pages (we implement dashboard
  aggregates in SQL though — better there).
- `Collectors.toMap` throws on `null` values (it can't `merge` into a present key with null) →
  we skip `toMap` when null values are possible.
- Parallel streams nothing free: fork/join common pool shares global threads; we don't use for
  request-time work.

---

## 8. Concurrency primitives the backend actually touches

- `@Scheduled(fixedDelay=5000)` — Spring wraps with a `ScheduledTaskRegistrar` (its own thread
  pool) — the poll() runs on that thread, no shared state except `volatile boolean groupReady`.
- `volatile` vs synchronized — for safe publication of a boolean flag we saw in the stream
  consumer; synchronized needed only when read-modify-write must be atomic.
- `CompletableFuture` — controller-side parallel fan-out (video jobs): mention as the tool we'd
  reach for, they know the semantics (thenApply vs thenCompose for flatMap-like chains).

---

## 9. Dry run tidbit (say it if asked to explain records by writing one)

```java
record Money(long paise) { Money add(Money o) { return new Money(paise + o.paise); } }
var m = new Money(100_50).add(new Money(20));    // 100.50 + 0.20 = "10,070" paise
System.out.println(m);                            // Money[paise=10070]   ← auto toString
System.out.println(m.equals(new Money(10070)));   // true                 ← value equality
```
Two behaviors in three lines: value equality + readable auto-output. That's the whole pitch.
