# 03 — Dynamic Programming Patterns in Java (complete families)

---

## 0. How to think about DP (the 6-step framework)

DP = **recursion + memory** for problems with **optimal substructure** and **overlapping subproblems**.

| Step | Question | Example (Coin Change min coins) |
|---|---|---|
| 1. State | What minimal info describes a subproblem? | `dp[x]` = min coins to make amount x |
| 2. Transition | How does a state depend on smaller ones? | `dp[x] = min(dp[x − c] + 1)` over coins c |
| 3. Base case | Smallest states | `dp[0] = 0` |
| 4. Order | Which states must be computed first? | x ascending |
| 5. Answer | Which state(s) hold the answer? | `dp[amount]` |
| 6. Optimize | Space (rolling arrays), time (prefix sums, deque, binary search) | 1-D array |

**Workflow that always works:**
1. Write the brute-force recursion with clear parameters.
2. Parameters that change = DP state. Count states × transition cost = complexity.
3. Add memo (top-down) → convert to table (bottom-up) if needed for speed/stack depth.
4. Compress space if each row depends only on the previous.

```mermaid
flowchart LR
  A[Brute recursion f i,j] --> B{Overlapping calls?}
  B -- no --> C[Divide & conquer / backtracking]
  B -- yes --> D[Memoize: Long/int arrays, -1 = unvisited]
  D --> E[Bottom-up table: iterate in dependency order]
  E --> F[Space optimize: rolling rows / 1-D]
```

**Top-down vs bottom-up in Java:** top-down is easier to derive but recursion depth (≥ ~10⁴–10⁵) can overflow the stack; bottom-up is faster (no call overhead) and safe.

**Recognition signals:** "number of ways", "minimum/maximum cost", "is it possible", "longest/shortest subsequence", choices at each step that affect future, constraints n ≤ 5000 (O(n²)) or n ≤ 20 (bitmask) or values ≤ 10⁴ (knapsack on value).

---

## F1. Linear DP (1-D)
**State:** `dp[i]` = answer for prefix ending at / up to i.
```java
// House Robber: can't take adjacent
int rob(int[] a) { int take = 0, skip = 0;
    for (int x : a) { int nt = skip + x; skip = Math.max(skip, take); take = nt; }
    return Math.max(take, skip); }

// Decode Ways: '1'..'26'
int numDecodings(String s) {
    int n = s.length(); int[] dp = new int[n + 1]; dp[0] = 1;
    for (int i = 1; i <= n; i++) {
        if (s.charAt(i - 1) != '0') dp[i] += dp[i - 1];
        if (i >= 2) { int two = Integer.parseInt(s.substring(i - 2, i)); if (two >= 10 && two <= 26) dp[i] += dp[i - 2]; }
    }
    return dp[n];
}
```
**Practice:** 70, 746, 198, 213 (circular: run twice), 91, 740 (delete & earn → house robber on values), 1137, 2140, CSES Dice Combinations.

## F2. Kadane / Max Subarray family
```java
int maxSubArray(int[] a) { int best = a[0], cur = a[0];
    for (int i = 1; i < a.length; i++) { cur = Math.max(a[i], cur + a[i]); best = Math.max(best, cur); } return best; }
// Max product subarray: track both max and min (negatives flip)
int maxProduct(int[] a) { int mx = a[0], mn = a[0], best = a[0];
    for (int i = 1; i < a.length; i++) { int x = a[i]; if (x < 0) { int t = mx; mx = mn; mn = t; }
        mx = Math.max(x, mx * x); mn = Math.min(x, mn * x); best = Math.max(best, mx); } return best; }
```
Circular max subarray = max(normal Kadane, total − min subarray) unless all negative.
**Practice:** 53, 152, 918, 1749, 1186 (with one deletion — 2 states).

---

## F3. 0/1 Knapsack (each item at most once)
**Signal:** choose a subset, capacity/target, each item once.
```java
// Max value with capacity W — 1-D, iterate capacity DOWNWARD so each item used once
int knapsack(int[] wt, int[] val, int W) {
    int[] dp = new int[W + 1];
    for (int i = 0; i < wt.length; i++)
        for (int c = W; c >= wt[i]; c--)
            dp[c] = Math.max(dp[c], dp[c - wt[i]] + val[i]);
    return dp[W];
}
// Subset sum / Partition equal subset sum (boolean knapsack)
boolean canPartition(int[] a) {
    int sum = Arrays.stream(a).sum(); if ((sum & 1) == 1) return false;
    boolean[] dp = new boolean[sum / 2 + 1]; dp[0] = true;
    for (int x : a) for (int s = sum / 2; s >= x; s--) dp[s] |= dp[s - x];
    return dp[sum / 2];
}
// Target Sum (+/-): count subsets with sum = (total + target) / 2
int findTargetSumWays(int[] a, int target) {
    int total = Arrays.stream(a).sum();
    if (Math.abs(target) > total || ((total + target) & 1) == 1) return 0;
    int P = (total + target) / 2; int[] dp = new int[P + 1]; dp[0] = 1;
    for (int x : a) for (int s = P; s >= x; s--) dp[s] += dp[s - x];
    return dp[P];
}
```
Bitset trick for subset sum: `BitSet` / `long[]` shift-OR → O(n·S/64).
**Practice:** 416, 494, 1049 (last stone weight II), 474 (2-D capacity: ones & zeros), 2915, CSES Book Shop, Money Sums.

## F4. Unbounded Knapsack (items reusable)
**Signal:** coins, unlimited supply, rod cutting. Iterate capacity **upward**.
```java
int coinChangeMin(int[] coins, int amount) {
    int INF = amount + 1; int[] dp = new int[amount + 1]; Arrays.fill(dp, INF); dp[0] = 0;
    for (int x = 1; x <= amount; x++) for (int c : coins) if (c <= x) dp[x] = Math.min(dp[x], dp[x - c] + 1);
    return dp[amount] >= INF ? -1 : dp[amount];
}
// Number of COMBINATIONS (order doesn't matter): coins outer loop
int change(int amount, int[] coins) {
    int[] dp = new int[amount + 1]; dp[0] = 1;
    for (int c : coins) for (int x = c; x <= amount; x++) dp[x] += dp[x - c];
    return dp[amount];
}
// Number of PERMUTATIONS (order matters, e.g., Combination Sum IV): amount outer loop
int combinationSum4(int[] nums, int target) {
    int[] dp = new int[target + 1]; dp[0] = 1;
    for (int x = 1; x <= target; x++) for (int c : nums) if (c <= x) dp[x] += dp[x - c];
    return dp[target];
}
```
⚠️ **Loop order matters**: coins-outer = combinations; amount-outer = permutations. Interviewers love this.
**Practice:** 322, 518, 377, 279 (perfect squares), 983 (min cost tickets), 1449, CSES Coin Combinations I & II.

---

## F5. Longest Increasing Subsequence (LIS)
```java
// O(n^2)
int lisN2(int[] a) { int n = a.length, best = 0; int[] dp = new int[n];
    for (int i = 0; i < n; i++) { dp[i] = 1; for (int j = 0; j < i; j++) if (a[j] < a[i]) dp[i] = Math.max(dp[i], dp[j] + 1); best = Math.max(best, dp[i]); }
    return best; }
// O(n log n) patience sorting: tails[k] = smallest tail of an increasing subsequence of length k+1
int lis(int[] a) {
    int[] tails = new int[a.length]; int len = 0;
    for (int x : a) {
        int lo = 0, hi = len;
        while (lo < hi) { int m = (lo + hi) >>> 1; if (tails[m] < x) lo = m + 1; else hi = m; }  // strict: lower_bound
        tails[lo] = x; if (lo == len) len++;
    }
    return len;
}
```
Non-decreasing → use upper_bound (`tails[m] <= x`). Russian dolls (354): sort width asc, height **desc**, then LIS on heights.
**Practice:** 300, 673 (count LIS), 354, 1671, 368 (largest divisible subset — reconstruct path), 646, 1964, CSES Increasing Subsequence.

## F6. LCS / Two-Sequence DP (edit distance family)
**State:** `dp[i][j]` = answer for prefixes `a[0..i)` and `b[0..j)`.
```java
int lcs(String a, String b) {
    int n = a.length(), m = b.length(); int[][] dp = new int[n + 1][m + 1];
    for (int i = 1; i <= n; i++) for (int j = 1; j <= m; j++)
        dp[i][j] = a.charAt(i - 1) == b.charAt(j - 1) ? dp[i - 1][j - 1] + 1 : Math.max(dp[i - 1][j], dp[i][j - 1]);
    return dp[n][m];
}
int editDistance(String a, String b) {
    int n = a.length(), m = b.length(); int[][] dp = new int[n + 1][m + 1];
    for (int i = 0; i <= n; i++) dp[i][0] = i;
    for (int j = 0; j <= m; j++) dp[0][j] = j;
    for (int i = 1; i <= n; i++) for (int j = 1; j <= m; j++)
        dp[i][j] = a.charAt(i - 1) == b.charAt(j - 1) ? dp[i - 1][j - 1]
                 : 1 + Math.min(dp[i - 1][j - 1], Math.min(dp[i - 1][j], dp[i][j - 1])); // replace, delete, insert
    return dp[n][m];
}
// Distinct subsequences: ways b appears as subsequence of a
long numDistinct(String a, String b) {
    int m = b.length(); long[] dp = new long[m + 1]; dp[0] = 1;
    for (int i = 1; i <= a.length(); i++) for (int j = m; j >= 1; j--)       // reverse to reuse 1-D
        if (a.charAt(i - 1) == b.charAt(j - 1)) dp[j] += dp[j - 1];
    return dp[m];
}
```
Family: LCS (1143), edit distance (72), delete operations (583, 712), distinct subsequences (115), shortest common supersequence (1092 — reconstruct via LCS table), interleaving string (97), longest common substring (reset to 0 on mismatch), regex matching (10), wildcard matching (44), uncrossed lines (1035).
**Edit distance is the backbone of fuzzy matching/spell correction — mention it in AI search contexts.**

## F7. Palindrome DP
```java
// Longest palindromic subsequence = LCS(s, reverse(s)) or interval dp:
int lps(String s) { int n = s.length(); int[][] dp = new int[n][n];
    for (int i = n - 1; i >= 0; i--) { dp[i][i] = 1;
        for (int j = i + 1; j < n; j++) dp[i][j] = s.charAt(i) == s.charAt(j) ? dp[i + 1][j - 1] + 2 : Math.max(dp[i + 1][j], dp[i][j - 1]); }
    return dp[0][n - 1]; }
// Longest palindromic substring — expand around center O(n^2), O(1) space (Manacher O(n) for CP)
String longestPalindrome(String s) { int bs = 0, bl = 0;
    for (int c = 0; c < 2 * s.length() - 1; c++) { int l = c / 2, r = l + c % 2;
        while (l >= 0 && r < s.length() && s.charAt(l) == s.charAt(r)) { l--; r++; }
        if (r - l - 1 > bl) { bl = r - l - 1; bs = l + 1; } }
    return s.substring(bs, bs + bl); }
// Palindrome partitioning II — min cuts
int minCut(String s) { int n = s.length(); boolean[][] pal = new boolean[n][n]; int[] cut = new int[n];
    for (int j = 0; j < n; j++) { cut[j] = j;
        for (int i = 0; i <= j; i++) if (s.charAt(i) == s.charAt(j) && (j - i < 2 || pal[i + 1][j - 1])) {
            pal[i][j] = true; cut[j] = i == 0 ? 0 : Math.min(cut[j], cut[i - 1] + 1); } }
    return cut[n - 1]; }
```
**Practice:** 5, 647, 516, 132, 1312 (min insertions = n − LPS), 131.

---

## F8. Grid DP
```java
int minPathSum(int[][] g) { int R = g.length, C = g[0].length; int[] dp = new int[C];
    Arrays.fill(dp, Integer.MAX_VALUE); dp[0] = 0;
    for (int r = 0; r < R; r++) for (int c = 0; c < C; c++)
        dp[c] = g[r][c] + (c == 0 ? dp[0] : Math.min(dp[c], dp[c - 1]));
    return dp[C - 1]; }
```
- Obstacles → set dp to 0 (counting) / INF (cost).
- **Reverse-direction DP** when constraint is about the future (Dungeon Game 174: compute from bottom-right).
- **Two walkers simultaneously** (Cherry Pickup 741/1463): state `(step, r1, r2)` since c = step − r.
- Largest square of 1s (221): `dp[i][j] = 1 + min(top, left, diag)`.
**Practice:** 62, 63, 64, 120 (triangle), 931, 221, 1277, 174, 741, 1463, 329 (longest increasing path — DFS + memo), CSES Grid Paths.

---

## F9. Interval DP
**Signal:** merge/burst/cut a sequence; answer for `[i..j]` depends on splitting at k; n ≤ 500.
**Template:** iterate by length, then i, then split k.
```java
// Burst Balloons (312): dp[i][j] = max coins bursting all strictly between i and j; k = LAST to burst
int maxCoins(int[] nums) {
    int n = nums.length + 2; int[] a = new int[n]; a[0] = a[n - 1] = 1;
    for (int i = 0; i < nums.length; i++) a[i + 1] = nums[i];
    int[][] dp = new int[n][n];
    for (int len = 2; len < n; len++)
        for (int i = 0; i + len < n; i++) { int j = i + len;
            for (int k = i + 1; k < j; k++) dp[i][j] = Math.max(dp[i][j], dp[i][k] + dp[k][j] + a[i] * a[k] * a[j]); }
    return dp[0][n - 1];
}
// Matrix chain multiplication: dp[i][j] = min_k dp[i][k] + dp[k+1][j] + p[i-1]*p[k]*p[j]
```
Key insight: choose the **last** operation in the interval so subproblems become independent.
**Practice:** 312, 1039 (triangulation), 1547 (cut stick), 1000 (merge stones), 375 (guess number II), 664 (strange printer), 546, CSES Removal Game.
Knuth optimization reduces some O(n³) interval DPs to O(n²) when opt[i][j-1] ≤ opt[i][j] ≤ opt[i+1][j].

---

## F10. Tree DP
**Signal:** tree + choose nodes with constraints / aggregate over subtrees. Do postorder; return a small tuple.
```java
// House Robber III: return {robThis, skipThis}
int[] dfs(TreeNode n) {
    if (n == null) return new int[]{0, 0};
    int[] L = dfs(n.left), R = dfs(n.right);
    int rob = n.val + L[1] + R[1];
    int skip = Math.max(L[0], L[1]) + Math.max(R[0], R[1]);
    return new int[]{rob, skip};
}
```
**Rerooting (all-roots answers in O(n)):** Sum of distances in tree (834): first DFS computes subtree sizes and answer for root; second DFS: `ans[child] = ans[parent] − size[child] + (n − size[child])`.
```java
int[] sz, ans; List<List<Integer>> g; int N;
void dfs1(int u, int p, int depth) { sz[u] = 1; ans[0] += depth;
    for (int v : g.get(u)) if (v != p) { dfs1(v, u, depth + 1); sz[u] += sz[v]; } }
void dfs2(int u, int p) { for (int v : g.get(u)) if (v != p) { ans[v] = ans[u] - sz[v] + (N - sz[v]); dfs2(v, u); } }
```
**Practice:** 337, 543, 124, 968 (cameras — 3 states), 834, 2246, 979, CSES Tree Matching, Tree Diameter, Tree Distances I/II, Subordinates.

---

## F11. State-Machine DP (stock problems & more)
**Signal:** at each step you're in one of a few modes (holding/not holding/cooldown).
```java
// Best time to buy/sell with cooldown (309)
int maxProfitCooldown(int[] p) {
    int hold = Integer.MIN_VALUE / 2, sold = 0, rest = 0;
    for (int x : p) { int pHold = hold, pSold = sold;
        hold = Math.max(hold, rest - x); sold = pHold + x; rest = Math.max(rest, pSold); }
    return Math.max(sold, rest);
}
// At most k transactions (188): buy[j], sell[j]
int maxProfitK(int k, int[] p) {
    int[] buy = new int[k + 1], sell = new int[k + 1]; Arrays.fill(buy, Integer.MIN_VALUE / 2);
    for (int x : p) for (int j = 1; j <= k; j++) { buy[j] = Math.max(buy[j], sell[j - 1] - x); sell[j] = Math.max(sell[j], buy[j] + x); }
    return sell[k];
}
```
**Practice:** 121, 122, 123, 188, 309, 714 (fee), 2786, 1186; also "paint house" (256/265 — color as state), 552 (student attendance — absent count & late streak as state).

---

## F12. Bitmask DP
**Signal:** n ≤ 20, subsets/assignments/visiting all nodes; state includes a set.
```java
// TSP: dp[mask][i] = min cost to visit 'mask' ending at i (start at 0)
int tsp(int[][] d) {
    int n = d.length, FULL = 1 << n, INF = Integer.MAX_VALUE / 2; int[][] dp = new int[FULL][n];
    for (int[] r : dp) Arrays.fill(r, INF); dp[1][0] = 0;
    for (int mask = 1; mask < FULL; mask++) for (int i = 0; i < n; i++) {
        if (dp[mask][i] >= INF || (mask & (1 << i)) == 0) continue;
        for (int j = 0; j < n; j++) if ((mask & (1 << j)) == 0)
            dp[mask | 1 << j][j] = Math.min(dp[mask | 1 << j][j], dp[mask][i] + d[i][j]);
    }
    int best = INF; for (int i = 0; i < n; i++) best = Math.min(best, dp[FULL - 1][i] + d[i][0]);
    return best;
}
// Assignment (n workers × n jobs): dp[mask] where popcount(mask) = next worker index
```
Submask enumeration for "partition into groups" is O(3ⁿ).
**Practice:** 847 (shortest path visiting all nodes — BFS over (node,mask)), 1125 (smallest sufficient team), 698 (partition into k equal subsets), 1986, 1723, 943 (shortest superstring), 1879, CSES Hamiltonian Flights, Elevator Rides.

## F13. Digit DP
**Signal:** count numbers in [L, R] with digit property (sum of digits, no repeated digit, contains 4, divisible…). R up to 10¹⁸.
**Template:** `count(R) − count(L−1)`, recursion over positions with `tight` flag (+ `started` for leading zeros).
```java
// Count numbers in [0, N] whose digit sum == S
long[][] memo; char[] dig; int S;
long countUpTo(long N, int s) {
    dig = Long.toString(N).toCharArray(); S = s;
    memo = new long[dig.length][S + 1]; for (long[] r : memo) Arrays.fill(r, -1);
    return go(0, 0, true);
}
long go(int pos, int sum, boolean tight) {
    if (sum > S) return 0;
    if (pos == dig.length) return sum == S ? 1 : 0;
    if (!tight && memo[pos][sum] != -1) return memo[pos][sum];
    int lim = tight ? dig[pos] - '0' : 9; long res = 0;
    for (int d = 0; d <= lim; d++) res += go(pos + 1, sum + d, tight && d == lim);
    if (!tight) memo[pos][sum] = res;      // memoize only non-tight states
    return res;
}
```
**Practice:** 233 (count digit one), 357, 902, 1012 (repeated digits), 600 (no consecutive 1s in binary), 2376, 2719, CSES Counting Numbers.

---

## F14. DP on DAGs / Counting Paths / Graph DP
Topological order then relax: longest path in DAG, number of paths, min cost. For general graphs with cycles, DP isn't directly valid → use shortest path algorithms or state expansion.
**Practice:** 329, 1857 (largest color value — topo + dp[node][color]), 2050 (parallel courses III), 1976 (number of ways to arrive — Dijkstra + counting), CSES Game Routes, Investigation.

## F15. Game DP (Minimax)
**Signal:** two players play optimally; compute score difference.
```java
// Predict the winner (486): dp[i][j] = best (current player score − opponent) on a[i..j]
boolean predictTheWinner(int[] a) {
    int n = a.length; int[][] dp = new int[n][n];
    for (int i = 0; i < n; i++) dp[i][i] = a[i];
    for (int len = 2; len <= n; len++) for (int i = 0; i + len - 1 < n; i++) { int j = i + len - 1;
        dp[i][j] = Math.max(a[i] - dp[i + 1][j], a[j] - dp[i][j - 1]); }
    return dp[0][n - 1] >= 0;
}
```
**Practice:** 486, 877, 1140 (stone game II), 1406, 1690, 292/464 (can I win — bitmask memo), Sprague-Grundy for impartial games (CP).

## F16. Probability / Expected Value DP
`dp[state] = Σ P(transition) × dp[next]`. Knight probability (688), soup servings (808), new 21 game (837 — sliding window sum of probabilities), CSES Dice Probability. Expected-value DP for "expected steps" (often solved backward).

## F17. String Partition / Word Break DP
```java
boolean wordBreak(String s, List<String> dict) {
    Set<String> w = new HashSet<>(dict); int n = s.length(), maxLen = 0;
    for (String x : dict) maxLen = Math.max(maxLen, x.length());
    boolean[] dp = new boolean[n + 1]; dp[0] = true;
    for (int i = 1; i <= n; i++) for (int j = Math.max(0, i - maxLen); j < i && !dp[i]; j++)
        dp[i] = dp[j] && w.contains(s.substring(j, i));
    return dp[n];
}
```
**Practice:** 139, 140, 472 (concatenated words), 1043 (partition array for max sum), 1335 (min difficulty job schedule), 410 (also BS on answer), 813.

---

## F18. DP Optimization Techniques (CP-level)
| Technique | When transition looks like | Result |
|---|---|---|
| Prefix sums over dp | `dp[i] = Σ dp[j]` for j in a range | O(n²) → O(n) |
| Monotonic deque | `dp[i] = max(dp[j]) + c` for j in sliding window | O(nk) → O(n) |
| Binary search | LIS, weighted interval scheduling (`dp[i] = max(dp[i−1], w_i + dp[p(i)])`) | O(n²) → O(n log n) |
| Segment tree / BIT over values | `dp[i] = max over j with a[j] < a[i]` | O(n log n) |
| Convex Hull Trick / Li Chao | `dp[i] = min(m_j · x_i + b_j)` | O(n²) → O(n log n) |
| Divide & Conquer DP | `dp[k][i] = min_j dp[k−1][j] + cost(j,i)` with monotone opt | O(kn²) → O(kn log n) |
| Knuth | Interval DP with quadrangle inequality | O(n³) → O(n²) |
| Matrix exponentiation | Linear recurrence with fixed transitions, n up to 10¹⁸ | O(k³ log n) |
| Bitset | Boolean knapsack | ÷64 |

```java
// Weighted Interval Scheduling (1235 Max Profit in Job Scheduling)
int jobScheduling(int[] st, int[] en, int[] pr) {
    int n = st.length; Integer[] id = new Integer[n]; Arrays.setAll(id, i -> i);
    Arrays.sort(id, (a, b) -> Integer.compare(en[a], en[b]));
    int[] ends = new int[n]; for (int i = 0; i < n; i++) ends[i] = en[id[i]];
    int[] dp = new int[n + 1];
    for (int i = 1; i <= n; i++) {
        int j = id[i - 1];
        int lo = 0, hi = i - 1;                       // count of jobs among first i-1 with end <= st[j]
        while (lo < hi) { int m = (lo + hi) >>> 1; if (ends[m] <= st[j]) lo = m + 1; else hi = m; }
        dp[i] = Math.max(dp[i - 1], dp[lo] + pr[j]);
    }
    return dp[n];
}
// Matrix exponentiation: Fibonacci(n) mod M
long[][] mul(long[][] A, long[][] B, long M) { int n = A.length; long[][] C = new long[n][n];
    for (int i = 0; i < n; i++) for (int k = 0; k < n; k++) if (A[i][k] != 0) for (int j = 0; j < n; j++) C[i][j] = (C[i][j] + A[i][k] * B[k][j]) % M;
    return C; }
long fib(long n, long M) { long[][] R = {{1, 0}, {0, 1}}, B = {{1, 1}, {1, 0}};
    while (n > 0) { if ((n & 1) == 1) R = mul(R, B, M); B = mul(B, B, M); n >>= 1; } return R[0][1]; }
```

---

## DP recognition table (memorize)
| Problem says… | DP family | State |
|---|---|---|
| "ways to climb / decode / tile" | Linear | `dp[i]` |
| "max sum contiguous" | Kadane | `cur, best` |
| "choose items, capacity, each once" | 0/1 knapsack | `dp[cap]` (reverse loop) |
| "unlimited coins/pieces" | Unbounded knapsack | `dp[cap]` (forward loop) |
| "longest increasing / chain / envelopes" | LIS | tails + binary search |
| "two strings: transform/match/common" | LCS/edit | `dp[i][j]` |
| "palindrome" | Interval / center expand | `dp[i][j]` |
| "grid, move right/down" | Grid | `dp[r][c]` |
| "burst / merge / cut / split into parts optimally" | Interval | `dp[i][j]`, split k |
| "tree, select nodes, no two adjacent" | Tree DP | return tuple |
| "buy/sell, cooldown, modes" | State machine | `dp[i][state]` |
| "n ≤ 20, visit all / assign" | Bitmask | `dp[mask][i]` |
| "count numbers in [L,R] with digit property" | Digit DP | `(pos, tight, …)` |
| "two players optimal" | Game/minimax | score difference |
| "probability / expected" | Probability DP | `dp[state]` |
| "split string into dictionary words / k parts" | Partition DP | `dp[i]` or `dp[k][i]` |

## Study order for DP (4 weeks)
Week 1: F1, F2, F4, F3 · Week 2: F5, F6, F7, F8 · Week 3: F9, F10, F11, F17 · Week 4: F12, F13, F15, F18 + CSES DP section (19 problems — do all).
