# 02 — Core DSA Patterns in Java (templates + recognition + problem lists)

> Format for each pattern: **Recognize** (signals in the problem) → **Idea** → **Java template** → **Complexity** → **Practice** (LeetCode # / CSES). Solve the practice list in order; they're sorted easy → hard.

---

## P1. Two Pointers
**Recognize:** sorted array/string; find pair/triplet with a sum; remove duplicates in place; palindrome; "partition"; compare from both ends.
**Idea:** move pointers monotonically so each element is visited O(1) times.
```java
// Pair with target sum in sorted array
int[] twoSumSorted(int[] a, int target) {
    int l = 0, r = a.length - 1;
    while (l < r) {
        int s = a[l] + a[r];
        if (s == target) return new int[]{l, r};
        if (s < target) l++; else r--;
    }
    return new int[]{-1, -1};
}
// 3Sum (skip duplicates)
List<List<Integer>> threeSum(int[] a) {
    Arrays.sort(a); List<List<Integer>> res = new ArrayList<>();
    for (int i = 0; i < a.length - 2; i++) {
        if (i > 0 && a[i] == a[i - 1]) continue;
        int l = i + 1, r = a.length - 1;
        while (l < r) {
            int s = a[i] + a[l] + a[r];
            if (s == 0) { res.add(List.of(a[i], a[l], a[r])); while (l < r && a[l] == a[l + 1]) l++; while (l < r && a[r] == a[r - 1]) r--; l++; r--; }
            else if (s < 0) l++; else r--;
        }
    }
    return res;
}
```
**Complexity:** O(n) per scan (O(n²) for 3Sum). **Practice:** 167, 26, 283, 125, 15, 11 (container with most water), 42 (trapping rain water), 16, 18, 75 (Dutch flag).

---

## P2. Sliding Window
**Recognize:** contiguous subarray/substring; "longest/shortest/max/min/count with condition"; window of size k.
**Variable window template (longest valid):**
```java
// Longest substring without repeating characters
int lengthOfLongestSubstring(String s) {
    int[] last = new int[128]; Arrays.fill(last, -1);
    int best = 0, l = 0;
    for (int r = 0; r < s.length(); r++) {
        char c = s.charAt(r);
        if (last[c] >= l) l = last[c] + 1;      // shrink past the duplicate
        last[c] = r;
        best = Math.max(best, r - l + 1);
    }
    return best;
}
// Generic: expand r; while (window invalid) shrink l; update answer.
// Minimum window substring (shortest valid)
String minWindow(String s, String t) {
    int[] need = new int[128]; for (char c : t.toCharArray()) need[c]++;
    int missing = t.length(), l = 0, bestL = 0, bestLen = Integer.MAX_VALUE;
    for (int r = 0; r < s.length(); r++) {
        if (need[s.charAt(r)]-- > 0) missing--;
        while (missing == 0) {
            if (r - l + 1 < bestLen) { bestLen = r - l + 1; bestL = l; }
            if (++need[s.charAt(l++)] > 0) missing++;
        }
    }
    return bestLen == Integer.MAX_VALUE ? "" : s.substring(bestL, bestL + bestLen);
}
```
**"Exactly K" trick:** `exactly(K) = atMost(K) − atMost(K−1)` (LC 992).
**Caution:** sliding window needs monotonicity (non-negative numbers for sums). With negatives → prefix sum + hashmap.
**Practice:** 643, 3, 424, 567, 438, 76, 209, 1004, 904, 992, 239 (with deque).

---

## P3. Prefix Sum (+ HashMap)
**Recognize:** range sum queries; subarray sum equals k (with negatives); count subarrays with property; 2D region sums.
```java
// Count subarrays with sum == k
int subarraySum(int[] a, int k) {
    Map<Long, Integer> seen = new HashMap<>(); seen.put(0L, 1);
    long pre = 0; int count = 0;
    for (int x : a) {
        pre += x;
        count += seen.getOrDefault(pre - k, 0);
        seen.merge(pre, 1, Integer::sum);
    }
    return count;
}
// 2D prefix: P[i+1][j+1] = g[i][j] + P[i][j+1] + P[i+1][j] - P[i][j]
// sum(r1,c1..r2,c2) = P[r2+1][c2+1] - P[r1][c2+1] - P[r2+1][c1] + P[r1][c1]
```
Variants: prefix XOR, prefix modulo (subarray sum divisible by k → store `pre % k`), balance (+1/−1) for equal 0s and 1s.
**Practice:** 303, 304, 560, 523, 974, 525, 1074, 238 (product except self), CSES Static Range Sum.

## P4. Difference Array (range updates)
```java
// Add v to a[l..r] for many queries, then materialize
long[] diff = new long[n + 1];
diff[l] += v; diff[r + 1] -= v;
for (int i = 1; i < n; i++) diff[i] += diff[i - 1];   // diff[0..n-1] is the final array
```
**Practice:** 370, 1094 (car pooling), 1109 (flight bookings), 2381.

---

## P5. Binary Search on Answer
**Recognize:** "minimize the maximum", "maximize the minimum", "minimum capacity/speed/days so that…", answer space is monotonic (if X works, X+1 works).
```java
// Koko eating bananas: min speed to finish in h hours
int minEatingSpeed(int[] piles, int h) {
    int lo = 1, hi = Arrays.stream(piles).max().getAsInt();
    while (lo < hi) {
        int mid = lo + (hi - lo) / 2;
        long hours = 0; for (int p : piles) hours += (p + mid - 1) / mid;
        if (hours <= h) hi = mid; else lo = mid + 1;
    }
    return lo;
}
```
Also: binary search on rotated arrays, peak element, first/last occurrence, median of two sorted arrays (partition), real-valued (iterate 100 times).
**Practice:** 704, 35, 34, 33, 153, 162, 875, 1011, 410 (split array largest sum), 1482, 4, CSES Factory Machines.

---

## P6. Monotonic Stack
**Recognize:** next/previous greater/smaller element; spans; largest rectangle; "for each element, how far until…"; remove digits to make smallest.
```java
// Next greater element to the right (value), -1 if none
int[] nextGreater(int[] a) {
    int n = a.length; int[] res = new int[n]; Arrays.fill(res, -1);
    Deque<Integer> st = new ArrayDeque<>();            // indices, values decreasing
    for (int i = 0; i < n; i++) {
        while (!st.isEmpty() && a[st.peek()] < a[i]) res[st.pop()] = a[i];
        st.push(i);
    }
    return res;
}
// Largest rectangle in histogram
int largestRectangleArea(int[] h) {
    Deque<Integer> st = new ArrayDeque<>(); int best = 0, n = h.length;
    for (int i = 0; i <= n; i++) {
        int cur = i == n ? 0 : h[i];
        while (!st.isEmpty() && h[st.peek()] >= cur) {
            int height = h[st.pop()];
            int left = st.isEmpty() ? -1 : st.peek();
            best = Math.max(best, height * (i - left - 1));
        }
        st.push(i);
    }
    return best;
}
```
**Contribution technique:** sum of subarray minimums — each a[i] is min for `(i − prevLess) × (nextLessOrEqual − i)` subarrays.
**Practice:** 496, 503, 739, 901, 84, 85, 42, 402, 316, 907, 2104.

## P7. Monotonic Deque
```java
// Sliding window maximum
int[] maxSlidingWindow(int[] a, int k) {
    int n = a.length; int[] res = new int[n - k + 1]; Deque<Integer> dq = new ArrayDeque<>();
    for (int i = 0; i < n; i++) {
        while (!dq.isEmpty() && dq.peekFirst() <= i - k) dq.pollFirst();     // out of window
        while (!dq.isEmpty() && a[dq.peekLast()] <= a[i]) dq.pollLast();    // keep decreasing
        dq.offerLast(i);
        if (i >= k - 1) res[i - k + 1] = a[dq.peekFirst()];
    }
    return res;
}
```
Also optimizes DP: `dp[i] = max(dp[j]) + x` for j in a sliding range (LC 1696, 862 shortest subarray with sum ≥ K using prefix sums + deque).
**Practice:** 239, 1438, 862, 1696, 1499.

---

## P8. Heap / Top-K / Two Heaps
**Recognize:** k largest/smallest/most frequent; streaming median; schedule by earliest/biggest; merge sorted things.
```java
// K most frequent
int[] topKFrequent(int[] nums, int k) {
    Map<Integer, Integer> f = new HashMap<>(); for (int x : nums) f.merge(x, 1, Integer::sum);
    PriorityQueue<Map.Entry<Integer, Integer>> pq = new PriorityQueue<>(Map.Entry.comparingByValue()); // min-heap size k
    for (var e : f.entrySet()) { pq.offer(e); if (pq.size() > k) pq.poll(); }
    return pq.stream().mapToInt(Map.Entry::getKey).toArray();
}
// Median from data stream — two heaps
class MedianFinder {
    PriorityQueue<Integer> lo = new PriorityQueue<>(Collections.reverseOrder()), hi = new PriorityQueue<>();
    void addNum(int x) { lo.offer(x); hi.offer(lo.poll()); if (hi.size() > lo.size()) lo.offer(hi.poll()); }
    double findMedian() { return lo.size() > hi.size() ? lo.peek() : (lo.peek() + (long) hi.peek()) / 2.0; }
}
```
Alternatives: bucket sort O(n) for top-k frequent; quickselect O(n) avg for kth largest.
**Practice:** 215, 347, 973, 703, 295, 621, 767, 502 (IPO), 1046, 480 (sliding median), 857.

## P9. K-way Merge
```java
ListNode mergeKLists(ListNode[] lists) {
    PriorityQueue<ListNode> pq = new PriorityQueue<>((a, b) -> Integer.compare(a.val, b.val));
    for (ListNode l : lists) if (l != null) pq.offer(l);
    ListNode dummy = new ListNode(0), t = dummy;
    while (!pq.isEmpty()) { ListNode n = pq.poll(); t.next = n; t = n; if (n.next != null) pq.offer(n.next); }
    return dummy.next;
}
```
**Practice:** 23, 378 (kth smallest in sorted matrix), 373, 632 (smallest range covering k lists).

---

## P10. Intervals & Sweep Line
**Recognize:** overlapping ranges, meeting rooms, merge, insert, min arrows, calendar booking.
```java
int[][] merge(int[][] iv) {
    Arrays.sort(iv, (a, b) -> Integer.compare(a[0], b[0]));
    List<int[]> res = new ArrayList<>();
    for (int[] cur : iv) {
        if (res.isEmpty() || res.get(res.size() - 1)[1] < cur[0]) res.add(cur);
        else res.get(res.size() - 1)[1] = Math.max(res.get(res.size() - 1)[1], cur[1]);
    }
    return res.toArray(new int[0][]);
}
// Meeting rooms II — sweep line of events
int minMeetingRooms(int[][] iv) {
    TreeMap<Integer, Integer> ev = new TreeMap<>();
    for (int[] x : iv) { ev.merge(x[0], 1, Integer::sum); ev.merge(x[1], -1, Integer::sum); }
    int cur = 0, best = 0; for (int d : ev.values()) { cur += d; best = Math.max(best, cur); }
    return best;
}
```
Greedy rule: **sort by end** to maximize number of non-overlapping intervals (LC 435, 452).
**Practice:** 56, 57, 252, 253, 435, 452, 986, 729/731, 1851, 218 (skyline).

---

## P11. Fast & Slow Pointers / Linked List Manipulation
```java
boolean hasCycle(ListNode h) { ListNode s = h, f = h; while (f != null && f.next != null) { s = s.next; f = f.next.next; if (s == f) return true; } return false; }
ListNode cycleStart(ListNode h) {               // Floyd: meet, then reset one pointer to head
    ListNode s = h, f = h;
    while (f != null && f.next != null) { s = s.next; f = f.next.next; if (s == f) { s = h; while (s != f) { s = s.next; f = f.next; } return s; } }
    return null;
}
ListNode reverse(ListNode h) { ListNode prev = null; while (h != null) { ListNode nx = h.next; h.next = prev; prev = h; h = nx; } return prev; }
```
Dummy head node simplifies edge cases. **Practice:** 141, 142, 876, 202 (happy number), 287 (find duplicate — cycle on indices), 206, 92, 25 (reverse k-group), 143, 234, 19, 138, 146 (LRU).

## P12. Cyclic Sort (values in range 1..n)
```java
int firstMissingPositive(int[] a) {
    int n = a.length;
    for (int i = 0; i < n; i++)
        while (a[i] > 0 && a[i] <= n && a[a[i] - 1] != a[i]) { int j = a[i] - 1; int t = a[i]; a[i] = a[j]; a[j] = t; }
    for (int i = 0; i < n; i++) if (a[i] != i + 1) return i + 1;
    return n + 1;
}
```
**Practice:** 268, 448, 442, 41, 645.

---

## P13. Tree DFS (recursion returning info up)
**Recognize:** anything on binary trees: depth, diameter, path sums, LCA, balanced, validate BST.
**Template — "postorder returns info, global tracks answer":**
```java
int best = Integer.MIN_VALUE;
int maxPathSum(TreeNode root) { gain(root); return best; }
int gain(TreeNode n) {                         // max downward path starting at n
    if (n == null) return 0;
    int l = Math.max(0, gain(n.left)), r = Math.max(0, gain(n.right));
    best = Math.max(best, n.val + l + r);      // path bending at n
    return n.val + Math.max(l, r);
}
TreeNode lca(TreeNode root, TreeNode p, TreeNode q) {
    if (root == null || root == p || root == q) return root;
    TreeNode L = lca(root.left, p, q), R = lca(root.right, p, q);
    return L != null && R != null ? root : (L != null ? L : R);
}
```
**Practice:** 104, 110, 543, 124, 236, 112/113/437 (path sum III uses prefix sum!), 98, 105 (build from traversals), 297 (serialize), 337 (house robber III — tree DP).

## P14. Tree BFS (level order)
```java
List<List<Integer>> levelOrder(TreeNode root) {
    List<List<Integer>> res = new ArrayList<>(); if (root == null) return res;
    Deque<TreeNode> q = new ArrayDeque<>(); q.offer(root);
    while (!q.isEmpty()) {
        int sz = q.size(); List<Integer> level = new ArrayList<>();
        for (int i = 0; i < sz; i++) { TreeNode n = q.poll(); level.add(n.val);
            if (n.left != null) q.offer(n.left); if (n.right != null) q.offer(n.right); }
        res.add(level);
    }
    return res;
}
```
**Practice:** 102, 103, 199 (right view), 515, 116, 662 (width), 314 (vertical order).

## P15. BST
In-order traversal is sorted → kth smallest, validate, recover swapped nodes. Use bounds (`long lo, long hi`) to validate.
**Practice:** 700, 701, 450, 98, 230, 235, 173 (iterator with stack), 99.

---

## P16. Backtracking
**Recognize:** "all combinations/permutations/subsets/partitions", constraint satisfaction (N-Queens, Sudoku), word search; n small (≤ 15–20).
**Template:**
```java
void backtrack(State s, List<Result> out) {
    if (isGoal(s)) { out.add(snapshot(s)); return; }
    for (Choice c : choices(s)) {
        if (!valid(s, c)) continue;     // prune early!
        apply(s, c);
        backtrack(s, out);
        undo(s, c);                     // restore state
    }
}
// Subsets II (with duplicates)
void dfs(int[] a, int start, Deque<Integer> path, List<List<Integer>> res) {
    res.add(new ArrayList<>(path));
    for (int i = start; i < a.length; i++) {
        if (i > start && a[i] == a[i - 1]) continue;   // skip duplicate at same depth (a sorted)
        path.addLast(a[i]); dfs(a, i + 1, path, res); path.removeLast();
    }
}
// Permutations with used[]
void perm(int[] a, boolean[] used, Deque<Integer> path, List<List<Integer>> res) {
    if (path.size() == a.length) { res.add(new ArrayList<>(path)); return; }
    for (int i = 0; i < a.length; i++) { if (used[i]) continue;
        used[i] = true; path.addLast(a[i]); perm(a, used, path, res); path.removeLast(); used[i] = false; }
}
```
**Complexity:** subsets O(2ⁿ·n), permutations O(n!·n).
**Practice:** 78, 90, 46, 47, 39, 40, 77, 17, 22, 131, 79, 51 (N-Queens with column/diag sets), 37, 212 (word search II with Trie).

---

## P17. Graph Traversal — BFS / DFS / Multi-source / 0-1 BFS
**Recognize:** grids, islands, connectivity, shortest path in unweighted graph, spreading (rotting oranges), levels.
```java
static final int[] DR = {1, -1, 0, 0}, DC = {0, 0, 1, -1};
int shortestPathGrid(char[][] g, int sr, int sc, int tr, int tc) {
    int R = g.length, C = g[0].length; int[][] dist = new int[R][C];
    for (int[] row : dist) Arrays.fill(row, -1);
    Deque<int[]> q = new ArrayDeque<>(); q.offer(new int[]{sr, sc}); dist[sr][sc] = 0;
    while (!q.isEmpty()) {
        int[] cur = q.poll();
        if (cur[0] == tr && cur[1] == tc) return dist[tr][tc];
        for (int d = 0; d < 4; d++) {
            int nr = cur[0] + DR[d], nc = cur[1] + DC[d];
            if (nr < 0 || nc < 0 || nr >= R || nc >= C || g[nr][nc] == '#' || dist[nr][nc] != -1) continue;
            dist[nr][nc] = dist[cur[0]][cur[1]] + 1; q.offer(new int[]{nr, nc});
        }
    }
    return -1;
}
```
- **Multi-source BFS:** push all sources at distance 0 (rotting oranges, walls & gates, 01 matrix).
- **0-1 BFS:** edges weight 0/1 → deque; weight 0 → `offerFirst`, weight 1 → `offerLast`.
- **DFS iterative** with explicit stack for deep graphs in Java.
- **Bipartite check:** BFS 2-coloring.
- **Cycle detection:** undirected (parent tracking or DSU); directed (colors white/gray/black or Kahn).
**Practice:** 200, 695, 733, 994, 542, 286, 1091, 127 (word ladder), 785, 133, 417, 130, 1368 (0-1 BFS), CSES Labyrinth, Counting Rooms.

## P18. Topological Sort
**Recognize:** dependencies, prerequisites, ordering, DAG DP (longest path in DAG).
```java
int[] topoSort(int n, int[][] edges) {               // Kahn's algorithm
    List<List<Integer>> g = new ArrayList<>(); int[] indeg = new int[n];
    for (int i = 0; i < n; i++) g.add(new ArrayList<>());
    for (int[] e : edges) { g.get(e[0]).add(e[1]); indeg[e[1]]++; }
    Deque<Integer> q = new ArrayDeque<>();
    for (int i = 0; i < n; i++) if (indeg[i] == 0) q.offer(i);
    int[] order = new int[n]; int k = 0;
    while (!q.isEmpty()) { int u = q.poll(); order[k++] = u;
        for (int v : g.get(u)) if (--indeg[v] == 0) q.offer(v); }
    return k == n ? order : new int[0];                // empty → cycle
}
```
**Practice:** 207, 210, 269 (alien dictionary), 310 (min height trees — peel leaves), 1203, 2115, CSES Course Schedule, Longest Flight Route.

## P19. Shortest Paths
| Algorithm | Graph | Complexity |
|---|---|---|
| BFS | Unweighted | O(V+E) |
| 0-1 BFS | Weights 0/1 | O(V+E) |
| Dijkstra | Non-negative weights | O((V+E) log V) |
| Bellman-Ford | Negative weights, detect negative cycle, ≤ k edges | O(V·E) |
| Floyd-Warshall | All pairs, V ≤ 400 | O(V³) |
| DAG relaxation | DAG (any weights) | O(V+E) topo order |
```java
long[] dijkstra(List<int[]>[] g, int src) {            // g[u] = list of {v, w}
    int n = g.length; long[] dist = new long[n]; Arrays.fill(dist, Long.MAX_VALUE); dist[src] = 0;
    PriorityQueue<long[]> pq = new PriorityQueue<>((a, b) -> Long.compare(a[0], b[0]));
    pq.offer(new long[]{0, src});
    while (!pq.isEmpty()) {
        long[] top = pq.poll(); long d = top[0]; int u = (int) top[1];
        if (d > dist[u]) continue;                      // stale entry (lazy deletion)
        for (int[] e : g[u]) {
            long nd = d + e[1];
            if (nd < dist[e[0]]) { dist[e[0]] = nd; pq.offer(new long[]{nd, e[0]}); }
        }
    }
    return dist;
}
// Floyd-Warshall
for (int k = 0; k < n; k++) for (int i = 0; i < n; i++) for (int j = 0; j < n; j++)
    if (d[i][k] + d[k][j] < d[i][j]) d[i][j] = d[i][k] + d[k][j];   // use INF = 1e18/4 to avoid overflow
```
**State-expanded Dijkstra:** node = (vertex, extra state) e.g., (city, stops used), (cell, keys mask), (node, coupon used) — very common in hard problems.
**Practice:** 743, 1514, 787 (cheapest flights within K stops — Bellman-Ford limited), 1631, 778, 1334, 882, CSES Shortest Routes I/II, Flight Discount.

## P20. Union-Find (Disjoint Set Union)
**Recognize:** dynamic connectivity, grouping, "are x and y connected", cycle detection in undirected graph, Kruskal, accounts merge, number of islands II.
```java
class DSU {
    int[] p, sz; int comps;
    DSU(int n) { p = new int[n]; sz = new int[n]; comps = n; for (int i = 0; i < n; i++) { p[i] = i; sz[i] = 1; } }
    int find(int x) { while (p[x] != x) { p[x] = p[p[x]]; x = p[x]; } return x; }   // path halving
    boolean union(int a, int b) {
        a = find(a); b = find(b); if (a == b) return false;
        if (sz[a] < sz[b]) { int t = a; a = b; b = t; }                              // union by size
        p[b] = a; sz[a] += sz[b]; comps--; return true;
    }
}
```
**Practice:** 547, 684, 721, 990, 1319, 305, 1202, 952, 128 (alt), CSES Road Construction.

## P21. Minimum Spanning Tree
Kruskal: sort edges by weight, add if DSU union succeeds. Prim: Dijkstra-like with PQ on edge weight.
**Practice:** 1584, 1135, 1489, CSES Road Reparation.

## P22. Advanced graph (know they exist; implement for senior CP)
Tarjan bridges & articulation points (LC 1192), SCC (Kosaraju/Tarjan), Euler path (Hierholzer — LC 332), bipartite matching, max flow (Dinic), LCA with binary lifting.

---

## P23. Trie
**Recognize:** prefix queries, autocomplete, word search on board, XOR maximization (binary trie).
```java
class Trie {
    private final Trie[] next = new Trie[26]; private boolean end;
    void insert(String w) { Trie t = this; for (char c : w.toCharArray()) { int i = c - 'a'; if (t.next[i] == null) t.next[i] = new Trie(); t = t.next[i]; } t.end = true; }
    boolean search(String w) { Trie t = walk(w); return t != null && t.end; }
    boolean startsWith(String p) { return walk(p) != null; }
    private Trie walk(String s) { Trie t = this; for (char c : s.toCharArray()) { t = t.next[c - 'a']; if (t == null) return null; } return t; }
}
// Max XOR of two numbers: binary trie over 31 bits, greedily take opposite bit.
```
**Practice:** 208, 211, 212, 421, 1268, 648, 745.

---

## P24. Greedy
**Recognize:** local choice provably leads to global optimum; sorting by a key then scanning; exchange argument.
Common greedy keys: sort by end time (interval scheduling), by deadline, by ratio (fractional knapsack), by difference (two city scheduling), max reach (jump game).
```java
boolean canJump(int[] a) { int reach = 0; for (int i = 0; i < a.length; i++) { if (i > reach) return false; reach = Math.max(reach, i + a[i]); } return true; }
int jump(int[] a) { int jumps = 0, curEnd = 0, far = 0;
    for (int i = 0; i < a.length - 1; i++) { far = Math.max(far, i + a[i]); if (i == curEnd) { jumps++; curEnd = far; } } return jumps; }
```
**Proof habit:** argue with an exchange argument ("if optimal solution differs, swapping to greedy's choice is no worse").
**Practice:** 55, 45, 134 (gas station), 135 (candy), 763, 406, 1029, 621, 871, 330, 1353, CSES Tasks and Deadlines.

## P25. Bit Manipulation
**Practice:** 136, 137, 260, 191, 338, 190, 371 (sum without +), 78 (subsets via masks), 1239, 318.

## P26. Matrix Patterns
Spiral traversal, rotate 90° (transpose + reverse rows), set zeroes with first row/col markers, search in sorted matrix (start top-right O(m+n)).
**Practice:** 54, 48, 73, 240, 74, 289.

## P27. Hashing & String Patterns
Frequency arrays, anagram grouping (sorted key or count key), rolling hash (Rabin-Karp), KMP prefix function, Z-function (see advanced file).
**Practice:** 242, 49, 1, 128 (longest consecutive with set), 205, 290, 380 (insert/delete/getRandom O(1)), 28, 459, 214.

## P28. Design Problems (common in full-stack interviews)
```java
// LRU cache — LinkedHashMap
class LRUCache extends LinkedHashMap<Integer, Integer> {
    private final int cap;
    LRUCache(int capacity) { super(capacity, 0.75f, true); cap = capacity; }
    public int get(int k) { return super.getOrDefault(k, -1); }
    public void put(int k, int v) { super.put(k, v); }
    @Override protected boolean removeEldestEntry(Map.Entry<Integer, Integer> e) { return size() > cap; }
}
```
Interviewers often want the manual version: HashMap + doubly linked list with dummy head/tail.
**Practice:** 146, 460 (LFU), 155 (min stack), 232, 225, 706, 362 (hit counter → rate limiter!), 355 (twitter), 981 (time-based KV store — TreeMap floor), 1396.
**Full-stack relevance:** rate limiter (token bucket/sliding window), LRU/LFU caches, consistent hashing ring (TreeMap ceiling), top-k trending (heap + count-min sketch).
