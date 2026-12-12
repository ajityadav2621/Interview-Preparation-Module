# 02 — TypeScript Deep Dive (type system → React typing → type-level programming)

> TypeScript is JavaScript + a **compile-time** type checker. Types are **erased** at runtime — they never validate API responses or LLM JSON by themselves. Lead-level knowledge = (1) how the checker reasons, (2) how to model a domain so illegal states are unrepresentable, (3) end-to-end type safety across the API boundary.

---

## 0. Where TypeScript sits in the pipeline

```mermaid
flowchart LR
  SRC[.ts / .tsx source] --> TSC{tsc type-check<br/>tsc --noEmit / IDE}
  TSC -- errors --> DEV[Developer fixes]
  SRC --> STRIP[SWC / esbuild / Babel<br/>strip types only, fast]
  STRIP --> JS[Plain JS bundle]
  JS --> RT[Browser / Node runtime<br/>NO types exist here]
  API[(API JSON / LLM output)] --> ZOD[Zod / Valibot runtime validation]
  ZOD -->|parse OK → typed value| RT
  ZOD -->|fail| ERR[Handled error]
```
**Key facts:**
- Next.js/Vite use SWC/esbuild to **strip** types (fast, no checking) → you must run `tsc --noEmit` in CI.
- At runtime there are no interfaces → any external data must be **validated** (Zod) to earn its type.

---

## 1. Type system fundamentals

### 1.1 Structural typing ("duck typing at compile time")
```ts
interface Point { x: number; y: number }
const p = { x: 1, y: 2, z: 3 };
const q: Point = p;          // ✅ has at least x and y
const r: Point = { x: 1, y: 2, z: 3 }; // ❌ excess property check — only for fresh object literals
```

### 1.2 Type hierarchy
```
unknown   (top: everything assignable to it, nothing usable without narrowing)
   │
 string | number | object | …
   │
never     (bottom: no values; assignable to everything)
any       (escape hatch: turns checking OFF in both directions — avoid)
```
| Type | Meaning | Use |
|---|---|---|
| `unknown` | "Could be anything, prove it first" | External data, `catch (e)` |
| `any` | "Don't check" | Migration only; lint-ban (`no-explicit-any`) |
| `never` | Impossible | Exhaustive checks, functions that throw |
| `void` | Return value ignored | Callbacks |
| `object` | Non-primitive | Rare |
| `{}` | Any non-null value | Avoid; confusing |

### 1.3 Inference, widening and narrowing
```ts
let a = "chat";          // string (widened, because let can change)
const b = "chat";        // "chat" (literal type)
const cfg = { mode: "stream" };           // { mode: string }
const cfg2 = { mode: "stream" } as const; // { readonly mode: "stream" }
```
**Narrowing** = TS refines a type through control flow:
```ts
function len(x: string | string[] | null) {
  if (x == null) return 0;              // null/undefined removed
  if (typeof x === "string") return x.length;   // string
  return x.length;                      // string[]
}
```
Narrowing tools: `typeof`, `instanceof`, `in`, equality, truthiness, `Array.isArray`, discriminant property checks, user-defined type guards, assertion functions.

```ts
// User-defined type guard
function isToolCall(e: StreamEvent): e is Extract<StreamEvent, { type: "tool_call" }> {
  return e.type === "tool_call";
}
// Assertion function
function assertDefined<T>(v: T, msg = "missing"): asserts v is NonNullable<T> {
  if (v == null) throw new Error(msg);
}
```

### 1.4 `type` vs `interface`
| | `interface` | `type` |
|---|---|---|
| Objects | ✅ | ✅ |
| Unions, tuples, primitives, mapped/conditional | ❌ | ✅ |
| Declaration merging | ✅ (augment libraries) | ❌ |
| `extends` | `interface A extends B` | `type A = B & {…}` |
| Error messages/perf on big hierarchies | Slightly better | — |
Team rule of thumb: `interface` for public object shapes/props, `type` for unions and computed types. Consistency matters more than choice.

---

## 2. Modeling the domain: make illegal states unrepresentable

### 2.1 Discriminated unions (the most valuable TS pattern)
```ts
// ❌ Booleans allow impossible combos (loading && error && data)
type BadState = { loading: boolean; error?: string; data?: Message[] };

// ✅ One state at a time
type ChatState =
  | { status: "idle" }
  | { status: "streaming"; messageId: string; startedAt: number }
  | { status: "error"; error: { code: "RATE_LIMIT" | "NETWORK" | "SERVER"; retryAfter?: number } }
  | { status: "done"; usage: { input: number; output: number } };

function banner(s: ChatState): string {
  switch (s.status) {
    case "idle": return "";
    case "streaming": return "Generating…";
    case "error": return s.error.code === "RATE_LIMIT" ? `Retry in ${s.error.retryAfter}s` : "Something went wrong";
    case "done": return `${s.usage.output} tokens`;
    default: { const never: never = s; return never; }   // compile error if a status is added and not handled
  }
}
```

### 2.2 Branded (nominal) types
```ts
type Brand<T, B extends string> = T & { readonly __brand: B };
type UserId = Brand<string, "UserId">;
type ConversationId = Brand<string, "ConversationId">;
declare function loadConversation(id: ConversationId): Promise<void>;
const uid = "u_1" as UserId;
loadConversation(uid); // ❌ can't pass a UserId where a ConversationId is expected
```

### 2.3 Tuples, readonly, enums vs unions
```ts
type Range = readonly [start: number, end: number];
const Roles = ["user", "assistant", "tool", "system"] as const;
type Role = (typeof Roles)[number];        // "user" | "assistant" | "tool" | "system"
```
Prefer **string-literal unions + `as const` arrays** over `enum` (enums emit runtime code, numeric enums are unsafe, `const enum` breaks isolated transpilers).

---

## 3. Generics (deep)

```ts
function first<T>(xs: readonly T[]): T | undefined { return xs[0]; }   // T inferred from argument

// Constraints
function pluck<T, K extends keyof T>(items: T[], key: K): T[K][] { return items.map(i => i[key]); }
pluck([{ id: 1, name: "a" }], "name");    // string[]
pluck([{ id: 1 }], "nope");               // ❌

// Defaults
interface ApiResponse<T = unknown, E = { message: string }> { data?: T; error?: E }

// Generic with inference from a function
async function withRetry<T>(fn: () => Promise<T>, attempts = 3): Promise<T> {
  let last: unknown;
  for (let i = 0; i < attempts; i++) { try { return await fn(); } catch (e) { last = e; } }
  throw last;
}
const user = await withRetry(() => api.getUser("1"));   // T = User
```
- `const` type parameters (TS 5): `function tuple<const T extends readonly unknown[]>(t: T) { return t; }` keeps literal types.
- `NoInfer<T>` (TS 5.4) blocks inference from a particular argument.
- Variance: function **parameters** are checked contravariantly under `strictFunctionTypes` (method shorthand is bivariant — prefer property syntax `onClick: (e) => void` for safety).

---

## 4. Type operators

| Operator | Example | Result |
|---|---|---|
| `keyof` | `keyof { a: 1; b: 2 }` | `"a" \| "b"` |
| `typeof` (type position) | `typeof config` | Type of a value |
| Indexed access | `User["address"]["city"]` | Nested type |
| Array element | `Msg[][number]` | `Msg` |
| Mapped | `{ [K in keyof T]: T[K] }` | Transform every key |
| Modifiers | `-readonly`, `-?`, `+?` | Add/remove modifiers |
| Key remapping | `{ [K in keyof T as \`on${Capitalize<K & string>}\`]: … }` | Rename keys |
| Conditional | `T extends U ? X : Y` | Type-level if |
| `infer` | `T extends Promise<infer R> ? R : T` | Extract a part |
| Template literals | `` `${Method} /api/${string}` `` | String pattern types |

### Implement the built-in utility types (interview favourite)
```ts
type MyPartial<T>  = { [K in keyof T]?: T[K] };
type MyRequired<T> = { [K in keyof T]-?: T[K] };
type MyReadonly<T> = { readonly [K in keyof T]: T[K] };
type MyPick<T, K extends keyof T> = { [P in K]: T[P] };
type MyOmit<T, K extends PropertyKey> = MyPick<T, Exclude<keyof T, K>>;
type MyRecord<K extends PropertyKey, V> = { [P in K]: V };
type MyExclude<T, U> = T extends U ? never : T;        // distributive over unions
type MyExtract<T, U> = T extends U ? T : never;
type MyNonNullable<T> = T & {};
type MyReturnType<F> = F extends (...a: any[]) => infer R ? R : never;
type MyParameters<F> = F extends (...a: infer P) => any ? P : never;
type MyAwaited<T> = T extends PromiseLike<infer U> ? MyAwaited<U> : T;
```

### Distributive conditional types
Conditional types distribute over **naked** union type parameters:
```ts
type ToArray<T> = T extends any ? T[] : never;
type A = ToArray<string | number>;        // string[] | number[]
type NoDist<T> = [T] extends [any] ? T[] : never;
type B = NoDist<string | number>;         // (string | number)[]
```

### Advanced type-level examples
```ts
// Deep partial / deep readonly
type DeepPartial<T> = T extends object ? { [K in keyof T]?: DeepPartial<T[K]> } : T;
type DeepReadonly<T> = T extends (...a: any[]) => any ? T : T extends object ? { readonly [K in keyof T]: DeepReadonly<T[K]> } : T;

// All dot-paths of an object: "user" | "user.name" | "user.address.city"
type Paths<T> = T extends object
  ? { [K in keyof T & string]: K | `${K}.${Paths<T[K]>}` }[keyof T & string]
  : never;

// Event handler map from a union of events
type StreamEvent =
  | { type: "token"; text: string }
  | { type: "tool_call"; name: string; args: unknown }
  | { type: "done"; usage: { input: number; output: number } };
type Handlers = { [E in StreamEvent as E["type"]]: (e: E) => void };
// { token: (e: {type:"token"...}) => void; tool_call: ...; done: ... }

// Typed route params from a path string
type Params<P extends string> =
  P extends `${string}:${infer Name}/${infer Rest}` ? { [K in Name | keyof Params<Rest>]: string }
  : P extends `${string}:${infer Name}` ? { [K in Name]: string } : {};
type X = Params<"/conversations/:cid/messages/:mid">;  // { cid: string; mid: string }
```

---

## 5. Functions: overloads, `this`, generics in callbacks
```ts
function parse(input: string): object;
function parse(input: Uint8Array): object;
function parse(input: string | Uint8Array): object { /* single implementation */ return {}; }
```
Prefer unions or generics over overloads when possible. Type `this` explicitly when needed: `function handler(this: HTMLButtonElement, e: MouseEvent) {}`.

---

## 6. `satisfies`, `as const`, assertions
```ts
const routes = {
  chat: "/chat",
  settings: "/settings",
} satisfies Record<string, `/${string}`>;      // validates shape, keeps literal types
routes.chat;   // "/chat" (not widened to string)

const x = value as User;      // assertion: "trust me" — no runtime check; avoid for external data
const el = document.getElementById("root")!;   // non-null assertion — use sparingly
```

---

## 7. Runtime validation: Zod (types from schemas)
```ts
import { z } from "zod";
export const MessageSchema = z.object({
  id: z.string(),
  role: z.enum(["user", "assistant", "tool", "system"]),
  content: z.string(),
  citations: z.array(z.object({ docId: z.string(), page: z.number().int().optional() })).default([]),
});
export type Message = z.infer<typeof MessageSchema>;       // single source of truth

const parsed = MessageSchema.safeParse(await res.json());
if (!parsed.success) report(parsed.error.flatten()); else render(parsed.data);
```
Same pattern validates **LLM structured outputs** on the frontend or Node BFF, and form inputs (React Hook Form + `zodResolver`).

---

## 8. End-to-end type safety across the stack

```mermaid
flowchart LR
  subgraph Backend
    PY[FastAPI Pydantic models] --> OAS[OpenAPI spec]
    JAVA[Spring + springdoc] --> OAS
  end
  OAS --> GEN[openapi-typescript / orval codegen]
  GEN --> CLIENT[Typed API client + TanStack Query hooks]
  CLIENT --> UI[React components]
  OAS --> DIFF[oasdiff in CI:<br/>breaking change fails build]
  TRPC[Alt: tRPC / GraphQL codegen] --> CLIENT
```
Rule: a breaking backend change must fail **CI**, not production.

---

## 9. TypeScript with React (practical typing)
```tsx
// Props: extend native element props
type ButtonProps = React.ComponentPropsWithoutRef<"button"> & { intent?: "primary" | "ghost" };

// Children
type CardProps = { title: string; children: React.ReactNode };

// Events
const onChange = (e: React.ChangeEvent<HTMLInputElement>) => setText(e.target.value);
const onSubmit = (e: React.FormEvent<HTMLFormElement>) => { e.preventDefault(); };
const onKey = (e: React.KeyboardEvent<HTMLTextAreaElement>) => { if (e.key === "Enter" && !e.shiftKey) send(); };

// State with unions / null
const [state, setState] = useState<ChatState>({ status: "idle" });
const [user, setUser] = useState<User | null>(null);

// Refs
const inputRef = useRef<HTMLTextAreaElement>(null);     // DOM ref (read-only .current managed by React)
const bufferRef = useRef("");                           // mutable value ref
const ctrlRef = useRef<AbortController | null>(null);

// useReducer with discriminated actions
type Action = { type: "start"; id: string } | { type: "token"; text: string } | { type: "done" } | { type: "fail"; code: string };
function reducer(s: ChatState, a: Action): ChatState { /* exhaustive switch */ return s; }

// Generic component
type ListProps<T> = { items: T[]; getKey: (t: T) => string; render: (t: T) => React.ReactNode };
function List<T>({ items, getKey, render }: ListProps<T>) { return <ul>{items.map(i => <li key={getKey(i)}>{render(i)}</li>)}</ul>; }

// Custom hook returning a tuple — use `as const` to keep tuple types
function useToggle(init = false) { const [v, set] = useState(init); return [v, () => set(x => !x)] as const; }

// Context with a safe hook (no undefined checks everywhere)
const ChatCtx = createContext<ChatApi | null>(null);
export function useChatApi() { const c = useContext(ChatCtx); if (!c) throw new Error("useChatApi outside provider"); return c; }

// Polymorphic "as" component
type PolyProps<E extends React.ElementType> = { as?: E } & Omit<React.ComponentPropsWithoutRef<E>, "as">;
function Text<E extends React.ElementType = "span">({ as, ...rest }: PolyProps<E>) { const C = as ?? "span"; return <C {...rest} />; }
```

---

## 10. tsconfig that a lead enforces
```jsonc
{
  "compilerOptions": {
    "target": "ES2022", "module": "ESNext", "moduleResolution": "Bundler",
    "strict": true,                         // strictNullChecks, noImplicitAny, strictFunctionTypes…
    "noUncheckedIndexedAccess": true,       // arr[i] is T | undefined
    "exactOptionalPropertyTypes": true,     // `a?: string` ≠ `a: string | undefined`
    "noImplicitOverride": true, "noFallthroughCasesInSwitch": true,
    "useUnknownInCatchVariables": true,     // catch (e) → unknown
    "verbatimModuleSyntax": true,           // explicit `import type`
    "isolatedModules": true,                // safe for SWC/esbuild
    "skipLibCheck": true, "jsx": "preserve",
    "paths": { "@/*": ["./src/*"] }
  }
}
```
Monorepo: **project references** (`composite: true`) for incremental builds; shared `tsconfig.base.json`.

---

## 11. Declaration files, augmentation, ambient types
```ts
// global.d.ts — typing env vars
declare namespace NodeJS { interface ProcessEnv { ORCH_URL: string; NEXT_PUBLIC_APP_ENV: "dev" | "prod" } }

// Module augmentation — add a field to a library type
import "next-auth";
declare module "next-auth" { interface Session { tenantId: string } }
```
`.d.ts` describes JS libraries; `@types/*` from DefinitelyTyped; `declare` = "exists at runtime, trust me".

---

## 12. Common errors and what they mean
| Error | Meaning / fix |
|---|---|
| `Object is possibly 'undefined'` | Narrow (`if`, `?.`, `??`) |
| `Type 'string' is not assignable to type '"a" \| "b"'` | Widening — use `as const` or annotate |
| `Property 'x' does not exist on type 'never'` | You narrowed everything away — logic bug or missing union member |
| `Excessive stack depth / type instantiation is excessively deep` | Recursive type too deep — simplify or cap depth |
| `Argument of type '…' is not assignable to parameter of type 'never'` | Usually indexing a union of arrays/records — narrow first |
| `'X' refers to a value, but is being used as a type` | Use `typeof X` |

---

## 13. Interview questions
1. `unknown` vs `any` vs `never` — when each?
2. What is structural typing; when does the excess-property check apply?
3. Implement `Omit`, `ReturnType`, `Awaited`, `DeepPartial`.
4. What is a distributive conditional type; how do you disable distribution?
5. Model a chat state machine so that impossible states can't compile.
6. Why doesn't TypeScript protect you from a malformed API response, and what do you do about it?
7. `satisfies` vs type annotation vs `as`?
8. How do you guarantee frontend/backend type compatibility in CI?
9. Type a generic `List<T>` component and a polymorphic `as` prop.
10. Which `tsconfig` flags do you make mandatory and why?
