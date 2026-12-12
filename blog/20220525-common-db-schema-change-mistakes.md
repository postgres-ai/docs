---
author: "Nikolay Samokhvalov"
linktitle: "Common DB schema change mistakes"
title: "Common DB schema change mistakes"
date: 2022-05-25 22:14:00
publishDate: 2022-05-25 22:14:00
description: "Common DB schema change mistakes and how to avoid them in PostgreSQL development."
weight: 0
image: /assets/thumbnails/20220525-common-db-schema-change-mistakes_thumbnail.jpg
tags:
  - Guides and best practices
  - Schema migrations
---

import { BlogFooter } from '@site/src/components/BlogFooter'
import { nik } from '@site/src/config/authors'

In his article ["Lesser Known PostgreSQL Features"](https://hakibenita.com/postgresql-unknown-features), [@be_haki](https://twitter.com/be_haki) describes 18 Postgres features many people don't know. I enjoyed that article, and it inspired me to write about "anti-features" – things that everyone should avoid when working in probably the riskiest field of application development – so-called "schema migrations".

Moreover, a strong desire to help people avoid such mistakes led me to invent of the [Database Lab Engine](https://github.com/postgres-ai/database-lab-engine) – a technology for thin cloning of databases, essential for development and testing. With it, you can clone a 10 TiB database in 10 seconds, test schema changes, and understand the risks before deployment. Most cases discussed in this article can be easily detected by such testing, and it can be done automatically in CI/CD pipelines.

<!--truncate-->

<aside className="article-corrections" aria-label="Article corrections">

<details>
<summary>6 corrections made on <time dateTime="2026-12-08">2026-12-08</time></summary>

<p className="article-corrections-topic">Pre-PG11 ADD COLUMN with non-null DEFAULT still rewrites even without NOT NULL</p>

<div className="article-corrections-pair">
<div className="article-corrections-removed">

**− Removed**

`ALTER TABLE users ADD COLUMN status text DEFAULT 'active';` presented as the safe pre-PG11 Step 1.

</div>
<div className="article-corrections-added">

**+ Added**

On PostgreSQL 10 and earlier, adding a column with any non-null `DEFAULT` still rewrites the table and indexes under `ACCESS EXCLUSIVE` even without `NOT NULL` (`tablecmds.c:5439-5448`). Safe pre-PG11 steps: `ADD COLUMN` with no default, `SET DEFAULT`, batched backfill, then `NOT NULL`.

</div>
</div>

<p className="article-corrections-topic">Separate ALTER COLUMN ... SET NOT NULL still scans under ACCESS EXCLUSIVE</p>

<div className="article-corrections-pair">
<div className="article-corrections-removed">

**− Removed**

`-- Step 3: Add NOT NULL constraint (fast in PG11+)` followed by `ALTER TABLE users ALTER COLUMN status SET NOT NULL;`

</div>
<div className="article-corrections-added">

**+ Added**

On PG 11+, adding a column with a non-volatile `DEFAULT` and `NOT NULL` **in the same `ADD COLUMN` statement** avoids a rewrite and scan. Running a separate `SET NOT NULL` on an existing nullable column still performs a full table scan under `ACCESS EXCLUSIVE` (`tablecmds.c:6281-6282`); use `CHECK (col IS NOT NULL) NOT VALID` + `VALIDATE CONSTRAINT` (reused by `SET NOT NULL` in PG 12+, or `NOT NULL NOT VALID` in PG 18+).

</div>
</div>

<p className="article-corrections-topic">ACCESS EXCLUSIVE blocks reads as well as writes</p>

<div className="article-corrections-pair">
<div className="article-corrections-removed">

**− Removed**

during which the table is locked for writes.

</div>
<div className="article-corrections-added">

**+ Added**

during which `ACCESS EXCLUSIVE` blocks both ordinary reads (`SELECT`) and writes.

</div>
</div>

<p className="article-corrections-topic">Standard CREATE INDEX takes SHARE lock (blocks writes, allows plain SELECT)</p>

<div className="article-corrections-pair">
<div className="article-corrections-removed">

**− Removed**

Standard index creation acquires an exclusive lock on the table, blocking all writes (and sometimes reads) until the index is built.

</div>
<div className="article-corrections-added">

**+ Added**

Standard `CREATE INDEX` takes `SHARE` lock (`indexcmds.c:436-437`), blocking writes (`INSERT`/`UPDATE`/`DELETE`) while directly permitting plain `SELECT`s (reads are only delayed indirectly if an `ACCESS EXCLUSIVE` DDL queues behind the build).

</div>
</div>

<p className="article-corrections-topic">Invalid concurrent index recovery options</p>

<div className="article-corrections-pair">
<div className="article-corrections-removed">

**− Removed**

May fail and leave an invalid index that needs to be dropped

</div>
<div className="article-corrections-added">

**+ Added**

Noted that an invalid index can be cleaned up with `DROP INDEX CONCURRENTLY` + retry (preserving writes), rebuilt with `REINDEX INDEX CONCURRENTLY` (PG 12+), or rebuilt with plain `REINDEX` during a write maintenance window.

</div>
</div>

<p className="article-corrections-topic">ADD CONSTRAINT NOT VALID must commit before VALIDATE CONSTRAINT</p>

<div className="article-corrections-pair">
<div className="article-corrections-removed">

**− Removed**

Listed `ADD CONSTRAINT ... NOT VALID;` and `VALIDATE CONSTRAINT` in one SQL block without noting separate transactions.

</div>
<div className="article-corrections-added">

**+ Added**

Added explicit requirement to commit `ADD CONSTRAINT ... NOT VALID` in its own transaction before running `VALIDATE CONSTRAINT` so the write-blocking `SHARE ROW EXCLUSIVE` locks on both `orders` and `users` are released before the validation scan.

</div>
</div>

Verified against PostgreSQL 10.21, 11.16, and 12.0 source and docs ([`REL_10_21/tablecmds.c`](https://github.com/postgres/postgres/blob/REL_10_21/src/backend/commands/tablecmds.c#L5439-L5448), [`REL_11_16/tablecmds.c`](https://github.com/postgres/postgres/blob/REL_11_16/src/backend/commands/tablecmds.c#L6281-L6282), [`REL_11_16/indexcmds.c`](https://github.com/postgres/postgres/blob/REL_11_16/src/backend/commands/indexcmds.c#L436-L437), [`REL_11_16/alter_table.sgml`](https://github.com/postgres/postgres/blob/REL_11_16/doc/src/sgml/ref/alter_table.sgml#L385-L389)) and [pgTrue audit report](https://pgtrue.postgres.ai/shared/brief/01a25402-b38e-73dc-a26d-57d11c34ba5d).

</details>
</aside>

As usual, I'll be focusing on OLTP use cases (mobile and web apps), for which query execution that exceeds 1 second is normally considered too slow. Some cases discussed here are hard to notice in small databases with low activity. But I'm pretty confident that you'll encounter most of them when your database grows to ~10 TiB in size and its load reaches ~10⁴–10⁵ transactions per second (of course, some cases will be seen – unless deliberately prevented – much, much earlier).

I advise you to read GitLab's great documentation – their [Migration Style Guide](https://docs.gitlab.com/ee/development/migration_style_guide.html) is full of wisdom written by those who have experience in deploying numerous Postgres schema changes in a fully automated fashion to a huge number of instances, including GitLab.com itself.

I also encourage everyone to watch [PGCon-2022](https://www.pgcon.org/2022/) – one of the key Postgres conferences; this time, it's happening online again. On Thursday, May 26, I'll give two talks, and one of them is called ["Common DB schema change mistakes"](https://www.pgcon.org/events/pgcon_2022/schedule/session/268-common-db-schema-change-mistakes/), you can find the slide deck [here](https://docs.google.com/presentation/d/1j8I-vimymMXj4iK7klhiveH7BYCGLNeu8GLhWr-OAyY/edit?usp=sharing). If you missed it, no worries – [@DLangille](https://twitter.com/DLangille), who has organized the conference since 2006 (thank you, Dan!), promises to publish talk videos in a few weeks.

### Terminology
The term "DB migration" may be confusing, it's often used to describe the task of switching from one database system to another, moving database and minimizing possible negative effects (such as long downtime).

In this article, I'm going to talk about the second meaning of the term – DB schema changes having the following properties:

1. **Versioned and automated** – each change has a unique identifier (version), and the process of applying changes is automated
2. **Immutable** – once applied to production, a change cannot be modified (you can only add new changes on top)
3. **Incremental** – the database schema evolves step by step

My personal score: 1000+ migrations designed/reviewed/executed. Here are the most common mistakes I've seen (or made myself).

## Mistake 1: Adding a column with DEFAULT and NOT NULL

**What:** Adding a column with a non-null `DEFAULT` (with or without `NOT NULL`) on pre-PG11, or running a separate `SET NOT NULL` on an existing large nullable table.

**Why it's bad:** On PostgreSQL 10 and earlier, adding a column with any non-null `DEFAULT` (even without `NOT NULL`) rewrites the entire table and its indexes while holding `ACCESS EXCLUSIVE`, which can take hours or days and blocks both ordinary reads (`SELECT`) and writes. On PostgreSQL 11+, adding a column with a non-volatile `DEFAULT` and `NOT NULL` together in one `ADD COLUMN` statement is fast (metadata-only, no rewrite or scan) -- whereas adding the column as nullable first and running a separate `ALTER COLUMN ... SET NOT NULL` later still scans the whole table under `ACCESS EXCLUSIVE`.

**Examples:**
```sql
-- On PG11+: fast and metadata-only for a non-volatile DEFAULT (no rewrite, no scan)
alter table users add column status text default 'active' not null;

-- Bad on PG10 and earlier: even without NOT NULL, a non-null DEFAULT rewrites the table under ACCESS EXCLUSIVE!
-- Bad on PG11+ if run on an existing nullable column: separate SET NOT NULL scans the table under ACCESS EXCLUSIVE!
```

**Safe multi-step approach (pre-PG11, or adding NOT NULL to an existing nullable column on PG12+):**
```sql
-- Step 1 (pre-PG11): Add column with NO default (metadata-only)
alter table users add column status text;

-- Step 2: Set default for future rows
alter table users alter column status set default 'active';

-- Step 3: Backfill existing rows in small committed batches
-- update users set status = 'active' where id between ... and status is null;

-- Step 4 (PG12+): Add a NOT VALID CHECK constraint, commit, validate in a separate transaction,
-- then SET NOT NULL (PG12+ reuses the validated CHECK to skip the ACCESS EXCLUSIVE scan; PG18+ supports NOT NULL NOT VALID):
alter table users add constraint users_status_not_null check (status is not null) not valid;
-- commit, then in a separate transaction:
alter table users validate constraint users_status_not_null;
-- then in a separate transaction (two sequential statements, not comma-combined):
alter table users alter column status set not null;
alter table users drop constraint users_status_not_null;
```

**PostgreSQL 11+ improvement:** Starting with PostgreSQL 11, `ADD COLUMN ... DEFAULT <non-volatile> NOT NULL` stores the default in catalog metadata (`atthasmissing`) and avoids both a table rewrite and a validation scan.

## Mistake 2: Adding an index without CONCURRENTLY

**What:** Creating indexes without the `CONCURRENTLY` option.

**Why it's bad:** Standard `CREATE INDEX` acquires a `SHARE` lock on the table, blocking all writes (`INSERT`, `UPDATE`, `DELETE`) until the index build finishes. While `SHARE` permits plain `SELECT` directly, any concurrent `ACCESS EXCLUSIVE` DDL request that queues behind the index build will block subsequent reads too.

**Example:**
```sql
-- Bad
create index idx_users_email on users(email);
```

**Better approach:**
```sql
-- Good
create index concurrently idx_users_email on users(email);
```

**Important notes:**
- `CONCURRENTLY` takes longer and holds `ShareUpdateExclusiveLock` (allowing normal reads and writes)
- Cannot be used inside a transaction block
- May fail and leave an `INVALID` index; clean it up with `DROP INDEX CONCURRENTLY` and retry (preserving writes), rebuild with `REINDEX INDEX CONCURRENTLY` (PG 12+), or use plain `REINDEX` during a write maintenance window

## Mistake 3: Dropping a column without a multi-step process

**What:** Dropping a column directly in production.

**Why it's bad:** Can cause application errors if the application code still references the column.

**Better approach:**
1. Deploy application code that doesn't use the column
2. Wait for all old application instances to be replaced
3. Drop the column in a separate migration

## Mistake 4: Changing column types unsafely

**What:** Changing column types that require table rewrites or are incompatible.

**Why it's bad:** Can cause downtime, data loss, or application errors.

**Examples of problematic changes:**
```sql
-- These require full table rewrites
ALTER TABLE users ALTER COLUMN id TYPE bigint;
ALTER TABLE users ALTER COLUMN email TYPE varchar(100);
```

**Safer approaches:**
- For `integer` to `bigint`: Use a multi-step process with a new column
- For reducing `varchar` length: Check data first, consider if really necessary

## Mistake 5: Adding foreign key constraints without validation

**What:** Adding foreign key constraints directly on large tables.

**Why it's bad:** Requires scanning the entire table to validate existing data, causing long locks.

**Better approach (run Step 1 and Step 2 in separate committed transactions):**
```sql
-- Transaction 1: Add constraint as NOT VALID (fast; acquires SHARE ROW EXCLUSIVE on both orders and users)
alter table orders
  add constraint fk_orders_user_id
  foreign key (user_id) references users(id)
  not valid;
-- COMMIT Transaction 1 before Step 2 to release the write-blocking locks on orders and users!

-- Transaction 2 (separate migration/transaction): Validate the constraint (takes SHARE UPDATE EXCLUSIVE, allowing reads and writes)
alter table orders validate constraint fk_orders_user_id;
```

**Important:** Never wrap both statements in the same transaction or submit them together in a single simple-query message -- doing so holds the `SHARE ROW EXCLUSIVE` locks on both `orders` and `users` throughout the full validation scan.

## Mistake 6: Not considering transaction size

**What:** Running migrations that modify too much data in a single transaction.

**Why it's bad:** Large transactions can cause:
- Lock contention
- Increased memory usage
- Longer recovery times if something goes wrong
- Replication lag

**Better approach:** Break large data migrations into smaller batches.

## Mistake 7: Ignoring the impact on replication

**What:** Not considering how migrations affect read replicas and replication lag.

**Why it's bad:** Large migrations can cause significant replication lag, affecting read replica performance.

## Mistake 8: Not testing migrations on production-like data

**What:** Testing migrations only on small development datasets.

**Why it's bad:** Performance characteristics can be completely different on large datasets.

**Better approach:** Use tools like Database Lab Engine to test on production-scale data clones.

## Mistake 9: Forgetting about dependent objects

**What:** Not considering views, functions, triggers, or other objects that depend on the columns/tables being modified.

**Why it's bad:** Can cause cascade failures or require additional manual intervention.

## Mistake 10: Not having a rollback plan

**What:** Not planning how to reverse a migration if something goes wrong.

**Why it's bad:** Can lead to extended downtime when issues occur in production.

**Better approach:** Always have a tested rollback plan, especially for destructive operations.

## Conclusion

Schema migrations are one of the riskiest aspects of application development. The key to avoiding these mistakes is:

1. **Test on production-scale data** using tools like Database Lab Engine
2. **Plan multi-step approaches** for risky operations
3. **Use PostgreSQL-specific features** like `CONCURRENTLY` and `NOT VALID`
4. **Monitor impact** on performance and replication
5. **Always have a rollback plan**

Remember: it's better to take a few extra steps and deploy safely than to cause production outages with risky shortcuts.

[![pgTrue fact-check](https://pgtrue.postgres.ai/badge/01a25402-b38e-73dc-a26d-57d11c34ba5d/radar.svg?v=13)](https://pgtrue.postgres.ai/shared/brief/01a25402-b38e-73dc-a26d-57d11c34ba5d)

<BlogFooter author={nik} />