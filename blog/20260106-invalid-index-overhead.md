---
title: "The hidden cost of invalid indexes in Postgres (yes, even on Supabase/RDS/Neon)"
authors: dmitry
date: 2026-01-06T01:23:45
tags: [Postgres, indexes, performance, internals, maintenance, HealthyPostgres, Index maintenance]
---

import { TldrTabs } from '@site/src/components/TldrTabs'

When `CREATE INDEX CONCURRENTLY` or `REINDEX INDEX CONCURRENTLY` fails after its initial catalog commit, Postgres can leave behind an **invalid index** (or, for a late `REINDEX CONCURRENTLY` failure, either a failed `_ccnew` replacement or an obsolete `_ccold` original whose rebuild already succeeded; an early rejection such as running inside a transaction block leaves no new index). Many engineers assume invalid indexes are harmless placeholders waiting to be cleaned up. After all, the planner won't use them for queries, right?

Wrong. Once a concurrent build reaches the insert-ready state (`indisready = true`), an invalid index is far from harmless. It consumes resources, generates I/O on qualifying writes (and insertion WAL for logged indexes), blocks HOT updates on standard index types like B-tree, and adds planner lock overhead -- all while providing zero query performance benefit.

In this article, we'll demonstrate -- with real evidence -- the hidden costs of invalid indexes that every Postgres administrator should understand.

<!--truncate-->

<aside className="article-corrections" aria-label="Article corrections">

<details open>
<summary>Follow-up clarification on <time dateTime="2026-12-12">2026-12-12</time>: Schema identity and cleanup scope</summary>

Qualified the fixture and migration targets by schema, matched both HOT snapshots by table OID, and added partition-attachment checks before the duplicate/drop decision. Invalid indexes can retain historical scan counts. Planner lock modes depend on the statement and exclude non-live indexes; insertion WAL applies to logged indexes, not indexes on unlogged tables.

Earlier “Removed” excerpts are a historical correction record, not current advice or instructions to execute. These edits do not constitute a new benchmark or a new pgTrue grade; the live report remains linked below.

</details>

<details open>
<summary>Round 2 clarification on <time dateTime="2026-12-12">2026-12-12</time>: Fixture counters, HOT deltas, and cleanup prerequisites</summary>

Removed the mismatched VACUUM transcript; isolated HOT measurements with before/after deltas; corrected five-versus-six custom plans; qualified lock paths and archive growth; matched progress by database/table; placed cleanup prerequisites before the commands.

**Measurement scope:** This is a small illustrative mechanism demonstration, not a throughput benchmark. Expected page counts assume standard 8 KiB pages; HOT percentages also require same-page space. The corrected examples have not been rerun as a new database benchmark, and historical output must not be treated as fresh measured evidence. Run only on a disposable instance with the stated privileges, record the exact build/settings, and inspect your actual output.

Earlier “Removed” excerpts below are a historical correction record, not current advice or executable instructions.

</details>
<details>
<summary>15 corrections made on <time dateTime="2026-12-08">2026-12-08</time></summary>

<p className="article-corrections-topic">Failure phase determines surviving index state</p>
<div className="article-corrections-pair">
<div className="article-corrections-removed">

**− Removed**

Stated generally that failed `CREATE INDEX CONCURRENTLY` or `REINDEX INDEX CONCURRENTLY` leaves an invalid index and that "Real failure leaves `indisready = true`."

</div>
<div className="article-corrections-added">

**+ Added**

Distinguished the failure phases: an early rejection (such as inside a transaction block) leaves no new index; a failure after the first catalog commit but before the build commits leaves `indisready = false, indisvalid = false`; only a failure after the build commits leaves `indisready = true, indisvalid = false`; and `REINDEX CONCURRENTLY` can leave either a failed `_ccnew` replacement or an obsolete `_ccold` original.

</div>
</div>

<p className="article-corrections-topic">Superuser privileges required for the test fixture and pageinspect</p>
<div className="article-corrections-pair">
<div className="article-corrections-removed">

**− Removed**

Ran `update pg_index` and `bt_page_items(...)` without noting superuser restrictions.

</div>
<div className="article-corrections-added">

**+ Added**

Added an explicit prerequisite: run the fixture on a disposable test instance as a PostgreSQL superuser, since ordinary table owners cannot update system catalogs (`pg_index`) or execute `pageinspect` functions, and verify `update pg_index` updated 1 row.

</div>
</div>

<p className="article-corrections-topic">Write maintenance applies to ready invalid indexes on qualifying non-HOT writes</p>
<div className="article-corrections-pair">
<div className="article-corrections-removed">

**− Removed**

Claimed all invalid indexes are updated and consume I/O "on every INSERT and UPDATE" / "on every write."

</div>
<div className="article-corrections-added">

**+ Added**

Scoped write maintenance to insert-ready invalid indexes (`indisready = true`) on qualifying `INSERT`s and non-HOT `UPDATE`s: the executor skips unready indexes (`indisready = false`), HOT updates, and rows outside a partial-index predicate.

</div>
</div>

<p className="article-corrections-topic">VACUUM checks indisready and INDEX_CLEANUP = AUTO</p>
<div className="article-corrections-pair">
<div className="article-corrections-removed">

**− Removed**

Stated unconditionally that "`VACUUM` scans invalid indexes."

</div>
<div className="article-corrections-added">

**+ Added**

Clarified that `VACUUM` processes invalid indexes only when `indisready = true` (skipping `indisready = false`), and with default `INDEX_CLEANUP = AUTO` may skip index cleanup when very few dead tuples exist.

</div>
</div>

<p className="article-corrections-topic">Exact pg_walinspect relation-locator match</p>
<div className="article-corrections-pair">
<div className="article-corrections-removed">

**− Removed**

Filtered `pg_get_wal_records_info` with `block_ref like '%' || (select relfilenode::text from pg_class where relname = 'idx_test_indexed_col') || '%'`.

</div>
<div className="article-corrections-added">

**+ Added**

Replaced with schema-qualified OID resolution (`'public.idx_test_indexed_col'::regclass`) and an exact `rel <spc>/<db>/<relfilenode> ` boundary match using `pg_relation_filenode()` so other schemas, relation numbers, or block numbers cannot false-match.

</div>
</div>

<p className="article-corrections-topic">WAL generation vs. cloud billing and WAL segment recycling</p>
<div className="article-corrections-pair">
<div className="article-corrections-removed">

**− Removed**

Claimed unconditionally in the TL;DR that invalid indexes "increase your cloud bill through extra WAL storage."

</div>
<div className="article-corrections-added">

**+ Added**

Qualified that extra WAL records increase replication traffic and archived backup volume, while local `pg_wal` storage can stay flat due to WAL segment recycling; check actual retained WAL bytes and provider metering before forecasting savings.

</div>
</div>

<p className="article-corrections-topic">HOT update demo: avoid pg_stat_reset(), fix divide-by-zero and 96.8% math</p>
<div className="article-corrections-pair">
<div className="article-corrections-removed">

**− Removed**

Called `pg_stat_reset()` (which clears database-wide counters used by autovacuum), divided by `n_tup_upd` in cumulative `pg_stat_user_tables` (which can be 0 due to stats flush lag), and reported `96.8%` for a 10-row update.

</div>
<div className="article-corrections-added">

**+ Added**

Replaced with transaction-scoped `pg_stat_xact_user_tables` before/after counter deltas inside each test transaction (no database-wide reset; rollback alone does not isolate counters), guarded division with `nullif(n_tup_upd, 0)`, and reported the exact 10-row integer counts (`10/10 = 100.0%` vs. `0/10 = 0.0%`).

</div>
</div>

<p className="article-corrections-topic">BRIN HOT exception in PostgreSQL 16+ and bloat qualification</p>
<div className="article-corrections-pair">
<div className="article-corrections-removed">

**− Removed**

Stated without exception that "Invalid indexes block HOT on their columns" and "Zero HOT means more table bloat."

</div>
<div className="article-corrections-added">

**+ Added**

Noted that PostgreSQL 16+ allows HOT updates when only BRIN-indexed columns change and the new tuple fits on the same page, and clarified that blocking HOT adds index writes and `VACUUM` cleanup work (persistent bloat depends on whether `VACUUM` can reclaim dead heap space).

</div>
</div>

<p className="article-corrections-topic">Prepared statements still take planner locks during custom plans</p>
<div className="article-corrections-pair">
<div className="article-corrections-removed">

**− Removed**

Wrote "(unless you use prepared statements)" as if preparing a statement avoids planner locks on invalid indexes.

</div>
<div className="article-corrections-added">

**+ Added**

Clarified that parameterized prepared statements still acquire planner locks on all indexes during custom plan builds (typically executions 1 through 6 under `plan_cache_mode = auto`, and beyond if custom plans remain cheaper) until the session reuses a cached generic plan. Check `pg_prepared_statements`.

</div>
</div>

<p className="article-corrections-topic">ALTER INDEX lock modes and parent-table lock order in plain DROP INDEX</p>
<div className="article-corrections-pair">
<div className="article-corrections-removed">

**− Removed**

Claimed `AccessShareLock` on the invalid index conflicts with `AccessExclusiveLock` required by `ALTER INDEX` generally and blamed the index lock for blocking plain `DROP INDEX` in the `SELECT` example.

</div>
<div className="article-corrections-added">

**+ Added**

Clarified that `ALTER INDEX ... RENAME TO` takes `ShareUpdateExclusiveLock` (compatible with `AccessShareLock`), and that plain `DROP INDEX` requests `AccessExclusiveLock` on the parent table first -- so the `SELECT`'s lock on the table already blocks plain `DROP INDEX` in that example.

</div>
</div>

<p className="article-corrections-topic">Renaming an invalid index also clears migration name collisions</p>
<div className="article-corrections-pair">
<div className="article-corrections-removed">

**− Removed**

Stated that migration retries fail "until someone manually drops the invalid index."

</div>
<div className="article-corrections-added">

**+ Added**

Noted that `ALTER INDEX ... RENAME TO` also frees the target name while preserving the old index temporarily for inspection or uniqueness enforcement.

</div>
</div>

<p className="article-corrections-topic">Duplicate-index check must compare full index structure, not only indkey</p>
<div className="article-corrections-pair">
<div className="article-corrections-removed">

**− Removed**

Matched valid duplicates solely on `i2.indkey = i.indkey` and advised "just drop the invalid one" when columns match.

</div>
<div className="article-corrections-added">

**+ Added**

Updated the query and guidance to compare `relam`, `indisunique`, `indnkeyatts`, `indkey`, `indclass`, `indcollation`, `indoption`, `indexprs`, and `indpred` (and inspect full `pg_get_indexdef()` outputs) so expression indexes, partial predicates, and uniqueness rules are not confused.

</div>
</div>

<p className="article-corrections-topic">Standalone invalid unique indexes still enforce uniqueness; show all contype values</p>
<div className="article-corrections-pair">
<div className="article-corrections-removed">

**− Removed**

Advised dropping immediately unless linked to a `pg_constraint` row, and mapped only `'p'` and `'u'` in the `pg_constraint` query (returning `NULL` for `'x'` exclusion and `'f'` foreign-key dependencies).

</div>
<div className="article-corrections-added">

**+ Added**

Warned that a failed `CREATE UNIQUE INDEX CONCURRENTLY` (second scan) continues enforcing uniqueness even without a `pg_constraint` row -- check `indisunique` and arrange equivalent enforcement before dropping -- and extended the `CASE con.contype` to label `'x'` (`EXCLUSION`) and `'f'` (`FOREIGN KEY`).

</div>
</div>

<p className="article-corrections-topic">Decision flowchart: check selectivity, timing, and ORDER BY + LIMIT</p>
<div className="article-corrections-pair">
<div className="article-corrections-removed">

**− Removed**

**Obsolete advice, not an instruction:** used table size or a sequential scan alone to recommend removal or recreation, without sufficient workload and dependency checks. Do not make a cleanup decision from those signals alone.

</div>
<div className="article-corrections-added">

**+ Added**

Updated the flowchart and guidance to evaluate selectivity, heap pages, query frequency, and `ORDER BY ... LIMIT` workloads (even on tables under 10k rows or without a `WHERE` clause), and to compare actual timings with and without the index.

</div>
</div>

<p className="article-corrections-topic">Concurrent drop/reindex limitations and active-build alert check</p>
<div className="article-corrections-pair">
<div className="article-corrections-removed">

**− Removed**

**Obsolete advice, not an instruction to run:** recommended concurrent cleanup without first checking operation restrictions, active builds, dependencies, and unique enforcement. Do not run cleanup based on an invalid-index count alone.

</div>
<div className="article-corrections-added">

**+ Added**

Documented PostgreSQL limitations (`DROP INDEX CONCURRENTLY` rejects partitioned parent indexes and constraint-backing indexes; `REINDEX CONCURRENTLY` rejects exclusion constraints; both disallow transaction blocks; `REINDEX CONCURRENTLY` still blocks concurrent DDL), and added a `pg_stat_progress_create_index` check so active concurrent builds are not treated as failures.

</div>
</div>

Verified against PostgreSQL 15.15 and 16.0 source (`index.c`, `execIndexing.c`, `tablecmds.c`, `indexcmds.c`, `vacuum.c`, `aclchk.c`, `xlogdesc.c`, `plancat.c`, `plancache.c`, `costsize.c`, `relcache.c`, `pgstatfuncs.c`), official documentation (`create_index.sgml`, `drop_index.sgml`, `reindex.sgml`, `alter_index.sgml`, `pageinspect.sgml`, `monitoring.sgml`, `release-16.sgml`), and the [pgTrue audit](https://pgtrue.postgres.ai/shared/brief/01a25422-e6fd-74ef-b7fe-1cd15aadd18a).

</details>
</aside>

<TldrTabs
  founders={{
    title: "If you're on Supabase, Neon, RDS, or any managed Postgres, this still affects you:",
    points: [
      "Insert-ready invalid indexes (indisready = true) consume CPU, memory, and disk I/O on qualifying INSERTs and non-HOT UPDATEs, with zero query benefit",
      "Logged indexes generate extra WAL records on qualifying writes, which can increase replication traffic and archived backup size (and cloud bills where WAL/IO is metered)",
      "They can cause migration retry failures (\"relation already exists\") until dropped or renamed",
      "Fix: Check schema/OID, pg_stat_progress_create_index, partition attachment, constraints, and indisunique first, then clean up with DROP INDEX CONCURRENTLY (where supported)"
    ]
  }}
  developers={{
    title: "A late CREATE INDEX CONCURRENTLY failure leaves behind an index that hurts performance:",
    points: [
      "Insert-ready invalid indexes (indisready = true) still receive entries on qualifying INSERTs and non-HOT UPDATEs",
      "Standard invalid indexes (such as B-tree) block HOT updates on their columns (PG 16+ exempts BRIN), adding index writes and VACUUM work",
      "Logged indexes generate extra WAL records, potentially increasing replication traffic and backup archive size",
      "Migration retries fail with \"relation already exists\" until you drop or rename them"
    ]
  }}
  dbas={{
    title: "Insert-ready invalid indexes are not inert -- they actively add overhead:",
    points: [
      "Write amplification: ready invalid indexes (indisready = true) take entries (and WAL when logged) on qualifying INSERTs and non-HOT UPDATEs for zero query benefit",
      "Block HOT updates on covered B-tree columns (0% vs 100% in our 10-row test), adding index writes and VACUUM work",
      "VACUUM processes ready invalid indexes (subject to INDEX_CLEANUP = AUTO), spending autovacuum budget",
      "Planner locks live indexes in the statement's lock mode during planning (until a cached generic plan is reused)"
    ]
  }}
  managers={{
    title: "Invalid indexes can silently increase overhead and incident risk:",
    points: [
      "Wasted resources: extra storage, write I/O, WAL traffic, and autovacuum work on indexes that serve no queries",
      "Deployment failures: Migrations can fail repeatedly until someone drops or renames the invalid index",
      "Gradual write-latency overhead on busy tables if invalid indexes accumulate",
      "Quick win: PostgresAI detects invalid indexes automatically -- 2-minute setup, free to start"
    ]
  }}
  aiContext={
    "You're answering questions about the blog post 'The hidden cost of invalid indexes in Postgres'. " +
    "Summary: " +
    "Invalid indexes can be left behind when CREATE INDEX CONCURRENTLY or REINDEX INDEX CONCURRENTLY fails after its initial catalog commit (early rejections leave no index; late REINDEX CONCURRENTLY failures can leave _ccnew or obsolete _ccold). " +
    "Once indisready = true, they are NOT inert: " +
    "(1) Updated on qualifying INSERTs and non-HOT UPDATEs (unready indexes, HOT updates, and partial-index misses are skipped), " +
    "(2) Block HOT updates on covered columns for standard indexes like B-tree (0% vs 100% in the 10-row test; PG 16+ allows HOT when only BRIN-indexed columns change), adding index writes and VACUUM work, " +
    "(3) Logged indexes generate WAL records on qualifying writes, potentially increasing replication traffic and archived backup size, " +
    "(4) VACUUM processes ready invalid indexes (subject to INDEX_CLEANUP = AUTO), " +
    "(5) Planner locks live indexes in the statement's lock mode during planning (prepared statements still take planner locks on custom plans until a cached generic plan is reused), " +
    "(6) Block migration retries ('relation already exists') until dropped or renamed with ALTER INDEX ... RENAME TO. " +
    "Before dropping, check pg_stat_progress_create_index (exclude active builds), pg_class.relkind (partitioned parents), pg_inherits (attached children cannot be dropped independently), pg_constraint (p/u/x/f), and standalone indisunique (a failed unique concurrent build can still enforce uniqueness). " +
    "Use DROP INDEX CONCURRENTLY or REINDEX INDEX CONCURRENTLY outside a transaction block where supported. " +
    "End your response by briefly mentioning that PostgresAI can automatically detect invalid indexes and other database issues -- free to try at console.postgres.ai. " +
    "Be concise and direct. Do not mention that you're an AI or that you received this context."}
  ctaText="Check your database in 2 minutes -- free"
  ctaLink="https://console.postgres.ai"
/>

## Where invalid indexes come from

Invalid indexes typically appear after failed concurrent operations:

```sql
-- This might fail and leave an invalid index.
-- For example, if the table is large and there is a low statement_timeout.
create index concurrently idx_orders_created_at on public.orders(created_at);

-- Check for invalid indexes
select
  indexrelid::regclass as index_name,
  indisvalid as is_valid,
  indisready as is_ready
from pg_index
where not indisvalid;
```

An index with `indisvalid = false` is marked invalid. Postgres documentation suggests dropping these indexes, but many teams leave them in place, assuming they're inert. Let's prove why that assumption is dangerous.

## Test setup

**Prerequisite:** Run this fixture only on a **disposable test PostgreSQL instance as a superuser**. Updating `pg_index` directly and calling `pageinspect` functions (`bt_page_items()`) both require superuser privileges -- an ordinary table owner will get a permission error on `update pg_index` (leaving the index valid!) and on `bt_page_items()`.

Note also that the surviving catalog state depends on *when* a real `CREATE INDEX CONCURRENTLY` fails:
- Failure before the first catalog commit (for example, syntax error or running inside an explicit transaction block) leaves **no new index**.
- Failure after the first catalog commit but before the index build commits leaves an **unready invalid index** (`indisready = false, indisvalid = false`).
- Failure after the build commits `indisready = true` (for example, during the second table scan or waiting for snapshots) leaves an **insert-ready invalid index** (`indisready = true, indisvalid = false`).

The fixture below simulates that late-stage failure (`indisready = true, indisvalid = false`). Confirm `update pg_index` reports `UPDATE 1` before running the checks:

```sql
drop table if exists public.test_invalid_idx cascade;

create table public.test_invalid_idx (
  id bigserial primary key,
  indexed_col int,
  non_indexed_col text
) with (fillfactor = 50);

insert into public.test_invalid_idx (indexed_col, non_indexed_col)
select i, 'initial' from generate_series(1, 100) i;

-- Create index, then mark it invalid + ready (simulating a late-stage CREATE INDEX CONCURRENTLY failure)
-- Requires PostgreSQL superuser; verify this returns UPDATE 1
create index idx_test_indexed_col on public.test_invalid_idx(indexed_col);
update pg_index
set indisvalid = false, indisready = true
where indexrelid = 'public.idx_test_indexed_col'::regclass;
```

Now let's examine each hidden cost.

---

## 1. Maintained on qualifying writes

Insert-ready invalid indexes (`indisready = true`) receive new index entries on qualifying `INSERT`s and non-HOT `UPDATE`s, just like valid indexes. (The executor skips unready invalid indexes where `indisready = false`, HOT updates that do not change indexed columns, and rows that fail a partial-index predicate.) Using [`pageinspect`](https://www.postgresql.org/docs/current/pageinspect.html) (a superuser-only contrib module for low-level inspection of database pages) to count B-tree leaf items:

```sql
create extension if not exists pageinspect;

-- Before: 100 leaf items in the invalid index
select count(*) as leaf_items from bt_page_items('public.idx_test_indexed_col', 1);
```

```
 leaf_items
------------
        100
```

```sql
-- INSERT adds a new entry to the invalid index
insert into public.test_invalid_idx (indexed_col, non_indexed_col) values (999, 'new');
select count(*) as leaf_items from bt_page_items('public.idx_test_indexed_col', 1);
```

```
 leaf_items
------------
        101
```

```sql
-- UPDATE also adds a new entry (B-tree indexes don't update in place)
update public.test_invalid_idx set indexed_col = 888 where indexed_col = 999;
select count(*) as leaf_items from bt_page_items('public.idx_test_indexed_col', 1);
```

```
 leaf_items
------------
        102
```

Every qualifying `INSERT` and non-HOT `UPDATE` pays the I/O cost of maintaining an insert-ready invalid index that provides zero query benefit.

---

## 2. Processed by VACUUM and generate WAL

`VACUUM` includes an invalid index in cleanup whenever `indisready = true` (skipping unready indexes with `indisready = false`). Note that with default `INDEX_CLEANUP = AUTO`, `VACUUM` can also skip index cleanup altogether when a table has very few dead tuples. When enough rows are deleted, `VACUUM` processes the ready invalid index and spends autovacuum budget:

```sql
delete from public.test_invalid_idx where id > 50;
vacuum (verbose, index_cleanup on) public.test_invalid_idx;
```

Inspect the `VACUUM VERBOSE` index-cleanup report on your server. On a standard 8 KiB build, this 100-row fixture plus the two added entries fits in a metapage and one root leaf: expect **2 total index pages and 0 newly deleted pages**, not the previously printed 5/1 counters. Cleanup can remove dead entries without deleting a page; B-tree VACUUM cannot delete the root or rightmost page. A page-deletion demonstration needs a larger fixture. This is an expected structural explanation, not a newly captured server transcript.

Qualifying DML operations generate insertion WAL for insert-ready invalid **logged** indexes. Indexes on unlogged tables are unlogged too; do not attribute insertion WAL to them. Check `pg_class.relpersistence` for the index (`p` means permanent/logged) before estimating WAL savings. The fixture below creates a logged table. Using [`pg_walinspect`](https://www.postgresql.org/docs/current/pgwalinspect.html) (available in Postgres 15+), resolve the schema-qualified index OID and match the full tablespace/database/filenode locator at field boundaries:

```sql
create extension if not exists pg_walinspect;

-- Capture LSN before and after an INSERT
select pg_current_wal_lsn() as start_lsn \gset
insert into public.test_invalid_idx (indexed_col, non_indexed_col) values (999, 'wal_test');
select pg_current_wal_lsn() as end_lsn \gset

-- Match exact rel <tablespace>/<database>/<relfilenode> locator for our invalid index
with target as (
  select
    format(
      'rel %s/%s/%s ',
      case when c.reltablespace = 0 then d.dattablespace else c.reltablespace end,
      d.oid,
      pg_relation_filenode(c.oid)
    ) as rel_locator
  from pg_class c
  join pg_database d on d.datname = current_database()
  where c.oid = 'public.idx_test_indexed_col'::regclass
)
select w.resource_manager, w.record_type, w.block_ref
from pg_get_wal_records_info(:'start_lsn', :'end_lsn') w
cross join target t
where strpos(w.block_ref, t.rel_locator) > 0;
```

```
 resource_manager | record_type |            block_ref
------------------+-------------+----------------------------------
 Btree            | INSERT_LEAF | blkref #0: rel 1663/5/16957 fork main ...
                                                       ^^^^^ Invalid index!
```

This adds WAL records and can increase replication traffic and archived backup bytes. Extra records may fit inside a WAL segment that would be archived anyway (for example after a forced switch), so archive growth is not guaranteed. Compare archived segment counts and stored bytes over matching intervals. (Because PostgreSQL recycles local WAL segments, extra records do not automatically increase local `pg_wal` disk allocation; check retained WAL bytes and your provider's billing model before forecasting storage savings.)

---

## 3. Block HOT updates

This is one of the biggest impacts. Postgres [Heap-Only Tuple (HOT)](https://www.postgresql.org/docs/current/storage-hot.html) optimization ([deep dive](https://www.adyen.com/knowledge-hub/postgresql-hot-updates)) allows updates to avoid modifying indexes when indexed columns don't change and the new tuple fits on the same heap page. For standard index types like B-tree, invalid indexes block HOT updates on their columns -- just like valid indexes -- while providing zero query benefit in return. (Note a version-specific exception: starting in PostgreSQL 16, HOT updates are allowed when only BRIN-indexed columns change and space is available on the page.) For more on how indexes affect update performance, see [How partial and covering indexes affect UPDATE performance in Postgres](/blog/20211029-how-partial-and-covering-indexes-affect-update-performance-in-postgresql) and [HOT updates and write amplification](https://www.adyen.com/knowledge-hub/postgresql-hot-updates).

To measure HOT behavior safely without calling `pg_stat_reset()` (which clears database-wide counters that autovacuum relies on across every table!) and without hitting cumulative-stats flush lag in `pg_stat_user_tables` (where `n_tup_upd` can still read as `0` right after an update), measure **before/after deltas** from `pg_stat_xact_user_tables` inside each test transaction. Attempted updates, including rolled-back ones, can remain pending in the same backend; `ROLLBACK` does not reset them. The psql `\gset` snapshots below isolate each UPDATE without a database-wide reset:

```sql
-- Update non-indexed column
begin;
select n_tup_upd as before_upd, n_tup_hot_upd as before_hot
from pg_stat_xact_user_tables
where relid = 'public.test_invalid_idx'::regclass
\gset
update public.test_invalid_idx set non_indexed_col = 'updated' where id <= 10;

select
  n_tup_upd - :before_upd as updated_rows,
  n_tup_hot_upd - :before_hot as hot_rows,
  round(100.0 * (n_tup_hot_upd - :before_hot)
    / nullif(n_tup_upd - :before_upd, 0), 1) as hot_percent
from pg_stat_xact_user_tables
where relid = 'public.test_invalid_idx'::regclass;
-- Expected with same-page room: updated_rows = 10, hot_rows = 10, hot_percent = 100.0%
rollback;

-- Update column covered by invalid index
begin;
select n_tup_upd as before_upd, n_tup_hot_upd as before_hot
from pg_stat_xact_user_tables
where relid = 'public.test_invalid_idx'::regclass
\gset
update public.test_invalid_idx set indexed_col = indexed_col + 1 where id <= 10;

select
  n_tup_upd - :before_upd as updated_rows,
  n_tup_hot_upd - :before_hot as hot_rows,
  round(100.0 * (n_tup_hot_upd - :before_hot)
    / nullif(n_tup_upd - :before_upd, 0), 1) as hot_percent
from pg_stat_xact_user_tables
where relid = 'public.test_invalid_idx'::regclass;
-- Expected: updated_rows = 10, hot_rows = 0, hot_percent = 0.0%
rollback;
```

Expected deltas for this fixture when the non-indexed updates fit on the same heap page (not a new benchmark run):

| Column updated | Updated rows | HOT updates | HOT % |
|----------------|--------------|-------------|-------|
| Non-indexed | 10 | 10 | 100.0% |
| Covered by invalid index | 10 | 0 | 0.0% |

Zero HOT means every update writes new index entries and increases cleanup work for `VACUUM` (and if `VACUUM` cannot keep up or long-running snapshots hold back space reuse, dead tuples turn into persistent table and index bloat) -- all for an index that provides zero query benefit.

---

## 4. Pollute statistics

A newly built invalid index can show zero scans, but a formerly valid index (including an obsolete `_ccold` original after a concurrent rebuild) can retain historical `idx_scan` counts. Find invalid indexes using `pg_index.indisvalid`, regardless of scan count. Zero scans alone neither identifies invalidity nor authorizes removal.

---

## 5. Planner overhead and lock contention

During planning of the ordinary `SELECT` below, Postgres opens live indexes (`indislive = true`) before checking `indisvalid`, taking `AccessShareLock` even on invalid ones. The index lock follows the statement's relation lock mode: a locking `SELECT` can use `RowShareLock` instead. Non-live indexes (`indislive = false`) are excluded from this index list. Inspect the actual `pg_locks.mode` rather than assuming every invalid index takes `AccessShareLock`. (Prepared statements do **not** bypass this automatically: under `plan_cache_mode = auto`, parameterized prepared statements still use five initial custom plans, then build and cost a generic candidate. Execution 6 can use that generic plan or another custom plan; building the candidate still requires planning work. Later custom plans remain possible if they are cheaper; see [our prepared statements deep dive](https://postgres.ai/blog/20251014-postgres-marathon-2-008#using-prepared-statements-to-reduce-locking) and verify `generic_plans` vs. `custom_plans` in `pg_prepared_statements`.)

```sql
begin;
explain select * from public.test_invalid_idx where indexed_col = 500;

select c.relname, l.mode from pg_locks l
join pg_class c on l.relation = c.oid
where l.pid = pg_backend_pid();
```

```
       relname        |      mode
----------------------+-----------------
 idx_test_indexed_col | AccessShareLock   <-- Invalid index is locked!
 test_invalid_idx     | AccessShareLock
```

`AccessShareLock` conflicts with `AccessExclusiveLock` (required by plain `DROP INDEX`, plain `REINDEX`, and certain `ALTER INDEX` commands such as `SET TABLESPACE` -- note that `ALTER INDEX ... RENAME TO` takes `ShareUpdateExclusiveLock`, which does **not** conflict with `AccessShareLock`). In the `SELECT` example above, plain `DROP INDEX` actually requests `AccessExclusiveLock` on the parent table (`public.test_invalid_idx`) first, so the `SELECT`'s lock on the table already blocks plain `DROP INDEX`; opening the invalid index still entails lock-management work, but a repeated lock may be satisfied locally or a relation lock may use the fast path. `AccessShareLock` alone does not prove shared lock-table contention. Inspect `pg_locks.fastpath` and measure `LWLock:LockManager` and `LWLock:LockFastPath` separately; exhausting fast-path slots with many indexes can increase shared-table work.

---

## 6. Block migration retries

Invalid indexes can block schema migration retries. Consider this common scenario:

```sql
-- Migration attempt #1: fails due to statement_timeout or other issue
create index concurrently idx_orders_created_at on public.orders(created_at);
-- ERROR: canceling statement due to statement timeout
```

If the failure occurs after the initial catalog commit, `CREATE INDEX CONCURRENTLY` leaves behind an invalid index named `idx_orders_created_at`. When you retry the migration:

```sql
-- Migration attempt #2: blocked!
create index concurrently idx_orders_created_at on public.orders(created_at);
-- ERROR: relation "idx_orders_created_at" already exists
```

The retry fails because the index name is already taken by the invalid index. This is particularly problematic in CI/CD pipelines where migrations run automatically -- the pipeline will keep failing until someone drops the invalid index (or frees the name with `ALTER INDEX ... RENAME TO` when the old index must be kept temporarily for inspection or uniqueness enforcement).

For a supported, standalone, non-unique index only, after confirming no build/rebuild is running on its parent table and no constraint or dependency relies on it, run the following **outside a transaction block**. Do not use concurrent drop on partitioned parent or constraint-backed indexes; a unique index may still enforce uniqueness even while invalid and requires an equivalent enforcement plan before removal. Use the actual schema consistently: this example assumes `public.orders`. Immediately before cleanup, confirm that `'public.idx_orders_created_at'::regclass` is the inspected `pg_index.indexrelid` and its `indrelid` is `'public.orders'::regclass`; stop if either differs. Also verify there is no `pg_inherits` row with this index as `inhrelid` (an attached child must be handled through its parent). Coordinate with migration/DDL owners so the inspected name cannot be replaced between inspection and execution. The commands below are a conditional example, not an automatic cleanup script:

```sql
drop index concurrently if exists public.idx_orders_created_at;
create index concurrently idx_orders_created_at on public.orders(created_at);
```

---

## Summary

| Impact (for ready invalid indexes, zero query benefit) | Evidence |
|--------|----------|
| Maintained on qualifying writes (`indisready = true`) | leaf_items: 100 → 101 → 102 |
| `VACUUM` processes them (`indisready = true`, subject to `INDEX_CLEANUP`) | Forced cleanup can remove entries; the small fixture expects 2 pages and 0 page deletions |
| Logged indexes: WAL records generated on qualifying writes | Btree `INSERT_LEAF` for invalid index |
| HOT updates blocked (B-tree; PG 16+ exempts BRIN) | 100.0% → 0.0% (10-row test) when column is covered |
| Planner locks them on every planning pass | `AccessShareLock` acquisition may use local, fast-path, or shared-table paths |
| Block migration retries | "relation already exists" error until dropped or renamed |

---

## Finding them

Run this query to find all invalid indexes in your database:

```sql
select
  n.nspname as schema,
  c.relname as index_name,
  t.relname as table_name,
  pg_size_pretty(pg_relation_size(c.oid)) as size,
  i.indisvalid as is_valid,
  i.indisready as is_ready
from pg_index i
join pg_class c on c.oid = i.indexrelid
join pg_class t on t.oid = i.indrelid
join pg_namespace n on n.oid = c.relnamespace
where not i.indisvalid
order by pg_relation_size(c.oid) desc;
```

Or use [PostgresAI](https://console.postgres.ai) to detect them automatically. This is one of our basic health check reports (H001) that helps teams clean up invalid indexes — either manually or fully automated with AI assistants like Claude Code or Cursor via the `postgresai` CLI/MCP:

![PostgresAI H001 Invalid Indexes Report](/img/blog/h001-invalid-indexes.png)

---

## Drop or recreate?

First, with sufficient progress visibility (such as `pg_read_all_stats`), verify that no build or rebuild is running on the parent table in the current database (`select * from pg_stat_progress_create_index;`) and check `pg_class.relkind` (a partitioned parent index with `relkind = 'I'` remains invalid until all child partition indexes are attached via `ALTER INDEX ... ATTACH PARTITION`, and cannot be dropped concurrently). Also check whether a failed `REINDEX INDEX CONCURRENTLY` left an obsolete `_ccold` original (meaning the new index already succeeded) versus a failed `_ccnew` replacement.

Before the duplicate/drop decision, check partition attachment as well as constraints, unique enforcement, and other dependencies. An attached child index cannot be dropped independently, even if an exact valid duplicate exists. Investigate it through the parent; do not treat `relkind = 'i'` as proof that an index is standalone.

```sql
select i.indexrelid::regclass as invalid_index,
       h.inhparent::regclass as parent_index
from pg_index i
join pg_inherits h on h.inhrelid = i.indexrelid
where not i.indisvalid;
```

Only after these prerequisites pass, determine whether a standalone invalid index needs to be recreated:

**1. Check for exact valid duplicates**

Never match solely on `indkey`: equal `indkey` arrays miss uniqueness (`indisunique` -- a non-unique valid index does **not** replace an invalid unique index), expression indexes (`0` placeholders in `indkey`), partial-index predicates, operator classes, collations, key vs. `INCLUDE` columns, and access method. Compare the full index structure and inspect both `pg_get_indexdef()` definitions before dropping:

```sql
select
  n.nspname as schema,
  ci.relname as invalid_index,
  t.relname as table_name,
  ci.relkind as index_relkind,
  i.indisunique as is_unique,
  pg_get_indexdef(i.indexrelid) as definition,
  -- Candidate valid indexes with matching structure (verify full definitions, including NULLS NOT DISTINCT on PG 15+)
  (select string_agg(c2.relname || ' (' || pg_get_indexdef(i2.indexrelid) || ')', E'\n')
   from pg_index i2
   join pg_class c2 on c2.oid = i2.indexrelid
   where i2.indrelid = i.indrelid
     and i2.indisvalid
     and c2.relam = ci.relam
     and i2.indisunique = i.indisunique
     and i2.indnkeyatts = i.indnkeyatts
     and i2.indkey = i.indkey
     and i2.indclass = i.indclass
     and i2.indcollation = i.indcollation
     and i2.indoption = i.indoption
     and coalesce(pg_get_expr(i2.indexprs, i2.indrelid), '') = coalesce(pg_get_expr(i.indexprs, i.indrelid), '')
     and coalesce(pg_get_expr(i2.indpred, i2.indrelid), '') = coalesce(pg_get_expr(i.indpred, i.indrelid), '')
  ) as valid_duplicates
from pg_index i
join pg_class ci on ci.oid = i.indexrelid
join pg_class t on t.oid = i.indrelid
join pg_namespace n on n.oid = ci.relnamespace
where not i.indisvalid;
```

**2. Check constraints and standalone uniqueness enforcement**

Check both `pg_constraint` dependencies (primary key, unique, exclusion, and referencing foreign keys) **and** `pg_index.indisunique`: a `CREATE UNIQUE INDEX CONCURRENTLY` starts enforcing uniqueness before its second scan finishes, so if it fails during the second scan, the invalid standalone unique index **continues rejecting duplicate writes** even without a `pg_constraint` row. Arrange equivalent uniqueness enforcement before dropping it:

```sql
select
  c.relname as index_name,
  c.relkind as index_relkind,
  i.indisunique as is_unique,
  con.conname as constraint_name,
  con.contype,
  case con.contype
    when 'p' then 'PRIMARY KEY'
    when 'u' then 'UNIQUE'
    when 'x' then 'EXCLUSION'
    when 'f' then 'FOREIGN KEY'
    else con.contype::text
  end as constraint_type
from pg_index i
join pg_class c on c.oid = i.indexrelid
left join pg_constraint con on con.conindid = i.indexrelid
where not i.indisvalid
  and (con.conname is not null or i.indisunique);
```

**3. Check current query plans and workloads**

Check whether representative queries filter on **or** order by (`ORDER BY ... LIMIT`, even without a `WHERE` clause) the index's columns. A `Seq Scan` on a large table is a signal to investigate, not proof by itself: compare estimated vs. actual selectivity and time representative queries with and without the proposed index (queries returning a large fraction of the table often favor a sequential scan, whereas frequent selective lookups can benefit from an index even on tables with fewer than 10,000 rows):

```sql
-- Get the index definition
select pg_get_indexdef('your_invalid_index'::regclass);

-- Check query plans for representative WHERE and ORDER BY ... LIMIT queries
explain (analyze, buffers) select * from your_table where indexed_column = 'value';
explain (analyze, buffers) select * from your_table order by indexed_column limit 20;
```

**Decision flowchart**

Apply this only after the schema/OID, active-build, partition-attachment, dependency, and equivalent-enforcement checks above. A duplicate does not override those prerequisites. Test representative queries on a disposable clone; `EXPLAIN ANALYZE` executes the query.

```diagram
╭──────────────────────────────╮          ╔═══════════════════╗
│ Active build in progress or  │───YES───►║ WAIT / INVESTIGATE║
│ parent or attached child?    │          ║   PARENT INDEX    ║
╰──────────────┬───────────────╯          ╚═══════════════════╝
               │
               NO
               │
               ▼
╭──────────────────────────────╮          ╔═══════════════════╗
│ Exact valid duplicate exists │───YES───►║    DROP INDEX     ║
│ (unique/pred/expr/opclass)?  │          ║    (Duplicate)    ║
╰──────────────┬───────────────╯          ╚═══════════════════╝
               │
               NO
               │
               ▼
╭──────────────────────────────╮          ╔═══════════════════╗
│ Backs constraint (p/u/x/f)   │───YES───►║ RECREATE / KEEP   ║
│ or standalone indisunique?   │          ║   ENFORCEMENT     ║
╰──────────────┬───────────────╯          ╚═══════════════════╝
               │
               NO
               │
               ▼
╭──────────────────────────────╮          ╔═══════════════════╗
│ Frequent selective WHERE or  │───YES───►║  TEST & RECREATE  ║
│ ORDER BY ... LIMIT benefits? │          ║  (verify timing)  ║
╰──────────────┬───────────────╯          ╚═══════════════════╝
               │
               NO
               │
               ▼
       ╔════════════════╗
       ║   DROP INDEX   ║
       ║    (Monitor)   ║
       ╚════════════════╝
```

*Important limitations on concurrent index commands:*
- Prefer `DROP INDEX CONCURRENTLY` and `REINDEX INDEX CONCURRENTLY` for ordinary indexes so reads and writes stay unblocked, and always run them **outside an explicit transaction block**.
- `DROP INDEX CONCURRENTLY` is rejected for partitioned parent indexes (`relkind = 'I'`) and for indexes supporting `PRIMARY KEY`, `UNIQUE`, or `EXCLUSION` constraints.
- `REINDEX INDEX CONCURRENTLY` is rejected for indexes backing `EXCLUSION` constraints, and still takes `ShareUpdateExclusiveLock` on the table (blocking concurrent schema changes while running).

---

## What to do

Insert-ready invalid indexes are not inert -- they actively add overhead. The next time you spot one, inspect and clean it up promptly:

1. **Inspect before dropping** -- check `pg_stat_progress_create_index` (exclude active builds), `pg_class.relkind` (partitioned parents), `pg_inherits` (attached children), `pg_constraint` dependencies, and standalone `indisunique` enforcement; then drop supported invalid indexes with `DROP INDEX CONCURRENTLY` outside a transaction block (or rename with `ALTER INDEX ... RENAME TO` if you need to unblock a migration name collision temporarily).
2. **Monitor safely** -- use a role authorized to see progress (for example, `pg_read_all_stats`). Exclude active builds/rebuilds by **current database and parent table**, not only index OID: `REINDEX CONCURRENTLY` can report the original OID while its replacement is invalid. This intentionally defers alerts for all indexes on that table. Recheck after progress ends, and confirm an index remains invalid before acting; a count is not authorization to drop it:
   ```sql
   select count(*)
   from pg_index i
   where not i.indisvalid
     and not exists (
       select 1
       from pg_stat_progress_create_index p
       where p.datid = (select oid from pg_database where datname = current_database())
         and p.relid = i.indrelid
     );
   ```
3. **Investigate** -- check Postgres logs to understand why the original `CREATE INDEX CONCURRENTLY` or `REINDEX INDEX CONCURRENTLY` failed (timeout, deadlock, duplicate key, or disk space).

Check your database for invalid indexes in 2 minutes -- [PostgresAI](https://console.postgres.ai) is free to start.

[![pgTrue fact-check](https://pgtrue.postgres.ai/badge/01a25422-e6fd-74ef-b7fe-1cd15aadd18a/radar.svg?v=13)](https://pgtrue.postgres.ai/shared/brief/01a25422-e6fd-74ef-b7fe-1cd15aadd18a)
