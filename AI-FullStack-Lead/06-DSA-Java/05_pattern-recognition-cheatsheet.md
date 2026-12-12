# 05 — Pattern Recognition Cheat Sheet (read this before every mock/contest)

## 1. From constraints → algorithm
| n | Target | Typical approaches |
|---|---|---|
| ≤ 10 | O(n!) | Permutations, brute force |
| ≤ 20 | O(2ⁿ · n) | Bitmask DP, subsets backtracking |
| ≤ 40 | O(2^(n/2)) | Meet in the middle |
| ≤ 500 | O(n³) | Interval DP, Floyd-Warshall |
| ≤ 5,000 | O(n²) | 2-D DP, all pairs |
| ≤ 10⁵ – 10⁶ | O(n log n) / O(n) | Sorting, heaps, BS, two pointers, prefix sums, segment tree, DSU, BFS/DFS |
| ≤ 10⁹ (value) | O(√n) / O(log n) | Math, binary search on answer, number theory |
| ≤ 10¹⁸ | O(log n) | Matrix exponentiation, digit DP, fast power |

## 2. From keywords → pattern
| If you see… | Think… |
|---|---|
| sorted array, pair/triplet, in-place | Two pointers |
| contiguous subarray/substring + longest/shortest/at most k | Sliding window |
| subarray sum = k (negatives allowed), count subarrays | Prefix sum + HashMap |
| many range increments | Difference array |
| range queries with updates | BIT / segment tree |
| minimize the max / maximize the min / min speed/capacity | Binary search on answer |
| next greater/smaller, span, histogram | Monotonic stack |
| sliding window max/min, DP over window | Monotonic deque |
| top k, kth largest, k closest, stream median | Heap / two heaps / quickselect |
| merge k sorted | Heap (k-way merge) |
| overlapping intervals, rooms, events | Sort + sweep line |
| linked list cycle, middle, duplicate in 1..n | Fast/slow pointers |
| numbers in 1..n, missing/duplicate | Cyclic sort / index marking |
| tree path, depth, diameter, LCA | Tree DFS (postorder returns info) |
| level by level, nearest in tree | Tree BFS |
| all combinations/permutations/subsets, n small | Backtracking |
| grid islands, flood fill, connected components | DFS/BFS/DSU |
| shortest path, unweighted | BFS (multi-source if many starts) |
| shortest path, weights | Dijkstra (non-neg), Bellman-Ford (neg / k edges), 0-1 BFS |
| prerequisites, ordering, dependency | Topological sort |
| dynamic connectivity, merging groups | Union-Find |
| connect all with min cost | MST (Kruskal/Prim) |
| prefix matching, autocomplete, word board | Trie |
| max XOR pair | Binary trie |
| count ways / min cost / feasible with choices | DP (see DP table) |
| substring match, periods, borders | KMP / Z / rolling hash |
| "design a data structure" with O(1) ops | HashMap + DLL / array + map |
| locally optimal choice, sort by end/ratio | Greedy (prove by exchange) |
| unimodal function | Ternary search |
| need answers for all roots in tree | Rerooting DP |
| k-th ancestor, path queries on tree | Binary lifting |

## 3. Debug checklist when WA/TLE
- [ ] Overflow (`int` → `long`; `1L *`; comparator subtraction)
- [ ] Off-by-one in loops / binary search bounds / inclusive vs exclusive
- [ ] Multi-test-case: reset global arrays/structures
- [ ] Edge: n = 1, empty, all same, negative, zero
- [ ] Recursion depth (StackOverflow) → iterative or big-stack thread
- [ ] `Arrays.sort(int[])` anti-quicksort → shuffle
- [ ] HashMap with Integer `==`
- [ ] I/O speed (FastReader, PrintWriter)
- [ ] Dijkstra: skip stale entries; use `long` distances
- [ ] Mod: negative results; mod after every multiplication
- [ ] Visited marking at push (BFS) not at pop → avoid duplicates

## 4. Interview communication script (DSA round)
1. "Let me restate the problem and confirm inputs/outputs… constraints are n ≤ 10⁵, so I'm targeting O(n log n)."
2. "A brute force would be … O(n²). The repeated work is …, so I can use **<pattern>**."
3. "Let me trace through the example: …"
4. Code it cleanly, narrating invariants ("the deque holds indices in decreasing value order").
5. "Testing: given example ✓, edge case empty ✓, all equal ✓."
6. "Time O(…), space O(…). If the input were streaming / didn't fit in memory, I'd …" ← lead-level extension.

## 5. 90-problem minimum set (tick as you go)
**Arrays/Hashing:** 1, 49, 128, 238, 347, 36 · **Two pointers:** 125, 15, 11, 42 · **Sliding window:** 3, 424, 76, 239 · **Stack:** 20, 155, 739, 84, 853 · **Binary search:** 704, 33, 153, 875, 4, 981 · **Linked list:** 206, 21, 141, 143, 19, 138, 2, 287, 146, 23 · **Trees:** 226, 104, 543, 110, 100, 572, 235, 102, 199, 1448, 98, 230, 105, 124, 297 · **Trie:** 208, 211, 212 · **Heap:** 703, 1046, 973, 215, 621, 355, 295 · **Backtracking:** 78, 39, 46, 90, 40, 79, 131, 17, 51 · **Graphs:** 200, 133, 695, 417, 130, 994, 207, 210, 684, 127, 743, 787, 1584, 778 · **1-D DP:** 70, 746, 198, 213, 5, 647, 91, 322, 152, 139, 300, 416 · **2-D DP:** 62, 1143, 309, 518, 494, 97, 329, 115, 72, 312, 10 · **Greedy:** 53, 55, 45, 134, 846, 763 · **Intervals:** 57, 56, 435, 253 · **Math/Bits:** 48, 54, 73, 136, 191, 338, 371
