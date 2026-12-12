# 04 — Advanced Competitive-Programming Techniques (Java)

> For Codeforces Div 2 C–E / hard interview rounds. Learn after core patterns + DP basics.

---

## 1. Fenwick Tree (Binary Indexed Tree)
Point update, prefix query in O(log n). Uses: inversion count, order statistics, range sum with updates, DP over values.
```java
static class BIT {
    long[] t; int n;
    BIT(int n) { this.n = n; t = new long[n + 1]; }
    void add(int i, long v) { for (i++; i <= n; i += i & -i) t[i] += v; }        // 0-indexed i
    long sum(int i) { long s = 0; for (i++; i > 0; i -= i & -i) s += t[i]; return s; }   // sum[0..i]
    long range(int l, int r) { return sum(r) - (l > 0 ? sum(l - 1) : 0); }
}
// Count inversions: iterate right→left over compressed values; ans += bit.sum(v-1); bit.add(v,1)
```

## 2. Segment Tree (iterative, point update / range query)
```java
static class SegTree {
    int n; long[] t; static final long ID = Long.MIN_VALUE;    // identity for max
    SegTree(long[] a) { n = a.length; t = new long[2 * n]; System.arraycopy(a, 0, t, n, n);
        for (int i = n - 1; i > 0; i--) t[i] = Math.max(t[2 * i], t[2 * i + 1]); }
    void set(int i, long v) { for (t[i += n] = v; i > 1; i >>= 1) t[i >> 1] = Math.max(t[i], t[i ^ 1]); }
    long query(int l, int r) {          // [l, r)
        long res = ID;
        for (l += n, r += n; l < r; l >>= 1, r >>= 1) {
            if ((l & 1) == 1) res = Math.max(res, t[l++]);
            if ((r & 1) == 1) res = Math.max(res, t[--r]);
        }
        return res;
    }
}
```
### Lazy propagation (range add, range sum)
```java
static class LazySeg {
    int n; long[] sum, lz;
    LazySeg(int n) { this.n = n; sum = new long[4 * n]; lz = new long[4 * n]; }
    void push(int x, int l, int r) {
        if (lz[x] != 0) { int m = (l + r) / 2;
            apply(2 * x, l, m, lz[x]); apply(2 * x + 1, m + 1, r, lz[x]); lz[x] = 0; }
    }
    void apply(int x, int l, int r, long v) { sum[x] += v * (r - l + 1); lz[x] += v; }
    void update(int x, int l, int r, int ql, int qr, long v) {
        if (qr < l || r < ql) return;
        if (ql <= l && r <= qr) { apply(x, l, r, v); return; }
        push(x, l, r); int m = (l + r) / 2;
        update(2 * x, l, m, ql, qr, v); update(2 * x + 1, m + 1, r, ql, qr, v);
        sum[x] = sum[2 * x] + sum[2 * x + 1];
    }
    long query(int x, int l, int r, int ql, int qr) {
        if (qr < l || r < ql) return 0;
        if (ql <= l && r <= qr) return sum[x];
        push(x, l, r); int m = (l + r) / 2;
        return query(2 * x, l, m, ql, qr) + query(2 * x + 1, m + 1, r, ql, qr);
    }
}
// usage: seg.update(1, 0, n-1, l, r, v); seg.query(1, 0, n-1, l, r);
```
Other variants: segment tree on max subarray (store 4 values), merge sort tree, persistent segment tree, segment tree beats.

## 3. Sparse Table (static RMQ, O(1) query)
```java
int[][] st; int[] lg;
void build(int[] a) { int n = a.length; lg = new int[n + 1]; for (int i = 2; i <= n; i++) lg[i] = lg[i / 2] + 1;
    st = new int[lg[n] + 1][n]; st[0] = a.clone();
    for (int k = 1; k <= lg[n]; k++) for (int i = 0; i + (1 << k) <= n; i++) st[k][i] = Math.min(st[k - 1][i], st[k - 1][i + (1 << (k - 1))]); }
int query(int l, int r) { int k = lg[r - l + 1]; return Math.min(st[k][l], st[k][r - (1 << k) + 1]); }   // inclusive
```

## 4. Binary Lifting & LCA
```java
int LOG = 18; int[][] up; int[] depth;
void dfs(int u, int p, List<List<Integer>> g) {          // iterative in practice for big n
    up[0][u] = p; for (int k = 1; k < LOG; k++) up[k][u] = up[k - 1][up[k - 1][u]];
    for (int v : g.get(u)) if (v != p) { depth[v] = depth[u] + 1; dfs(v, u, g); }
}
int lca(int a, int b) {
    if (depth[a] < depth[b]) { int t = a; a = b; b = t; }
    int diff = depth[a] - depth[b];
    for (int k = 0; k < LOG; k++) if ((diff >> k & 1) == 1) a = up[k][a];
    if (a == b) return a;
    for (int k = LOG - 1; k >= 0; k--) if (up[k][a] != up[k][b]) { a = up[k][a]; b = up[k][b]; }
    return up[0][a];
}
// dist(a,b) = depth[a] + depth[b] − 2·depth[lca]
```
Also: kth ancestor (LC 1483), jump pointers for functional graphs ("where am I after k steps", CSES Planets Queries).

## 5. String algorithms
```java
// KMP prefix function: pi[i] = length of longest proper prefix of s[0..i] that is also a suffix
int[] prefixFunction(String s) { int n = s.length(); int[] pi = new int[n];
    for (int i = 1; i < n; i++) { int j = pi[i - 1];
        while (j > 0 && s.charAt(i) != s.charAt(j)) j = pi[j - 1];
        if (s.charAt(i) == s.charAt(j)) j++; pi[i] = j; }
    return pi; }
// Find pattern p in t: prefixFunction(p + "#" + t), positions where pi == |p|

// Z-function: z[i] = longest common prefix of s and s[i..]
int[] zFunction(String s) { int n = s.length(); int[] z = new int[n];
    for (int i = 1, l = 0, r = 0; i < n; i++) {
        if (i < r) z[i] = Math.min(r - i, z[i - l]);
        while (i + z[i] < n && s.charAt(z[i]) == s.charAt(i + z[i])) z[i]++;
        if (i + z[i] > r) { l = i; r = i + z[i]; } }
    return z; }

// Polynomial rolling hash (double mod to avoid collisions/anti-hash)
long[] h, pw; static final long M1 = 1_000_000_007L, B = 131;
void buildHash(String s) { int n = s.length(); h = new long[n + 1]; pw = new long[n + 1]; pw[0] = 1;
    for (int i = 0; i < n; i++) { h[i + 1] = (h[i] * B + s.charAt(i)) % M1; pw[i + 1] = pw[i] * B % M1; } }
long sub(int l, int r) { return ((h[r] - h[l] * pw[r - l]) % M1 + M1) % M1; }   // hash of s[l..r)
```
Also know: Manacher (all palindromes O(n)), suffix array + LCP (distinct substrings), Aho-Corasick (multi-pattern), suffix automaton.
**Practice:** 28, 214, 459, 1392, 1044 (longest duplicate substring — BS + rolling hash), 1316, CSES String Matching, Finding Borders, Finding Periods.

## 6. Number theory
- Sieve, smallest prime factor (SPF) sieve → factorize in O(log n).
- Extended Euclid: solve `ax + by = gcd(a,b)`; modular inverse when M not prime.
- Euler's totient; Chinese Remainder Theorem.
- Counting divisors: from factorization ∏(eᵢ + 1).
- Inclusion–exclusion (count numbers divisible by any of a set).
- Combinatorics: nCr, stars and bars `C(n+k−1, k−1)`, Catalan numbers `C(2n,n)/(n+1)`, derangements.
```java
long[] extGcd(long a, long b) { if (b == 0) return new long[]{a, 1, 0};
    long[] r = extGcd(b, a % b); return new long[]{r[0], r[2], r[1] - (a / b) * r[2]}; }
int[] spf(int n) { int[] s = new int[n + 1];
    for (int i = 2; i <= n; i++) if (s[i] == 0) for (int j = i; j <= n; j += i) if (s[j] == 0) s[j] = i;
    return s; }
```

## 7. Advanced graph
- **Tarjan bridges/articulation points:** `tin`, `low` arrays; edge (u,v) is a bridge if `low[v] > tin[u]`.
- **SCC (Kosaraju):** DFS order on G, then DFS on reversed G in reverse finishing order; condensation is a DAG → DP on it.
- **2-SAT** via SCC on implication graph.
- **Euler path (Hierholzer):** in/out degree conditions; LC 332, 753.
- **Max flow (Dinic) / bipartite matching (Hopcroft-Karp)**, min-cut = max-flow.
- **Kruskal with DSU**, Prim with PQ.
```java
// Bridges (iterative recommended for large n)
int timer = 0; int[] tin, low; List<int[]> bridges = new ArrayList<>();
void dfsBridge(int u, int pEdge, List<int[]>[] g) {      // g[u] = {v, edgeId}
    tin[u] = low[u] = ++timer;
    for (int[] e : g[u]) { int v = e[0], id = e[1]; if (id == pEdge) continue;
        if (tin[v] != 0) low[u] = Math.min(low[u], tin[v]);
        else { dfsBridge(v, id, g); low[u] = Math.min(low[u], low[v]); if (low[v] > tin[u]) bridges.add(new int[]{u, v}); } }
}
```

## 8. Other essential techniques
| Technique | Idea | Example |
|---|---|---|
| Meet in the middle | Split n=40 into two halves of 2²⁰ | Subset sum with n=40 (CSES Meet in the Middle), LC 1755 |
| Sqrt decomposition / Mo's algorithm | Blocks of √n; offline query ordering | Distinct elements in range |
| Offline queries + sort | Process queries sorted with DSU/BIT | LC 1697 (edge-length-limited paths) |
| Coordinate compression | Map large values to ranks | BIT over values |
| Two pointers on sorted pairs | Count pairs with sum ≤ x | |
| Ternary search | Unimodal function max/min | |
| Randomization / hashing | Random shuffles, randomized hashing for multisets (XOR of random 64-bit per value) | Subarray permutation checks |
| Contribution technique | Sum over all subarrays: count each element's contribution | LC 907, 2104, 828 |
| Bit tricks on sums | Process each bit independently | Sum of XOR over all pairs |
| Small-to-large merging | Merge smaller sets into larger: O(n log² n) | Distinct colors in subtrees (CSES) |
| Constructive / parity / invariants | Codeforces-style reasoning | Div 2 A/B |

## 9. Codeforces-specific mindset
- Div 2 A/B: observation, parity, greedy, simple math → prove with small cases.
- C: binary search on answer, greedy + sorting, prefix sums, constructive.
- D: DP, graphs, DSU, segment trees, number theory, combinatorics.
- E+: advanced data structures, DP optimizations, flows.
- **Stress testing**: brute.java vs fast.java on random small inputs to find counterexamples.

## 10. Recommended problem sets
- **CSES Problem Set** (≈300): Introductory → Sorting & Searching → DP → Graph → Range Queries → Tree → Math → String.
- **AtCoder Educational DP Contest** (26 problems A–Z): the canonical DP ladder.
- **LeetCode** company/top-interview lists for interview format.
- **NeetCode 150 / Blind 75** as the minimum interview set.
