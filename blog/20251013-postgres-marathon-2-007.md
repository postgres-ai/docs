---
title: "#PostgresMarathon 2-007: Should we worry about pg_blocking_pids()'s observer effect?"
date: 2025-10-13
authors: nik
tags: [Postgres insights, PostgresMarathon, internals, locks, lockmanager, monitoring]
image: /assets/blog/20251013-postgres-marathon-2-007-cover.jpg
---

#PostgresMarathon 2-007: Should we worry about pg_blocking_pids()'s observer effect?

Many years ago, when developing complex automated procedures for a large company, I realized that my automation needs monitoring components. Including understanding heavyweight lock contention – for example, to recognize situations when a poorly designed change is blocked by things like autovacuum running in transaction ID wraparound prevention mode (it doesn't yield to anybody, when in this mode).

This led me to `pg_blocking_pids()` and analysis described in ["Useful queries to analyze PostgreSQL lock trees (a.k.a. lock queues)"](https://postgres.ai/blog/20211018-postgresql-lock-trees).

<!--truncate-->

<aside className="article-corrections" aria-label="Article corrections">

<details open>
<summary>Corrections on <time dateTime="2026-12-19">2026-12-19</time>: Complete setup code, recorded results table, and PG 17-19 version scope</summary>

Added the missing benchmark initialization and 100-index setup SQL/commands, a structured table of the recorded October 2025 latency and TPS metrics, explicit disclosure of preserved vs. unarchived raw artifacts, and a PostgreSQL 17/18/19 fast-path lock-slot version note. No benchmark was rerun.

</details>

<details>
<summary>Round 2 clarification on <time dateTime="2026-12-12">2026-12-12</time>: Wait reporting and causal limits</summary>

A lock acquisition can succeed on retry before reporting a wait. The combined monitoring trial does not isolate blocker-lookup cost.

**Measurement scope:** The MacBook M1 / 8-core measurements below are historical observations. The article does not preserve a complete exact PostgreSQL patch/build, settings, initial dataset state, and repeated alternating-run record. Treat the latency/TPS figures as illustrative, not a reproducible baseline or a general 10% overhead estimate. The suggested scan-only control is a follow-up protocol, not a test already performed.

Earlier “Removed” excerpts below are a historical correction record, not current advice or executable instructions.

</details>

<details>
<summary>2 corrections made on <time dateTime="2026-12-08">2026-12-08</time></summary>

<p className="article-corrections-topic">Missing PERFORM before pg_sleep() in PL/pgSQL DO block</p>

<div className="article-corrections-pair">
<div className="article-corrections-removed">

**− Removed**

`pg_sleep(0.01);` (and missing semicolon after `end loop`)

</div>
<div className="article-corrections-added">

**+ Added**

`perform pg_sleep(0.01);` and `end loop;` (PL/pgSQL rejects a bare function call without `PERFORM`).

</div>
</div>

<p className="article-corrections-topic">Polling rate description vs. 10 ms sleep interval</p>

<div className="article-corrections-pair">
<div className="article-corrections-removed">

**− Removed**

calling `pg_blocking_pids()` ~10 times per second for *each* backend analyzed ... `10ms = 100 calls/second`

</div>
<div className="article-corrections-added">

**+ Added**

Clarified that `perform pg_sleep(0.01)` sleeps at least 10 ms between sweeps of `pg_stat_activity` (at most 100 sweeps/sec before query execution time and sleep overhead), and that exact achieved lookup rate requires counting completed sweeps and PID lookups.

</div>
</div>

Verified against PostgreSQL 18.0 docs ([`plpgsql.sgml`](https://github.com/postgres/postgres/blob/REL_18_0/doc/src/sgml/plpgsql.sgml#L1107-L1119), [`func.sgml`](https://github.com/postgres/postgres/blob/REL_18_0/doc/src/sgml/func.sgml#L11338-L11339)) and [pgTrue audit report](https://pgtrue.postgres.ai/shared/brief/01a253e7-248d-7d8f-85b3-d347c307d30c).

</details>
</aside>

Unfortunately, there is a catch – as the [docs for `pg_blocking_pids()`](https://www.postgresql.org/docs/current/functions-info.html) describe:

> Frequent calls to this function could have some impact on database performance, because it needs exclusive access to the lock manager's shared state for a short time.

But how bad is it?

First, let's study the code (I use PG18 sources here), it [starts here](https://github.com/postgres/postgres/blob/de2b62f4758786ae353baf161acb4a43dd9e0c8c/src/backend/utils/adt/lockfuncs.c#L466). The comment to the function itself doesn't reveal extra secrets compared to the docs (though it has an interesting consideration for parallel-query cases, which is touched on in the docs too), so let's go deeper, function [`GetBlockerStatusData()`](https://github.com/postgres/postgres/blob/de2b62f4758786ae353baf161acb4a43dd9e0c8c/src/backend/storage/lmgr/lock.c#L3966), its comment has some words about potential observer effect:

```c
 * The design goal is to hold the LWLocks for as short a time as possible;
 * thus, this function simply makes a copy of the necessary data and releases
 * the locks, allowing the caller to contemplate and format the data for as
 * long as it pleases.
```

And inside, we [see this](https://github.com/postgres/postgres/blob/de2b62f4758786ae353baf161acb4a43dd9e0c8c/src/backend/storage/lmgr/lock.c#L4004-L4009):

```c
		/*
		 * Acquire lock on the entire shared lock data structure.  See notes
		 * in GetLockStatusData().
		 */
		for (i = 0; i < NUM_LOCK_PARTITIONS; i++)
			LWLockAcquire(LockHashPartitionLockByIndex(i), LW_SHARED);
```

So, it acquires ALL 16 partition locks (`NUM_LOCK_PARTITIONS = 16`, we discussed it before), using `LW_SHARED`. Potentially blocking attempts coming from backends to acquire an exclusive LWLock or a few (if multiple partitions need to be locked).

As promised, these locks are quickly released – [a few lines below](https://github.com/postgres/postgres/blob/de2b62f4758786ae353baf161acb4a43dd9e0c8c/src/backend/storage/lmgr/lock.c#L3927-L3935) we see it (notice considerations about the order – interesting design decision to release them going backwards!):

```c
	/*
	 * And release locks.  We do this in reverse order for two reasons: (1)
	 * Anyone else who needs more than one of the locks will be trying to lock
	 * them in increasing order; we don't want to release the other process
	 * until it can get all the locks it needs. (2) This avoids O(N^2)
	 * behavior inside LWLockRelease.
	 */
	for (i = NUM_LOCK_PARTITIONS; --i >= 0;)
		LWLockRelease(LockHashPartitionLockByIndex(i));
```

During this brief period of time if some backend attempts to acquire an exclusive LWLock (`LW_EXCLUSIVE`) to one or a few of 16 partitions of the main lock table, it can encounter contention. `LWLockAcquire` retries after queueing and can succeed before wait reporting begins; `LWLock:LockManager` is reported only if it reaches the wait path. Missing wait samples do not rule out conflicting acquisition attempts.

What kinds of workload can suffer from this the most? Well, those that acquire exclusive `LW_EXCLUSIVE` frequently – for example, those that already experience `LWLock:LockManager` contention, and our actions can "make things worse".

Another aspect here: if we have many rows to analyze in `pg_stat_activity` and `pg_locks`, there is a good chance that we'll be calling `pg_blocking_pids()` multiple times during a single call of our monitoring query. This is how SQL works: if we put `pg_blocking_pids()` to the SELECT clause of our query, it's going to be executed for each row in the result set.

I like the idea pganalyze has [here](https://pganalyze.com/blog/postgres-lock-monitoring#behind-the-scenes-pg_blocking_pids) – running the function only for rows that have wait event 'Lock':

```sql
select pid, pg_blocking_pids(pid)
from pg_stat_activity
where wait_event_type = 'Lock';
```

They also allow disabling lock analysis completely, recognizing the risks of `pg_blocking_pids()`'s observer effect.

Let's do a simple benchmark. Adding a hundred extra indexes to `pgbench_accounts` (as we did before) and running `--select-only` workload, we'll make backends work with the main lock table a lot, causing `LWLock:LockManager` contention already. Then we'll run the "monitoring" block in a loop, scanning `pg_stat_activity` and calling `pg_blocking_pids(pid)` for every row with a 10 ms sleep (`perform pg_sleep(0.01)`) between iterations -- an upper bound of 100 sweeps per second before query execution time and timer overhead (to measure the exact achieved polling rate, count completed sweeps and PID lookups over the 600-second run).

I'm going to run it on my macbook m1 this time – partially because I'm curious to see `LWLock:LockManager` contention on a smaller machine. Last time we checked 16 vCPUs (Intel), this time it will be 8 (ARM).

pgbench initialized with `-s10` (1,000,000 rows in `pgbench_accounts` with 1 primary-key index), plus 100 extra indexes to reach 101 indexes total (102 locked relations per query, exceeding PostgreSQL 18's default 64 fast-path slots per backend):

```bash
pgbench -i -s10 -U postgres postgres
```

```sql
do $$
declare
  i int;
begin
  for i in 1..100 loop
    execute format('create index idx_pgbench_accounts_aid_%s on pgbench_accounts (aid)', i);
  end loop;
end $$;
analyze pgbench_accounts;
```

Then we run `pgbench` twice, 10 minutes each: Phase 1 without the monitoring loop, and Phase 2 with the monitoring `DO` block running concurrently in a second `psql` session. Here is the `pgbench` call:

```bash
pgbench -r -n -T600 -P10 --select-only -j8 -c8 -U postgres postgres
```

The "monitoring" part (launched in a second `psql` session at the start of Phase 2):

```sql
do $$
declare
  start_time timestamptz := clock_timestamp();
begin
  while clock_timestamp() - start_time < interval '600 seconds' loop
    perform pg_blocking_pids(pid) from pg_stat_activity;
    perform pg_sleep(0.01);  -- 10ms sleep between sweeps (up to 100 sweeps/sec minus query & timer overhead)
  end loop;
end $$;
```

(To isolate `pg_blocking_pids()` from `pg_stat_activity` scanning in a follow-up test, add a third alternating control phase that runs `perform pid from pg_stat_activity;` with the same 10 ms sleep.)

I used Cursor to run Postgres 18 in container, with all settings default (doesn't matter here), so `max_locks_per_transaction` is default, 64. Having 101 indexes is enough to cause contention on PostgreSQL 18 and 19 (where fast-path lock slots scale with `max_locks_per_transaction`, giving 64 slots across 4 groups of 16; on PostgreSQL 17, fast-path locking is fixed at 16 slots per backend, so overflow begins much earlier).

Using new Browser feature I also asked Cursor to install [postgres_ai monitoring](https://gitlab.com/postgres-ai/postgres_ai) – it was fun to see how it looks at the browser, troubleshooting various issues but successfully having monitoring for our experiment.

And here is the result:

![Benchmark results comparison](/assets/blog/20251013-postgres-marathon-2-007-01.png)

Comparing main SELECT's latencies from the pgbench output:

- phase 1 (without monitoring query):
    ```
         0.459           0 SELECT abalance FROM pgbench_accounts WHERE aid = :aid;
    ```
- phase 2 (with background `pg_blocking_pids()`):
    ```
         0.505           0 SELECT abalance FROM pgbench_accounts WHERE aid = :aid;
    ```

### Recorded results and environment notes (October 2025)

| Phase (600 s, `-c8 -j8`) | Mean `SELECT` latency (ms) | Throughput (TPS) |
|---|---:|---:|
| Phase 1: baseline (`pgbench` only) | `0.459` | `17,394` |
| Phase 2: `pgbench` + `pg_blocking_pids()` loop | `0.505` | `15,812` |
| Delta (Phase 2 vs. Phase 1) | `+0.046` (`+10.0%`) | `-1,582` (`-9.1%`) |

- **Environment:** MacBook M1 (8 ARM cores), PostgreSQL 18 in a local Docker container with default settings (`max_locks_per_transaction = 64`), `pgbench -s10` + 100 extra indexes (101 total).
- **Preserved vs. unarchived artifacts:** The October 2025 run preserved the monitoring graph above and these per-phase latency and TPS totals, but did not archive the full raw `pgbench` output logs, exact PG 18 minor patch/image tag, Docker CPU/memory limits, completed sweep/lookup counts, or multi-run variance. No benchmark was rerun for this update.

- First of all, we do have `LWLock:LockManager` contention on this smaller machine (notice the red area on the second graph). It confirms the idea that we all should be aware of this problem. Though in this particular experiment it wasn't huge – 8 competing backends is quite low.
- In the reported trial, adding the combined activity scan and blocker-lookup loop coincided with SELECT latency increasing from 0.459 ms to 0.505 ms (about 10%) and TPS falling from 17,394 to 15,812. This comparison does not isolate the incremental cost of `pg_blocking_pids()`: it also adds `pg_stat_activity` scans, and run-to-run variance is not quantified. For a causal estimate, alternate and repeat the 600-second baseline and monitoring conditions, including an activity-scan-only control; record latency, throughput, completed sweeps, and blocker calls.

Noticeable change, yet not significant. Of course, it can be more significant on a larger server, with hundreds of active sessions observed during performance issues.

Still, I would pay this "price" for having good lock analysis with history. What about you?

[![pgTrue fact-check](https://pgtrue.postgres.ai/badge/01a253e7-248d-7d8f-85b3-d347c307d30c/radar.svg?v=13)](https://pgtrue.postgres.ai/shared/brief/01a253e7-248d-7d8f-85b3-d347c307d30c)