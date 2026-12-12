# 01 — Java for Competitive Programming & Interviews

## 1. Fast I/O template (Codeforces / AtCoder / CodeChef)
```java
import java.io.*;
import java.util.*;

public class Main {
    static final int MOD = 1_000_000_007;

    public static void main(String[] args) throws IOException {
        FastReader in = new FastReader(System.in);
        PrintWriter out = new PrintWriter(new BufferedWriter(new OutputStreamWriter(System.out)));
        int t = in.nextInt();
        while (t-- > 0) solve(in, out);
        out.flush();
    }

    static void solve(FastReader in, PrintWriter out) throws IOException {
        int n = in.nextInt();
        long[] a = new long[n];
        for (int i = 0; i < n; i++) a[i] = in.nextLong();
        out.println(Arrays.stream(a).sum());
    }

    // Byte-buffer reader: ~10x faster than Scanner
    static final class FastReader {
        private final DataInputStream din; private final byte[] buf = new byte[1 << 16];
        private int ptr = 0, len = 0;
        FastReader(InputStream is) { din = new DataInputStream(is); }
        private int read() throws IOException {
            if (ptr == len) { len = din.read(buf, 0, buf.length); ptr = 0; if (len <= 0) return -1; }
            return buf[ptr++];
        }
        int nextInt() throws IOException { return (int) nextLong(); }
        long nextLong() throws IOException {
            int c = read(); while (c <= ' ') c = read();
            boolean neg = c == '-'; if (neg) c = read();
            long r = 0; while (c >= '0' && c <= '9') { r = r * 10 + (c - '0'); c = read(); }
            return neg ? -r : r;
        }
        String next() throws IOException {
            int c = read(); while (c <= ' ') c = read();
            StringBuilder sb = new StringBuilder();
            while (c > ' ') { sb.append((char) c); c = read(); }
            return sb.toString();
        }
    }
}
```
Simpler acceptable alternative: `BufferedReader` + `StringTokenizer`.

## 2. Java pitfalls that cost contests/interviews
| Pitfall | Fix |
|---|---|
| `Scanner` / `System.out.println` in loops is slow | FastReader + `PrintWriter`/`StringBuilder` |
| `Arrays.sort(int[])` anti-quicksort hack → O(n²) | Shuffle first, or sort `long`→ use `Long[]`/radix, or `ArrayList<Integer>` + `Collections.sort` |
| `Integer` comparison with `==` (cache −128..127) | `.equals()` or unbox to `int` |
| Comparator `a - b` overflows | `Integer.compare(a, b)` |
| `int` overflow | `long`, `1L * a * b` |
| Deep recursion → `StackOverflowError` | Iterative DFS, or run solve in `new Thread(null, runnable, "", 1 << 27).start()` |
| `HashMap` anti-hash tests | Custom hash (splitmix64) or `TreeMap` |
| Boxing overhead in `HashMap<Integer,Integer>` | Arrays when keys are small; coordinate compression |
| `String +=` in loop O(n²) | `StringBuilder` |
| `ArrayList.remove(int)` vs `remove(Object)` ambiguity | `remove(Integer.valueOf(x))` |
| `PriorityQueue` default is min-heap | `new PriorityQueue<>(Collections.reverseOrder())` |
| `Math.abs(Integer.MIN_VALUE)` is negative | Use long |
| `%` of negatives is negative | `((x % m) + m) % m` |

```java
static void shuffleSort(int[] a) {
    Random r = new Random();
    for (int i = a.length - 1; i > 0; i--) { int j = r.nextInt(i + 1); int t = a[i]; a[i] = a[j]; a[j] = t; }
    Arrays.sort(a);
}
// Bigger stack for recursive DFS on 1e5–1e6 nodes:
public static void main(String[] args) { new Thread(null, () -> { try { run(); } catch (IOException e) { throw new UncheckedIOException(e); } }, "main", 1 << 28).start(); }
```

## 3. Collections API cheat sheet for DSA
```java
// Map counting
Map<Integer, Integer> cnt = new HashMap<>();
cnt.merge(x, 1, Integer::sum);
cnt.getOrDefault(x, 0);
cnt.computeIfAbsent(key, k -> new ArrayList<>()).add(v);

// TreeMap / TreeSet ordered queries
TreeMap<Integer, Integer> tm = new TreeMap<>();
tm.floorKey(x); tm.ceilingKey(x); tm.lowerKey(x); tm.higherKey(x);
tm.firstKey(); tm.lastKey(); tm.pollFirstEntry(); tm.headMap(x, true); tm.tailMap(x, false);
// Multiset with TreeMap<Integer,Integer>: add → merge; remove → decrement and remove at 0

// Heap of arrays
PriorityQueue<int[]> pq = new PriorityQueue<>((p, q) -> Integer.compare(p[0], q[0]));

// Deque
Deque<Integer> dq = new ArrayDeque<>();
dq.offerLast(x); dq.pollFirst(); dq.peekLast(); dq.push(x) /*addFirst*/; dq.pop() /*removeFirst*/;

// Arrays
int[] a = new int[n]; Arrays.fill(a, -1);
int[][] dp = new int[n][m]; for (int[] row : dp) Arrays.fill(row, -1);
long[] pre = new long[n + 1];
Integer[] idx = new Integer[n]; Arrays.setAll(idx, i -> i); Arrays.sort(idx, (i, j) -> Integer.compare(a[i], a[j]));

// Strings
char[] s = str.toCharArray(); int[] freq = new int[26]; freq[c - 'a']++;
String.valueOf(chars); sb.reverse().toString();

// Graph
List<List<Integer>> g = new ArrayList<>(); for (int i = 0; i < n; i++) g.add(new ArrayList<>());
List<int[]>[] wg = new ArrayList[n];   // weighted: {to, w}
```

## 4. Interview-style Java (LeetCode) conventions
- Write clean class-level helpers; meaningful names; avoid premature micro-optimization.
- State complexity at the end; mention trade-offs (e.g., `TreeMap` vs heap).
- Use `record` for small pairs in Java 16+: `record Pair(int node, long dist) {}`.

## 5. Useful utility snippets
```java
static long power(long b, long e, long m) { long r = 1; b %= m; while (e > 0) { if ((e & 1) == 1) r = r * b % m; b = b * b % m; e >>= 1; } return r; }
static long gcd(long a, long b) { return b == 0 ? a : gcd(b, a % b); }

// nCr mod p
static long[] fact, inv;
static void initFact(int n) {
    fact = new long[n + 1]; inv = new long[n + 1]; fact[0] = 1;
    for (int i = 1; i <= n; i++) fact[i] = fact[i - 1] * i % MOD;
    inv[n] = power(fact[n], MOD - 2, MOD);
    for (int i = n; i > 0; i--) inv[i - 1] = inv[i] * i % MOD;
}
static long nCr(int n, int r) { return r < 0 || r > n ? 0 : fact[n] * inv[r] % MOD * inv[n - r] % MOD; }

// Sieve
static boolean[] sieve(int n) { boolean[] comp = new boolean[n + 1];
    for (int i = 2; (long) i * i <= n; i++) if (!comp[i]) for (int j = i * i; j <= n; j += i) comp[j] = true;
    return comp; }

// Coordinate compression
static int[] compress(int[] a) { int[] s = a.clone(); Arrays.sort(s);
    int m = 0; for (int x : s) if (m == 0 || s[m - 1] != x) s[m++] = x;
    int[] r = new int[a.length]; for (int i = 0; i < a.length; i++) r[i] = Arrays.binarySearch(s, 0, m, a[i]);
    return r; }
```

## 6. Contest strategy
- Read all problems' constraints first; solve in order of confidence.
- For each: derive complexity target from n; write brute force for small n to cross-check (stress testing) when stuck on WA.
- Keep a personal template file; practice typing it.
- Upsolve every contest problem you couldn't solve (most growth comes from upsolving).
- Platforms ladder: LeetCode (patterns) → Codeforces Div 3/Div 2 (speed + math/greedy) → AtCoder ABC (clean DP/math) → CSES Problem Set (classic techniques, 300 problems — the best structured set).
