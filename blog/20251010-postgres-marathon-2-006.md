---
title: "#PostgresMarathon 2-006: Mysterious max_locks_per_transaction"
date: 2025-10-10
authors: nik
tags: [Postgres insights, PostgresMarathon, internals, locks, lockmanager]
image: /assets/blog/20251010-postgres-marathon-2-006-cover.png
---

The setting `max_locks_per_transaction` is mysterious, it is a good illustration of Socrates' "I know that I know nothing". This is the main fact to memorize about `max_locks_per_transaction`. Don't try to remember details. Unless you touch it often, you'll forget (I do). Instead, let's rely on the [docs](https://www.postgresql.org/docs/18/runtime-config-locks.html#GUC-MAX-LOCKS-PER-TRANSACTION):

> The shared lock table has space for max_locks_per_transaction objects (e.g., tables) per server process or prepared transaction; hence, no more than this many distinct objects can be locked at any one time. This parameter limits the average number of object locks used by each transaction; individual transactions can lock more objects as long as the locks of all transactions fit in the lock table. This is not the number of rows that can be locked; that value is unlimited. The default, 64, has historically proven sufficient, but you might need to raise this value if you have queries that touch many different tables in a single transaction, e.g., query of a parent table with many children. This parameter can only be set at server start.

> When running a standby server, you must set this parameter to have the same or higher value as on the primary server. Otherwise, queries will not be allowed in the standby server.

Unless you read academic papers every day, you'll need a few minutes to understand what's written here.

Let's take even more time and understand every single detail, and also cover what's not covered in this description.

<!--truncate-->

<aside className="article-corrections" aria-label="Article corrections">

<details>
<summary>3 corrections made on <time dateTime="2026-12-08">2026-12-08</time></summary>

<p className="article-corrections-topic">MaxBackends includes worker slots, not just max_connections</p>

<div className="article-corrections-pair">
<div className="article-corrections-removed">

**− Removed**

The documented formula `max_locks_per_transaction × (max_connections + max_prepared_transactions)` ... gives us `64 × (100 + 0) = 6400` locks ... `10 × (4 + 0) = 40` locks.

</div>
<div className="article-corrections-added">

**+ Added**

The PostgreSQL manual counts server processes (`MaxBackends = MaxConnections + autovacuum_worker_slots + max_worker_processes + max_wal_senders + NUM_SPECIAL_WORKER_PROCS` in `postinit.c:560-561`), not client `max_connections` alone. With PG 18 defaults, `NLOCKENTS()` gives `8,704` estimated `LOCK` entries at `max_connections = 100` and `400` at `max_connections = 4`, and `shmem.c:313-314` notes `max_size` is not a hard limit.

</div>
</div>

<p className="article-corrections-topic">6,400 pg_locks rows for one PID does not imply lock-table exhaustion</p>

<div className="article-corrections-pair">
<div className="article-corrections-removed">

**− Removed**

Total 6400 non-fast-path locks, acquired by a single session (we got lucky: if a concurrent session acquired at least one lock, we wouldn't succeed).

</div>
<div className="article-corrections-added">

**+ Added**

A single backend's 6,400 `pg_locks` rows does not mean the lock table is exhausted: `MaxBackends` yields 8,704 estimated `LOCK` entries at PG 18 defaults, `pg_locks` emits rows per `(object, mode, process)` while `LOCK` entries are shared across holders, and weak locks can also use fast-path slots.

</div>
</div>

<p className="article-corrections-topic">10% safety margin applies to combined hash bytes, not LOCK entry count</p>

<div className="article-corrections-pair">
<div className="article-corrections-removed">

**− Removed**

With 10% extra, 44.

</div>
<div className="article-corrections-added">

**+ Added**

`LockManagerShmemSize()` (`lock.c:3732-3742`) adds 10% to the combined byte estimate for the `LOCK` and `PROCLOCK` hash tables, not 10% to the `LOCK` entry count.

</div>
</div>

Verified against PostgreSQL 18.0 source and docs ([`postinit.c`](https://github.com/postgres/postgres/blob/REL_18_0/src/backend/utils/init/postinit.c#L560-L561), [`lock.c`](https://github.com/postgres/postgres/blob/REL_18_0/src/backend/storage/lmgr/lock.c#L56-L57), [`lock.c:3732-3742`](https://github.com/postgres/postgres/blob/REL_18_0/src/backend/storage/lmgr/lock.c#L3732-L3742), [`shmem.c`](https://github.com/postgres/postgres/blob/REL_18_0/src/backend/storage/ipc/shmem.c#L313-L316)) and [pgTrue audit report](https://pgtrue.postgres.ai/shared/brief/01a253e9-939a-7dc1-93c9-c19067851869).

</details>
</aside>

By the end of this writeup, I want us to fully understand the mechanics of lock limitation – because this is one of a very unpleasant situations, when you bump into the main lock table limit and see:

```
ERROR:  out of shared memory
HINT:  You might need to increase "max_locks_per_transaction".
```

One might be very confused by "out of shared memory", especially on a server with a terabyte of RAM, 25% of which went to `shared_buffers` – the thing here is that this confusing "out of shared memory" is not about the buffer pool at all! This is a case when HINT matters much more than ERROR.

## First: it's not "maximum number of locks per transaction"

First, `max_locks_per_transaction` is not "maximum number of locks per transaction", not at all. It's not even a limit for transaction. And not for backend. It's one of the parameters that define the size of the main lock table that resides in shared memory.

See the [source code](https://github.com/postgres/postgres/blob/3a36543d7d08eef6496fe3511f4cf04cba14f572/src/backend/storage/lmgr/lock.c#L56-L57):

```c
#define NLOCKENTS() \
	mul_size(max_locks_per_xact, add_size(MaxBackends, max_prepared_xacts))
```

So, the estimated size of the main `LOCK` hash table (which doesn't include fast-path locks -- they are stored individually for each backend as extras) uses `MaxBackends`, not just `max_connections`. In PostgreSQL 18 (`src/backend/utils/init/postinit.c:560-561`):

```c
MaxBackends = MaxConnections + autovacuum_worker_slots +
              max_worker_processes + max_wal_senders + NUM_SPECIAL_WORKER_PROCS;
```

So `NLOCKENTS()` is:

```
Estimated LOCK entries = max_locks_per_transaction × (MaxBackends + max_prepared_transactions)
```

Notice that the PostgreSQL docs say "per **server process** or prepared transaction" -- which refers to `MaxBackends`, not `max_connections` alone. (If you mistakenly plug in `max_connections` alone, you undercount the worker slots!)

Let's check the PG18 defaults:
- `max_locks_per_transaction = 64`
- `max_connections = 100`
- `autovacuum_worker_slots = 16`, `max_worker_processes = 8`, `max_wal_senders = 10`, `NUM_SPECIAL_WORKER_PROCS = 2` -> `MaxBackends = 100 + 16 + 8 + 10 + 2 = 136`
- `max_prepared_transactions = 0`

This gives `64 × (136 + 0) = 8,704` estimated `LOCK` entries (whereas plugging in `max_connections` alone would give `64 × 100 = 6,400`). And as `src/backend/storage/ipc/shmem.c:313-314` notes, `max_size` (`NLOCKENTS()`) is an estimated maximum, not a hard limit.

Now let's look at [this part of the code](https://github.com/postgres/postgres/blob/ed047ce0a881e628a17e0a3fe6a19c0faa155563/src/backend/storage/lmgr/lock.c#L3722-L3745):

```c
/*
 * Estimate shared-memory space used for lock tables
 */
Size
LockManagerShmemSize(void)
{
	Size		size = 0;
	long		max_table_size;

	/* lock hash table */
	max_table_size = NLOCKENTS();
	size = add_size(size, hash_estimate_size(max_table_size, sizeof(LOCK)));

	/* proclock hash table */
	max_table_size *= 2;
	size = add_size(size, hash_estimate_size(max_table_size, sizeof(PROCLOCK)));

	/*
	 * Since NLOCKENTS is only an estimate, add 10% safety margin.
	 */
	size = add_size(size, size / 10);

	return size;
}
```

Notice +10%, the "safety margin" -- applied to the combined **byte** estimate for both the `LOCK` hash table (`NLOCKENTS()` entries) and the `PROCLOCK` hash table (`2 × NLOCKENTS()` entries), not added directly to `NLOCKENTS()` itself.

## Testing the limits

Now, let's test.

In one psql, as we did before (see [2-001](/blog/20251005-postgres-marathon-2-001)):

```
test=# create table t(i int8);
CREATE TABLE
test=# create index on t(i);
CREATE INDEX

test=# select pg_backend_pid();
 pg_backend_pid
----------------
            127
(1 row)

test=# set idle_in_transaction_session_timeout = 0;
SET
test=# begin; drop table t;
BEGIN
DROP TABLE
test=*#
```

Created a table with a single index, then memorized the backend PID, and dropped table (implicitly with its index) in a transaction block, not closing it.

Why we do that: dropping the table, we drop all its indexes too – and DROP is better for our purposes than SELECT simply because it will acquire AccessExclusiveLock on each relation, which cannot be fast-path. So, our locks will go straight to the main lock table, and we'll see when we bump into the limit.

In another psql:

```
test=# select relation::regclass, locktype, relation, mode, granted, fastpath 
from pg_locks where pid = 127;
 relation |   locktype    | relation |        mode         | granted | fastpath
----------+---------------+----------+---------------------+---------+----------
          | virtualxid    |          | ExclusiveLock       | t       | t
          | object        |          | AccessExclusiveLock | t       | f
          | object        |          | AccessExclusiveLock | t       | f
          | transactionid |          | ExclusiveLock       | t       | f
 t        | relation      |    16394 | AccessExclusiveLock | t       | f
 t_i_idx  | relation      |    16397 | AccessExclusiveLock | t       | f
(6 rows)
```

Total number of non-fastpath locks is 5, 2 of which are relation-level locks, on the table and its index.

Now, if someone naively assumed the limit is `64 × max_connections = 6400` locks, they would expect `6400 - 3 - 2 = 6395` more indexes on table `t` to sit right at the ceiling and fail at 6401 locks. Let's test what actually happens.

In the 1st psql (before that, temporarily raise `max_locks_per_transaction` to a higher value, to avoid crashes during index creation; and then return it back to 64):

```
test=*# rollback;
ROLLBACK

test=# do $$
declare
  i int;
begin
  for i in 1..6395 loop
    create index on t(i);
  end loop;
end
$$; -- will take some time
```

Now return `max_locks_per_transaction` back to 64 and restart.

```
test=# show max_locks_per_transaction;
 max_locks_per_transaction
---------------------------
 64
(1 row)

test=# select pg_backend_pid();
 pg_backend_pid
----------------
             42
(1 row)

test=# begin; drop table t;
BEGIN
DROP TABLE
test=*# 
```

In the 2nd psql:

```
test=# select mode, fastpath, count(*)
from pg_locks
where pid = 42
group by 1, 2
order by 1, 2;
        mode         | fastpath | count
---------------------+----------+-------
 AccessExclusiveLock | f        |  6399
 ExclusiveLock       | f        |     1
 ExclusiveLock       | t        |     1
(3 rows)
```

Total 6400 non-fast-path lock rows acquired by a single session. Note that this single-PID row count does not mean the lock table is exhausted: `MaxBackends` already yields 8,704 estimated `LOCK` entries at PG18 defaults (and `max_size` is not a hard cap), `pg_locks` emits rows per `(object, mode, process)` whereas `LOCK` entries are shared across holders of the same object, and weak locks can also use fast-path slots.

So, we now know that a single session can acquire a lot of locks, despite the "per_transaction" suffix. And the docs were pretty clear about it:

> individual transactions can lock more objects as long as the locks of all transactions fit in the lock table

Now in the 1st psql ROLLBACK, add one more index and repeat the check again:

```
test=*# rollback;
ROLLBACK

test=# create index on t(i);
CREATE INDEX
test=#
test=# begin; drop table t;
BEGIN
DROP TABLE
test=*# 
```

Hmmm, success. This is unexpected. We managed to get 6401 non-fast-path locks:

```
test=# select mode, fastpath, count(*) from pg_locks where pid = 42 
group by 1, 2 order by 1, 2;
        mode         | fastpath | count
---------------------+----------+-------
 AccessExclusiveLock | f        |  6400
 ExclusiveLock       | f        |     1
 ExclusiveLock       | t        |     1
(3 rows)
```

We don't face the limit.

## Testing with lower settings

Let's test it again, this time, choosing very low settings, to bump into limits sooner. Using a Docker container (we know, by default, it will allocate 64 MiB of shared memory – we can adjust it later, let's leave default for now):

```bash
docker run -d \
  --name pg18 \
  -e POSTGRES_PASSWORD=postgres \
  -p 5433:5432 \
  -v pg18_data:/var/lib/postgresql/data postgres:18 \
  -c max_locks_per_transaction=10 \
  -c max_connections=4 \
  -c max_prepared_transactions=0
```

```
test=# show max_connections;
 max_connections
-----------------
 4
(1 row)

test=# show max_prepared_transactions;
 max_prepared_transactions
---------------------------
 0
(1 row)

test=# show max_locks_per_transaction;
 max_locks_per_transaction
---------------------------
 10
(1 row)
```

With these settings, a naive `max_locks_per_transaction × (max_connections + max_prepared_transactions)` formula would predict only `10 × (4 + 0) = 40` locks. Including all server process slots in `MaxBackends` with typical PG18 defaults (`4 + 16 + 8 + 10 + 2 = 40`) gives `10 × 40 = 400` estimated `LOCK` entries (and `LockManagerShmemSize()` adds a 10% safety margin to the combined byte estimate for the `LOCK` and `PROCLOCK` hash tables, not 10% to the entry count). Even 400 is still only an estimate, not a hard cap -- let's see how far a single backend can go.

Let's test this in the 1st psql. Let's just create a table and keep adding indexes to it – doing this, we'll be acquiring locks to new objects immediately, and they will be non-fast-path ones:

```
test=# begin; create table t5(i int8); do $$
declare
  i int;
begin
  for i in 1..800 loop
    raise info 'i: %', i;

    create index on t5(i);
  end loop;
end
$$;
BEGIN
CREATE TABLE
INFO:  i: 1
INFO:  i: 2
INFO:  i: 3
INFO:  i: 4
...
INFO:  i: 799
INFO:  i: 800
DO
test=*#
test=*# select pg_backend_pid();
 pg_backend_pid
----------------
             49
(1 row)
```

Checking in the 2nd psql:

```
test=# select mode, fastpath, count(*) from pg_locks where pid = 49 
group by 1, 2 order by 1, 2;
        mode         | fastpath | count
---------------------+----------+-------
 AccessExclusiveLock | f        |   801
 AccessShareLock     | f        |     1
 ExclusiveLock       | f        |     1
 ExclusiveLock       | t        |     1
 ShareLock           | f        |     1
(5 rows)
```

803 non-fast-path locks successfully acquired! When expected maximum for these settings was as low as ~40.

## Investigating shared memory

I looked at the new system view called [`pg_shmem_allocations`](https://www.postgresql.org/docs/18/view-pg-shmem-allocations.html) into analysis:

```
test=# select  name, allocated_size, pg_size_pretty(allocated_size)
from pg_shmem_allocations
where name ~* 'lock';
                name                 | allocated_size | pg_size_pretty
-------------------------------------+----------------+----------------
 PROCLOCK hash                       |           2944 | 2944 bytes
 PREDICATELOCKTARGET hash            |           2944 | 2944 bytes
 Buffer Blocks                       |      134221824 | 128 MiB
 PREDICATELOCK hash                  |           2944 | 2944 bytes
 Fast Path Strong Relation Lock Data |           4224 | 4224 bytes
 Fast-Path Lock Array                |           5632 | 5632 bytes
 ProcStructLock spinlock             |            128 | 128 bytes
 LOCK hash                           |           2944 | 2944 bytes
(8 rows)
```

But it didn't help, it looks like the lock table's entries are not registered, only headers... Breaking down what we see here and what's related to Lock Manager:

```
Just the HEADER/directory structures (2,944 bytes each):
  LOCK hash                       |  2,944 bytes  -- Header only
  PROCLOCK hash                   |  2,944 bytes  -- Header only
  PREDICATELOCKTARGET hash        |  2,944 bytes  -- Header (serializable locks)
  PREDICATELOCK hash              |  2,944 bytes  -- Header (serializable locks)

Fast-path lock storage (separate mechanism):
  Fast Path Strong Relation Lock Data |  4,224 bytes  -- Metadata
  Fast-Path Lock Array                |  5,632 bytes  -- Per-backend storage
```

This doesn't explain why we were able to acquire 802 non-fast-path locks having minimal settings.

Tracing how the shared memory for a lock table's entry is allocated:

1. `SetupLockInTable` call in [lock.c:1066](https://github.com/postgres/postgres/blob/ed047ce0a881e628a17e0a3fe6a19c0faa155563/src/backend/storage/lmgr/lock.c#L1066)
2. `get_hash_entry` in [dynahash.c:1086](https://github.com/postgres/postgres/blob/ed047ce0a881e628a17e0a3fe6a19c0faa155563/src/backend/utils/hash/dynahash.c#L1086)
3. `element_alloc` in [dynahash.c:1291](https://github.com/postgres/postgres/blob/ed047ce0a881e628a17e0a3fe6a19c0faa155563/src/backend/utils/hash/dynahash.c#L1291)
4. `hashp->alloc` in [dynahash.c:1725](https://github.com/postgres/postgres/blob/ed047ce0a881e628a17e0a3fe6a19c0faa155563/src/backend/utils/hash/dynahash.c#L1725)
5. What is `hashp->alloc`? It's set during hash table creation, using `ShmemAllocNoError`: [shmem.c:349](https://github.com/postgres/postgres/blob/ed047ce0a881e628a17e0a3fe6a19c0faa155563/src/backend/storage/ipc/shmem.c#L349)
6. `ShmemAllocNoError` calls `ShmemAllocRaw`: [shmem.c:176](https://github.com/postgres/postgres/blob/ed047ce0a881e628a17e0a3fe6a19c0faa155563/src/backend/storage/ipc/shmem.c#L176)
7. `ShmemAllocRaw` allocates unnamed chunks from shared memory: [shmem.c:186](https://github.com/postgres/postgres/blob/ed047ce0a881e628a17e0a3fe6a19c0faa155563/src/backend/storage/ipc/shmem.c#L186)

So, perhaps, the lock table's entries are registered as `<anonymous>`:

```
test=# select  name, allocated_size, pg_size_pretty(allocated_size) 
from pg_shmem_allocations where name = '<anonymous>';
    name     | allocated_size | pg_size_pretty
-------------+----------------+----------------
 <anonymous> |        1924736 | 1880 KiB
(1 row)
```

## Back to the experiment

If, in the 1st psql, we keep adding indexes, it will bump into limit, soon:

```
INFO:  i: 803
INFO:  i: 804
ERROR:  out of shared memory
HINT:  You might need to increase "max_locks_per_transaction".
CONTEXT:  SQL statement "create index on t5(i)"
PL/pgSQL function inline_code_block line 8 at SQL statement
```

There is a limit, but not where we expected it, reading the docs and the tip of the code iceberg.

Let's double-check Postgres 17 (container launched with the very same settings):

```
...
INFO:  i: 670
INFO:  i: 671
INFO:  i: 672
ERROR:  out of shared memory
HINT:  You might need to increase "max_locks_per_transaction".
CONTEXT:  SQL statement "create index on t5(i)"
PL/pgSQL function inline_code_block line 8 at SQL statement
```

We reach the limit significantly sooner.

## The mystery

Re-reading the docs for PG18:

> The shared lock table has space for max_locks_per_transaction objects (e.g., tables) per server process or prepared transaction; hence, no more than this many distinct objects can be locked at any one time.

Well, this investigation took an unexpected turn. I set out to understand the mysterious `max_locks_per_transaction` and found two separate reasons why the naive formula fails:

- The simplified expression `max_locks_per_transaction × (max_connections + max_prepared_transactions)` undercounts server processes: PostgreSQL uses `MaxBackends` (`max_connections + autovacuum_worker_slots + max_worker_processes + max_wal_senders + NUM_SPECIAL_WORKER_PROCS`), which yields `400` estimated `LOCK` entries (not `40`) in the low-settings test and `8,704` (not `6,400`) at PG18 defaults
- Even `NLOCKENTS()` is only an initial hash sizing estimate, not a hard limit (`shmem.c:313-314`): a single backend acquired >800 locks against a 400-entry estimate because `dynahash` keeps allocating entries from remaining shared memory (including the 10% byte safety margin and shared-memory slop space) until exhaustion
- Different Postgres versions hit different limits with identical settings (for example, PG18 vs. PG17 have different `MaxBackends` defaults and shared-memory allocations)

What remains interesting to keep digging into:

- How much extra anonymous shared-memory headroom exists across different configurations before `out of shared memory` triggers
- Why the documentation phrases this as "no more than this many distinct objects can be locked" when `NLOCKENTS()` is a soft sizing estimate rather than a hard cap

Socrates would be happy studying `max_locks_per_transaction`.

If you know what's really going on here, please reach out -- I'd love to understand this fully!

Further reading: see our published Postgres internals studies and empirical benchmark datasets in [PostgresAI Research Data & Benchmarks](/stats).

[![pgTrue fact-check](https://pgtrue.postgres.ai/badge/01a253e9-939a-7dc1-93c9-c19067851869/radar.svg?v=13)](https://pgtrue.postgres.ai/shared/brief/01a253e9-939a-7dc1-93c9-c19067851869)
