---
title: "#PostgresMarathon 2-011: Prepared statements and partitioned tables — the paradox, part 3"
date: 2025-10-30 23:59:59
authors: nik
tags: [Postgres insights, PostgresMarathon, internals, locks, lockmanager, prepared statements, partitioning]
description: "Benchmarks of plan_cache_mode settings (auto, force_custom_plan, force_generic_plan) on partitioned tables in PostgreSQL 18 to avoid lock explosions."
---

In [#PostgresMarathon 2-009](https://postgres.ai/blog/20251028-postgres-marathon-2-009) and [#PostgresMarathon 2-010](https://postgres.ai/blog/20251029-postgres-marathon-2-010), we explored why execution 6 causes a lock explosion when building a generic plan for partitioned tables — the planner must lock all 52 relations because it can't prune without parameter values.

Today we'll test what actually happens with different `plan_cache_mode` settings.

<!--truncate-->

<aside className="article-corrections" aria-label="Article corrections">

<details>
<summary>9 corrections made on <time dateTime="2026-12-08">2026-12-08</time></summary>

<p className="article-corrections-topic">PostgreSQL 18 defaults to 64 fast-path slots (4 groups of 16)</p>

<div className="article-corrections-pair">
<div className="article-corrections-removed">

**− Removed**

only the first 16 locks can use the fastpath

</div>
<div className="article-corrections-added">

**+ Added**

PostgreSQL 17 and earlier had 16 fast-path slots per backend; PostgreSQL 18 defaults to 64 slots (`max_locks_per_transaction = 64`, 4 groups of 16), where a single group overflows at 17 relations hashing to it while other groups can still accept fast-path locks.

</div>
</div>

<p className="article-corrections-topic">Execution 1 does not call AcquireExecutorLocks()</p>

<div className="article-corrections-pair">
<div className="article-corrections-removed">

**− Removed**

Execution 1 has two phases ... Then during the execution phase, `AcquireExecutorLocks()` locks only the parent and all partitions (13 locks), not the indexes.

</div>
<div className="article-corrections-added">

**+ Added**

On execution 1, `CheckCachedPlan()` returns `false` before `AcquireExecutorLocks()` (`plancache.c:942-944`), and `BuildCachedPlan()` acquires all 52 locks (13 tables + 39 indexes, held until transaction end). `AcquireExecutorLocks()` runs on execution 2+ when validating the cached generic plan.

</div>
</div>

<p className="article-corrections-topic">pg_prepared_statements exposes statement, not query</p>

<div className="article-corrections-pair">
<div className="article-corrections-removed">

**− Removed**

`select name, query, generic_plans, custom_plans from pg_prepared_statements where query ~ 'your_partitioned_table';`

</div>
<div className="article-corrections-added">

**+ Added**

Replaced `query` with `statement` (the actual column name in `pg_prepared_statements`) and noted that the view inspects statements prepared in the current session.

</div>
</div>

<p className="article-corrections-topic">Actual EXECUTE locks the surviving index (14 locks, not 13)</p>

<div className="article-corrections-pair">
<div className="article-corrections-removed">

**− Removed**

no index locks are acquired during execution

</div>
<div className="article-corrections-added">

**+ Added**

Plain `EXPLAIN` (`EXEC_FLAG_EXPLAIN_ONLY`) skips `index_open()` in `ExecInitIndexScan()` and shows 13 table locks; actual `EXECUTE` / `EXPLAIN ANALYZE` also opens and locks the surviving partition's scanned index (`nodeIndexscan.c:973-978`), giving 14 locks.

</div>
</div>

<p className="article-corrections-topic">Empty-table test first selected the generic plan on call 6</p>

<div className="article-corrections-pair">
<div className="article-corrections-removed">

**− Removed**

Postgres switched to generic plans after execution 6

</div>
<div className="article-corrections-added">

**+ Added**

Clarified that on empty tables, call 6 built and selected the generic plan (`generic_plans = 1`), and call 7 was the first cached reuse (`generic_plans = 2`).

</div>
</div>

<p className="article-corrections-topic">Single-backend lock counts do not prove increased contention</p>

<div className="article-corrections-pair">
<div className="article-corrections-removed">

**− Removed**

The optimization we came for actually increases lock contention.

</div>
<div className="article-corrections-added">

**+ Added**

Clarified that cached generic plans increase relation locks per execution (which can increase `LWLock:LockManager` contention under concurrency once fast-path slots overflow); measure waits and end-to-end latency under concurrency before changing `plan_cache_mode`.

</div>
</div>

<p className="article-corrections-topic">Future lock count with pre-validation pruning</p>

<div className="article-corrections-pair">
<div className="article-corrections-removed">

**− Removed**

generic plan execution 2+ would acquire only 8 locks (parent + 1 partition + indexes)

</div>
<div className="article-corrections-added">

**+ Added**

Pre-validation pruning locks only the parent and surviving partition(s) during validation (plus scanned index(es) during execution), avoiding O(n) partition locks; measure actual cache-hit locks on the release that ships the change.

</div>
</div>

<p className="article-corrections-topic">Illustrative plan snippets vs. full Append cost</p>

<div className="article-corrections-pair">
<div className="article-corrections-removed">

**− Removed**

`Append (cost=0.00..8.50 rows=12 width=38)` and `52 locks (parent + 12 partitions + 36 indexes)`

</div>
<div className="article-corrections-added">

**+ Added**

Marked the plan excerpts as illustrative shapes (a real 12-partition `Append` sums all 12 child scan costs, exceeding 8.50 at default page costs) and corrected the 52-lock breakdown to `13 tables + 39 indexes` (`3 parent + 36 partition`).

</div>
</div>

<p className="article-corrections-topic">Locking vs. planning overhead trade-off requires benchmarking</p>

<div className="article-corrections-pair">
<div className="article-corrections-removed">

**− Removed**

The O(n) locking overhead typically dominates the planning cost, especially with many partitions.

</div>
<div className="article-corrections-added">

**+ Added**

With many partitions, O(n) validation locking can outweigh re-planning, but because our probe only counted locks, benchmark end-to-end latency and `LWLock:LockManager` waits for `force_custom_plan` vs. `force_generic_plan` on your real query and partition count.

</div>
</div>

Verified against PostgreSQL 18.0 source ([`plancache.c`](https://github.com/postgres/postgres/blob/REL_18_0/src/backend/utils/cache/plancache.c#L942-L969), [`nodeIndexscan.c`](https://github.com/postgres/postgres/blob/REL_18_0/src/backend/executor/nodeIndexscan.c#L973-L978), [`pg_proc.dat`](https://github.com/postgres/postgres/blob/REL_18_0/src/include/catalog/pg_proc.dat#L8491), [`lock.c`](https://github.com/postgres/postgres/blob/REL_18_0/src/backend/storage/lmgr/lock.c#L986-L987), [`postinit.c`](https://github.com/postgres/postgres/blob/REL_18_0/src/backend/utils/init/postinit.c#L592-L596)) and [pgTrue audit report](https://pgtrue.postgres.ai/shared/brief/01a253e4-6324-7441-8aff-6ab60f223512).

</details>
</aside>

Let's test empirically on Postgres 18 with the 12-partition table from the previous posts. This time, we'll insert 1M rows into each partition to get realistic query plans with index scans:

```sql
-- Insert 1M rows into each partition
do $$
declare
  i int;
  start_date date;
  partition_name text;
begin
  for i in 0..11 loop
    start_date := '2024-01-01'::date + make_interval(months => i);
    partition_name := 'events_' || to_char(start_date, 'YYYY_MM');

    execute format(
      'insert into %I (event_id, event_time, event_data)
       select s, %L::timestamptz + (s * interval ''1 second''), ''data_'' || s
       from generate_series(1, 1000000) s',
      partition_name, start_date
    );
  end loop;
end $$;

vacuum analyze events;
```

Now let's see what different `plan_cache_mode` settings do.

Test 1: auto mode

As we already saw, with the default `auto` mode setting, Postgres decides whether to use custom or generic plans based on cost comparison. On the first 5 runs it uses custom plans; on the 6th call it builds the generic plan (causing the "lock explosion" we already studied) and evaluates its cost -- if accepted, call 6 itself uses the generic plan (`generic_plans = 1`), and call 7 onward reuses the cached generic plan without replanning.

But that was on empty tables. Here things will be different, because we have data. Let's see.

As before, prepare a statement and execute it multiple times, observing the number of relation-level locks and plan type counters:

```sql
prepare test (timestamptz) as
select event_id, event_data from events where event_time = $1;

-- Run this snippet to test each execution
begin;
explain (verbose) execute test(timestamptz '2024-06-06 00:00:00+00');

select
  count(*) as lock_count,
  array_agg(
    distinct relation::regclass
    order by relation::regclass
  ) filter (where relation is not null) as relations_locked
from pg_locks
where
  pid = pg_backend_pid()
  and relation::regclass::text ~ 'events';

select
  generic_plans,
  custom_plans
from pg_prepared_statements
where name = 'test';

rollback;
```

After running this 10 times:

Result:
```
generic_plans | custom_plans
--------------+-------------
            0 |           10
```

With empty tables (as in part 1), Postgres built and selected the generic plan on execution 6 (`generic_plans = 1`) and began reusing the cached plan on execution 7 (`generic_plans = 2`) because the cost was acceptable. With data and index scans, the generic plan cost is too high due to summing all 12 partition paths, so Postgres rejects it on execution 6 and continues using custom plans indefinitely. Lock behavior: 8 locks on executions 1-5 and 7+ (parent table + 1 partition + their 6 indexes), and 52 locks on execution 6 when building the generic plan for cost evaluation (even though it's ultimately rejected).

Note: Our example uses only 12 partitions. With 365 daily partitions (1 year) or 1000+ partitions, the lock explosion becomes severe: 1000 partitions with 3 indexes each = 4000+ locks during generic plan building, with most of these locks acquired with `fastpath = false`. As explained in [#PostgresMarathon 2-004](https://postgres.ai/blog/20251008-postgres-marathon-2-004), PostgreSQL 17 and earlier have only 16 fast-path relation slots per backend, while PostgreSQL 18 defaults to 64 slots (`max_locks_per_transaction = 64`, arranged as 4 groups of 16 slots -- where a single group overflows once 17 distinct relations hash to it, even if other groups still have space). With thousands of relations locked, locks still spill into the shared lock manager, which can degrade performance under high concurrency (check `max_locks_per_transaction` and `pg_locks.fastpath` on your workload).

Test 2: force_generic_plan

When we force Postgres to use generic plans, the behavior changes dramatically:

```sql
set plan_cache_mode = 'force_generic_plan';

prepare test2 (timestamptz) as
select event_id, event_data from events where event_time = $1;
```

Execution 1 builds and caches the generic plan (illustrative plan shape; full `EXPLAIN (COSTS ON)` sums all 12 child scan costs, which exceeds 8.50 under default page costs):
```
QUERY PLAN (illustrative shape):
  Append
    Subplans Removed: 11
    -> Index Scan using events_2024_06_event_time_idx on events_2024_06
       Index Cond: (event_time = $1)

Locks on exec 1: 52 (parent + 12 partitions + 39 indexes: 3 parent + 36 partition)
generic_plans: 1, custom_plans: 0
```

Because no cached generic plan exists yet on execution 1, `CheckCachedPlan()` returns `false` (`plancache.c:942-944`) without calling `AcquireExecutorLocks()`. Instead, `BuildCachedPlan()` plans against all partitions and opens all 52 relations (13 tables + 39 indexes), whose locks remain held until transaction end (`index_close(..., NoLock)` in `plancat.c:509`).

Execution 2 and beyond reuse the cached generic plan (`CheckCachedPlan()` calls `AcquireExecutorLocks()`):
```
QUERY PLAN (illustrative shape):
  Append
    Subplans Removed: 11
    -> Index Scan using events_2024_06_event_time_idx on events_2024_06
       Index Cond: (event_time = $1)

Locks under plain EXPLAIN: 13 (parent + ALL 12 partitions; EXEC_FLAG_EXPLAIN_ONLY skips index_open)
Locks under actual EXECUTE / EXPLAIN ANALYZE: 14 (13 tables + 1 scanned index: events_2024_06_event_time_idx)
Locked tables: events, events_2024_01, events_2024_02, ..., events_2024_12
generic_plans: 2+, custom_plans: 0
```

Even though runtime pruning eliminates 11 partitions and only `events_2024_06` is scanned, `AcquireExecutorLocks()` locks all 12 partitions plus the parent (13 table locks) because they are all in the cached generic plan's range table. Notice an important detail about `EXPLAIN` vs. real execution: plain `EXPLAIN` (without `ANALYZE`) sets `EXEC_FLAG_EXPLAIN_ONLY`, so `ExecInitIndexScan()` skips `index_open()` (`nodeIndexscan.c:973-978`) and shows 13 locks. When you actually run `EXECUTE` (or `EXPLAIN ANALYZE`), `ExecInitIndexScan()` also opens and locks the surviving partition's scanned index (`events_2024_06_event_time_idx`, retained until transaction end), giving 14 locks -- still far fewer index locks than planning (39), but still O(n) table locks across partitions (with 1000 partitions, you lock 1001 tables + the scanned index on every execution). To measure execution locks accurately, run `EXECUTE` inside a transaction and query `pg_locks` before ending it.

Test 3: force_custom_plan

With `force_custom_plan`, behavior is consistent:

```sql
set plan_cache_mode = 'force_custom_plan';

prepare test3 (timestamptz) as
select event_id, event_data from events where event_time = $1;
```

Every execution produces (illustrative plan shape):
```
QUERY PLAN:
  Index Scan using events_2024_06_event_time_idx on events_2024_06
    Index Cond: (event_time = '2024-06-06 00:00:00+00')

Locks: 8 (parent + 1 partition + their 6 indexes)
generic_plans: 0, custom_plans: 1+
```

Consistent, predictable, efficient -- but requires re-planning every time.

Summary for testing with data (relation locks under plain `EXPLAIN`; add +1 scanned index lock for `EXECUTE` on cached generic plans):

| Setting | Exec 1 | Exec 2-5 | Exec 6 | Exec 7+ | Planning | Notes |
|---------|--------|----------|--------|---------|----------|-------|
| `auto` | 8 locks | 8 locks | 52 locks (eval) | 8 or 13/14 locks* | Every time or 6 | *8 if rejects generic (data), 13 (`EXPLAIN`) / 14 (`EXECUTE`) if accepts (empty) |
| `force_generic_plan` | 52 locks | 13/14 locks | 13/14 locks | 13/14 locks | Once | Lock explosion on exec 1, then O(n) table locks |
| `force_custom_plan` | 8 locks | 8 locks | 8 locks | 8 locks | Every time | Consistent, explicit |

Now here's where it gets weird. Remember why we use prepared statements with generic plans in the first place? From [#PostgresMarathon 2-008](https://postgres.ai/blog/20251014-postgres-marathon-2-008), we learned that prepared statements help reduce `LWLock:LockManager` contention by switching from planner locks to executor locks. And, of course, prepared statements, by design, are aimed to get rid of the planning time, which is supposed to improve overall latencies.

For unpartitioned tables, this works beautifully. Custom plans during executions 1-5 acquire 6 locks (planner locks on all indexes), while generic plans from execution 7 onward acquire only 1 table lock during validation (plus any scanned index during execution). We use this optimization to reduce locking and planning work.

But with partitioned tables, the solution can backfire. Custom plans acquire 8 locks (parent + 1 partition + indexes), which stays constant regardless of partition count. Generic plan building in execution 1 causes a lock explosion of 52 locks, and subsequent executions with the cached generic plan lock all 13 tables (plus the scanned index during `EXECUTE`) every time -- increasing relation locks per execution, which can increase `LWLock:LockManager` contention under concurrency once fast-path slots overflow (verify with wait-event sampling and latency benchmarks under representative concurrency, since our single-backend probe only counted locks).

Isn't it an irony? We use prepared statements to avoid re-planning and reduce relation locking, yet with partitioned tables we sometimes have to disable generic plan caching to avoid O(n) partition locking.

The obvious question arises: doesn't re-planning on every execution have overhead? Yes, and this is the real trade-off. With `force_custom_plan`, you get consistent 8 locks every time and no lock explosion risk, but you pay planning overhead on every execution and lose plan caching benefits. With `force_generic_plan`, you pay planning cost once and cache the result, avoiding re-planning overhead, but execution 1 causes 52 locks (in our simple case, with 12 partitions and 3 indexes per table) and execution 2+ locks all 13 tables (plus the scanned index during `EXECUTE`) with O(n) scaling relative to partition count.

Is planning overhead worse than locking overhead? That depends on your query, partition count, and concurrency. With 12 partitions, planning is fast, whereas with many partitions O(n) validation locking can outweigh re-planning -- but because our probe only counted locks (and did not separate planning time from lock waits), benchmark end-to-end latency and `LWLock:LockManager` waits for `force_custom_plan` vs. `force_generic_plan` on your real query and partition count.

Amit Langote has been working on this problem, with preparatory work in early 2025. The main optimization to move runtime pruning before `AcquireExecutorLocks()` is still work in progress, tracked in the related [CommitFest entry](https://commitfest.postgresql.org/38/3478/). When this lands, cached-plan validation will only lock the parent and the surviving partition(s) (plus the scanned index(es) during execution), avoiding O(n) partition locking and making generic plans viable again for partitioned tables -- measure actual cache-hit locks on the release that ships the change.

There's still a catch: the planner's cost estimation still sees generic plans as expensive, so even with the optimization, `auto` mode may keep choosing custom plans. As Amit notes in [his 2022 blog post](https://amitlan.com/2022/05/16/param-query-partition-woes.html), "Till that's also fixed, users will need to use `plan_cache_mode = force_generic_plan` to have plan caching for partitions." This recommendation applies to future Postgres versions with his locking optimization -- for current versions without it, the situation is different.

Note: Throughout this post, we've been examining SQL-level prepared statements (created with `PREPARE`/`EXECUTE` commands). Most applications use protocol-level prepared statements through drivers (JDBC, psycopg2, etc.). While the underlying behavior should be similar, protocol-level prepared statements warrant dedicated analysis due to driver-specific differences in plan caching control and visibility.

For current Postgres versions (without Amit's optimization), first check what's actually happening (run in the connection that prepared the statements):

```sql
select name, statement, generic_plans, custom_plans
from pg_prepared_statements
where statement ~ 'your_partitioned_table';
```

Then consider these options:

1. If you observe `auto` choosing custom plans (`generic_plans = 0`):
   - Consider `force_custom_plan` to avoid execution 6 lock explosion
   - Accept re-planning overhead as lesser evil than lock contention

2. If planning is very expensive and partitions are few:
   - Consider `force_generic_plan` despite O(n) locking
   - Accept one-time lock explosion and ongoing validation overhead

3. If `LWLock:LockManager` contention isn't critical:
   - Consider not using prepared statements at all
   - Let planning-time pruning minimize locks naturally

The situation will change once Amit's optimization lands in future Postgres versions, where `force_generic_plan` will become more viable (as Amit recommends) because execution 2+ will only lock pruned partitions.

Key takeaways:

- with `auto` mode, Postgres evaluates generic plan cost on execution 6 (causing brief lock explosion — locking all relations: parent table and its indexes + all partitions and their indexes), then decides whether to use generic or custom plans based on cost comparison; in our test with data and index scans, it rejected generic plans and continued with custom plans, while with empty tables and seq scans (as in part 1), it accepted generic plans
- with `force_generic_plan`, execution 1 causes lock explosion (locking all 52 relations -- parent table and its indexes + all partitions and their indexes), and execution 2+ locks all partitions (13 table locks under plain `EXPLAIN`, or 14 locks including the scanned index under `EXECUTE`, scaling O(n) with partition count) even though runtime pruning eliminates most of them
- with `force_custom_plan`, all executions consistently use 8 locks (parent + 1 partition + indexes) with planning-time pruning, but require re-planning every execution
- the decision depends on your specific workload: partition count, planning cost, execution frequency, and measured `LWLock:LockManager` waits and end-to-end latency under concurrency
- Amit Langote's ongoing work will fix the O(n) executor lock acquisition problem, making `force_generic_plan` viable for partitioned tables in future Postgres versions (though lock explosion on execution 1's planning phase will still occur -- locking all relations: parent + all partitions + all indexes)
- these findings apply to SQL-level prepared statements; protocol-level prepared statements likely behave similarly but it is worth studying their behavior separately
- the prepared statement + partitioned table interaction reveals a fundamental paradox in database optimization: a solution optimized for one scenario (unpartitioned tables) can backfire in another (partitioned tables)

Sometimes the best optimization is knowing when not to use an optimization.

[![pgTrue fact-check](https://pgtrue.postgres.ai/badge/01a253e4-6324-7441-8aff-6ab60f223512/radar.svg?v=13)](https://pgtrue.postgres.ai/shared/brief/01a253e4-6324-7441-8aff-6ab60f223512)
