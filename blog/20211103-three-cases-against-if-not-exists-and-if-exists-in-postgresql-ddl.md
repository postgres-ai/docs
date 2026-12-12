---
author: "Nikolay Samokhvalov"
authorimg: /assets/images/nik.jpg
date: 2021-11-03 23:45:00
publishDate: 2021-11-03 23:45:00
linktitle: "Three cases against IF NOT EXISTS / IF EXISTS in Postgres DDL"
title: "Three cases against IF NOT EXISTS / IF EXISTS in Postgres DDL"
weight: 0
image: /assets/thumbnails/20211101_postgresql_ddl_if_exists_shakespeare_meme.png
description: "Why CREATE TABLE IF NOT EXISTS, DROP TABLE IF EXISTS, and CREATE INDEX CONCURRENTLY IF NOT EXISTS can hide schema drift and leave invalid indexes in Postgres."
tags:
  - Postgres insights
  - DDL
---

import { DbLabBanner } from '@site/src/components/DbLabBanner'
import { BlogFooter } from '@site/src/components/BlogFooter'
import { nik } from '@site/src/config/authors'

## What is this about?

Many DDL statements in PostgreSQL support modifiers `IF EXISTS` / `IF NOT EXISTS`. For example:

```
test=# create table if not exists mytable();
CREATE TABLE
test=# drop table if exists mytable;
DROP TABLE
```

I recommend using `IF EXISTS` / `IF NOT EXISTS` in DDL only when necessary. Here are three examples that demonstrate how the overuse of these words may lead to negative consequences.

<!--truncate-->

<aside className="article-corrections" aria-label="Article corrections">

<details>
<summary>4 corrections made on <time dateTime="2026-12-08">2026-12-08</time></summary>

<p className="article-corrections-topic">Example 3 INSERT omitted primary key id</p>

<div className="article-corrections-pair">
<div className="article-corrections-removed">

**− Removed**

`insert into mytable(title) select random()::text from generate_series(1, 10000000) i;`

</div>
<div className="article-corrections-added">

**+ Added**

`insert into mytable(id, title) select i, random()::text from generate_series(1, 10000000) i;` (`id` has no default and is `PRIMARY KEY`, so omitting it fails with a `NOT NULL` violation on row 1).

</div>
</div>

<p className="article-corrections-topic">Failed CREATE INDEX CONCURRENTLY leaves INVALID index only after the first catalog commit</p>

<div className="article-corrections-pair">
<div className="article-corrections-removed">

**− Removed**

if an attempt to deploy it fails, then the index is going to remain to be defined -- in the INVALID state.

</div>
<div className="article-corrections-added">

**+ Added**

Clarified that `CREATE INDEX CONCURRENTLY` commits the `INVALID` catalog entry in its first transaction (`indexcmds.c:1427-1453`). Failures after that commit leave an `INVALID` index behind, whereas cancellation before that commit rolls it back and leaves no index -- so check whether the index exists before inspecting `indisvalid`.

</div>
</div>

<p className="article-corrections-topic">Remove IF NOT EXISTS on rebuild after DROP INDEX CONCURRENTLY IF EXISTS</p>

<div className="article-corrections-pair">
<div className="article-corrections-removed">

**− Removed**

`create index concurrently if not exists mytable_title_idx` immediately after `drop index concurrently if exists mytable_title_idx;`

</div>
<div className="article-corrections-added">

**+ Added**

Removed `if not exists` from the rebuild command so a conflicting relation created between the drop and create fails loudly instead of silently skipping creation.

</div>
</div>

<p className="article-corrections-topic">Concurrent index build lock queue risk with ACCESS EXCLUSIVE DDL</p>

<div className="article-corrections-pair">
<div className="article-corrections-removed">

**− Removed**

it is going to work longer that `CREATE INEDEX` but it won't cause downtime.

</div>
<div className="article-corrections-added">

**+ Added**

Clarified that `CREATE INDEX CONCURRENTLY` takes `ShareUpdateExclusiveLock` (permitting ordinary reads and writes), but a subsequent `ACCESS EXCLUSIVE` DDL request can queue behind it and block new reads and writes until that DDL finishes or times out -- avoid overlapping `ACCESS EXCLUSIVE` DDL or set `lock_timeout` on it.

</div>
</div>

Verified against PostgreSQL 14.0 source and docs ([`indexcmds.c`](https://github.com/postgres/postgres/blob/REL_14_0/src/backend/commands/indexcmds.c#L1427-L1453), [`index.c`](https://github.com/postgres/postgres/blob/REL_14_0/src/backend/catalog/index.c#L855-L868), [`lock.c`](https://github.com/postgres/postgres/blob/REL_14_0/src/backend/storage/lmgr/lock.c#L78-L103), [`insert.sgml`](https://github.com/postgres/postgres/blob/REL_14_0/doc/src/sgml/ref/insert.sgml#L67-L69)) and [pgTrue audit report](https://pgtrue.postgres.ai/shared/brief/01a25408-d529-7a7e-94a9-afe6681c0a83).

</details>
</aside>

## Example 1: CREATE TABLE IF NOT EXISTS

Let's assume we have the following to be deployed using some DB schema versioning tool (such as Flyway, Sqitch, or something embedded to ORM/framework like Ruby on Rails Active Record migrations):

```sql
create table if not exists mytable(
  id int8 primary key,
  title text not null,
  created_at timestamptz not null default now()
);
```

The problem here is that strictly speaking, we cannot guarantee the result – there might be an existing table with the same name and a different structure. It might be created by a previous version of the same DB schema change attempt deployed by the same tool or something that was executed by another tool or manually:

```
test=# -- something from the past
test=# create table if not exists mytable(
  id int8 primary key
);
CREATE TABLE
test=#
test=# -- our attempt to create a table
test=# create table if not exists mytable(
  id int8 primary key,
  title text not null,
  created_at timestamptz not null default now()
);
NOTICE:  relation "mytable" already exists, skipping
CREATE TABLE
test=#
test=# -- what do we have?
test=# \d mytable
              Table "public.mytable"
 Column |  Type  | Collation | Nullable | Default
--------+--------+-----------+----------+---------
 id     | bigint |           | not null |
Indexes:
    "mytable_pkey" PRIMARY KEY, btree (id)
```

Why do engineers add `IF NOT EXISTS` in such cases? Because they are uncertain if their change was already deployed to lower environments: dev, QA, staging, and so on. `IF NOT EXISTS` suppresses errors and allows to "deploy" the change many times. However, this approach just hides the imperfection of the management of those environments – instead of improving the workflow, we now have increased risks of having various schema change anomalies and even production incidents. Further, we will discuss two more cases similar in nature.

<DbLabBanner />

## Example 2: DROP TABLE IF EXISTS

Most of the modern schema version control tools allow having both "do" and "undo" steps (they can be called somehow else – e.g., "deploy" and "revert"). There are opinions that the "undo" steps are useless – they may seem more or less valuable depending on circumstances, deployment workflow, and DevOps culture. However, if they are used, in some cases, we can find the following:

```sql
drop table if exists mytable;
```

What's bad with this approach? It can hide logical issues in the schema change scripts. For instance, let's assume we develop some software to be deployed in thousands of places, and our schema change scripts – both "do" and "undo" parts of them – should be reliably executed everywhere. We rely on the "undo" steps for the cases when our clients need to revert the upgrade; it may happen because of various issues not necessarily related to the database.

We have well-developed CI/CD pipelines testing our changes in advanced form to ensure that logic is correct and detect anomalies earlier – they always get tested using the chain "do -> undo -> do" in CI/CD pipelines.

Now let's consider this:

```sql
-- "do"
create table table2(
  id int8 primary key
);
```

```sql
-- "undo"
drop table if exists table2;
drop table if exists mytable; -- someone left it here just by mistake
```

What's wrong here? The CI/CD pipelines will not see any problems – the chain "do -> undo -> do" will work pretty well. The attempt to drop `mytable` will not fail; we'll just get a notice:

```
test=# drop table if exists mytable;
NOTICE:  table "mytable" does not exist, skipping
DROP TABLE
```

But what if `mytable` was created by another DB schema migration long ago? If the "undo" step needs to be executed somewhere, we are going to drop that table. This is not what we expected! For such time of mistakes, we do need to have an error in CI tests - bug IF EXISTS is going to "mask" the problem. As a result, automated testing is not going to catch the problem, and this wrong change has risks to be released.

## Example 3: CREATE INDEX CONCURRENTLY IF NOT EXISTS

For large tables under load, it is recommended to use `CREATE INDEX CONCURRENTLY` -- it takes longer than `CREATE INDEX` and holds `ShareUpdateExclusiveLock`, which permits ordinary reads and writes. Keep in mind that a separate DDL command requesting `ACCESS EXCLUSIVE` on the same table will queue behind the concurrent build and block new reads and writes behind it until that DDL finishes or withdraws, so avoid overlapping `ACCESS EXCLUSIVE` DDL or bound it with `lock_timeout`.

It is not uncommon to see how DBAs try various index ideas right on the production database, trying to find a band-aid for some suboptimal query, and then, once found, they suggest developers include the index to migrations -- just to "register" it. In such cases, it is tempting to use `CREATE INDEX CONCURRENTLY IF NOT EXISTS`.

However, `CREATE INDEX CONCURRENTLY` is not atomic: PostgreSQL commits the new index's catalog entry (marked `INVALID`) in a first transaction, then runs two table scans in separate transactions (`indexcmds.c:1427-1453`). If the build fails or times out *after* that first commit (for example, during a table scan), the index remains defined in the `INVALID` state (whereas if canceled *before* the first commit, no index is left behind -- so always check whether the index exists before inspecting `pg_index.indisvalid`). Here is a simple example:

```
test=# create table mytable(
  id int8 PRIMARY KEY,
  title text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE

test=# insert into mytable(id, title)
  select i, random()::text
  from generate_series(1, 10000000) i;
INSERT 0 10000000

test=# set statement_timeout to '1ms';
SET
test=# create index concurrently if not exists mytable_title_idx
  on mytable
  using btree (title);
ERROR:  canceling statement due to statement timeout
test=# reset statement_timeout;
RESET

test=# \d mytable
                         Table "public.mytable"
   Column   |           Type           | Collation | Nullable | Default
------------+--------------------------+-----------+----------+---------
 id         | bigint                   |           | not null |
 title      | text                     |           | not null |
 created_at | timestamp with time zone |           | not null | now()
Indexes:
    "mytable_pkey" PRIMARY KEY, btree (id)
    "mytable_title_idx" btree (title) INVALID
```

In this case, another attempt to deploy `CREATE INDEX CONCURRENTLY IF NOT EXISTS` is going to do nothing and report "success":

```
test=# create index concurrently if not exists mytable_title_idx
  on mytable
  using btree (title);
NOTICE:  relation "mytable_title_idx" already exists, skipping
CREATE INDEX
```

Interestingly, in this case -- actually, we talk about the creation of any index on a large table under significant load in general -- `IF EXISTS` can be helpful. We can use it in the "do" step to support cleanup -- `DROP INDEX CONCURRENTLY IF EXISTS`, leaving `CREATE INDEX CONCURRENTLY` clean (without `IF NOT EXISTS`, so if another relation takes that name between the drop and create, it fails loudly instead of silently skipping):

```
test=# drop index concurrently if exists mytable_title_idx;
DROP INDEX
test=#
test=# create index concurrently mytable_title_idx
  on mytable
  using btree (title);
CREATE INDEX
```

This may be enough – only if we forget about DBA's actions that left behind a VALID index! (Of course, it is not a good idea to test index ideas on production - for that, thin clones provided by Database Lan Engine are better in terms of risks for production and freedom for testing.)

How to drop the index but only if it's marked as INVALID? In this case, we could implement some logic to run `DROP INDEX CONCURRENTLY` only if `pg_index.indisvalid` for the index is `false`:

```
test=# select indisvalid
from pg_index
where indexrelid = 'mytable_title_idx'::regclass::oid;
 indisvalid
------------
 f
(1 row)
```

Unfortunately, this logic cannot be scripted in the form of anonymous DO block of PL/pgSQL code because `DROP INDEX CONCURRENTLY` cannot be executed inside explicitly defined transactions, functions, or anonymous DO blocks – so the logic needs to be coded externally. Running `DROP INDEX` in such a block would be possible, but this is not suitable for zero-downtime changes.

## When to use IF NOT EXISTS / IF EXISTS

If we aim to have predictable results, it is better to avoid `IF NOT EXISTS` / `IF EXISTS` in DB schema migrations. They need to be very rare – one of the examples was demonstrated above (`DROP INDEX CONCURRENTLY IF EXISTS`).

In some other cases, such as scripts used for benchmarks, they can be really useful. For example, we can write bootstrap scripts that create DB schema used for benchmarking in an idempotent manner and use it in multiple benchmark iterations – so it does not matter if it is the first iteration of the 100th, the result will always be predictable:

```sql
drop table if exists test_table;
create table test_table(
    ...
);
```

Or even dropping the whole "benchmarking" schema before re-creating it:

```sql
drop schema if exists benchmark cascade;
create schema ...
create ...
```

In other cases, especially dealing with production, multiple systems, multiple people – it is better to reduce the use of `IF NOT EXISTS` / `IF EXISTS` to a minimum.

And what do you think? Find me on Twitter ([@samokhvalov](https://twitter.com/samokhvalov)) and let me know!

[![pgTrue fact-check](https://pgtrue.postgres.ai/badge/01a25408-d529-7a7e-94a9-afe6681c0a83/radar.svg?v=13)](https://pgtrue.postgres.ai/shared/brief/01a25408-d529-7a7e-94a9-afe6681c0a83)

<BlogFooter author={nik} />
