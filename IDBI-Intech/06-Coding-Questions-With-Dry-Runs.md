# 06 · Coding Questions with Dry-Runs (the skill interviewers actually grade)

> **Why this file matters most:** At companies like IDBI Intech, the coding round is rarely hard LeetCode — it's **logic clarity + can you trace your own code**. The winning skill is the **dry run**: executing your program on paper, line by line, before the interviewer asks "are you sure?". This file trains exactly that, with ~30 problems, step-by-step trace tables, and Java "predict the output" traps.

---

## PART 0 — The Dry-Run Method (learn once, apply everywhere)

**The 7-step interview loop for ANY coding question:**

1. **Restate** the problem in your own words (10 sec). Catches misreads instantly.
2. **Ask 2–3 boundary questions**: empty input? duplicates? negative numbers? null? max size?
3. **Pick a tiny example + walk it manually first** (before writing any code). Example: "for `[2,7,11,15]`, target 9 → 2+7=9 → indexes 0,1". This *is* your dry run seed.
4. **State the approach out loud** + name the data structure: "I'll use a HashMap of seen values → O(n) time, O(n) space."
5. **Write pseudocode / code in small chunks**, narrating each chunk.
6. **Full dry run** on the example (the table technique below), **before** declaring done.
7. **Debrief**: complexity (time/space), edge cases (empty, single element, all-same, negatives), what changes if the input size is huge.

### The trace-table technique (the core skill)

For every variable that changes, keep a column. Update it **exactly as the code exec** would — no assuming. Example skeleton for a loop over `int[] a = {5, 2, 8}`:

| step | i | a[i] | max | why |
|---|---|---|---|---|
| init | – | – | -∞ | |
| 1 | 0 | 5 | 5 | 5 > -∞ |
| 2 | 1 | 2 | 5 | 2 < 5 |
| 3 | 2 | 8 | 8 | 8 > 5 |

For recursion, draw the **call stack** instead. For HashMap problems, draw the **map's contents** at each step. That's it — the entire skill is "make the invisible memory visible."

---

# PART A — String & Array problems (the classic round-1 set)

## A1. Reverse a String without built-in reverse

```java
public static String reverse(String s) {
    char[] c = s.toCharArray();
    int i = 0, j = c.length - 1;
    while (i < j) {
        char t = c[i]; c[i] = c[j]; c[j] = t;   // swap
        i++; j--;
    }
    return new String(c);
}
```

**Dry run with `s = "ahit"` (a-h-i-t):**

| step | i | j | swap? | array state |
|---|---|---|---|---|
| init | | | | a h i t |
| 1 | 0 | 3 | yes (a↔t) | t h i a |
| 2 | 1 | 2 | yes (h↔i) | t i h a |
| 3 | 2 | 1 | i<j false → stop | t i h a |

✅ Output `t i h a` → `"tiha"`. Loop runs `len/2` times. **Say:** O(n) time, O(n) space for the char array (strings are immutable).
**Follow-up:** "In place, if input were a char[]?" — same code, O(1) extra space.

## A2. Palindrome check (two pointers)

```java
public static boolean isPalindrome(String s) {
    int i = 0, j = s.length() - 1;
    while (i < j) {
        if (s.charAt(i) != s.charAt(j)) return false;
        i++; j--;
    }
    return true;
}
```

**Dry run `"NAMAN"`** — landmark interview example:

| step | i | j | charAt i | charAt j | equal? |
|---|---|---|---|---|---|
| 1 | 0 | 4 | N | N | ✓ → continue |
| 2 | 1 | 3 | A | A | ✓ → continue |
| 3 | 2 | 2 | loop ends (i<j false) | | → **true** |

**Dry run `"JAVA"`:** step 1: J vs A → mismatch → **false**, returns early.
**Edge cases to say out loud:** empty string → true (loop never runs); single char → true; ignore case (`Character.toLowerCase`) and ignore non-letters if asked. This dry run is a demo of why the loop-condition corner is worth tracing: for odd-length strings the center `i == j` comparison never even runs (i<j guard handles it).

## A3. Character frequency count (the HashMap pattern — THE most reused code in interviews)

```java
public static Map<Character, Integer> charCount(String s) {
    Map<Character, Integer> freq = new HashMap<>();
    for (char ch : s.toCharArray()) {
        freq.merge(ch, 1, Integer::sum);   // if absent → 1, else old+1
    }
    return freq;
}
```

**Dry run with `s = "babaa"`** — draw the MAP's state each step:

| step | char | map BEFORE | merge does | map AFTER |
|---|---|---|---|---|
| init | | {} | | {} |
| 1 | b | {} | absent → 1 | {b=1} |
| 2 | a | {b=1} | a absent → 1 | {b=1, a=1} |
| 3 | b | {b=1,a=1} | b=1+1 | {b=2, a=1} |
| 4 | a | {b=2,a=1} | a=1+1 | {b=2, a=2} |
| 5 | a | {b=2,a=2} | a=2+1 | {b=2, a=3} |

**Result: {b=2, a=3}** → "b appears 2 times, a 3 times." O(n) time, O(k) distinct chars.
**Interviewer follow-up:** "Why HashMap and not int[26]?" — int[26] is O(1) & faster **if** input is lowercase-only ASCII; HashMap is general (Unicode, mixed case). Name the trade-off → sounds senior.

## A4. First non-repeating character

```java
public static Character firstNonRepeat(String s) {
    Map<Character, Integer> count = new LinkedHashMap<>();  // preserves insertion order!
    for (char ch : s.toCharArray()) count.merge(ch, 1, Integer::sum);
    for (Map.Entry<Character, Integer> e : count.entrySet())
        if (e.getValue() == 1) return e.getKey();
    return null;
}
```

**Dry run `"swiss"`:**

| step | ch | map after |
|---|---|---|
| 1 | s | {s=1} |
| 2 | w | {s=1, w=1} |
| 3 | i | {s=1, w=1, i=1} |
| 4 | s | {s=2, w=1, i=1} |
| 5 | s | {s=3, w=1, i=1} |
| scan | | s=3 ✗, w=1 ✓ → **return 'w'** |

**Why LinkedHashMap, not HashMap?** — classic interview check. Both have O(1) ops, but we need **first-insertion order** preserved; plain HashMap's iteration order is unspecified — the bug would be silent, not a crash. **Follow-up trick: "for `aabbcc`?"** No char has count 1 → returns `null` — say you handle that (an `Optional` return is more elegant).

## A5. Are all characters unique (3 solutions, interviewer picks your challenge)

```java
// Solution 1 — boolean[256] (ASCII-only, O(n) time, O(1) space)
public static boolean allUnique(String s) {
    boolean[] seen = new boolean[256];
    for(char ch : s.toCharArray()) {
        if (seen[ch]) return false;   // pigeonhole: any repeat → result known, stop early
        seen[ch] = true;
    }
    return true;
}
```

**Dry run `"code"`:** c→mark; o→mark; d→mark; e→mark → true.
**Dry run `"abcda"`:** at 2nd `a`, `seen['a']` already true → false. Dry run a pigeonhole claim: any string of length > 256 returns false FAST.

Bonus one-liners (say them): brute force compare each pair O(n²); sort chars and check neighbors O(n log n); HashSet-add-returns-false.

## A6. Second largest without sorting (classic for THIS level)

```java
public static Integer secondLargest(int[] a) {
    int max = Integer.MIN_VALUE, sec = Integer.MIN_VALUE;
    for (int x : a) {
        if (x > max) { sec = max; max = x; }       // old champion becomes 2nd
        else if (x > sec && x != max) { sec = x; } // between max and sec
    }
    return (sec == Integer.MIN_VALUE) ? null : sec;   // <2 distinct values
}
```

**Dry run `[10, 5, 20, 20, 15]`** — watch the champion swaps:

| step | x | x > max? | sec | max |
|---|---|---|---|---|
| init | | | -∞ | -∞ |
| 1 | 10 | yes | **-∞→10? no wait** | — trace carefully:

Redo slowly (this is exactly why tracing matters — first pass had an error):

| step | x | test 1 (x>max) | test 2 (x>sec && x!=max) | sec after | max after |
|---|---|---|---|---|---|
| init | | | | -∞ | -∞ |
| 1 | 10 | T → sec=max(-∞), max=10 | – | -∞ | 10 |
| 2 | 5 | F (5<10) | 5 > -∞ && 5≠10 → T | **5** | 10 |
| 3 | 20 | T → sec=10, max=20 | – | **10** | 20 |
| 4 | 20 | F (not >) | 20>10 but 20==max → F (skip dup) | 10 | 20 |
| 5 | 15 | F | 15>10 && 15≠20 → T | **15** | 20 |

✅ **Answer: 15.** Return `null` for all-equal (e.g. `[7,7]`) → per coding-interview convention. O(n) single pass, O(1) space.

## A7. Move all zeros to end (two-pointer overwrite)

```java
public static void moveZeros(int[] a) {
    int pos = 0;                          // next slot for a non-zero
    for (int x : a) if (x != 0) a[pos++] = x;
    while (pos < a.length) a[pos++] = 0;  // backfill zeros
}
```

**Dry run `[1, 0, 3, 0, 5]`:**

| step | x | action | pos | array |
|---|---|---|---|---|
| init | | | 0 | 1 0 3 0 5 |
| 1 | 1 | a[0]=1, pos→1 | 1 | 1 0 3 0 5 |
| 2 | 0 | skip | 1 | 1 0 3 0 5 |
| 3 | 3 | a[1]=3, pos→2 | 2 | 1 3 3 0 5 |
| 4 | 0 | skip | 2 | 1 3 3 0 5 |
| 5 | 5 | a[2]=5, pos→3 | 3 | 1 3 5 0 5 |
| fill | | a[3..4]=0 | 5 | **1 3 5 0 0** |

O(n), stable for non-zeros. (Mention swap-based version preserves relative order without backfill.)

## A8. Missing number 1..N (sum — instant "one-shot" solve)

```java
public static int missing(int[] a, int n) {           // n numbers 1..n with one missing
    long expected = (long) n * (n + 1) / 2;
    long actual = 0;
    for (int x : a) actual += x;
    return (int) (expected - actual);
}
```

**Dry run n=5, a = [1,2,4,5]:** expected = 15, actual = 12 → **missing 3**. O(n) time, O(1) space.
**Why `long`?** — the overflow trap: n up to ~65535 fits int, but n*(n+1)/2 for n=100,000 ≈ 5.0e9 > Integer.MAX_VALUE → **this is a correct-coding trap they plant deliberately**. Also know the XOR variant (avoids overflow entirely).

## A9. Two Sum with HashMap (fresh grad favorite)

```java
public static int[] twoSum(int[] a, int target) {
    Map<Integer, Integer> seen = new HashMap<>();   // value → index
    for (int i = 0; i < a.length; i++) {
        int need = target - a[i];
        if (seen.containsKey(need)) return new int[]{ seen.get(need), i };
        seen.put(a[i], i);
    }
    return null;
}
```

**Dry run a=[2,7,11,15], target=9** — walk the map:

| step | i | a[i] | need = 9−a[i] | seen has need? | map after |
|---|---|---|---|---|---|
| 1 | 0 | 2 | 7 | no (empty) | {2→0} |
| 2 | 1 | 7 | 2 | **YES (index 0)** → return [0,1] | — |

✅ [0,1]. O(n) time / O(n) space vs brute-force O(n²).

## A10. Rotate array right by k (reversal algorithm — the *clever* one)

```java
public static void rotate(int[] a, int k) {
    k %= a.length;                       // k can exceed length!
    reverse(a, 0, a.length - 1);          // full reverse
    reverse(a, 0, k - 1);                 // first k
    reverse(a, k, a.length - 1);          // rest
}
```

**Dry run a=[1,2,3,4,5], k=2** — three snapshot states:

| phase | array |
|---|---|
| start | 1 2 3 4 5 |
| after full reverse | 5 4 3 2 1 |
| after reverse [0..1] | 4 5 3 2 1 |
| after reverse [2..4] | 4 5 1 2 3 ✅ |

**Follow-up:** "What if k = 7?" → `7 % 5 = 2` — same result. And negative/empty handled by guard. O(n) time, O(1) space (the naive temp array is O(n) space).

---

# PART B — Recursion & Stack problems (with call-stack dry runs)

## B1. Factorial recursion — the call-stack dry run you MUST be able to draw

```java
public static int fact(int n) {
    if (n <= 1) return 1;        // base case
    return n * fact(n - 1);       // recursive case
}
```

**Call stack for `fact(4)`** — TOP of stack at bottom of table:

| # | frame | action |
|---|---|---|
| 1 | fact(4) | needs fact(3) → **waits** |
| 2 | fact(3) | needs fact(2) → waits |
| 3 | fact(2) | needs fact(1) → waits |
| 4 | fact(1) | base case → **returns 1** |
| 5 | fact(2) | resumes: 2 × 1 = **2** → returns 2 |
| 6 | fact(3) | resumes: 3 × 2 = **6** → returns 6 |
| 7 | fact(4) | resumes: 4 × 6 = **24** → returns 24 |

✅ **24.** Notice the pattern: "goes DOWN until base case, then computes coming UP." For big n → `StackOverflowError` — mention tail-recursion not in Java (no TCO) → iterative fix. This single dry run also arms you for tree-DFS and string-reverse-recursion.

## B2. Reverse a string with recursion (the call stack trick)

```java
public static String rev(String s) {
    if (s.isEmpty()) return s;                    // base
    return rev(s.substring(1)) + s.charAt(0);     // solve rest, then glue first char to END
}
```

**Stack for `rev("abc")`:**

| call | returns | derivation |
|---|---|---|
| rev("abc") | "cba" | rev("bc") + 'a' |
| rev("bc")  | "cb" | rev("c") + 'b' |
| rev("c")   | "c" | rev("") + 'c' |
| rev("")    | "" | base case |

Unwind upward: "" → "c" → +b → "cb" → +a → **"cba"**. Also state: substring() creates new strings → O(n) per level → O(n²) total — mention you'd pick the two-pointer version (A1) for efficiency. This answer impresses.

## B3. Balanced parentheses (Stack — extremely common for THIS JD)

```java
public static boolean balanced(String expr) {
    Deque<Character> st = new ArrayDeque<>();       // behaves as a stack
    for (char ch : expr.toCharArray()) {
        if (ch == '(' || ch == '[' || ch == '{') {
            st.push(ch);
        } else if (ch == ')' || ch == ']' || ch == '}') {
            if (st.isEmpty()) return false;          // closing without opener
            char open = st.pop();
            if ((ch == ')' && open != '(') ||
                (ch == ']' && open != '[') ||
                (ch == '}' && open != '{')) return false;
        }
    }
    return st.isEmpty();                              // "([)]" trap ends with junk in stack
}
```

**Dry run 1 — `"{[( ) ]}"` typed as `"{[()]}":`**

| step | ch | action | stack |
|---|---|---|---|
| 1 | { | push | { |
| 2 | [ | push | { [ |
| 3 | ( | push | { [ ( |
| 4 | ) | pop '(' — matches | { [ |
| 5 | ] | pop '[' — matches | { |
| 6 | } | pop '{' — matches | empty → **true** |

**Dry run 2 — the trap `"([)]"`:**

| step | ch | stack |
|---|---|---|
| 1 | ( | ( |
| 2 | [ | ( [ |
| 3 | ) | pop '[' — **')' needs '(' → mismatch → false** ✅ |

**Dry run 3 — `")"`:** closes before opener → stack empty on pop → false.
**Dry run 4 — `"("`:** ends with leftover `( → st.isEmpty() false → false`. Four examples cover all 4 failure modes out loud — that's a hire signal.

## B4. Fibonacci loop + trace

```java
public static int fib(int n) {
    if (n <= 1) return n;
    int a = 0, b = 1;
    for (int i = 2; i <= n; i++) {
        int t = a + b; a = b; b = t;    // slide the window
    }
    return b;
}
```

**Dry run fib(6):**

| i | t = a+b | a after | b after |
|---|---|---|---|
| start | | 0 | 1 |
| 2 | 1 | 1 | 1 |
| 3 | 2 | 1 | 2 |
| 4 | 3 | 2 | 3 |
| 5 | 5 | 3 | 5 |
| 6 | 8 | 5 | **8** |

O(n) time, O(1) space — versus the naive recursive fib O(2ⁿ) (say that! and mention `Map<Integer,Integer>` memoization).

## B5. Count digits / sum of digits (with negative guard)

```java
public static int digitSum(int n) {
    n = Math.abs(n);
    int sum = 0;
    while (n > 0) { sum += n % 10; n /= 10; }
    return sum;
}
```

**Dry run n=4725:** 4725%10=5 → sum 5, n=472 → sum 14, n=47 → sum 21, n=4 → sum 25, n=0 stop → **25**. Modulo-trace style is identical for: reverse a number, Armstrong check (sum of cube of digits == number → 153: 1+125+27=153 ✅), palindrome number.

## B6. Prime check (with loop-corner dry run)

```java
public static boolean isPrime(int n) {
    if (n < 2) return false;
    if (n % 2 == 0) return n == 2;
    for (int d = 3; (long) d * d <= n; d += 2)   // only up to √n, odd only
        if (n % d == 0) return false;
    return true;
}
```

**Dry run n=49:** d=3 → 9≤49, 49%3≠0 → d=5 → 25≤49, 49%5≠0 → d=7 → 49≤49, 49%7==0 → **false** (7×7). The `(long) d*d` cast is the overflow trick for big n — say it.
**Trace n=9:** d=3, 9≤9, 9%3==0 → false. **Trace n=11:** d=3 (9≤11, ≠0) → d=5 (25>11 stop) → true.
Follow-up: print primes 1..N → Sieve of Eratosthenes (mark multiples; O(n log log n)).

## B7. Swap two numbers without a temp variable (the trap version)

```java
int a = 5, b = 8;
a = a + b;   // 13
b = a - b;   // 13-8 = 5
a = a - b;   // 13-5 = 8 ✅
```
**Or XOR:** `a^=b; b^=a; a^=b;` — works bit-wise with no arithmetic. **Trap they may set:** "`a = a + b` on same line with `a += b -= a` order of evaluation?" — don't be clever; and the real trap: **integer overflow** of a+b for huge values → XOR version immune. Say both.

---

# PART C — Java "Predict the Output" traps (the ground they actually mine, ~70% of written rounds)

Each: code → your predicted output → the rule. **These rules ARE the JD's "Core Java" test.**

## C1. Integer cache (-128..127)

```java
Integer a = 127, b = 127; System.out.println(a == b);   // Line 1
Integer c = 128, d = 128; System.out.println(c == d);   // Line 2
```
**Output:** `true` then `false`.
**Rule:** autoboxing uses `Integer.valueOf` → cached objects for **-128..127** → `==` compares references. Outside cache → different objects. **Correct code always: `a.equals(b)` or unbox `.intValue()` or `==` only for primitives.** Cache 5★: also appears via `Long`, `Short`, `Character`.

## C2. String pool vs heap

```java
String a = "hi";        // pool
String b = "hi";        // same pooled object
String c = new String("hi");  // forced NEW object in heap
System.out.println(a == b);        // true
System.out.println(a == c);        // false
System.out.println(a.equals(c));   // true (content)
System.out.println(a.intern() == c.intern()); // true
```
**Rule:** literals are pooled & shared; `new String` always allocates; `==` = reference, `.equals` = content. Bonus: `String s = "a" + "b"` is computed at compile time ("ab"), `String t = s1 + s2` happens at runtime → new object.

## C3. finally wins over return

```java
public static int f() {
    try { return 1; }
    finally { System.out.print("finally "); return 2; }
}
```
**Output:** `finally ` then the method returns **2** — the `finally` return replaces 1. Truth-bomb follow-up: "return in finally swallows exceptions too" — e.g. RuntimeException thrown in try gets silently replaced. Best practice: never `return` or `throw` in `finally`.

## C4. Exception catch order

```java
try { throw new FileNotFoundException("x"); }
catch (Exception e)        { ... }  // ← compile error if placed before subclass
catch (FileNotFoundException e) { ... }
```
**Rule:** subclass first or the broader catch makes later catches **unreachable → compile error**. Multi-catch syntax: `catch (IOException | SQLException e)` — variable is effectively final.

## C5. Post vs pre increment inside expressions

```java
int i = 5;
System.out.println(i++ + ++i);   // ?
```
Trace: read i=5 (post) → i becomes 6 → pre-increment → i=7, uses 7 → 5+7 = **12**. And:
```java
int a = 10; a = a++ + a++;   // trace
```
a++ gives 10 (a→11); second a++ gives 11 (a→12); sum 21 assigned → final **21** (final increment got overwritten by the assignment!). Two traces, two different corner lessons — draw them both.

## C6. Short-circuit && vs &

```java
int a = 0;
if (a != 0 && 10/a > 1) { }     // safe — second operand never runs
if (a != 0 &  10/a > 1) { }     // ArithmeticException: / by zero
```
**Rule:** `&&` short-circuits; `&` evaluates both; `||` vs `|` same story.

## C7. ArrayList remove(int) vs remove(Object)

```java
List<Integer> list = new ArrayList<>(List.of(10, 20, 30));
list.remove(1);        // removes INDEX 1 → [10, 30]  !!
list.remove(Integer.valueOf(10));  // removes the OBJECT 10 → then empty-ish
```
Classic overload trap. In interviews with raw `List` of `Integer`, say: "watch out — `remove(1)` is by index" and that boxed types need `remove(Integer.valueOf(...))`.

## C8. HashMap with mutable key (senior-signal trap)

```java
List<Integer> key = new ArrayList<>(List.of(1));
Map<List<Integer>, String> map = new HashMap<>();
map.put(key, "x");
key.add(2);                      // hash CHANGES after insert
System.out.println(map.get(key));  // null — the entry is lost in a wrong bucket
```
**Rule:** hash is computed **once on insertion** (in HashMap.put); mutating a key → hashCode changes → get() hashes to the wrong bucket → unreachable. **Keys must be immutable.** Ties to reimplementing `hashCode/equals` contract (from `01-Core-Java`).

## C9. switch fallthrough vs new-style

```java
int x = 2;
switch (x) {
  case 1: System.out.print("one");
  case 2: System.out.print("two");
  case 3: System.out.print("three");   // no break!
  default: System.out.print("other");
}
```
**Output:** `twothreeother` — matching case 2 falls through and keeps executing until it hits a `break` or the end of the switch. New `switch` expressions (Java 14+): arrow syntax, per-case scope, `yield`, **no fallthrough** — great Java-21 talking point.

## C10. Static initialization order

```java
class Parent { static { System.out.print("P-static "); } Parent() { System.out.print("P-ctor "); } }
class Child extends Parent {
    static { System.out.print("C-static "); }
    Child() { System.out.print("C-ctor "); }
}
new Child();
```
**Order exactly:** `P-static → C-static → P-ctor → C-ctor`. Rule: static blocks of the hierarchy (superclass → subclass) run at class-load (once), then constructors top-down with `super()` implicit. This single output is a *hire-signal question* in many written tests.

## C11. String concatenation inside a loop

```java
String s = "";
for (int i = 0; i < 100; i++) s += i;   // creates ~100 new strings — O(n²)
```
**Rule:** strings immutable → every `+=` allocates. Fix: `StringBuilder.append` → O(n). They'll ask "why is this slow?" — dry-run the semantics.

## C12. Autobox + null → NPE at runtime, not compile time

```java
Integer i = null;
int x = i;   // NullPointerException HERE (unboxing) , not at line 1
```
And in a `Map<String,Integer>` with `getOrDefault` vs `get` + `int` unbox — the same crash shape.

---

# PART D — Streams & Collections dry runs (Java 8 ≈ JD's sweet spot)

## D1. Stream pipeline trace (`filter → map → collect`) — narrate LEFT-TO-RIGHT as machine stages

```java
List.of(1, 2, 3, 4, 5, 6).stream()
    .filter(n -> n % 2 == 0)      // stage 1
    .map(n -> n * n)              // stage 2
    .collect(Collectors.toList()); // stage 3
```
**Element-by-element element flow diagram (know the ORDER — streams pull per element, not per stage):**

| note | what happens |
|---|---|
| element 1 | 1 → filter: odd → **dropped (map never sees it)** |
| element 2 | 2 → filter pass → map → 4 |
| element 4 | 4 → filter pass → map → 16 |
| element 6 | 6 → pass → map → 36 |
| final | `[4, 16, 36]` |

**Triple-score follow-up:** "Streams are lazy — what does that MEAN?" (intermediate ops build a pipeline, nothing runs until terminal op; and flat-eval per element through all stages — one element at a time). Bonus: short-circuit terminal ops like `findFirst`, `anyMatch`, `limit(3)` — not everything even gets evaluated!

## D2. `reduce` trace (left fold)

```java
List.of(1,2,3,4).stream().reduce(0, Integer::sum);
```
**Reduction trace:** init 0 → 0+1=1 → 1+2=3 → 3+3=6 → 6+4=10 → **10**. With identity 100: 100+1+2+3+4 = 110 — say "identity ≠ just a default; it changes ORDER-independently, and with parallel streams identity is per-thread then combined — that's why identity must be associative & neutral plus commutative for correctness".

## D3. `groupingBy` shape-of-result

```java
Map<Integer, List<Integer>> s = List.of(1,2,3,4,5,6).stream()
    .collect(Collectors.groupingBy(n -> n % 3));
```
**Result:** `{0=[3,6], 1=[1,4], 2=[2,5]}` — map of K → List. And `partitioningBy(pred)` is the boolean-only special case: `{false=[1,3,5], true=[2,4,6]}`. Know `Collectors.toMap(keyFn, valFn, mergeFn)` merge — the duplicate-key IllegalStateException trap (Q: what if 2 keys collide?).

## D4. Comparator sorting trace (`Comparator.comparing` chains)

```java
record Emp(String name, int age) {}
List.of(new Emp("B" ,25), new Emp("A",30), new Emp("C",25)).stream()
    .sorted(Comparator.comparing(Emp::age).thenComparing(Emp::name))
    .map(Emp::name).collect(Collectors.toList());
```
**Sort-state trace (insertion path with a stable sort — Java's List.sort is merge/TimSort-safe = stable):**

| step | order so far |
|---|---|
| unsorted | [(B,25), (A,30), (C,25)] |
| by age | (B,25), (C,25), (A,30) with B before C (stable — original order kept) |
| tiebreak name | (B,25), (C,25), (A,30) → **[B, C, A]** |

Say: "comparator thenComparing handles ties; stable sort means equal keys keep original order." That single bonus line makes interviewers lean forward.

---

# PART E — SQL execution dry runs (SQL dry runs count as dry runs!)

## E1. Logical execution order (memorize this order — it answers 30% of SQL questions)

Written order: `SELECT … FROM … JOIN … WHERE … GROUP BY … HAVING … ORDER BY … LIMIT/FETCH`
**Actual execution:** `FROM/JOIN → WHERE → GROUP BY → HAVING → SELECT (~SELECT-list calc incl. aliases this late—that's why you can't use a select-alias in WHERE!) → ORDER BY → LIMIT`

## E2. Second-highest salary — the ONLY 3 answers worth having (with trace on data)

Sample data `SAVE Salary: [900, 800, 800, 600]`.

```sql
-- Way 1: Window function (modern, handles ties conceptually clear)
SELECT DISTINCT sal FROM (
  SELECT sal, DENSE_RANK() OVER (ORDER BY sal DESC) dr FROM sal
) t WHERE dr = 2;
```
**Dry run of DENSE_RANK() over [900,800,800,600]:**
| sal | dense_rank |
|---|---|
| 900 | 1 |
| 800 | 2 |  ← shared, no gap |
| 800 | 2 |
| 600 | 3 |
→ filtered `dr=2` → **800** ✅ (correct WITH ties).

```sql
-- Way 2: LIMIT+OFFSET (MySQL / Oracle 12c with FETCH)
SELECT sal FROM (SELECT DISTINCT sal FROM sal ORDER BY sal DESC)
FETCH FIRST 1 ROWS ONLY OFFSET 1;
```
nums: [900, 800, 600] dedup → skip 1 → row 2 → **800**.

```sql
-- Way 3: correlated subquery (works on ancient Oracle, interviewers love)
SELECT MAX(sal) FROM sal WHERE sal < (SELECT MAX(sal) FROM sal);
```
Inner max=900 → outer: max of salaries < 900 → **800**. (Same shape generalizes: 3rd highest = nested `<` twice, but ugly — prefer DENSE_RANK for Nth.)

## E3. ROW_NUMBER vs RANK vs DENSE_RANK — worth a whole dry run

Data `[900, 800, 800, 600]` ordered desc:

| sal | ROW_NUMBER | RANK | DENSE_RANK |
|---|---|---|---|
| 900 | 1 | 1 | 1 |
| 800 | 2 | 2 | 2 |
| 800 | 3 | 2 | 2 |
| 600 | 4 | 4 | 3 |

For "top earner per department" use **ROW_NUMBER + PARTITION BY dept ORDER BY salary DESC** → filter rn = 1. For "how many DISTINCT salaries are higher" → DENSE_RANK. **Every banking-interview SQL set includes this table.**

## E4. Running total trace

Data transactions for account 1: (+500, −200, +300) by date.

```sql
SELECT tdate, amount,
       SUM(amount) OVER (ORDER BY tdate) AS balance
FROM tx WHERE acc = 1 ORDER BY tdate;
```
**Trace order-by each row:**
| tdate | amount | running sum |
|---|---|---|
| Jan 1 | +500 | 500 |
| Jan 2 | −200 | 300 |
| Jan 5 | +300 | 600 |
= the **balance column** the statement must show.

## E5. Find duplicates (trace of GROUP BY + HAVING)

`emails: [a@x, b@x, a@x, c@x, a@x]` →
```sql
SELECT email FROM users GROUP BY email HAVING COUNT(*) > 1;
```
Trace: a@x count 3 → kept; b@x 1 → dropped; c@x 1 → dropped → **[a@x]**. Delete variant keeps lowest rowid:
```sql
DELETE FROM users u WHERE EXISTS (
  SELECT 1 FROM users u2
  WHERE u2.email = u.email AND u2.rowid < u.rowid);
```
Oracle-trace: earlier `rowid` wins (mention "same on PG/Oracle; MySQL use a self-join on MIN(id)").

---

# PART F — The one-page "how to answer EVERYTHING else" kit

### Approach templates (recognize & name the pattern out loud)
| Signal in the question | Likely pattern → first tool to reach for |
|---|---|
| "count occurrences / find pair / first unique" | HashMap seen/counter |
| "top-K / Nth largest / running max" | Heap? or one-pass min/max (for k=2) / PriorityQueue |
| "sliding window / longest subarray with…" | left-right two pointers with window state |
| "order matters / matching brackets / undo" | Stack |
| "tree / folder / JSON / nesting" | Recursion + base case (then BFS/DFS as needed) |
| "all pairs / subsets" | Recursion with include/exclude (backtracking) |
| "search space sorted / ~monotonic" | Binary search |
| "no extra space allowed" | in-place two-pointer / index tricks |
| "find the missing/duplicate in 1..N" | Sum/XOR/in-place marking (A8-style) |

### Complexity instincts to recite from memory
- Loop + loop → O(n²). Two independent loops same array → O(n). Halving work each step (binary search) → O(log n). Recursion branching by 2 → O(2ⁿ) unless memoized. Sort involved → O(n log n) floor. HashSet lookup O(1) average (worst O(n) historical, O(log n) Java-8 treeified buckets). HashMap ops O(1) average.

### Mistakes that get live-coders rejected (all fixable — check before you say "done")
1. Off-by-one loop bounds (`i <= n` vs `i < n`) — dry runs catch these.
2. Mutating what you're iterating (`ConcurrentModificationException`) → use iterators/removeOrDefault or copy.
3. Integer overflow (`sum` of big arrays, `a*a`) → `long` cast.
4. No base case in recursion → StackOverflowError.
5. Autobox `==` comparisons (C1).
6. Returning mutation effects as "side-effect-free" when the caller expected a new list.
7. Not handling empty / single-element / null input arrays.
8. Not stating complexity — even a right answer without complexity discussion loses points.
9. Silent-failure design (returning −1 instead of Optional) vs spoken trade-offs.
10. Copying code from ChatGPT-style memory with a bug & not dry-running it — **always dry-run your own code.**

### The magic closer (use it on every problem — 15 seconds, huge signal)
> "That's my solution: O(n) time, O(1) extra space. I've traced it on [example]; edge cases I'd also test: empty input, single element, and all-duplicates. If I were productionizing this, I'd guard nulls with an Optional return and document that duplicates keep the first occurrence."
That closer demonstrates: complexity ✓, dry-run done ✓, edge cases ✓, production sense ✓ — the EXACT four behaviors the IDBI Intech JD's "application development" bullet describes.

**Next:** practice by *writing the trace table*, not re-reading — pick 5 problems above daily; by day 7 you'll trace faster than you code.
