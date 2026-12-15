---
title: "LWLock:LockManager"
description: "Diagnose Postgres lock-manager contention, compare fast-path capacity in PG 14–19, and choose a safe next step."
---

A backend reports `LWLock:LockManager` while waiting to read or update the shared
heavyweight lock table; a `Lock` wait instead means it needs another transaction
to release a conflicting lock.

## Check the current wait

```sql
select
  pid, usename, application_name, state,
  now() - query_start as query_age,
  left(query, 120) as query_prefix
from pg_stat_activity
where wait_event_type = 'LWLock'
  and wait_event = 'LockManager'
order by query_age desc;
```

Short waits can disappear between samples, so an empty result does not rule out
lock-manager contention during a busy period or while a different query is running.
Use a role with `pg_read_all_stats` privileges to inspect other sessions fully.
Query text can contain sensitive values; restrict access to diagnostic output.

## Why fast-path capacity matters

Postgres can store weak relation locks in per-backend fast-path slots, including `AccessShareLock`, `RowShareLock`, and `RowExclusiveLock` on eligible
relations. When a slot is unavailable, the backend uses the shared lock table, where
concurrent requests to acquire or release locks can contend on its 16 lock-manager partitions.

Strong locks can also move relation locks into the shared table, so a row with
`fastpath = false` does not establish that a backend has filled its fast-path slots.

| Version | Fast-path capacity per backend |
| --- | --- |
| PG 14–17 | 16 slots, independent of `max_locks_per_transaction` |
| PG 18 | Groups of 16 slots; the default setting of 64 gives 4 groups |
| PG 19 | The default setting of 128 gives 8 groups |

PG 18–19 round the setting up to a power of two and divide by 16, with a minimum
of one group and an upper limit of 1024 groups. Because relation OIDs map to
groups, one group can fill before the backend uses all its slots. A change to `max_locks_per_transaction` requires
a server restart.

## Find the source of lock traffic

Check relation locks by mode and storage path:

```sql
select fastpath, mode, count(*) as lock_count
from pg_locks
where locktype = 'relation'
group by fastpath, mode
order by lock_count desc;
```

Find tables with many indexes:

```sql
select c.oid::regclass as table_name, count(i.indexrelid) as index_count
from pg_class c
join pg_index i on i.indrelid = c.oid
where c.relkind in ('r', 'p')
group by c.oid
order by index_count desc
limit 20;
```

```sql
show max_locks_per_transaction;
```

Planning can lock a table and its indexes even when execution uses only one
index, so a query with a simple execution plan can still produce substantial
lock traffic during planning. Partitioned tables, wide joins, and transactions
that touch many relations increase that traffic; high concurrency makes
contention more likely.

## Choose a change to test

- Check partition pruning and the number of relations each query touches.
  Generic plans can lock more partitions than custom plans, even with runtime pruning.
- Review unused or redundant indexes. Check constraints and query plans before
  removing an index; index count alone is not enough evidence.
- Test prepared statements with the actual workload. A cached generic plan can
  reduce planning work, but it can also change partition locking and plan quality.
- Shorten transactions where the application permits it. Test connection-pool
  limits to reduce the number of concurrent backends.
- On PG 18–19, test a higher `max_locks_per_transaction` if fast-path capacity
  limits the workload. Measure memory use and latency before scheduling a restart.

Increasing this setting on PG 14–17 expands the shared lock table but leaves the
fast-path capacity at 16 slots, so it cannot address contention caused by that
fixed limit. An upgrade to PG 18+ can help these workloads, although other causes
of lock-manager contention can remain.

## Related references

- [SQLSTATE 53200: out of shared memory](../errors/53200-out-of-shared-memory.md)
- [Reference hub](/pg-reference)
- [PG 17 slot definition](https://github.com/postgres/postgres/blob/REL_17_0/src/include/storage/proc.h)
- [PG 18 group sizing](https://github.com/postgres/postgres/blob/REL_18_0/src/backend/utils/init/postinit.c)
- [PG 19 group sizing](https://github.com/postgres/postgres/blob/REL_19_0/src/backend/utils/init/postinit.c)
- [PG 19 lock acquisition and transfer](https://github.com/postgres/postgres/blob/REL_19_0/src/backend/storage/lmgr/lock.c)
- [Fast-path locking design](https://github.com/postgres/postgres/blob/REL_19_0/src/backend/storage/lmgr/README)

For continuous monitoring, open [PostgresAI Console](https://console.postgres.ai/addorg)
and choose **Set up with your AI agent**. Follow the
[monitoring setup guide](/docs/monitoring/getting-started) to connect your database.
