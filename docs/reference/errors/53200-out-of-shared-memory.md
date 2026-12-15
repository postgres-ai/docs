---
id: 53200-out-of-shared-memory
slug: /reference/errors/53200-out-of-shared-memory
title: "SQLSTATE 53200: out of shared memory"
description: "Diagnose Postgres shared lock-table exhaustion with the full error message, lock-capacity settings, and read-only SQL."
---

SQLSTATE `53200` is `out_of_memory`. This page covers the message
`out of shared memory` when the hint identifies either `max_locks_per_transaction`
or `max_pred_locks_per_transaction`, because the SQLSTATE alone does not establish
which memory allocation failed.

## Read the message and hint together

```text
ERROR: out of shared memory
HINT: You might need to increase "max_locks_per_transaction".
```

This message and hint indicate that the shared lock table has reached its
capacity, which Postgres fixes at startup, rather than establishing that the
operating system has run out of RAM. All sessions share that capacity.

A partition-heavy query, schema migration, or `pg_dump` job can use much of the
shared capacity in one transaction, leaving too little space for locks requested
by unrelated queries.

If the hint names `max_pred_locks_per_transaction`, investigate predicate locks
from `SERIALIZABLE` transactions instead.

## Check capacity and current use

```sql
select
  current_setting('max_locks_per_transaction')::bigint as max_locks_per_xact,
  current_setting('max_connections')::bigint as max_connections,
  current_setting('max_prepared_transactions')::bigint as max_prepared_xacts,
  current_setting('max_locks_per_transaction')::bigint
    * (current_setting('max_connections')::bigint
       + current_setting('max_prepared_transactions')::bigint)
    as approximate_object_budget;
```

The result estimates the number of objects the shared table can track; it is
not a per-transaction limit, and internal backend allowances and lock-table
structures also affect the actual capacity.
Do not subtract the row count of `pg_locks` from this estimate to calculate free space.

| Version | `max_locks_per_transaction` default | `max_pred_locks_per_transaction` default |
| --- | --- | --- |
| PG 14–18 | 64 | 64 |
| PG 19 | 128 | 64 |

Both settings require a server restart. Provider defaults can differ.

```sql
select locktype, fastpath, count(*) as lock_rows
from pg_locks
group by locktype, fastpath
order by lock_rows desc;
```

Find sessions with many lock rows:

```sql
select
  l.pid, a.usename, a.application_name, a.state,
  count(*) as lock_rows,
  left(a.query, 120) as query_prefix
from pg_locks l
join pg_stat_activity a on a.pid = l.pid
group by l.pid, a.usename, a.application_name, a.state, a.query
order by lock_rows desc
limit 15;
```

Use `pg_read_all_stats` privileges to inspect other sessions fully. Because the
join omits prepared transactions without a live backend PID, inspect those
separately in `pg_prepared_xacts` when the session counts do not explain the error. Lock rows include different lock types and requests;
they do not map one-to-one to shared lock-table objects.

Count direct child relations for each parent:

```sql
select inhparent::regclass as parent_table, count(*) as direct_children
from pg_inherits
group by inhparent
order by direct_children desc
limit 20;
```

The query counts direct children, so it does not include every descendant of a
multilevel partition tree, and its results also include ordinary inheritance
relationships and partitioned indexes.

## Reduce the demand or increase capacity

1. Identify the query, migration, or backup associated with the spike.
2. Test partition pruning and smaller transaction batches where correctness permits.
3. Review long-running transactions that retain many locks.
4. If the workload needs more capacity, test a higher lock setting and measure memory use.
5. Schedule the restart through your normal change process.

A high count alone does not justify canceling a session or removing a partition,
because either action can affect application correctness or availability even
when it reduces lock use. Check the application impact first. For a standby,
keep `max_locks_per_transaction` at least as high as on the primary.

For predicate-lock exhaustion, review the `SERIALIZABLE` workload and the
predicate-lock settings. Do not lower the isolation level without checking
application correctness.

## Related references

- [LWLock:LockManager contention](../wait-events/lwlock-lockmanager.md)
- [Reference hub](/pg-reference)
- [PG 19 error-code definitions](https://github.com/postgres/postgres/blob/REL_19_0/src/backend/utils/errcodes.txt)
- [PG 19 lock-table allocation and errors](https://github.com/postgres/postgres/blob/REL_19_0/src/backend/storage/lmgr/lock.c)
- [PG 19 predicate-lock errors](https://github.com/postgres/postgres/blob/REL_19_0/src/backend/storage/lmgr/predicate.c)
- [PG 19 configuration defaults](https://github.com/postgres/postgres/blob/REL_19_0/src/backend/utils/misc/guc_parameters.dat)

For continuous monitoring, open [PostgresAI Console](https://console.postgres.ai/addorg)
and choose **Set up with your AI agent**. Follow the
[monitoring setup guide](/docs/monitoring/getting-started) to connect your database.
