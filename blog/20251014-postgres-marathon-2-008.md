---
title: "#PostgresMarathon 2-008: LWLock:LockManager and prepared statements"
date: 2025-10-14 23:59:59
authors: nik
tags: [Postgres insights, PostgresMarathon, internals, locks, lockmanager, prepared statements]
image: /assets/blog/20251014-postgres-marathon-2-008-cover.jpg
description: "Why parameterized PostgreSQL prepared statements can still lock the table and all its indexes until the 7th execution, when cached generic plan reuse reduces LWLock:LockManager contention."
---

As was discussed in [#PostgresMarathon 2-002](https://postgres.ai/blog/20251005-postgres-marathon-2-002), for a simple `SELECT` from a table, PostgreSQL acquires `AccessShareLock` on the table during parse analysis (including during `PREPARE`, before the first `EXECUTE` even runs) and then opens and locks all of the table's indexes with `AccessShareLock` during planning. A simple demo to remind us (let me be a bit weird here and save some bytes when typing SQL):

```
test=# create table t();
CREATE TABLE
test=# create index on t((1));
CREATE INDEX
test=# create index on t((1));
CREATE INDEX
test=# create index on t((1));
CREATE INDEX
test=# create index on t((1));
CREATE INDEX
test=# create index on t((1));
CREATE INDEX
test=# \d t
                Table "public.t"
 Column | Type | Collation | Nullable | Default
--------+------+-----------+----------+---------
Indexes:
    "t_expr_idx" btree ((1))
    "t_expr_idx1" btree ((1))
    "t_expr_idx2" btree ((1))
    "t_expr_idx3" btree ((1))
    "t_expr_idx4" btree ((1))

test=#
test=# begin; explain select from t;
BEGIN
                     QUERY PLAN
-----------------------------------------------------
 Seq Scan on t  (cost=0.00..39.10 rows=2910 width=0)
(1 row)

test=*# select relation::regclass, mode from pg_locks where pid = pg_backend_pid();
  relation   |      mode
-------------+-----------------
 t_expr_idx2 | AccessShareLock
 pg_locks    | AccessShareLock
 t_expr_idx3 | AccessShareLock
 t_expr_idx4 | AccessShareLock
 t_expr_idx  | AccessShareLock
 t_expr_idx1 | AccessShareLock
 t           | AccessShareLock
             | ExclusiveLock
(8 rows)

test=*#
```

– indeed, all indexes locked.

## Using prepared statements to reduce locking

To mitigate it, we can just use prepared statements. Let's create one:
```sql
prepare test_query (int) as select from t;
```

<!--truncate-->

<aside className="article-corrections" aria-label="Article corrections">
<details>
<summary>4 corrections made on <time dateTime="2026-12-08">2026-12-08</time></summary>

<p className="article-corrections-topic">Table lock begins during parse analysis (PREPARE), before index planning</p>
<div className="article-corrections-pair">
<div className="article-corrections-removed">

**− Removed**

Stated that Postgres locks both the table and all its indexes "at planning time."

</div>
<div className="article-corrections-added">

**+ Added**

Clarified that parse analysis (`parserOpenTable`) acquires `AccessShareLock` on the table during `PREPARE` (before the first `EXECUTE`), and index locks are acquired later during plan construction.

</div>
</div>

<p className="article-corrections-topic">Index locks come from get_relation_info during planning, not AcquirePlannerLocks</p>
<div className="article-corrections-pair">
<div className="article-corrections-removed">

**− Removed**

Attributed the 5 index locks to `AcquirePlannerLocks(plansource->query_list, true)` ("Query tree contains: table + all 5 indexes") and listed `Acquire planner locks (table + 5 indexes)` in the execution 7 walkthrough even though execution 7 holds only 1 lock.

</div>
<div className="article-corrections-added">

**+ Added**

Corrected the trace to match `plancache.c` and `plancat.c`: `AcquirePlannerLocks` locks only the range-table relation `t`; the 5 index locks are acquired inside `BuildCachedPlan` -> `get_relation_info` (`RelationGetIndexList` + `index_open`). On execution 7+, reusing `plansource->gplan` skips `BuildCachedPlan`, so the 5 indexes are never opened or locked.

</div>
</div>

<p className="article-corrections-topic">PlannedStmt range table can lock tables not scanned in EXPLAIN</p>
<div className="article-corrections-pair">
<div className="article-corrections-removed">

**− Removed**

Described `AcquireExecutorLocks` as locking "only what's in the `PlannedStmt` (what's actually used)."

</div>
<div className="article-corrections-added">

**+ Added**

Clarified that `AcquireExecutorLocks` walks `plannedstmt->rtable`: in this sequential-scan example that holds only `t`, though `plannedstmt->rtable` can also retain relations from optimizer-eliminated subqueries for executor permission checks.

</div>
</div>

<p className="article-corrections-topic">Generic-plan reuse threshold depends on parameters and plan cost</p>
<div className="article-corrections-pair">
<div className="article-corrections-removed">

**− Removed**

Concluded generally that prepared statements reduce `LWLock:LockManager` contention "only starting with the 7th execution, not 6th."

</div>
<div className="article-corrections-added">

**+ Added**

Scoped execution 7 to parameterized prepared statements under `plan_cache_mode = auto` when the generic plan wins the cost check: parameterless prepared statements (`boundParams == NULL`) can reuse a cached generic plan starting on execution 2, while parameterized statements can keep choosing custom plans beyond execution 7 if custom plans stay cheaper. Check `generic_plans` and `custom_plans` in `pg_prepared_statements`.

</div>
</div>

Verified against PostgreSQL 18.0 source (`plancache.c`, `plancat.c`, `parse_relation.c`, `prepare.c`, `setrefs.c`, `lock.c`), official documentation (`prepare.sgml`), and the [pgTrue audit](https://pgtrue.postgres.ai/shared/brief/01a25425-8167-7607-9073-30e1d839b4d7).

</details>
</aside>

And then run this snippet 7 times:

```sql
begin;
explain (verbose) execute test_query(1);

select relation::regclass, mode
from pg_locks
where pid = pg_backend_pid() and relation::regclass <> 'pg_locks'::regclass;

rollback;
```

Six (6) times, we'll see that all indexes are locked:

```
  relation   |      mode
-------------+-----------------
 t_expr_idx2 | AccessShareLock
 t_expr_idx3 | AccessShareLock
 t_expr_idx4 | AccessShareLock
 t_expr_idx  | AccessShareLock
 t_expr_idx1 | AccessShareLock
 t           | AccessShareLock
(6 rows)
```

And on the 7th time, we'll see this:

```
 relation |      mode
----------+-----------------
 t        | AccessShareLock
(1 row)
```

– only the table is locked.

## The mystery of the 6th execution

I was surprised to see single lock on the 7th call, not on the 6th. I expected that for the first 5 times, so-called custom plan would be used and all 6 relations (table + 5 its indexes) locked, and on the 6th time, we switch to generic plan and lock only the table itself. 
Why 5 calls? Per [the docs](https://www.postgresql.org/docs/current/sql-prepare.html):

> By default (that is, when `plan_cache_mode` is set to `auto`), the server will automatically choose whether to use a generic or custom plan for a prepared statement that has parameters. The current rule for this is that **the first five executions are done with custom plans** and the average estimated cost of those plans is calculated. Then a generic plan is created and its estimated cost is compared to the average custom-plan cost. Subsequent executions use the generic plan if its cost is not so much higher than the average custom-plan cost as to make repeated replanning seem preferable.

But why do we see, the locking behavior changes only on the 7th call, not 6th?

Checking prepared statements stats:

```
test=# select * from pg_prepared_statements \gx
-[ RECORD 1 ]---+-------------------------------------------
name            | test_query
statement       | prepare test_query (int) as select from t;
prepare_time    | 2025-10-15 02:06:25.570003+00
parameter_types | {integer}
result_types    | {}
from_sql        | t
generic_plans   | 2
custom_plans    | 5
```

-- indeed, we had custom plan used 5 and then it switched to generic plan, using it for 6th and 7th call. But why on the 6th, call we saw all indexes being locked? That's a mystery.

So, why does the 6th execution use generic plan but still locks all indexes?

The answer lies in what happens when PostgreSQL builds a plan versus when it reuses a cached plan in the plan cache:

1. Query revalidation + plan construction: `AcquirePlannerLocks` locks the relations in the rewritten query's range table (`t` here), and then building a plan calls `get_relation_info()`, which enumerates and opens all indexes on `t` with `AccessShareLock`.
2. Reusing a cached generic plan: skips plan construction (and `get_relation_info()`), so none of the 5 indexes are opened; `AcquireExecutorLocks` walks `plannedstmt->rtable` (only `t` in this sequential-scan example, though note `plannedstmt->rtable` can also retain relations from eliminated subqueries for executor permission checks).

Let's look at source code (I use PG18 code here).

## The first five

As already mentioned, for the first 5 executions, it uses custom plans. Looking inside [`GetCachedPlan`](https://github.com/postgres/postgres/blob/a6598aac5295fcb169bd251cbc9fe125fa019a2d/src/backend/utils/cache/plancache.c#L1280), we see the sequence of steps:

1. [Acquire planner locks](https://github.com/postgres/postgres/blob/a6598aac5295fcb169bd251cbc9fe125fa019a2d/src/backend/utils/cache/plancache.c#L726) during `RevalidateCachedQuery`:
    ```c
    AcquirePlannerLocks(plansource->query_list, true);
    ```
    - Walks `parsetree->rtable` and locks the table `t` (1 lock; the range table does not list indexes)
2. [Decide plan type](https://github.com/postgres/postgres/blob/a6598aac5295fcb169bd251cbc9fe125fa019a2d/src/backend/utils/cache/plancache.c#L1186-L1187):
    ```c
    /* Generate custom plans until we have done at least 5 (arbitrary) */
    if (plansource->num_custom_plans < 5)
        return true;  // Use custom plan
    ```
3. [Build custom plan](https://github.com/postgres/postgres/blob/a6598aac5295fcb169bd251cbc9fe125fa019a2d/src/backend/utils/cache/plancache.c#L1356):
    ```c
    plan = BuildCachedPlan(plansource, qlist, boundParams, queryEnv);
                                            // ^^^^^^^^^^^ actual parameter value
    ```
    - Planner builds a plan with the specific parameter value
    - During planning, [`get_relation_info`](https://github.com/postgres/postgres/blob/3d6a828938a5fa0444275d3d2f67b64ec3199eb7/src/backend/optimizer/util/plancat.c#L230-L256) calls `RelationGetIndexList(relation)` and opens all 5 indexes via `index_open(indexoid, lmode)` with `AccessShareLock`
    - Plan is not cached (thrown away after execution)
    - Result: 6 relation locks (`t` + 5 indexes) remain until the end of transaction

## The number six

On the 6th execution, the start is the same as for the first five. It all looks the same, except one thing -- the process of building the cached plan is different.

1. Revalidate query and acquire planner lock on `t` -- the same as before (1 lock)
2. Decide plan type -- now it's [different](https://github.com/postgres/postgres/blob/a6598aac5295fcb169bd251cbc9fe125fa019a2d/src/backend/utils/cache/plancache.c#L1201), for default `plan_cache_mode` (`auto`), the switch to generic plan happens:
    ```c
	/*
	 * Prefer generic plan if it's less expensive than the average custom
	 * plan.  (Because we include a charge for cost of planning in the
	 * custom-plan costs, this means the generic plan only has to be less
	 * expensive than the execution cost plus replan cost of the custom
	 * plans.)
	 *
	 * Note that if generic_cost is -1 (indicating we've not yet determined
	 * the generic plan cost), we'll always prefer generic at this point.
	 */
    if (plansource->generic_cost < avg_custom_cost)
      return false;  // Use generic plan
    ```
    - this time `num_custom_plans = 5`, so threshold reached
    - `generic_cost = -1` (not calculated yet)
    - `-1 < avg_custom_cost` -- this means try generic plan
3. [Check for cached plan](https://github.com/postgres/postgres/blob/a6598aac5295fcb169bd251cbc9fe125fa019a2d/src/backend/utils/cache/plancache.c#L1302)
    ```c
    if (CheckCachedPlan(plansource))  // Returns FALSE - no plan yet
    ```
4. [Build generic plan](https://github.com/postgres/postgres/blob/a6598aac5295fcb169bd251cbc9fe125fa019a2d/src/backend/utils/cache/plancache.c#L1311):
    ```c
    plan = BuildCachedPlan(plansource, qlist, NULL, queryEnv);
                                              // ^^^^ NULL here means 'generic'
    plansource->gplan = plan;  // Cache it
    ```
    - Planner builds the generic plan without parameter values
    - Just like a custom plan build, `get_relation_info()` enumerates and opens all 5 indexes with `AccessShareLock`
    - Creates `PlannedStmt` whose range table has only `t` (seq scan chosen)
    - Plan is cached in `plansource->gplan` for future use
    - Result: still 6 relation locks (`t` + 5 indexes) because planning had to run to build `gplan`

So, here is what I didn't understand properly when I was reading just the docs: **on execution 6, PostgreSQL switches to generic mode, but it still has to build `gplan` for the first time**. Building `gplan` runs `get_relation_info()`, which opens and locks all 5 indexes.

## Finally there – number seven and beyond

Starting with execution 7 and further, `plansource->gplan` is already cached, so PostgreSQL skips `BuildCachedPlan` (and therefore skips `get_relation_info()` and the 5 index opens):

1. Revalidate query: `AcquirePlannerLocks` locks only `t` from `parsetree->rtable` (1 lock -- no index locks)
2. Decide plan type → use generic
3. [Check for cached plan](https://github.com/postgres/postgres/blob/a6598aac5295fcb169bd251cbc9fe125fa019a2d/src/backend/utils/cache/plancache.c#L1302-L1305):
    ```c
    if (CheckCachedPlan(plansource))  // Returns TRUE - plan exists!
    {
        plan = plansource->gplan;  // Use cached plan
    }
    ```
4. Inside `CheckCachedPlan`, executor locks are acquired:
    ```c
    AcquireExecutorLocks(plan->stmt_list, true);
    ```
    - Walks `plannedstmt->rtable` (in this sequential-scan example, only `t`; note that in more complex queries, `plannedstmt->rtable` can still include tables from optimizer-eliminated subqueries for executor permission checks)
    - Since `t` is already locked in this transaction, `LockRelationOid` increments the local lock count without adding new lock entries
    - Result: Only 1 relation lock (`t`)


## What we learned

To summarize what happens in our parameterized `test_query` example:

| Execution | Plan type | What happens                                                      | Locks                 |
|-----------|-----------|-------------------------------------------------------------------|-----------------------|
| 1-5       | Custom    | `BuildCachedPlan` with params (`get_relation_info` opens indexes) | 6 (table + 5 indexes) |
| 6         | Generic   | Build and cache `gplan` (`get_relation_info` still opens indexes) | 6 (table + 5 indexes) |
| 7+        | Generic   | Reuse cached `gplan` (skips planning; locks `plannedstmt->rtable`) | 1 (table only)        |

Prepared statements can dramatically reduce `LWLock:LockManager` contention once PostgreSQL reuses a cached generic plan. In this parameterized example under `plan_cache_mode = auto`, that happens starting on the 7th execution (not the 6th), because execution 6 still runs the planner to build `gplan` and locks all indexes. Keep two broader rules in mind:
- A **parameterless** prepared statement (`boundParams == NULL`) skips custom planning completely and can reuse its cached generic plan starting on execution 2.
- A **parameterized** prepared statement can keep choosing custom plans beyond execution 7 if custom plans remain cheaper than the generic plan, continuing to lock all indexes on each execution.

Always check `generic_plans` and `custom_plans` in `pg_prepared_statements` in the same session before assuming generic-plan reuse has kicked in.

[![pgTrue fact-check](https://pgtrue.postgres.ai/badge/01a25425-8167-7607-9073-30e1d839b4d7/radar.svg?v=13)](https://pgtrue.postgres.ai/shared/brief/01a25425-8167-7607-9073-30e1d839b4d7)