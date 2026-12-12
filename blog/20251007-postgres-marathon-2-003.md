---
title: "#PostgresMarathon 2-003: The roots of LWLock:LockManager"
date: 2025-10-07
authors: nik
tags: [Postgres insights, PostgresMarathon, internals, locks, lockmanager]
image: /assets/blog/20251007-postgres-marathon-2-003.png
---

As we discussed, Lock Manager manages heavyweight locks -- various kinds of them (various modes, various levels of granularity). Transaction-level locks are normally held until the end of the transaction (though `ROLLBACK TO SAVEPOINT` releases locks first acquired after that savepoint, and session-level advisory locks survive `COMMIT` and `ROLLBACK` until explicitly released or the session ends).

In the most trivial case, when you run a `SELECT` on a table, this table is locked with `AccessShareLock`. And not only the table, but all its indexes are locked during planning -- which happens on every planning pass (including custom plans of prepared statements, such as the first five executions under `plan_cache_mode = auto`, and is skipped only when reusing a cached generic plan; check `generic_plans` and `custom_plans` in `pg_prepared_statements`). This protects against concurrent `DROP`. These locks are held until the transaction ends (unless released earlier by `ROLLBACK TO SAVEPOINT`).

Information about pending and successful heavyweight lock acquisition attempts is stored in shared memory and can be displayed in the "pg_locks" view. Operations on this table are also protected by locks – but this time, lightweight locks. They are short-lived, being quickly released.

<!--truncate-->

<aside className="article-corrections" aria-label="Article corrections">

<details>
<summary>6 corrections made on <time dateTime="2026-12-08">2026-12-08</time></summary>

<p className="article-corrections-topic">Lock release on ROLLBACK TO SAVEPOINT and session advisory locks</p>

<div className="article-corrections-pair">
<div className="article-corrections-removed">

**− Removed**

These locks are released only at the end of the transaction.

</div>
<div className="article-corrections-added">

**+ Added**

Transaction-level locks are normally held until the end of the transaction, except `ROLLBACK TO SAVEPOINT` releases locks first acquired after that savepoint, and session-level advisory locks survive `COMMIT` and `ROLLBACK` until explicitly released or the session ends.

</div>
</div>

<p className="article-corrections-topic">Prepared SELECTs still lock indexes during custom planning</p>

<div className="article-corrections-pair">
<div className="article-corrections-removed">

**− Removed**

all its indexes, which happens during planning time (always happens unless you use prepared statements)

</div>
<div className="article-corrections-added">

**+ Added**

Planning-time index locking happens on every planning pass -- including custom plans of prepared statements (such as the first five executions under `plan_cache_mode = auto`) -- and is skipped only when reusing a cached generic plan.

</div>
</div>

<p className="article-corrections-topic">Pre-8.2 lock manager used two hash tables under one LWLock</p>

<div className="article-corrections-pair">
<div className="article-corrections-removed">

**− Removed**

Before Postgres 8.2 (released in 2006), there was only one hash table in shared memory, where all information about heavyweight locks was stored.

</div>
<div className="article-corrections-added">

**+ Added**

Before Postgres 8.2, the lock manager used two unpartitioned shared hash tables (`LOCK` for locked objects and `PROCLOCK` for lock holders) protected by a single LWLock (`LockMgrLock`).

</div>
</div>

<p className="article-corrections-topic">Correct Postgres 8.2 lock-manager partitioning commit link</p>

<div className="article-corrections-pair">
<div className="article-corrections-removed">

**− Removed**

Link to commit `10b9ca3d054a75e3c361b12388c50a11c828aa24` (which partitioned the buffer mapping table, not the lock manager).

</div>
<div className="article-corrections-added">

**+ Added**

Linked commit [`ec0baf949`](https://github.com/postgres/postgres/commit/ec0baf949ecdee0bf8d8e60cc8dba0137aac8d19) and `REL8_2_0` `lmgr/README`, which partitioned the lock manager into 16 partitions.

</div>
</div>

<p className="article-corrections-topic">LockFastPath contention on fpInfoLock</p>

<div className="article-corrections-pair">
<div className="article-corrections-removed">

**− Removed**

protected by per-backend LWLocks, so contention doesn't happen.

</div>
<div className="article-corrections-added">

**+ Added**

Protected by per-backend `fpInfoLock` LWLocks, avoiding contention between concurrent weak-lock acquisitions, though strong-lock transfers and `pg_locks` scans still acquire `fpInfoLock` (`LWLock:LockFastPath` waits).

</div>
</div>

<p className="article-corrections-topic">16 fast-path slots count distinct relations, not lock-mode rows</p>

<div className="article-corrections-pair">
<div className="article-corrections-removed">

**− Removed**

Before Postgres 18, no more than 16 (`FP_LOCK_SLOTS_PER_BACKEND`) locks could be stored in this way.

</div>
<div className="article-corrections-added">

**+ Added**

Before Postgres 18, each backend had 16 fast-path relation slots (`FP_LOCK_SLOTS_PER_BACKEND`); one slot can hold multiple weak lock modes on the same relation OID (`FastPathGrantRelationLock`).

</div>
</div>

Verified against PostgreSQL source and docs ([`mvcc.sgml`](https://github.com/postgres/postgres/blob/REL_18_0/doc/src/sgml/mvcc.sgml#L1108-L1109), [`REL8_1_0/lock.c`](https://github.com/postgres/postgres/blob/REL8_1_0/src/backend/storage/lmgr/lock.c#L292-L312), [`REL8_2_0/lmgr/README`](https://github.com/postgres/postgres/blob/REL8_2_0/src/backend/storage/lmgr/README#L192-L205), [`REL_17_6/lock.c`](https://github.com/postgres/postgres/blob/REL_17_6/src/backend/storage/lmgr/lock.c#L2643-L2675), [`REL_18_0/lock.c`](https://github.com/postgres/postgres/blob/REL_18_0/src/backend/storage/lmgr/lock.c#L2845-L2850)) and [pgTrue audit report](https://pgtrue.postgres.ai/shared/brief/01a253ef-08e5-73fe-b121-a6babce451e0).

</details>
</aside>

Before Postgres 8.2 (released in 2006), the lock manager's shared hash tables (`LOCK` for locked objects and `PROCLOCK` for lock holders) were unpartitioned and protected by a single LWLock (`LockMgrLock`). With the rise of systems with many CPUs, this led to obvious contention: when multiple Postgres backends needed to acquire a lock on any table or index, `LWLockAcquire` calls were made (code 8.1 was relatively simple -- [the old lmgr/lock.c](https://github.com/postgres/postgres/blob/REL8_1_STABLE/src/backend/storage/lmgr/lock.c) has only 7 places with `LWLockAcquire`), and if conflicting (concurrent attempts to acquire exclusive LWLocks), backends started to wait.

To mitigate this, the lock manager's shared hash tables were partitioned into 16 partitions in Postgres 8.2 ([commit `ec0baf949`](https://github.com/postgres/postgres/commit/ec0baf949ecdee0bf8d8e60cc8dba0137aac8d19) and [`lmgr/README`](https://github.com/postgres/postgres/blob/REL8_2_0/src/backend/storage/lmgr/README#L192-L205)), and this number hasn't changed since then -- see `NUM_LOCK_PARTITIONS`. This helped to partially mitigate contention on LWLocks in LockManager, but of course, only partially -- if multiple backends need to write information about a heavyweight lock for the same relation, they are going to deal with the LWLock for a single partition of 16 available ([code](https://github.com/postgres/postgres/blob/d83879a32b481f0e23cd8a14f7849cff3f8898b5/src/include/storage/lock.h#L519-L531)):

```c
/*
 * The lockmgr's shared hash tables are partitioned to reduce contention.
 * To determine which partition a given locktag belongs to, compute the tag's
 * hash code with LockTagHashCode(), then apply one of these macros.
 * NB: NUM_LOCK_PARTITIONS must be a power of 2!
 */
#define LockHashPartition(hashcode) \
((hashcode) % NUM_LOCK_PARTITIONS)
```

Because of this, fast, high-frequency queries (e.g. PK lookups) on multi-core systems were inefficient – the max TPS was reached without loading all the available CPUs (remember, we discussed that waiting on LWLock blocks on a SysV semaphore, so as not to consume CPU?).

In 2011, Robert Haas implemented an additional optimization called fast-path locking, specifically designed for such cases ([commit](https://github.com/postgres/postgres/commit/3cba8999b343648c4c528432ab3d51400194e93b), released in 9.2 in 2012). Fast-path locks are stored separately, individually for each backend, and protected by per-backend LWLocks (`fpInfoLock`), avoiding contention between concurrent weak-lock acquisitions (though strong-lock transfers and `pg_locks` scans still acquire a backend's `fpInfoLock`, which can appear as `LWLock:LockFastPath` waits). Before Postgres 18, each backend had 16 fast-path relation slots ([`FP_LOCK_SLOTS_PER_BACKEND`](https://github.com/postgres/postgres/blob/1c4671f7b7c378cc26d1953785a3aa249152958b/src/include/storage/proc.h#L80-L86)); each slot tracks one relation OID and can hold multiple weak lock modes on that same relation (so when estimating occupied slots from `pg_locks`, count distinct `relation` OIDs per `pid` where `fastpath = true`). This mechanism can be applied only for `AccessShareLock`, `RowShareLock`, and `RowExclusiveLock`. The locks processed this way appear in `pg_locks` with `fastpath = true`.

This helped a lot to improve performance of `SELECT`s that deal with no more than 16 relations (e.g., a PK lookup on a table with no more than 15 indexes), but in recent years, especially because of partitioning, it was once again not enough, so in Postgres 18 (2025) one more optimization was implemented ([commit `c4d5cb71d`](https://github.com/postgres/postgres/commit/c4d5cb71d)).

// to be continued: we'll discuss PG18 and then entertaining benchmarks

[![pgTrue fact-check](https://pgtrue.postgres.ai/badge/01a253ef-08e5-73fe-b121-a6babce451e0/radar.svg?v=13)](https://pgtrue.postgres.ai/shared/brief/01a253ef-08e5-73fe-b121-a6babce451e0)
