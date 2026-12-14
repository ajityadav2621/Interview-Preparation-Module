# 18 — TypeScript Deep Dive for Applications

> TypeScript is not "JavaScript with types". It is a **compile-time proof system** layered over JavaScript, and it disappears at runtime. Seniors use it to make invalid states unrepresentable, keep API contracts honest, and catch integration bugs before the browser sees them — without turning the codebase into a type puzzle.

**Companion notes:** [03 — JS & TS core](03_javascript-typescript-core.md) · [14 — JavaScript deep dive](14_javascript-deep-dive.md) · [16 — API integration](16_api-integration-end-to-end.md)

---

## 1. The mental model

```mermaid
flowchart LR
  TS["TypeScript source"] --> TC["Type checker<br/>compile time only"]
  TS --> EC["Type erasure<br/>emit JavaScript"]
  TC --> ERR["Errors before runtime"]
  EC --> JS["JavaScript at runtime"]
  TC -. "no runtime validation" .-> NET["Network / localStorage / user input"]
  NET --> ZOD["Runtime schema<br/>Zod / Valibot / io-ts"]
```

Three facts that explain most confusion:

1. **Types are erased.** There is no `instanceof User` for an interface, no runtime check that a JSON object matches a type.
2. **The checker is structural.** Compatibility is based on shape, not class names (mostly).
3. **Types describe sets of values.** `A | B` is a union set; `A & B` is an intersection; `never` is the empty set; `unknown` is the set of all values.

**The professional line:** "TypeScript protects me at compile time and across refactors. Runtime schemas protect me at trust boundaries. I use both, and I do not pretend a cast is validation."

---

## 2. Inference, widening and literal types

TypeScript infers types from values and context. It **widens** literals in mutable positions:

```ts
let status = "idle";        // string (widened)
const status = "idle";      // "idle" (literal, because const cannot be reassigned)
const config = { retries: 3 }; // { retries: number }

const config = { retries: 3 } as const; // { readonly retries: 3 }
```

`as const` makes the value deeply readonly and preserves literal types:

```ts
const ROUTES = {
  home: "/",
  orders: "/orders",
} as const;

type Route = (typeof ROUTES)[keyof typeof ROUTES]; // "/" | "/orders"
```

`satisfies` checks a value against a type **without widening it**:

```ts
const palette = {
  primary: "#2563eb",
  danger: "#dc2626",
} satisfies Record<string, `#${string}`>;

palette.primary; // string literal type preserved
```

Use `satisfies` for config objects, route maps and design tokens. It catches typos while keeping autocomplete precise.

**Contextual typing** flows from the expected type into the expression:

```ts
const handler: (event: MouseEvent) => void = (event) => {
  event.clientX; // inferred as MouseEvent
};
```

**Avoid explicit annotations where inference is obvious**, but annotate public function boundaries — return types on exported APIs make the contract stable and error messages readable.

---

## 3. `type` vs `interface`, and excess property checks

| Feature | `interface` | `type` |
|---|---|---|
| Object shape | Yes | Yes |
| Union | No | Yes |
| Intersection | Extends | `&` |
| Declaration merging | Yes | No |
| Mapped/conditional types | No | Yes |
| Implements a class | Yes | Yes |
| Error messages | Usually clearer | Can be complex |

```ts
interface User {
  id: string;
  name: string;
}

interface User {
  email: string; // declaration merging — the interface now has three fields
}

type Admin = User & { permissions: string[] };
type Result<T> = { ok: true; value: T } | { ok: false; error: Error };
```

**Guidance:** use `interface` for extendable public object contracts; use `type` for unions, mapped types and aliases. Consistency matters more than dogma.

### Excess property checks

TypeScript checks **fresh object literals** for unknown properties:

```ts
interface User { id: string; name: string }

const u: User = { id: "1", name: "Ajit", age: 30 };
// Error: 'age' does not exist in type 'User'

const extra = { id: "1", name: "Ajit", age: 30 };
const u2: User = extra; // Allowed — structural compatibility, no freshness check
```

This is why passing a wider object through a variable can bypass the check. It is a feature (structural typing), not a bug — but it is also why runtime validation still matters.

---

## 4. Unions, intersections and exhaustive states

A **discriminated union** gives every variant a literal tag:

```ts
type AsyncState<T> =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "success"; data: T }
  | { status: "error"; error: ApiError };

function render(state: AsyncState<User>) {
  switch (state.status) {
    case "idle":
      return "Ready";
    case "loading":
      return "Loading…";
    case "success":
      return state.data.name; // data is available only here
    case "error":
      return state.error.message;
    default:
      return assertNever(state);
  }
}

function assertNever(value: never): never {
  throw new Error(`Unhandled state: ${JSON.stringify(value)}`);
}
```

If you add a new variant, the `default` branch fails to compile because `state` is no longer `never`. That is **exhaustiveness checking** — the compiler enforces that every case is handled.

**Unions as sets:**

```ts
type Status = "idle" | "loading" | "success" | "error";
type Finished = Extract<Status, "success" | "error">; // "success" | "error"
type Pending = Exclude<Status, Finished>;             // "idle" | "loading"
```

**Intersections** combine requirements. They are not "either/or":

```ts
type WithId = { id: string };
type WithTimestamps = { createdAt: Date; updatedAt: Date };
type Entity = WithId & WithTimestamps;
```

If two intersected types have the same property with incompatible types, the result can be `never` — a useful signal that the model is wrong.

---

## 5. Generics: relationships, not placeholders

Generics express a **relationship between input and output types**.

```ts
function first<T>(items: T[]): T | undefined {
  return items[0];
}

function pluck<T, K extends keyof T>(items: T[], key: K): T[K][] {
  return items.map((item) => item[key]);
}

const users = [{ id: "1", name: "Ajit" }];
const names = pluck(users, "name"); // string[]
// pluck(users, "age");             // Error: "age" is not keyof User
```

### Constraints

```ts
function getLength<T extends { length: number }>(value: T): number {
  return value.length;
}

getLength("hello");   // 5
getLength([1, 2, 3]); // 3
getLength(42);        // Error
```

### Defaults

```ts
type ApiResponse<T, E = ApiError> =
  | { ok: true; data: T }
  | { ok: false; error: E };
```

### Generic components

```tsx
type ListProps<T> = {
  items: T[];
  getKey: (item: T) => string;
  renderItem: (item: T) => React.ReactNode;
};

function List<T>({ items, getKey, renderItem }: ListProps<T>) {
  return (
    <ul>
      {items.map((item) => (
        <li key={getKey(item)}>{renderItem(item)}</li>
      ))}
    </ul>
  );
}
```

In `.tsx`, a generic arrow function needs a trailing comma to disambiguate from JSX:

```tsx
const identity = <T,>(value: T): T => value;
```

### Inference order

TypeScript infers type arguments from arguments first, then applies constraints and defaults. If inference is ambiguous, pass explicit type arguments. Avoid making callers annotate everything — a well-designed generic should infer.

---

## 6. Variance (the part most people skip)

Variance answers: if `Dog` is assignable to `Animal`, is `Box<Dog>` assignable to `Box<Animal>`?

| Position | Variance | Meaning |
|---|---|---|
| Read-only output | Covariant | `Dog` can be used where `Animal` is read |
| Write-only input | Contravariant | An `Animal` handler can be used where a `Dog` handler is expected |
| Both read and write | Invariant | Must be exactly the same type |

TypeScript is pragmatic:

- Arrays are **covariant** (unsound — `Dog[]` assignable to `Animal[]`, then someone pushes a `Cat`).
- Function parameters are **contravariant** under `strictFunctionTypes`.
- Method parameters are **bivariant** (a deliberate escape hatch for classes and DOM APIs).

```ts
type Animal = { name: string };
type Dog = Animal & { bark(): void };

let animals: Animal[] = [];
let dogs: Dog[] = [];
animals = dogs;         // allowed (covariant)
animals.push({ name: "cat" }); // runtime hole: dogs now contains a non-dog

type Handler<T> = (value: T) => void;
let animalHandler: Handler<Animal> = (a) => console.log(a.name);
let dogHandler: Handler<Dog> = animalHandler; // allowed: Animal handler can handle a Dog
```

TypeScript 4.7+ supports explicit variance annotations in type declarations:

```ts
interface Producer<out T> { get(): T }
interface Consumer<in T> { accept(value: T): void }
```

Use them in library types to improve checking and compiler performance; application code rarely needs them.

---

## 7. Utility types — and how to write them

| Utility | Meaning |
|---|---|
| `Partial<T>` | All properties optional |
| `Required<T>` | All properties required |
| `Readonly<T>` | All properties readonly (shallow) |
| `Pick<T, K>` | Subset of properties |
| `Omit<T, K>` | All except K |
| `Record<K, V>` | Object with keys K and values V |
| `Exclude<T, U>` | Union members not assignable to U |
| `Extract<T, U>` | Union members assignable to U |
| `NonNullable<T>` | Remove `null` and `undefined` |
| `ReturnType<F>` | Return type of a function |
| `Parameters<F>` | Tuple of parameter types |
| `Awaited<T>` | Unwrap a promise recursively |
| `InstanceType<C>` | Instance type of a constructor |

Implementations worth knowing:

```ts
type MyPartial<T> = { [K in keyof T]?: T[K] };
type MyReadonly<T> = { readonly [K in keyof T]: T[K] };
type MyPick<T, K extends keyof T> = { [P in K]: T[P] };
type MyOmit<T, K extends keyof T> = MyPick<T, Exclude<keyof T, K>>;
type MyRecord<K extends keyof any, V> = { [P in K]: V };
type MyExclude<T, U> = T extends U ? never : T;
type MyExtract<T, U> = T extends U ? T : never;
type MyReturnType<F extends (...args: any) => any> =
  F extends (...args: any) => infer R ? R : never;
type MyAwaited<T> = T extends Promise<infer U> ? MyAwaited<U> : T;
```

**`Omit` is not exact.** `Omit<User, "id">` still allows extra properties through structural typing in some positions. If you need exactness, validate at runtime.

**`Partial` is shallow.** `Partial<{ user: User }>` makes `user` optional, not `user.name`. Write `DeepPartial` only when you truly need it; deep types are expensive.

---

## 8. Conditional, mapped and template-literal types

### Conditional types

```ts
type IsString<T> = T extends string ? true : false;
type A = IsString<"hello">; // true
type B = IsString<42>;      // false
```

Conditional types **distribute** over naked type parameters:

```ts
type ToArray<T> = T extends unknown ? T[] : never;
type C = ToArray<string | number>; // string[] | number[]
```

Wrap in a tuple to prevent distribution:

```ts
type ToArrayNonDistributive<T> = [T] extends [unknown] ? T[] : never;
type D = ToArrayNonDistributive<string | number>; // (string | number)[]
```

### `infer`

```ts
type ElementOf<T> = T extends (infer U)[] ? U : never;
type E = ElementOf<string[]>; // string

type UnwrapPromise<T> = T extends Promise<infer U> ? UnwrapPromise<U> : T;
type U = UnwrapPromise<Promise<Promise<number>>>; // number

type FirstArg<F> = F extends (first: infer A, ...rest: any[]) => any ? A : never;
```

### Mapped types

```ts
type Getters<T> = {
  [K in keyof T as `get${Capitalize<string & K>}`]: () => T[K];
};

type User = { name: string; age: number };
type UserGetters = Getters<User>;
// { getName: () => string; getAge: () => number }
```

### Template-literal types

```ts
type EventName = "click" | "focus" | "blur";
type HandlerName = `on${Capitalize<EventName>}`;
// "onClick" | "onFocus" | "onBlur"

type Route = `/orders/${string}`;
const route: Route = "/orders/123";
```

### Recursive types

```ts
type Json =
  | string
  | number
  | boolean
  | null
  | Json[]
  | { [key: string]: Json };

type DeepReadonly<T> = {
  readonly [K in keyof T]: T[K] extends object ? DeepReadonly<T[K]> : T[K];
};
```

Recursive types are powerful but can hit instantiation-depth limits and slow the checker. Prefer simpler models in application code; reserve advanced type gymnastics for library boundaries.

---

## 9. Narrowing, guards and `satisfies`

### Built-in narrowing

```ts
function format(value: string | number | null) {
  if (value === null) return "";
  if (typeof value === "number") return value.toFixed(2);
  return value.trim(); // string
}
```

Narrowing works with `typeof`, `instanceof`, `in`, equality checks, truthiness and discriminant properties.

### User-defined type guards

```ts
type User = { id: string; name: string };

function isUser(value: unknown): value is User {
  return (
    typeof value === "object" &&
    value !== null &&
    "id" in value &&
    typeof (value as User).id === "string" &&
    "name" in value &&
    typeof (value as User).name === "string"
  );
}
```

The predicate `value is User` is a **claim**; TypeScript does not verify the implementation. Keep guards small and test them. For complex data, use a schema library instead of hand-written guards.

### Assertion functions

```ts
function assertUser(value: unknown): asserts value is User {
  if (!isUser(value)) throw new Error("Not a user");
}

function handle(value: unknown) {
  assertUser(value);
  value.name; // narrowed after the assertion
}
```

### `unknown` vs `any`

- `any` disables checking and spreads silently.
- `unknown` accepts anything but requires narrowing before use.

```ts
function parse(input: unknown) {
  // input.name; // Error
  if (typeof input === "object" && input !== null && "name" in input) {
    // input.name is unknown — still narrow it
  }
}
```

Use `unknown` for external data: `JSON.parse`, `postMessage`, `localStorage`, API responses.

### `never`

`never` is the empty set. It appears in:

- Functions that never return (throw or infinite loop).
- Exhaustiveness checks.
- Impossible branches after narrowing.

```ts
function fail(message: string): never {
  throw new Error(message);
}
```

---

## 10. Modules, declarations and augmentation

```ts
import type { User } from "./types";       // erased; no runtime import
import { api } from "./api";

export type { User };
export { api };
```

- Use `import type` for types to avoid runtime imports and bundler cycles.
- `verbatimModuleSyntax` enforces explicit type-only imports.
- Barrel files are convenient but can hurt tree-shaking and build time; import directly in hot paths.

### Ambient declarations

```ts
// env.d.ts
declare namespace NodeJS {
  interface ProcessEnv {
    readonly NEXT_PUBLIC_API_URL: string;
    readonly DATABASE_URL: string;
  }
}
```

### Module augmentation

```ts
// types/next-auth.d.ts
import "next-auth";

declare module "next-auth" {
  interface Session {
    user: {
      id: string;
      role: "admin" | "member";
    };
  }
}
```

Declaration merging is powerful for library extension. Keep augmentation files in a `types/` folder included by `tsconfig.json`, and avoid global pollution unless the library expects it.

### CommonJS interop

```ts
import express from "express";          // esModuleInterop
const express = require("express");     // CommonJS style
export = myFunction;                    // CJS export
```

Pick one module system per package. Mixing ESM and CJS is the source of "Cannot use import statement outside a module" and "default is not a function" errors.

---

## 11. Typing React applications

### Props

```tsx
type ButtonProps = React.ComponentPropsWithoutRef<"button"> & {
  variant?: "primary" | "secondary" | "ghost";
  loading?: boolean;
};

function Button({ variant = "primary", loading, ...props }: ButtonProps) {
  return <button data-variant={variant} disabled={loading} {...props} />;
}
```

`ComponentPropsWithoutRef<"button">` inherits all native button props (`onClick`, `type`, `aria-*`) without duplicating them.

### Children

```tsx
type CardProps = {
  title: string;
  children: React.ReactNode;
};
```

- `ReactNode` — anything renderable: elements, strings, numbers, fragments, null, arrays.
- `ReactElement` — a single element.
- `JSX.Element` — the element type; avoid it in public props unless that is exactly what you mean.

### Events

```tsx
function Search({ onSearch }: { onSearch: (value: string) => void }) {
  return (
    <input
      onChange={(event: React.ChangeEvent<HTMLInputElement>) => {
        onSearch(event.target.value);
      }}
    />
  );
}
```

Do not type the event as `any`. Let inference work when the handler is inline; annotate when extracting it.

### Refs

```tsx
const inputRef = useRef<HTMLInputElement>(null);
// inputRef.current is HTMLInputElement | null
```

For a ref that always has a value after mount, `useRef<HTMLInputElement>(null!)` is a lie unless you guarantee the render path. Prefer optional chaining and explicit guards.

### Context

```tsx
type Auth = { user: User; logout: () => void };

const AuthContext = createContext<Auth | null>(null);

export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) throw new Error("useAuth must be used inside AuthProvider");
  return value;
}
```

The runtime guard turns a missing provider into a clear error instead of `undefined` spreading through the app.

### Discriminated union props

```tsx
type AlertProps =
  | { kind: "info"; message: string }
  | { kind: "error"; message: string; retry: () => void }
  | { kind: "success"; message: string };

function Alert(props: AlertProps) {
  if (props.kind === "error") {
    return (
      <div role="alert">
        {props.message}
        <button onClick={props.retry}>Retry</button>
      </div>
    );
  }
  return <div role={props.kind === "info" ? "status" : "alert"}>{props.message}</div>;
}
```

Invalid combinations — an error alert without a retry handler — cannot be constructed.

### Generic hooks

```tsx
function useLocalStorage<T>(key: string, initial: T) {
  const [value, setValue] = useState<T>(() => {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : initial;
  });

  useEffect(() => {
    localStorage.setItem(key, JSON.stringify(value));
  }, [key, value]);

  return [value, setValue] as const;
}
```

The `as T` is a **cast**, not validation. If the stored value can be corrupted or come from an older schema, parse it with a schema.

---

## 12. Typing the API boundary

### DTO vs domain model

```ts
// Wire shape: snake_case, strings for dates
const UserDtoSchema = z.object({
  id: z.string(),
  display_name: z.string(),
  created_at: z.string().datetime(),
});

type UserDto = z.infer<typeof UserDtoSchema>;

// Domain shape: camelCase, Date objects
type User = {
  id: string;
  displayName: string;
  createdAt: Date;
};

function toUser(dto: UserDto): User {
  return {
    id: dto.id,
    displayName: dto.display_name,
    createdAt: new Date(dto.created_at),
  };
}
```

Keeping the DTO separate from the UI model prevents backend naming and format changes from leaking into every component.

### Zod at the boundary

```ts
const response = await fetch("/api/users");
const json: unknown = await response.json();
const users = z.array(UserDtoSchema).parse(json).map(toUser);
```

- `safeParse` returns a result instead of throwing — useful for user-facing error handling.
- `z.infer<typeof Schema>` gives the **output** type.
- `z.input<typeof Schema>` gives the input type before transforms.
- Schemas validate at runtime; types alone do not.

### Generated clients

For large APIs, generate types and clients from OpenAPI:

- `openapi-typescript` generates types.
- `orval` generates hooks/clients.
- `tRPC` gives end-to-end types when both sides are TypeScript.
- GraphQL codegen generates typed operations.

Generated types still need runtime validation when the server can drift or when the client talks to a third party.

### Branded IDs

```ts
type Brand<T, Name extends string> = T & { readonly __brand: Name };

type UserId = Brand<string, "UserId">;
type OrderId = Brand<string, "OrderId">;

function asUserId(value: string): UserId {
  return value as UserId;
}

function getUser(id: UserId) { /* ... */ }

getUser(asUserId("u_123"));
// getUser("o_123"); // Error: string is not UserId
```

Brands prevent accidentally passing an order ID where a user ID is expected. They are zero-cost at runtime and require a small constructor at the boundary.

### Error unions

```ts
type ApiFailure =
  | { kind: "network"; message: string }
  | { kind: "auth"; message: string }
  | { kind: "validation"; fields: Record<string, string> }
  | { kind: "server"; message: string; requestId?: string };

type ApiResult<T> = { ok: true; data: T } | { ok: false; error: ApiFailure };
```

The caller must handle both branches; no forgotten `catch`.

---

## 13. `tsconfig` settings that matter

```json
{
  "compilerOptions": {
    "strict": true,
    "noUncheckedIndexedAccess": true,
    "exactOptionalPropertyTypes": true,
    "noImplicitOverride": true,
    "noFallthroughCasesInSwitch": true,
    "forceConsistentCasingInFileNames": true,
    "verbatimModuleSyntax": true,
    "moduleResolution": "bundler",
    "target": "ES2022",
    "lib": ["ES2022", "DOM", "DOM.Iterable"]
  }
}
```

| Option | What it catches |
|---|---|
| `strict` | `noImplicitAny`, `strictNullChecks`, `strictFunctionTypes`, etc. |
| `noUncheckedIndexedAccess` | `array[0]` is `T \| undefined` — forces a check |
| `exactOptionalPropertyTypes` | `{ a?: string }` cannot be assigned `{ a: undefined }` |
| `noImplicitOverride` | Missing `override` on class members |
| `verbatimModuleSyntax` | Type-only imports are explicit; safer with bundlers |
| `moduleResolution: "bundler"` | Matches modern bundler resolution (Vite, Next.js) |

`noUncheckedIndexedAccess` is noisy in code that already guarantees bounds. Adopt it deliberately and use helpers (`at()`, guards) rather than `!` everywhere.

**`skipLibCheck: true`** is common for build speed; it skips checking declaration files, not your code. Do not use it to hide errors in your own `.d.ts` files.

---

## 14. Debugging and performance

### When a type error makes no sense

1. Hover the value in the editor; read the **inferred** type.
2. Assign it to a `const` with an explicit type to see the mismatch.
3. Use `type Debug<T> = { [K in keyof T]: T[K] }` to force expansion.
4. Reduce the example to a minimal reproduction.
5. Check for `any` leaking through a library or a cast.
6. Read the error from the **inside out** — the deepest mismatch is usually the cause.

### Type-level performance

- Huge unions, recursive conditional types and deep `Omit` chains slow the checker and the editor.
- Prefer interfaces for large object shapes; they are cached better than type aliases.
- Avoid distributing over enormous unions.
- Use `satisfies` instead of complex generic inference where possible.
- Run `tsc --noEmit --extendedDiagnostics` to see check time and instantiation counts.

### Type tests

```ts
import { expectTypeOf } from "vitest";

expectTypeOf(pluck(users, "name")).toEqualTypeOf<string[]>();
```

Type tests protect library types from regressions. Application code usually gets enough coverage from normal tests plus `tsc --noEmit` in CI.

### `@ts-expect-error` vs `@ts-ignore`

- `@ts-expect-error` fails if there is **no** error — it documents an intentional exception.
- `@ts-ignore` silently suppresses anything. Avoid it.

Always add a comment explaining why the exception exists and when it can be removed.

---

## 15. Interview questions

1. **`interface` vs `type`?** — Both describe shapes; interfaces merge and extend, types handle unions, mapped and conditional types. Use interfaces for public object contracts, types for composition.
2. **`any` vs `unknown`?** — `any` disables checking; `unknown` requires narrowing. Use `unknown` for external data.
3. **What is structural typing?** — Compatibility by shape, not nominal identity. A class or object with the required members is assignable even if it was not declared as that type.
4. **What is a discriminated union?** — A union where each variant has a literal tag; switch on the tag for narrowing and exhaustiveness.
5. **How do you make invalid states unrepresentable?** — Discriminated unions, branded IDs, required fields per variant, and schemas at boundaries.
6. **`Pick`/`Omit`/`Partial` — how do they work?** — Mapped types over `keyof`; `Omit` is `Pick` with `Exclude`.
7. **Conditional types and `infer`?** — Types that branch on assignability and extract type variables, e.g. `ReturnType`, `Awaited`, element types.
8. **What is `satisfies`?** — Validates a value against a type while preserving its narrower inferred type.
9. **Why does `as` not validate?** — It is a compile-time assertion; no runtime check occurs. Use a schema or type guard at boundaries.
10. **How do you type an API response?** — DTO schema (Zod/OpenAPI), infer the type, validate at runtime, map to a domain model, and model errors as a union.
11. **What is variance?** — How subtyping propagates through generic types: covariant outputs, contravariant inputs, invariant both. TypeScript is unsound for arrays and bivariant for method parameters.
12. **How do you type a generic React component?** — A generic function component with `<T,>` in `.tsx`, or a generic props interface; infer from props where possible.
13. **How do you handle `undefined` from array access?** — `noUncheckedIndexedAccess`, explicit guards, `at()`, or a helper that throws with context.
14. **How do you keep types fast?** — Prefer interfaces, avoid huge unions and deep recursion, measure with `--extendedDiagnostics`, and keep advanced types at library boundaries.

---

## 16. One-page summary

```mermaid
flowchart TB
  MODEL["Model the domain"] --> UNION["Discriminated unions<br/>+ branded IDs"]
  UNION --> GENERICS["Generics for<br/>relationships"]
  GENERICS --> UTIL["Utility, mapped,<br/>conditional types"]
  UTIL --> BOUNDARY["Runtime schemas<br/>at trust boundaries"]
  BOUNDARY --> API["Typed API client<br/>+ error unions"]
  API --> UI["Typed React props,<br/>hooks, context"]
```

The senior standard is not "uses advanced types". It is:

- The domain model makes bad states impossible.
- External data is validated at runtime.
- Public boundaries have explicit types.
- The types are simple enough for the next engineer to maintain.
