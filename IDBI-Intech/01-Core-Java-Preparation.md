# Core Java Preparation — IDBI Intech (Application Development Role)

> **Target:** Java 8 and above (JD) | Candidate profile: Java 17/21, Spring Boot, Hibernate, React, ~1 yr exp.
> Interviews at banking IT firms (IDBI Intech, TCS BanCS,Infosys Finacle-type shops) drill **core Java fundamentals + Java 8 features** before touching frameworks. Core Java is usually the elimination round — be flawless in Parts A and B.

---

# PART A — BASIC (fundamentals — must answer perfectly)

## A1. What are the four pillars of OOP? Explain with Java examples.

1. **Encapsulation** — wrapping data + methods in a class and hiding state via private fields + public getters/setters.
2. **Inheritance** — a class acquires fields/methods of a parent (`extends`). Promotes reuse.
3. **Polymorphism** — one interface, many forms: compile-time (overloading) and runtime (overriding).
4. **Abstraction** — exposing *what* an object does, hiding *how* (abstract classes / interfaces).

```java
// Encapsulation
class Account {
    private double balance;                    // hidden state
    public synchronized void deposit(double amt) {
        if (amt > 0) balance += amt;           // controlled access
    }
    public double getBalance() { return balance; }
}

// Inheritance + Runtime polymorphism
abstract class Transaction {                   // Abstraction
    abstract void process();                   // what, not how
}
class NEFTTransaction extends Transaction {    // Inheritance
    @Override void process() { System.out.println("NEFT batch"); }
}
Transaction t = new NEFTTransaction();         // Upcasting → Polymorphism
t.process();
```

**Interviewer follow-up traps:** "Is data hiding the same as encapsulation?" (No — hiding is one outcome of encapsulation). "Can you override a static method?" (No — that's hiding, see C1).

## A2. Class vs Object?

- **Class:** blueprint/template — defines fields and methods; exists at compile time; no memory for instance data until instantiated.
- **Object:** runtime instance of a class; allocated on the heap; has identity, state, behavior.
  `Account acc = new Account();` → `Account` is the class, `acc` is a reference variable pointing to an object on the heap.

## A3. Constructor vs Method?

| Constructor | Method |
|---|---|
| Same name as class, no return type (not even void) | Any name, must have a return type |
| Called implicitly on `new` | Called explicitly |
| Default constructor provided by compiler if none defined | Not auto-generated |
| `this(...)` / no inheritance over constructors | Overridden/inherited |
| Cannot be abstract/static/final | Can be any modifier |

Types of constructors: **no-arg (default)**, **parameterized**, and **copy constructor** (you write it manually — Java has no built-in copy ctor like C++).

## A4. `this` and `super` — explain.

- `this` → reference to the current object: disambiguates `this.balance = balance`, `this(...)` chains constructors, used to pass/return current object.
- `super` → reference to the parent class portion: `super.method()` calls parent's overridden method; `super(...)` must be the **first statement** in a constructor (compiler inserts a no-arg `super()` if you don't).
- Cannot use `this`/`super` in **static** contexts.

```java
class Account {
    double balance;
    Account(double b) { this.balance = b; }
    Account()          { this(0.0); }        // constructor chaining
}
class SavingsAccount extends Account {
    SavingsAccount(double b) { super(b); }     // must be first line
}
```

## A5. What is the `static` keyword? Where can it be used?

`static` belongs to the **class, not instance** — one copy shared by all objects, resolved at class-load time, accessible without an object. Applicable to: **variables** (class-level counters, constants), **methods** (no `this`/`super`, can't be overridden, only static/instance members as allowed), **nested classes**, **initializer blocks** (runs once at class loading), and **imports** (`import static`). Static methods are resolved by the compiler (static binding) — so they can't participate in runtime polymorphism.

```java
class Bank {
    static String bankName = "IDBI";        // shared by all accounts
    static int accountCounter;               // class-wide counter
    static { System.out.println("Class loaded once"); }
}
```

**Trap:** "Can a static method access instance variables?" — No, there's no `this` in static context.

## A6. Explain access modifiers in Java.

| Modifier | Same class | Same package | Subclass (other pkg) | World |
|---|---|---|---|---|
| `private` | ✔ | ✘ | ✘ | ✘ |
| *default* (no keyword) | ✔ | ✔ | ✘ | ✘ |
| `protected` | ✔ | ✔ | ✔ | ✘ |
| `public` | ✔ | ✔ | ✔ | ✔ |

Top-level classes can only be `public` or default. **A rule to cite:** you cannot reduce visibility when overriding (`protected` → `public` OK, `public` → `private` compile error).

## A7. `==` vs `equals()` vs `hashCode()`?

- `==` → compares **references** (memory addresses), or primitive values.
- `equals()` → compares **logical content**; default implementation in `Object` is just `==`, so classes like `String`, `Integer`, and your custom classes override it.
- `hashCode()` → int hash used by hash-based collections. **Contract:** equal objects must have equal hash codes; unequal *may* have equal hash codes (collision — allowed); unequal hash codes ⇒ unequal objects.

```java
String a = new String("hi"), b = new String("hi");
a == b        // false (different objects)
a.equals(b)   // true  (same content)
```

**Trap:** "What breaks if you override only `equals()` and not `hashCode()`?" — Two equal objects hash to different buckets → `HashSet` stores duplicates, `HashMap.get()` fails to find your key. Classic trap question.

## A8. Why is String immutable? What is the String pool?

- **Safety:** Strings are used as keys (HashMap), class-loading params, network/DB credentials — immutability makes them thread-safe and secure (no one can change a value after it's been verified).
- **String pool:** a hash table area in the **heap** (Metaspace prior to J7 had it in PermGen) where identical literals are interned to save memory and enable reference comparison.
- Any modification (`concat`, `replace`) creates a **new** String object; the original is untouched — hence the hash of a String is cached, making it a fast map key.

```java
String s1 = "idbi";                       // pooled
String s2 = "idbi";                       // same pool object
String s3 = new String("idbi");           // new heap object
s1 == s3;                                  // false
s1 == s3.intern();                         // true
```

**Trap:** "How many objects does `String s = new String("abc");` create?" — One in the heap (the pool literal "abc" already exists at class load; if it didn't, two).

## A9. StringBuilder vs StringBuffer vs String?

| | String | StringBuffer | StringBuilder |
|---|---|---|---|
| Mutability | Immutable | Mutable | Mutable |
| Thread-safety | Immutable (safe) | Synchronized (safe) | Not synchronized (unsafe) |
| Performance | Slow for heavy concat | Slower | Fast |
| Since | 1.0 | 1.0 | 1.5 |

Rule: loop concatenation → always `StringBuilder` (`+` inside a loop creates a new String each iteration — O(n²)); shared mutable buffer across threads → `StringBuffer`.

## A10. Primitives vs Wrapper classes — what is autoboxing/unboxing?

Primitives are raw values; wrappers (`Integer`, `Double`...) are objects, needed for generics/collections and nullability. **Autoboxing:** compiler converts primitive ↔ wrapper automatically (`Integer i = 5;` → `Integer.valueOf(5)`). Unboxing the reverse. Watch out: unboxing `null` throws `NullPointerException`; and boxing inside loops causes object churn.

```java
List<Integer> list = new ArrayList<>();          // needs wrapper
list.add(10);                                    // autoboxing 10 → Integer
int x = list.get(0);                             // unboxing
Integer n = null;  int y = n;                    // NPE at runtime
```

## A11. What is wrapper caching (-128 to 127) and the `==` on Integer trap?

Autoboxing for `Byte`, `Short`, `Integer`, `Long`, `Character` uses an internal **cache of small values (−128 to 127)** — `Integer.valueOf(...)` returns the same cached object within that range, so `==` gives `true`; outside the range it creates a new object and `==` gives `false`.

```java
Integer a = 127, b = 127;   // a == b → true  (cache)
Integer c = 128, d = 128;   // c == d → false (new objects)
```

**Rule to state:** *always compare objects with `.equals()`, never `==`* — this exact question appears in almost every interview. (More corner cases in C14.)

## A12. `final` vs `finally` vs `finalize()`?

- **final** — modifier: final *variable* = constant (reference can't be reassigned — object can still mutate), final *method* = can't be overridden, final *class* = can't be inherited (`String`).
- **finally** — block in try/catch that **always runs** (except `System.exit()`, JVM crash, or infinite loop) — used for resource cleanup.
- **finalize()** — `Object.finalize()` called by GC before reclaiming; **deprecated since Java 9**, removed in Java 18 — never rely on it; use try-with-resources / `Cleaner` instead.

**Traps:** "Can a final method be overloaded?" (Yes). "Can a final variable be reassigned a property?" (`final StringBuilder sb` — `sb.append("x")` OK, `sb = new StringBuilder()` NOT OK).

## A13. Interface vs Abstract class — differences and default methods?

| Interface | Abstract class |
|---|---|
| `implements` (many, and with classes too) | `extends` (one only) |
| Constant `public static final` fields only | Any fields, state |
| No constructors | Has constructors (called via super chain) |
| Methods implicitly `public abstract` (pre-8) | Any mix of abstract + concrete |
| Java 8+: **default** & **static** methods; Java 9+: **private** methods | Has always allowed private methods/concrete code |

Choose **interface** for capability/contract (can be layered, multiple), **abstract class** for shared partial implementation + state across an "is-a" family.

```java
interface PaymentGateway {
    Transaction pay(Account from, Account to, double amt); // implicitly abstract
    default Transaction pay(Account to, double amt) {      // Java 8 default
        return pay(null, to, amt);                         // reuse
    }
    static PaymentGateway getInstance() { return new UpiGateway(); } // Java 8 static
}
abstract class Transaction {                       // template with state
    protected double amount;                       // shared state possible
    protected abstract void authorize();
    public final void process() {                  // template method
        validate(); authorize(); settle();
    }
    private void validate() { /* ... */ }
}
```

**Trap:** "If a class implements two interfaces with the same default method?" — Must override it or the code won't compile; can resolve with `InterfaceA.super.method()`.

## A14. Method overloading vs overriding? (include Java 8's static/instance interface methods context)

- **Overloading** (compile-time/static polymorphism): same name, **different parameter list** in same or different class; return type alone is NOT enough; resolution done by compiler on the reference type.
- **Overriding** (runtime/dynamic polymorphism): same signature in subclass; rules — same or wider access, same or covariant return types (`Transaction → NEFTTransaction` allowed), can't throw broader/new checked exceptions, `@Override` recommended; resolution done by JVM on the **actual object type**.

```java
class InterestCalculator {
    double calc(double principal) { ... }              // overload
    double calc(double p, int years) { ... }           // overload
}
class SbiCalculator extends InterestCalculator {
    @Override double calc(double principal) { ... }    // override
}
```

**Traps:** Overriding a **private** or **static** method? Not really overriding (private isn't inherited; static is hidden). Overloading with `int` vs `long` vs `Integer` — cite which is picked when you pass `Integer`: champion/widening-before-boxing rules (`int` widening wins over boxing).

## A15. JDK vs JRE vs JVM?

- **JVM** — abstract machine that executes bytecode, provides class loading, verification, GC, JIT. Implementation-specific (HotSpot).
- **JRE** — JVM + core libraries needed to *run* Java apps (no compiler).
- **JDK** — JRE + dev tools (`javac`, `javadoc`, `jdb`, `jar`) needed to *develop*.
- Since Java 11: Oracle ships only JDK; and JVM is *spec vs implementation vs instance* — nice extra line. All three are platform-dependent implementations of a platform-independent virtual machine.

## A16. Java memory areas — stack vs heap?

| Stack | Heap |
|---|---|
| Per-thread | Shared by all threads |
| Local variables, method frames, references | Objects and instance data, String pool |
| LIFO, auto-cleaned on method exit | Managed by Garbage Collector |
| Faster | Slower (but GC-managed regions too) |
| `StackOverflowError` (deep recursion) | `OutOfMemoryError` |

Runtime data areas: heap (Eden/Survivor/Old), method area/Metaspace (class metadata, since Java 8; PermGen removed), stack, PC register, native method stack. **Static variables live on the heap** (in the class representation), and the String pool also sits on the heap.

## A17. List the 9 primitive types with size and default values (quick drill).

| Type | Size | Default | Range |
|---|---|---|---|
| `byte` | 8-bit | 0 | −128 to 127 |
| `short` | 16-bit | 0 | ±32,767 |
| `int` | 32-bit | 0 | −2³¹ to 2³¹−1 (~2.1 B) |
| `long` | 64-bit | 0L | ±9.2 quintillion |
| `float` | 32-bit | 0.0f | ~±3.4e38 |
| `double` | 64-bit | 0.0d | ~±1.7e308 |
| `char` | 16-bit | `\u0000` | 0 to 65,535 (unsigned) |
| `boolean` | JVM-dependent | false | true/false |
| (void belongs to only return type — there are just 8 *data* types + void keyword; if the interviewer asks "how many primitives," say 8.) | | | |

**Banking-flavored must-know:** for currency calculations prefer `BigDecimal` (doubles lose precision), or `long paise` representation.

## A18. Can we have a class without any constructor? What happens on `new`?

Yes — the compiler inserts a package-private **default constructor**. Sequence on `new`: class loaded/linked if needed → memory allocated on heap → fields default-initialized → field initializers and init block in order → constructor body runs → reference returned. This matters when the class has a parameterized constructor only: then **no default constructor is generated**, and a subclass must call `super(....)` explicitly.

## A19. Can you call a static method using an object reference? Is `instanceof` polymorphism related?

`obj.staticMethod()` compiles to `ClassName.staticMethod()` — static methods are resolved on the **reference/compile-time type**, never runtime-dispatched. `instanceof` is a type check, not polymorphism per se, but `obj instanceof Account` is used to safely downcast after upcasting. (Java 16+ `pattern matching for instanceof` lets you write `if (o instanceof Account acc)`.)

## A20. What is the result of string arithmetic and concatenation order? (classic original trap)

```java
"5" + 3         → "53"      // string concatenation
5 + 3 + "a"     → "8a"      // left-to-right: 5+3 first (int), then string
"a" + 5 + 3     → "a53"     // from "a" onward, everything concatenates
'5' + 3         → 56        // chars promote to int
```

---

# PART B — INTERMEDIATE (the most-asked zone)

## B1. Draw the Collections framework hierarchy.

```
Serializable ─ Cloneable ─ Iterable ─ Collection
                                         ├── List (ArrayList, LinkedList, Vector/Stack)
                                         ├── Set  (HashSet, LinkedHashSet, TreeSet)
                                         └── Queue (PriorityQueue, Deque/ArrayDeque)
Map (separate, not a Collection) ─── HashMap, HashTable, LinkedHashMap, TreeMap, ConcurrentHashMap
```

Say: `Collection` is the root interface for List/Set/Queue; **`Map` is NOT a Collection**; `Collections` (capital C) is a utility class with `sort/unmodifiable/synchronized` helpers — a common confusion trap.

## B2. ArrayList vs LinkedList vs Vector?

| Feature | ArrayList | LinkedList | Vector |
|---|---|---|---|
| Backing structure | Dynamic array | Doubly linked list | Dynamic array |
| Random access get(i) | O(1) | O(n) | O(1) |
| Add/remove at index | O(n) shift | O(n) | O(n) |
| Add at end | Amortized O(1), resize copies | O(1) | Amortized O(1) |
| Thread safety | Not safe | Not safe | Synchronized methods (legacy) |
| Growth | 1.5x current | No growth needed | 2x current |
| Since | 1.2 | 1.2 | 1.0 legacy |

Rule: random access / iteration-heavy → ArrayList; head/tail deque operations → ArrayDeque/LinkedList; never use Vector except legacy. **`Arrays.asList(...)` returns a fixed-size list** (can `set`, can't `add/remove`) — another standard trap.

## B3. Explain HashMap internal working — step-by-step `put()` flow including Java 8 treeification.

Know this cold — it's the #1 intermediate question.

**Structures:** array of `Node<K,V>[]` (buckets) + per-bucket linked list; since **Java 8**, a bucket converts to a **red-black tree** when list length hits **TREEIFY_THRESHOLD = 8** AND table size ≥ **MIN_TREEIFY_CAPACITY = 64** (else just resize); untrees when list drops to **6**.

**`put(key, value)` step-by-step:**
1. `hash(key)` = `h ^ (h >>> 16)` on `key.hashCode()` — spreads high bits into low bits to reduce collisions.
2. `index = (n − 1) & hash` where `n = table.length` (auto-set to a power of 2; the AND acts as modulo without division).
3. Bucket empty → place node; if `key==null`, goes to **bucket 0** (null key allowed).
4. Else **iterate the list**: if `hash` equal & `key.equals()` true → **overwrite value** and return old value; else append at **tail** (Java 8 changed head-insert to tail-insert to avoid a concurrent infinite-loop bug).
5. If length ≥ 8 and table ≥ 64 → treeify (O(log n) lookup in that bucket).
6. **After** insert, if `++size > capacity × LOAD_FACTOR (0.75)` → **resize**: new table = 2×, every node rehashed (in Java 8, split smartly by checking the new high bit — `hash & oldCap — 0/1`).

**`get(key)`:** hash → index → walk list/tree comparing `hash == && key.equals()` → return value or null.

**Traps:** "Why load factor 0.75?" — space/time tradeoff sanctioned in the docs. "Why must HashMap keys be immutable?" — a mutable key mutates, `hash()` changes, the entry is lost. "Can HashMap have null keys?" — Yes, exactly one; values can be multiple nulls (unlike HashTable/ConcurrentHashMap which disallow null).

## B4. HashMap vs HashTable vs ConcurrentHashMap vs synchronized HashMap?

| Feature | HashMap | HashTable | ConcurrentHashMap | Collections.synchronizedMap |
|---|---|---|---|---|
| Sync | No | Yes (every method) | Fine-grained, CAS + synchronized bin heads | Coarse-grained on whole object |
| Null key/value | 1 null key, null values | No | No nulls | 1 null key |
| Performance | Fastest | Slowest | High read + good write scalability | Slow under contention |
| Iterator | Fail-fast | Fail-fast (Enumerator not) | Weakly consistent (fail-safe-ish) | Fail-fast |
| Since/Style | 1.2 | 1.0 legacy — don't use | 1.5 java.util.concurrent | 1.2 wrapper |

Equational one-liner: replaces HashTable everywhere; use `ConcurrentHashMap` when concurrent updates are frequent.

## B5. LinkedHashMap vs TreeMap vs HashMap — when and what guarantees?

| | HashMap | LinkedHashMap | TreeMap |
|---|---|---|---|
| Order | None | **Insertion** (or access order with ctor flag) | **Sorted by key** (natural or given Comparator) |
| Lookup | O(1) | O(1) | O(log n) red-black tree |
| Null keys | 1 | 1 | No (unless Comparator permits) |
| Extra features | — | LRU cache support (access-order + removeEldestEntry) | firstKey/lastKey/headMap/tailMap; NavigableMap |

**Banking example:** To generate an account-statement in original order use `LinkedHashMap<TransactionId, Txn>`, for an **account balance by branch ledger sorted alphabetically** use `TreeMap<BranchCode, Balance>`.

## B6. Explain HashSet internal working.

`HashSet` **is backed by a `HashMap<E, Object>`** — elements are stored as KEYS, and every value is the *same placeholder* `private static final Object PRESENT = new Object()`. Adding: `map.put(e, PRESENT) == null` → returns null (absent) → added; already present → old value non-null → returns false → ignored. `contains`, `remove`, `size` all delegate to the map. Hence: uniqueness relies on the same element's `hashCode()/equals()`. `TreeSet` ↔ `TreeMap`, `LinkedHashSet` ↔ `LinkedHashMap` similarly.

## B7. Fail-fast vs fail-safe iterators?

- **Fail-fast** (ArrayList, HashMap, HashSet): throw `ConcurrentModificationException` when structurally modified **while iterating** (except via the iterator's own `remove()` / Java 8 `removeIf`). Detection via internal `modCount != expectedModCount`.
- **Fail-safe / weakly consistent** (`CopyOnWriteArrayList`, `ConcurrentHashMap`): iterate on a snapshot or a concurrent view; no CME, but may not reflect recent changes. `CopyOnWriteArrayList` copies the whole array on **every write** — good for read-mostly (e.g., a frequently-read list of customer observers).

```java
for (String s : list) { if (s.startsWith("x")) list.remove(s); }  // CME!
list.removeIf(s -> s.startsWith("x"));                            // ✔ Java 8
Iterator<String> it = list.iterator();
while (it.hasNext()) { if (it.next().startsWith("x")) it.remove(); } // ✔ classic
```

## B8. Comparable vs Comparator?

| Comparable | Comparator |
|---|---|
| `int compareTo(T o)` inside the class ("natural order") | External class / lambda, passable per-collection |
| One sorting logic per class | Multiple sorting strategies (`byName`, `byBalance`) |
| `implements Comparable` | `Comparator.comparing(...)` chains |
| `Collections.sort(list)` | `Collections.sort(list, cmp)` / `list.sort(cmp)` |

```java
record Txn(String id, double amount, Instant time) { }
Comparator<Txn> byAmount = Comparator.comparingDouble(Txn::amount).reversed();
Comparator<Txn> byTimeThenAmt = Comparator.comparing(Txn::time)
        .thenComparing(Comparator.comparingDouble(Txn::amount));
txns.sort(byTimeThenAmt);
```

**Traps:** Returning 0 in `compareTo` when fields are equal after a partial comparison drops duplicates from a `TreeSet`/`TreeMap` (inconsistency with equals). Javadoc: *"consistent with equals"* convention.

## B9. Is `Arrays.sort` stable? What algorithm?

`Arrays.sort` on **primitives** uses **dual-pivot quicksort** — *unstable*, no reason to be (no identity preserved among primitives). `Arrays.sort` on **objects** uses **TimSort** — a stable merge sort hybrid (since Java 7). Collections.sorts also TimSort. That's why sorting `Account[]` preserves relative order of equal accounts, while `int[]` doesn't.

## B10. Given a list of `Account` objects, print total balance per branch, top-3 by balance, etc. (streams practical, asked 9/10 times).

```java
record Account(String accNo, String branch, String customer, double balance) {}

Map<String, Double> totalByBranch =
    accounts.stream()
            .collect(Collectors.groupingBy(Account::branch,
                     Collectors.summingDouble(Account::balance)));

Map<String, Optional<Account>> topByBranch =
    accounts.stream()
            .collect(Collectors.groupingBy(Account::branch,
                     Collectors.maxBy(Comparator.comparingDouble(Account::balance))));

List<Account> top3 =
    accounts.stream()
            .sorted(Comparator.comparingDouble(Account::balance).reversed())
            .limit(3)
            .toList();

Map<String, List<String>> byBranch =
    accounts.stream()
            .collect(Collectors.groupingBy(Account::branch,
                     Collectors.mapping(Account::customer, Collectors.toList())));
```

## B11. Grouping and counting by account type — `groupingBy` vs `partitioningBy`?

- `groupingBy` (with `downstream` collector) → `Map<K, List<V>>`, `Map<K, Long>`, `Map<K, Map<K2, List<V>>>` — arbitrary number of keys.
- `partitioningBy` → boolean predicate → **`Map<Boolean, List<V>>` with exactly 2 entries** (true & false), slightly more efficient.
- `counting()`, `summingLong()`, `joining(", ")`, `averagingDouble()`, `maxBy()` are common downstreams.

```java
Map<Boolean, List<Txn>> partition = txns.stream()
    .collect(Collectors.partitioningBy(t -> t.amount() > 1_00_000)); // audit-flagged

Map<String, Long> counts = txns.stream()
    .collect(Collectors.groupingBy(Txn::type, Collectors.counting()));
```

## B12. What are lambdas and functional interfaces?

- **Lambda:** an anonymous function expressive of a functional interface; can't be assigned to plain classes, only to a functional-target type; `this` inside refers to enclosing instance.
- **Functional interface:** an interface with **exactly one abstract method** (any number of default/static/private). Annotate `@FunctionalInterface` for compile-time check. Say "SAM interface."

```java
@FunctionalInterface
interface TxnValidator { boolean valid(Txn t); }        // 1 abstract method → SAM

TxnValidator v = t -> t.amount() > 0 && t.status() == Status.PENDING;
Runnable r = () -> System.out.println("process batch");
Comparator<Account> cmp = (a, b) -> Double.compare(a.balance(), b.balance());
```

## B13. Name the key built-in functional interfaces (java.util.function).

| Interface | Abstract method | Use for |
|---|---|---|
| `Predicate<T>` | `boolean test(T)` | filtering / Boolean check |
| `Consumer<T>` | `void accept(T)` | consume without return |
| `Supplier<T>` | `T get()` | produce a value |
| `Function<T,R>` | `R apply(T)` | transform |
| `UnaryOperator<T>` | `T apply(T)` | same in/out type |
| `BiFunction<T,U,R>` | `R apply(T,U)` | two inputs |
| `BiPredicate<T,U>` | `boolean test(T,U)` | 2-input Boolean |
| Primitive variants | `IntPredicate`, `ToDoubleFunction`, `IntSupplier`... | avoid autoboxing |

Plus`and()/or()/negate()` on `Predicate`, `.andThen()/.compose()` on `Function` — mention when asked "what if I want to chain."

```java
Predicate<Account> frozen = a -> a.isFrozen();
Predicate<Account> payable = frozen.negate().and(a -> a.balance() > 0);
Function<Double, Double> addGst = amt -> amt * 1.18;
Function<Double, String> fmt  = amount -> String.format("₹%.2f", amount);
fmt.compose(addGst).apply(1000.0);         // "₹1180.00"
```

## B14. What are method references? Types?

Four forms: `Class::staticMethod`, `obj::instanceMethod`, `Class::instanceMethod` (first arg is receiver), `Class::new` (constructor reference). They compile to a lambda that just delegates.

```java
List<String> names = staff.stream().map(Employee::getName).toList(); // obj::method
employees.forEach(System.out::println);                              // class::static
String[] arr = list.stream().toArray(String[]::new);                 // ctor ref
Account::new                                                         // e.g., a Supplier
```

**Trap:** `List::size` is the `Class::instanceMethod` form — first list in the stream becomes the receiver.

## B15. Stream API — intermediate vs terminal operations; prove laziness.

- **Intermediate (lazy, return Stream):** `filter, map, flatMap, sorted, distinct, peek, limit, skip, takeWhile, dropWhile` (Java 9).
- **Terminal (trigger execution):** `forEach, collect, count, reduce, anyMatch/allMatch/noneMatch, findFirst/findAny, min/max, toArray, toList`.
- A stream without a terminal op applies nothing:

```java
Stream<String> s = names.stream()
                        .peek(x -> System.out.println("mapped " + x))
                        .filter(x -> x.startsWith("a"));
System.out.println("before collect");
List<String> out = s.toList();                       // NOTHING printed until here
```

- Short circuiting: `anyMatch` stops as soon as one matches — pair this knowledge with an infinite `Stream.generate` + `limit`.
- Streams are **single-shot** — reusing throws `IllegalStateException`.

**Trap:** "Does `sorted()`/`filter()` modify the source collection?" — No; streams are views; the source is never mutated (except by side-effecting `forEach` if the source is yourself altered — a bug).

## B16. map vs flatMap? filter vs reduce?

- `map` = one-to-one transform (`Stream<R> map(Function<T,R>)`).
- `flatMap` = one-to-many then **flattens** — typically `Stream<Stream<R>>` → `Stream<R>`.

```java
// every customer's transactions flow into one stream
List<Txn> all = customers.stream()
                         .flatMap(c -> c.txns().stream())
                         .toList();

// map would have given Stream<Stream<Txn>> (wrong)
List<String> letters = List.of("abc", "de").stream()
                         .flatMap(s -> s.chars()                    // IntStream
                                        .mapToObj(c -> String.valueOf((char) c)))
                         .toList();                                  // [a,b,c,d,e]
```

`filter` is a predicate → boolean keep/drop (no transformations). `reduce` folds a stream into a single value: `reduce(identity, accumulator)`; `reduce` can return `Optional` for no-identity variants.

```java
double total = txns.stream()
                   .mapToDouble(Txn::amount)
                   .sum();                                     // builtin — fastest
double total2 = txns.stream().map(Txn::amount)
                    .reduce(0.0, Double::sum);                 // general form
```

## B17. Sequential vs parallel streams — when safe, when not?

- Source transformers: `stream.parallel()` or `Collections.parallelStream()`.
- Internally: **ForkJoinPool.commonPool** splits (SPLiterator) work into chunks under the shared shared pool.
- Safe when: stateless lambda, non-interference with source, no shared mutable state, **large dataset** / CPU-bound work, the common pool is not blocked by a long-running task (blocking IO blocks other parallel tasks).

```java
Map<String, Long> counts =
    txns.parallelStream()
        .collect(Collectors.groupingByConcurrent(Txn::type, Collectors.counting()));
```

**Traps:** Don't use `parallelStream` on `Collectors.groupingBy` (it's not a concurrent collector — causes extra boxing; use `groupingByConcurrent`), don't nest parallelStream in a parallelStream (deadlock risk — splitting happens within the same pool).

## B18. Optional — correct usage and common misuses.

**Purpose** — a value-or-empty wrapper returning from a method so callers don't guess null (prefer **returning** Optional; don't hold it in fields/collections, don't use as a method *parameter*, monitor that you never call get() without isPresent()).

```java
Optional<Account> opt = repo.findByNumber(accNo);
opt.orElse(defaultAcc);
opt.orElseGet(Account::defaultEmpty);                 // lazy — avoids alloc
opt.orElseThrow(() -> new AccNotFoundException(accNo));
opt.ifPresent(a -> a.freeze());
opt.map(Account::balance).filter(b -> b > 0).ifPresent(...);
Optional.ofNullable(possiblyNull);                     // never Optional.of(null)
```

**Misuses to call out:**
1. `Optional<List<X>>` / field / parameter — anti-pattern.
2. `if (opt.isPresent()) return opt.get().amount();` vs `opt.map(...).orElse(0.0)` — missed chaining.
3. `.get()` without a presence check ( NoSuchElementException ).
4. Slight performance overhead — not for hot loops / primitives (use `OptionalInt/Long/Double` instead).

## B19. What is try-with-resources? Which interfaces can be resources?

Any object implementing **`AutoCloseable`/`Closeable`** (Connection, PreparedStatement, ResultSet, Files, streams, sockets). Syntactic sugar: resources are **declared in the try parentheses** and are closed **in reverse declaration order**, even on exception; any close-time exception is *suppressed*, retrievable via `Throwable.getSuppressed()`.

```java
try (Connection c = ds.getConnection();
     PreparedStatement ps = c.prepareStatement("SELECT * FROM TXN WHERE ACNO=?")) {
    ps.setString(1, accNo);
    try (ResultSet rs = ps.executeQuery()) {   // nested → closes first
        while (rs.next()) { ... }
    }
}   // close order: rs → ps → c
```

Traps: "Before j9 you needed a local variable; in Java 9 you can declare final/effectively-final variables already created." "What if close throws an exception?" — propagates, primary wins as "primary exception", closing-time ones show as **suppressed**.

## B20. Default and static methods in interfaces — why added in Java 8?

To allow **interface evolution without breaking implementations** (e.g., the same `Collection.forEach` default on `Iterable`). Default methods are inherited by implementors; static interface methods **can't be inherited** by implementing classes or even called via a class name (must be `MyInterface.staticMethod()` exactly).

```java
interface Auditable {
    default void audit() { log("default"); }                // can be overridden
    static Auditable create() { return new DefaultImpl(); } // hidden static factory
    private void log(String msg) { ... }                    // Java 9 private helper
}
```

**Diamond rule:** a class inherits from two interfaces each providing default `m()` → **must override** (compile error otherwise), may call `IfA.super.m()` explicitly. Abstract classes may also define the conflicts themselves.

## B21. Exceptions — checked vs unchecked, and the full hierarchy?

- **Checked** (`Exception` subclasses other than `RuntimeException`): compile-time enforced; must declare with `throws` or handle (IOException, SQLException, InterruptedException). Rationale: recoverable environment issues (network/persistence).
- **Unchecked** (`RuntimeException` and subclasses): implicit; compiler doesn't enforce (NPE, ArrayIndexOutOfBounds, ClassCastException, ArithmeticException, IllegalArgumentException, NumberFormatException, ConcurrentModificationException, IllegalStateException).
- **Error** (also unchecked): serious, don't catch — OOM, StackOverflow, NoClassDefFound/UnsatisfiedLink.

```
Throwable
├── Error                    (unchecked)
└── Exception
    ├── RuntimeException     (unchecked)
    │   └── NullPointerException, IllegalArgumentException, NumberFormatException,
    │       ArrayIndexOutOfBoundsException, ConcurrentModificationException ...
    └── IOException, SQLException, InterruptedException, ParseException ... (checked)
```

**Trap:** " compile the code if my method throws... throws SQLException"? Checkbox — every caller or try block in the chain must handle it.

## B22. `throw` vs `throws`? How to create a custom exception?

- **throw:** statement, used within a method to actually raise **one instance**: `throw new IllegalArgumentException(...)`.
- **throws:** declaration clause in a method signature, lists **types** that may propagate; caller must handle.
- Custom: extend `Exception` (if force the caller to handle — "checked") or `RuntimeException` (optional). Recommend including a message/codes.

```java
class InsufficientBalanceException extends Exception {
    private final double shortfall;
    InsufficientBalanceException(String accNo, double shortfall) {
        super("Insufficient funds in " + accNo);
        this.shortfall = shortfall;
    }
    public double shortfall() { return shortfall; }      // business info delivery
}
public void withdraw(double amt) throws InsufficientBalanceException {
    if (amt > balance)
        throw new InsufficientBalanceException(accNo, amt - balance); // one instance
}
//借贷"check (amount > 0)" instead — IllegalArgumentException — and catch in the controller service boundary.
```

## B23. try-catch-finally corner cases (exactly where they score points).

- **return inside finally** — **overrides** any set return/throw earlier AND swallows it — **never do it** (also a common static-analysis flag).

```java
static int tricky() {
    try { return 1; }
    finally { return 2; }          // returns 2 (!)   // 1 is discarded
}
```

- **Exception in finally masks** any thrown in try.
- **try-with-resources order** — closes **reverse** of declaration; those thrown on close become **suppressed** if another exception propagated.
- **multi-catch (Java 7)**: `catch (IOException | SQLException e)` — `e` is implicitly final and can't be reassigned; can't include a subtype pair of each other.
- A catch for a **broader** type before a narrower one doesn't compile ("unreachable"); finally runs even if try/catch **returned earlier**; only `System.exit()`/JVM-crash/daemon-interrupt skip.
- A catch on a single type always matches.

```java
try { ... }
catch (IOException | SQLException e) { log(e); throw new ServiceException(e); } // wrap
finally { /* cleanup-I-free data */ }
```

## B24. Multithreading — thread lifecycle states.

`NEW → RUNNABLE ↔ (RUNNING)` ...: **NEW** (created not started) → **RUNNABLE** (start()/ eligible scheduler/ block) / after start; during run transitions: **BLOCKED** (waiting for a monitor/synchronízed), **WAITING** (wait()/join() no timeout, notify/interruptes/other-thread), **TIMED_WAITING** (sleep, wait(t), join(t)), **TERMINATED** (run() finished or exception LOS). A thread that has been started and finished can't be restarted (IllegalThreadState). Referencing `Thread.sleep` releases locks? — No, only wait does.

```java
Thread t = new Thread(() -> { ... });        // NEW
t.start();                                   // RUNNABLE
synchronized (lock) { lock.wait(); }         // WAITING (releases monitor)
```

## B25. Thread class vs Runnable vs Callable/Future.

| | Thread subclass | Runnable | Callable<V> |
|---|---|---|---|
| Returns value | No | No | **Yes (V)** |
| Checked exception | Must catch inside | Must catch inside | **Can throw** (`call()` throws Exception) |
| Collected by ExecutorService | — | `submit(Runnable)` → Future<?> | `submit(Callable)` → **Future<V>** |
| Inheritance cost | Blocks extends | Compose-friendly | compose-friendly |

Prefer `Runnable`/` Callable` + `ExecutorService` (decoupling of task vs execution); subclass Thread only for specialized worker semantics.

```java
Callable<List<Txn>> job = () -> fetchBranchTxns("PUNE-01");
Future<List<Txn>> f = executor.submit(job);
List<Txn> txns = f.get(2, TimeUnit.SECONDS);   // may throw ExecutionException / TimeoutException
```

**Trap:** calling `run()` instead of `start()` runs the task on the **caller thread**, not a new one.

## B26. Explain synchronization and the synchronized keyword.

`synchronized` acquires an intrinsic **monitor lock** on an object: `synchronized(this)/block` (per-instance monitor), `synchronized static` (Class object's monitor), `synchronized method` — one lock per instance/class. Guarantees: **atomicity** + **visibility** (happens-before between unlock and subsequent lock of same monitor) + **memory visibility** with the main memory. Downsides: contention, blocking, no fairness — the fine-grained atomics/doubling` concurrent` structures scale better.

```java
class Account {
    private double balance;
    public synchronized void credit(double amt) { balance += amt; }
    public void withdraw(double amt) {
        // Block only around the write — good practice lock only critical section
        synchronized(this) { if (amt > balance) throw new IllegalStateException(); balance -= amt; }
    }
}
```

## B27. volatile vs synchronized vs atomic classes?

| Tool | Atomicity | Visibility | Blocking |
|---|---|---|---|
| **volatile** | NO (only for single reads/writes) | YES (happens-before via cache flush to main memory) | No |
| **synchronized** | YES (full mutual exclusion) | YES | Yes |
| **Atomic*** (`AtomicInteger`, `AtomicReference`, `LongAdder`) | YES (CAS loop, lock-free) | YES | No |

volatile is for **flags / status / publication** (e.g., `volatile boolean shutdown`); atomics for counters; synchronized/Reentrant locks for invariants spanning several variable updates.

```java
volatile boolean stopProcessing = false;          // flag, updated by main thread
AtomicInteger txnSeq = new AtomicInteger();       // lock-free counter
txnSeq.incrementAndGet();                          // CAS loop under enum
```

**Trap:** `x++` even with a volatile isn't atomic (it compiles to get-and-set ops) — insist on `AtomicInteger` for counters.

## B28. What is a race condition? (with example)

Two or more threads read-modify-write shared data so the outcome depends on read/ded familiar to interleaving.

```java
class Account { double balance;
  public void credit(double amt) {
      double cur = balance;      // BOTH threads read same cur
      balance = cur + amt;       // lost update — a credited deposit disappears
  }
}
// fix one: synchronized credit; fix two: AtomicInteger / longAdder; fix three: lock per account (Striped locks)
```

Banking example: two ATMs withdrawing the same balance concurrently might allow an over-debit — the classic **check-then-act race**; solutions: pessimistic DB locking (`select ... for update`), version-stamped optimistic locking (Hibernate @Version / CAS).

## B29. Explain ExecutorService and the standard thread pools.

`ExecutorService` (java.util.concurrent) decouples submission from running threads; manages a pool of **reusable threads** (huge win — thread-creation is expensive). Common configs via `Executors.*`:

| Factory | Pool | Best for |
|---|---|---|
| `newFixedThreadPool(n)` | fixed n threads, unbounded **LinkedBlockingQueue** | steady CPU-bound load |
| `newCachedThreadPool` | new thread as needed, 60s idle reap, unbounded queue | many short bursts; risk: unbounded thread growth |
| `newSingleThreadExecutor` | 1 thread | in-order execution (e.g., nearest-batch task queue) |
| `newScheduledThreadPool(n)` | schedule after delay/fixed rate | holiday-matching recharges |

- `submit` returns `Future` / `Callable` -->; `invokeAll` for a batch; **shutdown()** stops accepting new, **shutdownNow()** interrupts running; everything should be **shutdown in finally** to avoid orphan threads.
- In production frameworks, Spring's `@Async` config uses a **ThreadPoolTaskExecutor**; use your own pool when blocking work / separate service isolation is needed (never exhaust the ForkJoin common pool!).

```java
ExecutorService pool = Executors.newFixedThreadPool(4);
try {
    Future<Double> total = pool.submit(() -> txnRepo.sumBalance());      // Callable
    total.get(2, TimeUnit.SECONDS);
} finally {
    pool.shutdown();
    pool.awaitTermination(5, TimeUnit.SECONDS);
}
```

**Trap:** "How many threads should a fixed pool have?" — derive from `Runtime.getRuntime().availableProcessors()`, IO-bound can be higher (n×1.5).

## B30. Inter-thread communication: wait / notify / notifyAll.

Only inside `synchronized` blocks; removes the calling thread's own monitor and full synchronization.

- `wait()` — releases lock and moves to WAITING; wakes on notify()/notifyAll() or interrupt.
- `notify()` — wakes one (arbitrary) waiter; `notifyAll()` — all waiters compete to re-acquire.
- Always call from the **`while` condition loop** (spurious wakeup protection + recheck).

```java
class TxnQueue {
    private final Queue<Txn> q = new LinkedBlockingQueue<>(10); // classic wait/notify
    public synchronized void put(Txn t) throws InterruptedException {
        while (q.size() == CAPACITY) wait();            // guard on while, not if
        q.add(t); notifyAll();                          // producer notifies consumer
    }
    public synchronized Txn take() throws InterruptedException {
        while (q.isEmpty()) wait();
        Txn t = q.poll(); notifyAll(); return t;
    }
}
```

**Traps:** IllegalMonitorStateException when called not in sync; sleep doesn't release the monitor; precedence: while not if for spurious wake; "why not `notify()` alone?" — because you can't select which thread signal will wake; cobra have mayfeedback, so a wrong ("random") waiter could stash.

## B31. How does ConcurrentHashMap achieve thread-safety (internal design)?

- **Java 8:** NO separate **segments**; instead **bucket (bin-level) locking**: table `Node<K,V>[16..]`, writes synchronize only **the head of the bin** (`synchronized(f)`), uses **CAS** to place the first node into an empty bucket, and a **`ForwardingNode`** proxies while **resizing cooperatively**.
- Reads are **lock-free** (volatile val field) — very fast.
- Sizing support for all ops; iterator is **weakly consistent** (no CME, may reflect later updates or not).
- No null keys/values; bulk `compute`, `merge`, `putIfAbsent`, handrolled`Entry` (`EntrySet.parallelStream`).

```java
map.computeIfAbsent(branch, b -> new ArrayList<>()).add(txn);   // atomic per-key
map.merge("SAVINGS", 1L, Long::sum);                            // atomic counters
```

**Trap:** Unlike `Collections.synchronizedMap`, iteration does NOT require manual locking, and size() is an estimate under concurrency.

## B32. Why is String immutable (interviews love the full reasoning list)?

1. **Security** — connection strings/DB creds/class names passed as strings could be mutated post-verification if mutable.
2. **Thread safety** — immutable objects are inherently thread-safe → no synchronization needed for shared literals.
3. **Hashcode caching** — `String` caches `hash` once computed; mandatory for a stable hashKey — otherwise a rehash would corrupt HashMap buckets.
4. **String pool/interning** — possible only because unchanged state lets many references share one object safely.
5. **Class loading** — `String` is the primitive vehicle for passing class resources / JNDI URLs to the class loader.

**Trap:** "Why did the designers make String wrapper classes immutable?" — same identity sharing via `valueOf`/string-pool; and `Integer.valueOf()` cache too.

## B33. HashMap compute / merge / computeIfAbsent — when to use which over classic `if containsKey` blocks?

All of them give you **atomic per-key updates** (internally by ConcurrentHashMap; plain HashMap single-threaded equivalent).

- `compute(k, (key, old) -> newVal)` — **compute arbitrary new value** (set/decrement, null = delete).
- `merge(k, value, remappingFn)` — **same-key combine with existing or the plain value if absent** (`null` = remove); perfect for counting aggregation.
- `computeIfAbsent(k, k -> build)` — lazily **build-on-first-demand** (great for nested maps of lists).
- `computeIfPresent(k, ...)` — transform only when present.

```java
// old imperative (not atomic):
if(!m.containsKey(k)) m.put(k, new ArrayList<>()); m.get(k).add(v);
// new:
m.computeIfAbsent(k, x -> new ArrayList<>()).add(v);
m.merge(txn.type(), 1, Integer::sum);                     // grouping counting
m.compute(custId, (k, bal) -> bal == null ? amt : bal + amt);
```

## B34. Real life: process a CSV/Pipe-delimited bank transaction file in Java 8+ — sketch the pipeline.

```java
try (Stream<String> lines = Files.lines(Path.of("txns.csv"))) {
    Map<String, Double> totals =
        lines.skip(1)                                        // header
             .map(l -> l.split("\\|"))                       // "accno|branch|amount"
             .filter(f -> f.length == 3 && parseable(f[2]))
             .collect(Collectors.groupingBy(
                 f -> f[1],                                  // branch
                 Collectors.summingDouble(f -> Double.parseDouble(f[2]))));
    totals.forEach((b, amt) -> System.out.println(b + " -> " + amt));
}
```

Traps they add: skip header, BigDecimal instead of double for money, try-with-resources for handle touch (Files.lines must be closed!). This "stream + try-with-resources + groupingBy" pattern is asked in many banking support/dev roles.

## B35. What happens when a class has both a checked and an unchecked exception risk? How do you structure the catch order?

**Catch order rule:** from **most specific → most general**, otherwise compile error ("catch unreachable"). Unchecked can be last. Also multi-catch can't include two exception types that are subtypes of each other; the variable is implicitly final.

```java
try { parseTxn(row); }
catch (NumberFormatException e) { /* Order: specific first */ }
catch (ParseException e)        { ... }
catch (IOException | SQLException e) { throw new ServiceException(e); }
catch (Exception e)             { /* at end */ }
// finally chain always runs
```

## B36. (Quick recall) Integer/boxing/trap-detection code samples interviewers throw.

```java
Integer b1 = 100, b2 = 100; b1 == b2        // true  (cache)
Integer b3 = 200, b4 = 200; b3 == b4        // false (new objects)
Integer b5 = 200; int b6 = 200; b5 == b6    // true   → b5 unboxes → value compare
Long l1 = 100L; int i = 100; l1 == i        // true, i boxed to Long then ==value? No! Careful:
                                            // Long == int → mixed → UNO unboxing → l1.longValue()==i → true
new Integer(100) == 100                     // true (unboxed vs int)
```

Also: `0 assertFalse==false for` `Integer` == `null` NPE-and only if the other side is primitive; if both sides objects, `==` is reference-compare, meaning null-safe (returns false). → Say "**always use equals**".

---

# PART C — ADVANCED (your differentiator)

> **Bridging note for the interview (say it proactively):**
> "My day-to-day is Java 21, but my foundation is measured on Java 8+ — the JD says Java 8 and above. **Java 8 added lambdas, Stream API, Optional, default/static interface methods, a new java.time, and the Java-8 HashMap treeification/red-black-tree internals.** In 2014 base these same ideas, and I can also mention what 11 brought (`var`, `HttpClient`, `String.lines/strip/repeat/isBlank`, single-file run, removed Java EE/ modules, G1 became default GC) and 17 (`sealed`, records are 16 but usable there, pattern matching for switch in preview/21, removed deprecated-must features like SecurityManager) — and the LJS-21 big one: **virtual threads**."

## C1. Can you override a static method? (classic "no but...")

**No.** Static methods are bound at **compile time** to the static type of the reference; a subclass defining the same signature merely **hides** the parent method (static hiding) — no dynamic dispatch, no `@Override` (won't compile with the annotation). Field hiding is analogous (`Parent.f` vs `Child.f`). Also `super.staticMethod()` and `ClassName.staticMethod()`.

## C2. Can an abstract class have a constructor? If yes, who calls it and why?

**Yes.** It's called from the subclass constructor via an implicit or explicit `super(...)` chain — needed to initialize abstract-class field/`final` state and common wiring (a *Template-method* pattern). Since abstract classes can't be `new`-ed directly, the ctor runs only when a concrete subclass is instantiated. **Can an abstract class be `final`?** — Compile error (contradiction: can't instantiate, can't extend ⇒ useless). Can have `static`, `private`, and `abstract` and `default`-like concrete methods.

## C3. Can an interface have a constructor? Static/instance methods?

**No constructor** — interfaces aren't instantiated (only anonymous implementations are objects of other classes). Fields are implicitly `public static final` (constants), no instance state, so there is nothing a constructor would do. Since Java 8: **default** and **static** methods; since Java 9: **private** and **private static** methods (helper sharing between default methods allowed); they have no constructable state. Call out: default methods CAN'T be called without an instance but static interface methods need not an instance and are only called via `InterfaceName.method()`, never inherited.

## C4. What is a record (Java 16 final)? Why is it a game changer?

A record is an **immutable data carrier** — final fields + accessor names + equal/hashCode/toString all auto-generated; you can add static factory/validation in a compact constructor. Perfect match for banking DTOs (AccountSnapshot, Txn, Customer).

```java
public record Transaction(String accNo, Instant when, double amount, Status status) {
    public Transaction {                                  // compact ctor — validation
        if (amount <= 0) throw new IllegalArgumentException("amount must be > 0");
        Objects.requireNonNull(accNo);
    }
    public Transaction(String accNo, double amount) {     // overloaded convenience ctor
        this(accNo, Instant.now(), amount, Status.PENDING);
    }
    public boolean isDeposit() { return amount > 0; }     // extra methods allowed
}
```

Records can implement interfaces, are implicitly `final`, extend `java.lang.Record`, have no setters by design. Fields are **final** — the class itself is final too, so no subclassing.

## C5. What are sealed classes (Java 17 final)? What problem do they solve?

`sealed` lets you **close the hierarchy to an approved set**, giving exhaustive `switch` with no default. Solves "I want an ADT — enum-of-variants-with-payload": Banking example — a `PaymentEvent` can only ever be AUTHORIZED | DECLINED | SETTLED.

```java
public sealed interface PaymentEvent permits PaymentEvent.Authorized,
                                       PaymentEvent.Declined,
                                       PaymentEvent.Settled { }
record Authorized(...)           implements PaymentEvent { }
record Declined(String reason)   implements PaymentEvent { }
record Settled(Instant at)       implements PaymentEvent { }
```

Subclasses of a sealed class must be `final` or `sealed`/`non-sealed`; `permits` list is mandatory only if classes not in the same file. Exhaustive switch on a sealed hierarchy is key (see next).

## C6. What is pattern matching for switch (Java 21 final) + pattern matching for instanceof (Java 16)? Show a modern "dispatch" chain.

```java
String describe(Object o) {
    return switch (o) {
        case Integer i when i > 100                       -> "big number: " + i;   // guard
        case Integer i                                    -> "number " + i;
        case Account a when a.isFrozen()                  -> "frozen " + a.name();
        case Transaction t && t.amount() > 1e6            -> "priority review";    // record destructure
        case null                                         -> "nothing";
        default                                           -> o.toString();
    };
}

// instanceof (Java 16) — used constantly instead of manual casting
double fee(Object txn) {
    if (txn instanceof InternationalTxn itx) return itx.amount() * 0.02;
    return 0.0;
}
```

Modern tools to say out loud alongside: `record` + `sealed` + `switch` pattern matching = full support for **ADT/algebraic data types** in Java.

## C7. Text blocks (Java 15) — where does it matter in banking code?

Multiline strings that preserve indentation while strip incidental leading whitespace (with `"""` up to "\s" m; SQL is the killer use-case.

```java
String QUERY = """
        SELECT acc_no, balance
          FROM accounts
         WHERE branch = :branch
           AND status = 'ACTIVE'
        """;
String JSON = """
        {"accNo": "%s", "balance": %s}""".formatted(accNo, balance);
```

Nice-to-know: escape sequences (`\`, `\\`), `\s` (explicit space), `"""` needs own line or `\"\"\"`-like escape.

## C8. `var` (Java 10) — what is it and what is NOT?

**Local-variable type inference** — compiler infers from the initializer; ONLY for local variables with initialization (not fields, params, returns, no uninitialized `var x;`, no null without explicit type, no lambda parameter type alone, no array with `{ }` initializer).

```java
var acc = new Account("SB-001", 1000.0);      // Account
var list = new ArrayList<Txn>();               // List<Txn> — inferred
var result = txnRepo.findAllByBranch("PUNE");  // inferred from method sig
```

Say: "It's still statically typed at compile time; `var` doesn't mean `Object`."

## C9. Java 17 — name the headline changes.

- **Sealed classes/interfaces** final.
- **Pattern matching for switch** still preview in 17 (final in 21); **pattern matching for instanceof** already final since 16.
- Strong encapsulation of **JDK internals** (sun.misc.Unsafe access blocked — support libraries upgraded instead of sun.misc.Unsafe // j./com.sun.*).
- Removed: **Applets/AWT**, **RMI activation**, SecurityManager ready for deletion, **Nashorn removed/standalone**.
- Switch expressions were finalized in 14 already — `case A -> label`.
- **ChaCha20-Poly1305** and modern crypto options, macOS aarch64 in, Z Garbage **non-experimental** (18 experimental → stable path).
- `RandomGenerator` API (17) clean random interfaces; `Level(Road)` describe `record` （16 final）, `instanceof` （16 final） — timeline: **8 lambdas → 9 modules → 10 var → 11 modules plus → 15 text blocks → 16 records/instanceof → 17 LTS sealed → 21 LTS virtual threads/patterns/String Templates (preview)**.

## C10. Virtual threads (Java 21) — explain and connect to high-throughput banking workloads.

Lightweight (few KB) threads scheduled onto carrier **platform threads** by the JVM; **cheap to block**, so you can use "thread per request" without exhausting OS threads — the model your servlet stack (Spring MVC/Boot Tomcat) already follows natively once configured.

```java
// One-liner: launch a million concurrent tasks where each blocks on JDBC
try (var executor = Executors.newVirtualThreadPerTaskExecutor()) {
    IntStream.range(0, 1_000_000).forEach(i ->
        executor.submit(() -> {
            var bal = jdbc.lookupAccount(i);          // thread cheap even while blocked
            return null;
        }));
}
```

Great for **IO-bound** (never for CPU-bound — pinning rules when synchronized blocks/FI-nal Native carry). Spring Boot 3.2+ `spring.threads.virtual.enabled=true` enables them.

## C11. Newer String methods (added Java 11+): quick-hits list.

| Method | Since | Does |
|---|---|---|
| `isBlank()` | 11 | whitespace-only check |
| `strip(), stripLeading(), stripTrailing()` | 11 | Unicode-aware trim (better than `trim()`) |
| `lines()` | 11 | Stream<String> of lines |
| `repeat(n)` | 11 | "ab".repeat(3) → "ababab" |
| `formatted(...)` / `String.format` | 15 | instance-style format |
| `stripIndent()`, `translateEscapes()` | 15 | text-block helpers |
| `chars()` | 9 | IntStream of chars |

Small win — you'll get asked "which methods came with Java 11" while coding a common warm-up.

## C12. Memory model of the heap — Generational GC: Eden, Survivor, Old, and Minor vs Full GC.

- **Young gen = Eden + 2 Survivor (S0/S1)**: objects born in Eden; after a **Minor GC**, survivors move between S0 ⇄ S1 (each round bumps the "age"); after `MaxTenuringThreshold` → **Tenured/Old**.
- **Old gen:** long-lived objects; **Full/Major GC** collects old (+ usually stops the world for all apps — the pause you want to minimize).
- **Metaspace** (Java 8+) holds **class metadata** (on native memory, grows dynamically, was PermGen before — notable interview answer); **String pool** on the heap; stack per thread.
- Large arrays/Humongous objects → straight to old gen in G1.

Interview one-liner: "Dead objects die young" — that's why minor GC is frequent and fast; Full GC is expensive.

## C13. CMS vs G1 (and newer collectors) — which collector, in one paragraph?

- **Parallel GC** (default through Java 8) — throughput-first, long pauses.
- **CMS** — concurrent-mark-sweep, low-pause but fragmentation + deprecated in J9+, **removed in Java 14**.
- **G1** (default since **Java 9**) — splits heap into **regions** (~2k, 1–32MB each, generational assignment may overlap), pause-prediction model collects regions with most garbage first ("garbage-first"), no long fragmented stay, mixed collections.
- **ZGC/Shenandoah** — sub-millisecond pauses for huge heaps (Java 11/15+, ZGC generational in 21).

Banking flavor: "Report supports old apps on Java 8 (`ParallelGC`); new services on 21 prefer **G1** default; ultra-low-latency (e.g., settlement engines) → **ZGC**."

## C14. `==` on Integer corner cases — the bonus exam gambit. (deeper than A11)

```java
Integer a = 127, b = 127;        // true — cache [-128,127]
Integer c = 128, d = 128;        // false — new objects beyond cache
Integer e = new Integer(100);    // deprecated; true for == vs unboxed
Integer f = 1000, g = 1000;      // false; f.equals(g) → true
int    h = 1000; f == h          // true  — f UNBOXES to primitives (mixed compare)
                                 // (mixed numeric compare ALWAYS unboxes side(s) to primitive)
```

Rule: when one side is primitive, `==` **unboxes** the other side and compares **values**; when both are objects it **never** unboxes and compares **references**. Traps: `Integer i = null; if (i == 100)` → NPE (unboxing null); in switch/ternaries `Integer != int` and mixed boxing of conditional expressions is also unboxy.

## C15. equals/hashCode contract violations — what actually breaks? (with consequences)

**Contract:** `a.equals(b) == true` ⇒ `a.hashCode() == b.hashCode()`; consistency required across calls (unless a field mutates); `equals(null)` is false; reflexive, symmetric, transitive.

Consequences when broken:
1. **Equals honored, hashCode not overridden:** Map/Set lookups miss → duplicate entries in HashSet, fans HashMap.get must return null.
2. **hashCode with random** per call (e.g., using `identityHashCode` of a name change) → object "disappears" mid-life.
3. **compareTo inconsistent with equals** in TreeSet/TreeMap → order-based containers drop equal-by-equals entries or keep duplicates.
4. **Mutating a key** after insertion → the bucket index changes; get returns null even though containsKey is next-instant-call — **why keys must be immutable**.
5. **AbstractList in a Set** with mutable `List` as key — the same hazard.

## C16. How to build an immutable class — recipe (and why it is auto thread-safe).

1. `final class` (no subclass override).
2. All fields `private final`.
3. No setters; only getters.
4. **Defensive copy** on input (constructor receives a mutable `List` — copy into internal unmodifiable) and **on output** (return `List.copyOf(state)`).
5. If it has mutable components (`Date`, arrays, collections), never expose them raw.

```java
public final class Customer {                      // thread-safe by design
    private final String name;
    private final LocalDate dob;
    private final List<Account> accounts;
    public Customer(String name, LocalDate dob, List<Account> accs) {
        this.name = name; this.dob = dob;
        this.accounts = List.copyOf(accs);         // defensive copy on the way in
    }
    public List<Account> accounts() { return List.copyOf(accounts); } // safe way out
}
```

**Thread-safety for free:** an immutable object's state can't change after construction → need no synchronization; final fields give a **safe publication** guarantee (per JMM). Strings/BigDecimal/LocalDate all use this recipe. For mutators, return a **new object** (see `BigDecimal.add()` returns new instance).

## C17. Shallow copy vs deep copy vs cloned copies?

- **Shallow:** `clone()` (Object.clone, needs `Cloneable`) copies only the top-level field values; nested objects/arrays are **shared references** → mutating the copy's inner list mutates the original.
- **Deep:** copies through the whole graph — either recursive cloning, **copy constructors**, or serialize/deserialize round-trip. Modern advice: **avoid `Cloneable` (a broken design); prefer copy constructors / `record`s / `List.copyOf`.**

```java
class Statement implements Cloneable {
    List<Txn> txns;
    @Override protected Statement clone() {         // make it deep
        Statement c = (Statement) super.clone();
        c.txns = new ArrayList<>(txns);              // copy inner
        return c;
    }
}
```

(More simply: `record` is a handy carrier with one-liner deep-copy semantics via new `Transaction(old.accNo(), old.amount())`.)

## C18. Serializable vs Externalizable; what is `transient`?

- **Serializable** — `java.io.Serializable` marker interface; default reflection-based whole-object write; use **`transient`** to skip fields (password, Connection, volatile caches), read final fields via `readObject`; `serialVersionUID` should be pinned to avoid `InvalidClassException` across schema changes; `static` fields never serialized (class-level).

```java
class Txn implements Serializable {
    private static final long serialVersionUID = 1L;
    private String accNo;
    private transient String cardCvv;              // never persisted
}
```

- **Externalizable** (`java.io.Externalizable`) — you **write full control** with `writeExternal/readExternal`; fields must have no-arg ctor to recreate; typically faster/smaller but much more plumbing.
- Bonus: Java record serialization built-in since 17 (defaults canonical write), and `ObjectInputFilter` recommended for validating untrusted streams.

**Traps:** "Will `transient` work on static?" — static isn't serialized at all; final fields **can** be serialized; `List` subtypes real type must implement Serializable (gotcha when a field is an interface type).

## C19. What is a marker interface? Why not just use an annotation?

An interface with **no methods** that only *tags* a type so that JVM/framework code can check `instanceof` at runtime — `Serializable`, `Cloneable`, `RandomAccess` (which `ArrayList` implements for a faster loop decision, `LinkedList` does not). Annotations were introduced in Java 5 and are the modern replacement for tool-level tagging; but `Cloneable`/`Serializable` predate them and remain in the JDK. `RandomAccess` is a nice depth add-on: `Collections.binarySearch` and `ArrayList/Vector` implement it, `LinkedList` doesn't — some utility code branches on it.

## C20. JVM class loading basics — loading, linking, initialization; who loads what?

- **Loading:** finds the byte stream, produces a `Class` object; done by **class loaders** — **Bootstrap** (core/JDK: java.lang, jdk.internal), **Platform/Extension** (JDK ext / modules), **Application** (+ your custom loaders). **Delegation model:** a loader **first** asks its parent, only loads it if the parent fails — guarantees uniqueness of `java.lang.String` (can't shadow core classes) and prevents security bypass; may find class in its own path otherwise.
- **Linking:** verify → prepare (static fields default values) → resolve (optional, lazy symbolic refs).
- **Initialization** — `static{}` blocks + static initializers in text order, **only once, on first "active use"** (`new`, static method call, static field access, reflection, main class, etc.).
- A class `ClassCastException` cross-loader same-FQCN two `Class` objects — classloader identity matters.

## C21. How would you design an LRU cache? (Linked HashMap answer and then a ConcurrentHashMap alternative)

Classic interview close-out. Two accepted designs:

1. **Override a `LinkedHashMap` with access-order** (perfect fit since Java keeps internal descending links):

```java
class LruCache<K, V> extends LinkedHashMap<K, V> {
    private final int maxEntries;
    LruCache(int max) { super(max, 0.75f, true); this.maxEntries = max; }  // access-order!
    @Override protected boolean removeEldestEntry(Map.Entry<K, V> e) {
        return size() > maxEntries;
    }
}
```

2. **Thread-safe flavor:** wrap operations under `synchronized`, or use `ConcurrentLinkedHashMap`/Caffeine in production; if you must DIY with a map, keep a **doubly linked list** + map to nodes for O(1) both lookups and recency moves.

**LruCache get flow with `accessOrder=true`:** every `get()`/`put()` touches move that entry to **MRU (most-recent) tail**; eviction removes from the **LRU head** (eldest). `putIfAbsent`/`compute` with a **cache-size eviction** policy is an alternative you can describe.

## C22. Double-Checked Locking — why `volatile` is mandatory?

The naive "check-then-act" twice-to-reduce-lock pattern breaks because **constructor work may be reordered/visible before the reference is published**; another thread can see a non-null, half-initialized instance. `volatile` forbids that reordering w.r.t. publication (JMM happens-before).

```java
public class IdGen {
    private static volatile IdGen instance;   // volatile is the secret
    public static IdGen getInstance() {
        if (instance == null) {                     // 1st check (no lock)
            synchronized (IdGen.class) {
                if (instance == null) instance = new IdGen();  // safe publication
            }
        }
        return instance;
    }
}
```

Alternatives worth naming: **holder idiom** (`private static class H { static final IdGen I = new IdGen(); }` — class-init is JVM-thread-safe), or just an `enum` singleton, or **dependencies injected by Spring** but singleton scope is not a thread-safe-handout — proving the distinction on top adds points.

## C23. Builder pattern — why it wins over telescoping constructors (+ fluent chaining).

```java
Account acc = Account.builder()
                     .accNo("SB-2210")
                     .branch("PUNE")
                     .type(Type.SAVINGS)
                     .kyc(Kyc.FULL)
                     .build();                          // immutable result
```

Use when many optional params or when the object must be **immutable** (record classes use the compact telescoping form) — vs the "telescoping constructor" anti-pattern of N overloads. Mention **Lombok's `@Builder`** in real projects. Also handy for the "fluent" writing style when setters return this.

## C24. Defensive copies — what, why, when?

Rule: when an object hands out a reference to an internal mutable state, callers can corrupt it, so **copy in and copy out** at class boundaries — including for `List`, `Map`, `Date`, arrays. Use `List.copyOf`, `Map.copyOf`, `Collections.unmodifiableList` (note: the latter is a **view** — underlying list can still be mutated by the owner). Bank-flavored: `Account.statement()` returning a copy of the last 10 transactions prevents callers from falsifying history.

```java
public List<Txn> getStatement() {
    return List.copyOf(txns);          // caller-safe; also mark List.copyOf throws NPE on null
}
```

## C25. Can you `new` an abstract class? Anonymous inner class with a twist? (tailwind trap)

**No** — an abstract class cannot be instantiated. However `new abstractType() { ... }` compiles — that's an **anonymous subclass** implementing all abstract methods, not an instance of the abstract class itself. Same applies to interfaces — anonymous implementation. Since Java 9, anonymous classes **can** have diamond operator `<>` if the inferred type is denotable.

```java
Runnable r = new Runnable() { public void run() { } };      // anonymous impl (pre-lambda)
Comparator<Account> c = new Comparator<>() {                 // Java 9 diamond allowed
    public int compare(Account a, Account b) { ... }
};
```

---

# ⚡ RAPID REVISION CHEAT SHEET (golden lines)

- **`==` on objects = reference; `.equals()` = value; ALWAYS compare boxed wrappers with equals.** Integer cache: −128..127 only.
- **String is immutable, cached hashCode, String pool on heap** — that's why it's a safe HashMap key; StringBuilder for loops.
- **Overloading = compile-time (params differ); Overriding = runtime (same signature, covariant return, wider access OK)** — static/private/final methods are not truly overridden.
- **HashMap put:** `hash ^ (h>>>16)` → `(n-1) & hash` → walk bucket; overwrite on equals; **treeify at 8 with table ≥ 64; untrees at 6; rehash at load factor 0.75 (size > cap×0.75)**; 1 null key allowed.
- **`HashSet` = `HashMap` with a dummy PRESENT value for the element as key.**
- **ConcurrentHashMap:** bin-level locks + CAS on first insertion, lock-free reads, weakly consistent iterator, no nulls; use `computeIfAbsent/merge` for atomic per-key work.
- **Fail-fast** (`modCount`) throws CME; fix with `Iterator.remove`, `removeIf`, or use CopyOnWriteArrayList / ConcurrentHashMap (snapshot/weakly consistent).
- **Streams: intermediate ops are LAZY**, no work until the terminal op; single-use; map = 1:1, flatMap = 1:N flattened; `sorted` on objects uses stable **TimSort**, primitives use dual-pivot **quicksort** (unstable).
- **Optional is for return types only**; misuse = field/parameter/get() without check; use `orElseGet` for lazy defaults, `orElseThrow` for errors.
- **volatile = visibility (no atomicity); synchronized = visibility + atomicity (blocking); Atomic* = CAS lock-free atomicity.** `x++` on volatile is NOT atomic.
- **`wait()` releases the lock, `sleep()` doesn't**; always wait inside `while(condition)` in a synchronized block; notifyAll over notify when in doubt.
- **ExecutorService shutdown():** always in `finally`; prefer fixed pool sized near cores for CPU-bound, higher for IO-bound; never hoard threads in the common FJ pool.
- **try-with-resources:** reverse close order, suppressed exceptions via `getSuppressed()`, requires `AutoCloseable`.
- **catch order: specific → general, or compile error; multi-catch parameter is effectively final.**
- **Immutable recipe:** final class + final fields + defensive copies in/out → automatically thread-safe.
- **equals/hashCode contract:** equal objects MUST have equal hashCodes; violating it corrupts HashSet/HashMap; mutating a Map key after insertion loses the entry.
- **Java 8 = lambdas, Streams, Optional, default/static interface methods, java.time, HashMap treeification; 11 = var-era HttpClient + String.lines/strip/repeat + G1 default (actually 9); 17 LTS = sealed classes, strong encapsulation, records (16); 21 LTS = virtual threads, pattern matching for switch, record patterns.**
- **GC:** objects die young (Eden→Survivor→Old), minor GC fast, full GC expensive; **G1 default since Java 9**, ZGC for sub-ms pauses; Metaspace (heap-external, since Java 8) replaced PermGen.
- **Static methods are not overridden** (they're hidden), **interfaces have no constructors**, **abstract classes do**, and `new AbstractType(){...}` is an anonymous subclass — not instantiation of the abstract class.
- **LRU in one line:** `new LinkedHashMap<>(cap, 0.75f, true)` + override `removeEldestEntry`.
