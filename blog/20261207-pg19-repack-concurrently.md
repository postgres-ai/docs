---
title: "Postgres 19 REPACK (CONCURRENTLY): benchmarks against pg_repack and pg_squeeze"
date: 2026-12-07 09:00:00
slug: 20261207-pg19-repack-concurrently
authors: [nik]
description: "Postgres 19 adds built-in online table compaction. We benchmarked REPACK (CONCURRENTLY) against pg_repack and pg_squeeze under load, long blockers, and autovacuum."
image: /assets/blog/20261207-repack-og.png
hide_cover_image: true
tags: [Postgres insights, PostgreSQL 19, bloat, REPACK, pg_repack, benchmarks, Postgres.FM]
---

import ProductBridgeCard from '@site/src/components/ProductBridgeCard'

import { BlogFigure } from '@site/src/components/BlogFigure'

<div className="pgai-longread">

<div className="pgai-hero">
<p className="pgai-hero-deck">Postgres 19 brings online table compaction into core with REPACK (CONCURRENTLY). We ran 35 benchmarks against pg_repack, pg_squeeze, and pgcompacttable under real traffic, long blockers, and autovacuum to see where it wins and where it can still hurt production.</p>
</div>

<p className="pgai-lede">In our Postgres 19.0 tests, <code>REPACK (CONCURRENTLY)</code> was faster than <code>pg_repack</code>, kept slot lag 336x smaller than <code>pg_squeeze</code> on local NVMe, and handled autovacuum cleanly. Three gaps remain on busy tables: no I/O throttling, blocking cutover hold time under heavy writes, and a single-attempt final <code>ACCESS EXCLUSIVE</code> lock that -- depending on <code>lock_timeout</code> -- can either cause an outage or discard hours of work.</p>

Key results from 35 verified runs of [`REPACK (CONCURRENTLY)`](https://www.postgresql.org/docs/19/sql-repack.html), [`pg_repack`](https://github.com/reorg/pg_repack), [`pg_squeeze`](https://github.com/cybertec-postgresql/pg_squeeze), and [`pgcompacttable`](https://github.com/dataegret/pgcompacttable) on [DBLab Forge](/products/dblab-forge) (our system for running automated, full-scale Postgres experiments):

1. **Faster compaction and 336x smaller slot lag (Case T1).** At 5,000 TPS on a 13.02 GiB table (local NVMe), `REPACK (CONCURRENTLY)` finished in 47.7 s (`pg_squeeze` 65.6 s, `pg_repack` 85.2 s) with 15.7 MiB peak slot lag vs 5,270.4 MiB for `pg_squeeze`. At cutover, however, holding `ACCESS EXCLUSIVE` for final catch-up caused 5 s at 0 TPS (`pg_squeeze` 8 s, `pg_repack` 0 s).
2. **17x faster at 30,000 TPS, but no throttling yet (Case T3).** On a 23.94 GiB table, `REPACK` finished in 61.2 s vs 1,046.4 s for `pg_repack` (which missed the 600 s load window). Without throttling, `REPACK` hit `LWLock:WALWrite` mid-copy, degrading OLTP for 19 s (36,021 missed tx).
3. **One slow query can freeze traffic -- or discard hours of work (Case F1).** With `lock_timeout = 0`, a 60 s `SELECT` froze OLTP at 0.0 TPS for 57 s. With `lock_timeout = '2s'`, `REPACK` aborted after 2 s of waiting and discarded 100% of the copy (0 retries).
4. **Clean autovacuum handling (Case F2).** `REPACK` kept OLTP steady at ~2,000 TPS against both regular and wraparound autovacuum, while `pg_repack --no-kill-backend --wait-timeout 45` dropped OLTP to ~16 TPS for 44 to 45 s, gave up on the table, and exited 0.

Full data is in our [DBLab Forge study brief](https://console.postgres.ai/shared/brief/01a22e1d-4f42-7e46-996e-6664e89d0fc2). Kirk Wolak and I also discussed these findings in [Postgres.FM episode 199](https://postgres.fm/episodes/postgres-19-repack-concurrently-rip-pg_repack):

<figure>

<iframe
  style={{ display: 'block', width: '100%', aspectRatio: '16 / 9', border: 0 }}
  src="https://www.youtube-nocookie.com/embed/Xl6sYpE8U6A"
  title="Postgres.FM episode 199: Postgres 19 REPACK (CONCURRENTLY): RIP pg_repack?"
  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
  referrerPolicy="strict-origin-when-cross-origin"
  allowFullScreen
></iframe>

<figcaption>Postgres.FM episode 199, with Kirk Wolak. Full links are on the <a href="https://postgres.fm/episodes/postgres-19-repack-concurrently-rip-pg_repack">episode page</a>.</figcaption>

</figure>

</div>

<!--truncate-->

<div className="pgai-longread">

## A bit of history

`VACUUM FULL` and `CLUSTER` hold `ACCESS EXCLUSIVE` for the entire rewrite, blocking every read and write. Third-party tools worked around that in three ways: [`pg_repack`](https://github.com/reorg/pg_repack) logs concurrent changes via a trigger and delta table. [`pg_squeeze`](https://github.com/cybertec-postgresql/pg_squeeze) (by Antonín Houska) streams changes via logical decoding. [`pgcompacttable`](https://github.com/dataegret/pgcompacttable) (a Perl tool by [Maxim Boguk](/blog/authors/maxim)) moves live tuples in small batches so `VACUUM` can truncate trailing pages.

<BlogFigure n={1} src="/assets/blog/20261207-repack-fig0-timeline.svg" variants alt="Historical timeline of Postgres table bloat removal tools from 2002 to 2026. In core: 2002 lazy VACUUM (PG 7.2), 2010 VACUUM FULL rewrite (PG 9.0), 2026 REPACK (CONCURRENTLY) (PG 19). Third-party: 2008 pg_reorg (NTT), 2012 pg_repack (fork of pg_reorg), 2014 pgcompacttable by Maxim Boguk, 2016 pg_squeeze by Antonin Houska.">

**25 years of fighting table bloat in Postgres.** Online compaction lived in third-party extensions and scripts for 18 years before `REPACK (CONCURRENTLY)` landed in Postgres 19 core.

</BlogFigure>

## How REPACK (CONCURRENTLY) works

Postgres 19 `REPACK (CONCURRENTLY)` -- authored by Antonín Houska, Mihail Nikalayeu, and Álvaro Herrera in [the Postgres 19 commit](https://github.com/postgres/postgres/commit/28d534e2ae0) -- brings logical-decoding compaction into core:

```sql
set lock_timeout = '2s';
repack (concurrently) public.my_bloated_table;
```

Postgres holds `SHARE UPDATE EXCLUSIVE` on the table and its TOAST relation, copies visible rows into a transient heap, and rebuilds all indexes (each index can use `max_parallel_maintenance_workers`, one index at a time). Meanwhile, a background worker decodes concurrent writes into `base/pgsql_tmp/pgsql_tmp<pid>.<n>.fileset/`. Postgres replays them in two passes: first under `SHARE UPDATE EXCLUSIVE`, then a final pass under `ACCESS EXCLUSIVE` ([`repack.c:3510-3527`](https://github.com/postgres/postgres/blob/REL_19_0/src/backend/commands/repack.c#L3510-L3527)) right before swapping relfilenodes.

<div className="pgai-table">

| Tool | Mechanism | WAL | Extra disk | Cutover lock | Final lock retry |
|---|---|---|---|---|---|
| `REPACK (CONCURRENTLY)` | Core logical worker | `>= replica` | ~1x + temp | `ACCESS EXCLUSIVE` | No |
| `pg_repack` `1.5.3` | Trigger + delta table | Any | ~1x + delta | `ACCESS EXCLUSIVE` | Yes (client loop) |
| `pg_squeeze` `1.9` | Extension decoding | `>= replica` | ~1x + slot | `ACCESS EXCLUSIVE` | No on wait; catch-up retries |
| `pgcompacttable` `1.0.14` | In-place moves | Any | Minimal | `VACUUM` truncate | N/A |

</div>

Because `REPACK` advances its internal slot continuously, slot lag peaked at just 15.7 MiB in Case T1 (5,000 TPS, local NVMe) vs 5,270.4 MiB for `pg_squeeze` (336x smaller). On slower storage, lag can still grow: our exploratory Case T2 run on a 141.9 MiB/s network volume peaked at 4.70 GiB.

<BlogFigure n={2} src="/assets/blog/20261206-repack-fig2b-slotlag.svg" variants alt="Peak logical replication slot lag at 5,000 TPS on a 13.02 GiB table on local NVMe in Postgres 19.0. pg_squeeze climbs to 5,270.4 MiB over 65.6 s while REPACK (CONCURRENTLY) peaks at 15.7 MiB over 47.7 s (336x smaller), well below an example max_slot_wal_keep_size = 1GB threshold.">

**REPACK kept logical slot lag 336x smaller than pg_squeeze in Case T1 (5,000 TPS, local NVMe).** Setting `max_slot_wal_keep_size` guards disk space, though falling behind that cap invalidates the slot and aborts the repack, discarding all copied work.

</BlogFigure>

## Throughput and the 30,000 TPS trade-off

On our 13.02 GiB table (66.7% bloat, compacted to ~4.2 GiB), `REPACK (CONCURRENTLY)` finished first at every write rate in Case T1. `pgcompacttable` used minimal extra disk (0.07 to 0.13 GiB) but reclaimed only 0.73 to 0.75 GiB in 10 minutes because it is built for slow background work.

<BlogFigure n={3} src="/assets/blog/20261206-repack-fig1-walltime.svg" variants alt="Grouped bar chart of compaction wall time by concurrent OLTP write rate on a 13.02 GiB bloated table in Postgres 19.0. REPACK (CONCURRENTLY): 27.3s idle, 24.2s at 500 TPS, 32.7s at 2,500 TPS, 47.7s at 5,000 TPS. pg_squeeze: 39.4s, 33.1s, 44.6s, 65.6s. pg_repack: 35.1s, 32.5s, 45.0s, 85.2s.">

**REPACK finished first at every write rate in Case T1** (500 TPS ran slightly faster than idle due to normal I/O variance). At 5,000 TPS, holding `ACCESS EXCLUSIVE` for final catch-up caused 5 s at 0 TPS (`pg_squeeze` 8 s, `pg_repack` 0 s).

</BlogFigure>

In Case T3 on a 23.94 GiB table under 30,000 TPS (600 s load window, 32 vCPU), `REPACK` finished in 61.2 s. That is 17x faster than `pg_repack`, which took 1,046.4 s and ran its last 446 s and cutover after load stopped. Without built-in throttling, `REPACK` saturated WAL writes mid-copy under `LWLock:WALWrite`, degrading OLTP for 19 s (36,021 missed tx) before flushing at 74,986 TPS after swap.

<BlogFigure n={4} src="/assets/blog/20261206-repack-fig2-t3-30ktps.svg" variants alt="Measured 1-second TPS trace at 30,000 TPS on a 23.94 GiB table in Postgres 19.0. REPACK (CONCURRENTLY) finishes in 61.2 s (17x faster than pg_repack at 1,046.4 s), hits LWLock:WALWrite mid-copy (19 s OLTP dip, 36,021 missed tx), briefly drops to 0 TPS at swap, and flushes at 74,986 TPS. pg_repack stays steady with 0 missed tx but runs 446 s past the 600 s load window.">

**Measured 1 s TPS at 30,000 TPS (Case T3).** `REPACK` is 17x faster but hits `LWLock:WALWrite` mid-copy because Postgres 19 has no I/O or WAL throttling option yet.

</BlogFigure>

In one exploratory, unverified large-table run (Case T2, 4 TB network volume at 141.9 MiB/s), `REPACK` compacted 901.2 GiB to 318.3 GiB in 5.32 hours (972.7 GiB WAL, 4.70 GiB peak slot lag). Post-load catch-up of a 1.13M-update backlog replayed ~666 updates/s in the single steering session, so catch-up falls behind if writes outpace single-threaded replay.

## Locking, long queries, and the late-arriving blocker trap

Every swap-based compaction tool needs `ACCESS EXCLUSIVE` at cutover. While it waits behind an older query, every new query on the table queues behind it. Even with no blocker, `REPACK` holds `ACCESS EXCLUSIVE` during pass-2 catch-up with no hold-time cap (unlike `pg_squeeze`'s `squeeze.max_xlock_time`).

In Case F1 (0.91 GiB table, 2,000 TPS, 60 s `SELECT`, 1 run per arm):

- **`REPACK` (`lock_timeout = 0`):** Froze OLTP at 0.0 TPS for 57 s (104,253 missed tx).
- **`pg_repack --no-kill-backend --wait-timeout 90`:** Blocked at *setup* during trigger install, collapsing OLTP to ~16 TPS for 58 s as 16 clients snuck ~1 tx/s through between 1 s retry cycles. Default `pg_repack` cancels blockers only *after* `--wait-timeout` (60 s default), so it stalls just as long -- the real difference is blocking at setup instead of losing a completed copy.
- **`REPACK` (`lock_timeout = '2s'`):** In an unverified 0-TPS check, it aborted at 3.42 s (copy + 2 s wait) and threw away 100% of the copy.

<BlogFigure n={5} src="/assets/blog/20261206-repack-fig3-blocker-f1.svg" variants alt="Lock Gantt and schematic Active Session History (ASH) for Case F1 (REPACK CONCURRENTLY with lock_timeout=0 under a 60-second SELECT at 2,000 TPS). REPACK waits 57 s for ACCESS EXCLUSIVE while all 16 OLTP clients and REPACK wait on Lock:relation (0.0 TPS).">

**Lock Gantt and schematic ASH under a 60 s SELECT (`lock_timeout = 0`).** Once `REPACK` requests `ACCESS EXCLUSIVE`, all 16 OLTP clients queue behind it on `Lock:relation` for 57 s. `lock_timeout = '2s'` caps lock *waiting* (not cutover hold time), and with 0 retries any timeout discards 100% of the copy.

</BlogFigure>

As Kirk Wolak pointed out on air, checking `pg_stat_activity` before starting is not enough: on a 5-hour repack, a reporting `SELECT` or `idle in transaction` session arriving five minutes before swap will trigger `lock_timeout` at [`repack.c:3476`](https://github.com/postgres/postgres/blob/REL_19_0/src/backend/commands/repack.c#L3476-L3504) and wipe out hours of work. I proposed [adding a warning to the Postgres 19 docs](https://www.postgresql.org/message-id/CAM527d_Uc0yRTBHQWCz5vGg+pOeGxW7Bt5hkcirLmSCntCD6Qg@mail.gmail.com) so operators know before hitting this in production.

## Autovacuum collisions and pg_repack's lock-retry trap

We tested both regular and wraparound-prevention autovacuum in Case F2 (0.91 GiB, 2,000 TPS, `deadlock_timeout = '1s'`, `lock_timeout = 0` for `REPACK`, `--no-kill-backend --wait-timeout 45` for `pg_repack`, 1 run per arm).

- **`REPACK (CONCURRENTLY)`:** Requests `SHARE UPDATE EXCLUSIVE` (does not block OLTP). It auto-canceled regular autovacuum at 1,000.1 ms and finished in 2.74 s; against wraparound autovacuum, it waited 86.1 s harmlessly while OLTP stayed near 2,000 TPS, then compacted in 87.5 s total.
- **`pg_repack`:** Requests `ACCESS EXCLUSIVE` at setup with `lock_timeout = Min(1000, i * 100)` ms ([`pg_repack.c:1975`](https://github.com/reorg/pg_repack/blob/ver_1.5.3/bin/pg_repack.c#L1970-L1985)). The 1,000 ms cap ties `deadlock_timeout = '1s'` exactly, so `CHECK_FOR_INTERRUPTS()` raises `lock_timeout` before `proc.c` can send `SIGINT` to regular autovacuum. `pg_repack` hammered `ACCESS EXCLUSIVE` for the full 44 to 45 s timeout (collapsing OLTP to ~16 TPS), gave up on the table, and exited 0. Even default `pg_repack` stalls for its full `--wait-timeout` (60 s) before canceling autovacuum.

<BlogFigure n={6} src="/assets/blog/20261206-repack-fig4-autovacuum-f2.svg" variants alt="Measured 1-second OLTP TPS under regular and wraparound-prevention autovacuum (Case F2, 2,000 TPS target). REPACK (CONCURRENTLY) stays steady near 2,000 TPS in both runs, while pg_repack (--no-kill-backend --wait-timeout 45) collapses OLTP to ~16 TPS for 44-45 s, skips the table, and exits 0.">

**Measured 1 s OLTP TPS under autovacuum (Case F2).** `REPACK` kept traffic steady near 2,000 TPS in both modes, while `pg_repack` dropped OLTP to ~16 TPS for its full 45 s wait timeout and exited 0.

</BlogFigure>

Neither tool allows autovacuum to start mid-run because both hold `SHARE UPDATE EXCLUSIVE` continuously until swap (`pg_repack` on `conn2`). That prevents autovacuum from ambushing cutover, though dead tuples and wraparound age keep climbing during multi-hour repacks.

## Limits to know first

Before running `REPACK (CONCURRENTLY)` on a big table in Postgres 19:

1. **No final-lock retry & unbounded cutover hold.** `lock_timeout` discards 100% of the copy on any late blocker ([`repack.c:3476`](https://github.com/postgres/postgres/blob/REL_19_0/src/backend/commands/repack.c#L3476-L3504)), and pass-2 catch-up under `ACCESS EXCLUSIVE` has no hold-time cap (5 s at 0 TPS under 5,000 TPS).
2. **No I/O or WAL throttling.** Runs at full disk speed (19 s `LWLock:WALWrite` dip at 30,000 TPS).
3. **Not MVCC-safe for long snapshots.** A `REPEATABLE READ` or `SERIALIZABLE` snapshot taken before `REPACK` commits (that had not yet locked the table) can see an empty table after swap (same as `pg_squeeze`; `pg_repack` narrows this via `SQL_XID_ALIVE`).
4. **`xmin`/`xid` pinning.** Holds `backend_xmin` and `backend_xid` on the session, plus `catalog_xmin` on the internal slot (blocking catalog `VACUUM` across all databases).
5. **Eligibility.** Requires a primary key or `REPLICA IDENTITY` index -- not deferrable PKs, and not `FULL` or `NOTHING` without an index. Refuses partitioned parents, matviews, unlogged, temporary, TOAST, and catalog tables, non-heap AMs, and transaction blocks; consumes one `max_repack_replication_slots` slot.
6. **Spill bytes hidden in SQL.** `pg_stat_progress_repack` tracks phases and tuples, while decoded changes spill into `base/pgsql_tmp/pgsql_tmp<pid>.<n>.fileset/` under the steering backend's PID ([`repack.c:698-703`](https://github.com/postgres/postgres/blob/REL_19_0/src/backend/commands/repack.c#L698-L703), [`4043`](https://github.com/postgres/postgres/blob/REL_19_0/src/backend/commands/repack.c#L4043)). `pg_ls_tmpdir()` skips `.fileset` directories, and `pg_stat_database.temp_bytes` stays 0 until unlink at the end of `REPACK`.
7. **Extreme-scale ceiling (`104,857,600` writes).** As documented in [`repack.sgml`](https://github.com/postgres/postgres/blob/REL_19_0/doc/src/sgml/ref/repack.sgml#L329-L335), `comboCids[]` hits the 1 GiB `repalloc()` limit at 104.8M concurrent `UPDATE`/`DELETE` row ops in one run ([`repack.c:2855-2923`](https://github.com/postgres/postgres/blob/REL_19_0/src/backend/commands/repack.c#L2855-L2923), [`combocid.c:241-248`](https://github.com/postgres/postgres/blob/REL_19_0/src/backend/utils/time/combocid.c#L241-L248)), outside `maintenance_work_mem`. That is rare in practice -- roughly 5,800 writes/s on one table for 5 hours straight.

Monitor progress and horizons in SQL (plus `du -sh "$PGDATA"/base/pgsql_tmp/pgsql_tmp*.fileset` on the host):

```sql
select pid, relid::regclass as table_name, phase,
       heap_blks_scanned, heap_blks_total, index_rebuild_count
from pg_stat_progress_repack;

select pid, state, backend_xid, backend_xmin, query
from pg_stat_activity where query ilike '%repack%';

select slot_name, xmin, catalog_xmin,
       pg_wal_lsn_diff(pg_current_wal_lsn(), restart_lsn) as lag_bytes
from pg_replication_slots where slot_name like 'pg_repack_%';
```

## What to do today

1. **Run a priority-based terminator script alongside `REPACK` on large tables.** Watch `pg_locks` / `pg_stat_activity` when `REPACK` waits on a lock: cancel lower-priority blockers (ad-hoc reports, non-urgent autovacuum) to unblock `REPACK` before traffic piles up, or cancel `REPACK` if the blocker has higher priority.
2. **Set `lock_timeout` and schedule during low write rates.** Use `SET lock_timeout = '2s';` (strictly > `deadlock_timeout = '1s'` so regular autovacuum cancels cleanly), or a 10 to 15 s safety-net timeout if you run a terminator script. Low write traffic also keeps cutover hold time short.
3. **Keep long queries and transactions out of the window -- any isolation level.** Any long `READ COMMITTED` `SELECT`, `pg_dump`, or `idle in transaction` session can block the final swap (and `REPEATABLE READ` / `SERIALIZABLE` snapshots also risk seeing an empty table).
4. **Set `temp_file_limit` and size disk + WAL headroom.** PG 19.0 already propagates `temp_file_limit` to the decoding worker ([`repack.c:3850`](https://github.com/postgres/postgres/blob/REL_19_0/src/backend/commands/repack.c#L3850)). Plan for ~1x compacted size, spill headroom, and heavy WAL (Case T2 wrote 972.7 GiB of WAL with `wal_compression = off` and `full_page_writes = on`).
5. **Run `VACUUM (ANALYZE)` right after compaction.** Even `REPACK (CONCURRENTLY, ANALYZE)` leaves the Visibility Map empty (`relallvisible = 0`), forcing heap fetches on index-only scans until `VACUUM` runs; `ANALYZE` refreshes `pg_stats.correlation`.

## Already happening -- and ideas for Postgres 20

- **Committed to Postgres 20 (`master`):** [logical decoding setup phases](https://github.com/postgres/postgres/commit/51ae21aa31) in `pg_stat_progress_repack`, and [refactoring `REPACK`'s existing unrelated-table filtering](https://github.com/postgres/postgres/commit/f7f7101e7a) (`change_useless_for_repack()` in PG 19.0) into a generic output-plugin callback.
- **Backported for Postgres 19.1:** [parallel build fix for exclusion constraint indexes](https://github.com/postgres/postgres/commit/a2dad10797).
- **Active on `pgsql-hackers` / CommitFest:** [CF 7369](https://commitfest.postgresql.org/patch/7369/) ([thread](https://www.postgresql.org/message-id/flat/CAGRkXqQTRvmJJBjLmLa0boO1S78nz46s=B3htYMFTkSW-FS18Q@mail.gmail.com)) by Shihao Zhong (with follow-up patches by Antonín Houska) targets non-blocking final lock waits; I also [proposed a warning for the Postgres 19 docs](https://www.postgresql.org/message-id/CAM527d_Uc0yRTBHQWCz5vGg+pOeGxW7Bt5hkcirLmSCntCD6Qg@mail.gmail.com) in the same thread.
- **Still open for PG 20+:** live `.fileset` spill bytes in `pg_stat_progress_repack`, and write/WAL pacing during table copy and index rebuilds. Throttling is not trivial because the copy uses tuple-by-tuple `heap_insert` rather than `VACUUM`'s page loop, yet it would be great to have so compaction does not saturate disk or WAL I/O on busy OLTP servers.

## Wrapping up

Postgres 19 `REPACK (CONCURRENTLY)` is a major step forward -- built into core, much faster than `pg_repack`, clean under autovacuum, and tiny slot lag on fast storage. On large, busy tables, treat it carefully: run a priority-based terminator script (or `lock_timeout` plan), pick a low-write window, and follow up with `VACUUM (ANALYZE)`.

This entire 35-run study was executed by DBLab Forge on my request. You can browse every run, chart, and wait-event breakdown in the [full DBLab Forge HTML report](https://console.postgres.ai/shared/brief/01a22e1d-4f42-7e46-996e-6664e89d0fc2).

<ProductBridgeCard
  title="Rehearse repack and track its limits"
  links={[
    {"href": "/docs/monitoring/cliffs-and-walls", "label": "Cliffs & Walls"},
    {"href": "https://console.postgres.ai/addorg", "label": "14-day free trial, no card required"},
    {"href": "/products/dblab_engine", "label": "DBLab Engine"},
    {"href": "/products/dblab-forge", "label": "DBLab Forge"},
  ]}
>
  Use thin clones to rehearse repack, track bloat and lock waits with Cliffs & Walls, and test workload limits with DBLab Forge.
</ProductBridgeCard>

Have an idea for a Postgres 19 or 20 behavior we should stress-test next? Reach out to me on [X](https://x.com/samokhvalov) or [LinkedIn](https://www.linkedin.com/in/samokhvalov/). And if your team is dealing with heavy bloat, zero-downtime migrations, upgrades, or complex Postgres performance problems, [talk to us at PostgresAI](/consulting) -- we'd love to help.

<details>
<summary>DBLab Forge research appendix: method and references</summary>

**Method**

- **Software:** PostgreSQL 19.0, `pg_repack` `ver_1.5.3`, `pg_squeeze` `1.9` (built from `cybertec-postgresql/pg_squeeze` source for PG 19), `pgcompacttable` `1.0.14`.
- **Case T1 (20 verified runs):** 8 vCPU, 32 GiB RAM, local NVMe, `MemoryMax=2G`, `shared_buffers = 512MB`, `maintenance_work_mem = 512MB`, `max_parallel_maintenance_workers = 2`, `wal_level = replica`, `max_wal_size = 32GB`, `checkpoint_timeout = 10min`, `wal_compression = off`, `full_page_writes = on`, `synchronous_commit = on`. 13.02 GiB table (66.7% bloat -> ~4.2 GiB) at 0, 500, 2,500, and 5,000 TPS.
- **Case T2 (1 unverified run):** 8 vCPU, 32 GiB RAM, 4 TB network volume (141.9 MiB/s), `shared_buffers = 8GB`, `maintenance_work_mem = 2GB`, `max_parallel_maintenance_workers = 4`, `wal_level = replica`, `max_wal_size = 64GB`, `checkpoint_timeout = 15min`, `wal_compression = off`, `full_page_writes = on`, `synchronous_commit = on`. 901.2 GiB -> 318.3 GiB in 5.32 h (972.7 GiB WAL, 4.70 GiB peak slot lag; ~666 updates/s post-load replay of 1.13M-update backlog after 224 TPS load stopped).
- **Case T3 (9 verified runs):** 32 vCPU, 128 GiB RAM, `shared_buffers = 32GB`, `maintenance_work_mem = 2GB`, `max_parallel_maintenance_workers = 4`, `wal_level = replica`, `max_wal_size = 32GB`, `checkpoint_timeout = 15min`, `wal_compression = lz4`. 23.94 GiB table at 30,000 TPS for a 600 s load window.
- **Case F1 (2 verified runs, 1 per arm):** 32 vCPU, 128 GiB RAM (same config as Case T3). 0.91 GiB table at 2,000 TPS with a 60 s `SELECT` (`pg_repack` with `--no-kill-backend --wait-timeout 90`). The `lock_timeout = '2s'` abort (3.42 s) was an unverified 0-TPS check.
- **Case F2 (4 verified runs, 1 per arm):** 8 vCPU, 32 GiB RAM, `wal_level = replica`, `deadlock_timeout = 1s`. 0.91 GiB table at 2,000 TPS, regular and wraparound autovacuum (`pg_repack` with `--no-kill-backend --wait-timeout 45`).
- **Edge tests:** 10 checks covering `comboCids[]`, `pg_stat_progress_repack`, `pg_ls_tmpdir()`, `.fileset` spill, `wal_level = replica`, and MVCC visibility.
- **Full evidence:** [DBLab Forge study brief (v30)](https://console.postgres.ai/shared/brief/01a22e1d-4f42-7e46-996e-6664e89d0fc2).

**References**

- [DBLab Forge brief: Postgres 19 REPACK (CONCURRENTLY) study](https://console.postgres.ai/shared/brief/01a22e1d-4f42-7e46-996e-6664e89d0fc2)
- Álvaro Herrera, ["Squeezing tables with Postgres 19"](https://www.enterprisedb.com/blog/squeezing-tables-postgres-19) (EDB blog)
- Álvaro Herrera and Antonín Houska, ["Table Repacking, done right"](https://www.postgresql.eu/events/pgconfeu2025/sessions/session/7094/slides/772/herrera-houska-repack-2025.pdf) (PGConf.EU 2025 slides)
- PostgreSQL 19 [`repack.sgml`](https://github.com/postgres/postgres/blob/REL_19_0/doc/src/sgml/ref/repack.sgml#L299-L379) and [`repack.c`](https://github.com/postgres/postgres/blob/REL_19_0/src/backend/commands/repack.c#L3462-L3527)
- `pg_repack` `ver_1.5.3` ([`pg_repack.c:1975`](https://github.com/reorg/pg_repack/blob/ver_1.5.3/bin/pg_repack.c#L1970-L1985))
- [Commitfest 7369](https://commitfest.postgresql.org/patch/7369/) and [`pgsql-hackers` docs warning proposal](https://www.postgresql.org/message-id/CAM527d_Uc0yRTBHQWCz5vGg+pOeGxW7Bt5hkcirLmSCntCD6Qg@mail.gmail.com)

</details>

</div>
