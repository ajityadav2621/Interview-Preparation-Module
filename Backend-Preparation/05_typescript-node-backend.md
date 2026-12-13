# 05 — TypeScript / Node.js Backend

> Node.js shines for I/O-heavy APIs, BFFs, real-time and full-stack TypeScript teams. Interviews focus on **the event loop, not blocking it, and type-safe boundaries**.

---

## 1. Node.js architecture

```mermaid
flowchart TB
  JS["Your JS/TS code<br/>single main thread"] --> V8["V8 engine<br/>JIT compiles JS"]
  JS --> NB["Node bindings (C++)"]
  NB --> UV["libuv"]
  UV --> EL["Event loop"]
  UV --> TP["Thread pool (default 4)<br/>fs, dns.lookup, crypto, zlib"]
  UV --> OS["OS async I/O<br/>epoll / kqueue / IOCP<br/>for network sockets"]
```

**Key fact:** network I/O doesn't use the thread pool — it uses the OS's async APIs, so one thread can hold tens of thousands of open sockets. But **CPU work on the main thread blocks every request**.

---

## 2. Event loop phases

```mermaid
flowchart LR
  T["timers<br/>setTimeout, setInterval"] --> PC["pending callbacks"]
  PC --> PO["poll<br/>new I/O events"]
  PO --> CH["check<br/>setImmediate"]
  CH --> CL["close callbacks"]
  CL --> T
  MT["process.nextTick queue,<br/>then Promise microtasks<br/>run between every phase"] -.-> T
```

```ts
setTimeout(() => console.log("timeout"), 0);
setImmediate(() => console.log("immediate"));
Promise.resolve().then(() => console.log("promise"));
process.nextTick(() => console.log("nextTick"));
// nextTick, promise, then timeout/immediate (order of those two depends on context)
```

---

## 3. Don't block the loop

```ts
// BAD: CPU-heavy work on the request path blocks ALL users
app.post("/report", async (req) => buildHugeReport(req.body));    // 2 s of CPU

// GOOD option 1: worker thread
import { Worker } from "node:worker_threads";
function runInWorker<T>(file: string, data: unknown): Promise<T> {
  return new Promise((resolve, reject) => {
    const w = new Worker(file, { workerData: data });
    w.once("message", resolve);
    w.once("error", reject);
  });
}
// (in production use a pool such as Piscina)

// GOOD option 2: push to a queue, return 202, process in a separate worker service
app.post("/report", async (req, reply) => {
  const job = await reportQueue.add("build", req.body);   // BullMQ on Redis
  return reply.code(202).send({ jobId: job.id, status: "queued" });
});
```

**Scaling Node on one machine:** run one process per core (cluster mode / PM2 / multiple containers behind a load balancer). Node is single-threaded per process, so horizontal scaling is the normal path.

---

## 4. Concurrency control in async code

```ts
// Unbounded: 10,000 parallel requests -> downstream overload
await Promise.all(ids.map(fetchUser));

// Bounded: at most 10 in flight
import pLimit from "p-limit";
const limit = pLimit(10);
await Promise.all(ids.map(id => limit(() => fetchUser(id))));

// Timeouts + cancellation
const ctrl = AbortSignal.timeout(2000);
const res = await fetch(url, { signal: ctrl });
```

Race conditions still exist in single-threaded Node — between two `await`s, another request can change shared state or the DB. Use DB transactions, atomic updates, or locks (see file 06).

---

## 5. Framework choice

| Framework | Style | When |
|---|---|---|
| **NestJS** | Opinionated, modules, DI, decorators (feels like Spring) | Large teams, enterprise structure |
| **Fastify** | Fast, schema-based validation, plugins | High-throughput APIs |
| **Express** | Minimal, huge ecosystem | Legacy / simple services |
| **Hono** | Tiny, runs on edge runtimes, Bun, Deno, Node | Edge / serverless |
| **tRPC** | End-to-end types between Next.js frontend and backend, no schema files | Full-stack TS monorepos |

**NestJS example**
```ts
@Controller("orders")
export class OrdersController {
  constructor(private readonly orders: OrdersService) {}

  @Post()
  @HttpCode(201)
  create(@Body() dto: CreateOrderDto, @Headers("idempotency-key") key: string) {
    return this.orders.create(dto, key);
  }
}

@Injectable()
export class OrdersService {
  constructor(private readonly prisma: PrismaService) {}
  async create(dto: CreateOrderDto, key: string) {
    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.order.findUnique({ where: { idempotencyKey: key } });
      if (existing) return existing;
      return tx.order.create({ data: { ...dto, idempotencyKey: key } });
    });
  }
}
```

---

## 6. Typical TS production stack

| Concern | Choice |
|---|---|
| Runtime | Node.js LTS (Bun/Deno growing) |
| Validation | Zod / Valibot / TypeBox at every boundary |
| DB | Prisma, Drizzle, Kysely; migrations in CI |
| Queues | BullMQ (Redis), Kafka (kafkajs), SQS |
| Observability | OpenTelemetry Node SDK, pino logs |
| Testing | Vitest/Jest, Supertest, Testcontainers |
| AI | Vercel AI SDK, LangChain.js, official provider SDKs |

---

## 7. Interview questions

1. **Is Node single-threaded?** — Your JS runs on one thread; libuv has a thread pool and the OS does async network I/O.
2. **How do you handle CPU-heavy tasks?** — Worker threads, a separate service/queue, or a different language for that component.
3. **`process.nextTick` vs `setImmediate`?** — `nextTick` runs before any other phase continues (can starve I/O); `setImmediate` runs in the check phase.
4. **How do you find an event-loop block?** — Event loop lag metric, `--prof`, clinic.js / flame graphs.
5. **Why TypeScript on the backend?** — Shared types with frontend, safer refactors; but types vanish at runtime, so validate inputs with Zod.
