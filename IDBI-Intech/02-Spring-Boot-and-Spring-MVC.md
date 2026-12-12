# 02 — Spring Boot & Spring MVC (IDBI Intech — Application Development)

> Target role: Application Development @ IDBI Intech (banking software, app customization & production support).
> How to use: Tier A = fundamentals you must never fumble, Tier B = narrate the internal flow on a whiteboard, Tier C = daily-work + production-support depth.
> Keywords to drop naturally in answers: `DispatcherServlet`, `HikariCP`, `auto-configuration`, `@Transactional proxy`, `HttpMessageConverter`, `actuator /health`.

---

# PART A — SPRING FRAMEWORK BASICS

## A1. What is the Spring Framework? How is it different from plain Java (Servlets/JSP)?

**Answer:** Spring is a lightweight, non-invasive application framework built around two pillars: **Inversion of Control (IoC)** — the container creates, wires, and manages your objects (beans) — and **AOP** (cross-cutting concerns like transactions/security applied declaratively). Around that core sit modules: Spring MVC (web), Spring Data (JPA/Repositories), Spring Security, Spring Boot (opinionated auto-configuration).

Before Spring, a plain Java app did `new Service()` inside itself → hard-coded dependencies → impossible to test in isolation or swap implementations. Spring inverts that: *you declare* what you need, the *container supplies it*.

```java
// Without Spring: tight coupling
public class AccountService {
    private AccountRepository repo = new JdbcAccountRepository(); // hard-wired, can't mock
}

// With Spring: dependencies injected
@Service
public class AccountService {
    private final AccountRepository repo;          // interface
    public AccountService(AccountRepository repo) { this.repo = repo; } // Spring supplies impl
}
```

**Why interviewers care:** questions your "framework vs library" understanding and sets up every later question.

---

## A2. What is IoC and DI exactly? (Classic opener)

**Answer:**
- **IoC (Inversion of Control):** the *control of object creation and wiring* is inverted from your code to the framework/container. You don't `new` your collaborators; you describe dependencies and the container assembles them. Achieved via the IoC container (`ApplicationContext`).
- **DI (Dependency Injection):** the *technique* for achieving IoC — the container injects dependencies (via constructor, setter, or field) into a bean instead of the bean constructing them.

**Three flavors:** Construction injection, Setter injection, Field injection (see A8). DI benefits: loose coupling (code against interfaces), testability (inject mocks), centralized configuration, lifecycle management.

**Interviewer follow-up traps:**
- "Is IoC the same as DI?" — No. DI is *one* way to implement IoC (Service Locator is another; Spring chose DI).
- "What is the container, concretely?" — a Java object (`ApplicationContext`) holding singleton bean instances keyed by name/type, plus their definitions.

---

## A3. BeanFactory vs ApplicationContext — real difference?

**Answer:** Both are IoC containers; `ApplicationContext` *extends* `BeanFactory` and adds enterprise features.

| Aspect | BeanFactory (DefaultListableBeanFactory) | ApplicationContext |
|---|---|---|
| Role | Basic container: instantiate, wire, manage beans | Full enterprise container |
| Initialization | **Lazy** — beans created on `getBean()` | **Eager** — singletons instantiated & wired at startup (fail-fast) |
| i18n | No | Yes (`MessageSource`) |
| Events | No | Yes (`ApplicationEventPublisher`) |
| AOP integration / @Enable* | Minimal | Full auto-proxy creation, annotation config |
| Resource loading | Basic | `Resource` abstraction (classpath/URL/file) |
| Typical use | Spring internally / memory-critical tools | Every real application |

**One-liner:** "BeanFactory is the engine; ApplicationContext is the engine plus the dashboard, i18n, events, and AOP auto-proxying. Boot applications always use `AnnotationConfigApplicationContext` under the hood via `SpringApplication.run()`."

---

## A4. What is a bean? What scopes exist?

**Answer:** A bean = an object instantiated, assembled and managed by the Spring IoC container, created from a bean definition (class + config metadata).

| Scope | Lifetime | VM | Notes |
|---|---|---|---|
| **singleton** (default) | One instance per container per bean definition | 1 per container ⚠️ not per JVM | Multiple containers → multiple instances; state must be thread-safe |
| **prototype** | New instance **every** injection / `getBean()` | n | Spring does **not** call destroy callbacks on prototypes — you manage cleanup |
| **request** | One per HTTP request | web-aware ctx | e.g., form-backing object |
| **session** | One per HTTP session | web-aware ctx | e.g., user preferences |
| application | One per ServletContext | web-aware | Global across servlets |
| websocket | One per WebSocket session | web-aware | |
| scoped-proxy pattern | proxy scopes a bigger bean into a smaller one (`@Scope(proxyMode = ScopedProxyMode.TARGET_CLASS)`) | — | Injecting a request-scoped bean into a singleton requires a proxy |

```java
@Component
@Scope(value = WebApplicationContext.SCOPE_REQUEST,
       proxyMode = ScopedProxyMode.TARGET_CLASS)
public class AuditTrail { ... }
```

**Trap:** "Singleton scope = one instance per *container*, not one per JVM — but per classloader effectively billions? No: per container per name. Also GOF Singleton pattern ≠ Spring singleton."

---

## A5. Bean lifecycle — full ordered list (memorize, interviewers probe gaps)

**Answer ( execution order):**

1. **Load bean definition** (scan / config → `BeanDefinition` in registry)
2. ** instantiation** (constructor / factory method)
3. **Populate properties** (DI happens here — @Autowired fields/setters resolved)
4. ** Aware interfaces** (in order): `BeanNameAware.setBeanName()` → `BeanClassLoaderAware` → `BeanFactoryAware` → `EnvironmentAware` → `ApplicationContextAware` (and other *Aware set)
5. ** postProcessBeforeInitialization**: especially `CommonAnnotationBeanPostProcessor` (handles `@PostConstruct`) and `ApplicationContextAwareProcessor`
6. ** init callbacks in order**: `@PostConstruct` → `InitializingBean.afterPropertiesSet()` → custom `@Bean(initMethod="...")`
7. ** postProcessAfterInitialization**: key here — **AOP proxy creation** (`AnnotationAwareAspectJAutoProxyCreator`, transaction proxy) — so the bean that goes into the container is usually a **proxy**, not the raw instance
8. ** Bean in use** (application runs)
9. ** destroy callbacks (reverse-ish order on shutdown)**: `@PreDestroy` → `DisposableBean.destroy()` → custom `destroyMethod` (for singletons only; prototypes are never managed for destruction)

```java
@Component
class Life implements BeanNameAware, InitializingBean, DisposableBean {
    public Life()                { System.out.println("1. constructor"); }
    public void setName(String n) { /* 4 BeanNameAware */ }
    @PostConstruct void pc()     { /* 6a init */ }
    public void afterPropertiesSet() { /* 6b init */ }
    @PreDestroy void pd()        { /* 9a destroy */ }
    public void destroy()        { /* 9b destroy */ }
}
```

**Trap:** "**Where does the proxy get created?** — in step 7, postProcessAfterInitialization — that's why `@PostConstruct` runs *before* the proxy exists, which relates to why calling `@Transactional` methods from `@PostConstruct` won't be transactional."

---

## A6. @Component vs @Service vs @Repository vs @Controller vs @RestController

**Answer:** All are **stereotype annotations** — all become beans via component scanning; @Component is the generic meta-annotation. The named ones *add semantics*:

| Annotation | Semantic | Extra behavior |
|---|---|---|
| `@Component` | Generic managed bean | None |
| `@Service` | Business-logic layer | None today — but marks candidate for AOP/transaction semantics, improves readability |
| `@Repository` | Persistence layer | **Exception translation**: converts vendor `SQLException/DataAccessException-family` into Spring's consistent `DataAccessException` hierarchy via `PersistenceExceptionTranslationPostProcessor` |
| `@Controller` | Web layer, returns views | Pairs with `@ResponseBody` method-level |
| `@RestController` | Web layer, REST | `@Controller` + `@ResponseBody` on class → all methods write to response body |

```java
@Target(ElementType.TYPE) @Retention(RetentionPolicy.RUNTIME)
@Component   // ← meta-annotation: this is why @Service "is a" @Component
public @interface Service { ... }
```

**Trap:** "Can I use @Component on a controller?" — Yes it'll be scanned and mapped, fine technically; but @RestController gives you the @ResponseBody semantics, so no.

---

## A7. Autowiring modes and the three injection types

**Answer:** Injection types:

1. **Constructor injection** *(preferred — see A8)*: dependencies passed at construction; final fields possible.
2. **Setter injection**: optional / re-configurable dependencies.
3. **Field injection**: `@Autowired` on the field — reflection, shortest but worst for testability.

Disambiguation when multiple beans of same type match:
- **@Qualifier("beanName")** — explicit pick.
- **@Primary** — default winner when conflict (Qualifier beats Primary).
- `@Value("${key:default}")` — inject property, config, or SpEL — not bean injection.
- Collection injection: inject `List<PayMode>` → all beans of type, ordered via `@Order`.

```java
@Service
@RequiredArgsConstructor            // Lombok generates the constructor
public class PaymentService {
    private final PaymentGateway gateway;     // primary
    @Value("${payment.retry.count:3}") private int retries;
}
```

---

## A8. Why is constructor injection preferred over field injection? (asked with a smile — it's a trap for juniors)

**Answer:**
1. **Immutability** — fields can be `final`, dependencies can't be mutated after creation.
2. **Testability** — test with plain `new Service(mockRepo)` — no Spring context, no reflection utils (`ReflectionTestUtils` never needed).
3. **Fail-fast & complete-object guarantee** — the container cannot instantiate the bean unless all required dependencies are provided; no half-constructed bean ever escapes.
4. **Circular dependency detection at startup** — with constructor injection, a true circular cycle fails at boot instead of lurking; field/setter injection silently hides cycles (see A9).
5. **Design smell detector** — if a class has 8 constructor params, the design screams (class doing too much). Field injection hides that smell.
6. Works without Spring context in unit tests; aligns with Kotlin/Lombok idioms.

**Rule of thumb:** required deps → constructor; optional deps → setter; **never** field in production code.

**Trap:** "What if two dependencies mutually reference each other via constructor injection?" — unsolvable cycle → startup failure `BeanCurrentlyInCreationException` — that's a *feature*, not a bug.

---

## A9. Circular dependency — how does Spring handle it? When can't it?

**Answer:** Detection: Spring marks each bean "currently in creation" in a `DefaultSingletonBeanRegistry` map. If bean A needs B while B is still under construction and A is requested again → `BeanCurrentlyInCreationException` / "The dependencies of some of the beans form a cycle" at startup.

Resolution options:
1. **Setter injection breaks the cycle** — with default singleton + `allowCircularReferences` (older Boot ≤2.5 allowed by default; **Boot 2.6+ disallows circular references by default** → `spring.main.allow-circular-references=true` to opt back in): A is partially created, exposed early via a *barely-populated* reference (early singleton exposure through `singletonFactories`三级缓存 style three-level cache), B completes, A's setter gets populated.
2. **The real fix is design**: refactor the cycle — extract the shared collaborator into C, or make one side lazy (`@Lazy` injects a proxy resolved on first use), or move to event-driven coupling.
3. Field injection hides cycles instead of failing fast — another reason to prefer constructor injection.

**Trap:** "Why does Boot 2.6+ forbid circular references by default?" — because cycles are almost always architectural bugs; fail fast > runtime weirdness.

---

## A10. @Configuration + @Bean + @ComponentScan + @Import — how does Java config work?

**Answer:**
- `@Configuration` marks a class as a source of bean definitions. Its **CGLIB-subclassed proxy** intercepts `@Bean` method calls so that *calling `beanMethod()` from inside another `@Bean` returns the same singleton* (`proxyBeanMethods=false` disables this in Boot for leaner startup — then inter-@Bean calls create new instances).
- `@Bean` on a method: return value is a bean; method name = bean name; params are auto-injected.
- `@ComponentScan` / `@ComponentScanning` tells where to find stereotypes: basePackages or spec from `@SpringBootApplication` default = sub-packages of the main class.
- `@Import(SomeConfig.class)` composes configs without re-scanning; `@Import(SelectorClass)` for dynamic registration (used internally by `@EnableAutoConfiguration`).

```java
@Configuration
public class BankConfig {
    @Bean RestTemplate restTemplate(RestTemplateBuilder b) { return b.build(); } // name="restTemplate"
    @Bean ObjectMapper jacksonObjectMapper(...) { ... }
}
```

**Trap:** "Why can I call `userRepository()` from `userService()` inside the same @Configuration and get a singleton?" — because of the CGLIB proxy (intercepted method, container lookup). Good whiteboard moment.

---

## A11. Bean definition styles — XML vs annotation vs Java config

| Style | Source | Modern? |
|---|---|---|
| XML (`<bean class="...">`) | `ClassPathXmlApplicationContext` | Legacy — big banks may still have! Say you've seen it and can convert it to annotations. |
| Annotation stereotypes + `@Autowired` | `AnnotationConfigApplicationContext` | Common |
| Java config `@Configuration`/`@Bean` | `AnnotationConfigApplicationContext` | Preferred for 3rd-party beans |
| Boot starters + auto-config | `SpringApplication.run()` | Default today; XML replaced by `@ConfigurationProperties` + `@Bean` |

**Banking tip:** "In a customization project you may *inherit* legacy XML config; knowing both lets me migrate incrementally — `@ImportResource("classpath:legacy.xml")` lets XML and Java config coexist during migration."

---

## A12. ApplicationEvent / event-listener pattern — decoupling within the app

**Answer:** Spring's built-in ** Observer pattern**: publisher emits `ApplicationEvent`, any `@EventListener` (or `ApplicationListener<T>`) in the same context receives it. Great for: audit logging, notification, cache invalidation, side effects after commit.

```java
public record LowBalanceEvent(String accountNo, BigDecimal bal) {}

@Service @RequiredArgsConstructor
public class AccountService {
    private final ApplicationEventPublisher publisher;
    @Transactional
    public void debit(...) {
        ... repo.save(...);
        if (bal.compareTo(min).lt) publisher.publishEvent(new LowBalanceEvent(acct, bal));
    }
}
@Component
class Alerts {
    @EventListener                       // synchronous, same thread
    void alert(LowBalanceEvent e) { sendSMS(e); }

    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)  // runs only if tx commits
    void audit(LowBalanceEvent e) { writeAuditExport(e); }
}
```

Key nuance for interviews: **default listener is synchronous and same-transaction** — if you need async, `@Async` on the listener; if you need after-commit only, use `@TransactionalEventListener(AFTER_COMMIT)` (famous for " sending email after transaction commits — but a rollback never triggers it and it's silent if no transaction is active unless `fallbackExecution=true`").

---

## A13. AOP — concepts + proxy mechanism (concise but complete)

**Answer:** AOP = modularizing **cross-cutting concerns** (logging, security, tx, audit) into **Aspects** applied via proxies.

| Term | Meaning |
|---|---|
| Aspect | a class encapsulating cross-cutting logic (`@Aspect`) |
| JoinPoint | a point in program execution where advice *can* run — a method call |
| Pointcut | expression selecting which JoinPoints (`execution(* com.idbi..service.*.*(..))`) |
| Advice | action taken: **@Before**, **@After (finally)**, **@AfterReturning**, **@AfterThrowing**, **@Around** (most powerful — can replace/short-circuit) |
| Weaving | injecting advice: compile-time (AspectJ), classload-time, or **runtime (Spring — via proxy)** |

Proxy mechanics:
- **JDK dynamic proxy** (default when target implements ≥1 interface): interface-based, java.lang.reflect.Proxy — advise only interface methods.
- **CGLIB** (when no interface, or `proxyTargetClass=true` — Boot 2+ default): subclass generation — cannot proxy `final` classes/`final` methods (advice skipped silently!), nor constructors.
- Self-invocation (calling `this.method()`) **bypasses the proxy → advice doesn't run** — this bites `@Transactional` too (see A15).的广告
- `JoinPoint.getArgs()`, `ProceedingJoinPoint.proceed()` power @Around (timing, retry, masking audit logs of PII — nice banking flavor).

```java
@Aspect @Component
@Around("execution(* com.idbi.intech..service.*.debit*(..))")
public Object audit(ProceedingJoinPoint pjp) throws Throwable {
    long t0 = System.nanoTime();
    try { return pjp.proceed(); }
    finally { logAudit(pjp.getSignature(), System.nanoTime() - t0); }
}
```

**Traps:** "Why doesn't @Transactional work when I call it from a sibling method in the same class?" — self-invocation skips proxy. "Why didn't my aspect log a private method?" — CGLIB proxies only public/protected non-final; and final methods can't be overridden.

---

## A14. Transaction management — Programmatic vs declarative, PlatformTransactionManager

**Answer:** Spring's transaction abstraction decouples tx API (JPA/Hibernate/JDBC/JTA) from your code via a **`PlatformTransactionManager`** (Boot 3 uses its **`TransactionManager`** alias, implemented by `JpaTransactionManager` for JPA apps, auto-configured by Boot).

- **Declarative** (`@Transactional`) — container/proxy handles begin/commit/rollback.
- **Programmatic** — `TransactionTemplate.execute(status -> {...})` or `PlatformTransactionManager` for fine-grained (e.g., tx *part* of a method).
- **JTA** — distributed/multi-resource (rare; in banking multi-DB you'd see it with Atomikos or an app-server TM).

**Wrong without propagation/isolation knowledge = red flag.** Master A15.

---

## A15. @Transactional internals — propagation, isolation, rollbackFor, self-invocation (MUST-KNOW)

**Answer:** Method annotated → at bean creation (lifecycle step 7) Spring creates a **proxy** (JDK or CGLIB). On invocation the proxy's `TransactionInterceptor`:
1. gets a `PlatformTransactionManager` (e.g., `JpaTransactionManager`),
2. decides: reuse existing tx or start new (propagation),
3. binds a connection (`TransactionSynchronizationManager` — thread-bound),
4. invokes the real method,
5. **exception?** → identical to SQLException/DataAccessException → rollback (unless rollbackFor excludes or checked-exclude rule says otherwise), else commit,
6. cleans up, resets thread-local, releases connection to pool.

### Propagation (what happens when method A calls `@Transactional` method B)

| Propagation | Behavior |
|---|---|
| **REQUIRED** (default) | Join existing tx, else create one |
| **REQUIRES_NEW** | **Suspend** outer tx, start a brand-new independent one — inner commits/rollbacks independently; inner rollback doesn't roll outer back, but a hw failure in inner that bubbles out can still fail the outer commit |
| **NESTED** | Savepoint inside current tx — inner rolls back to savepoint; **outer decides final outcome** |
| SUPPORTS | Use tx if exists, else run non-transactional |
| NOT_SUPPORTED | Suspend existing, run non-tx |
| MANDATORY | Must have existing tx — else throws |
| NEVER | Must have no tx — else throws |

### Isolation (how much one tx sees of others)

| Level | Dirty read | Non-repeatable read | Phantom read |
|---|---|---|---|
| READ_UNCOMMITTED | yes | yes | yes |
| **READ_COMMITTED** (Oracle/Postgres default) | no | yes | yes |
| **REPEATABLE_READ** (MySQL InnoDB default) | no | no | yes-ish (InnoDB MVCC largely prevents) |
| SERIALIZABLE | no | no | no |

### Other attributes
- `readOnly=true` — hint (flush mode/optimization; enforces read-only on JDBC).
- `timeout` — rollback if exceeded (beware `@Transactional(timeout=..)` per-method).
- `rollbackFor` / `noRollbackFor` — **default: rollback on unchecked (RuntimeException/Error) only**; checked exceptions → *commit* unless `rollbackFor`.

```java
@Service
public class FundTransferService {
    @Transactional(rollbackFor = Exception.class, isolation = Isolation.READ_COMMITTED)
    public TransferReceipt transfer(String from, String to, BigDecimal amt) {
        Account src = debitBalance(from, amt);
        Account dst = creditBalance(to, amt);
        txRepo.save(TxLog.of(from, to, amt, debit, credit));       // atomic with both! no partial transfer ever
        // limit breach → throw BusinessException → ALL rolls back (see rollbackFor)
        return receipt;
    }
}
```

### The classic pitfall (memorize & quote verbatim)
> **Self-invocation:** calling `this.nonTransactionalWithoutProxy()` from inside another method of the same bean **bypasses the proxy**, so no transaction is started at all — even though the method carries `@Transactional`. Fixes: move it to another bean, inject self-proxy (`@Lazy self` or `AopContext.currentProxy()`), or restructure.

**Other traps:**
- `@Transactional` on a **private** method → silently ignored (proxy can't override private).
- `@Transactional` on a non-public method in a class → default no tx in Spring 6 ("transactional only public") unless configured.
- `@Transactional` on a controller method → works but ugly; also not recommended by default.
- `@Transactional(readOnly=true)` on a JPA method **will still** open a tx — plus it's a *hint*, not a guarantee your flushes are skipped (with `flush=...`).
- Propagation **REQUIRES_NEW inside same class via self-call** → ignored (same reason).
- "Is @Transactional required for a single JPA `save()`?" — no — `SimpleJpaRepository.save` is itself `@Transactional`, but for *multiple* operations atomicity you must wrap them.

---

## A16. What is the difference between @Transactional at class level vs method level? Attribute merge?

**Answer:** Class-level applies to all public methods; method-level overrides for that method. There's no "merge" of individual attributes — method's annotation wins entirely for that method. (Traps: "A class is `@Transactional(readOnly=true)` and one method says `@Transactional(readOnly=false)`. What happens? — Only the *method's* values apply; class-level attributes do not merge in.")

---

## A17. Where does Spring AOP stand in the lifecycle of the container? (middle-ground question)

**Answer:** `AnnotationAwareAspectJAutoProxyCreator` is a `BeanPostProcessor` that runs in the *postProcessAfterInitialization* stage (lifecycle step 7) — that's the same place transaction proxies get created. So **advice/transaction are attached after the bean's init callbacks have already run** — meaning `@PostConstruct` doesn't see the proxy. Good enough answer.

---

**Interviewer overall traps for Part A (extras):**
- "What does `@Primary` vs `@Qualifier` precedence look like when both are present?" — Qualifier wins if explicit; @Primary is the default among the rest.
- "Can a bean be singleton and still be mutated safely in a web request?" — Only if stateless or synchronized; otherwise use request scope or design around ThreadLocal.
- "Have you used `BeanPostProcessor`?" — it's the mechanism behind `@Autowired` (`AutowiredAnnotationBeanPostProcessor`), AOP proxies, and `@PostConstruct` (`CommonAnnotationBeanPostProcessor`) — say you know that and you sound senior.

---

# PART B — SPRING MVC + REST (know the flow cold)

## B1. DispatcherServlet — what it is, why it exists

**Answer:** `DispatcherServlet` is Spring MVC's single **front controller** (`Servlet` implementing `interface`). Everything of Spring MVC hangs off it: it intercepts every request, resolves the handler, runs interceptors, invokes the controller, resolves exceptions and views. Register with `/` (default in Boot, mapped in `DispatcherServletAutoConfiguration`; `web.xml` in legacy apps).

```java
// what Boot does behind the scenes:
@Bean ServletRegistrationBean<DispatcherServlet> dispatcherServlet(...) { ... }
```

---

## B2. DispatcherServlet request lifecycle — END-TO-END (mouth it as a numbered box)

**Internal flow (a request hitting `GET /accounts/42`):**

1. `request → Tomcat → Filter chain (servlet Filters: Spring Security, CORS, CharacterEncoding, OncePerRequestFilter)` — before servlet.
2. `DispatcherServlet.doDispatch()` invoked (front controller). Gets the **`HandlerMapping`** — `RequestMappingHandlerMapping` matches `@RequestMapping("/accounts/{id}")` → returns a `HandlerExecutionChain` = handler method (a `HandlerMethod`) + any interceptors (`HandlerInterceptor`).
3. **preHandle()** on interceptors (in order). If returns false → request ends here.
4. `DispatcherServlet` asks **`HandlerAdapter`** — `RequestMappingHandlerAdapter` — which knows how to actually *invoke* a handler: resolves `@PathVariable`, `@RequestParam`, `@RequestBody` via **`HandlerMethodArgumentResolver`s**, runs validation.
5. **Your controller method runs.**
6. Return value processing:
   - **View-based:** `ModelAndView` → `ViewResolver` (JSP/Thymeleaf) → `view.render(model, request, response)` — HTML in response.
   - **@ResponseBody:** `HandlerMethodReturnValueHandler` (e.g., `RequestResponseBodyMethodProcessor`) kicks in → **`HttpMessageConverter`** (e.g., `MappingJackson2HttpMessageConverter`) serializes the object → `HttpEntityMethodProcessor` writes status/body → response directly, **no view at all**.
7. Interceptor **postHandle()** (view-based only — NOT called for @ResponseBody exceptions).
8. **Exception?** — jumps to `HandlerExceptionResolver` chain (if unhandled → `response.sendError` to the servlet container/`/error`, see B12).
9. Interceptor **afterCompletion()** always runs (view-based, also on exception), resources & thread-locals released, log MDC cleared.
10. Response goes back out through the filter chain → Tomcat → client.

*(For `@RestController`, compress steps 6→7 to: return object → message converter → body written → done — the model/view machinery is bypassed.)*

**Trap:** "Where exactly does @RequestBody get deserialized? — step 4, by `RequestResponseBodyMethodProcessor` using the Jackson converter, before your method runs." And "Where does @ResponseBody serialize? — step 6, after your method returns, by the same converter family."

---

## B3. @Controller vs @RestController — is it only sugar?

**Answer:** `@RestController` = `@Controller` + `@ResponseBody` at class level. That means every handler's return value is treated as an HTTP body (via message converters) instead of a view name resolved by `ViewResolver`. Mixing both in one class is legal — a `@Controller` can have `@ResponseBody` methods for an AJAX endpoint inside a server-rendered page (legacy bank CRUD apps often mix).

---

## B4. Mapping annotations — verbs + shorthand

| Annotation | HTTP verb |
|---|---|
| `@GetMapping` / `@PostMapping` / `@PutMapping` / `@DeleteMapping` / `@PatchMapping` | explicit verb |
| `@RequestMapping(value="/x", method=RequestMethod.POST)` | generic (historical) |

Useful modifiers on all of them: `consumes = MediaType.APPLICATION_JSON_VALUE` (restricts Content-Type — drives 415), `produces = "application/json"` (drives 406), `params`, `headers`, `value`/`path` list.

```java
@RestController
@RequestMapping("/api/v1/accounts")
public class AccountController {
    @PostMapping(consumes = "application/json", produces = "application/json")
    ResponseEntity<AccountDto> open(@Valid @RequestBody OpenAccountRequest req) { ... }
}
```

---

## B5. Handler annotations — @RequestParam vs @PathVariable vs @RequestBody vs @RequestHeader vs @ModelAttribute

| Annotation | Source | Example | Notes |
|---|---|---|---|
| `@PathVariable` | URI template segment | `/accounts/{id}` → `@PathVariable Long id` | name must match; missing → 404 via unmatched pattern, non-convertible → 400 TypeMismatch |
| `@RequestParam` | Query string / form params | `?branch=Mumbai&maxBal=50000` | `required`, `defaultValue`; practical for search/filter pagination |
| `@RequestBody` | raw request body | `@RequestBody AccountDto dto` | **consumed ONCE** (InputStream read!) — Jackson converts per Content-Type |
| `@RequestHeader` | HTTP header | `@RequestHeader("X-Correlation-Id") String cid` | `User-Agent`, `Authorization` etc. |
| `@ModelAttribute` | bind multi-value form/query data into object via setters | legacy form posting | uses setters, not Jackson; errors land in `BindingResult` |
| `@RequestPart` / `@RequestParam` for MultipartFile | multipart upload | KYC doc upload | @RequestPart for typed part |

```java
public AccountDto openAccount(
        @PathVariable("custId") Long custId,
        @RequestParam(value = "branch", defaultValue = "HO") String branch,
        @RequestHeader("X-Correlation-Id") String cid,
        @Valid @RequestBody OpenAccountRequest body) { ... }
```

**Traps:** "Two `@RequestBody` params in one method?" — illegal: the body stream is consumed once → `HttpMessageNotReadableException`/400. "POST form-encoded without @RequestBody but with @ModelAttribute" — standard binding path; Jackson never involved.

---

## B6. HttpMessageConverter + Jackson — internals (the *actual* mechanics of JSON in/out)

**Answer:** `HttpMessageConverter<T>` = contract: `canRead(Type, MediaType)` / `canWrite(...)` + `read`/`write`. Boot populates the converters per classpath: **Jackson present ⇒ `MappingJackson2HttpMessageConverter` for application/json**, plus StringHttpMessageConverter, ByteArray, form encoder etc.

Flow for `@ResponseBody AccountDto`:
1. Client's `Accept: application/json` → content negotiation (Boot 3 note: by default, content negotiation for a single path suffix like `/x.json` is DISABLED; only Accept header works; enable via config if needed).
2. Converter search order: `MappingJackson2HttpMessageConverter` wins for JSON.
3. Jackson serializes via `ObjectMapper`: getters/fields (configurable visibility), customizations from `Jackson2ObjectMapperBuilder` (Boot's — e.g., `FAIL_ON_UNKNOWN_PROPERTIES=false`, ISO-8601 by default, format enum as string, module registration: `JavaTimeModule` handles `LocalDate`(→"2026-10-28"), `Instant`).
4. `Content-Type: application/json`, charset → response written.

For `@RequestBody` reverse: **deserialization needs a no-arg constructor OR `@JsonCreator`/records** (Jackson auto-handles records via `PojoJacksonModule`).

Customizing:
- `Jackson2ObjectMapperBuilderCustomizer` / `@Bean ObjectMapper` — happy path (`spring.jackson.*` properties: date-format, default-property-inclusion: NON_NULL, serialization.indent_output...).
- `@JsonInclude`, `@JsonProperty`, `@JsonIgnore`, `@JsonSerialize`, `@JsonFormat(pattern="yyyy-MM-dd")` per field.
- `@ControllerAdvice` + `MappingJackson2HttpMessageConverter` bean for global PII masking of serialization (banking: mask account no, Aadhaar — good flavor).

**Traps:** "Your entity's lazy collection throws `LazyInitializationException` during Jackson serialization — why?" — Jackson walks the proxy after session closed; fix = fetch join / DTO / `@JsonIgnore` on the relation / `@JsonManagedReference/@JsonBackReference` (avoid infinite recursion too); also `Open Session In View` is anti-pattern (bound to request) but enabled **by default** in Boot unless `spring.jpa.open-in-view=false`.
- "Jackson infinite recursion on bidirectional entity?" — `@JsonManagedReference/@JsonBackReference` or DTOs.
- "`GET /accounts.json` returns 415 in Boot 3? (`person.json` used to work in Boot 2)" — suffix-based content negotiation removed; must use Accept.

---

## B7. ResponseEntity and why you should return it

**Answer:** Represents the *entire* HTTP response: status, headers, body. Preferred over raw return types when status depends on logic (201 with Location header, 204 no body, 409 conflict, ETag headers).

```java
return ResponseEntity.created(location)          // 201
                     .header("ETag", version)
                     .body(dto);
// otherwise: return new ResponseEntity<>(dto, HttpStatus.CONFLICT);  // 409
```

---

## B8. Exception handling chain — @ExceptionHandler vs @ControllerAdvice vs @RestControllerAdvice (know priority order)

**Answer:** Exceptions bubble: **method's own @ExceptionHandler → class-level @ExceptionHandler in same @Controller → @ControllerAdvice/@RestControllerAdvice class → `HandlerExceptionResolver` chain beyond** (`ExceptionHandlerExceptionResolver` for annotation path; `ResponseStatusExceptionResolver` for `@ResponseStatus`; `DefaultHandlerExceptionResolver` for standard situations). If none resolves → servlet container's error page → in Boot the `/error` forwarding → `BasicErrorController` rendering a generic JSON (`{"timestamp":...,"status":500,...}`).

- `@ExceptionHandler` — per controller class (or method inside advice class).
- `@ControllerAdvice` — global cross-cutting advice for all controllers (also can apply to subset via `basePackages`/`annotations`).
- `@RestControllerAdvice` = `@ControllerAdvice` + `@ResponseBody` → return JSON directly (the common REST catch-all).

```java
@RestControllerAdvice
public class GlobalExceptionHandler {
    @ExceptionHandler(MethodArgumentNotValidException.class)
    ProblemDetail onValidation(MethodArgumentNotValidException ex, HttpServletRequest req) {
        var pd = ProblemDetail.forStatusAndDetail(HttpStatus.BAD_REQUEST, "Validation failed");
        pd.setProperty("errors", ex.getBindingResult().getFieldErrors().stream()
                .map(e -> e.getField() + ": " + e.getDefaultMessage()).toList());
        return pd;                                 // RFC-7807 problem detail, Boot 3 idiom
    }
    @ExceptionHandler(AccountNotFoundException.class) →   404;
    @ExceptionHandler(DuplicateAccountException.class)   →   409;
    @ExceptionHandler(Exception.class)               →   500 + correlationId (don't leak stack)
}
```

**Trap:** "Two advices, one handles `Exception`, the other `AccountNotFoundException` — which handles a thrown `AccountNotFoundException`?" — the *most specific* handler type wins, regardless of advice order.

---

## B9. Content-Type vs Accept, and 406/415 causes (a real support ticket in life!)

**Answer:**
- **Content-Type** = what the client *sends* in the body. ConsumedBy `consumes=` in mapping, matched against `@RequestBody` converters. Mismatch → **415 Unsupported Media Type** (e.g., client posts XML but your endpoint only `consumes` JSON).
- **Accept** = what client *wants back*. Producer matched against `produces=` and converter `canWrite`. Converter can't produce that → **406 Not Acceptable**.
- Also 406 if Jackson can't serialize your returned type. Also springfox/swagger or gateways often set weird Accept causing 406.

---

## B10. Filters vs Interceptors — and OncePerRequestFilter

**Answer:**

| | Filter (javax/jakarta.servlet.Filter) | HandlerInterceptor (Spring) |
|---|---|---|
| Runs | in servlet container filter chain, before/after DispatcherServlet | inside DispatcherServlet, around handler execution |
| Knows handler/HandlerMethod? | No — servlet-level, no Spring context | Yes — can inspect `handlerMethod` |
| Use cases | Security (Spring Security filter chain!), CORS, encoding, request logging/id, XSS scrubbing | Auth context hydration, rate limiting per endpooint, timing/MDC,主题活动 |
| Can choose target? | No, applies to every request to the servlet | Yes — excludes/include via config |
| Spring-level info (locale, handler info, response body manipulation)? | limited | full |

```java
public class RequestIdFilter extends OncePerRequestFilter {     // guarantees once even on error forwarding!
    protected void doFilterInternal(...) { MDC.put("cid", UUID...); chain.doFilter(...); }
}
@Component
public class AuthInterceptor implements HandlerInterceptor {
    public boolean preHandle(req, res, handler) {
        if (handler instanceof HandlerMethod m) { ... }
        throw new ForbiddenException();                     // handled by B8 advice
    }
}
```

**Trap:** "`DispatcherServlet` renders error twice — filter ran twice, why?" — because on exception resolution forwarding to `/error` re-enters the servlet — `OncePerRequestFilter` exists partly for exactly this (checks a request attribute to avoid double-run).

---

## B11. REST conventions & status codes (say them fluently)

| Code | Meaning | Banking example |
|---|---|---|
| 200 OK | success with body | GET /accounts/{id} |
| **201 Created** | created + `Location` header | POST /accounts → `/accounts/12345` |
| **204 No Content** | success, no body | DELETE |
| **400 Bad Request** | syntactically invalid input, validation | negative amount, malformed JSON |
| **401 Unauthorized** | **not authenticated** (misspelled "Unauthenticated" — good trap to point out) | missing/invalid token |
| **403 Forbidden** | authenticated but not allowed | teller editing another branch's account |
| **404 Not Found** | no such resource | wrong account no |
| **409 Conflict** | state conflict | duplicate account/channel already active |
| **415** | unsupported media type | XML to JSON endpoint |
| **422 Unprocessable** | valid syntax, business validation failed (semantic) | insufficient funds at request validation layer |
| **500** | server fault | NullPexample in your code |
| 503 | service down | DB pool exhausted — good argument for actuator health |

Also useful: **Idempotency** — GET/PUT/DELETE idempotent, POST not; banking APIs often require **Idempotency-Key header** on POST /payment so retries don't double-debit (great line in an interview).

---

## B12. REST vs SOAP — asked constantly in banking shops!

| | REST | SOAP |
|---|---|---|
| Protocol vs style | architectural style over HTTP verbs | strict protocol (XML envelope) |
| Payload | JSON (light) | XML, verbose |
| Standards | none (conventions) | WSDL, WS-Security, WS-Addressing |
| Security | HTTPS/OAuth/JWT | enterprise **WS-Security** (message-level signatures) — banks with core-banking/service bus often still speak it |
| Contract | OpenAPI/Swagger (informational) | WSDL (strict codegen) |
| Transport | HTTP | HTTP, SMTP, JMS |

**Answer line:** "Banks still run a lot of SOAP internally for core-banking integrations; I can build REST on top of it or expose REST wrappers — I know JAX-WS exists if I need to touch it."

---

## B13. API versioning (customization angle — never break existing clients)

**Answer:** Approaches:
1. **URI** (most common, most visible): `/api/v1/accounts`.
2. **Header** (`Accept-Version: v2` or custom `X-Api-Version`).
3. **Media-type parameterization** (`Accept: application/vnd.idbi.accounts+json;v=2`).
4. Query param (`?version=2`) — discouraged.

Spring implementation: separate controller mappings per version (`@RequestMapping("/api/v1/...") path prefix on class), or `HeaderRequestMapping`-style custom condition, or `ApiVersionRequestCondition` (custom `RequestMappingHandlerMapping`!). In Boot 3.4+/Spring Framework 6.2 there's `@RequestMapping(version="1.1")` with `@ApiVersion` support.

**Customization story:** "In a production support/customization role the #1 rule I follow is: **a deployed client contract (URL/shape) is sacred**. New behavior → version up or additive optional fields only; deprecate with notice after openapi/analysis, keep backward-compat shim layer."

---

## B14. HATEOAS — one paragraph, don't oversell

**Answer:** Level 3 of Richardson Maturity Model — response contains navigation links (the API tells the client what it can do next): `{"balance": 500, "_links": {"self": {"href": "/accounts/1"}, "transfer": {"href": "/accounts/1/transfers"}}}` — Spring HATEOAS (`EntityModel`, `WebMvcLinkBuilder.linkTo(methodOn(...)).slash(id).withSelfRel()`). Pragmatic line: "Full HATEOAS rarely ships in enterprise projects; I'd know it exists and can use `EntityModel` if a spec asks."

---

## B15. CORS — how it really works, and @CrossOrigin / CorsFilter internals (frequently mishandled!)

**Answer:** CORS = browser **enforced** security policy: cross-origin JS fetch is first *blocked* unless response carries correct `Access-Control-Allow-Origin` headers.

1. For non-"simple" requests (e.g., methods other than GET/HEAD/POST, custom headers, non-simple Content-Type like application/json!) the browser sends a **preflight OPTIONS** first.
2. Server must reply with `Access-Control-Allow-Origin`, `-Allow-Methods`, `-Allow-Headers`, `-Allow-Credentials` + `Access-Control-Max-Age` (cache).
3. The `CorsProcessor` (`DefaultCorsProcessor`) in Spring's `CorsFilter` / `@CrossOrigin` answers the OPTIONS and adds headers on the real request.

Mechanisms (choose ONE):
- **@CrossOrigin** on controller/method — per endpoint; useful for one-off legacy.
- `WebMvcConfigurer#addCorsMappings` — global per-path policy with allowed origins config.
- **`CorsFilter` bean / `CorsConfigurationSource`** — required inside Spring Security chain (`http.cors()`) — remember Security filter takes priority, so a naked `@CrossOrigin` may not work under security.
- Common trap: `allowedOrigins("https://x.com")` + `allowCredentials(true)` → can't be `*` (must set explicit origin).

---

**Interviewer overall traps for Part B:**
- "In `@ResponseBody` flow, does the ViewResolver even exist?" — bypassed entirely.
- "Where do interceptors log timing, and where does servlet filter go?" — filter is before DispatcherServlet, safer for request/response wrapping; interceptor can vary per controller.
- "Two converters can both handle JSON — how does Spring pick?" — converter list ordering; Jackson is normally appended first by Boot's `WebMvcConfigurationSupport#addDefaultHttpMessageConverters` order per classpath.
- "Why is my POST returning 415 for form-data?" — missing/intended `consumes` or the client didn't set Content-Type — the classic support ticket.

---

# PART C — SPRING BOOT (deep + practical)

## C1. What does Spring Boot add over plain Spring?

**Answer (one breath):** Boot is an **opinionated layer on Spring** that removes boilerplate:
1. **Starters** — curated dependency lists (`spring-boot-starter-web` = web-mvc + jackson + tomcat + validation...) ending version conflicts/dependency hell.
2. **Auto-configuration** — analyzes the classpath + your beans and *intelligently* configures default beans (DataSource, Hibernate, Web MVC, security, jackson...).
3. **Embedded server** — Tomcat/Jetty/Undertow inside the jar → `java -jar app.jar` (no deploy to an app server).
4. **Production features** — actuator (health/metrics/env), externalized config, profiles, logging defaults, metrics (`Micrometer`), test slices, DevTools.
5. **CLI + build tooling** — parent POM dependency management, `spring-boot-maven-plugin` repackage, Docker layer-friendly jars.

Distinctly *not-a-framework-replacement*: it configures Spring, it doesn't replace Spring MVC/JPA.

---

## C2. @SpringBootApplication decomposition and how it works (PRECISION TEST)

**Answer:**

```java
@SpringBootConfiguration        // is @Configuration, restricted to one per app
@EnableAutoConfiguration        // magic begin
@ComponentScan(excludeFilters = { @Filter(type = CUSTOM, classes = TypeExcludeFilter.class), ... })
public @interface SpringBootApplication { }   // plus scanBasePackages, exclude, excludeName
```

- `@SpringBootConfiguration` — a `@Configuration` alias (exactly one per app, the entry).
- `@ComponentScan` — scans the *main class's package and sub-packages* (why your beanIs missing if it lives outside / in a sibling package — the #1 new-hire bug!).
- `@EnableAutoConfiguration` — imports **`AutoConfigurationImportSelector`** which:
  1. reads candidate auto-config class names from `META-INF/spring/org.springframework.boot.autoconfigure.AutoConfiguration.imports` (one FQCN per line — **Boot 3**) ;
  2. (Boot 2 and older: from **`spring.factories`** key `org.springframework.boot.autoconfigure.EnableAutoConfiguration` — *deprecated and removed in Boot 3*);
  3. filters them through the **condition classes** (`@ConditionalOnClass(HikariDataSource.class)` → candidate kept only if the class is on the classpath);
  4. applies `AutoConfigurationImportFilter`s and finally registers only the surviving configuration classes' `@Bean` methods.

`AutoConfiguration.imports` excerpt (Boot 3, real look):
```
org.springframework.boot.autoconfigure.jdbc.DataSourceAutoConfiguration
org.springframework.boot.autoconfigure.orm.jpa.HibernateJpaAutoConfiguration
org.springframework.boot.autoconfigure.web.servlet.ServletWebServerFactoryAutoConfiguration
...
```

---

## C3. Key @Conditional annotations — the brain of auto-config

| Annotation | Meaning |
|---|---|
| `@ConditionalOnClass(X.class)` | bean registered ONLY if X on classpath (that's how swapping Tomcat→Jetty works) |
| `@ConditionalOnMissingBean(X.class)` | registered ONLY if user hasn't defined their own — **gives users the veto**, this is why defining a bean disables auto-config |
| `@ConditionalOnProperty(name="a.b", havingValue="true", matchIfMissing=true)` | config-driven |
| `@ConditionalOnWebApplication / OnJavaVersion / OnResource / OnMissingClass` | context conditions |
| `@Conditional(AwsCondition.class)` | custom class |

**Trap:** "If I define my own `ObjectMapper` bean, will Boot still customize Jackson?" — No — auto-config backs off (`@ConditionalOnMissingBean`), you lose Boot's sensible defaults unless you use `Jackson2ObjectMapperBuilderCustomizer` instead.

---

## C4. Exclusions — how to turn off an auto-configuration

**Answer:**
```java
@SpringBootApplication(exclude = { DataSourceAutoConfiguration.class })
// or application.properties:
spring.autoconfigure.exclude=com.zaxxer.hikari.DataSources,org.springframework.boot.autoconfigure.liquibase.LiquibaseAutoConfiguration
```
Because every auto-config is `@ConditionalOnMissingBean`-gated in the chain, excluding the class is the *blunt* path; the polite path is providing your own beans.

---

## C5. How DataSource / Tomcat get auto-configured — narrate it

**Answer (Tomcat):** `ServletWebServerFactoryAutoConfiguration` imports `EmbeddedTomcat` (annotated `@ConditionalOnClass({Servlet.class, Tomcat.class})`) — since `spring-boot-starter-web` pulls `spring-boot-starter-tomcat`, Tomcat.class is present → a `TomcatServletWebServerFactory` bean is created (`@ConditionalOnMissingBean(value = ServletWebServerFactory.class)`) → on startup, `ServletWebServerApplicationContext` calls `factory.getWebServer()` → Tomcat starts on the configured port, and `DispatcherServletAutoConfiguration` registers DispatcherServlet with URL `/`.

**DataSource:** `DataSourceAutoConfiguration` + `DataSourceProperties` reads `spring.datasource.*`. It then grabs whatever a connection pool exists on the classpath, in order: **HikariCP → Tomcat-JDBC → DBCP2**; for Hikari (Boot's default since v2) it builds a `HikariDataSource` with your JDBC URL/username/pool props. Then `HibernateJpaAutoConfiguration` wires it as `LocalContainerEntityManagerFactoryBean` + `JpaVendorAdapter(Hibernate backed)` + `JpaTransactionManager`. `@ConditionalOnMissingBean` everywhere — define your own `DataSource` and Boot steps aside.

---

## C6. Embedded server — swap Tomcat for Jetty/Undertow, change port context path

```xml
<dependency>
  <groupId>org.springframework.boot</groupId><artifactId>spring-boot-starter-web</artifactId>
  <exclusions><exclusion><groupId>org.springframework.boot</groupId><artifactId>spring-boot-starter-tomcat</artifactId></exclusion></exclusions>
</dependency>
<dependency><groupId>org.springframework.boot</groupId><artifactId>spring-boot-starter-jetty</artifactId></dependency>
```
Port/context: `server.port=8081`, `server.servlet.context-path=/idbi`, `server.shutdown=graceful` (nice for K8s rolling updates), `server.tomcat.threads.max=200`.

**Why it matters for banks:** "prod support — one luge `java -jar`, JDK version pinned; no app-server estate to upgrade."

---

## C7. @ConfigurationProperties vs @Value; relaxed binding

**Answer:**

| | @Value | @ConfigurationProperties |
|---|---|---|
| Binding | single key, SpEL-capable | **hierarchical prefix**, whole object |
| Relaxed binding | no (`ENV_NAME` ≠ `env-name` ≠ `envName` mismatch possible) | **yes** — `read-timeout`, `readTimeout`, `READ_TIMEOUT` all map to `readTimeout` |
| Validation | none | `@Validated` + `@NotNull` etc. fully supported |
| IDE support | weak | metadata (`spring-configuration-metadata.json`) + autocomplete |
| Suitability | quick one-off | **bulk typed configs** |

```java
@Component
@ConfigurationProperties(prefix = "bank.transfer")
@Validated
public record TransferProps(
    @NotNull BigDecimal maxPerTx,
    @Min(1) int maxRetries,
    List<String> allowedChannels) {}
# application.yml
bank:
  transfer:
    max-per-tx: 500000
    max-retries: 3
    allowed-channels: [NEFT, IMPS]
```

**Relaxed binding detail:** canonical kebab-case in yml, camelCase in Java, UPPER_SNAKE in env vars for Docker/K8s — all bind to the same field.

---

## C8. Profile-based YAML, property precedence (externalized config order)

**Answer:** `application.yml` (base) + `application-{profile}.yml` (login: `spring.profiles.active=prd`).

Spring Boot property source **precedence** (later overrides earlier — desc here means "wins" at the top):
1. **Command line args** (`--server.port=9090`) — highest!
2. `SPRING_APPLICATION_JSON` / OS env vars
3. **Profile-specific files** — `application-prd.yml`
4. `application.properties/yml` outside jar (config dir), then inside
5. `@PropertySource` specified
6. Default values (`@Value("${x:default}")`) — lowest.

**K8s banking flavor:** "In production we usually set config via ConfigMap mounted as env vars or command-line args; secrets remain env-injected, never inside the jar, so one image serves dev/uat/prd with different envs — a core 12-factor/`spring.config.import` pattern."

**Boot 3 extras:** `spring.config.import=optional:configserver:` for Config Server; profiles combinable with `---` YAML multi-doc.

---

## C9. Actuator — endpoints you must name + how to secure/harden it (prod-support gold)

**Answer:** Production monitoring out of the box (via `spring-boot-starter-actuator` + `micrometer` + `micrometer-registry-prometheus`). Default web-exposed endpoints: **only `/health`** in modern Boot; `/info`, `/metrics`, `/env` need exposure settings:

```yaml
management:
  endpoints:
    web:
      exposure.include: health,info,metrics,prometheus,env  # /env shows redacted props by default
  endpoint:
    health.show-details: when-authorized
    health.show-components: always
  server.port: 9090           # actuator on a SEPARATE management port — deviation best practice
```

| Endpoint | Use |
|---|---|
| `/health` | liveness/readiness — aggregates **HealthIndicators** (DataSource, disk, ping, Rabbit, Redis, Kafka, mail...) returned UP/DOWN |
| `/metrics` | Micrometer counters/gauges (`http.server.requests`, JVM heap, Hikari pool `hikaricp.connections.active`) |
| `/prometheus` | scrape format for Prometheus/Grafana |
| `/info` | app build info (`build.version`, from `spring.info.build`) |
| `/env` | property sources (secrets sanitized → kwargs replaced by `******`) |
| `/beans`, `/mappings`, `/configprops`, `/caches`, `/loggers`, `/heapdump`, `/threaddump`, `/shutdown` | diagnostics (disable in prod as needed) |

**Hardening:**
- Separate management port (`management.server.port`) + firewall/security-group allows only ops subnet → simplest workable split.
- `spring-boot-starter-security` — protect `/actuator/**` with RBAC (Ops role), leave `/actuator/health` unauthenticated for the K8s probe (fine-grained path rules).
- **Custom `HealthIndicator`**:
```java
@Component
public class CoreBankingHealthIndicator implements HealthIndicator {
    public Health health() {
        try { return CoreBankingGateway.ping() ? Health.up().withDetail("latencyMs", ms).build()
                                              : Health.down().withDetail("err", e.getMessage()).build(); }
        catch (Exception e) { return Health.down(e).build(); }
    }
}
```
- Custom `InfoContributor` / `Metrics Contributor` (e.g., gauge "transactions.pending").
- Enable health groups `management.endpoint.health.group.readiness.include=db,diskSpace` → `/actuator/health/readiness` for K8s probes (K8s-friendly in Boot 3: `management.endpoint.health.probes.enabled=true`).

**Story line:** "The `/health` shows DOWN the moment the core-banking gateway times out; I wired its HealthIndicator and an ops PagerDuty alert — this is exactly the kind of production-support work IDBI Intech expects."

---

## C10. DevTools — what it does, and why we exclude it from prod builds

**Answer:** `spring-boot-devtools` (dev-only artifact):
- Restarts app on classpath changes using **two classloaders** (base: libraries — unchanged; restart: app classes — reloadable) → restarts in seconds instead of a full boot.
- Disables template caching; enables H2 console.
- LiveReload browser auto-refresh; global config at `~/.spring-boot-devtools.properties`.
- Triggers via `Ctrl+F9`/`Build` in IDE.

Excluded by default when you `java -jar` a repackaged jar (Boot ignores it when adding to the fat jar as a lib → no accidental prod install), but still: declare it as `<optional>true</optional>`/`runtime scope` and Boot rolls it in only for IDE dev — plus `spring.devtools.restart.enabled=false` to turn off while testing restart-sensitive behavior.

---

## C11. Lazy vs eager bean initialization; spring.main.lazy-initialization

**Answer:**
```yaml
spring.main.lazy-initialization: true      # all beans lazy
spring.datasource.hikari... (beans own rules) @Lazy on bean or injection point
```
Pros of lazy: faster startup (great for local dev, big monolith), lower memory at boot. Cons: **fail-endsWith — beans instantiate on first HTTP hit instead of failing at deployment**, uneven first-request latency, config errors surface in production instead of at boot. **In a banking production-support role I'd keep eager (default) and be lazy only for heavy unused beans** — mismatch a failed boot at 6 pm deploy is worse than a slow start.

---

## C12. Why HikariCP by default — pool sizing (ask more often than it deserves!)

**Answer:** Since Boot 2, `spring-boot-starter-jdbc`/`-data-jpa` pulls **HikariCP** (bytecode-optimized, fastest pool). Defaults: `maximum-pool-size=10`, `connection-timeout=30s`, `idle-timeout=10min`, `max-lifetime=30min` (keep **lower than DB's wait_timeout**), `minimumIdle` defaults to = maximumPoolSize.

Guidance (the Hikari author's own rule):
- `pool ≈ cores * 2 + effective_spindle_count` — a small fixed pool usually beats a huge one; **a 20-50 conn pool for a normal OLTP app is already big**.
- Cluster: pool size * app instances **must stay < DB's max_connections** — this is the #1 classic Boot prod-support bug when scaling pods!

```yaml
spring:
  datasource:
    hikari:
      maximum-pool-size: 10
      minimum-idle: 10
      max-lifetime: 600000
      connection-timeout: 20000
      leak-detection-threshold: 60000        # logs "connection leak" stack — gold in prod
```
Diagnosing pool exhaustion via actuator `/metrics` (`hikaricp.connections.pending`) + `/threaddump` showing "waiting on getConnection".

---

## C13. Boot + JPA auto-config — what runs under the hood for spring-boot-starter-data-jpa

**Answer:** Stater brings hibernate-core, jakarta.persistence, spring-data-jpa, spring-aspects, jdbc. Boot's auto-config chain:
1. `DataSourceAutoConfiguration` (C5).
2. `HibernateJpaAutoConfiguration` — `LocalContainerEntityManagerFactoryBean` + Hibernate `JpaVendorAdapter`, dialect auto-detected, `spring.jpa.hibernate.ddl-auto` (validate in prod! `create-drop` was dev), `spring.jpa.properties.*` pass-through, physical naming strategy (`camelCase→snake_case` by Spring's implicit naming).
3. `JpaRepositoriesAutoConfiguration` — `@EnableJpaRepositories` equivalent; **every interface extending `JpaRepository` gets a SimpleJpaRepository implementation bean** (implementation via JDK proxy), plus `@Transactional` default on save/flush/delete methods and transactional read-only on finders.
4. `TransactionAutoConfiguration` — `JpaTransactionManager` + `@EnableTransactionManagement` semantics (the proxy is what makes your service `@Transactional` work).
5. `DataSourceInitialization` — `schema.sql/data.sql` (disable in prod!), or Flyway/Liquibase auto-config when present (_favorite for banking —版本-controlled DB schema_).

---

## C14. One-liner: how Boot differs from plain Spring

**Answer:** "Plain Spring says *'here's an empty IoC container, wire everything yourself'*. Boot says *'tell me what you want to do, I'll pick well-known defaults (Tomcat, Hikari, Jackson), wire it all from your classpath + yml, start an embedded server, and give you production endpoints — override anything you like because every default is `@ConditionalOnMissingBean`'*." (Opinionated auto-config, starters, embedded server, production features.)

---

## C15. Boot + REST CRUD — banking Account/Transaction example (whiteboard favorite — write this from memory)

### Entity + Repository
```java
@Entity
@Table(name = "account",
       indexes = @Index(name="idx_cust", columnList="customerId"))
public class Account {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    @Column(nullable = false, length = 20, unique = true)
    private String accountNumber;
    @Column(name = "customer_id", nullable = false)
    private Long customerId;
    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 10)
    private AccountType type;                 // SAVINGS, CURRENT
    @Column(precision = 19, scale = 2, nullable = false)
    private BigDecimal balance;
    @Version private Long version;            // optimistic locking — prevents double debit!
    @OneToMany(mappedBy = "account", cascade = CascadeType.ALL, orphanRemoval = true)
    private List<Transaction> txns = new ArrayList<>();
}

public interface AccountRepository extends JpaRepository<Account, Long> {
    Optional<Account> findByAccountNumber(String accNo);           // derived query
    List<Account> findByCustomerId(Long cid);
    @Query("select a from Account a where a.balance < :min and a.type = :type")
    List<Account> findLowBalance(@Param("min") BigDecimal min, @Param("type") AccountType t);
    @Query(value = "select * from account where branch = :br", nativeQuery = true)
    List<Account> byBranch(@Param("br") String branch);
    // @EntityGraph(attributePaths = "txns") — fight LazyInit when needed
}
```

### Service with @Transactional (+ optimistic locking flavor)
```java
@Service
@RequiredArgsConstructor
public class AccountService {
    private final AccountRepository repo;
    private final ApplicationEventPublisher events;

    @Transactional
    public AccountDto debit(String accNo, BigDecimal amt) {
        Account a = repo.findByAccountNumber(accNo)
                        .orElseThrow(() -> new AccountNotFoundException(accNo));   // → 404
        if (amt.compareTo(a.getBalance()) > 0)
            throw new InsufficientBalanceException(accNo);                          // → 422
        a.setBalance(a.getBalance().subtract(amt));
        Account saved = repo.save(a);        // @Version check → OptimisticLockException if concurrent
        events.publishEvent(new LowBalanceEvent(accNo, saved.getBalance()));        // after commit actually
        return AccountMapper.toDto(saved);
    }

    @Transactional(readOnly = true)      // read-only hint → optimization
    public Page<AccountDto> list(Pageable pageable) { return repo.findAll(pageable).map(AccountMapper::toDto); }
}
```

### DTO + manual mapper (MapStruct identical shape — mention both)
```java
public record AccountDto(String accountNumber, AccountType type, BigDecimal balance) {}
public class AccountMapper {
    public static AccountDto toDto(Account a) {
        return new AccountDto(a.getAccountNumber(), a.getType(), a.getBalance());
    }
}
// MapStruct:  @Mapper(componentModel = "spring") public interface AccountMapStruct { AccountDto toDto(Account a); }
// compile-time codegen, null safe, faster than ModelMapper (reflection).
```
**Why DTO and never the entity?** — avoids lazy-loading serialization bugs, breaks cycles, hides internal fields (@Version/@Id), independent API contract evolution, and **never leak customer PII by accident**.

### Controller with validation + pagination
```java
@RestController
@RequestMapping("/api/v1/accounts")
@RequiredArgsConstructor
@Validated
public class AccountController {
    private final AccountService service;

    @GetMapping(produces = MediaType.APPLICATION_JSON_VALUE)
    Page<AccountDto> list(@PageableDefault(size = 20, sort = "accountNumber") Pageable p,
                          @RequestParam(required = false) Long customerId) {
        return service.list(p);
    }

    @PostMapping
    ResponseEntity<AccountDto> open(@Valid @RequestBody OpenAccountRequest req, UriComponentsBuilder b) {
        AccountDto dto = service.open(req);
        return ResponseEntity.created(b.path("/api/v1/accounts/{accNo}")
                    .buildAndExpand(dto.accountNumber()).toUri()).body(dto);         // 201 + Location
    }

    @PostMapping("/{accNo}/debit")
    AccountDto debit(@PathVariable String accNo,
                     @Valid @RequestBody DebitRequest r) { return service.debit(accNo, r.amount()); }
}
public record DebitRequest( @NotNull @DecimalMin(value = "1.00") BigDecimal amount,
                            @Size(min = 1, max = 200) String narration ) {}
```

### Exception advice (B8 revisited concretely)
```java
@RestControllerAdvice
class ApiExceptionHandler {
    @ExceptionHandler(AccountNotFoundException.class)   // 404
    ProblemDetail notFound(AccountNotFoundException e) {
        return ProblemDetail.forStatusAndDetail(HttpStatus.NOT_FOUND, e.getMessage());
    }
    @ExceptionHandler(InsufficientBalanceException.class) // 422
    ProblemDetail unprocessable(InsufficientBalanceException e) {
        var pd = ProblemDetail.forStatusAndDetail(HttpStatus.UNPROCESSABLE_ENTITY, e.getMessage());
        pd.setProperty("code", "INSUF_BAL"); return pd;
    }
    @ExceptionHandler(MethodArgumentNotValidException.class)  // 400 with field errors map
    ProblemDetail badRequest(MethodArgumentNotValidException e) {
        var pd = ProblemDetail.forStatusAndDetail(HttpStatus.BAD_REQUEST, "Validation failed");
        pd.setProperty("errors", e.getBindingResult().getFieldErrors().stream()
                    .collect(Collectors.toMap(FieldError::getField, FieldError::getDefaultMessage, (a,b)->a)));
        return pd;
    }
    @ExceptionHandler(OptimisticLockingFailureException.class)   // 409
    ProblemDetail conflict(OptimisticLockingFailureException e) {
        return ProblemDetail.forStatusAndDetail(HttpStatus.CONFLICT, "Concurrent update, retry");
    }
}
```

### Validation tips
- `spring-boot-starter-validation` required (Boot 2.3+ no longer bundles Hibernate Validator with web starter!).
- `@NotNull` (any type), `@NotBlank` (trimmed non-empty string), `@Size(min,max)` (string/col), `@Min/@Max`, `@Email`, `@Pattern(regexp)` (IFSC format `^[A-Z]{4}0[A-Z0-9]{6}$` — banking flavor!), `@Positive`, custom ConstraintValidator for business rules like "debit ≤ balance".
- Method-level: `@Validated` on class + `@RequestParam @Min(0)`.
- `MethodArgumentNotValidException` for `@RequestBody` binding; `ConstraintViolationException` for `@Validated` methods — two handlers needed (classic trap).

---

## C16. JPA query techniques — derived, @Query, native, Specification

| Technique | Example | When |
|---|---|---|
| **Derived query methods** | `findByCustomerId`, `findByAccountNumberAndType`, `findByBalanceGreaterThanEqual(Pageable p)` | compile-time validation, no SQL; naming explosion if too many |
| **JPQL @Query** | `@Query("select a from Account a where a.balance < :m")` against entities/joins; supports UPDATE/DELETE + `@Modifying` + `clearAutomatically` | flexible with need to write |
| **Native SQL** | `@Query(value="select * from account where branch = :b", nativeQuery=true)` — with constructor projection or interface-based projection | reporting, vendor SQL (Connect By etc.) |
| **Specifications** | `repo.findAll(customerIdEqual.and(balanceBelow(5000)), page)` (extends `JpaSpecificationExecutor`) | dynamic where clauses driven by filter UIs! Clean combinable predicates |
| Projections | interface projection `List<NameBranchOnly> findDistinctBy...` | read-only, avoids entity fetch |
| Fetch join | `@Query("select distinct a from Account a join fetch a.txns")` / `@EntityGraph` | lazy-init fix |

**Spec skeleton for the "search accounts" filter panel:**
```java
public static Specification<Account> hasBranch(String br) {
    return (root, q, cb) -> br == null ? null : cb.equal(root.get("branch"), br);
}
// repo.findAll(Specification.where(hasBranch(br)).and(typeIs(t)), pageable);
```

---

## C17. Pagination — Pageable/Page/PageableDefault and client contract

**Answer:** `?page=0&size=20&sort=balance,desc` → handler param `Pageable` auto-resolved (Spring Data). Return `Page<AccountDto>` (Boot 3 page shape: `content/content/pageable/totalElements/totalPages/number/size/first/last`). For massive tables prefer `Slice` (avoids `count(*)`) — nice line for interviews. Guardrails: `spring.data.web.pageable.max-page-size`, disallow huge `size` values to prevent pile-up queries — a classic prod-support DoS.

---

## C18. Testing — @SpringBootTest vs @WebMvcTest vs @DataJpaTest vs MockMvc vs MockBean/@MockitoBean; Testcontainers one-liner

**Answer:**

| Slice | Scope | Loads | Speed |
|---|---|---|---|
| **@SpringBootTest** | Full context, all beans, real DB (by default datasource) | everything — slow but integration-grade | slowest |
| **@WebMvcTest(AccountController.class)** | Web layer only | `@Controller/@ControllerAdvice/@JsonComponent`, Dispatcher, converters; **NOT services/repos** | fast |
| **@DataJpaTest** | JPA layer only | repositories + embedded DB (swap via `@AutoConfigureTestDatabase(replace=NONE)`) + `@Transactional` rollback per test | fast |
| **@SpringBootTest(webEnvironment = RANDOM_PORT) + @TestRestTemplate/RestAssured** | full HTTP server up | everything | slowest but true end-to-end |
| **Testcontainers** | real DB (Postgres/MySQL/Kafka) in Docker recycled for tests — closest to prod | everything | slowest, most realistic |

```java
@WebMvcTest(AccountController.class)
class AccountControllerTest {
    @Autowired MockMvc mvc;
    // Modern Spring Boot 3.4+: @MockitoBean (replaces deprecated @MockBean, uses mockito-core's bean infra)
    @MockitoBean AccountService service;

    @Test void debit_returns_200_and_body() throws Exception {
        when(service.debit("A1", new BigDecimal("100"))).thenReturn(sample);
        mvc.perform(putJson("/api/v1/accounts/A1/debit", body))  // postJson...
           .andExpect(status().isOk())
           .andExpect(jsonPath("$.balance").value("500"));
        verify(service).debit("A1", new BigDecimal("100"));
    }
}
```
- **MockMvc** = the tool to call DispatcherServlet *in-process* without a real socket (used inside @WebMvcTest or auto-configured in @SpringBootTest).
- **@MockBean/@MockitoBean** replaces the real bean in the context with a Mockito mock (context-cache invalidation per user-config). Know also `@SpyBean`. (Spring Boot 3.4 changed `@MockBean` → `@MockitoBean` — mention it.)
- **MockMvc vs TestRestTemplate/RestAssured** = in-process vs real HTTP; choose MockMvc for unit, RestTemplate for e2e.
- **Unit test (plain JUnit + `@ExtendWith(MockitoExtension.class)`)** for service logic without Spring at all — the one I do daily.

**Testcontainers one-liner:** "`@Testcontainers` + `@Container PostgreSQLContainer` + `@DynamicPropertySource` overrides `spring.datasource.*` to point at the started container, so repository tests hit real Postgres SQL exactly like prod rather than H2 — critical when we use native queries/JSONB in banking schemas."
- Avoid **H2-only** tests masking dialect-specific bugs (first trap interviewers mention).
- `@DataJpaTest` default rolls back; add `@Commit` to test actual persist path.

---

## C19. Spring Boot internal HTTP request flow — extra "internal flow" box (put it in your interview answers)

**Internal flow — an HTTP request through a Boot app:**

1. `TCP connect → Tomcat NIO connector (pool of ~200 exec threads by default)`.
2. **Servlet Filter chain** — Spring Security (authn/authz; can end here with 401), CORS filter, character encoding, custom once-per-request filters (correlation ID).
3. `DispatcherServlet.doDispatch()`.
4. **HandlerInterceptor.preHandle()** (your rate-limit/MDC/auth hydration).
5. **Controller** (annotations resolved → Jackson reads @RequestBody — validation fires).
6. **Service layer** — `@Transactional` proxy opens/attaches a tx on **a HikariCP connection from the pool** (thread-bound `TransactionSynchronizationManager`).
7. **JPA/Hibernate** — dirty-checking at commit, generates SQL, executes against the connection; entity → DTO conversion while still inside the awake persistence context.
8. **Commit/rollback** (see A15 diagrams below); connection returned to pool.
9. Controller returns DTO → **HttpMessageConverter** (Jackson) → response JSON written.
10. **Interceptor.postHandle / afterCompletion**; filters close out; MDC cleared; Tomcat streams response.

**Trap context:** anything that makes step 7 hold the connection too long (N+1 queries, external API call inside the tx!) starves the pool — the classic "app hangs under load at 14:00, fine otherwise" support ticket. **The fix belongs to design: fetch then commit, do the remote call outside the tx.**

---

## C20. @Transactional commit/rollback internal flow (second "internal flow" box — say it exactly)

**Internal flow — a `@Transactional` method called from outside:**

1. Caller → **proxy** (`TransactionInterceptor.invoke`), never the raw bean.
2. Interceptor asks `PlatformTransactionManager.getTransaction(propagation)` → decides (A15 table).
3. If no tx exists: pool `.getConnection()` → `con.setAutoCommit(false)` → binds connection to thread via `TransactionSynchronizationManager` (thread-local).
4. Business method runs; every `repo.save` inside uses that same connection — Hibernate flushes at commit or at query-time when needed (flush-mode AUTO).
5. On normal return: `TransactionSynchronizationManager.getSynchronizations` run `beforeCommit/afterCommit` (ApplicationEvent AFTER_COMMIT fires here), `txManager.commit(status)` → `con.commit()`.
6. On RuntimeException/Error (or declared `rollbackFor`): caught by interceptor → marks **rollback-only** (`setRollbackOnly`) → on outer scope exit → `rollback()` + `DataAccessException` translation for vendor SQL codes (e.g., unique constraint ORA-00001 → `DataIntegrityViolationException`).
7. Inside a REQUIRES_NEW block while the outer rolls back? — inner commits, outer rolls back. Inside NESTED? — savepoint rolled back, outer decides the final outcome.
8. Resources cleaned: connection **returned to pool**, thread-local cleared — otherwise you leak. `rollback-only` checked at outer commit → if some deeper method marked it, you get `UnexpectedRollbackException` — classic gotcha, quote this!

**Traps:** "Service method A calls service method B (both @Transactional REQUIRED); B throws → does A's data roll back too?" — Yes, because the same tx is shared and marked rollback-only; A's commit will fail (`UnexpectedRollbackException`). To survive, B should be REQUIRES_NEW or wrap catch in `try/catch` + `setRollbackOnly` awareness.

---

## C21. Exception-handling resolution flow (third "internal flow" box)

**Internal flow — `throw new AccountNotFoundException()` from a service:**

1. Unwinds call stack with the exception (business layer → controller is passing through).
2. In DispatcherServlet, the `HandlerAdapter.wrap` catches it → **`processDispatchResult`** → asks `HandlerExceptionResolver` chain:
   a. `ExceptionHandlerExceptionResolver` — looks for the *most specific* matching `@ExceptionHandler` from: (i) the controller itself, then (ii) `@ControllerAdvice` classes in order of specificity (`@Order` respected).
   b. `ResponseStatusExceptionResolver` — if the exception carries `@ResponseStatus` or is a `ResponseStatusException`.
   c. `DefaultHandlerExceptionResolver` — for standard types (`MissingServletRequestParameterException`→400, `HttpRequestMethodNotSupportedException`→405, `HttpMediaTypeNotSupportedException`→415, etc.).
3. None matched → wrapped by `ResponseStatusException(500)`-like default flow → `sendError(500)` → **servlet error dispatch to `/error`** → `ErrorPageSecurityFilter`/Boot `BasicErrorController` renders the whitelabel JSON.
4. Rendered `ProblemDetail` → back to message converter → response.

**Sources for 500 in a Spring app:** uncaught runtime, Jackson serialization error mid-write (half-written chunks!), OOM, DB constraint not handled, actuator-hidden bugs. For **prod support, ALWAYS check: app log four-eyes on the correlationId → check DB pool via /metrics, check the whitelabel /error body for the "traceId" (Boot 3: use `server.error.include-stacktrace=on-param` or include-message settings) → root cause from stack in log not from response body (never leak internals).**

---

## C22. Production-support flavored Q&A (the actual job — integrate these!)

**Q1 — How do you debug a 500 from your API in production?**
1. Reproduce in mind from the request: get the **correlation ID** from response/log (we put UUID in MDC via filter).
2. Look at **structured logs** (`logback-spring.xml` with `${LOG_CORRELATION_ID}` in pattern) at ERROR/stack around the correlationId.
3. Check `management/metrics` (hikari pool, http.server.requests, JVM heap/GC), `management/threaddump` (pool exhaustion, blocked threads), `management/health` for DOWN indicators.
4. If it's DB — check constraint violations in DB logs; if external — check gateway timeouts and time the outer call outside tx.
5. If only intermittent — check thread starvation from a synchronized block, or `OptimisticLockException` retries.
6. Offer a short-term patch via property/flag (Boot lets me toggle with config), then a code fix with test.
7. Post-mortem: add validation/advice for that class of failure + alert on new metric.

**Q2 — How do you add a new endpoint without breaking existing clients? (customization angle!)**
- Additive-only change to an existing resource — old clients see extra fields/paths harmlessly, or new path/mailbox-versioned path for the new behavior.
- Keep DTO shape stable; introduce a separate DTO for new functionality rather than repurposing.
- Release behind a config flag (`@ConditionalOnProperty` conditional bean for the new controller) so we can turn it off without redeploy if something goes wrong.
- Contract test / smoke test for old clients as a git-pipeline gate; sha memory of OpenAPI diff.

**Q3 — Customer reports a slow screen intermittently. Steps?**
- Confirm with access/access logs timings: is it the network, the JVM, or DB? `/metrics` p95/p99 `http.server.requests`.
- `/threaddump` at the moment of slowness — look for waiting-on-connection from Hikari (pool exhausted) or N+1 in log (`select ... from txn where account_id = ?` × 500).
- Enable `spring.jpa.properties.hibernate.generate_statistics=true` for a short window in UAT replica.
- Likely fixes: fetch join/EntityGraph/dto projection, add index (measure with `EXPLAIN PLAN`), or a cache for the reference data.

**Q4 — App works in UAT, fails in prod with `NoSuchBeanDefinitionException`. Ideas?**
- Different profile config missing (`application-prd.yaml` overrides), env var vs yml casing/relaxed binding, or auto-config condition not matched (e.g., a dependency excluded only in prod, or feature flag `@ConditionalOnProperty` not set).
- Boot prints the **CONDITIONS EVALUATION REPORT** at startup with `--debug` → see exactly which auto-config was excluded and why — the first thing to check.

**Q5 —/actuator/health returns "DOWN" — no clues shown. What now?**
- Default `show-details=never` in prod — access via Ops-authenticated path with details, or set `management.endpoint.health.show-details=when-authorized` + Spring Security role; check each `HealthIndicator` — one DOWN makes whole DOWN; the K8s `readiness` group can exclude flaky things from killing the pod.

**Q6 — How do you safely deploy a patch/correct a bug in banking?**
- Config-first (property toggle, no code change): `@ConditionalOnProperty` beans, config for timeouts and pool sizes.
- Feature flag → gray release; versioned endpoints so the old behavior is one config switch away.
- Rollback is a redeploy of the previous image/droplet; DB migrations strictly FORWARD (Flyway/Liquibase) with defensive scripts, never destructive DDL in a single release.
- Runbook: what to check on startup (logs, /health, key metrics), what to check post-deploy (canary requests).

**Q7 — How to spot production memory leak / connection leak?**
- `/metrics`-graphed heap vs used over hours; Hikari `leak-detection-threshold` logs the stack of the guilty code; `jcmd GC.class_histogram`, actuator `/threaddump` for unclosed streams.
- Typical causes in Spring: devtools in prod, `@Transactional` holding connection across a long external call, DTO serialization of huge queries, unbounded caches.

---

# NON-QUESTION NOTES — things to sprinkle

- **Event publisher AFTER_COMMIT listener:** use for email/SMS after avoidable rollback — write code once, use often.
- **OpenAPI:** `springdoc-openapi-starter-webmvc-ui` → `/swagger-ui.html` + `/v3/api-docs`; auto-generated from code + `@Operation(summary=...)`; test your precedent-generation with `springdoc.swagger-ui.operationsSorter=method`.
- **spring-boot-starter-validation DEPENDS on being added** (Boot 2.3+ removed it from web starter) — classic trap question "why doesn't @Valid work?".
- **spring.jpa.open-in-view:** default true in Boot — views rendering outside tx see lazy cols; disable for correctness (`spring.jpa.open-in-view=false`) and get lazy-init exceptions, promoted to handled via DTOs/EntityGraph.
- **`ChatGPT-style` learning plan per topic:** write one piece of code per topic (as above), then narrate this file's "internal flow" boxes out loud twice.

---

# RAPID REVISION CHEAT SHEET (top 15 golden bullets)

1. **IoC** — container creates & wires; **DI** — the injection technique. `BeanFactory` = lazy basic container; `ApplicationContext` = full enterprise container (i18n, events, AOP).
2. **Bean lifecycle** — instantiate → properties/Aware → **postProcessBeforeInit** → @PostConstruct → afterPropertiesSet → initMethod → **postProcessAfterInit (AOP proxy created HERE)** → use → @PreDestroy → destroy → destroyMethod.
3. **Scope:** singleton = per-container, prototype = new each time and **no destroy callbacks**, request/session via web-aware context + scoped proxy for singleton-injecting-request.
4. **@Repository** adds exception translation (vendor SQL → `DataAccessException` hierarchy); **@RestController = @Controller + @ResponseBody**; @ComponentScan = **main class's package and sub-packages only**.
5. **Constructor injection** — final, testable, fail-fast, exposes circular conflicts; field injection is the anti-pattern.
6. **@Transactional proxy** — created in postProcessAfterInitialization → **self-invocation bypasses proxy (no tx!), private methods silently not transactional**.
7. **Propagation** — REQUIRED (share) / REQUIRES_NEW (suspend outer, independent commit) / NESTED (savepoint). **Isolation** — dirty/phantom/non-repeatable-read ladder, READ_COMMITTED, + @Transactional default rollback = unchecked only.
8. **DispatcherServlet flow** — filters → servlet → HandlerMapping (handler + interceptors) → preHandle → HandlerAdapter (arg resolvers, validation) → controller → **@ResponseBody: HttpMessageConverter (Jackson)** or ViewResolver → postHandle → exception goes to HandlerExceptionResolver chain → afterCompletion (always).
9. **@ExceptionHandler** specificity: method-scoped > class-scoped > @RestControllerAdvice; unmatched → `/error` → BasicErrorController whitelabel JSON.
10. **Content-Type = what the client sends (415 on mismatch), Accept = what it wants (406 on mismatch)**; `POST ... give Jackson a no-arg constructor or record — and TWO @RequestBody params = illegal`.
11. **@ConditionalOnClass/@ConditionalOnMissingBean = the entire auto-config brain; Boot 3 candidates live in `META-INF/spring/org.springframework.boot.autoconfigure.AutoConfiguration.imports`** (Boot 2 = `spring.factories`).
12. **@SpringBootApplication = @SpringBootConfiguration + @EnableAutoConfiguration + @ComponentScan**; exclusions via attribute or `spring.autoconfigure.exclude`. Defining your own DataSource disables DataSource auto-config (ConditionalOnMissingBean veto).
13. **HikariCP default pool** — size ≈ small fixed (cores×2), pool_size × replicas < DB max_connections, max-lifetime < DB wait_timeout; watch `hikaricp.connections.pending`.
14. **Actuator** — /health (+indicators, custom HealthIndicator for core-banking front), /metrics, /env, /threaddump; separate management port + RBAC; K8s probes via readiness groups.
15. **Know your slices** — `@SpringBootTest` (full), `@WebMvcTest` (controller only, MockMvc, matches @MockitoBean), `@DataJpaTest` (repos only), Testcontainers (real DB). Circular Dependency & UnexpectedRollbackException & `NoSuchBeanDefinitionException` = the **top-3 runtime errors** to be fluent with.

---

# MOST LIKELY 10 QUESTIONS FOR THIS ROLE (ranked, production-support tuned)

1. **"Walk me through what happens when a request hits your Spring Boot API, end-to-end."** — Use the C19 internal-flow box verbatim, name every layer (filter → servlet → interceptor → Jackson → service proxy → Hikari/JPA → back).
2. **"A client in production reports 500. How do you debug, given you own the API?"** — C22-Q1 — correlationId, structured logs, actuator metrics/threaddump, isolate DB vs code vs external — exactly the Intech production-support muscle.
3. **"How does @Transactional work and where does it fail?"** — A15 — the proxy mechanics, propagation table, self-invocation pitfall, UnexpectedRollbackException — a *frequent* production bug source.
4. **"Explain Spring Boot auto-configuration — precisely."** — C2–C4 — notes spring.factories vs AutoConfiguration.imports, @Conditional suite, **CONDITIONS EVALUATION REPORT via --debug** as your prod-support tool.
5. **"Write/design a REST API for account debit (banking)."** — C15 end-to-end, plus say "I wrap it in a tx, validate, publish after-commit event, return 201/200 with Location, and mark it idempotent with an Idempotency-Key".
6. **"Two bugs at once: pool exhausted + one endpoint timing out. What do you do first?"** — C12/C19 — metrics + threaddump + Hikari leak-detection; the external-API-inside-tx trap.
7. **"How do you add an endpoint/feature to an existing banking app without breaking existing clients?"** — C22-Q2 — versioning (B13), additive contracts, config toggles — the *customization* half of the JD.
8. **"How does @ConfigurationProperties differ from @Value, and why does prod config usually come from env vars?"** — C7/C8 — relaxed binding, precedence order, K8s/12-factor for banks.
9. **"Exception handling in a REST API — how do you return clean JSON errors?"** — B8 — advice + ProblemDetail + correlation IDs + "never leak internal stack".
10. **"How do you test a controller without a database? / How do you test repository SQL for real?"** — C18 — slices, MockMvc + @MockitoBean, Testcontainers for real Postgres, and the H2-vs-prod-dialect trap.

**Add-ons for a customized-app interview (have these ready as one-liners):**
- "I prefer to first check `/actuator/health` and thread dumps before grep-ing logs." (prod hygiene)
- "I add correlation IDs and my own naming for feature flags so support can turn a feature off without a redeploy." (customization instinct)
- "I write regression tests pinned to DTO contract tests so my customization can't break the core team's API." (integration discipline)

---

*End of document — Spring Boot & Spring MVC. Pair this with 01-Core-Java.md (before) and 03-SQL-PLSQL.md (after) for the IDBI Intech loop.*