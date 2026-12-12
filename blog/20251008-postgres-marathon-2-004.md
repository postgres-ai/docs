---
title: "#PostgresMarathon 2-004: Fast-path locking explained"
date: 2025-10-08
authors: nik
tags: [Postgres insights, PostgresMarathon, internals, locks, lockmanager]
image: /assets/blog/20251008-postgres-marathon-2-004-cover.png
---

After [2-003](/blog/20251007-postgres-marathon-2-003), [@ninjouz](https://x.com/ninjouz) asked on X:

> If fast-path locks are stored separately, how do other backends actually check for locks?

The answer reveals why fast-path locking is so effective - and why PG 18's improvements matter so much in practice. // See lmgr/README, the part called ["Fast Path Locking"](https://github.com/postgres/postgres/blob/9ea4a2b4f1cccba37935522920a933c67421476b/src/backend/storage/lmgr/README#L257-L335).

Remember from [2-002](/blog/20251005-postgres-marathon-2-002): when you `SELECT` from a table, Postgres acquires `AccessShareLock` on the table during parse analysis and on all of its indexes during planning. All of these locks go into shared memory, protected by LWLocks. On multi-core systems doing many simple queries (think PK lookups), backends constantly fight over the same LWLock partition. Classic bottleneck.

Instead of always going to shared memory, each backend gets its own private array to store a limited number of "weak" locks (AccessShareLock, RowShareLock, RowExclusiveLock).

<!--truncate-->

<aside className="article-corrections" aria-label="Article corrections">

<details>
<summary>6 corrections made on <time dateTime="2026-12-08">2026-12-08</time></summary>

<p className="article-corrections-topic">OID clustering can overflow one fast-path group at 17 relations</p>

<div className="article-corrections-pair">
<div className="article-corrections-removed">

**− Removed**

What if the workload has unfortunate OID patterns that cause clustering? Nope -- the prime number multiplication spreads even consecutive OIDs across groups effectively.

</div>
<div className="article-corrections-added">

**+ Added**

Consecutive OIDs spread across groups, but multiplying by `49157` preserves equality modulo the power-of-2 group count (`49157 % 4 == 1`). With PG 18's default 4 groups of 16 slots, 17 distinct relations whose OIDs are spaced 4 apart all map to one group and the 17th spills to the main lock table even while 48 slots stay free.

</div>
</div>

<p className="article-corrections-topic">Fast-path eligibility depends on lock mode, not SQL command</p>

<div className="article-corrections-pair">
<div className="article-corrections-removed">

**− Removed**

While DDL operations or explicit LOCK TABLE commands create conflicts, so locks for them never go to the fast-path slots.

</div>
<div className="article-corrections-added">

**+ Added**

Fast-path eligibility depends on the requested lock mode (`< ShareUpdateExclusiveLock` on an unshared relation), not the SQL command name: explicit `LOCK TABLE` in a weak mode (`ACCESS SHARE`) and weak auxiliary DDL locks (such as `AccessShareLock` on the parent during `ALTER TABLE ... NO INHERIT`) can still use fast-path slots.

</div>
</div>

<p className="article-corrections-topic">Prepared statements only skip index locking when reusing a generic plan</p>

<div className="article-corrections-pair">
<div className="article-corrections-removed">

**− Removed**

extra indexes always slightly slow down SELECTs, unless prepared statements are used

</div>
<div className="article-corrections-added">

**+ Added**

Extra indexes slightly slow down `SELECT`s whenever planning runs, unless a prepared statement reuses a cached generic plan (`plan_cache_mode = auto` runs 5 custom plans first and may keep choosing custom plans afterward).

</div>
</div>

<p className="article-corrections-topic">LockFastPath waits on per-backend fpInfoLock</p>

<div className="article-corrections-pair">
<div className="article-corrections-removed">

**− Removed**

No contention, because each backend has its own lock.

</div>
<div className="article-corrections-added">

**+ Added**

Concurrent weak-lock acquisitions avoid contention with each other, but strong-lock transfers and `pg_locks` scans still acquire each backend's `fpInfoLock` (`LWLock:LockFastPath` waits).

</div>
</div>

<p className="article-corrections-topic">Parse analysis locks the table; planning locks the indexes</p>

<div className="article-corrections-pair">
<div className="article-corrections-removed">

**− Removed**

Postgres locks not just the table but ALL its indexes with AccessShareLock during planning.

</div>
<div className="article-corrections-added">

**+ Added**

Postgres acquires `AccessShareLock` on the table during parse analysis (`parserOpenTable`) and on all of its indexes during planning (`get_relation_info`).

</div>
</div>

<p className="article-corrections-topic">PostgreSQL 19 default max_locks_per_transaction</p>

<div className="article-corrections-pair">
<div className="article-corrections-removed">

**− Removed**

in PG18+ when `max_locks_per_transaction` is decreased from default 64 to 16

</div>
<div className="article-corrections-added">

**+ Added**

Scoped the default 64 (4 groups) to PG 18 and noted that PG 19 raised the default `max_locks_per_transaction` to 128 (8 groups).

</div>
</div>

Verified against PostgreSQL 18.0 and 19.0 source ([`lock.c`](https://github.com/postgres/postgres/blob/REL_18_0/src/backend/storage/lmgr/lock.c#L214-L272), [`postinit.c` (PG 18)](https://github.com/postgres/postgres/blob/REL_18_0/src/backend/utils/init/postinit.c#L592-L596), [`postinit.c` (PG 19)](https://github.com/postgres/postgres/blob/REL_19_0/src/backend/utils/init/postinit.c#L603), [`lockcmds.c`](https://github.com/postgres/postgres/blob/REL_18_0/src/backend/commands/lockcmds.c#L54-L57), [`parse_relation.c`](https://github.com/postgres/postgres/blob/REL_18_0/src/backend/parser/parse_relation.c#L1511-L1518)) and [pgTrue audit report](https://pgtrue.postgres.ai/shared/brief/01a253e9-1c2c-72b3-a252-6f280cb99d6d).

</details>
</aside>

In PG 9.2-17: exactly 16 slots per backend, stored as inline arrays in PGPROC -- each backend's 'process descriptor' in shared memory that other backends can see, protected by a per-backend LWLock (fpInfoLock).

Concurrent weak-lock acquisitions avoid contention with each other because each backend has its own `fpInfoLock` (though strong-lock transfers and `pg_locks` scans still acquire each backend's `fpInfoLock`, which can surface as `LWLock:LockFastPath` waits).

We can identify fast-path locks in `pg_locks`, column `fastpath`.

Weak locks on unshared relations -- `AccessShareLock`, `RowShareLock`, and `RowExclusiveLock` -- don't conflict. Fast-path eligibility depends on the requested lock mode (weaker than `ShareUpdateExclusiveLock` on an unshared relation in the current database), not the SQL command name. Typical DML operations (`SELECT`, `INSERT`, `UPDATE`, `DELETE`) take these locks and run in parallel. Strong locks (`ShareUpdateExclusiveLock` and above -- such as default `LOCK TABLE`, which takes `AccessExclusiveLock`, or DDL locks on target tables) never use fast-path slots, whereas explicit `LOCK TABLE` in a weak mode (such as `ACCESS SHARE`) or weak auxiliary locks taken by DDL (such as `AccessShareLock` on a parent table during `ALTER TABLE ... NO INHERIT`) can still use fast-path slots.

For synchronization, Postgres maintains an array of 1024 integer counters (FastPathStrongRelationLocks) that partition the lock space. Each counter tracks how many "strong" locks (ShareLock, ShareRowExclusiveLock, ExclusiveLock, AccessExclusiveLock) exist in that partition. When acquiring a weak lock: grab your backend's fpInfoLock, check if the counter is zero. If yes, safely use fast-path. If no, fall back to main lock table.

Therefore, other backends don't normally need to check fast-path locks - they only matter when acquiring a conflicting strong lock, which is rare (in this case: bump the counter, then scan every backend's fast-path array to transfer any matching locks to the main table).

With partitioning becoming popular, 16 slots often isn't enough. A query touching a partitioned table with multiple indexes per partition quickly exhausts the fast-path limit. When you overflow those 16 slots, you're back to the main lock table and LWLock:LockManager contention.

This became a real problem for multiple PostgresAI clients in 2023 - they were experiencing severe LWLock:LockManager contention. We had some tests where we changed `FP_LOCK_SLOTS_PER_BACKEND` and confirmed that it mitigates LWLock:LockManager contention in certain cases, so [I proposed to make this hard-coded value configurable](https://www.postgresql.org/message-id/flat/CAM527d-uDn5osa6QPKxHAC6srOfBH3M8iXUM%3DewqHV6n%3Dw1u8Q%40mail.gmail.com). [Tomas Vondra](https://postgresql.life/post/tomas_vondra/) was the first to respond, and it was clear he had also been studying similar cases.

In Postgres 18 ([commit `c4d5cb71d`](https://github.com/postgres/postgres/commit/c4d5cb71d)), the storage for fast-path locks has changed, now fast-path locks are stored in variable-sized arrays in separate shared memory (referenced via pointers from PGPROC). This allows variable sizing, so allowed number of fast-path locks for a backend scales with `max_locks_per_transaction` (default 64 slots = 4 groups of 16 in PG 18; raised to 128 slots = 8 groups in PG 19). This is one of the trickiest parameters to understand fully, so we'll talk about it separately. Changing it requires Postgres restart.

To wrap a today, let's look at some benchmarks. These benchmarks were conducted by [Denis Morozov](https://www.linkedin.com/in/denis-morozov-5b92691/) from the PostgresAI team by request from GitLab – see [this GitLab issue](https://gitlab.com/gitlab-com/gl-infra/data-access/dbo/dbo-issue-tracker/-/issues/594#note_2786838563) (kudos to GitLab for keeping a lot of work publicly available, for wide open source community benefits – including Postgres community!)

We'll dive into some more details in next posts; here, I provide a simplified description.

On a 128-vCPU machine, we initialize a pgbench DB without partitioning involved:

```bash
pgbench -i -s 100
```

and then run a series of '--select-only' pgbench runs with high number of backends ('-c/-j 100'):

```bash
pgbench --select-only -c 100 -j 100 -T 120 -P 10 -rn
```

pgbench's '--select-only' consists of a simple PK lookup, a SELECT to the "pgbench_accounts" table.

We do it in multiple iterations, and after each iteration, we create a new extra index on "pgbench_accounts" -- it doesn't matter which index; what matters is that we don't use '-M prepared', so we know that each call will include planning time, and therefore, all indexes will be locked with AccessShareLock. The very first iteration starts with 2 relations locked – the table itself, and its single index, the PK.

Thus, when we have 14 extra indexes, the overall number of relations is 1+1+14 = 16 and this fits into standard `FP_LOCK_SLOTS_PER_BACKEND` slots in PG17 or in PG18 when `max_locks_per_transaction` is decreased from its PG18 default of 64 to 16 (note: PG19 raised the default to 128), to match the capacity of PG17.

Let's look at the planning time and execution time separately:

<p align="center">
  <img
    src="/assets/blog/20251008-postgres-marathon-2-004-01.png"
    alt="Planning time latency vs number of indexes in PG17 and PG18"
    width="625px"
    loading="eager"
  />
</p>

<p align="center">
  <img
    src="/assets/blog/20251008-postgres-marathon-2-004-02.png"
    alt="Execution time latency vs number of indexes in PG17 and PG18"
    width="625px"
    loading="eager"
  />
</p>

What can we see here:

- execution time is stable, doesn't depend on the number of indexes
- as for the planning time, indeed, up to 14 extra indexes we see only slow growth of latency (locking of each index costs us a little bit of time -- so extra indexes slightly slow down `SELECT`s whenever planning runs, unless a prepared statement reuses a cached generic plan; under `plan_cache_mode = auto`, the first 5 executions use custom plans and PostgreSQL can keep choosing custom plans afterward, so check `custom_plans` vs. `generic_plans` in `pg_prepared_statements`)
- and when we have 15 extra indexes, for `max_locks_per_transaction=16` in PG18 (or in PG17 regardless of this setting), this becomes a game-changer – we see an obvious sign of a performance cliff, the planning part of the latency jumps
- while if we keep `max_locks_per_transaction` at the default 64, or – like in this case, raise to 128, we can keep adding indexes without the planning time being significantly affected

Let's look at wait events:

<p align="center">
  <img
    src="/assets/blog/20251008-postgres-marathon-2-004-03.png"
    alt="Wait events comparison showing LWLock:LockManager contention"
    width="625px"
    loading="eager"
  />
</p>

Here it is, LWLock:LockManager.

Notice how PG 18 with `max_locks_per_transaction=16` (top; and PG17 would look similar) shows massive red bars of LWLock:LockManager waits at higher index counts, while PG 18 with `max_locks_per_transaction=128` (bottom) stays mostly green (active execution).

But are there downsides?

This is where I'm genuinely curious. The implementation seems almost too good to be true. Let me think through potential tradeoffs:

**Memory overhead:** with `max_locks_per_transaction=64`, you get 64 slots per backend. Each slot needs ~4 bytes for the OID plus some bits in fpLockBits. Some hundreds of bytes per backend. Looks negligible.

**Strong lock acquisition:** here's where it gets interesting. When we take a strong lock (AccessExclusiveLock for DDL like ALTER TABLE or DROP), Postgres needs to scan every backend's fast-path array to transfer matching locks to the main hash table. With, say, 128 slots instead of 16, does this become noticeably slower? In fact, looking at the code ([FastPathTransferRelationLocks](https://github.com/postgres/postgres/blob/9ea4a2b4f1cccba37935522920a933c67421476b/src/backend/storage/lmgr/lock.c#L2883)) - it only scans the relevant group for that relation (still just 16 slots), not the entire array! So even with 1024 groups = 16,384 total slots, it only touches 16 slots per backend. Clever!

**The grouping hash:** relations are distributed across groups via `(((uint64)(relid) * 49157) & (FastPathLockGroupsPerBackend - 1))` ([code here](https://github.com/postgres/postgres/blob/9ea4a2b4f1cccba37935522920a933c67421476b/src/backend/storage/lmgr/lock.c#L204-L218)). Multiplying by the odd prime `49157` spreads consecutive OIDs across groups, **but** unfortunate OID patterns can still cluster: because `FastPathLockGroupsPerBackend` is a power of 2 (4 groups of 16 slots by default in PG 18) and multiplying by `49157` preserves equality modulo any power of 2 (`49157 % 4 == 1`), 17 distinct relations whose OIDs are spaced 4 apart all map to the same group -- causing the 17th relation to spill to the main lock table even while the other 48 slots stay free. To check for clustering on a workload, group its relation OIDs modulo `FastPathLockGroupsPerBackend` and see if any group exceeds 16 distinct relations.

Am I missing something? Would love to hear your thoughts, especially if you've tested this in PG 18 or have ideas for additional benchmarks.

## Summary

Fast-path locking lets backends avoid fighting over shared lock tables for common operations like `SELECT`. PG 17 and earlier: 16 slots per backend. PG 18+: scales with `max_locks_per_transaction` (default 64 slots = 4 groups in PG 18; default 128 slots = 8 groups in PG 19).

If you have partitioned tables with indexes and see LWLock:LockManager waits, upgrading to PG 18 will likely help you fully solve this kind of contention!

Huge thanks to Tomas Vondra for implementing the optimization that landed in Postgres 18! He has an [excellent presentation about this work](https://youtube.com/watch?v=iCmUhS9XYI0) - highly recommend watching it.

Further tool: track `LWLock:LockManager` waits and fast-path lock pressure continuously with [PostgresAI monitoring](/pricing).

[![pgTrue fact-check](https://pgtrue.postgres.ai/badge/01a253e9-1c2c-72b3-a252-6f280cb99d6d/radar.svg?v=13)](https://pgtrue.postgres.ai/shared/brief/01a253e9-1c2c-72b3-a252-6f280cb99d6d)
