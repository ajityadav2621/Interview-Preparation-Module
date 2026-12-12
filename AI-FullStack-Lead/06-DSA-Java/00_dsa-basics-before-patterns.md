# 00 — DSA Basics You Must Own Before Learning Patterns

> Patterns are shortcuts. Without these basics, patterns become memorized templates that break on the first twist.

---

## 1. The problem-solving workflow (use in every interview)

```mermaid
flowchart TD
  R[Read twice: inputs, outputs, constraints] --> E[Work 2 small examples by hand<br/>+ 1 edge case]
  E --> C[Constraints → target complexity<br/>n ≤ 10^5 ⇒ O n log n]
  C --> B[State brute force + its complexity]
  B --> P[Identify pattern<br/>keywords + structure]
  P --> O[Optimize: what is repeated work?<br/>precompute / sort / hash / DP / monotonic]
  O --> D[Dry-run on example before coding]
  D --> K[Code cleanly: helper fns, good names]
  K --> T[Test: given, edge, large; then complexity]
```

**Edge cases checklist:** empty input, single element, all equal, negative numbers, zeros, duplicates, already sorted / reverse sorted, overflow (use `long`), very large n (recursion depth), disconnected graph, cycles, k = 0 / k > n.

---

## 2. Complexity — quick rules
- Nested loop over n → O(n²); halving each step → O(log n); recursion `T(n) = 2T(n/2) + O(n)` → O(n log n) (Master theorem).
- Recursion with branching b and depth d → O(bᵈ); memoized → O(#states × work per state).
- Sorting → O(n log n) lower bound for comparison sorts.
- Hash map ops O(1) average, O(n) worst (Java 8+ treeifies buckets → O(log n)).
- Java ~10⁸ simple ops/s ⇒ see table in `00-Basics-First/02`.

---

## 3. Core data structures (Java class → operations → complexity)

| Structure | Java | Key ops | Complexity |
|---|---|---|---|
| Dynamic array | `ArrayList`, `int[]` | get/set, append | O(1), O(1) amortized |
| Linked list | `LinkedList` (rarely), custom `ListNode` | insert/delete at known node | O(1) |
| Stack | `ArrayDeque.push/pop/peek` | LIFO | O(1) |
| Queue | `ArrayDeque.offer/poll/peek` | FIFO | O(1) |
| Deque | `ArrayDeque` both ends | sliding window max | O(1) |
| Hash map/set | `HashMap`, `HashSet` | put/get/contains | O(1) avg |
| Ordered map/set | `TreeMap`, `TreeSet` | floor/ceiling/first/last, range | O(log n) |
| Heap | `PriorityQueue` | offer/poll O(log n), peek O(1) | |
| Ordered insertion map | `LinkedHashMap` | LRU | O(1) |
| Bitset | `BitSet`, `long` masks | set ops | O(n/64) |
| Graph | `List<List<Integer>>` / `int[][]` edges | adjacency | |
| Trie | custom node `[26]` | insert/search prefix | O(L) |
| DSU | custom arrays | union/find | ~O(α(n)) |
| Segment tree / BIT | custom | range query/update | O(log n) |

---

## 4. Recursion — the foundation of trees, backtracking, DP
Three questions for every recursive function:
1. **What does `f(args)` return / do?** (Define precisely in words.)
2. **Base case(s)?**
3. **How do I build `f(n)` from smaller calls?** (Trust the recursion — "leap of faith".)

```java
// Count paths in grid from (0,0) to (r,c) moving right/down
long paths(int r, int c) {
    if (r == 0 || c == 0) return 1;                // base
    return paths(r - 1, c) + paths(r, c - 1);     // recurrence (exponential without memo → DP!)
}
```
Recursion tree visualization reveals **overlapping subproblems** (→ DP) or **independent branches** (→ divide & conquer / backtracking).

---

## 5. Sorting essentials
- Know: merge sort (stable, O(n log n), O(n) space; counting inversions), quick sort (avg O(n log n), partition logic used in quickselect), heap sort, counting/radix/bucket sort (O(n + k) for small ranges).
- Java: `Arrays.sort(int[])` = dual-pivot quicksort (not stable, worst O(n²) — anti-quicksort tests on Codeforces! shuffle first or sort `Integer[]`/`long` boxed which uses TimSort). `Arrays.sort(Object[])`/`Collections.sort` = TimSort, stable.
- Custom comparators: `Arrays.sort(a, (x, y) -> Integer.compare(x[0], y[0]))` — never `x[0] - y[0]` (overflow).

```java
// Merge sort with inversion count
static long sortCount(int[] a, int[] tmp, int l, int r) {
    if (r - l <= 1) return 0;
    int m = (l + r) >>> 1;
    long inv = sortCount(a, tmp, l, m) + sortCount(a, tmp, m, r);
    int i = l, j = m, k = l;
    while (i < m && j < r) {
        if (a[i] <= a[j]) tmp[k++] = a[i++];
        else { tmp[k++] = a[j++]; inv += m - i; }   // all remaining left elements > a[j]
    }
    while (i < m) tmp[k++] = a[i++];
    while (j < r) tmp[k++] = a[j++];
    System.arraycopy(tmp, l, a, l, r - l);
    return inv;
}
```

---

## 6. Binary search — the right mental model
Binary search finds the **boundary** of a monotonic predicate: `F F F F T T T` → first `T`.

```java
// first index i in [lo, hi) where ok(i) is true; returns hi if none
static int firstTrue(int lo, int hi, java.util.function.IntPredicate ok) {
    while (lo < hi) {
        int mid = lo + (hi - lo) / 2;
        if (ok.test(mid)) hi = mid; else lo = mid + 1;
    }
    return lo;
}
// lower_bound(x) = firstTrue(0, n, i -> a[i] >= x);  upper_bound(x) = firstTrue(0, n, i -> a[i] > x)
```
Applies to arrays **and to answer spaces** ("minimum capacity to ship in D days") — see patterns file.

---

## 7. Bit manipulation basics
| Trick | Code |
|---|---|
| Check i-th bit | `(x >> i) & 1` |
| Set / clear / toggle | `x \| (1<<i)`, `x & ~(1<<i)`, `x ^ (1<<i)` |
| Lowest set bit | `x & -x` |
| Remove lowest set bit | `x & (x - 1)` |
| Power of two | `x > 0 && (x & (x-1)) == 0` |
| Popcount | `Integer.bitCount(x)`, `Long.bitCount` |
| Iterate submasks | `for (int s = m; s > 0; s = (s - 1) & m)` |
| XOR facts | `a^a=0`, `a^0=a` → single number problems |
Use `1L << i` when i ≥ 31.

---

## 8. Math basics for CP
- **Modular arithmetic:** `(a + b) % M`, `(a * b) % M` with `long`; `M = 1_000_000_007`. Negative mod: `((x % M) + M) % M`.
- **Fast power:** O(log e).
- **Modular inverse** (M prime): `pow(a, M-2)` (Fermat).
- **GCD/LCM:** `gcd(a,b) = b==0 ? a : gcd(b, a%b)`; `lcm = a / gcd * b`.
- **Sieve of Eratosthenes** O(n log log n).
- **nCr mod p** with factorial + inverse factorial precompute.
- **Overflow:** `int` max ≈ 2.1·10⁹; sums of 10⁵ values up to 10⁹ need `long`; `Math.addExact` in debug.

---

## 9. Practice ladder before patterns (do these first)
1. Reverse array in place; rotate array by k.
2. Two-sum with HashMap.
3. Valid parentheses with stack.
4. Reverse linked list (iterative + recursive).
5. Max depth of binary tree; level-order traversal.
6. Binary search lower/upper bound.
7. Merge two sorted arrays/lists.
8. Fibonacci: recursion → memo → tabulation → O(1) space (your first DP!).
9. BFS shortest path in a grid.
10. Generate all subsets (recursion).
