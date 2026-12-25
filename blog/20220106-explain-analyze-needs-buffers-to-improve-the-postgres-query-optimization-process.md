---
author: "Nikolay Samokhvalov"
authorimg: /assets/images/nik.jpg
date: 2022-01-06 22:51:00
publishDate: 2022-01-06 22:51:00
linktitle: "EXPLAIN (ANALYZE) needs BUFFERS to improve the Postgres query optimization process"
title: "EXPLAIN (ANALYZE) needs BUFFERS to improve the Postgres query optimization process"
weight: 0
image: /assets/thumbnails/20220106-explain-analyze-needs-buffers-to-improve-postgres-query-optimization-process.jpeg
description: "Why EXPLAIN (ANALYZE, BUFFERS) is essential for PostgreSQL query optimization: timing alone hides buffer reads, I/O overhead, and scalability bottlenecks."
tags:
  - Postgres insights
  - SQL optimization
  - EXPLAIN
---

import { BlogFooter } from '@site/src/components/BlogFooter'
import { nik } from '@site/src/config/authors'

<p align="center">
  <br />    
  <small>Jupiter's moon <b>IO</b>. Credit: ALMA (ESO/NAOJ/NRAO), I. de Pater et al.; NRAO/AUI NSF, S. Dagnello; NASA/JPL/Space Science Institute</small>
</p>

SQL query optimization is challenging for those who have just started working with PostgreSQL. There are many objective reasons for this, such as:
- the difficulty of the field of system performance in general,
- lack of good "playground" environments where people can experience how databases work at a larger scale,
- lack of certain capabilities in Postgres observability tools that are still developing (though, at a good pace),
- insufficiency of good educational materials.

All these barriers are reasonable. They limit the number of engineers possessing well-developed Postgres query optimization skills. However, there is a specific *artificial* barrier that is rather influential and which is relatively easy to eliminate.

Here it is: in PostgreSQL 17 and earlier, `EXPLAIN ANALYZE` has the `BUFFERS` option disabled by default (PostgreSQL 18 changed `EXPLAIN ANALYZE` to include `BUFFERS` automatically, though plain planning-only `EXPLAIN` still omits it unless requested). I am sure `BUFFERS` should be used by everyone who does SQL optimization work.
<!--truncate-->

<aside className="article-corrections" aria-label="Article corrections">

<details open>
<summary>Corrections on <time dateTime="2026-12-25">2026-12-25</time>: PostgreSQL version of the examples</summary>

On December 19 we wrote that the example plans came from PostgreSQL 13. That was wrong. The `VACUUM VERBOSE` output in this post has the PostgreSQL 14 wording (`table "t2": found ...`), which PostgreSQL 13 and 15 do not print.

No benchmark was rerun.

</details>

<details>
<summary>Corrections on <time dateTime="2026-12-19">2026-12-19</time>: Historical environment disclosure and reproducible setup</summary>

Added an environment-and-reproducibility section before the SQL examples stating that the January 2022 plans came from PostgreSQL 13 with default 8 KiB blocks on an unrecorded local machine (without archived CPU, RAM, storage, OS, `postgresql.conf`, random seed, or multi-run variance). Added a reproducible setup checklist for PostgreSQL 17, 18, and 19, including `setseed()` and the PostgreSQL 18 `EXPLAIN (ANALYZE, BUFFERS OFF)` note.

No benchmark has been rerun and no new grade is claimed; the live pgTrue report below is unchanged.

</details>

<details>
<summary>Round 2 clarification on <time dateTime="2026-12-12">2026-12-12</time>: Buffer counts are not residency or wait attribution</summary>

Qualified cache/throughput claims, distinct-page measurement, concurrent waits, and PostgreSQL 18 cold-scan read-ahead.

**Measurement scope:** The retained plans and timing ratios are historical teaching examples, not a reproducible performance baseline across machines or releases. The article does not provide all original hardware, exact configuration, cache-state, and repeated-run artifacts. Use them to interpret plan counters; rerun the SQL in a recorded environment and measure waits and concurrency before attributing latency or predicting workload-wide gains.

Earlier “Removed” excerpts below are a historical correction record, not current advice or executable instructions.

</details>
<details>
<summary>7 corrections made on <time dateTime="2026-12-08">2026-12-08</time></summary>

<p className="article-corrections-topic">Tuple size arithmetic before page overhead</p>
<div className="article-corrections-pair">
<div className="article-corrections-removed">

**− Removed**

Calculated two 8-byte columns plus a 24-byte padded tuple header as "36 bytes for each tuple" and "~343 MiB" for 10 million rows.

</div>
<div className="article-corrections-added">

**+ Added**

Corrected the sum to 40 bytes per tuple (`24 + 8 + 8`), or ~381 MiB for 10 million rows before 4-byte line pointers, page headers, and free space.

</div>
</div>

<p className="article-corrections-topic">BUFFERS measures logical block accesses, not physical disk I/O</p>
<div className="article-corrections-pair">
<div className="article-corrections-removed">

**− Removed**

Stated that `BUFFERS` "shows exactly how much IO was done."

</div>
<div className="article-corrections-added">

**+ Added**

Clarified that `BUFFERS` counts logical block accesses (`shared hit` in `shared_buffers`, `shared read` from the OS page cache or storage). Check OS I/O counters or `pg_stat_kcache` to measure physical storage reads.

</div>
</div>

<p className="article-corrections-topic">Similar database sizes and warm clones do not guarantee identical buffer counts</p>
<div className="article-corrections-pair">
<div className="article-corrections-removed">

**− Removed**

Claimed similar-size databases always give similar buffer numbers and warmed-up physical clones give "exactly the same buffer hits if there are no reads."

</div>
<div className="article-corrections-added">

**+ Added**

Clarified that buffer counts also depend on index definitions, bloat, heap ordering (as the `CLUSTER` example shows: 1,003 hits vs. 11 hits for 1,000 rows), synchronized sequential scan start positions, unordered filtered `LIMIT`, and parallel worker count.

</div>
</div>

<p className="article-corrections-topic">Keep checking timing during intermediate trials for CPU-bound work</p>
<div className="article-corrections-pair">
<div className="article-corrections-removed">

**− Removed**

Advised returning to timing numbers "only when starting and finishing the optimization process."

</div>
<div className="article-corrections-added">

**+ Added**

Qualified that advice for I/O- and data-volume-bound work: keep checking elapsed time during intermediate trials when optimizing CPU-bound work (such as in-memory sorts or expressions) where buffer counts stay flat.

</div>
</div>

<p className="article-corrections-topic">Fewer shared hits do not prove fewer shared_buffers slots occupied</p>
<div className="article-corrections-pair">
<div className="article-corrections-removed">

**− Removed**

Stated that lower `BUFFERS` numbers always mean Postgres needs fewer buffers in the buffer pool and leaves more cache space for other queries.

</div>
<div className="article-corrections-added">

**+ Added**

Clarified that `shared_blks_hit` increments on every lookup of a resident page; removing repeated probes of the same page saves CPU and pin work without freeing cache slots. `pg_buffercache` shows residency, not query-owned distinct accesses. Query-specific block identifiers are needed to count distinct accessed pages; measure cache pressure and workload throughput separately.

</div>
</div>

<p className="article-corrections-topic">Handle zero buffer counts in buf2bytes</p>
<div className="article-corrections-pair">
<div className="article-corrections-removed">

**− Removed**

Evaluated `log(1024, buffers::numeric * bs / 1024)` unconditionally in `buf2bytes`, which raised `ERROR: cannot take logarithm of zero` for `buf2bytes(0)`.

</div>
<div className="article-corrections-added">

**+ Added**

Guarded the logarithm with `when buffers > 0`, returned `0 B` for zero buffers, and marked the function `strict`.

</div>
</div>

<p className="article-corrections-topic">PostgreSQL 18 default for EXPLAIN ANALYZE BUFFERS</p>
<div className="article-corrections-pair">
<div className="article-corrections-removed">

**− Removed**

Described `BUFFERS` as still disabled by default in `EXPLAIN ANALYZE` across all versions.

</div>
<div className="article-corrections-added">

**+ Added**

Added a version note: PostgreSQL 18 enables `BUFFERS` by default when `ANALYZE` is specified (`EXPLAIN ANALYZE`). Explicit `BUFFERS` is still needed on PostgreSQL 17 and earlier and for planning-only `EXPLAIN`.

</div>
</div>

Verified against PostgreSQL 13.5 and 18.0 source (`bufmgr.c`, `heapam.c`, `nodeLimit.c`, `numeric.c`, `explain_state.c`), official documentation (`explain.sgml`, `storage.sgml`, `monitoring.sgml`, `release-18.sgml`), and the [pgTrue audit](https://pgtrue.postgres.ai/shared/brief/01a25438-a39f-77f5-9dd4-6759886b8b2a).

</details>
</aside>

## EXPLAIN ANALYZE or EXPLAIN (ANALYZE, BUFFERS)?
The `BUFFERS` option helps us see how much IO work Postgres did when executing each node in the query execution plan. For database systems, which mostly perform IO-intensive operations, dealing with too many data pages (or "buffers", "blocks" – depending on the context) is the most popular reason for poor performance.

Further, we will consider several examples of `EXPLAIN (ANALYZE)` plans and discuss why everyone needs to use the `BUFFERS` option when troubleshooting the performance of a particular query.

### Environment and reproducibility

The `EXPLAIN` plans, `VACUUM VERBOSE` output, and timing ratios below are historical single-machine teaching examples for this January 2022 post, captured on PostgreSQL 14 (default `block_size = 8192`). We know the major version from the `VACUUM VERBOSE` output below: PostgreSQL 13 and 15 use a different wording. The minor version was not recorded. The original host hardware (CPU, RAM, storage, OS), non-default `postgresql.conf` settings (`shared_buffers`, `work_mem`, `max_parallel_workers_per_gather`, `effective_cache_size`, `random_page_cost`), random seed, and repeated-run variance were not recorded at publication time. Treat the exact millisecond timings and speedup ratios (`~150x`, `~4x`, `~700x`) as illustrations of how `BUFFERS` reveals logical I/O work, not as a cross-machine performance baseline.

To reproduce these examples cleanly on PostgreSQL 17, 18, or 19:
- Record host CPU, RAM, storage, OS, `SELECT version();`, and non-default `pg_settings`.
- Run `SELECT setseed(0.5);` before creating `t1` so the random `num` distribution is deterministic.
- Warm up caches and run each query several times to check timing variance.
- On PostgreSQL 18 and 19, `EXPLAIN ANALYZE` enables `BUFFERS` by default, so use `EXPLAIN (ANALYZE, BUFFERS OFF)` to reproduce the no-`BUFFERS` comparison plans. Note also that `pg_current_xact_id()` is the 64-bit equivalent of `txid_current()`, and `VACUUM VERBOSE` output wording differs on PostgreSQL 15 through 19 while the underlying xmin-horizon tuple retention behavior remains the same.

### 1) Seeing the IO work done
Let's consider a simple example – two tables, each has 2 `bigint` columns, `id` (sequential) and `num` (random), with exactly the same content; the second table has an index on `num` while the first one doesn't have it:
```sql
create table t1 as
select id::int8, round(random() * 100000)::int8 as num
from generate_series(1, 10000000) as id;

create table t2 as select * from t1;

alter table t1 add primary key (id);
alter table t2 add primary key (id);

create index i_t2_num on t2 using btree (num);

vacuum analyze t1;
vacuum analyze t2;
```

Result:
```
test=# \d t1
                  Table "nik.t1"
 Column |  Type  | Collation | Nullable | Default
--------+--------+-----------+----------+---------
 id     | bigint |           | not null |
 num    | bigint |           |          |
Indexes:
    "t1_pkey" PRIMARY KEY, btree (id)

test=# \d t2
                  Table "nik.t2"
 Column |  Type  | Collation | Nullable | Default
--------+--------+-----------+----------+---------
 id     | bigint |           | not null |
 num    | bigint |           |          |
Indexes:
    "t2_pkey" PRIMARY KEY, btree (id)
    "i_t2_num" btree (num)
```

Now let's imagine we need to get 1000 rows with `num > 10000` and ordered by `num`. Let's compare plans for both tables:
```
test=# explain analyze select * from t1 where num > 10000 order by num limit 1000;
                                                                QUERY PLAN
-------------------------------------------------------------------------------------------------------------------------------------------
 Limit  (cost=312472.59..312589.27 rows=1000 width=16) (actual time=294.466..296.138 rows=1000 loops=1)
   ->  Gather Merge  (cost=312472.59..1186362.74 rows=7489964 width=16) (actual time=294.464..296.100 rows=1000 loops=1)
         Workers Planned: 2
         Workers Launched: 2
         ->  Sort  (cost=311472.57..320835.02 rows=3744982 width=16) (actual time=289.589..289.604 rows=782 loops=3)
               Sort Key: num
               Sort Method: top-N heapsort  Memory: 128kB
               Worker 0:  Sort Method: top-N heapsort  Memory: 128kB
               Worker 1:  Sort Method: top-N heapsort  Memory: 127kB
               ->  Parallel Seq Scan on t1  (cost=0.00..106139.24 rows=3744982 width=16) (actual time=0.018..188.799 rows=3000173 loops=3)
                     Filter: (num > 10000)
                     Rows Removed by Filter: 333161
 Planning Time: 0.242 ms
 Execution Time: 296.194 ms
(14 rows)


test=# explain analyze select * from t2 where num > 10000 order by num limit 1000;
                                                            QUERY PLAN
----------------------------------------------------------------------------------------------------------------------------------
 Limit  (cost=0.43..24.79 rows=1000 width=16) (actual time=0.033..1.867 rows=1000 loops=1)
   ->  Index Scan using i_t2_num on t2  (cost=0.43..219996.68 rows=9034644 width=16) (actual time=0.031..1.787 rows=1000 loops=1)
         Index Cond: (num > 10000)
 Planning Time: 0.114 ms
 Execution Time: 1.935 ms
(5 rows)
```

(Here and below examples show the execution plans with warmed-up caches – in other words, 2nd or subsequent execution; we'll discuss the topic of cache state at the end of the article.)

Finding the target rows in `t1` is ~150x slower – `296.194 ms` vs. `1.935 ms` – because it doesn't have a proper index. What would the `BUFFERS` option tell us? Let's check it using `EXPLAIN (ANALYZE, BUFFERS)`:
```
test=# explain (analyze, buffers) select * from t1 where num > 10000 order by num limit 1000;
                                                                QUERY PLAN
-------------------------------------------------------------------------------------------------------------------------------------------
 Limit  (cost=312472.59..312589.27 rows=1000 width=16) (actual time=314.798..316.400 rows=1000 loops=1)
   Buffers: shared hit=54173
   ->  Gather Merge  (cost=312472.59..1186362.74 rows=7489964 width=16) (actual time=314.794..316.358 rows=1000 loops=1)
         Workers Planned: 2
         Workers Launched: 2
         Buffers: shared hit=54173
         ->  Sort  (cost=311472.57..320835.02 rows=3744982 width=16) (actual time=309.456..309.472 rows=784 loops=3)
               Sort Key: num
               Sort Method: top-N heapsort  Memory: 128kB
               Buffers: shared hit=54173
               Worker 0:  Sort Method: top-N heapsort  Memory: 127kB
               Worker 1:  Sort Method: top-N heapsort  Memory: 128kB
               ->  Parallel Seq Scan on t1  (cost=0.00..106139.24 rows=3744982 width=16) (actual time=0.019..193.371 rows=3000173 loops=3)
                     Filter: (num > 10000)
                     Rows Removed by Filter: 333161
                     Buffers: shared hit=54055
 Planning Time: 0.212 ms
 Execution Time: 316.461 ms
(18 rows)

test=# explain (analyze, buffers) select * from t2 where num > 10000 order by num limit 1000;
                                                            QUERY PLAN
----------------------------------------------------------------------------------------------------------------------------------
 Limit  (cost=0.43..24.79 rows=1000 width=16) (actual time=0.044..3.089 rows=1000 loops=1)
   Buffers: shared hit=1003
   ->  Index Scan using i_t2_num on t2  (cost=0.43..219996.68 rows=9034644 width=16) (actual time=0.042..2.990 rows=1000 loops=1)
         Index Cond: (num > 10000)
         Buffers: shared hit=1003
 Planning Time: 0.167 ms
 Execution Time: 3.172 ms
(7 rows)
```

(Note that execution time is noticeably higher when we use `BUFFERS` – getting both buffer and timing numbers doesn't come for free, but discussion of the overhead is beyond the goal of this article.)

For `t1`, we had 54173 buffers hit in the buffer pool. Each buffer is normally 8 KiB, so it gives us 8 * 54173 / 1024 = ~423 MiB of data. Quite a lot to read just 1000 rows in a two-column table.

For `t2`, we have 1003 hits, or ~7.8 MiB.

One might say that the structure of the plans and access methods used (`Parallel Seq Scan` vs. `Index Scan`), as well as `Rows Removed by Filter: 333161` in the first plan (strong signal of inefficiency!) are good enough to understand the difference and make proper decisions. Well, for such trivial cases, yes, I agree. Further, we'll explore more sophisticated examples where the `BUFFERS` option shows its strength. Here let me just notice that knowing the buffer numbers is also helpful because we can start understanding the difference between, say, sequential and index scans.

### 2) "Feeling" the physical data volumes and – to some extent – layout
Let's do some math. Our tables have two 8-byte columns, plus a 23-byte header for each tuple (padded to 24 bytes) -- that gives us 40 bytes for each tuple (in other words, for each row version). Ten million rows take 40 * 10000000 / 1024 / 1024 = ~381 MiB before 4-byte line pointers, page headers, and free space (and separate files such as visibility maps). Including page-level overhead, the table is ~422 MiB:
```
test=# \dt+ t2
                                 List of relations
 Schema | Name | Type  | Owner | Persistence | Access method |  Size  | Description
--------+------+-------+-------+-------------+---------------+--------+-------------
 nik    | t2   | table | nik   | permanent   | heap          | 422 MB |
(1 row)
```

As we previously saw, to get our target 1000 rows from `t2`, we need 1003 buffer hits (~7.8 MiB). Can we do better? Of course. For example, we could include `id` in the index `i_t2_num`, tune autovacuum to make it process the table much more frequently as it would with default settings, to keep visibility maps well-maintained, and benefit from Index Only Scans:
```sql
create index i_t2_num_id on t2 using btree(num, id);
vacuum t2;
```

This would be a great speed up:
```
test=# explain (analyze, buffers) select * from t2 where num > 10000 order by num limit 1000;
                                                                QUERY PLAN
------------------------------------------------------------------------------------------------------------------------------------------
 Limit  (cost=0.43..21.79 rows=1000 width=16) (actual time=0.046..0.377 rows=1000 loops=1)
   Buffers: shared hit=29
   ->  Index Only Scan using i_t2_num_id on t2  (cost=0.43..192896.16 rows=9034613 width=16) (actual time=0.044..0.254 rows=1000 loops=1)
         Index Cond: (num > 10000)
         Heap Fetches: 0
         Buffers: shared hit=29
 Planning Time: 0.211 ms
 Execution Time: 0.479 ms
(8 rows)
```
– as few as 29 buffer hits, or just 232 KiB of data!

Again, without buffer numbers, we could see the difference anyway: `Index Only Scan` would explain why execution time went below 1ms, and `Heap Fetches: 0` would be a good signal that we have up-to-date visibility maps so Postgres didn't need to deal with heap at all.

Can we do even better with a 1-column index? Yes, but with some physical reorganization of the table. The `num` values were generated using `random()`, so when the executor finds index entries performing `Index Scan`, it then needs to deal with many various pages in heap. In other words, tuples with `num` values we need are stored sparsely in the table. We can reorganize the table using `CLUSTER` (in production, we would use some non-blocking method – for example, [pg_repack](https://github.com/reorg/pg_repack) could help):

```sql
drop index i_t2_num_id; -- not needed, we learn Index Scan behavior now
cluster t2 using i_t2_num;
```

Checking the plan once again:
```
test=# explain (analyze, buffers) select * from t2 where num > 10000 order by num limit 1000;
                                                            QUERY PLAN
----------------------------------------------------------------------------------------------------------------------------------
 Limit  (cost=0.43..24.79 rows=1000 width=16) (actual time=0.071..0.395 rows=1000 loops=1)
   Buffers: shared hit=11
   ->  Index Scan using i_t2_num on t2  (cost=0.43..219998.90 rows=9034771 width=16) (actual time=0.068..0.273 rows=1000 loops=1)
         Index Cond: (num > 10000)
         Buffers: shared hit=11
 Planning Time: 0.183 ms
 Execution Time: 0.491 ms
(7 rows)
```

Just 11 buffer hits, or 88 KiB, to read 1000 rows! And sub-millisecond timing again. For `Index Scan`. Would we understand the difference without `BUFFERS`? Let me show you both execution plans, before and after `CLUSTER`, so you could compare the plans yourself and see if we can understand the cause of the difference without using `BUFFERS`:
- before `CLUSTER` applied:
  ```
  test=# explain analyze select * from t2 where num > 10000 order by num limit 1000;
                                                              QUERY PLAN
  ----------------------------------------------------------------------------------------------------------------------------------
  Limit  (cost=0.43..24.79 rows=1000 width=16) (actual time=0.033..1.867 rows=1000 loops=1)
    ->  Index Scan using i_t2_num on t2  (cost=0.43..219996.68 rows=9034644 width=16) (actual time=0.031..1.787 rows=1000 loops=1)
          Index Cond: (num > 10000)
  Planning Time: 0.114 ms
  Execution Time: 1.935 ms
  (5 rows)
  ```
- after `CLUSTER` applied:
  ```
  test=# explain analyze select * from t2 where num > 10000 order by num limit 1000;
                                                              QUERY PLAN
  ----------------------------------------------------------------------------------------------------------------------------------
  Limit  (cost=0.43..24.79 rows=1000 width=16) (actual time=0.074..0.394 rows=1000 loops=1)
    ->  Index Scan using i_t2_num on t2  (cost=0.43..219998.90 rows=9034771 width=16) (actual time=0.072..0.287 rows=1000 loops=1)
          Index Cond: (num > 10000)
  Planning Time: 0.198 ms
  Execution Time: 0.471 ms
  (5 rows)
  ```

~4x difference in timing (`1.935 ms` vs. `0.471 ms`) is hard to explain here without using `BUFFERS` or without careful inspection of the database metadata (`\d+ t2` would show that the table is clustered using `i_t2_num`).

More cases where using `BUFFERS` would greatly help us understand what's happening inside so we could make a good decision on query optimization:
- high level of table/index bloat,
- very wide table (significant TOAST size),
- HOT updates vs. index amplification.

I encourage my reader to experiment with plans and see the difference for each case (don't hesitate to ping me [on Twitter](https://twitter.com/samokhvalov) if you have questions).

Here I want to show another important example – a situation that is not uncommon to see on production OLTP systems with high rates of data changes.

In one psql session, start a transaction (with a real XID assigned) and leave it open:
```
test=*# select txid_current();
 txid_current
--------------
    142719647
(1 row)

test=*#
```

In another psql session, let's delete some rows in `t2` and perform VACUUM to clean up the dead tuples:
```
test=# delete from t2 where num > 10000 and num < 90000;
DELETE 7998779
test=# vacuum t2;
VACUUM
```

Now let's see what happened to our execution plan that we just made very fast using CLUSTER (remember we had as few as 11 buffer hits, or 88 KiB, to be able to get our 1000 target rows, and it was below 1ms to execute):
```
test=# explain (analyze, buffers) select * from t2 where num > 10000 order by num limit 1000;
                                                             QUERY PLAN
-------------------------------------------------------------------------------------------------------------------------------------
 Limit  (cost=0.43..52.28 rows=1000 width=16) (actual time=345.347..345.431 rows=1000 loops=1)
   Buffers: shared hit=50155
   ->  Index Scan using i_t2_num on t2  (cost=0.43..93372.27 rows=1800808 width=16) (actual time=345.345..345.393 rows=1000 loops=1)
         Index Cond: (num > 10000)
         Buffers: shared hit=50155
 Planning Time: 0.222 ms
 Execution Time: 345.481 ms
(7 rows)
```

It is now ~700x slower (`345.481 ms` vs. `0.491 ms`) and we have 50155 buffer hits, or 50155 * 8 / 1024 = ~392 MiB. And `VACUUM` doesn't help! To understand why, let's rerun `VACUUM`, this time with `VERBOSE`:
```
test=# vacuum verbose t2;
INFO:  vacuuming "nik.t2"
INFO:  launched 1 parallel vacuum worker for index cleanup (planned: 1)
INFO:  table "t2": found 0 removable, 7999040 nonremovable row versions in 43239 out of 54055 pages
DETAIL:  7998779 dead row versions cannot be removed yet, oldest xmin: 142719647
Skipped 0 pages due to buffer pins, 10816 frozen pages.
CPU: user: 0.25 s, system: 0.01 s, elapsed: 0.27 s.
VACUUM
```

Here `7998779 dead row versions cannot be removed yet` means that `VACUUM` cannot clean up dead tuples. This is because we have a long-running transaction (remember we left it open in another psql session). And this explains why `SELECT` needs to read ~392 MiB from the buffer pool, so the query execution time exceeds 300 ms.

Again, the `BUFFERS` option helps us see the problem – without it, we would only know that execution time is very poor for reading 1000 rows using Index Scan, but only high buffer hits number tells us that the retained tuples explain extra logical work, but the hit count alone cannot rule out lock waits, I/O waits, or other concurrent delays; sample `pg_stat_activity.wait_event_type` and `wait_event` during the slowdown.

### 3) Thin clones – the best way to scale the SQL optimization process
As already mentioned, Postgres query optimization is not a trivial area of engineering. One of the most important components of a good optimization workflow is the environment used for experimenting, execution plan analysis, and verification of optimization ideas.

First of all, a good environment for experiments must have realistic data sets. Not only do Postgres settings and table row counts matter (both define what plan the planner is going to choose for a query), but the data has to be up to date, and it should be easy to iterate. For example, if you refresh data from production periodically, it is a good move, but how long do you wait for it, and if you changed data significantly, how long does it take to do another experiment (in other words, to start from scratch)? If you conduct a lot of experiments, and especially if you are not alone in your team who is working on SQL optimization tasks, it is very important to be able:
- on the one hand, to reset the state quickly,
- on another, not to interfere with colleagues.

How can we achieve this? The key here is the approach to the optimization of a query. Many people consider timing the main metric in the execution plans (those with execution – obtained from running `EXPLAIN ANALYZE`). This is natural – the overall timing value is what we aim to reduce when optimizing queries, and this is what `EXPLAIN ANALYZE` provides by default.

However, timing depends on many factors:
- hardware performance,
- filesystem and OS, and their settings,
- the state of the caches (file cache and Postgres buffer pool),
- concurrent activity and locking.

In the past, when performing SQL optimization, I also paid the most attention to the timing numbers. Until I realized:

**Timing is volatile. Data volumes are stable.**

Execution plans show data volumes in the form of `planned rows` and `actual rows` -- however, these numbers are "too high level", hiding how many 8 KiB blocks Postgres accessed to read or write those rows. The `BUFFERS` option reports logical block accesses (`shared hit` in PostgreSQL's `shared_buffers`, `shared read` fetched from the OS page cache or storage, plus dirtied, written, and temporary blocks). Multiplying block counts by `block_size` gives logical data volume processed; to measure actual physical device traffic (since `shared read` can still hit the OS kernel page cache), check OS I/O counters or `pg_stat_kcache`.

Execution may take 1 millisecond on production to select 1000 rows, and 1 second on an experimental environment (or vice versa), and we can spend hours trying to understand why we have the difference.

With `BUFFERS`, however, similar database sizes alone are not enough (as the `t2` `CLUSTER` example above showed, physical heap order, bloat, and index definitions can change 1,003 shared hits to 11 shared hits for the same 1,000-row query). When we work with physical production *clones* that preserve the same index definitions, bloat, and heap layout:
- for deterministic, single-worker plans on a warmed-up buffer pool with zero reads, we get closely matching `buffer hits` (note that synchronized sequential scans starting at different blocks with an unordered filtered `LIMIT`, or parallel queries launching different worker counts, can still vary hit counts even with zero reads),
- if the buffer pool is cold or smaller on an experimental environment, reads can replace warm-cache hits **if both executions request the same blocks**. In PostgreSQL 18, streaming sequential scans can read ahead farther after misses; a `LIMIT` can stop before consuming all prefetched blocks. Cold and warm runs can therefore differ even with identical layout, scan start, and worker count. Compare early-stopping scans separately before diagnosing a plan regression.

These observations allow us to develop the following approach:

:::tip BUFFERS-centric SQL query optimization
When optimizing an I/O- or data-volume-bound query, lead with plan structure and `BUFFERS` instead of raw wall-clock `TIMING`, especially when comparing different hardware. Keep checking elapsed timing during intermediate trials whenever a change targets CPU-bound work (such as in-memory sorting, comparison costs, or expressions) where buffer counts stay flat. The final goal of SQL optimization is low execution time, and for most OLTP queries that comes primarily from reducing the data volume involved -- reducing the `BUFFERS` numbers.
:::

Following this rule, we can benefit essentially:
1. We can stop worrying about differences in resources between production and non-production environments when optimizing a query. We can work with slower disks, less RAM, weaker processors - these aspects don't matter if we perform BUFFERS-oriented optimization and avoid direct comparison of timing values with production.
2. Moreover, the BUFFERS-centric approach makes it possible to benefit a lot from using thin clones. On one machine, we can have multiple Postgres instances running, sharing one initial data directory and using [Copy-on-Write](https://en.wikipedia.org/wiki/Copy-on-write) provided by, say, [ZFS](https://en.wikipedia.org/wiki/ZFS), to allow numerous experimentation processes to be conducted at the same time independently. Many people and automated jobs (such as triggered in CI) can work not interfering with each other.

Precisely the idea of using thin clones for SQL optimization with a focus on `BUFFERS` led us, Postgres.ai, to start working on [Database Lab Engine (DLE)](https://github.com/postgres-ai/database-lab-engine) a couple of years ago. DLE is an open-source tool to work with thin clones of Postgres databases of any size. Using DLE, fast-growing projects scale their SQL optimization and testing workflows (read more here: [SQL Optimization](https://v2.postgres.ai/products/joe), [Case Studies](https://v2.postgres.ai/resources), [Joe Bot](https://v2.postgres.ai/docs/joe-bot)).

### Three points summarized
Use `EXPLAIN (ANALYZE, BUFFERS)` (or plain `EXPLAIN ANALYZE` on PostgreSQL 18+, where `BUFFERS` is included by default with `ANALYZE`), so you can see the logical block accesses Postgres performs at each plan node.

This gives a better understanding of the logical data volumes involved. Even better if you translate buffer numbers to bytes by multiplying them by `block_size` (8 KiB in most cases), while remembering that `shared read` can still be served from the OS page cache rather than physical disk.

Avoid relying on wall-clock timing alone when comparing non-production and production environments -- leading with `BUFFERS` lets you work effectively on thin clones (like Database Lab Engine), while still checking elapsed timing during intermediate trials for CPU-bound changes (such as in-memory sorts or expressions) whose buffer counts do not change.

Finally, fewer `BUFFERS` accesses can reduce lookup and pin work, but do not guarantee lower contention: fewer requests can still target a busy buffer. `shared_blks_hit` includes repeated probes of the same resident page, not a distinct-page count. `pg_buffercache` shows residency; even isolated before/after snapshots miss accesses to already-resident pages. Counting all distinct pages requires query-specific block identifiers. A smaller working set can reduce eviction pressure, but other queries may still use those pages and `shared_buffers` retains its configured size. Compare misses, evictions, lightweight-lock waits, latency, and throughput under representative concurrency before claiming freed cache capacity or a database-wide speedup.

### Bonus: planner's IO work (Postgres 13+)
PostgreSQL 13 introduced the `BUFFERS` option for the "planning" part in the query plans:
```
test=# explain (buffers) select from a;
                     QUERY PLAN
-----------------------------------------------------
 Seq Scan on a  (cost=0.00..39.10 rows=2910 width=0)
 Planning:
   Buffers: shared hit=1
(3 rows)
```

This may be useful in certain circumstances. For example, recently, I was involved in troubleshooting an incident when the planning was terribly slow (minutes!), and it turned out that during [planning and consideration of the MergeJoin path](https://github.com/postgres/postgres/blob/8c1144ba73478b818d9cebe8ecd64a14b7d45bde/src/backend/utils/adt/selfuncs.c#L2882), the planner needed to consult the index, which had a lot of "dead" entries not yet cleaned up by autovacuum – exactly a case where this new feature would lead the light on why planning is so slow.

## Recommendations and possible future

### How to use the EXPLAIN command
On PostgreSQL 17 and earlier, add `BUFFERS` each time you run `EXPLAIN ANALYZE`, using parentheses to combine the options: `EXPLAIN (ANALYZE, BUFFERS)`. On PostgreSQL 18 and later, `EXPLAIN ANALYZE` enables `BUFFERS` by default, though spelling out `EXPLAIN (ANALYZE, BUFFERS)` stays valid across all versions (and planning-only `EXPLAIN` still needs `BUFFERS` explicitly).

If you are a psql user (like I am), then you can define a shortcut:
```
test=# \set eab EXPLAIN (ANALYZE, BUFFERS)
test=# :eab select 1;
                                     QUERY PLAN
------------------------------------------------------------------------------------
 Result  (cost=0.00..0.01 rows=1 width=4) (actual time=0.001..0.001 rows=1 loops=1)
 Planning:
   Buffers: shared hit=3
 Planning Time: 1.216 ms
 Execution Time: 0.506 ms
(5 rows)
```

It can be placed to `~/.psqlrc`.

Translation buffer numbers to bytes may be very helpful – I noticed that some engineers better understand metrics expressed in bytes, and it becomes easier to explain why their queries need optimization. Here is an example SQL function that can be useful for translation buffer numbers to bytes in a human-readable form:

```sql
create function buf2bytes (
  in buffers numeric,
  in s integer default 2,
  out bytes text
) as $func$
  with settings as (
    select current_setting('block_size')::numeric as bs
  ), data as (
    select
      buffers::numeric * bs / 1024 as kib,
      case
        when buffers > 0 then floor(log(1024, buffers::numeric * bs / 1024)) + 1
        else 0
      end as log,
      bs
    from settings
  ), prep as (
    select
      case
        when buffers = 0 then 0
        when log between 1 and 8 then round((kib / 2 ^ (10 * (log - 1)))::numeric, s)
        else buffers * bs
      end as value,
      case log -- see https://en.wikipedia.org/wiki/Byte#Multiple-byte_units
        when 1 then 'KiB'
        when 2 then 'MiB'
        when 3 then 'GiB'
        when 4 then 'TiB'
        when 5 then 'PiB'
        when 6 then 'EiB'
        when 7 then 'ZiB'
        when 8 then 'YiB'
        else 'B'
      end as unit
    from data
  )
  select format('%s %s', value, unit)
  from prep;
$func$ immutable strict language sql;
```

```
test=# select buf2bytes(12345);
 buf2bytes
-----------
 96.45 MiB
(1 row)

test=# select buf2bytes(1234567, 3);
 buf2bytes
-----------
 9.419 GiB
(1 row)
```

###  Recommendations to content creators
I saw a lot of articles, talks, books that discuss SQL optimization but do not involve `BUFFERS`, do not discuss real IO. If you're one of the authors of such materials, consider using `BUFFERS` in your future content.

Examples of "good" content:
- ["How to interpret PostgreSQL EXPLAIN ANALYZE output"](https://www.cybertec-postgresql.com/en/how-to-interpret-postgresql-explain-analyze-output/) by Laurenz Albe, Cybertec. (Thank you, Laurenz, for "You always want this"!)
- ["Understanding EXPLAIN plans"](https://docs.gitlab.com/ee/development/understanding_explain_plans.html) by the GitLab team
- ["A beginners guide to EXPLAIN ANALYZE"](https://www.youtube.com/watch?v=31EmOKBP1PY) (video, 30 min) by Michael Christofides, pgMustard

And here are just *some* examples of content lacking `BUFFERS`:
- ["Explaining Your Postgres Query Performance"](https://blog.crunchydata.com/blog/get-started-with-explain-analyze) by Kat Batuigas, Crunchy Data
- ["PostgreSQL Query: Introduction, Explanation, and 50 Examples"](https://www.enterprisedb.com/postgres-tutorials/postgresql-query-introduction-explanation-and-50-examples) by the EDB team
- ["How we made DISTINCT queries up to 8000x faster on PostgreSQL"](https://blog.timescale.com/blog/how-we-made-distinct-queries-up-to-8000x-faster-on-postgresql/) by Sven Klemm and Ryan Booz, Timescale

The examples above are just a few of many – there is no intention to make these authors upset. I picked these materials to highlight that some well-known companies with influential blogs don't yet follow the ideas I'm advocating for here. I hope more materials will start including the `BUFFERS` metrics to the demonstrated plans, discussing them, and drawing conclusions based on them in the future.

### Recommendations to development tool creators
Sadly, most tools to work with Postgres execution plans completely ignore the `BUFFERS` option or underestimate its importance. It is happening because this option is not default behavior of the `EXPLAIN ANALYZE` command (see the next section). Not only it makes tool creators assume that the `BUFFERS` metrics are not that important, but – for the plan visualization tools particularly – it means that in most cases, the users of the tools don't provide the plans with the `BUFFERS` numbers included.

For example, probably the most popular (and definitely the oldest) plan visualization tool, [explain.depesz.com](https://explain.depesz.com/), unfortunately, offers to "Paste output of `EXPLAIN ANALYZE your query;`", ignoring `BUFFERS`:

<p align="center">
    <img src="/assets/blog/20220106-explain-depesz.png" alt="explain.depesz.com"/>
</p>

Another visualization tool, [explain.dalibo.com](https://explain.dalibo.com/), offers: "For best results, use `EXPLAIN (ANALYZE, COSTS, VERBOSE, BUFFERS, FORMAT JSON)`" and has an interesting additional view on the left side that has the "buffers" option (unfortunately, this view is not default, so a click is required):

<p align="center">
    <img src="/assets/blog/20220106-explain-dalibo.png" alt="explain.dalibo.com"/>
</p>

Some time ago, I had a conversation with a developer of one of the most popular tools to work with Postgres databases, [DBeaver](https://dbeaver.com/) – at that moment, they [have just implemented the plan visualization feature](https://dbeaver.com/docs/wiki/Query-Execution-Plan/). We chatted a bit ([#RuPostgres Tuesday](https://youtu.be/TEIXS3qOci0?t=3126), video, in Russian), and he was very surprised to hear that the `BUFFERS` option matters to me so much.

I recommend all tool developers extend their tools and include `BUFFERS` by default when working with query plans. In some cases, it makes sense to focus on the `BUFFERS` metrics.

### Ideas for PostgreSQL development
When this post was written in January 2022, `BUFFERS` was still disabled by default in `EXPLAIN ANALYZE` (the early [CommitFest patch](https://commitfest.postgresql.org/36/3409/) from [that pgsql-hackers thread](https://www.postgresql.org/message-id/flat/CANNMO%2B%2B%3DLrJ4upoeydZhbmpd_ZgZjrTLueKSrivn6xmb%3DyFwQw%40mail.gmail.com) was later withdrawn). **Update:** PostgreSQL 18 finally shipped this change (commit `c2a4078eb`), enabling `BUFFERS` by default whenever `ANALYZE` is specified. Plain planning-only `EXPLAIN` still defaults `BUFFERS` to `FALSE`, and PostgreSQL 17 and earlier still require writing `EXPLAIN (ANALYZE, BUFFERS)`.

Further tool: paste any `EXPLAIN (ANALYZE, BUFFERS)` plan into our free, browser-local [Agentic EXPLAIN Analyzer](/tools/explain) for 12 automatic checks (including missing `BUFFERS`) and AI handoff.

[![pgTrue fact-check](https://pgtrue.postgres.ai/badge/01a25438-a39f-77f5-9dd4-6759886b8b2a/radar.svg?v=13)](https://pgtrue.postgres.ai/shared/brief/01a25438-a39f-77f5-9dd4-6759886b8b2a)

<BlogFooter author={nik} />
