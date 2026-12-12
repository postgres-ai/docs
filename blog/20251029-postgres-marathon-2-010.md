---
title: "#PostgresMarathon 2-010: Prepared statements and partitioned table lock explosion, part 2"
date: 2025-10-29 23:59:59
authors: nik
tags: [Postgres insights, PostgresMarathon, internals, locks, lockmanager, prepared statements, partitioning]
description: "Why PostgreSQL locks every partition at the 6th prepared-statement execution even with runtime partition pruning enabled, and how lock acquisition works."
---

In [#PostgresMarathon 2-009](https://postgres.ai/blog/20251028-postgres-marathon-2-009), we focused on Lock Manager's behavior when dealing with prepared statements and partitioned tables. 

And observed a lock explosion in our simple synthetic example: from 8 locks (custom plans) during first 5 calls, to 52 locks (building generic plan) in the 6th call, to 13 locks (using cached generic plan) in the 7th and subsequent calls. We left with questions:
- this lock explosion at the 6th call – why is it so exactly and can it be avoided?
- why do we lock all 12 partitions even though runtime pruning removes 11 of them?

Let's dig deeper.

<!--truncate-->

<aside className="article-corrections" aria-label="Article corrections">

<details>
<summary>4 corrections made on <time dateTime="2026-12-08">2026-12-08</time></summary>

<p className="article-corrections-topic">Locks acquired by AcquirePlannerLocks()</p>

<div className="article-corrections-pair">
<div className="article-corrections-removed">

**− Removed**

The Query tree (parser output) contains only the parent table reference. Result -- 4 locks acquired (parent table + 3 parent indexes).

</div>
<div className="article-corrections-added">

**+ Added**

At revalidation time, the rewritten query's range table references only the parent table (`events`). Result -- 1 lock acquired on the parent table (`events`). The 3 parent indexes are opened and locked later during planning inside `get_relation_info()`.

</div>
</div>

<p className="article-corrections-topic">Parameter kind and rejection branch in partprune.c</p>

<div className="article-corrections-pair">
<div className="article-corrections-removed">

**− Removed**

`paramids = pull_exec_paramids(expr);` (`$1 detected as PARAM_EXEC`) ... `if (context->target != PARTTARGET_EXEC) return PARTCLAUSE_UNSUPPORTED;`

</div>
<div className="article-corrections-added">

**+ Added**

`PREPARE` parses `$1` as `PARAM_EXTERN` (`parse_param.c:173-174`). Without bound parameters, `$1` is non-`Const`, so `partprune.c:2048-2049` returns `PARTCLAUSE_UNSUPPORTED` when `context->target == PARTTARGET_PLANNER`, before ever reaching `pull_exec_paramids()`.

</div>
</div>

<p className="article-corrections-topic">Which function returns all 12 partitions</p>

<div className="article-corrections-pair">
<div className="article-corrections-removed">

**− Removed**

Result -- `get_matching_partitions()` returns all partitions: `if (pruning_steps == NIL) return bms_add_range(NULL, 0, rel->nparts - 1);`

</div>
<div className="article-corrections-added">

**+ Added**

Result -- `prune_append_rel_partitions()` returns all partitions directly at `partprune.c:811-812`, before `get_matching_partitions()` (line 832) is ever called.

</div>
</div>

<p className="article-corrections-topic">What PlannedStmt.rtable stores (13 tables vs. 52 relations)</p>

<div className="article-corrections-pair">
<div className="article-corrections-removed">

**− Removed**

All 12 partitions and their 36 indexes are opened and added to the `PlannedStmt`'s rtable ... The generic plan is now cached with all 52 relations in its range table.

</div>
<div className="article-corrections-added">

**+ Added**

`PlannedStmt.rtable` holds the 13 table entries (`events` plus 12 partitions), not indexes. The 39 indexes (3 parent + 36 partition) are opened and locked via `get_relation_info()` into each relation's `rel->indexlist`, while chosen index scans store their index OID in `IndexScan.indexid`. All 52 relation locks remain held until transaction end.

</div>
</div>

Verified against PostgreSQL 18.0 source ([`plancache.c`](https://github.com/postgres/postgres/blob/REL_18_0/src/backend/utils/cache/plancache.c#L1978-L1987), [`parse_param.c`](https://github.com/postgres/postgres/blob/REL_18_0/src/backend/parser/parse_param.c#L173-L174), [`partprune.c`](https://github.com/postgres/postgres/blob/REL_18_0/src/backend/partitioning/partprune.c#L804-L832), [`plancat.c`](https://github.com/postgres/postgres/blob/REL_18_0/src/backend/optimizer/util/plancat.c#L230-L256), [`inherit.c`](https://github.com/postgres/postgres/blob/REL_18_0/src/backend/optimizer/util/inherit.c#L494-L510)) and [pgTrue audit report](https://pgtrue.postgres.ai/shared/brief/01a253cb-e5f1-7869-ae64-d0eef42f3f12).

</details>
</aside>

## The 6th call: why 52 locks?

In [#PostgresMarathon 2-008](https://postgres.ai/blog/20251014-postgres-marathon-2-008), we studied the code flow for unpartitioned tables. The same pattern applies here, but with a critical difference: while for the first 5 calls we had very efficient planning-time partition pruning, it is not used during generic plan building in the 6th call.

Let's trace the execution (using PG18 sources; `//` comments are mine):

**Step 1: [Acquire planner locks](https://github.com/postgres/postgres/blob/ef6168bafe9be1a5781b2c471ffa4650f31f9a77/src/backend/utils/cache/plancache.c#L1295)**

[`GetCachedPlan()`](https://github.com/postgres/postgres/blob/ef6168bafe9be1a5781b2c471ffa4650f31f9a77/src/backend/utils/cache/plancache.c#L1280-L1389) starts by revalidating the rewritten query tree (`RevalidateCachedQuery()`), which locks its relations via [`AcquirePlannerLocks()`](https://github.com/postgres/postgres/blob/ef6168bafe9be1a5781b2c471ffa4650f31f9a77/src/backend/utils/cache/plancache.c#L726) and [`ScanQueryForLocks()`](https://github.com/postgres/postgres/blob/ef6168bafe9be1a5781b2c471ffa4650f31f9a77/src/backend/utils/cache/plancache.c#L1978-L1987):

```c
AcquirePlannerLocks(plansource->query_list, true);
```

At revalidation time, the rewritten query's range table references only the parent table (`events`). Result -- 1 lock acquired on the parent table (`events`). The 3 parent indexes are opened and locked later during planning inside [`get_relation_info()`](https://github.com/postgres/postgres/blob/ef6168bafe9be1a5781b2c471ffa4650f31f9a77/src/backend/optimizer/util/plancat.c#L230-L256), and partition tables and their indexes are locked as the planner expands partitions.

**Step 2: [plan type decision](https://github.com/postgres/postgres/blob/ef6168bafe9be1a5781b2c471ffa4650f31f9a77/src/backend/utils/cache/plancache.c#L1298)**

Function [`choose_custom_plan()`](https://github.com/postgres/postgres/blob/ef6168bafe9be1a5781b2c471ffa4650f31f9a77/src/backend/utils/cache/plancache.c#L1158-L1205) decides whether to use custom or generic plan:

```c
if (plansource->num_custom_plans < 5)
    return true;  // NOT taken (num_custom_plans = 5)

if (plansource->generic_cost < avg_custom_cost)
    return false;  // TAKEN (generic_cost = -1, meaning "not yet calculated")
```

Result here: use generic plan.

**Step 3: [build generic plan](https://github.com/postgres/postgres/blob/ef6168bafe9be1a5781b2c471ffa4650f31f9a77/src/backend/utils/cache/plancache.c#L1311)**

Since no cached plan exists yet ([`CheckCachedPlan()`](https://github.com/postgres/postgres/blob/ef6168bafe9be1a5781b2c471ffa4650f31f9a77/src/backend/utils/cache/plancache.c#L943) returns false), we build one:

```c
plan = BuildCachedPlan(plansource, qlist, NULL, queryEnv);
                                          // ^^^^ NULL = no bound parameters
```

**Inside step 3: partition pruning fails**

During planning, [`expand_partitioned_rtentry()`](https://github.com/postgres/postgres/blob/ef6168bafe9be1a5781b2c471ffa4650f31f9a77/src/backend/optimizer/util/inherit.c#L358) calls [`prune_append_rel_partitions()`](https://github.com/postgres/postgres/blob/ef6168bafe9be1a5781b2c471ffa4650f31f9a77/src/backend/partitioning/partprune.c#L804-L812), which calls `gen_partprune_steps()` with `PARTTARGET_PLANNER`. Because `PREPARE` parses `$1` as `PARAM_EXTERN` ([`parse_param.c`](https://github.com/postgres/postgres/blob/ef6168bafe9be1a5781b2c471ffa4650f31f9a77/src/backend/parser/parse_param.c#L173-L174)) and no `boundParams` were passed, `$1` is not folded to a `Const`. Clause matching enters `if (!IsA(expr, Const))` and immediately hits this [critical check](https://github.com/postgres/postgres/blob/ef6168bafe9be1a5781b2c471ffa4650f31f9a77/src/backend/partitioning/partprune.c#L2038-L2049) (before ever reaching `pull_exec_paramids()` for `PARAM_EXEC` parameters):

```c
if (!IsA(expr, Const))
{
    ...
    if (context->target == PARTTARGET_PLANNER)
        return PARTCLAUSE_UNSUPPORTED;  // PRUNING FAILS
}
```

Why pruning fails:
- Our query has `WHERE event_time = $1`
- `PREPARE` represents `$1` as `PARAM_EXTERN`
- No `boundParams` provided (generic plan building), so `$1` remains a non-`Const` expression
- Context is `PARTTARGET_PLANNER` (planner pruning only supports constant comparisons)
- Returns `PARTCLAUSE_UNSUPPORTED` at `partprune.c:2049`, so `gen_partprune_steps()` produces no usable steps

Result -- [`prune_append_rel_partitions()`](https://github.com/postgres/postgres/blob/ef6168bafe9be1a5781b2c471ffa4650f31f9a77/src/backend/partitioning/partprune.c#L810-L812) returns all partitions directly, before `get_matching_partitions()` (line 832) is ever called:

```c
/* If there's nothing usable, return all partitions */
if (pruning_steps == NIL)
    return bms_add_range(NULL, 0, rel->nparts - 1);  // ALL 12 PARTITIONS
```

**Still inside step 3: expand all partitions**

Since pruning failed, the planner opens every partition via `try_table_open()`:

```c
childrel = try_table_open(childOID, lockmode);
```

All 12 partition tables are opened and appended as child range-table entries (`RangeTblEntry`) to `parse->rtable`, alongside the parent table `events` (13 table entries in total). Separately, [`get_relation_info()`](https://github.com/postgres/postgres/blob/ef6168bafe9be1a5781b2c471ffa4650f31f9a77/src/backend/optimizer/util/plancat.c#L230-L256) opens and locks each table's 3 indexes via `index_open()` and records them in that relation's `rel->indexlist` (`plancat.c:524`) -- 3 parent indexes + 36 partition indexes = 39 index locks. Indexes are not stored in `rtable` (chosen index scans store their index OID in `IndexScan.indexid`).

**Back to the top level: [cache the plan](https://github.com/postgres/postgres/blob/ef6168bafe9be1a5781b2c471ffa4650f31f9a77/src/backend/utils/cache/plancache.c#L1315)**

After `BuildCachedPlan()` returns, the plan is cached:

```c
plansource->gplan = plan;  // Cache plan with ALL partitions
```

The cached `PlannedStmt`'s `rtable` holds all 13 table entries (the parent `events` plus all 12 partitions). Meanwhile, all 52 relation locks taken during planning (13 tables + 39 indexes) remain held until transaction end.

To summarize the mechanics of the 6th call:

```
GetCachedPlan()
├─ RevalidateCachedQuery() / AcquirePlannerLocks() → 1 lock (parent table)
├─ choose_custom_plan() → decide generic
└─ BuildCachedPlan()
   └─ pg_plan_queries()
      └─ standard_planner()
         ├─ get_relation_info() for parent → +3 locks (parent indexes)
         └─ expand_inherited_rtentry() / expand_partitioned_rtentry()
            ├─ prune_append_rel_partitions() → pruning fails, returns all 12 partitions
            ├─ try_table_open() for each partition → +12 locks (partition tables)
            └─ get_relation_info() for each partition → +36 locks (partition indexes)
   [returns plan with 13 tables in rtable; 52 relation locks held until txn end]
└─ Cache it → plansource->gplan = plan
```

So, on execution 6, we build a generic plan but cannot prune at planning time without parameter values. The planner must consider all partitions, locking all 52 relations (13 tables + 39 indexes).

To be continued.

Further tool: inspect custom and generic `EXPLAIN (ANALYZE, BUFFERS)` plans locally in your browser with our free [Agentic EXPLAIN Analyzer](/tools/explain).

[![pgTrue fact-check](https://pgtrue.postgres.ai/badge/01a253cb-e5f1-7869-ae64-d0eef42f3f12/radar.svg?v=13)](https://pgtrue.postgres.ai/shared/brief/01a253cb-e5f1-7869-ae64-d0eef42f3f12)
