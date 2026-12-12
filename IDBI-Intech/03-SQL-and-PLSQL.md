# 03 — SQL & PL/SQL (IDBI Intech — Application Development)

> JD focus: **"SQL and PL/SQL", "database development and debugging"**. Banks (incl. IDBI) overwhelmingly run **Oracle DB**, so Oracle flavour is primary; MySQL/PostgreSQL equivalents noted where they differ. Tables used by all examples:
>
> ```sql
> CUSTOMERS (CUST_ID, NAME, EMAIL, DOJ)
> ACCOUNTS  (ACC_ID, CUST_ID, TYPE, BALANCE, OPEN_DATE)
> TXNS      (TXN_ID, ACC_ID, TXN_DATE, AMOUNT, TXN_TYPE)   -- C=credit, D=debit
> EMPLOYEES (EMP_ID, NAME, DEPT_ID, SALARY, HIRE_DATE)
> DEPTS     (DEPT_ID, DEPT_NAME)
> ```

| Topic | Oracle | MySQL | PostgreSQL (1-liner) |
|---|---|---|---|
| First N rows | `FETCH FIRST 5 ROWS ONLY` (12c+) / `ROWNUM <= 5` | `LIMIT 5` | `LIMIT 5` |
| Skip then fetch | `OFFSET 5 ROWS FETCH NEXT 5 ROWS ONLY` | `LIMIT 5 OFFSET 10` | `LIMIT 5 OFFSET 10` |
| String concat | `\|\|` / `CONCAT` | `CONCAT()` | `\|\|` |
| NULL→default | `NVL(x,0)` / `COALESCE` | `IFNULL(x,0)` / `COALESCE` | `COALESCE` |
| NULL→NULL | `NVL2(x, a, b)` | `IF(x IS NULL,b,a)` | none |
| Date literal | `TO_DATE('2024-01-01','YYYY-MM-DD')` | direct `'2024-01-01'` | `'2024-01-01'::date` |
| First day of month | `TRUNC(SYSDATE,'MM')` | `DATE_FORMAT(d,'%Y-%m-01')` | `date_trunc('month', d)` |
| Months between | `MONTHS_BETWEEN(d1,d2)` | `TIMESTAMPDIFF(MONTH,d1,d2)` | `AGE() / 12` approx. |
| List per group | `LISTAGG(col,',') WITHIN GROUP(ORDER BY x)` | `GROUP_CONCAT(col)` | `STRING_AGG(col, ',')` |
| Self escaping LIKE | `LIKE '%a\_b%' ESCAPE '\'` | same | same |
| Set differences | `MINUS` | (none; emulate) | `EXCEPT` |
| Dual table | `FROM DUAL` | not needed | not needed |
| Row id | `ROWID` (physical) | none (use PK) | `ctid` |
| Auto number | `SEQUENCE.NEXTVAL` / `GENERATED AS IDENTITY` (12c) | `AUTO_INCREMENT` | `GENERATED AS IDENTITY` |
| Strings are compared, zero-length `''` **is NULL in Oracle** | — | empty string ≠ NULL | empty string ≠ NULL |
| Create row-number | `ROW_NUMBER() OVER(ORDER BY ...)` | same | same |

---

# PART A — SQL BASIC

## A1. Categories of SQL statements?
- **DDL** (Data Definition): `CREATE, ALTER, DROP, TRUNCATE, RENAME, COMMENT` — auto-commits, can't be rolled back.
- **DML** (Data Manipulation): `SELECT, INSERT, UPDATE, DELETE, MERGE` — transactional, rollback-able.
- **DCL** (Data Control): `GRANT, REVOKE` — access rights.
- **TCL** (Transaction Control): `COMMIT, ROLLBACK, SAVEPOINT, SET TRANSACTION`.
- (Interview extra: **SCL** — `ALTER SESSION`; **Queries** often split SELECT out of DML.)

```sql
GRANT SELECT, INSERT ON accounts TO app_user;   -- DCL
SAVEPOINT before_updt;
UPDATE accounts SET balance = balance - 500 WHERE acc_id = 101;
-- if something looks wrong:
ROLLBACK TO before_updt;                        -- TCL, DML change undone
```

## A2. DELETE vs TRUNCATE vs DROP — table-level comparison?

| Aspect | DELETE | TRUNCATE | DROP |
|---|---|---|---|
| Type | DML | DDL | DDL |
| WHERE clause | ✅ Yes | ❌ No (all rows) | ❌ Removes table entirely |
| Rollback | ✅ Yes | ❌ Generally no* | ❌ No |
| Speed | Slow (row-by-row + undo) | Fast (resets HWM, version by version) | Fast |
| Structure | Kept | Kept | **Gone** (+ indexes, grants, triggers) |
| Triggers fire | ✅ row triggers | ❌ (statement-level & INSTEAD OF only impact; row triggers don't fire in Oracle) | ❌ |
| RESETS identity/HWM | No | Yes (HWM; 12c `IDENTITY` restarts only with `ALTER ... RESTART`) | N/A |
| Flashback recoverable | Yes | Oracle: table truncate is recoverable via flashback only in limited way | no |

```sql
DELETE FROM txns WHERE txn_date < SYSDATE - 365;  -- selective, logged, rollback-able
TRUNCATE TABLE stage_txns;                        -- fast clear of staging table
DROP TABLE old_backup CASCADE CONSTRAINTS;        -- table gone forever
```

## A3. WHERE vs HAVING?
`WHERE` filters **rows before** grouping/aggregation — can't contain aggregates. `HAVING` filters **groups after** GROUP BY — exists precisely because you need aggregate conditions.

```sql
SELECT dept_id, AVG(salary) AS avg_sal
FROM   employees
WHERE  status = 'ACTIVE'          -- row filter (before grouping)
GROUP  BY dept_id
HAVING AVG(salary) > 50000;       -- group filter (after grouping)
```

## A4. IN vs EXISTS — and the Oracle optimisation behind it?
```sql
-- IN: semijoin; Oracle transforms SUBQUERY UNNESTING into semi-join
SELECT * FROM customers c
WHERE  c.cust_id IN (SELECT acc.cust_id FROM accounts acc);

-- EXISTS: correlated, stops at first match ("filteredRowsRows" short-circuit)
SELECT * FROM customers c
WHERE  EXISTS (SELECT 1 FROM accounts acc WHERE acc.cust_id = c.cust_id);
```
- Oracle treats them almost identically after **CBO subquery unnesting**; practical rule:
  - Outer small / inner large, outer filtered → **EXISTS** (index on inner join key helps).
  - Inner small, outer large → **IN** often becomes a hash semi-join faster.
- **Trap:** `NOT IN` vs `NOT EXISTS` — if the subquery returns even one **NULL**, `NOT IN` returns **no rows at all** (NULL≠anything is UNKNOWN). Prefer `NOT EXISTS` (or `ANTI JOIN`).
```sql
-- returns nothing if any accounts.cust_id is NULL:
SELECT * FROM customers c
WHERE  c.cust_id NOT IN (SELECT acc.cust_id FROM accounts acc);
-- safe:
SELECT * FROM customers c
WHERE  NOT EXISTS (SELECT 1 FROM accounts acc WHERE acc.cust_id = c.cust_id);
```

## A5. PRIMARY KEY vs UNIQUE vs FOREIGN KEY?
| Aspect | PRIMARY KEY | UNIQUE | FOREIGN KEY | NOT NULL |
|---|---|---|---|---|
| Purpose | Row identity | No duplicate values | Referential integrity between tables | Column must have value |
| Count per table | 1 | Many | Many | any/most |
| NULLs | Not allowed | Allowed in **Oracle** (multiple NULLs allowed in same column) | Allowed unless mandated | never |
| Auto-index | Yes (unique index created) | Oracle creates unique index too | No (but **index the FK side** to avoid child-table locks) | — |

```sql
CREATE TABLE accounts (
  acc_id    NUMBER(10) PRIMARY KEY,             -- Pk
  ifsc      VARCHAR2(11) UNIQUE,                -- unique per branch
  cust_id   NUMBER(10) NOT NULL
              REFERENCES customers(cust_id),    -- FK
  balance   NUMBER(14,2) DEFAULT 0 CHECK (balance >= 0)
);
```

## A6. NULL handling — IS NULL, NVL, COALESCE & the NULL comparisons trap?
**Trap:** `NULL = NULL` evaluates to **UNKNOWN**, not TRUE. Anything compared with NULL (`=, <>, >, LIKE`) yields UNKNOWN → row filtered out. Only `IS NULL / IS NOT NULL` work.

```sql
SELECT * FROM accounts WHERE balance = NULL;        -- ❌ no rows, ever
SELECT * FROM accounts WHERE balance IS NULL;       -- ✅

SELECT NVL(balance, 0)            FROM accounts;    -- Oracle: first non-null
SELECT COALESCE(balance, 0)       FROM accounts;    -- ANSI, portable, short-circuits
SELECT NVL2(pan_no, 'PRESENT','MISSING') FROM customers;
SELECT NULLIF(type, 'X')          FROM accounts;    -- returns NULL if equal
-- Oracle quirk: '' (empty string) IS NULL. COUNT(col) skips NULLs, COUNT(*) doesn't.
```

## A7. DISTINCT — what does it really do?
Removes duplicate rows from the **entire select list** (not just the column next to it — common fresher myth).

```sql
SELECT DISTINCT cust_id, type FROM accounts;        -- unique (cust, type) pairs
SELECT COUNT(DISTINCT cust_id) FROM accounts;       -- distinct customers having a/c
```
Costs a **sort/hash-unique** — avoid when you only need an existence filter (use EXISTS/GROUP BY instead).

## A8. ORDER BY — what's allowed & gotchas?
Sorts final result set; runs **after** SELECT list is computed, so you may use column **aliases** (`ORDER BY avg_sal`) — but not in `WHERE` (WHERE runs first). NULLs: Oracle sorts **NULLs LAST for ASC**, FIRST for DESC (default `NULLS` placement); PostgreSQL opposite (NULLS LAST on DESC / NULLS LAST default is actually NULLS LAST on ASC? — in PG, NULLs sort *last* for ASC by default). Be explicit when it matters:

```sql
SELECT name, balance FROM accounts
ORDER BY balance DESC NULLS LAST, name ASC;   -- deterministic tie-break on name
```

## A9. LIMIT vs ROWNUM vs FETCH FIRST?
| Syntax | Dialect | Notes |
|---|---|---|
| `LIMIT n [OFFSET m]` | MySQL / PostgreSQL / SQLite | — |
| `ROWNUM <= n` | Oracle (old) | Logical pseudo-col, applied **before** ORDER BY (see B29) |
| `FETCH FIRST n ROWS ONLY` | Oracle 12c+, DB2, SQL:2008 | preferred modern Oracle |
```sql
-- Oracle 12c+
SELECT cust_id, balance FROM accounts
ORDER BY balance DESC
FETCH FIRST 5 ROWS ONLY;                       -- top 5
-- with paging:
OFFSET  10 ROWS FETCH NEXT 5 ROWS ONLY;
-- Pre-12c top-N with sort: subquery + ROWNUM (double ROWNUM trick, see B29)
```

## A10. BETWEEN subtleties?
`BETWEEN` is **inclusive on both ends**, and on dates the upper bound traps you in time-of-day:

```sql
-- ❌ misses any txn after '2024-01-31 00:00:00' (e.g., 10:30 AM that day)
SELECT * FROM txns WHERE txn_date BETWEEN DATE '2024-01-01' AND DATE '2024-01-31';
-- ✅ half-open range
SELECT * FROM txns
WHERE txn_date >= DATE '2024-01-01' AND txn_date < DATE '2024-02-01';
-- ✅ or make end inclusive of the whole day
WHERE txn_date BETWEEN TRUNC(DATE '2024-01-31') AND TRUNC(DATE '2024-01-31') + 0.99999;
```
NOT BETWEEN = outside the range. Strings between: lexicographic (`'BETWEEN'` comes after `'ABC'`).

## A11. LIKE with `%`, `_`, and ESCAPE?
- `%` = any sequence (incl. empty); `_` = exactly one char.
- To match a literal `%` or `_`, escape it and declare `ESCAPE`.

```sql
SELECT * FROM customers WHERE name LIKE 'A_%b%';             -- any name starting A then 1 char...
SELECT * FROM customers WHERE name LIKE 'A\_%'  ESCAPE '\';  -- literal underscore: "A_..." names
SELECT * FROM customers WHERE email LIKE '%@idbibank%';      -- contains
SELECT * FROM customers WHERE email NOT LIKE 'test%';        -- doesn't start
```
Leading-wildcard `LIKE '%...%'` **cannot use a B-tree index** (see C5).

## A12. All join types with small examples?
```sql
-- INNER: only matches
SELECT c.name, a.acc_id, a.balance
FROM   customers c JOIN accounts a ON a.cust_id = c.cust_id;

-- LEFT (+ unmatched left rows, NULLs on right)  -- "all customers even without account"
SELECT c.name, a.acc_id
FROM   customers c LEFT JOIN accounts a ON a.cust_id = c.cust_id;

-- RIGHT: symmetric version of LEFT
SELECT c.name, a.acc_id FROM customers c RIGHT JOIN accounts a ON a.cust_id = c.cust_id;

-- FULL: both sides' unmatched rows appear
SELECT c.name, a.acc_id
FROM   customers c FULL OUTER JOIN accounts a ON a.cust_id = c.cust_id;

-- CROSS: Cartesian product (rarely intended; with 1000×10000 = 10M rows!)
SELECT c.name, p.product_name FROM customers c CROSS JOIN products p;

-- SELF: table joined to itself via alias — e.g., employee vs reporting manager
SELECT e.name AS emp, m.name AS manager
FROM   employees e LEFT JOIN employees m ON m.emp_id = e.manager_id;
```
Oracle's old syntax: `(+)` operator for outer joins (`WHERE a.cust_id = c.cust_id(+)` = LEFT JOIN) — know it, avoid writing it.

## A13. COUNT(*) vs COUNT(col) vs COUNT(1) — myth bust?
| Expr | Counts |
|---|---|
| `COUNT(*)` | **rows** (including all-NULL rows) |
| `COUNT(col)` | rows where **col IS NOT NULL** |
| `COUNT(DISTINCT col)` | distinct non-null values |
| `COUNT(1)` | rows — same as `COUNT(*)`; **no perf difference** in Oracle ( optimizer rewrites identically); use `COUNT(*)` — it's self-documenting |
```sql
SELECT COUNT(*)                    AS total_txns        FROM txns;
SELECT COUNT(settle_date)          AS settled_txns      FROM txns;      -- NULL settle excludes
SELECT COUNT(DISTINCT acc_id)      AS distinct_accounts FROM txns;
```
Bonus: `COUNT(NULL)` = 0; and `SELECT COUNT(*) FROM t WHERE 1=2` returns **0**, not an error.

## A14. What's a transaction? Basic TCL semantics?
A logical unit of work that is all-or-nothing (ACID). DML opens a transaction implicitly; ends at **COMMIT / ROLLBACK / DDL (auto-commit) / session exit**. Savepoints allow partial rollback. In Oracle, readers don't block writers (MVCC/undo — see C13).

```sql
BEGIN
  UPDATE accounts SET balance = balance - 1000 WHERE acc_id = 101;
  UPDATE accounts SET balance = balance + 1000 WHERE acc_id = 202;
  COMMIT;  -- atomic pair; a failure between -> ROLLBACK both
END;
```

## A15. Simple handy one-liners often asked
```sql
CREATE TABLE t2 AS SELECT * FROM txns WHERE 1=0;          -- copy structure only
INSERT INTO cust_arch SELECT * FROM custs WHERE left_flag='Y';  -- INSERT-SELECT
MERGE INTO balances b USING daily_delta d                  -- upsert
  ON (b.acc_id = d.acc_id)
  WHEN MATCHED THEN UPDATE SET b.amt = b.amt + d.amt
  WHEN NOT MATCHED THEN INSERT (acc_id, amt) VALUES (d.acc_id, d.amt);
ALTER TABLE txns ADD (channel VARCHAR2(10));
ALTER TABLE txns MODIFY (channel DEFAULT 'BRANCH');
COMMENT ON TABLE txns IS 'Disbursement + receipts log';
```

---

# PART B — INTERMEDIATE (the classic interview zone)

## B1. Aggregates + GROUP BY deep dive?
All non-aggregate columns in SELECT **must** appear in GROUP BY (ISO rule; MySQL historically lenient with ONLY_FULL_GROUP_BY off — still *wrong* result). Aggregates ignore NULL except COUNT(*). Available: COUNT, SUM, AVG, MIN, MAX, STDDEV, VARIANCE, MEDIAN. You can GROUP BY *expression* not just column.

```sql
SELECT TRUNC(txn_date,'MM')   AS txn_month,     -- group by expression
       SUM(CASE WHEN txn_type='C' THEN amount END) AS total_credit,
       SUM(CASE WHEN txn_type='D' THEN amount END) AS total_debit,
       COUNT(*)                 AS n_txns
FROM   txns
GROUP  BY TRUNC(txn_date,'MM');
```

## B2. GROUP BY vs ORDER BY?
- **GROUP BY**: collapses rows into groups; output is one row per group (before ORDER BY in the logical phase).
- **ORDER BY**: sorts the final result set. Also: window `GROUP BY` runs before `SELECT` list computed; ORDER BY may reference aliases.
- **One-time detail:** a column in ORDER BY need not be in SELECT, but if the query has GROUP BY, ORDER BY columns must be grouped or aggregated.

## B3. List values per group — Oracle LISTAGG vs MySQL GROUP_CONCAT?
```sql
-- Oracle: caller ids per customer, alphabetical
SELECT c.cust_id,
       LISTAGG(TO_CHAR(a.acc_id), ', ')
         WITHIN GROUP (ORDER BY a.acc_id) AS acc_ids
FROM   customers c LEFT JOIN accounts a ON a.cust_id = c.cust_id
GROUP  BY c.cust_id;

-- MySQL: GROUP_CONCAT(a.acc_id ORDER BY a.acc_id SEPARATOR ', ')
-- PostgreSQL: STRING_AGG(a.acc_id::text, ', ' ORDER BY a.acc_id)
```
Oracle 12.2 allows `LISTAGG(... , ',' ON OVERFLOW TRUNCATE)` — ask-worthy because default LISTAGG **errors** if result > 4000 chars (ORA-01489).

## B4. Execution order of a SELECT — where HAVING/WHERE fall?
Logical order (memorise):
**FROM/JOIN → WHERE → GROUP BY → HAVING → SELECT (aliases/window) → ORDER BY → LIMIT/FETCH.**
Hence aliases not in WHERE, but OK in ORDER BY. This is the *why* behind "HAVING after WHERE".

## B5. Correlated vs non-correlated subquery?
- **Non-correlated**: inner query standalone, evaluated once.
- **Correlated**: inner query references outer row → conceptually per-row (Oracle often unnests anyway).

```sql
-- 1) non-correlated: salary above company average (avg computed once)
SELECT * FROM employees
WHERE  salary > (SELECT AVG(salary) FROM employees);

-- 2) correlated: salary above OWN department average (avg per dept)
SELECT e.* FROM employees e
WHERE  e.salary > (SELECT AVG(salary) FROM employees i
                   WHERE i.dept_id = e.dept_id);
```

## B6. ANY / ALL?
```sql
-- salary > at least one manager salary (more than MIN of them)
SELECT * FROM employees
WHERE  salary > ANY (SELECT salary FROM employees WHERE grade='MGR');
-- salary >= ALL branch avg (equivalent: > every value = > MAX)
SELECT * FROM accounts
WHERE  balance > ALL (SELECT AVG(balance) FROM accounts GROUP BY branch_id);
```
`= ANY` ≡ `IN`, `<> ALL` ≡ `NOT IN` (mind NULLs!). `> ALL` ≡ `> (SELECT MAX...)`, `> ANY` ≡ `> (SELECT MIN...)`.

## B7. JOIN deep-dive: what rows come out, NATURAL JOIN, NULL join condition?
- INNER keeps only matching pairs; LEFT adds unmatched left rows padded with NULLs; FULL adds unmatched from both sides.
- Rows from join of A × B where both have N and M rows but join col doesn't match → result could be 0 rows (not N×M) unless CROSS.
- **NATURAL JOIN** implicitly joins every same-named column — **banned in prod code**: a later added column like `CREATED_BY` silently changes semantics. Always use explicit `JOIN ... ON`.
- **NONE**: a row joins another only if join predicates evaluate TRUE. NULL = anything is unknown → **rows with NULL in the join key can ONLY appear in outer joins and only as "no match"** (they never match each other).

```sql
-- FULL JOIN + COALESCE bridging pattern (match rows with NULL keys deliberately):
SELECT COALESCE(a.key, b.key), a.c1, b.c2
FROM tab_a a FULL JOIN tab_b b ON a.key = b.key;
```

## B8. TRAP — LEFT JOIN + WHERE on the right table degenerates to INNER JOIN?
```sql
-- Intent: all customers, and their balance if any.
-- BUG: WHERE a.type='SAVINGS' discards unmatched customers (a.* is NULL there,
-- NULL='SAVINGS' is unknown -> row filtered). It's now effectively INNER JOIN.
SELECT c.name, a.balance
FROM   customers c LEFT JOIN accounts a ON a.cust_id = c.cust_id
WHERE  a.type = 'SAVINGS';          -- ❌ wrong

-- FIX: move right-table predicate INTO the ON clause
SELECT c.name, a.balance
FROM   customers c LEFT JOIN accounts a
       ON  a.cust_id = c.cust_id
       AND a.type    = 'SAVINGS';   -- ✅ unmatched customers kept with NULL balance

-- converse: LEFT JOIN + WHERE <right-col> IS NULL = "anti-join"
-- e.g., customers with NO accounts
SELECT c.* FROM customers c LEFT JOIN accounts a ON a.cust_id = c.cust_id
WHERE a.acc_id IS NULL;
```
**Interview gold:** "WHERE on left-table columns keeps outer behaviour; WHERE on right-table non-NULL check ref_filters it into inner."

## B9. MUST-KNOW #1 — Nth highest salary (3 ways)
```sql
-- ① correlated subquery (classic, works on any DB)
SELECT MAX(salary) FROM employees e1
WHERE  2 = (SELECT COUNT(DISTINCT e2.salary) FROM employees e2
            WHERE e2.salary >= e1.salary);            -- N=2; put N here

-- ② DENSE_RANK (handles ties, recommended)
SELECT salary FROM (
  SELECT salary, DENSE_RANK() OVER (ORDER BY salary DESC) AS dr
  FROM   employees
) WHERE dr = 2;      -- Nth; use 3,4... dynamically

-- ③ Oracle 12c OFFSET/FETCH
SELECT DISTINCT salary FROM employees
ORDER  BY salary DESC
OFFSET 1 ROWS FETCH NEXT 1 ROWS ONLY;     -- Nth: OFFSET (N-1), FETCH 1
```
*How it flows*: ① one full scan computing MAX over a filtered set where the scalar subquery counts distinct higher salaries; ② single scan + window sort, one row filtered by rank; ③ full scan + top-N sort, cheap for small fetch.
Ties: `RANK` (gaps after ties) vs `DENSE_RANK` (no gaps) vs `ROW_NUMBER` (arbitrary tie-break) — see B15.

## B10. MUST-KNOW #2 — Second highest without LIMIT / top-N
```sql
-- Oracle (no LIMIT syntax pre-12c):
SELECT MAX(salary) FROM employees
WHERE  salary < (SELECT MAX(salary) FROM employees);   -- 2nd highest
-- (repeat the "WHERE salary < (SELECT MAX...)" pattern N times for Nth — ugly but asked)
```
*Flow*: inner MAX one scan; outer MAX over rows less than that — one or two index range scans if salary indexed.

## B11. MUST-KNOW #3 — Find duplicate emails
```sql
SELECT email, COUNT(*) AS cnt
FROM   customers
GROUP  BY email
HAVING COUNT(*) > 1;
-- optionally list the affected rows:
SELECT * FROM customers
WHERE  email IN (SELECT email FROM customers GROUP BY email HAVING COUNT(*) > 1);
```
*Flow*: hash-group on email, filter groups counting > 1. If `email` had a UNIQUE index this would be impossible — which is the point to make in interview ("this is how we detect data-quality regression when the constraint was added later or is logically unique").

## B12. MUST-KNOW #4 — Delete duplicates keeping one
```sql
-- Oracle way (ROWID is unique physical address) — fastest, idiomatic:
DELETE FROM customers t
WHERE  t.ROWID > (SELECT MIN(x.ROWID) FROM customers x
                  WHERE x.email = t.email);        -- keeps the *smallest* ROWID per email

-- Generic ANSI way (works on other DBs too):
DELETE FROM customers
WHERE  cust_id IN (
  SELECT cust_id FROM (
    SELECT cust_id,
           ROW_NUMBER() OVER (PARTITION BY email ORDER BY cust_id) AS rn
    FROM customers)
  WHERE rn > 1);
-- ⚠ after cleanup, add: ALTER TABLE customers ADD UNIQUE (email); -- or a UNIQUE index
```
*Flow*: correlated ROWID version does a per-row self-lookup best with index on email; window version scans once, sorts by partition, deletes marked rows. Confirm count with `SELECT SQL%ROWCOUNT` (in PL/SQL) before commit.

## B13. MUST-KNOW #5 — Employees earning more than their department average
```sql
-- ① correlated subquery
SELECT e.* FROM employees e
WHERE  e.salary > (SELECT AVG(i.salary) FROM employees i WHERE i.dept_id = e.dept_id);

-- ② window function (single pass, usually better)
SELECT * FROM (
  SELECT e.*, AVG(salary) OVER (PARTITION BY dept_id) AS dept_avg
  FROM   employees e)
WHERE  salary > dept_avg;
```
*Flow*: ② reads the table once, computes an AVG window per dept partition, then filters — no self-join; ① forces nested probes unless Oracle unnests/hashes.

## B14. MUST-KNOW #6 — Count of accounts per customer, INCLUDING zero-account customers
```sql
SELECT c.cust_id, c.name,
       COUNT(a.acc_id) AS n_accounts        -- COUNT(a.*) style = skips NULL (unmatched)
FROM   customers c
LEFT JOIN accounts a ON a.cust_id = c.cust_id
GROUP  BY c.cust_id, c.name;                 -- zero-account customers -> 0, not missing
-- ❌ COUNT(*) would return ≥1 for such rows; INNER JOIN would drop them entirely.
```
*Flow*: Oracle hash outer join; every customer row preserved; aggregates over NULL-padded right side give COUNT(acc_id)=0.

## B15. MUST-KNOW #7 — Last transaction per account (ROW_NUMBER vs RANK vs DENSE_RANK — exact differences)
```sql
SELECT *
FROM (
  SELECT t.*, c.name AS cust_name,
         ROW_NUMBER() OVER (PARTITION BY acc_id
                            ORDER BY txn_date DESC, txn_id DESC) AS rn,  -- EXACTLY one row per acc
         RANK()       OVER (PARTITION BY acc_id
                            ORDER BY txn_date DESC) AS rnk,              -- ties share rank, gaps after
         DENSE_RANK() OVER (PARTITION BY acc_id
                            ORDER BY txn_date DESC) AS drnk              -- ties share rank, NO gaps
  FROM   txns t JOIN accounts a ON a.acc_id = t.acc_id
) WHERE rn = 1;         -- top-1; change to rnk=1 / drnk=1 to include ALL tied top rows
```
| Fn | ties | row count per group/level |
|---|---|---|
| `ROW_NUMBER` | arbitrary winner (break by txn_id!) | exactly 1 per group |
| `RANK` | ties share rank, **skips next numbers** (1,1,3) | as many as tied |
| `DENSE_RANK` | ties share rank, **no gaps** (1,1,2) | as many as tied |
*Flow*: window sort by (acc_id, txn_date DESC) — either a sort or an index on (acc_id, txn_date DESC) enables "window traversal without sort".

## B16. MUST-KNOW #8 — Running / cumulative total of transactions
```sql
SELECT acc_id, txn_id, txn_date, amount,
       SUM(amount) OVER (PARTITION BY acc_id
                         ORDER BY txn_date, txn_id
                         ROWS UNBOUNDED PRECEDING)       AS cum_amt
FROM   txns
ORDER  BY acc_id, txn_date;
-- default frame when ORDER BY present = RANGE UNBOUNDED PRECEDING TO CURRENT ROW
--  (RANGE ties are INCLUDED — with duplicates you may want ROWS to pin the frame)
```
*Flow*: window sort once; running SUMs carried in the window agent (no re-scan per row). Frame defines the slice aggregated per row.

## B17. MUST-KNOW #9 — Month-wise summary with missing months filled (brief)
```sql
-- Oracle: calendar spine = CONNECT BY / or LEFT JOIN to a months table
WITH months AS (
  SELECT ADD_MONTHS(TRUNC(SYSDATE,'MM'), -LEVEL + 1) AS m
  FROM   dual CONNECT BY LEVEL <= 12)                 -- last 12 month-starts
SELECT m.m, NVL(SUM(t.amount),0) AS amt
FROM   months m
LEFT JOIN txns t ON TRUNC(t.txn_date,'MM') = m.m
GROUP  BY m.m
ORDER  BY m.m;
```
*Flow*: the derived month list guarantees rows with no txn survive the outer join; aggregate then pads NULLs with 0 via NVL. (MySQL: use a calendar/numbers table; PG: `generate_series`.)

## B18. MUST-KNOW #10 — Employees hired in last 30 days / month-wise counts
```sql
-- Last 30 days — Oracle
SELECT * FROM employees
WHERE  hire_date >= TRUNC(SYSDATE) - 30;          -- avoid SYSDATE - INTERVAL '30' DAY if legacy
-- MySQL: hire_date >= DATE_SUB(CURDATE(), INTERVAL 30 DAY)
-- PostgreSQL: hire_date >= current_date - 30

-- Month-wise hire counts
SELECT TO_CHAR(hire_date,'YYYY-MM') AS ym, COUNT(*) AS hires
FROM   employees
GROUP  BY TO_CHAR(hire_date,'YYYY-MM')
ORDER  BY ym;
-- ⚠ wrapping hire_date in TO_CHAR blocks index on hire_date for range predicates.
--   For a date-range filter keep the column bare: WHERE hire_date >= TRUNC(SYSDATE,'MM').
```
*Functions*: Oracle `TO_DATE / TO_CHAR / TRUNC / ADD_MONTHS / MONTHS_BETWEEN / LAST_DAY / SYSDATE`; MySQL `DATE_FORMAT / STR_TO_DATE / DATE_ADD / DATEDIFF / CURDATE`; PG `to_char / date_trunc / interval`.

## B19. MUST-KNOW #11 — Find gaps in a sequence
```sql
-- TXN_ID should be 1..N with no holes; find missing TXN_IDs
WITH bounds AS (SELECT MIN(txn_id) lo, MAX(txn_id) hi FROM txns),
nums   AS (SELECT lo + LEVEL - 1 AS n
           FROM bounds CONNECT BY LEVEL <= hi - lo + 1)
SELECT n AS missing_txn_id
FROM   nums
WHERE  NOT EXISTS (SELECT 1 FROM txns t WHERE t.txn_id = nums.n);
-- alternative: look for id - LAG(id) > 1 between consecutive rows (self-join / LAG)
SELECT prev_id + 1 AS start_gap
FROM (SELECT txn_id, LAG(txn_id) OVER (ORDER BY txn_id) prev_id FROM txns)
WHERE txn_id - prev_id > 1;
```
*Flow*: numbers spine + anti-join against ids; or LAG detects jump between consecutive ids — one scan.

## B20. MUST-KNOW #12 — Pivot rows to columns (Oracle PIVOT + portable CASE way)
```sql
-- ① Oracle PIVOT (11g+)
SELECT * FROM (
  SELECT TRUNC(txn_date,'MM') mm, txn_type, amount FROM txns)
PIVOT (SUM(amount) FOR txn_type IN ('C' AS credit, 'D' AS debit, 'F' AS fee));

-- ② portable CASE/aggregation way (works everywhere, incl. older Oracle)
SELECT TRUNC(txn_date,'MM')                       AS month,
       SUM(CASE WHEN txn_type='C' THEN amount ELSE 0 END) AS credit_amt,
       SUM(CASE WHEN txn_type='D' THEN amount ELSE 0 END) AS debit_amt,
       SUM(CASE WHEN txn_type='F' THEN amount ELSE 0 END) AS fee_amt
FROM   txns GROUP BY TRUNC(txn_date,'MM');
```
*Flow*: both are a GROUP BY over a folded expression — ② always readable in EXPLAIN PLAN; ① is syntax sugar for it. Unpivot: `UNPIVOT` (Oracle 11g+).

## B21. MUST-KNOW #13 — Customers with > N transactions in a single day
```sql
SELECT cust_id, TRUNC(txn_date) AS tday, COUNT(*) AS txns_per_day
FROM   txns t JOIN accounts a ON a.acc_id = t.acc_id
GROUP  BY cust_id, TRUNC(txn_date)
HAVING COUNT(*) > 5;          -- N=5
```
*Flow*: join → group by customer + calendar day → HAVING filters over-grouped counts. If N is a bind parameter, use `:n` plus one extra condition tuning N's upper bound to exploit an index skip-scan.

## B22. MUST-KNOW #14 — Highest salary per department (with names)
```sql
SELECT d.dept_name, e.name, e.salary
FROM   employees e
JOIN   depts d  ON d.dept_id = e.dept_id
JOIN  (SELECT dept_id, MAX(salary) ms FROM employees GROUP BY dept_id) m
  ON   m.dept_id = e.dept_id AND m.ms = e.salary;

-- window version (once each employee appears exactly once; ties included):
SELECT * FROM (
  SELECT e.*, d.dept_name,
         RANK() OVER (PARTITION BY e.dept_id ORDER BY e.salary DESC) rnk
  FROM employees e JOIN depts d ON d.dept_id = e.dept_id)
WHERE rnk = 1;
```
*Flow*: window partition-sort or hash-join of derived max map; `RANK()` (not ROW_NUMBER) keeps tied top earners.

## B23. MUST-KNOW #15 — Total balance after each transaction (running balance)
```sql
SELECT acc_id, txn_id, txn_date, txn_type, amount,
       SUM(CASE WHEN txn_type = 'C' THEN amount
                WHEN txn_type = 'D' THEN -amount
                ELSE 0 END)
         OVER (PARTITION BY acc_id ORDER BY txn_date, txn_id
               ROWS UNBOUNDED PRECEDING) AS balance_after
FROM   txns
ORDER  BY acc_id, txn_date;
-- verify with existing accounts.balances; note tie-break txn_id prevents an unstable
-- ORDER for two same-timestamp hits.
```
*Flow*: one scan + window sort per account; signed SUM accumulates; the frame ensures only the current account's history is accumulated.

## B24. Set operators — UNION vs UNION ALL vs INTERSECT vs MINUS/EXCEPT?
| Op | Duplicates | Sort/implied(hash dedup) | Perf |
|---|---|---|---|
| `UNION` | removed | dedup step (sort/hash) | slower |
| `UNION ALL` | kept | none — raw concat | **fastest — prefer it** |
| `INTERSECT` | removed | dedup | — |
| `MINUS` (Oracle) / `EXCEPT` (PG, MySQL none) | removed | dedup | — |

```sql
SELECT cust_id FROM customers
UNION ALL                         -- raw concat (faster)
SELECT cust_id FROM debtors;
SELECT cust_id FROM customers INTERSECT SELECT cust_id FROM debtors;  -- both
SELECT cust_id FROM customers MINUS      SELECT cust_id FROM debtors;  -- only in customers
```
Column lists must match in count & type; sort by select-list position only.

## B25. View vs Materialized View?
| Aspect | View | Materialized View |
|---|---|---|
| Storage | none — stored query | stores **data**, refreshed |
| Query time | executes base query each time | reads precomputed (fast) |
| Freshness | always live | stale until REFRESH (fast/on commit/interval) |
| Indexable | no | yes |
| Uses | security (column masking), simplification | dashboards, ETL aggregates |
| Updatable | often yes | aggregations make it non-updatable |
```sql
CREATE VIEW v_active_custs AS SELECT * FROM customers WHERE status='A';
CREATE MATERIALIZED VIEW mv_daily_txn LOG NEXT?  -- careful syntax; simply:
CREATE MATERIALIZED VIEW mv_daily_txn
BUILD IMMEDIATE REFRESH FAST ON COMMIT START WITH SYSDATE NEXT SYSDATE + 1/24
AS SELECT TRUNC(txn_date) d, txn_type, SUM(amount) s FROM txns GROUP BY TRUNC(txn_date), txn_type;
CREATE INDEX ic_mv ON mv_daily_txn(d);
```

## B26. Updatable views — rules?
View is updatable IF it maps to a single base table without set ops, and contains: no aggregates, DISTINCT, GROUP BY, ROWNUM. Join views are **key-preserved**-only updatable via Oracle; `INSTEAD OF` triggers make non-updatable views writable:
```sql
CREATE OR REPLACE TRIGGER trg_vcust_io
INSTEAD OF INSERT ON v_custs FOR EACH ROW
BEGIN
  INSERT INTO customers (cust_id, name, email) VALUES (:NEW.cust_id, :NEW.name, :NEW.email);
END;
```

## B27. WITH clause / CTE, recursive CTE (org chart), inline view, global temp?
```sql
-- Non-recursive CTE: alias + reuse, avoids repeating subqueries
WITH cust_bal AS (
  SELECT c.cust_id, c.name, NVL(SUM(a.balance),0) tot
  FROM customers c LEFT JOIN accounts a ON a.cust_id = c.cust_id
  GROUP BY c.cust_id, c.name)
SELECT * FROM cust_bal WHERE tot > 100000;   -- may reference multiple times

-- Recursive CTE: org hierarchy top-down (Oracle has CONNECT BY, but WITH works too)
WITH org (emp_id, name, mgr_id, lvl) AS (
  SELECT emp_id, name, mgr_id, 1 FROM employees WHERE mgr_id IS NULL  -- seed/anchor
  UNION ALL
  SELECT e.emp_id, e.name, e.mgr_id, o.lvl+1                          -- recursion
  FROM employees e JOIN org o ON o.emp_id = e.mgr_id)
SELECT * FROM org ORDER BY lvl;
-- Oracle CONNECT BY one-liner:
--   SELECT LEVEL, emp_id, name, PRIOR name boss
--   FROM employees START WITH mgr_id IS NULL CONNECT BY PRIOR emp_id = mgr_id;
```
- **Inline view**: a subquery placed in FROM; simple, unlimited rows; no ALIAS reuse.
- **Global Temporary Table (GTT)**: `CREATE GLOBAL TEMPORARY TABLE ... ON COMMIT DELETE|PRESERVE ROWS` — definition persists, **data session-private**, no redo for data, used for staging. Beware: stats can mislead the CBO.

## B28. ROWID vs ROWNUM — and how ROWNUM really works?
| | ROWID | ROWNUM |
|---|---|---|
| What | **Physical** row address (file/block/slot) | **Logical** sequence number of a row **as it is fetched** |
| Stable? | yes until row is moved/compacted (table reorg) | no — per query, depends on plan |
| Assign timing | always exists | **BEFORE ORDER BY is applied**, as rows are produced |
```sql
-- TRAP: ROWNUM applied before ORDER BY rows get re-sorted -> this does NOT give top-salary:
SELECT * FROM employees WHERE ROWNUM <= 3 ORDER BY salary DESC;   -- 3 *arbitrary* rows, then sorted

-- correct pre-12c top-N (double ROWNUM trick):
SELECT * FROM (
  SELECT * FROM employees ORDER BY salary DESC)     -- sort first (inline view)
WHERE ROWNUM <= 3;
```
- `ROWNUM = 1` works only because the first row is checked; `ROWNUM = 2` always FALSE (row can only be "1st" when predicate tested).
- `ROWNUM > 1` returns **nothing** (row starts as 1 before the predicate sees it).
- Correct pagination pre-12c: alias ROWNUM inside subquery, filter outside.

---

# PART C — ADVANCED SQL + PL/SQL

## C1. Indexes: B-tree basics?
Balanced tree index: root → branch → **leaf blocks store (key, ROWID)** where the row lives. Ordered → enables range scans (`BETWEEN`, `>=`, sorted reads). `SELECT` on indexed col walks tree = O(log n) blocks vs full-table-scan O(all blocks). Index only on Oracle is a **secondary structure** (heap table default) — has its own segment; must be maintained on every DML (write penalty).

## C2. Clustered vs non-clustered (Oracle: IOT vs HEAP)?
| | Heap (Oracle default) = "non-clustered" rows | Index-Organized Table (IOT) = "clustered" |
|---|---|---|
| Storage order | insertion order | **PK order** physically |
| PK lookup | index → ROWID → heap block (2 lookups) | index **IS** the table (1 lookup) |
| SQL Server term | non-clustered index | clustered index |
| Good for | wide rows, general OLTP | narrow PK-access tables, lookup/queue tables |
```sql
CREATE TABLE seq_master (
  seq_no NUMBER, payload VARCHAR2(100), ...
  CONSTRAINT pk_seq PRIMARY KEY (seq_no)) ORGANIZATION INDEX;  -- IOT (Oracle = "clustered")
```

## C3. Composite index column order + left-prefix rule?
```sql
CREATE INDEX ix_tx ON txns (acc_id, txn_date);
-- usable: acc_id alone ; acc_id + txn_date (any range on txn_date) ; acc_id-ordered sorts
-- NOT directly usable: txn_date alone            <-- left-prefix rule (skip scan aside)
CREATE INDEX ix_tx2 ON txns (txn_date, acc_id);   -- inverted order to serve txn_date queries
```
Rule of thumb: **equalities first (most selective), then range column last** (a later column helps only for ordered access within the chosen range; a range predicate before another column loses the second column). Oracle **index skip-scan** can help when the lead column has few distinct values.

## C4. Covering index?
When all SELECT columns live in the index, Oracle does **index range scan** without touching the table.
```sql
-- frequently fired: show recent txns per account
CREATE INDEX ix_cover ON txns (acc_id, txn_date DESC, amount);
-- plan shows: INDEX RANGE SCAN ix_cover + NO "TABLE ACCESS BY INDEX ROWID" step
```

## C5. When does Oracle IGNORE your index?
- **Function on the column** in the predicate: `WHERE UPPER(name)=:x`, `WHERE TRUNC(txn_date)=:d` → use function-based index (`CREATE INDEX ... ON t(UPPER(name))`) or rewrite: `txn_date >= TRUNC(:d) AND < TRUNC(:d)+1`.
- **Implicit type conversion**: `WHERE varchar_col = 123` (string↔number casts).
- **Leading wildcard**: `LIKE '%xyz%'`.
- **Low selectivity / small tables**: CBO picks FTS (full scan is cheaper — this is **correct** behaviour, not a bug).
- `NOT IN`, `!=`, `IS NULL` (usually; unless index has NULL key entries — Oracle B-tree skips pure NULL rows).
- Stats stale → wrong cardinality estimate → wrong join method. Check `USER_TAB_COL_STATISTICS`. 

## C6. EXPLAIN PLAN — reading it?
```sql
EXPLAIN PLAN FOR SELECT ... ;  SELECT * FROM TABLE(DBMS_XPLAN.DISPLAY);
-- or: SET AUTOTRACE EXPLAIN;  /  GET full SQL monitor: DBMS_XPLAN.DISPLAY_CURSOR(...,'ALLSTATS LAST') -- needs +statistics
```
Anatomy of good plan: read **inner→outer / top-down by indentation (ID ordering)**:
```
|* 1| TABLE ACCESS BY INDEX ROWID  ACCOUNTS |
|* 2|   INDEX RANGE SCAN             IX_ACC  |   ← filter applied, few rows expected
|  4| HASH JOIN                                |
|  5|   TABLE ACCESS FULL             CUSTOMERS| ← FTS when lots of rows is FINE
```
Look for: **Cost** (relative only!), **Cardinality** vs actual rows from DISPLAY_CURSOR, FTS on small/large, `TABLE ACCESS FULL` on huge table with highly selective filter → missing index, `NESTED LOOPS` × huge card → fix join method. Join methods: **Nested Loops** (small probe), **Hash Join** (large equal-joins), **Sort-Merge** (rare, ordered joins).

## C7. Stats & hints (brief)?
- Stats: `DBMS_STATS.GATHER_TABLE_STATS(ownname, tabname, cascade=>TRUE, method_opt=>'FOR ALL COLUMNS SIZE AUTO');`
- Histograms for skewed data; be wary with bind-variable peeking.
- Hints: `/*+ INDEX(t ix_tx) */`, `/*+ FULL(t) */`, `/*+ LEADING(a b) USE_NL(b) */`, `/*+ PARALLEL(t,4) */` — a **hint that doesn't match the object alias is silently ignored**. Treat as last-resort optimiser instructions; re-check after upgrades.

## C8. Index vs Constraint — the difference?
Constraint = **declarative rule** enforced on data (PK, UNIQUE, FK, CHECK, NOT NULL) — what is *allowed*;
Index = **access structure** for fast lookup — how we *find* rows. 
- PK/UNIQUE create their supporting indexes automatically; an FK *doesn't*, but unindexed child FK can cause **TM table lock contention on parent DML** — index FK keys in banking write-hot schemas.
- A disabled constraint leaves data unprotected; an index can be dropped without changing rules.

## C9. Normalization: 1NF, 2NF, 3NF, BCNF (with banking example evolution)
```sql
-- 0NF / 1NF violation: repeated groups in one cell ❌
-- cust_row: CUST=1 | ACCS = "101,102,103" | ADDRESS="flat#2/home/sector4/city"
-- 1NF: atomic values, no repeating groups
cust(cust_id, ...)   account(acc_id, cust_id, ...)
address(addr_id, cust_id, line1, line2, city, pin)     -- no multi-valued attribute
-- 2NF: no partial dependency on a composite key
txn(txn_id, acc_id, amount, ...)      acc_detail(acc_id, acc_type, branch_id)
   -- ❌ txn(txn_id, acc_id, acc_type) would be partial (acc_type depends only on acc_id)
-- 3NF: no transitive dependencies
❌ branch(branch_id, branch_name, city, state)
   -- state transitively depends on city → split:
   branch(branch_id, city_id)  city(city_id, city_name, state_id)
-- BCNF: EVERY determinant is a candidate key (rarely differs from 3NF in practice)
```
Benefits: no anomaly (insert/update/delete), less redundancy. Costs: more joins. In banking, master/transactional data stays 3NF; **star schemas for reporting are intentionally denormalized**.

## C10. Denormalization trade-offs?
- **Why:** fewer joins → faster reads, simpler reports, precomputed values (balance snapshots).
- **Why not:** update anomalies, extra sync logic, bigger storage, harder constraints; typical tools: **materialized views**, summary tables, computed columns.
- Interview zinger: "Denormalise for **read-heavy OLAP marts**, not for your OLTP core; if you must, MV with refresh gives you consistency with one-time sync cost."

## C11. OLTP vs OLAP (brief)?
| | OLTP (core banking txn) | OLAP (management reporting/BI) |
|---|---|---|
| workload | many short point-writes/reads | few long aggregate scans |
| normalization | highly normalized | star/snowflake (denormalized) |
| indexing | narrow B-tree, covering | bitmaps, partitioning, parallel |
| isolation | high concurrency | read-consistent |
| Oracle construct | heap + B-tree | partitioned tables, MVs, IOTs |

## C12. ACID?
- **Atomicity**: all-or-nothing (Oracle undo segements roll back).
- **Consistency**: constraints enforce by design.
- **Isolation**: concurrent txns don't see each other half-done work.
- **Durability**: committed survives crash (redo log + dbwriter checkpoints).

## C13. Isolation levels & anomalies?
| Level | dirty read | non-repeatable read | phantom |
|---|---|---|---|
| READ UNCOMMITTED | possible | possible | possible |
| READ COMMITTED (**Oracle default, ONLY**) | no | yes | yes |
| REPEATABLE READ | no | no | yes |
| SERIALIZABLE (Oracle supports) | no | no | no |
Anomalies: **dirty read** = see another's uncommitted data; **non-repeatable read** = same row re-read gives different value; **phantom** = new rows appear matching earlier predicate. Oracle is MVCC-based: readers never block writers, and never read dirty. Oracle also offers `SERIALIZABLE` and `READ ONLY` transactions. Oracle has **BELOW-COMMITTED semantic protections**: `ORA-08177 can't serialize access` if doing SERIALIZABLE + conflicts. (MySQL InnoDB default: REPEATABLE READ. PostgreSQL: READ COMMITTED.)

## C14. Locks — row vs table, pessimistic vs optimistic, SELECT FOR UPDATE, deadlocks?
- Row locks: **TX (transaction) locks** on row entries; table locks: **TM**. Locks released only on COMMIT/ROLLBACK.
- **SELECT FOR UPDATE**: acquire row locks so no other txn can modify until you commit.
- **Pessimistic**: lock first (`FOR UPDATE`) — safe when txn is short, contended row is known.
- **Optimistic**: read w/o lock, verify version on update (`VERSION` column) — better for long lulls/idle windows (web/app-level). 
- **Deadlock**: cycle of lock waits (row A waited by T1 while row B is held by T2, and T2 waits on A held by T1, etc.) → Oracle detects & bumps one txn with `ORA-00060 DEADLOCK DETECTED`; fix by consistent lock order, shrinking txn scope, index FKs.
```sql
-- pessimistic: prevent two tellers decrementing same account wrongly
SELECT balance FROM accounts WHERE acc_id = 101 FOR UPDATE;
UPDATE accounts SET balance = balance - 500 WHERE acc_id = 101;
COMMIT;
-- optimistic (versioned):
UPDATE accounts SET balance=:b, ver=ver+1
WHERE  acc_id=:acc AND ver=:read_ver;  -- SQL%ROWCOUNT=0 → someone raced us, retry.
```

## C15. PL/SQL — block structure & core data types
```sql
DECLARE
  v_name      customers.name%TYPE;         -- %TYPE: safety vs type drift
  v_cust      customers%ROWTYPE;           -- whole row record
  v_amt       NUMBER(14,2) := 0;
  v_msg       VARCHAR2(200);
  c_threshold CONSTANT NUMBER := 1_000_000; -- readable constant
BEGIN
  v_amt := :amount_binded;  SELECT name INTO v_name FROM customers WHERE cust_id=:c_id;
  DBMS_OUTPUT.PUT_LINE(v_name || ' | ' || TO_CHAR(v_amt,'FM999,999.00'));
EXCEPTION
  WHEN NO_DATA_FOUND THEN v_msg := 'no such customer';
  WHEN OTHERS        THEN RAISE;            -- re-raise unless truly handled!
END;
/
```
Anonymous vs named blocks (proc/fn/trigger/package). **VARCHAR2 vs CHAR**: VARCHAR2 variable-length (safe), CHAR blank-padded (avoid). **NUMBER** exact decimal — never use FLOAT/BINARY_DOUBLE for money. `%TYPE/%ROWTYPE` bound to table definition = self-healing.

## C16. Control structures (quick map)
```sql
IF                            -- simplest
ELSIF                         -- note ELSIF not ELSEIF
CASE WHEN                     -- expression form
FOR i IN 1..10 LOOP END LOOP; -- includes 1 and 10
WHILE cond LOOP END LOOP;
LOOP  EXIT WHEN c%NOTFOUND;   END LOOP;
CONTINUE WHEN ..., GOTO (avoid).
-- MySQL/PostgreSQL: IF THEN ... ELSEIF/ELSEIF, WHILE ... END WHILE.
```

## C17. Cursor: implicit vs explicit, OPEN/FETCH/CLOSE, %NOTFOUND, CURSOR FOR loop
```sql
-- Explicit cursor
DECLARE
  CURSOR c_acc(p_cust customers.cust_id%TYPE) IS
    SELECT acc_id, balance FROM accounts WHERE cust_id = p_cust;
  v_acc accounts%ROWTYPE;
BEGIN
  OPEN  c_acc(:cid);
  LOOP
    FETCH c_acc INTO v_acc;
    EXIT WHEN c_acc%NOTFOUND;
    DBMS_OUTPUT.PUT_LINE(v_acc.acc_id || ' ' || v_acc.balance);
  END LOOP;
  CLOSE c_acc;
END;

-- %FOUND / %NOTFOUND / %ISOPEN / %ROWCOUNT -- cursor attributes
-- Implicit cursors happen on every single-row DML / SELECT INTO.  SQL%ROWCOUNT / SQL%FOUND available after.
-- Cursor FOR loop: shortest, cleanest, never forgets OPEN/CLOSE:
BEGIN
  FOR r IN (SELECT acc_id, balance FROM accounts WHERE cust_id = :cid) LOOP
    DBMS_OUTPUT.PUT_LINE(r.acc_id || ' ' || r.balance);
  END LOOP;
END;
```
`SELECT INTO` raising `NO_DATA_FOUND` if exactly zero rows & `TOO_MANY_ROWS` if >1 — know the difference from a cursor, which returns 0+ rows silently.

## C18. BULK COLLECT + FORALL — why they matter for perf at scale
Context-switch between PL/SQL and SQL engine is the #1 performance tax in Oracle. Each FETCH/INSERT/UPDATE is one round trip.
```sql
DECLARE
  TYPE t_acc IS TABLE OF accounts%ROWTYPE;  v_accs t_acc;
  TYPE t_bal IS TABLE OF NUMBER;            v_bald t_bal;
BEGIN
  SELECT * BULK COLLECT INTO v_accs FROM accounts WHERE cust_id = :cid;   -- one round trip
  -- set-level DML preferred; else
  FORALL i IN 1..v_accs.COUNT
    UPDATE accounts SET last_seen = SYSDATE WHERE acc_id = v_accs(i).acc_id; -- ONE statement
END;
-- with batching to bound memory:
FETCH c BULK COLLECT INTO v_accs LIMIT 1000;   -- loop-in-a-loop (BULK COLLECT LIMIT)
```
Rule: **if you'd write ROW-BY-ROW DML, first ask "can this be one SET-based SQL?" — only then BULK COLLECT/FORALL.** Even then, `FORALL` with `SAVE EXCEPTIONS` to continue on partial failures (exceptions surface as `ORA-24381` at end).

## C19. Ref cursor (strong vs weak), SYS_REFCURSOR, and why banks love it
A "pointer" to a result set — allows a proc to **return a live query to the caller** (Java/ADO can `CALL proc()` and get ResultSet-side cursor without buffering all rows).
```sql
-- Strong: compile-checked record structure
TYPE t_curt IS REF CURSOR RETURN accounts%ROWTYPE;
-- Weak: anything (SYS_REFCURSOR is the pre-defined weak type)
PROCEDURE get_cust_accounts(p_cust IN  NUMBER,
                            p_rc   OUT SYS_REFCURSOR) IS
BEGIN
  OPEN p_rc FOR
    SELECT a.acc_id, a.type, a.balance
    FROM   accounts a
    WHERE  a.cust_id = p_cust
    ORDER  BY a.acc_id;
END get_cust_accounts;
```
Benefit: caller controls fetch, uses bind, result stays server side. Strong vs weak: strong = fixed record shape (compile-time safety), weak = flexible (JDBC generic), SYS_REFCURSOR type is always weak.
Alternative: `DBMS_SQL` for fully dynamic; know that pipelined table functions are the other way to stream.

## C20. Stored **procedure** vs **function**?
| | PROCEDURE | FUNCTION |
|---|---|---|
| return | 0..n via **OUT**/IN OUT params | **must RETURN** (single), can also have OUT |
| callable | `CALL`/exec / head of block | any SQL expression (if pure), PL/SQL |
| DML/COMMIT | yes (unless called from SQL) | avoid DML if used in SQL (ORA-14551) |
| uses | orchestration, business txn | compute/deterministic helper, in SELECT/WHERE |
```sql
CREATE OR REPLACE PROCEDURE sp_transfer(
  p_from IN  accounts.acc_id%TYPE,
  p_to   IN  accounts.acc_id%TYPE,
  p_amt  IN  NUMBER,
  p_code OUT NUMBER,          -- 0 = ok
  p_msg  OUT VARCHAR2) IS ...
BEGIN ... p_code := 0; EXCEPTION WHEN OTHERS THEN ROLLBACK; p_code := SQLCODE; p_msg := SQLERRM; END;

CREATE OR REPLACE FUNCTION fn_hi_bal(p_cust IN NUMBER) RETURN NUMBER IS
  v_bal NUMBER; BEGIN SELECT MAX(balance) INTO v_bal FROM accounts WHERE cust_id=p_cust;
  RETURN NVL(v_bal,0); END;
-- call: SELECT fn_hi_bal(101) FROM dual;
```
IN = read-only, OUT = write-only caller-gets, IN OUT = both. NEVER use OUT to return a "table" — use ref cursor or collection type.

## C21. EXCEPTION handling — deep dive
```sql
-- Predefined: NO_DATA_FOUND, TOO_MANY_ROWS, ZERO_DIVIDE, DUP_VAL_ON_INDEX (= ORA-00001),
--             INVALID_CURSOR, VALUE_ERROR, LOGIN_DENIED, TIMEOUT_ON_RESOURCE ...
-- User-defined:
DECLARE
  e_over_limit        EXCEPTION;                       -- scope-local
  PRAGMA EXCEPTION_INIT(e_over_limit, -20001);         -- gives it an ORA-20001 number
  e_amount_invalid    EXCEPTION;
BEGIN
  IF :amt <= 0 THEN RAISE e_amount_invalid; END IF;
  ...
EXCEPTION
  WHEN e_amount_invalid THEN
    RAISE_APPLICATION_ERROR(-20002, 'Amount must be positive: ' || TO_CHAR(:amt), FALSE);
  WHEN DUP_VAL_ON_INDEX THEN
    RAISE_APPLICATION_ERROR(-20003, 'Account already exists wf that ID.');
  WHEN OTHERS THEN
    -- ❌ ANTI-PATTERN: "WHEN OTHERS THEN NULL;"  = swallow ALL errors silently.
    -- log then re-raise:
    v_err := SQLCODE || ' | ' || DBMS_UTILITY.FORMAT_ERROR_BACKTRACE;
    LOG_ERROR(v_err);                                  -- DML into ERR_LOG table, then:
    RAISE;                                             -- ⚠ NEVER catch-and-hide.
END;
```
`RAISE_APPLICATION_ERROR(-20000..-20999, msg, FALSE)` — code range reserved for user errors; third arg TRUE = append to stack.
**Propagation:** an unhandled exception in an inner block bubbles to the enclosing block; leaving the outermost block rolls back the txn unless the block handled it. Non-critical side DMLs (logging) often wrap in their own sub-block so txn continues.

## C22. Triggers — BEFORE/AFTER, row vs statement, :NEW/:OLD
| timing | level | typical | fires per | :NEW/:OLD |
|---|---|---|---|---|
| BEFORE | ROW | validate/derive, defaulting (:NEW) | affected row | both |
| AFTER | ROW | audit trail into audit table | affected row | **:OLD read-only for updates/deletes** |
| BEFORE/AFTER | STATEMENT | count audit, security check | once per statement | NO row values |
```sql
CREATE OR REPLACE TRIGGER trg_txns_after
AFTER INSERT OR UPDATE OR DELETE ON txns
FOR EACH ROW
DECLARE
  v_op VARCHAR2(6) := CASE WHEN INSERTING THEN 'I' WHEN UPDATING THEN 'U' ELSE 'D' END;
BEGIN
  INSERT INTO audit_txns VALUES(seq_audit.NEXTVAL, v_op, :OLD.txn_id, :NEW.amount,
                                :NEW.txn_date, USER, SYSDATE);
END;
```
- **Anti-pattern caution:** business logic in triggers = hidden logic, order fights between cascading triggers, hard maintenance. Prefer API packages / views / constraints. Triggers are for **audits/defaults/complex constraints**, not orchestration.
- ❌ **COMMIT in a trigger is NOT allowed** (ORA-04092 — trigger fires inside the caller's already-open transaction; you cannot end a transaction you didn't begin).
- `AUTONOMOUS_TRANSACTION` = a one-line PRAGMA that makes a sub-program run in *its own* transaction (independent commit/rollback) — legit for **error-logging** or audit that must survive caller's ROLLBACK. Use sparingly (breaks read consistency).

## C23. PACKAGE — spec vs body, why banks use them heavily?
```sql
CREATE OR REPLACE PACKAGE pkg_accounts AS
  -- SPEC (public contract, compiled separately)
  PROCEDURE transfer(p_from IN NUMBER, p_to IN NUMBER, p_amt IN NUMBER);
  PROCEDURE close_account(p_acc IN NUMBER);
  FUNCTION  balance(p_acc IN NUMBER) RETURN NUMBER;
  g_branch  VARCHAR2(10) := '001';       -- persistent session state (per-session variable)
END pkg_accounts;
/
CREATE OR REPLACE PACKAGE BODY pkg_accounts AS
  -- BODY (private): helper procs hidden from caller = encapsulation
  PROCEDURE audit(p_txt IN VARCHAR2) IS BEGIN ... END;   -- private, invisible outside
  PROCEDURE transfer(...) IS BEGIN
    -- state-ready txn: FOR UPDATE, DML, COMMIT within one API unit
    audit('T'); ...
  END;
  FUNCTION balance(...) RETURN NUMBER IS ... END;
END pkg_accounts;
/
GRANT EXECUTE ON pkg_accounts TO app_user;  -- only spec visible; body hidden
```
Advantages: **overloading** (same name different signatures), **encapsulation** (private helpers, spec as API), **initialisation block** for session cache, **persistent session vars** (like a mini-session), fewer recompiles of dependents, one GRANT per package.
**Packages > standalone procs** for anything beyond a trivial helper.

## C24. Debugging in production — common ORA error roster? (JD: "database development and debugging")

| ORA code | Meaning | Quick fix / what to check |
|---|---|---|
| **ORA-00001** unique constraint violated (often `DUP_VAL_ON_INDEX`) | tried to insert a PK/UNIQUE value already present | catch `DUP_VAL_ON_INDEX` in PL/SQL; check source data / sequence out-of-sync (e.g., after data load, `ALTER SEQUENCE ... RESTART`) |
| **ORA-01400** cannot insert NULL into column | missing NOT NULL value | default/nvl the value; investigate upstream nullable input |
| **ORA-00904** invalid identifier (table/col mismatch) | typo'd or nonexistent column/alias, or a keyword used as alias | check DESC/table, quotes with `"` preserve case |
| **ORA-01722** INVALID NUMBER | string→number conversion failed (e.g., `'10A'`, `'1,234'` w/ comma, blank `''`, or a char column compared to number) — "dreaded" | locate rogue row (`WHERE NOT REGEXP_LIKE(col,'^[0-9]+(\.[0-9]+)?$')`); use `TO_NUMBER(... DEFAULT NULL ON CONVERSION ERROR)` (12.2+), fix data, use binds |
| **ORA-04091** mutating table | row-level trigger queried/modifies the table being changed | move logic to AFTER STATEMENT trigger, or recompute in a package w/ collections, or re-design |
| **ORA-00942** table or view does not exist | typo, missing synonym, **wrong schema / no SELECT grant** | qualify owner, create synonym, grant; don't forget views may need direct grants of base tables |
| **ORA-00054** resource busy & acquire with NOWAIT / timeout expired | tried DDL/`FOR UPDATE` on object with active lock | retry, find blocker (`V$LOCK/V$SESSION`/`DBA_BLOCKERS`), shorten txn, index children to reduce lock scope |
| **ORA-01555** snapshot too old | long-running query's read-consistent image aged out of UNDO (heavy DML concurrent for long cursor) | bigger UNDO tablespace / longer `UNDO_RETENTION`, commit less often inside loops, use DBMS_STATS, tune long transaction |
| **ORA-01031** insufficient privileges | missing GRANT on a stored-proc-invoked object | grant direct, not via role (definer's rights problems) |
| **ORA-06502** PL/SQL: numeric or value error | overflow / truncation on INTO | variable-type/precision, `%TYPE` |
| **ORA-24381** (FORALL with SAVE EXCEPTIONS) | at least one row failed in bulk DML | inspect `SQL%BULK_EXCEPTIONS` |

**Slow query triage order:** (1) capture plan with `EXPLAIN PLAN`/`DISPLAY_CURSOR`; look for FTS on huge tables / wrong join method / Cardinality mismatch with rows; (2) check missing index from a predicate mismatch, **function-wrapped indexed column**, leading wildcard, bad stats; (3) `SELECT *` pulling too many cols → cover-index fails; (4) nested loops w/ huge card → fix join method; (5) check `V$SQL`/`V$SESSION_WAIT` for waits (`db file scattered/sequential read` = IO-bound, `enq: TX` = lock waits, `log file sync` = commit storm).

## C25. Data dictionary views (USER_/ALL_/DBA_) & V$ brief
| Prefix | Scope |
|---|---|
| `USER_TABLES` / `USER_INDEXES` / `USER_TAB_COLUMNS` / `USER_SOURCE` / `USER_ERRORS` / `USER_CONSTRAINTS` | objects **you own** |
| `ALL_*` (e.g., `ALL_TAB_COLUMNS`, `ALL_SOURCE`) | objects you can **access** (yours + granted) |
| `DBA_*` (like `DBA_SOURCE`, `DBA_USERS`) | DBA-privileged — **whole** DB |
| `V$SQL`, `V$SESSION`, `V$LOCK`, `V$SESSION_WAIT`, `V$DATABASE`, `V$PROCESS` | in-memory performance/instance info |
```sql
-- check a table's definition from user's schema:
SELECT column_name, data_type, nullable FROM user_tab_columns WHERE table_name='ACCOUNTS' ORDER BY column_id;
-- confirm a proc compiled: SELECT * FROM user_errors WHERE name='PKG_ACCOUNTS';
-- find slow SQL: SELECT * FROM v$sql WHERE rows_processed/elapsed_time ... ORDER BY buffer_gets DESC;
```

---

# Rapid Revision Cheat Sheet (golden bullets)

1. **Rownum trap**: ROWNUM assigned **before ORDER BY** — top-N = subquery sort then `ROWNUM<=n`; `ROWNUM > 1` always false; use `FETCH FIRST` on 12c+.
2. **TRUNCATE** = DDL, no WHERE, no rollback, no triggers; **DELETE** = DML row-wise rollback-able; **DROP** kills structure + indexes + grants.
3. **NULL**: `NULL = NULL` is UNKNOWN; only `IS NULL` works; `NOT IN` with NULL subquery result returns nothing — prefer NOT EXISTS; `NVL / COALESCE`, and Oracle empty string `''` **is** NULL.
4. **JOIN order**: predicates on right table must go in the **ON** clause of a LEFT JOIN or you degrade to INNER JOIN; `LEFT JOIN ... WHERE right IS NULL` = anti-join.
5. `COUNT(*)` = rows; `COUNT(col)` = non-null rows; `COUNT(1)` ≡ `COUNT(*)` — no perf difference.
6. **Execution order**: FROM → WHERE → GROUP BY → HAVING → SELECT → ORDER BY → FETCH — hence WHERE can't use aggregates but HAVING can.
7. **Window trio**: `ROW_NUMBER` = 1/row arbitrary; `RANK` = ties share, gaps; `DENSE_RANK` = ties share, no gaps; use PARTITION BY for per-group and ORDER BY inside the OVER.
8. **Nth highest salary** decode into 3 ways: correlated maximum, DENSE_RANK, OFFSET/FETCH.
9. **LISTAGG**(Oracle) / `GROUP_CONCAT`(MySQL) / `STRING_AGG`(PG) — LISTAGG errors if result > 4000 chars → `ON OVERFLOW TRUNCATE`.
10. **Composite index headers**: left-prefix rule; equalities first, range columns last; function-wrapped columns pinned a function-based index; leading `%` wildcard kills B-tree.
11. **MV** stores data (REFRESH FAST / ON COMMIT / interval) vs **View** stores query; updatable only with base-table mapping or `INSTEAD OF` triggers; key-preserved joins only.
12. **PL/SQL**: `%TYPE/%ROWTYPE` everywhere; BULK COLLECT + FORALL keeps C→SQL context switches to ~1; cursor-FOR loop never leaves cursors open.
13. **Exceptions**: `WHEN OTHERS` **must re-raise** (`RAISE;`) unless truly swallowed — "WHEN OTHERS THEN NULL" is a data-loss bug; `RAISE_APPLICATION_ERROR(-20000..-20999, msg)` for user-meaningful errors; `DBMS_UTILITY.FORMAT_ERROR_BACKTRACE` for debug trace.
14. **Triggers**: no COMMIT (ORA-04092); `:NEW/:OLD` only for row triggers, `:NEW` read-only in AFTER triggers; cascading anti-pattern; `AUTONOMOUS_TRANSACTION` only for logging/audit.
15. **Package = PL/SQL best practice** (overload + encapsulate + session state + fewer dependency recompiles + 1 grant), ref cursor `OUT SYS_REFCURSOR` to give callers live result sets.
16. **ORA roster**: 00001 dup key · 00904 bad ident · 01722 invalid number · 04091 mutating · 00942 missing obj · 00054 locked · 01555 snapshot · 01031 no role privilege inside proc.
17. TRIAGE slow query: plan → joins/perf mismatch → missing/function-wrapped index → stats → wait events (`db file scattered read` IO, `enq: TX` lock, `log file sync` commit).

---

# Likeliest 10 questions for this banking app-support role (ranked)

1. **DELETE vs TRUNCATE vs DROP** — table. *(near-certain, opening question)*
2. **Write the 2nd / Nth highest salary** — (correlated / DENSE_RANK / OFFSET-FETCH). *(de-facto opener for any SQL JD)*
3. **WHERE vs HAVING + execution order** of a SELECT. *(classic, followed by a GROUP BY query)*
4. **ROWNUM quirks + top-N pre-12c** vs `FETCH FIRST`. *(shows you actually know Oracle)*
5. **How would you find & delete duplicate rows keeping one?** (ROWID method + cleanup vs generic ROW_NUMBER).
6. **Cursor basics + BULK COLLECT / FORALL** — "your proc is slow, process 10M rows — what would you change?" *(PL/SQL JD must)*
7. **Procedure vs function (IN/OUT/RETURN) + WHEN OTHERS / RAISE_APPLICATION_ERROR / exception propagation.**
8. **Triggers — BEFORE/AFTER ROW vs STATEMENT, :NEW/:OLD, COMMIT inside trigger?** *(PL/SQL JD staple; += ORA-04091 mutating table)*
9. **Last transaction per account / running balance** — window fn trio (row_number/rank/dense_rank). *(banking-flavoured, JD sets up "no-subquery" interview)*
10. **Debug a slow query / read an explain plan** + name ORA-00001/01722/00904/00942 — what they mean & quick fix. *(directly matches JD "database development and debugging")*
