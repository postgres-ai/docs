---
title: "#PostgresMarathon 2-009: Prepared statements and partitioned table lock explosion, part 1"
date: 2025-10-28 12:00:00
authors: nik
tags: [Postgres insights, PostgresMarathon, internals, locks, lockmanager, prepared statements, partitioning]
description: "How PostgreSQL prepared statements cause a lock explosion on partitioned tables once generic plans replace custom plans, tested on Postgres 18."
---

In [#PostgresMarathon 2-008](https://postgres.ai/blog/20251014-postgres-marathon-2-008), we saw that reusing a cached generic plan on an unpartitioned table reduces relation locks: while `GetCachedPlan()` still revalidates the query (`AcquirePlannerLocks()`), reusing the cached plan skips the optimizer's `index_open()` pass that otherwise opens and locks every candidate index (`plancat.c:230-256`). Starting with execution 7 on our sequential-scan test, relation locks dropped from 6 (table + 5 indexes) to 1 (table only) -- which can help reduce `LWLock:LockManager` contention under concurrency (measure wait events separately to quantify contention impact).

There we tested only a simple, unpartitioned table. What happens if the table is partitioned?

<!--truncate-->

<aside className="article-corrections" aria-label="Article corrections">

<details>
<summary>3 corrections made on <time dateTime="2026-12-08">2026-12-08</time></summary>

<p className="article-corrections-topic">Cached-plan partition locks happen in CheckCachedPlan(), before InitPlan()</p>

<div className="article-corrections-pair">
<div className="article-corrections-removed">

**− Removed**

The executor acquires locks on all partitions in `InitPlan()` before runtime pruning occurs in `ExecInitAppend()`.

</div>
<div className="article-corrections-added">

**+ Added**

`CheckCachedPlan()` calls `AcquireExecutorLocks()` (`plancache.c:969, 1912-1927`) to lock the parent and all 12 partitions in the cached range table before executor startup; `InitPlan()` then runs `ExecDoInitialPruning()` (`execMain.c:871`), and `ExecInitAppend()` consumes that saved result (`execPartition.c:1908`).

</div>
</div>

<p className="article-corrections-topic">Populating tables can change scan plans, generic-plan selection, and index locks</p>

<div className="article-corrections-pair">
<div className="article-corrections-removed">

**− Removed**

the presence or absence of data doesn't affect what gets locked.

</div>
<div className="article-corrections-added">

**+ Added**

Table size changes scan costs (`costsize.c:323`), which can change scan choice (`Seq Scan` vs. `Index Scan`) and whether `auto` accepts or rejects the generic plan (`plancache.c:1201-1204`); executing an `Index Scan` (unlike plain `EXPLAIN`) also opens and locks the scanned index (`nodeIndexscan.c:973-978`).

</div>
</div>

<p className="article-corrections-topic">Generic reuse still runs AcquirePlannerLocks() for query revalidation</p>

<div className="article-corrections-pair">
<div className="article-corrections-removed">

**− Removed**

switching from planner locks (which lock everything) to executor locks (which lock only what's actually used)

</div>
<div className="article-corrections-added">

**+ Added**

Clarified that `GetCachedPlan()` still calls `RevalidateCachedQuery()` / `AcquirePlannerLocks()` on generic-plan reuse, while skipping the optimizer's `index_open()` pass (`plancat.c:230-256`) that locks all candidate indexes during fresh planning.

</div>
</div>

Verified against PostgreSQL 18.0 source ([`plancache.c`](https://github.com/postgres/postgres/blob/REL_18_0/src/backend/utils/cache/plancache.c#L969), [`execMain.c`](https://github.com/postgres/postgres/blob/REL_18_0/src/backend/executor/execMain.c#L871), [`execPartition.c`](https://github.com/postgres/postgres/blob/REL_18_0/src/backend/executor/execPartition.c#L1908), [`plancat.c`](https://github.com/postgres/postgres/blob/REL_18_0/src/backend/optimizer/util/plancat.c#L230-L256), [`nodeIndexscan.c`](https://github.com/postgres/postgres/blob/REL_18_0/src/backend/executor/nodeIndexscan.c#L973-L978)) and [pgTrue audit report](https://pgtrue.postgres.ai/shared/brief/01a253d2-7a6e-7bc3-a54a-8cee3f78f589).

</details>
</aside>

The following was tested on Postgres 18.0 with default settings:
- `enable_partition_pruning = on`
- `plan_cache_mode = auto`

Postgres behavior in this field might change in the future — there are WIP patches optimizing performance.

Let's create a simple partitioned table with multiple partitions:

```sql
create table events (
  event_id bigint,
  event_time timestamptz,
  event_data text
) partition by range (event_time);

-- Create 12 monthly partitions
do $$
declare
  i int;
  start_date date;
  end_date date;
begin
  for i in 0..11 loop
    start_date := '2024-01-01'::date + make_interval(months => i);
    end_date := start_date + interval '1 month';
    
    execute format(
      'create table events_%s partition of events for values from (%L) to (%L)',
      to_char(start_date, 'YYYY_MM'),
      start_date,
      end_date
    );
  end loop;
end $$;
```

Result:
```
test=# \d+ events
                                              Partitioned table "public.events"
   Column   |           Type           | Collation | Nullable | Default | Storage  | Compression | Stats target | Description
------------+--------------------------+-----------+----------+---------+----------+-------------+--------------+-------------
 event_id   | bigint                   |           |          |         | plain    |             |              |
 event_time | timestamp with time zone |           |          |         | plain    |             |              |
 event_data | text                     |           |          |         | extended |             |              |
Partition key: RANGE (event_time)
Partitions: events_2024_01 FOR VALUES FROM ('2024-01-01 00:00:00+00') TO ('2024-02-01 00:00:00+00'),
            events_2024_02 FOR VALUES FROM ('2024-02-01 00:00:00+00') TO ('2024-03-01 00:00:00+00'),
            events_2024_03 FOR VALUES FROM ('2024-03-01 00:00:00+00') TO ('2024-04-01 00:00:00+00'),
            events_2024_04 FOR VALUES FROM ('2024-04-01 00:00:00+00') TO ('2024-05-01 00:00:00+00'),
            events_2024_05 FOR VALUES FROM ('2024-05-01 00:00:00+00') TO ('2024-06-01 00:00:00+00'),
            events_2024_06 FOR VALUES FROM ('2024-06-01 00:00:00+00') TO ('2024-07-01 00:00:00+00'),
            events_2024_07 FOR VALUES FROM ('2024-07-01 00:00:00+00') TO ('2024-08-01 00:00:00+00'),
            events_2024_08 FOR VALUES FROM ('2024-08-01 00:00:00+00') TO ('2024-09-01 00:00:00+00'),
            events_2024_09 FOR VALUES FROM ('2024-09-01 00:00:00+00') TO ('2024-10-01 00:00:00+00'),
            events_2024_10 FOR VALUES FROM ('2024-10-01 00:00:00+00') TO ('2024-11-01 00:00:00+00'),
            events_2024_11 FOR VALUES FROM ('2024-11-01 00:00:00+00') TO ('2024-12-01 00:00:00+00'),
            events_2024_12 FOR VALUES FROM ('2024-12-01 00:00:00+00') TO ('2025-01-01 00:00:00+00')
```

Now let's add a few indexes to each partition and collect stats + build visibility maps (without any data, but it's OK for our purposes):

```sql
create index on events (event_id);
create index on events (event_time);
create index on events (event_data);

vacuum analyze events;
```

With 12 partitions and 3 indexes each, we have:
- 1 parent table and its 3 indexes
- 12 partition tables
- 36 partition indexes (12 partitions × 3 indexes)

Total: **52 relations** that could potentially be locked.

Before we begin, let's verify our environment:

```sql
show plan_cache_mode;
```

Should return `auto` (the default). This is critical because we want to observe the natural transition from custom plans (executions 1-5) to generic plans (execution 6+).

Note: We're starting with empty tables to keep this first demonstration minimal and force sequential scans under plain `EXPLAIN`. Keep in mind that table size **does** affect what gets locked in real workloads: populated partitions change scan costs (`costsize.c:323`), which can switch the plan to an `Index Scan` and cause `plan_cache_mode = auto` to reject the generic plan (we test populated tables in Part 3); moreover, actually running `EXECUTE` on an `Index Scan` (unlike plain `EXPLAIN`, which sets `EXEC_FLAG_EXPLAIN_ONLY`) also opens and locks the scanned index (`nodeIndexscan.c:973-978`). Use representative partition sizes and actual `EXECUTE` when measuring production locks.

Let's prepare a simple query that targets a single month:

```sql
prepare get_events (timestamptz) as
select event_id, event_data
from events
where event_time = $1;
```

Note: This query (`event_time = $1` for a specific instant) isn't realistic — real systems use ranges. But it's perfect for studying lock behavior because:
- It triggers partition pruning reliably
- Empty tables mean the planner chooses SeqScan, avoiding index-lock complexity
- We can focus purely on the lock manager behavior without query execution noise

Now, similar to what we did in 2-008, let's execute this prepared statement multiple times and check locks:

```sql
-- Run this snippet 10 times
begin;
explain (verbose) execute get_events('2024-06-15');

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
where name = 'get_events';

rollback;
```

Here's what happens (your results may vary based on your PostgreSQL version and configuration):

**Executions 1-5 (custom plans):**
```
                                     QUERY PLAN
------------------------------------------------------------------------------------
 Seq Scan on public.events_2024_06 events  (cost=0.00..0.00 rows=1 width=40)
   Output: events.event_id, events.event_data
   Filter: (events.event_time = '2024-06-15 00:00:00+00'::timestamp with time zone)
 Query Identifier: 7956826248783165125

 lock_count |                                                                                relations_locked
------------+---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------
          8 | {events,events_2024_06,events_event_id_idx,events_2024_06_event_id_idx,events_event_time_idx,events_2024_06_event_time_idx,events_event_data_idx,events_2024_06_event_data_idx}
(1 row)

 generic_plans | custom_plans
---------------+--------------
             0 |            1
```

Planning-time partition pruning successfully identifies that we only need partition `events_2024_06`. And we still lock the parent table and all its indexes, plus the specific partition and its indexes. **8 relation-level locks total** (parent table + 3 parent indexes + partition + 3 partition indexes).

**Execution 6 (building generic plan):**
```
 lock_count | relations_locked
------------+------------------
         52 | {events,events_event_id_idx,events_event_time_idx,events_event_data_idx,
               events_2024_01,events_2024_01_event_id_idx,events_2024_01_event_time_idx,events_2024_01_event_data_idx,
               events_2024_02,...[all 52 relations]...}
```

**BOOM**

All 52 relations locked. We went from 8 relation-level locks to 52 relation-level locks. Imagine what happens if we have 1000 partitions...

**Execution 7+ (using cached generic plan with runtime pruning):**

Now something interesting happens — the locks drop dramatically:

```
                                     QUERY PLAN
-------------------------------------------------------------------------------------
 Append  (cost=0.00..0.06 rows=12 width=40)
   Subplans Removed: 11
   ->  Seq Scan on public.events_2024_06 events_1  (cost=0.00..0.00 rows=1 width=40)
         Output: events_1.event_id, events_1.event_data
         Filter: (events_1.event_time = $1)
 Query Identifier: 7956826248783165125

 lock_count |                                                                                       relations_locked
------------+----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------
         13 | {events,events_2024_01,events_2024_02,events_2024_03,events_2024_04,events_2024_05,events_2024_06,events_2024_07,events_2024_08,events_2024_09,events_2024_10,events_2024_11,events_2024_12}

 generic_plans | custom_plans
---------------+--------------
             2 |            5
```

**13 relation-level locks** — better than 52, but still problematic. Runtime partition pruning is working ("Subplans Removed: 11"), and we're locking **ALL 12 partitions** even though we only scan one.

Why 13 relation-level locks instead of just 2 (parent + the one partition we need)?

`CheckCachedPlan()` calls `AcquireExecutorLocks()` (`plancache.c:969, 1912-1927`) to lock every table in the cached plan's range table -- the parent plus all 12 partitions -- **before** executor startup. `InitPlan()` then runs `ExecDoInitialPruning()` (`execMain.c:871`), and `ExecInitAppend()` consumes that saved pruning result (`execPartition.c:1908`). (Even the PostgreSQL 18.0 manual understates this by saying cached plans lock only surviving partitions.) Lock acquisition happens too early in the pipeline, before initial pruning runs.

Enough for today, we'll continue tomorrow.

[![pgTrue fact-check](https://pgtrue.postgres.ai/badge/01a253d2-7a6e-7bc3-a54a-8cee3f78f589/radar.svg?v=13)](https://pgtrue.postgres.ai/shared/brief/01a253d2-7a6e-7bc3-a54a-8cee3f78f589)
