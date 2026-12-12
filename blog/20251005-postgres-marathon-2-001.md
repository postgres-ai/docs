---
title: "#PostgresMarathon 2-001: Lightweight and heavyweight locks"
date: 2025-10-05
authors: nik
tags: [Postgres insights, PostgresMarathon, internals, locks, lockmanager]
---

To warm up, let's talk about lightweight and heavyweight locks (or "regular locks" or just "locks").

I'm using these materials:
- PG docs (first of all, https://www.postgresql.org/docs/current/explicit-locking.html)
- LockManager source code – src/backend/storage/lmgr (and first of all, README https://github.com/postgres/postgres/blob/master/src/backend/storage/lmgr/README)
- Egor Rogov's "PostgreSQL Internals", Part III "Locks"

<!--truncate-->

<aside className="article-corrections" aria-label="Article corrections">

<details>
<summary>5 corrections made on <time dateTime="2026-12-08">2026-12-08</time></summary>

<p className="article-corrections-topic">Heavyweight lock lifetime exceptions</p>

<div className="article-corrections-pair">
<div className="article-corrections-removed">

**− Removed**

acquired heavyweight locks can be released only when COMMIT or ROLLBACK happens, never before

</div>
<div className="article-corrections-added">

**+ Added**

Regular transaction-level heavyweight locks are normally held until `COMMIT` or `ROLLBACK`, with three exceptions: `ROLLBACK TO SAVEPOINT` releases locks first acquired after that savepoint, internal relation-extension locks release mid-statement, and session-level advisory locks survive transaction end until explicitly released or the session ends.

</div>
</div>

<p className="article-corrections-topic">Case-sensitive wait_event_type filter</p>

<div className="article-corrections-pair">
<div className="article-corrections-removed">

**− Removed**

`wait_event_type = 'lwlock'`

</div>
<div className="article-corrections-added">

**+ Added**

`wait_event_type = 'LWLock'` (case-sensitive; lowercase `'lwlock'` misses those waits).

</div>
</div>

<p className="article-corrections-topic">wait_event column holds tranche name alone</p>

<div className="article-corrections-pair">
<div className="article-corrections-removed">

**− Removed**

particular wait event (column `wait_event`), we can see cases like `'LWLock:SubtransSLRU'`, `'LWLock:BufferMapping'`, `'LWLock:LockManager'`

</div>
<div className="article-corrections-added">

**+ Added**

The `wait_event` column stores the tranche name alone (`'SubtransSLRU'`, `'BufferMapping'`, `'LockManager'`). Match `wait_event_type = 'LWLock'` and `wait_event = 'LockManager'` separately in SQL filters.

</div>
</div>

<p className="article-corrections-topic">LWLock waits are not limited to heavily loaded systems</p>

<div className="article-corrections-pair">
<div className="article-corrections-removed">

**− Removed**

LWLock contention is observed only in heavily loaded systems

</div>
<div className="article-corrections-added">

**+ Added**

Sustained LWLock contention typically shows up in heavily loaded systems, though even two competing backends can produce an LWLock wait.

</div>
</div>

<p className="article-corrections-topic">Idle-in-transaction blockers in heavyweight lock contention</p>

<div className="article-corrections-pair">
<div className="article-corrections-removed">

**− Removed**

contention → fix your SQL/schema

</div>
<div className="article-corrections-added">

**+ Added**

contention → fix your SQL, schema, or transaction lifecycle (such as sessions left `idle in transaction` while waiting for user input or external calls)

</div>
</div>

Verified against PostgreSQL 18.0 source and docs ([`mvcc.sgml`](https://github.com/postgres/postgres/blob/REL_18_0/doc/src/sgml/mvcc.sgml#L1107-L1113), [`bufmgr.c`](https://github.com/postgres/postgres/blob/REL_18_0/src/backend/storage/buffer/bufmgr.c#L954-L960), [`wait_event.c`](https://github.com/postgres/postgres/blob/REL_18_0/src/backend/utils/activity/wait_event.c#L386-L387), [`lwlock.c`](https://github.com/postgres/postgres/blob/REL_18_0/src/backend/storage/lmgr/lwlock.c#L152-L177)) and [pgTrue audit report](https://pgtrue.postgres.ai/shared/brief/01a253f3-0f58-7135-bddd-0f8b4781b443).

</details>
</aside>

Lightweight locks ("LWLocks"):
- internal mechanism to coordinate access to shared memory structures
- usually very short, so they are typically released really fast (although may take longer – for example, to protect I/O operations)
- can be exclusive (for writes) or shared (for read-only ops)
- interesting fact from lmgr/README: "if a process has to wait for an LWLock, it blocks on a SysV semaphore so as to not consume CPU time" – we'll return to this later
- in general, very well optimized in modern Postgres versions; sustained LWLock contention typically shows up in heavily loaded systems (though even two competing backends can produce an LWLock wait, so check `wait_event` on slow queries even at low concurrency)
- normally, we don't have a direct way to observe LWLocks (there is a setting `trace_lwlocks`, which requires `LOCK_DEBUG` at compilation time, so it's only for hacking/debugging purposes), but we do talk of them a lot when Postgres suffers from LWLock contention -- when we see active sessions in `pg_stat_activity` with `wait_event_type = 'LWLock'` (case-sensitive; lowercase `'lwlock'` misses them). The `wait_event` column stores the tranche name alone -- such as `'SubtransSLRU'`, `'BufferMapping'`, or `'LockManager'` -- often written together with `wait_event_type` as `LWLock:SubtransSLRU`, `LWLock:BufferMapping`, or `LWLock:LockManager` in shorthand. In SQL filters, match `wait_event_type = 'LWLock'` and `wait_event = 'LockManager'` separately.

Heavyweight locks:
- used to coordinate concurrent access to various high-level resources including but not limited to: databases, tables, indexes, rows
- regular transaction-level heavyweight locks (such as table and row locks) are normally held until `COMMIT` or `ROLLBACK`, with important exceptions: `ROLLBACK TO SAVEPOINT` releases locks first acquired after that savepoint, internal locks such as relation-extension locks are released mid-statement, and session-level advisory locks (`pg_advisory_lock`) survive both `COMMIT` and `ROLLBACK` until explicitly released or the session ends (a classic trap with connection poolers)
- there is a deadlock detection mechanism – this is one of the jobs of Lock Manager
- users can explicitly initiate a lock acquisition attempt
- attempts to acquire locks form a queue
- there are many types of locks and sophisticated rules of conflicts between them (see https://www.postgresql.org/docs/current/explicit-locking.html)
- we can observe pending and successful lock acquisition attempts using `pg_locks` (and joining it with `pg_stat_activity` on pid)

Lock Manager is a core component of Postgres responsible for managing heavyweight locks.

Key points to remember:
1. Heavyweight locks = same as just "locks"
 - contention → fix your SQL, schema, or transaction lifecycle (such as sessions left `idle in transaction` while waiting for user input or external calls)
 - transaction-level locks are normally held until `COMMIT` or `ROLLBACK` (except on `ROLLBACK TO SAVEPOINT`, internal short-lived locks like relation extension, and session-level advisory locks that survive transaction end)
2. Lightweight locks = LWLocks:
 - contention on them → lack of resources, misconfiguration, suboptimal workload patterns, or Postgres internal limitations

[![pgTrue fact-check](https://pgtrue.postgres.ai/badge/01a253f3-0f58-7135-bddd-0f8b4781b443/radar.svg?v=13)](https://pgtrue.postgres.ai/shared/brief/01a253f3-0f58-7135-bddd-0f8b4781b443)
