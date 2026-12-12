---
author: 'Nikolay Samokhvalov'
authorimg: /assets/images/nik.jpg
date: 2021-10-18 17:05:00
publishDate: 2021-10-18 17:05:00
linktitle: 'Useful queries to analyze PostgreSQL lock trees (a.k.a. lock queues)'
title: 'Useful queries to analyze PostgreSQL lock trees (a.k.a. lock queues)'
weight: 0
image: /assets/thumbnails/postgresql-query-for-lock-trees-analysis-2.png
tags:
  - PostgreSQL locks
  - Postgres insights
  - Monitoring
  - Troubleshooting
---

import { DbLabBanner } from '@site/src/components/DbLabBanner'
import { BlogFooter } from '@site/src/components/BlogFooter'
import { nik } from '@site/src/config/authors'

For OLTP workloads (such as web and mobile applications), it is important to understand object-level and row-level locks in PostgreSQL. There are several good materials that I can recommend reading:

- the official documentation is a must-read, as usual: ["13.3. Explicit Locking"](https://www.postgresql.org/docs/current/explicit-locking.html) (do not be confused by the title – this article discusses not only explicit locks that we can add using queries like [`LOCK TABLE ...`](https://www.postgresql.org/docs/current/sql-lock.html) or [`SELECT ... FOR UPDATE`](https://www.postgresql.org/docs/current/sql-select.html#SQL-FOR-UPDATE-SHARE) or functions like [`pg_advisory_lock(..)`](https://www.postgresql.org/docs/current/functions-admin.html#FUNCTIONS-ADVISORY-LOCKS) but also the locks introduced by regular SQL commands such as `ALTER` or `UPDATE`)
- ["PostgreSQL rocks, except when it blocks: Understanding locks"](https://www.citusdata.com/blog/2018/02/15/when-postgresql-blocks/) (2018) by [Marco Slot](https://twitter.com/marcoslot) – a great extension to the docs, explaining some aspects and conveniently "translating" the table provided in the docs from "lock language" to "SQL command language"
- As usual, a thorough and deep explanation of how PostgreSQL works by [Egor Rogov](https://twitter.com/e_g_Orius):
  - ["Locks in PostgreSQL: 1. Relation-level locks"](https://postgrespro.com/blog/pgsql/5967999) (2020)
  - ["Locks in PostgreSQL: 2. Row-level locks"](https://postgrespro.com/blog/pgsql/5968005) (2020)

<!--truncate-->

<aside className="article-corrections" aria-label="Article corrections">

<details open>
<summary>Round 2 clarification on <time dateTime="2026-12-12">2026-12-12</time>: Lock paths and monitoring caveats</summary>

The retained output illustrates seven historical sessions, not the revised query's ten path rows. Qualified hidden activity states, thresholded wait logging, and session-level advisory lock release.

**Measurement scope:** The PIDs, ages, and output below are historical illustrations, not a performance benchmark or reproducible timing baseline. The original server patch version, complete workload, and hardware are not recorded here; no new timings were measured.

Earlier “Removed” excerpts below are a historical correction record, not current advice or executable instructions.

</details>

<details>
<summary>9 corrections made on <time dateTime="2026-12-08">2026-12-08</time></summary>

<p className="article-corrections-topic">Direct-edge recursion avoids sibling misattribution and hidden multi-root waiters</p>

<div className="article-corrections-pair">
<div className="article-corrections-removed">

**− Removed**

`tree.all_blockers_above || array_agg(activity.pid) over ()` and `activity.blocked_by <@ tree.all_blockers_above`

</div>
<div className="article-corrections-added">

**+ Added**

Replaced the window-based accumulation with direct edge traversal (`tree.pid = any(activity.blocked_by)`) and per-path cycle checks (`not (activity.pid = any(tree.path))`). This prevents siblings at the same depth from inheriting each other's waiters and prevents waiters blocked by two independent roots from disappearing.

</div>
</div>

<p className="article-corrections-topic">Include idle session-level advisory lock holders</p>

<div className="article-corrections-pair">
<div className="article-corrections-removed">

**− Removed**

`where state is distinct from 'idle'` (dropped idle sessions holding session-level advisory locks)

</div>
<div className="article-corrections-added">

**+ Added**

Retained `idle` rows from `pg_stat_activity` (skipping `pg_blocking_pids(pid)` only when the visible state is `idle`; hidden NULL states still call it) so idle sessions holding session-level advisory locks still appear as root blockers.

</div>
</div>

<p className="article-corrections-topic">Include prepared transactions (PID 0) as blocking roots</p>

<div className="article-corrections-pair">
<div className="article-corrections-removed">

**− Removed**

Root selection matched only live `pg_stat_activity` rows (`array[pid] <@ blockers.pids`), omitting waiters blocked solely by a prepared transaction (`pid = 0`).

</div>
<div className="article-corrections-added">

**+ Added**

Added a synthetic `pid = 0` root when `0 = any(blockers.pids)` so waiters blocked by a prepared transaction appear in the tree with guidance to inspect `pg_prepared_xacts` and `pg_locks`.

</div>
</div>

<p className="article-corrections-topic">NULL wait_event_type on CPU-running blockers</p>

<div className="article-corrections-pair">
<div className="article-corrections-removed">

**− Removed**

`case when wait_event_type <> 'Lock' then replace(state, 'idle in transaction', 'idletx') else 'waiting' end`

</div>
<div className="article-corrections-added">

**+ Added**

`case when wait_event_type = 'Lock' then 'waiting' else replace(state, 'idle in transaction', 'idletx') end` so active blockers executing on CPU (`wait_event_type IS NULL`) display as `active` instead of `waiting`.

</div>
</div>

<p className="article-corrections-topic">Elapsed time subtraction vs. age() across DST transitions</p>

<div className="article-corrections-pair">
<div className="article-corrections-removed">

**− Removed**

`age(clock_timestamp(), xact_start)::interval(0)` and `age(clock_timestamp(), ...)`

</div>
<div className="article-corrections-added">

**+ Added**

`(clock_timestamp() - xact_start)::interval(0)` and `(clock_timestamp() - ...)::interval(0)` so elapsed durations remain accurate across daylight-saving transitions (`age()` subtracts local calendar fields and ignores UTC offset changes).

</div>
</div>

<p className="article-corrections-topic">Pre-PG14 fallback measures state age, not lock-wait age</p>

<div className="article-corrections-pair">
<div className="article-corrections-removed">

**− Removed**

`-- "pg_locks.waitstart" – PG14+ only; for older versions: age(clock_timestamp(), state_change) as wait_age`

</div>
<div className="article-corrections-added">

**+ Added**

Clarified that `(clock_timestamp() - state_change)::interval(0)` on PG13 and older measures time in the current activity state (`state_age`), not exact lock-wait duration (use `log_lock_waits` for durations of waits exceeding `deadlock_timeout` (shorter waits are not logged)).

</div>
</div>

<p className="article-corrections-topic">pg_cancel_backend() is ignored for idle-in-transaction roots</p>

<div className="article-corrections-pair">
<div className="article-corrections-removed">

**− Removed**

grab the PID and use `pg_cancel_backend(..) / pg_terminate_backend(..)` to interrupt it and unblock other sessions.

</div>
<div className="article-corrections-added">

**+ Added**

Clarified that `pg_cancel_backend(pid)` only interrupts an active statement; PostgreSQL ignores cancel signals on `idle in transaction` sessions (like both example roots), which require the client to commit/rollback or `pg_terminate_backend(pid)`.

</div>
</div>

<p className="article-corrections-topic">Root query text can differ from the statement that acquired the lock</p>

<div className="article-corrections-pair">
<div className="article-corrections-removed">

**− Removed**

find the "offending" queries -- those that are the "roots" of each blocking tree

</div>
<div className="article-corrections-added">

**+ Added**

Clarified that the root PID identifies the blocking session/transaction, while `pg_stat_activity.query` shows only its current or most recent statement (an earlier statement in the same transaction may have acquired the lock).

</div>
</div>

<p className="article-corrections-topic">psql 15+ \watch timing behavior</p>

<div className="article-corrections-pair">
<div className="article-corrections-removed">

**− Removed**

`\watch 10` ... with 10-second pauses

</div>
<div className="article-corrections-added">

**+ Added**

Noted that `psql` 14 and earlier sleep 10 seconds between runs, whereas `psql` 15+ uses a periodic 10-second timer on builds with POSIX `sigwait` support (so query runtime counts toward the interval).

</div>
</div>

Verified against PostgreSQL 14.0 and 15.0 source and docs ([`queries.sgml`](https://github.com/postgres/postgres/blob/REL_14_0/doc/src/sgml/queries.sgml#L2121-L2123), [`mvcc.sgml`](https://github.com/postgres/postgres/blob/REL_14_0/doc/src/sgml/mvcc.sgml#L1501-L1504), [`func.sgml`](https://github.com/postgres/postgres/blob/REL_14_0/doc/src/sgml/func.sgml#L21960-L21965), [`postgres.c`](https://github.com/postgres/postgres/blob/REL_14_0/src/backend/tcop/postgres.c#L3322-L3326), [`timestamp.c`](https://github.com/postgres/postgres/blob/REL_14_0/src/backend/utils/adt/timestamp.c#L3713-L3784), [`psql/command.c`](https://github.com/postgres/postgres/blob/REL_15_0/src/bin/psql/command.c#L5019-L5020)) and [pgTrue audit report](https://pgtrue.postgres.ai/shared/brief/01a2541b-51d2-74f0-8934-4230e368cedf).

</details>
</aside>

When it comes to the lock monitoring and troubleshooting, you can start with basic queries collected at these PostgreSQL Wiki pages:

- [Lock Monitoring](https://wiki.postgresql.org/wiki/Lock_Monitoring)
- [Lock dependency information](https://wiki.postgresql.org/wiki/Lock_dependency_information)

<img
  src="/assets/blog/20211018-block-chain-meme.png"
  alt="Example output of the query for 'lock trees' analysis"
  width="40%"
  hspace="5"
  align="right"
/>
For more convenient (hence faster, in many cases) troubleshooting, you might want
to use some advanced query, presenting results in a form that allows you to quickly:

- find the "offending" blocking sessions -- the "roots" of each blocking tree (a.k.a. "lock queues", "wait queues", or "blocking chains"; in a previous post, we've discussed and demonstrated how queries acquiring locks may organize multiple lock queues, see ["Zero-downtime Postgres schema migrations need this: lock_timeout and retries. Problem demonstration"](https://postgres.ai/blog/20210923-zero-downtime-postgres-schema-migrations-lock-timeout-and-retries#problem-demonstration)). Note that `pg_stat_activity.query` shows the session's current or most recent statement, which may differ from an earlier statement in the same open transaction that actually acquired the lock -- use the root PID to identify the transaction and inspect its history before blaming the displayed SQL.
- decide what to do to fix it -- check `state` first. `pg_cancel_backend(pid)` interrupts an actively running statement, whereas PostgreSQL ignores query cancellation for `idle in transaction` sessions (such as both root sessions in the example output below); for idle transactions holding transaction-level locks, have the application commit/rollback or use `pg_terminate_backend(pid)` if rolling back that transaction is acceptable. Session-level advisory locks survive commit and rollback: their owning session must release them with matching advisory unlock calls, or end the session. Check the lock type before choosing a remedy.

Here are two examples of other people's work that you might find helpful:

- "Active Session History in PostgreSQL: blocker and wait chain" by [Bertrand Drouvot](https://twitter.com/BertrandDrouvot) – this post describes the recursive CTE query [`pg_ash_wait_chain.sql`](https://github.com/pgsentinel/pg_ash_scripts/blob/master/pg_ash_wait_chain.sql) that is useful for those who use the [pgsentinel](https://github.com/pgsentinel/pgsentinel) extension. The query is inspired by [Tanel Poder](https://twitter.com/TanelPoder)'s script for Oracle.
- [`locktree.sql`](https://github.com/dataegret/pg-utils/blob/master/sql/locktree.sql) – query to display a tree of blocking sessions based on the information from `pg_locks` and `pg_stat_activity`, by Victor Yegorov.

I've experimented with the latter for some time and eventually started to add some additional bits of information to it – first of all, based on `pg_blocking_pids(..)` [introduced in PostgreSQL 9.6](https://paquier.xyz/postgresql-2/postgres-9-6-feature-highlight-pg-blocking-pids/). At some point, I rewrote the query from scratch, so consider it as the third option for the "advanced" lock issue troubleshooting.

The function `pg_blocking_pids(..)`, [per documentation](https://www.postgresql.org/docs/current/functions-info.html), should not be used often:

> Frequent calls to this function could have some impact on database performance, because it needs exclusive access to the lock manager's shared state for a short time.

Still, it is very useful, so I recommend using it as an ad hoc tool, with additional protective measures:

- do not run it frequently and avoid using it in monitoring,
- use low values for `statement_timeout` to minimize the possible impact on other sessions.

Another improvement is `pg_locks.waitstart` added in PostgreSQL 14, which shows how much time the processes are waiting for the lock.

It is now time to discuss the query itself. As the first step, let's enabling timing reporting and set a low value for `statement_timeout`:

```
\timing on
set statement_timeout to '100ms';
```

And now run the query:

```sql
with recursive activity as (
  select
    case when a.state is distinct from 'idle' then pg_blocking_pids(a.pid) else '{}'::int[] end as blocked_by,
    a.pid,
    a.state,
    a.wait_event_type,
    a.wait_event,
    a.backend_xid,
    a.backend_xmin,
    a.datname,
    a.usename,
    a.query,
    (clock_timestamp() - a.xact_start)::interval(0) as tx_age,
    -- pg_locks.waitstart is PG14+; on PG13 and older, (clock_timestamp() - a.state_change)::interval(0)
    -- reports time in the current state (state_age, not exact lock-wait age; log_lock_waits records waits exceeding deadlock_timeout, not every wait)
    (clock_timestamp() - (select max(l.waitstart) from pg_locks l where a.pid = l.pid and not l.granted))::interval(0) as wait_age
  from pg_stat_activity a
), blockers as (
  select
    coalesce(array_agg(distinct c order by c), '{}'::int[]) as pids
  from (
    select unnest(blocked_by)
    from activity
  ) as dt(c)
), all_nodes as (
  select * from activity
  union all
  -- pg_blocking_pids() reports PID 0 for a prepared transaction holding a conflicting lock
  select
    '{}'::int[] as blocked_by,
    0 as pid,
    'prepared' as state,
    null::text as wait_event_type,
    null::text as wait_event,
    null::xid as backend_xid,
    null::xid as backend_xmin,
    null::name as datname,
    null::name as usename,
    '<prepared transaction -- inspect pg_prepared_xacts and pg_locks>' as query,
    null::interval as tx_age,
    null::interval as wait_age
  from blockers
  where 0 = any(blockers.pids)
), tree as (
  select
    n.*,
    1 as level,
    n.pid as top_blocker_pid,
    array[n.pid] as path
  from all_nodes n, blockers
  where
    n.pid = any(blockers.pids)
    and n.blocked_by = '{}'::int[]
  union all
  select
    n.*,
    tree.level + 1 as level,
    tree.top_blocker_pid,
    tree.path || n.pid as path
  from all_nodes n
  join tree on tree.pid = any(n.blocked_by)
  where
    not (n.pid = any(tree.path))
)
select
  pid,
  blocked_by,
  case when wait_event_type = 'Lock' then 'waiting' else replace(state, 'idle in transaction', 'idletx') end as state,
  wait_event_type || ':' || wait_event as wait,
  wait_age,
  tx_age,
  to_char(age(backend_xid), 'FM999,999,999,990') as xid_age,
  to_char(2147483647 - age(backend_xmin), 'FM999,999,999,990') as xmin_ttf,
  datname,
  usename,
  (select count(distinct t1.pid) from tree t1 where tree.pid = any(t1.path) and t1.pid <> tree.pid) as blkd,
  format(
    '%s %s%s',
    lpad('[' || pid::text || ']', 9, ' '),
    repeat('.', level - 1) || case when level > 1 then ' ' end,
    left(query, 1000)
  ) as query
from tree
order by top_blocker_pid, level, pid

\watch 10
```

Note that I've used:

- a low `statement_timeout` value, as discussed, and
- `\watch 10` instead of `;` -- this tells `psql` to repeat the query every 10 seconds until interrupted with `Ctrl-C` (`psql` 14 and earlier sleep 10 seconds after each execution; `psql` 15+ uses a periodic 10-second timer on builds with POSIX `sigwait` support, where query execution counts toward the interval).

The following is a **historical seven-session illustration**, retained from an earlier query revision, not the literal output of the revised SQL above. The revised `UNION ALL` query emits **10 path rows for these 7 distinct PIDs**: PID 641594 has both a direct path from 641449 and a path through 641586, and each path reaches 641588 and 641590. The cycle guard does not deduplicate these valid paths; `blkd` counts distinct descendants, not result rows. Count distinct PIDs when estimating affected sessions.

For complete activity visibility, use an appropriately authorized monitoring role such as a member of `pg_read_all_stats`. Otherwise hidden `state = NULL` rows satisfy `IS DISTINCT FROM 'idle'`, so idle sessions can also incur blocker lookups.

Historical illustration:

```
   pid   |   blocked_by    |  state  |        wait        | wait_age |  tx_age  | xid_age |   xmin_ttf    | datname  | usename  | blkd |                          query
---------+-----------------+---------+--------------------+----------+----------+---------+---------------+----------+----------+------+---------------------------------------------------------
  641449 | {}              | idletx  | Client:ClientRead  |          | 00:01:23 | 4       |               |     test |      nik |    4 |   [641449] update table1 set id = id;
  641586 | {641449}        | waiting | Lock:transactionid | 00:01:12 | 00:01:12 | 3       | 2,147,483,637 |     test |      nik |    3 |   [641586] . delete from table1 ;
  641594 | {641586,641449} | waiting | Lock:relation      | 00:00:53 | 00:00:53 | 2       | 2,147,483,637 |     test |      nik |    2 |   [641594] .. alter table table1 add column data jsonb;
  641588 | {641594}        | waiting | Lock:relation      | 00:00:49 | 00:00:49 |         | 2,147,483,637 |     test |      nik |    0 |   [641588] ... select * from table1 where id = 1;
  641590 | {641594}        | waiting | Lock:relation      | 00:00:45 | 00:00:45 |         | 2,147,483,637 |     test |      nik |    0 |   [641590] ... select * from table1;
  641667 | {}              | idletx  | Client:ClientRead  |          | 00:00:39 | 1       |               |     test |      nik |    1 |   [641667] drop table table2;
  641669 | {641667}        | waiting | Lock:relation      | 00:00:23 | 00:00:23 |         | 2,147,483,637 |     test |      nik |    0 |   [641669] . select * from table2;
(7 rows)
```

_Update 2022-05-15: Many thanks to [Aleksey Lesovsky](https://github.com/lesovsky) for reviewing this article, script fixes, and corrections._

[![pgTrue fact-check](https://pgtrue.postgres.ai/badge/01a2541b-51d2-74f0-8934-4230e368cedf/radar.svg?v=13)](https://pgtrue.postgres.ai/shared/brief/01a2541b-51d2-74f0-8934-4230e368cedf)

<BlogFooter author={nik} />
