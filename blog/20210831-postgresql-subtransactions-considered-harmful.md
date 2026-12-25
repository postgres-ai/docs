---
author: 'Nikolay Samokhvalov'
authorimg: /assets/images/nik.jpg
date: 2021-08-31 12:06:00
publishDate: 2021-08-31 12:06:00
linktitle: 'PostgreSQL subtransactions considered harmful'
title: 'PostgreSQL subtransactions considered harmful'
description: 'PostgreSQL subtransactions (nested transactions) may cause multiple performance and scalability issues: higher rates of XID growth and higher risks of transaction ID wraparound, performance degradation when more than PGPROC_MAX_CACHED_SUBXIDS (64) are used in a session, drastic performance slowdowns when subtransactions are combined with SELECT .. FOR UPDATE, and finally, brief downtime on standbys when subtranasctions used on the primary in paralell with long-running transactions or just slow statements. Subtransactions can be created using SAVEPOINT in regular SQL or using EXCEPTION WHEN blocks in PL/pgSQL.'
weight: 0
image: /assets/thumbnails/20210831-harmful-subtransactions.png
tags:
  - Postgres insights
  - Subtransactions
  - SAVEPOINT
  - Nested transactions
  - PostgreSQL performance
  - XID
---

import { DbLabBanner } from '@site/src/components/DbLabBanner'
import { BlogFooter } from '@site/src/components/BlogFooter'
import { nik } from '@site/src/config/authors'

#### _An opinionated overview of four cases against using PostgreSQL subtransactions_

#### _💬 [Hacker News discussion](https://news.ycombinator.com/item?id=28374333)_

#### _💬 ["Why we spent the last month eliminating PostgreSQL subtransactions" (GitLab)](https://about.gitlab.com/blog/2021/09/29/why-we-spent-the-last-month-eliminating-postgresql-subtransactions/)_

This article discusses what subtransactions are, how to create them, and how widely they are used nowadays. Next, we try to understand why they have a terrible reputation among PostgreSQL experts who operate heavily loaded systems. We overview four problems that may arise in a Postgres database in which subtransactions are used, and load grows. In the end, we discuss the short-term and long-term options for PostgreSQL users willing to solve the ongoing or prevent future problems related to subtransactions.

<!--truncate-->

<aside className="article-corrections" aria-label="Article corrections">

<details open>
<summary>Corrections on <time dateTime="2026-12-25">2026-12-25</time>: Public benchmark records for Problems 2 and 4</summary>

On December 19 we wrote in Problem 4 that the full `postgresql.conf` was not archived. That was wrong. The settings are public in the playbook repository, and they include `wal_level = logical`. We added them, and we added the full environment and the raw data for the Problem 2 benchmark.

We also clarified four points:
- the long transaction on the primary needs an assigned XID,
- PostgreSQL 17+ rounds the automatic `subtransaction_buffers` value down to a multiple of 16 blocks,
- PostgreSQL 16+ has a function that shows subtransaction overflow for each backend,
- `perf top` shows shares of CPU samples and does not count calls.

No benchmarks were rerun.

</details>

<details>
<summary>Corrections on <time dateTime="2026-12-19">2026-12-19</time>: FOR UPDATE serialization, subtransaction prerequisites, and benchmark environment</summary>

Fixed the `SELECT .. FOR UPDATE` description in Problem 3: plain `FOR UPDATE` waits on conflicting row locks and serializes workers competing for the same rows rather than guaranteeing high throughput (queue consumers use `SKIP LOCKED` when they can tolerate an inconsistent view). Front-loaded the safety prerequisites in Problem 2's verdict (verify XID assignment, atomicity, rollback, and retry semantics before splitting transactions or removing savepoints) and marked the superseded 2021 excerpt in the 2026-12-08 correction block as historical text. Structured the historical August 2021 benchmark environment details (compute, storage disclosure, OS, PostgreSQL 14beta3, dataset, and configuration) for Problems 2 and 4, and added PostgreSQL 17/18/19 notes on `subtransaction_buffers` and SLRU bank locking.

No benchmarks were rerun; all reported timings remain historical 2021 observations.

</details>

<details>
<summary>Fresh-report corrections on <time dateTime="2026-12-12">2026-12-12</time>: Wraparound protection and Django rollback scope</summary>

Corrected the distinction between refused XID allocation and an administrator-initiated single-user restart, with PostgreSQL 17 recovery guidance. Clarified that Django `atomic(savepoint=False)` removes the inner savepoint, not transaction/error handling; exceptions can roll back earlier work at an enclosing boundary.

Earlier “Removed” excerpts remain historical records, not executable advice. No benchmark has been rerun and no new grade is claimed; the live radar/report below is unchanged.

</details>

<details>
<summary>Follow-up clarification on <time dateTime="2026-12-12">2026-12-12</time>: Benchmark prerequisites and version boundaries</summary>

Added the logical-WAL prerequisite for the three-savepoint standby scenario, distinguished wait samples from simultaneous sessions, and documented explicit top-level XID allocation. The 32-buffer calculation and watch timing are historical; PostgreSQL 17 cache sizing/row naming and newer POSIX psql timing need different checks. Transaction splitting must preserve application atomicity.

Earlier “Removed” excerpts are a historical correction record, not current advice or instructions to execute. These edits do not constitute a new benchmark or a new pgTrue grade; the live report remains linked below.

</details>

<details>
<summary>1 correction made on <time dateTime="2026-12-08">2026-12-08</time></summary>

<p className="article-corrections-topic">RELEASE SAVEPOINT and the 64-XID subtransaction cache</p>

<div className="article-corrections-pair">
<div className="article-corrections-removed">

**− Removed (historical superseded text, do not follow)**

> What happens if we run `RELEASE SAVEPOINT` statements to maintain the number of active subtransactions below `PGPROC_MAX_CACHED_SUBXIDS`? Result: no degradation happens when passing the threshold defined by `PGPROC_MAX_CACHED_SUBXIDS`, even if we created overall 100 subtransactions in each transaction.
>
> Earlier superseded verdict (removed): avoid having more than 64 active subtransactions in a session (incorrectly implied `RELEASE SAVEPOINT` frees cache slots and omitted transaction-atomicity prerequisites).

</div>
<div className="article-corrections-added">

**+ Added**

Does `RELEASE SAVEPOINT` prevent overflowing `PGPROC_MAX_CACHED_SUBXIDS`? No. Even though our earlier benchmark with `RELEASE SAVEPOINT` showed no measurable slowdown up to 100 savepoints, `RELEASE SAVEPOINT` does not free slots in the 64-entry `PGPROC` subxid cache for subtransactions that received an XID. Once a subtransaction gets an XID, `CommitSubTransaction()` passes that XID up to its parent (`AtSubCommit_childXids()` in `xact.c`), and the backend keeps advertising it as a non-aborted child until the top-level transaction ends. Assigning a 65th non-aborted child XID inside the same top-level transaction sets `overflowed = true` (`varsup.c`), even at nesting depth 1.

Verdict: avoid accumulating more than `PGPROC_MAX_CACHED_SUBXIDS` (64 by default) non-aborted subtransactions with assigned XIDs in a single top-level transaction, regardless of nesting depth or `RELEASE SAVEPOINT`. Split large transactions instead of relying on `RELEASE SAVEPOINT`.

</div>
</div>

Verified against PostgreSQL source ([`src/include/storage/proc.h`](https://github.com/postgres/postgres/blob/REL_12_8/src/include/storage/proc.h#L25-L36), [`src/backend/access/transam/varsup.c`](https://github.com/postgres/postgres/blob/REL_12_8/src/backend/access/transam/varsup.c#L224-L234), and [`src/backend/access/transam/xact.c`](https://github.com/postgres/postgres/blob/REL_12_8/src/backend/access/transam/xact.c#L4814-L4817)) and [pgTrue audit report](https://pgtrue.postgres.ai/shared/brief/d44845a1-484a-4f98-9401-6eb9d4594e1c).

</details>

<details>
<summary>3 corrections made on <time dateTime="2025-09-22">2025-09-22</time></summary>

<p className="article-corrections-topic">Total versus additional XID consumption</p>

<div className="article-corrections-pair">
<div className="article-corrections-removed">

**− Removed**

One may have, say, 1000 writing transactions per second, but if they all use 10 subtransactions, then XID is incremented by 10000 per second.

</div>
<div className="article-corrections-added">

**+ Added**

At 1000 writing transactions per second, if each transaction uses 10 subtransactions that each receive an XID, the total consumption is 11,000 XIDs per second: 1000 for the top-level transactions plus 10,000 for their subtransactions.

</div>
</div>

<p className="article-corrections-topic">Standby visibility checks</p>

<div className="article-corrections-pair">
<div className="article-corrections-removed">

**− Removed**

The `xmin` values in tuples have XID belonging to subtransactions, so each time we read such tuple and need to check its visibility, subtransaction mechanism is involved

</div>
<div className="article-corrections-added">

**+ Added**

When a standby snapshot has `suboverflowed` set, visibility checks for XIDs in the snapshot's `xmin`-to-`xmax` range (`xmin` inclusive, `xmax` exclusive) look up their top-level parent in `pg_subtrans`. This applies to top-level XIDs as well as subtransaction XIDs, not to every tuple read. XIDs outside that range return before the parent lookup. A long-running transaction can keep the snapshot's `xmin` low, widening the range of XIDs that need these lookups

</div>
</div>

<p className="article-corrections-topic">Slowdown arithmetic</p>

<div className="article-corrections-pair">
<div className="article-corrections-removed">

**− Removed**

in our experiment, TPS went down ~20x during 5 minutes, from ~210k down to ~20k.

</div>
<div className="article-corrections-added">

**+ Added**

in our experiment, TPS went down ~10.5x during 5 minutes, from ~210k down to ~20k (210,000 / 20,000 = 10.5).

</div>
</div>

The standby explanation was checked against [`XidInMVCCSnapshot()`](https://github.com/postgres/postgres/blob/REL_18_3/src/backend/utils/time/snapmgr.c#L1870-L1964) and [GitLab’s account of the investigation](https://about.gitlab.com/blog/why-we-spent-the-last-month-eliminating-postgresql-subtransactions/). The slowdown correction uses the endpoints already stated in this article.

</details>
</aside>

## What is a subtransaction?

Subtransaction, also known as "nested transaction", is a transaction started by instruction within the scope of an already started transaction ([definition from Wikipedia](https://en.wikipedia.org/wiki/Nested_transaction)). This feature allows users to partially rollback a transaction, which is helpful in many cases: fewer steps need to be repeated to retry the action if some error occurs.

[The SQL standard](https://www.iso.org/standard/63556.html) defines two basic instructions describing this mechanism: `SAVEPOINT` and extension to the `ROLLBACK` statement – `ROLLBACK TO SAVEPOINT`:

```
<savepoint statement> ::=
  SAVEPOINT <savepoint specifier>

<savepoint specifier> ::=
  <savepoint name>

<rollback statement> ::=
  ROLLBACK [ WORK ] [ AND [ NO ] CHAIN ] [ <savepoint clause> ]
<savepoint clause> ::=
  TO SAVEPOINT <savepoint specifier>
```

It also defines `RELEASE SAVEPOINT` that allows erasing information about an "active" savepoint:

```
<release savepoint statement> ::=
  RELEASE SAVEPOINT <savepoint specifier>
```

PostgreSQL supports nested transactions since version 8.0 (see commit [573a71a](https://github.com/postgres/postgres/commit/573a71a5da70d6e2503c8f53e3b4f26b3b6d738d) made on June 30, 2004). It supports a slightly different syntax compared to the SQL standard – for example, allowing to omit the word `SAVEPOINT` in the `RELEASE` and `ROLLBACK` statements:

- `SAVEPOINT savepoint_name` ([doc](https://www.postgresql.org/docs/current/sql-savepoint.html))
- `ROLLBACK [ WORK | TRANSACTION ] TO [ SAVEPOINT ] savepoint_name` ([doc](https://www.postgresql.org/docs/current/sql-rollback-to.html))
- `RELEASE [ SAVEPOINT ] savepoint_name` ([doc](https://www.postgresql.org/docs/current/sql-release-savepoint.html))

Here is a simple demonstration:

<!--
```
test=# create table test0 as select 1 as i;
SELECT 1

test=# begin;
BEGIN
test=*# update test0 set i = i + 1;
UPDATE 1
test=*# savepoint s1;
SAVEPOINT

test=*# update test0 set i = i - 1000;
UPDATE 1
test=*# select * from test0;
  i
------
 -998
(1 row)
test=*# rollback to savepoint s1;
ROLLBACK

test=*# update test0 set i = i + 1;
UPDATE 1
test=*# commit;
COMMIT

test=# select * from test0;
 i
---
 3
(1 row)
```
-->

<center>
  <a href="/assets/blog/20210831/1-savepoint-example.png" target="blank">
    <img
      src="/assets/blog/20210831/1-savepoint-example.png"
      alt="Example: SAVEPOINT and ROLLBACK TO SAVEPOINT"
      border="0"
    />
  </a>
</center>

## Who is using subtransactions?

Maybe, you are.

Today, the majority of the popular ORMs and frameworks support nested transactions natively. Some examples:

- [Django](https://docs.djangoproject.com/en/3.2/topics/db/transactions/#savepoints)
- [SQLAlchemy](https://docs.sqlalchemy.org/en/14/orm/session_transaction.html#using-savepoint)
- [Ruby on Rails / Active Record](https://api.rubyonrails.org/classes/ActiveRecord/Transactions/ClassMethods.html#module-ActiveRecord::Transactions::ClassMethods-label-Nested+transactions)
- [Sequel](https://github.com/jeremyevans/sequel/blob/master/doc/transactions.rdoc#label-Nested+Transaction+Calls+-2F+Savepoints)
- [Spring Framework](https://docs.spring.io/spring-framework/docs/current/javadoc-api/org/springframework/transaction/SavepointManager.html)
- [JOOQ](https://www.jooq.org/doc/3.0/manual/sql-execution/transaction-management/#NA38AD)
- [Yii 2.0](https://www.yiiframework.com/doc/guide/2.0/en/db-dao#nesting-transactions)
- [GORM](https://gorm.io/docs/transactions.html#SavePoint-RollbackTo)
- [Sequelize](https://github.com/sequelize/sequelize/blob/v5/lib/transaction.js#L41-L42) (sometimes, in [a weird form](https://github.com/sequelize/sequelize/blob/b33d78eb81b496d303e9dc4efdd3930b6feea3ce/types/lib/model.d.ts#L2027))

Besides SAVEPOINTs, there are other ways to create subtransactions:

- `BEGIN / EXCEPTION WHEN .. / END` blocks in PL/pgSQL code (the official documentation does not describe it well; explored, for example, in this article: ["PL/PgSQL Exception and XIDs"](https://fluca1978.github.io/2020/02/05/PLPGSQLExceptions.html))
- [`plpy.subtransaction()`](https://www.postgresql.org/docs/current/plpython-subtransaction.html) in PL/Python code

One may assume that many applications that use PL/pgSQL or PL/Python functions use subtransactions. Systems that run API built on [PostgREST](https://postgrest.org/en/latest/search.html?q=plpgsql), [Supabase](https://github.com/supabase/postgres/issues/26), [Hasura](https://hasura.io/docs/latest/schema/postgres/default-values/sql-functions/#step-2-create-a-trigger) might have PL/pgSQL functions (including trigger functions) that involve `BEGIN / EXCEPTION WHEN .. / END` blocks; in such cases, those systems use subtransactions.

## Problem 1: XID growth

One of the basic issues with subtransactions is that they increment XID – the global transaction ID. Writes normally trigger assignment; when a write occurs in a nested subtransaction, its unassigned ancestors also receive XIDs. Explicit requests such as `pg_current_xact_id()` (or the older `txid_current()`) can assign a **top-level** XID without a write, but do not assign one to every open savepoint. Use `pg_current_xact_id_if_assigned()` for passive inspection on PostgreSQL 13+; requesting an XID changes consumption.

Let's see, in a database where no activity is happening:

```
test=# create table test1(i int8);
CREATE TABLE

test=# begin;
BEGIN
test=*# select pg_current_xact_id(); -- use txid_current() in Postgres 12 or older
 pg_current_xact_id
--------------------
         1549100656
(1 row)

test=*# insert into test1 select 1;
INSERT 0 1
test=*# savepoint s1;
SAVEPOINT
test=*# insert into test1 select 2;
INSERT 0 1
test=*# savepoint s2;
SAVEPOINT
test=*# savepoint s3;
SAVEPOINT
test=*# insert into test1 select 3;
INSERT 0 1
test=*# commit;
COMMIT


test=# select pg_current_xact_id();
 pg_current_xact_id
--------------------
         1549100660
(1 row)

test=# select ctid, xmin, xmax, i from test1;
 ctid  |    xmin    | xmax | i
-------+------------+------+---
 (0,1) | 1549100656 |    0 | 1
 (0,2) | 1549100657 |    0 | 2
 (0,3) | 1549100659 |    0 | 3
(3 rows)
```

In this example, the main transaction had `XID = 1549100656`, and additional XIDs – `1549100657`, `1549100658`, `1549100659` – were assigned to subtransactions defined by SAVEPOINTs `s1`, `s2`, and `s3` respectively. As a result, the tuples in the table have different `xmin` values (to learn more about `xmin`, see ["5.5 System Columns"](https://www.postgresql.org/docs/current/ddl-system-columns.html)), although they all were inserted in a single transaction. Notice that XID `1549100658` was not used in `xmin` values – no tuples were created between `savepoint s2;` and `savepoint s3;`. Overall, four XIDs were consumed instead of a single one as if could be in the case of a subtransaction-free transaction.

This example clearly shows two facts that may be not intuitive:

1. XIDs assigned to subtransactions are used in tuple headers, hence participating in MVCC tuple visibility checks – although results of subtransactions are never visible to other transactions until the main transaction is committed (in PostgreSQL, "minimal" isolation level supported is `READ COMMITTED`).
1. Subtransactions contribute to the growth of global XID value (32 bit, requiring special automated maintenance usually done by autovacuum). Therefore it implicitly increases risks associated with XID wraparound: if the mentioned maintenance is lagging for some reason and this issue is not resolved, the system can reach `xidStopLimit`, at which point wraparound protection raises an error for XID allocation; it does **not** automatically switch the server to single-user mode. This can prevent normal write workloads and cause an outage (see examples of how popular SaaS systems were down because of that: [Sentry](https://blog.sentry.io/transaction-id-wraparound-in-postgres/), [Mailchimp](https://mailchimp.com/what-we-learned-from-the-recent-mandrill-outage/)). At 1000 writing transactions per second, if each transaction uses 10 subtransactions that each receive an XID, the total consumption is 11,000 XIDs per second: 1000 for the top-level transactions plus 10,000 for their subtransactions. This might not be expected by users – poor autovacuum needs to run in the "transaction ID wraparound prevention" mode more often than it would be if subtransactions had "local" IDs inside each transaction, not "wasting" global XIDs.

**Version-specific recovery:** the PostgreSQL 14beta3 manual recommended that an administrator restart in single-user mode; that was an explicit administrative action, not an automatic mode switch. The [PostgreSQL 17 manual](https://www.postgresql.org/docs/17/routine-vacuuming.html#VACUUM-FOR-WRAPAROUND) instead advises identifying XID-age blockers and running ordinary `VACUUM` in the affected database, avoiding a single-user restart in typical cases. Follow the guidance for your installed major version. Do not substitute `VACUUM FULL` or indiscriminate `VACUUM FREEZE` for that recovery procedure.

Bottom line: there is a trade-off between active use of subtransactions and the XID growth. Understanding this "price" of using subtransactions is essential to avoid issues in heavily-loaded systems.

## Problem 2: per-session cache overflow

The details for this problem are easy to find when one starts diving into the performance of Postgres subtransactions, uses Google, and ends up reading Cybertec's blog post related to PostgreSQL subtransactions performance.

There is a per-session threshold for the number of non-aborted subtransactions with assigned XIDs per top-level transaction, exceeding which introduces an additional performance penalty: [`PGPROC_MAX_CACHED_SUBXIDS`](https://github.com/postgres/postgres/blob/78ab944cd4b9977732becd9d0bc83223b88af9a2/src/include/storage/proc.h#L25), which is 64 by default and can be changed only in Postgres source code:

```C
/*
 * Each backend advertises up to PGPROC_MAX_CACHED_SUBXIDS TransactionIds
 * for non-aborted subtransactions of its current top transaction.  These
 * have to be treated as running XIDs by other backends.
 *
 * We also keep track of whether the cache overflowed (ie, the transaction has
 * generated at least one subtransaction that didn't fit in the cache).
 * If none of the caches have overflowed, we can assume that an XID that's not
 * listed anywhere in the PGPROC array is not a running transaction.  Else we
 * have to look at pg_subtrans.
 */
#define PGPROC_MAX_CACHED_SUBXIDS 64	/* XXX guessed-at value */
```

This problem is covered well by Laurenz Albe from Cybertec in his blog post ["PostgreSQL Subtransactions and performance"](https://www.cybertec-postgresql.com/en/subtransactions-and-performance-in-postgresql/).

We reproduced those benchmarks in this GitLab issue, documenting them in detail: https://gitlab.com/postgres-ai/postgresql-consulting/tests-and-benchmarks/-/issues/20.

**Historical benchmark environment (August 2021, not rerun):**
- **Compute:** AWS EC2 `i3en.2xlarge` (8 vCPU, 64 GiB RAM). `pgbench` ran on the same host.
- **Storage:** EBS root volume. PostgreSQL was installed from packages into the default data directory, and the setup steps show no extra mount. The EBS volume type is not recorded.
- **OS & PostgreSQL:** Ubuntu 20.04. The chart below (40 to 80 savepoints) and the matching series with `RELEASE SAVEPOINT` ran on PostgreSQL 12.8. The earlier series (0 to 100 savepoints) ran on PostgreSQL 13.3. `pgbench` came from the same PostgreSQL packages.
- **Configuration:** package defaults. The PostgreSQL 12.8 runs also had `shared_preload_libraries = pg_stat_statements,pg_stat_kcache,pg_wait_sampling`.
- **Dataset:** unlogged table `contend` with 10,000 rows and `fillfactor = 50`.
- **Workload:** `pgbench -n -c6 -T60 -P10`, one 60-second run for each number of savepoints. Each transaction runs 100 pairs of `SELECT` and `UPDATE`.
- **Raw data:** `pgbench` logs, SQL files, and wait event profiles for all 41 points, [without `RELEASE`](https://gitlab.com/postgres-ai/postgresql-consulting/tests-and-benchmarks/uploads/cb318910fd4e746d6dc99431ca9d659e/test-cybertec-modified-40-80-detailed-savepoints.tar.bz2) and [with `RELEASE`](https://gitlab.com/postgres-ai/postgresql-consulting/tests-and-benchmarks/uploads/9c32cf739f5bedf58dcf3fdf9a0c0b58/test-cybertec-modified-40-80-detailed-savepoints-with-releases.tar.bz2).

The drop is right at the threshold: 212.8 TPS with 64 savepoints and 161.6 TPS with 65, which is 24% lower. With `RELEASE SAVEPOINT`, TPS stayed the same (184.6 and 185.4), but WAL generation and disk I/O went up.

To measure this on PostgreSQL 17, 18, or 19, run the scripts from Issue #20 on an isolated test host, and record the same details.

In the same GitLab issue, you can find the following additional information:

- Adjusted benchmarks to have an "apples vs. apples" comparison – instead of removing the `SAVEPOINT` command, we replace them with trivial `SELECT` ones. This is done to avoid reducing the number of statements in transactions, so the number of [RTTs](https://en.wikipedia.org/wiki/Round-trip_delay) is stable. This helps us ensure that low numbers of subtransactions do not add significant overhead – even if we use, say, 50 of them. Nevertheless, the performance does drop when we exceed the `PGPROC_MAX_CACHED_SUBXIDS` threshold:

  {' '}

  <a
    href="/assets/blog/20210831/2-postgresql-savepoint-performance-degradation.png"
    target="blank"
  >
    <img
      src="/assets/blog/20210831/2-postgresql-savepoint-performance-degradation.png"
      alt="Series of experiments: 40..80 SAVEPOINTs per transaction"
      border="0"
    />
  </a>

- Does `RELEASE SAVEPOINT` prevent overflowing `PGPROC_MAX_CACHED_SUBXIDS`? No. Even though our earlier benchmark with `RELEASE SAVEPOINT` showed no measurable slowdown up to 100 savepoints, `RELEASE SAVEPOINT` does not free slots in the 64-entry `PGPROC` subxid cache for subtransactions that received an XID. Once a subtransaction gets an XID, `CommitSubTransaction()` passes that XID up to its parent (`AtSubCommit_childXids()` in `xact.c`), and the backend keeps advertising it as a non-aborted child until the top-level transaction ends. Assigning a 65th non-aborted child XID inside the same top-level transaction sets `overflowed = true` (`varsup.c`), even at nesting depth 1. Only subtransactions that never receive an XID (because they perform no writes) avoid using a cache slot.

Verdict: before changing transaction boundaries or removing savepoints, first verify which subtransactions actually assign XIDs (read-only savepoints do not), audit application atomicity, rollback/error-handling, and retry semantics, and test the change in a non-production environment. Once those prerequisites are verified, avoid accumulating more than `PGPROC_MAX_CACHED_SUBXIDS` (64 by default) non-aborted subtransactions with assigned XIDs in a single top-level transaction, regardless of nesting depth or `RELEASE SAVEPOINT`. Do not rely on `RELEASE SAVEPOINT` to stay below 64, and do not split a transaction that must commit atomically solely to stay under this threshold; redesign the workflow instead. Staying below 64 child XIDs is not a guarantee against the standby/SLRU problem discussed below. ORM users may want to log or monitor transactions that create many subtransactions.

## Problem 3: unexpected use of Multixact IDs

[Nelson Elhage](https://twitter.com/nelhage) researches this problem in ["Notes on some PostgreSQL implementation details"](https://buttondown.email/nelhage/archive/notes-on-some-postgresql-implementation-details/). The article is excellent, highly recommended for reading. Worth noting, this article is quite tricky to find when you "google" Postgres subtransaction performance, and the case is quite exotic, but it's still worth including in our collection.

Here we will overview the problem briefly, citing the author.

Those readers who have used `SELECT .. FOR SHARE` in heavily loaded systems probably know about the performance risks it introduces. Multiple transactions can lock the same row, engaging the so-called Multixact ID and MultiXact store. Being convenient and helpful, this mechanism, when used at a large scale, can be prone to terrible performance issues:

> One fun fact about the MultiXact store is that entries are immutable; if a new transaction locks a row that is already locked, a new MultiXact ID must be created, containing all the old transaction IDs as well as the new ID. This means that having N processes locking a row concurrently requires potentially quadratic work, since the list of transaction IDs must be copied in full, each time! This behavior is usually fine, since it's rare to have many transactions locking the same row at once, but already suggests that SELECT FOR SHARE has some potentially-disastrous performance cliffs.

Experienced engineers know about this problem and try to avoid using `SELECT .. FOR SHARE` under heavy loads. There is another mechanism, `SELECT .. FOR UPDATE`, which has its own overhead: locking tuples dirties the corresponding pages immediately, and plain `FOR UPDATE` waits on conflicting row locks, serializing concurrent sessions that target the same rows rather than guaranteeing high throughput. (Queue consumers that can tolerate an inconsistent view often pair it with `SKIP LOCKED` to avoid waiting on locked rows.) When workers target distinct rows, the page-dirtying overhead is usually acceptable because the locked rows are about to be updated or deleted anyway.

But the situation becomes much, much worse if you combine `SELECT .. FOR UPDATE` and subtransactions:

> Under load, we saw our query latency to our Postgres database spiking precipitously, and our throughput plummeting virtually to 0; the database would almost completely lock up and make virtually no progress at all for a while. During these lockups, we would dig into `pg_stat_activity` and other tools, and see a large number of queries blocked on a number of apparently-related `wait_event`/`wait_event_type` pairs:
>
> - `LWLock:MultiXactMemberControlLock`
> - `LWLock:MultiXactOffsetControlLock`
> - `LWLock:multixact_member`
> - `LwLock:multixact_offset`

Then the author describes the synthetic pathological workload that triggers the performance issues, mentioning that it took significant effort to determine it:

```sql
SELECT [some row] FOR UPDATE;
SAVEPOINT save;
UPDATE [the same row];
```

In that incident, Django's nested `atomic()` blocks created savepoints by default, and the authors removed the inner savepoint. Their description was:

> We changed the inner `transaction.atomic` to pass `savepoint=False`, which turns it into a no-op if already inside an open transaction, and our problems immediately disappeared.

**Clarification:** “no-op” describes the absence of inner savepoint SQL on the successful path, not the block's full behavior. [Django 3.2 documents](https://docs.djangoproject.com/en/3.2/topics/db/transactions/#controlling-transactions-explicitly) that with `savepoint=False`, an exception causes rollback at the nearest enclosing block with a savepoint, or at the outermost transaction otherwise. Work performed before the inner block can roll back too. Keep the inner savepoint if local recovery is required, and test exception handling at the enclosing boundary before changing this setting.

Finally, the author mentions the opinion from a friend with strong Postgres expertise:

> Subtransactions are basically cursed. Rip em out.

Result: be extremely careful with `SELECT .. FOR UPDATE` in transactions that include subtransactions.

## Problem 4: Subtrans SLRU overflow

This problem needs to be described in a little bit more detailed form because, as I believe, a growing number of systems might experience it. It was recently observed in a heavily-loaded system one of our clients is running (I hope they will share their experience soon in a separate blog post; UPDATE: here it is – ["Why we spent the last month eliminating PostgreSQL subtransactions" (GitLab)](https://about.gitlab.com/blog/2021/09/29/why-we-spent-the-last-month-eliminating-postgresql-subtransactions/)).

The key aspects in this case are:

- On the primary:
  - Subtransactions are used (even rare use of them is enough), issuing UPDATEs to some records (DELETEs may be a problem too, though this needs double-checking)
  - There is an ongoing long-running transaction; the exact meaning of "long" here depends on the XID growth in the system: say, if you have 1k TPS incrementing XID, the problem might occur after dozens of seconds, so "long" = "dozens of seconds long", and if you have 10k TPS, "long" might mean just "a few seconds long". So in some systems, just a regular slow query may become such an offending transaction. The transaction must have an assigned XID (it wrote something or called `txid_current()`), so check `backend_xid` in `pg_stat_activity`. In our tests, a long `ANALYZE` or `VACUUM` that had only `backend_xmin` did not cause the problem
- On standbys: SELECTs dealing with the same tuples there were changed by those recent transactions with subtransactions

The problem was analyzed and reproduced in this GitLab issue: https://gitlab.com/postgres-ai/postgresql-consulting/tests-and-benchmarks/-/issues/21. Here I provide a brief summary for those who don't have time to read through all the attempts presented in the GitLab issue.

To reproduce the problem, we need at least two PostgreSQL servers working as primary and hot standby.

**Historical benchmark environment (August 2021, not rerun):**
- **Compute:** 2x AWS EC2 [`c5a.4xlarge`](https://aws.amazon.com/blogs/aws/new-amazon-ec2-c5a-instances-powered-by-2nd-gen-amd-epyc-processors/) instances (16 vCPU AMD EPYC, 32 GiB RAM each -- one primary, one hot standby).
- **Storage:** AWS EBS volumes provisioned by the test `postgresql_cluster` setup (the exact EBS volume type and IOPS were not recorded in the original 2021 write-up; during the incident, `pg_subtrans` lookups stay in the OS page cache and the bottleneck is CPU/LWLock contention on `SubtransSLRU`, not disk I/O).
- **OS & PostgreSQL:** Ubuntu 20.04 with PostgreSQL 14beta3, installed using [a forked and adjusted postgresql_cluster](https://github.com/postgres-ai/postgresql_cluster/pull/1) (maintained by [Vitaliy Kukharik](https://twitter.com/VKukharik) to automate PostgreSQL + Patroni deployments).
- **Dataset:** Standard `pgbench` database with scale factor 1 (`-s 1`, 100,000 rows in `pgbench_accounts`; workloads target `aid` 1..10,000).
- **Configuration:** all settings are in the playbook file [`vars/main.yml`](https://github.com/postgres-ai/postgresql_cluster/blob/d8ae93eaa275506f461ccf2b9c2c362a874db620/vars/main.yml) (the link shows the version from August 20, 2021, one week before the final run). The main ones: `wal_level = logical`, `shared_buffers = 20GB`, `max_connections = 300`, `work_mem = 128MB`, `max_wal_size = 4GB`, `checkpoint_timeout = 30min`, `synchronous_commit = on`, `max_standby_streaming_delay = 1800s`, and `shared_preload_libraries = pg_stat_statements,pg_wait_sampling`. The setup notes in Issue #21 have one manual change in this file: the PostgreSQL major version, from 13 to 14. The three-savepoint path below needs `wal_level = logical` on the primary.
- **Observability:** `perf`, [pgCenter](https://pgcenter.org) by [Alexey Lesovsky](https://github.com/lesovsky), [pg_wait_sampling](https://github.com/postgrespro/pg_wait_sampling) (from [the official PGDG Apt repository](https://wiki.postgresql.org/wiki/Apt)), and [Netdata](https://www.netdata.cloud/).

**PostgreSQL 17, 18, and 19 note:** PostgreSQL 17 introduced configurable [`subtransaction_buffers`](https://www.postgresql.org/docs/17/runtime-config-resource.html#GUC-SUBTRANSACTION-BUFFERS) (default `0` auto-sizes to `shared_buffers / 512`, rounded down to a multiple of 16 and clamped to 16..1,024 blocks) and SLRU bank locking, which raise the overflow threshold and reduce LWLock contention compared to PostgreSQL 14's fixed 32-buffer single-lock Subtrans SLRU. The underlying `suboverflowed` standby lookup path still exists in PostgreSQL 17, 18, and 19, so exhausting `subtransaction_buffers` under heavy subtransaction + long-transaction load can still degrade standby performance; measure on your target major version.

**Reproduction prerequisite (PostgreSQL 14beta3):** use isolated primary/standby test instances, not a production service. Record `SHOW wal_level`, `SHOW shared_buffers`, and (on PostgreSQL 17+) `SHOW subtransaction_buffers` on the primary and standby. The three-child workload below needs the logical-WAL assignment path (`wal_level = logical`, configured before starting the test instance) for the mechanism described here: it can emit an assignment record before 64 child XIDs when the top-level XID has not yet been logged. Under default `wal_level = replica`, three children alone do not meet the 64-unreported-child threshold. Verify `XLOG_XACT_ASSIGNMENT` records and their replay before attributing a slowdown to this path; replay can advance `lastOverflowedXid` only when the replayed maximum XID is newer. See PostgreSQL 14beta3 [`AssignTransactionId`](https://github.com/postgres/postgres/blob/REL_14_BETA3/src/backend/access/transam/xact.c) and [`ProcArrayApplyXidAssignment`](https://github.com/postgres/postgres/blob/REL_14_BETA3/src/backend/storage/ipc/procarray.c). The playbook for the historical run sets `wal_level = logical`, so that run had this path available. We did not remeasure anything here.

On the primary, I run two types of workload:

1. a constant stream of transactions that include 3 SAVEPOINTs and a single UPDATE of one of 10,000 rows, executed using pgbench and a custom workload file:

   ```shell
   echo "\\set id random(1, 10000)
   begin;
   savepoint s1;
   savepoint s2;
   savepoint s3;
   update pgbench_accounts set aid = aid where aid = :id;
   commit;" > updates_with_savepoints.sql

   pgbench -rn -P2 -T3600 -c15 -j15 \
     -f updates_with_savepoints.sql \
     -M prepared \
     test -U postgres \
     2>&1 | ts | tee -a updates_with_savepoints.log
   ```

2. in a separate **psql 14beta3** session, 5-minute transactions not doing anything except obtaining the next XID, with 5-minute breaks after it:
   ```sql
   select txid_current(), pg_sleep_for('5 minutes') \watch 300
   ```

   This is historical client behavior: psql 14beta3 sleeps after the query. On POSIX psql 15 builds using the repeating timer, the query consumes the watch interval, so use `\watch 600` for roughly five minutes running and five minutes resting. Verify actual start/end timestamps and the **client** version; the server version does not determine `\watch` scheduling.

On the standby, I used pgbench, selecting one of 10,000 rows (same that are being UPDATEd on the primary):

```shell
echo "\\set id random(1, 10000)
select * from pgbench_accounts where aid = :id;" > selects.sql

pgbench  -rn -P2 -T36000 -c15 -j15 \
  -f selects.sql \
  -M prepared \
  test -U postgres \
  2>&1 | ts | tee -a selects.log
```

Furthermore, besides the Netdata monitoring, the following snippets used on the standby helped us observe the problem in real-time:

1. Wait event profiling in Postgres, using pg_wait_sampling:
   ```shell
   echo 'select pg_wait_sampling_reset_profile(); select event, sum(count) from pg_wait_sampling_profile group by 1 order by 2 desc limit 20 \watch 1' \
     | sudo -u postgres psql test
   ```
1. pgCenter showing live top-like view of Postgres sessions:
   ```shell
   pgcenter -U postgres top
   ```
1. CPU profiling using `perf top`:
   ```shell
   sudo perf top --no-children --call-graph=fp --dsos=/usr/lib/postgresql/14/bin/postgres
   ```

The following symptoms were observed:

- performance on the standby gradually drops to critical levels – the response time grows drastically, so user requests would hit timeouts (such as `statement_timeout`) if it was a real-life production environment
- performance degrades very fast, basically making the standby unusable
- the degradation on the standby lasts until the end of the long-lasting transaction on the primary; once that transaction ends, the performance on standby recovers quickly
- neither CPU nor disk IO is saturated during the problem; moreover, CPU utilization even drops
- the historical `pg_stat_slru` output (view available in PostgreSQL 13+) shows many block hits and reads in the `Subtrans` row. PostgreSQL 17 names that row `subtransaction`; inspect the names on your release and compare counter deltas over equal windows, not lifetime totals
- many collected wait samples on the standby fall under `SubtransSLRU` (in Postgres 12 and older: `SubtransControlLock`). The sums below are repeated samples across backends, **not counts of simultaneous sessions**. Measure concurrency separately from per-observation backend identities/timestamps (for example with `pg_stat_activity`); compare profiles over equal sampling windows:

  ```
  When primary has a long-running tx:   Without long-running tx:

          event         |  sum                  event         |  sum
  -----------------------+-------       -----------------------+-------
  SubtransSLRU          | 18662         ClientRead            | 19868
  ClientRead            |  9494         RecoveryWalStream     |  1959
  BgWriterHibernate     |  2041         BgWriterHibernate     |  1934
  RecoveryWalStream     |  2037         WalReceiverMain       |  1819
  WalReceiverMain       |  1935         WALSync               |   132
  SLRURead              |  1252         BgWriterMain          |    40
  SubtransBuffer        |   523         ProcArray             |     9
  WALSync               |   121         DataFileFlush         |     3
  BgWriterMain          |    40         ControlFileSyncUpdate |     3
  ProcArray             |     8         MessageQueueInternal  |     1
  BufferContent         |     2
  ```

  (profiles collected using pg_wait_sampling)

- `perf top` shows larger CPU shares for `LWLockRelease` (0.42% to 1.62%) and `LWLockAttemptLock` (1.16% to 1.58%), and `LWLockWaitListLock` appears in the list (these are shares of samples, `perf top` does not count calls):

  ```
  When primary has a long-running tx:           Without long-running tx:

  +    1.62%  [.] LWLockRelease                 +    1.83%  [.] hash_search_with_hash_value
  +    1.58%  [.] LWLockAttemptLock             +    1.33%  [.] PostgresMain
  +    1.31%  [.] SlruSelectLRUPage             +    1.29%  [.] AllocSetAlloc
  +    1.14%  [.] heap_hot_search_buffer        +    1.16%  [.] LWLockAttemptLock
  +    0.98%  [.] hash_search_with_hash_value   +    0.83%  [.] PinBuffer
       0.69%  [.] LWLockWaitListLock            +    0.78%  [.] _bt_compare
  +    0.67%  [.] SimpleLruReadPage_ReadOnly    +    0.65%  [.] SearchCatCache1
       0.49%  [.] LWLockAcquire                      0.50%  [.] WaitEventSetWait
       0.44%  [.] perform_spin_delay                 0.46%  [.] LockAcquireExtended
       0.42%  [.] PinBuffer                          0.44%  [.] hash_bytes
       0.38%  [.] dopr.constprop.0                   0.43%  [.] ResourceOwnerReleaseInternal
       0.36%  [.] LWLockQueueSelf                    0.42%  [.] LWLockRelease
  ```

The picture below visualizes the performance degradation observed on the standby. One can also explore the monitoring dashboards, downloading the following 11-minute Netdata snapshot files and loading them into any Netdata (e.g., using [demo setups](https://learn.netdata.cloud/docs/agent/demo-sites)):

- [Netdata snapshot for the primary](https://storage.googleapis.com/tests-and-benchmarks/issue-21/netdata-pg-primary-20210827-211800-660.snapshot)
- [Netdata snapshot for the standby](https://storage.googleapis.com/tests-and-benchmarks/issue-21/netdata-pg-standby-01-20210827-211744-660.snapshot)

<a
  href="/assets/blog/20210831/3-postgresql-subtransactions-putting-replica-down.png"
  target="blank"
>
  <img
    src="/assets/blog/20210831/3-postgresql-subtransactions-putting-replica-down.png"
    alt="Performance degrades on standbys when primary has UPDATEs involving subtransactions + long-running transaction"
    border="0"
  />
</a>

What's happening here? The workload on the primary issues UPDATEs in transactions involving subtransactions. When a standby snapshot has `suboverflowed` set, visibility checks for XIDs in the snapshot's `xmin`-to-`xmax` range (`xmin` inclusive, `xmax` exclusive) look up their top-level parent in `pg_subtrans`. This applies to top-level XIDs as well as subtransaction XIDs, not to every tuple read. XIDs outside that range return before the parent lookup. A long-running transaction can keep the snapshot's `xmin` low, widening the range of XIDs that need these lookups – there is a global cache for all subtransactions, also SLRU ("simple least-recently-used" cache, see [slru.c](https://github.com/postgres/postgres/blob/317632f3073fc06047a42075eb5e28a9577a4f96/src/backend/access/transam/slru.c)), but very small – see [subtrans.h](https://github.com/postgres/postgres/blob/4bf0bce161097869be5a56706b31388ba15e0113/src/include/access/subtrans.h#L15:9):

```C
/* Number of SLRU buffers to use for subtrans */
#define NUM_SUBTRANS_BUFFERS	32
```

For the historical PostgreSQL 14beta3 build, the default buffer size is 8 [KiB](https://en.wikipedia.org/wiki/Byte#Multiple-byte_units), and each XID is 4 bytes, so this gives us `32 * 8 * 1024 / 4 = 65536`. This fixed 32-page sizing is not universal: PostgreSQL 17 introduces [`subtransaction_buffers`](https://www.postgresql.org/docs/17/runtime-config-resource.html#GUC-SUBTRANSACTION-BUFFERS). Its automatic size is `shared_buffers / 512`, rounded down to a multiple of 16 and bounded to 16–1,024 blocks. Check `SHOW subtransaction_buffers` and `SHOW block_size` on PostgreSQL 17+ before estimating capacity; this shared SLRU is separate from the 64-entry per-backend subxid cache. The mechanism of filling the Subtrans SLRU can be found in [`subtrans.c`](https://github.com/postgres/postgres/blob/a00c138b78521b9bc68b480490a8d601ecdeb816/src/backend/access/transam/subtrans.c#L51-L55):

```C
/* We need four bytes per xact */
#define SUBTRANS_XACTS_PER_PAGE (BLCKSZ / sizeof(TransactionId))

#define TransactionIdToPage(xid) ((xid) / (TransactionId) SUBTRANS_XACTS_PER_PAGE)
#define TransactionIdToEntry(xid) ((xid) % (TransactionId) SUBTRANS_XACTS_PER_PAGE)
```

Subtransaction XIDs may be stored very sparsely in the Subtrans SLRU, as we can see in [`subtrans.c`](https://github.com/postgres/postgres/blob/a00c138b78521b9bc68b480490a8d601ecdeb816/src/backend/access/transam/subtrans.c#L299-L328):

```c
/*
 * Make sure that SUBTRANS has room for a newly-allocated XID.
 *
 * NB: this is called while holding XidGenLock.  We want it to be very fast
 * most of the time; even when it's not so fast, no actual I/O need happen
 * unless we're forced to write out a dirty subtrans page to make room
 * in shared memory.
 */
void
ExtendSUBTRANS(TransactionId newestXact)
{
	int			pageno;

	/*
	 * No work except at first XID of a page.  But beware: just after
	 * wraparound, the first XID of page zero is FirstNormalTransactionId.
	 */
	if (TransactionIdToEntry(newestXact) != 0 &&
		!TransactionIdEquals(newestXact, FirstNormalTransactionId))
		return;

	pageno = TransactionIdToPage(newestXact);

	LWLockAcquire(SubtransSLRULock, LW_EXCLUSIVE);

	/* Zero the page */
	ZeroSUBTRANSPage(pageno);

	LWLockRelease(SubtransSLRULock);
}
```

In the worst case, a single XID assigned to a subtransaction may solely occupy a whole SLRU page, so the limit of SLRU buffers, `NUM_SUBTRANS_BUFFERS`, can be reached rather quickly. This suggests that in a system with thousands of TPS, even if a low fraction of those TPS is transactions with subtransactions, it may be a matter of seconds to overflow the cache. In my experiment, it took as few as ~18 seconds from the beginning of the primary's "long" transaction to see a noticeable degradation of TPS.

What happens when Subtrans SLRU is overflown? Let's consult the internal documentation ([transam/README](https://github.com/postgres/postgres/blob/676a9c3cc4b5f1d262c29de318868948513f0fa0/src/backend/access/transam/README#L384-L396)):

```
pg_subtrans is used to check whether the transaction in question is still
running --- the main Xid of a transaction is recorded in ProcGlobal->xids[],
with a copy in PGPROC->xid, but since we allow arbitrary nesting of
subtransactions, we can't fit all Xids in shared memory, so we have to store
them on disk.  Note, however, that for each transaction we keep a "cache" of
Xids that are known to be part of the transaction tree, so we can skip looking
at pg_subtrans unless we know the cache has been overflowed.  See
storage/ipc/procarray.c for the gory details.

slru.c is the supporting mechanism for both pg_xact and pg_subtrans.  It
implements the LRU policy for in-memory buffer pages.  The high-level routines
for pg_xact are implemented in transam.c, while the low-level functions are in
clog.c.  pg_subtrans is contained completely in subtrans.c.
```

On the picture above, the last chart shows Subtrans SLRU reads and hits. It is easy to see that the moment when reads start is exactly when standby's TPS starts to degrade. If we check the disk IO, we will not find any real reads or writes – all operations with `pg_subtrans` are dealing with the page cache. But the fact that it is needed to be checked, as well as the growing number of such checks, affects performance in a really bad way – in our experiment, TPS went down ~10.5x during 5 minutes, from ~210k down to ~20k (210,000 / 20,000 = 10.5).

Again, the meaning of "long" in "long-running transaction" may vary. It may be a few seconds for heavily-loaded systems, so just a regular slow query can very negatively affect standbys' performance.

It is worth noting that indirectly, this problem can be classified as a "scalability" problem because:

- the overhead of using subtransactions is quite low under normal circumstances
- the problem occurs more often when TPS grow and systems need to be vertically scaled – more CPU power is added to handle more TPS
- the problem occurs only on standbys, so moving SELECTs to the primary would solve the problem of the performance degradation itself but would immediately mean that we lose the powerful and very common way for horizontal scaling – offloading read-only workloads to hot standbys

Bottom line: if you expect that your system will need to handle thousands of TPS, and if you offload read-only transactions to standbys, the use of subtransactions may lead to major performance issues and even outages on standbys.

## How harmful are Postgres subtransactions?

Do these problems mean that all systems are doomed to experience these problems? Of course, no. Many systems will not reach any of those limits or levels of load when bad events start hitting performance. However, it hurts badly when it happens, and it requires much effort to troubleshoot and fix. One of the sound examples is Amazon's outages during the Prime Day 2018, when Postgres implementation of savepoints managed to be discussed widely (they used Amazon Aurora Postgres, which, of course, is a different DBMS, but as I understand, subtransaction processing there is inherited from Postgres), in various media:

- CNBC, ["Amazon’s move off Oracle caused Prime Day outage in one of its biggest warehouses, internal report says"](https://www.cnbc.com/2018/10/23/amazon-move-off-oracle-caused-prime-day-outage-in-warehouse.html):
  > In one question, engineers were asked why Amazon’s warehouse database didn’t face the same problem "during the previous peak when it was on Oracle." They responded by saying that "Oracle and Aurora PostgreSQL are two different [database] technologies" that handle "savepoints" differently. Savepoints are an important database tool for tracking and recovering individual transactions. On Prime Day, an excessive number of savepoints was created, and Amazon's Aurora software wasn’t able to handle the pressure, slowing down the overall database performance, the report said.
- CIO Dive, ["Migration lessons learned: Even Amazon can face mishaps with new tools"](https://www.ciodive.com/news/migration-lessons-learned-even-amazon-can-face-mishaps-with-new-tools/540742/)
  > Amazon is about 92% finished migrating off of Oracle's database software and onto its internal Aurora PostgreSQL, according to Werner Vogels, Amazon CTO ... An Amazon warehouse in Ohio experienced the creation of too many savepoints, resulting in a "temporary situation where the database was very slow," according to Vogels.

Later that year, [Jeremy Schneider](https://twitter.com/jer_s), a member of the AWS RDS team, [commented in PostgreSQL mailing list](https://www.postgresql.org/message-id/flat/386c121d-6670-4caf-603b-1f4dd2aaab70%40amazon.com#8ada26d9a862fecdbfa90ab0c4f90c9c):

> ...if folks are building high-throughput applications that they expect to scale nicely on PostgreSQL up to 32-core boxes and beyond, I'd suggest avoiding savepoints in any key codepaths that are part of the primary transactional workload (low-latency operations that are executed many times per second).

And then AWS patched [the Aurora documentation](https://docs.aws.amazon.com/AmazonRDS/latest/AuroraUserGuide/AuroraPostgreSQL.Reference.html#AuroraPostgreSQL.Reference.Waitevents%2F%2F), so now it has:

> `LWLock:SubtransControlLock` - In this wait event, a session is looking up or manipulating the parent/child relationship between a transaction and a subtransaction. The two most common causes of subtransaction use are savepoints and PL/pgSQL exception blocks. The wait event might occur if there is heavy concurrent querying of data that's simultaneously being updated from within subtransactions. You should investigate whether it is possible to reduce the use of savepoints and exception blocks, or to decrease concurrent queries on the rows being updated.

So, Postgres subtransactions are not harmful at all – if your systems are not heavily loaded. But they can cause really serious incidents, otherwise.

## Recommendations and possible future

### Recommendation 1: good monitoring

For all systems, I strongly recommend ensuring that monitoring has:

- transaction ID wraparound charts and alerts
- wait event analysis (can be implemented using [pgsentinel](https://github.com/pgsentinel/pgsentinel), [pg_wait_sampling](https://github.com/postgrespro/pg_wait_sampling), or, at least, if you cannot install those, using periodical sampling of `pg_stat_activity`; ad hoc tools like [pgCenter](https://pgcenter.org/) or [PASH Viewer](https://github.com/dbacvetkov/PASH-Viewer) can be helpful too, but it's important to have something that can collect historical data – incidents may happen suddenly and go away suddenly too, so having historical data is essential for a post mortem analysis)
- long-running transactions (what is the age of the oldest transaction at any given time?)

In our opinion, these three items are critical and must be present in any mature Postgres monitoring system.

A nice-to-have item here is a chart (or a few) with metrics from [`pg_stat_slru`](https://www.postgresql.org/docs/current/monitoring-stats.html#MONITORING-PG-STAT-SLRU-VIEW), if PostgreSQL version is 13 or newer.

### Recommendation 2: check if you have subtransactions

It is recommended to learn if subtransactions are used in your systems. If they are, it does not immediately mean that they need to be eliminated – it all depends on the risks of your particular case. Evaluating such risks is a complex task that requires deep Postgres expertise, so if you need such an analysis, consider hiring a PostgreSQL expert.

If you suspect that problems related to subtransactions may hit you:

- consider adding logging and/or monitoring events for all cases when subtransactions are used; this needs to be done on the application side because Postgres, at least as of version 14beta3 (mid-2021), does not provide observability tooling related to subtransactions yet (PostgreSQL 16 and newer have `pg_stat_get_backend_subxact()`, which shows the number of cached subtransactions and the overflow flag for each backend);
- prepare a mitigation plan – which, depending on the nature of the problem, may include the complete elimination of subtransactions

### Recommendation 3: experiment to predict and prevent failures

For mission-critical systems, it is strongly recommended to build a benchmarking environment where the "real workload" may be simulated, and system behavior can be checked under 2x, 5x, 10x load compared to the current numbers.

This can be time-consuming and may require deep expertise too, but it can help engineers predict and prevent other possible problems.

### Ideas for PostgreSQL development

Here is a set of ideas for those who are involved in Postgres development and are able to help.

- [Andrey Borodin](https://twitter.com/x4mmmmmm) developed [a set of patches](https://www.postgresql.org/message-id/flat/494C5E7F-E410-48FA-A93E-F7723D859561%40yandex-team.ru#18c79477bf7fc44a3ac3d1ce55e4c169) that allow controlling the sizes of SLRU caches (including Subtrans SLRU) and make the SLRU mechanism more performant. Those patches have [an open record in the ongoing commitfest for Postgres 15 development](https://commitfest.postgresql.org/34/2627/), so if they are approved, it may be very helpful. If you can, consider reviewing them and testing them. We've briefly tested them recently ([results](https://gitlab.com/postgres-ai/postgresql-consulting/tests-and-benchmarks/-/issues/21#note_655503554)), and have plans to continue.
- Postgres observability tooling could be extended:
  - it would be really good to understand what transactions are using subtransactions and how large the nesting depth is,
  - pageinspect module could be extended to allow checking the contents of the SLRU caches
- Subtranscations could be implemented differently. I understand that it may be very difficult and that I might miss something, but it was a surprise to me to learn that subtransactions are assigned with XID from the same namespace as regular transactions and that those XIDs then are written to tuple headers – as regular XIDs are. It seems that checks and overhead are caused by this design, but at the same time, with the lowest transaction isolation level in Postgres, READ COMMITTED, it is impossible to see anything that is not fully committed by other transactions – so logically, only the main XID matters. It would be really great if only the main transaction's XID was used in tuple headers. (Update: after this article was published, Hannu Krosing [commented in Twitter](https://twitter.com/PostSQL/status/1432962443391782912) and helped me understand that with using the XID of the main transaction in all tuples and make impossible to have straightforward logic of the `ROLLBACK TO SAVEPOINT`.)
- UPDATE 2021-08-30: Pengcheng Liu [has sent a new patch to the -hackers mailing list](https://www.postgresql.org/message-id/flat/003201d79d7b%24189141f0%2449b3c5d0%24%40tju.edu.cn), it originally aims to solve Problem 2 (related to `PGPROC_MAX_CACHED_SUBXIDS`) but redesigns the work with Subtrans SLRU cache, so it may be helpful to solve Problems 3 and 4 too.

## Summary

We explored four particular issues that can be associated with the use of subtransactions:

- higher risks of "XID wraparound" incident associated with higher XID growth
- moderate performance degradation caused by exceeding `PGPROC_MAX_CACHED_SUBXIDS`
- significant performance degradation caused by engaging Multixact ID mechanism with `SELECT .. FOR UPDATE` is used with subtransactions
- significant performance degradation on standbys caused by the combination of subtransactions and a long-running transaction on the primary

All problems are easy to reproduce. We have provided recommendations for Postgres DBAs and a wide range of engineers that run systems using Postgres and aim to grow without bottlenecks. The main recommendation is to have strong monitoring (first of all: long-running transactions, wait event sampling, and transaction ID wraparound).

The future work may include additional benchmarks and testing of patches.

Further tools: track `LWLock:SubtransSLRU`, long-running transactions, and XID wraparound with [PostgresAI monitoring](/pricing) or 1-click OAuth via [PostgresAI for Supabase](/supabase).

[![pgTrue fact-check](https://pgtrue.postgres.ai/badge/d44845a1-484a-4f98-9401-6eb9d4594e1c/radar.svg?v=13)](https://pgtrue.postgres.ai/shared/brief/d44845a1-484a-4f98-9401-6eb9d4594e1c)

<BlogFooter author={nik} />
