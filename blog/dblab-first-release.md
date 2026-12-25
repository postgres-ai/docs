---
author: 'Nikolay Samokhvalov'
date: 2020-01-28 14:15:00
linktitle: The first public release of Database Lab Engine
title: The first public release of Database Lab Engine
description: Postgres.ai team is proud to announce the very first public release of Database Lab Engine
weight: 0
image: /assets/thumbnails/dle-generic-blog.png
tags:
  - Product announcements
  - Postgres.ai
  - Database lab
  - PostgreSQL
  - release
---

import { BlogFooter } from '@site/src/components/BlogFooter'
import { nik } from '@site/src/config/authors'

## Postgres.ai team is proud to announce the very first public release of Database Lab Engine

_Update: see **[the discussion on Hacker News](https://news.ycombinator.com/item?id=22258806)**!_

Database Lab Engine helps you build non-production environments for projects that use multi-terabyte Postgres databases. Initially obtained using standard "thick" copying (such as `pg_basebackup`, restoration from a physical archive, or logical dump/restore), the Postgres data directory then gets cloned on request in a couple of seconds. Developers, DBAs, and QA engineers can quickly get independent copies for testing and verification. Note an important difference between initialization modes: physical backups (`pg_basebackup` / archive restore) preserve production bloat, index layout, and planner statistics (with two exceptions: [unlogged tables](https://www.postgresql.org/docs/12/sql-createtable.html) are empty in the copy, and on Postgres 9.6, hash indexes need `REINDEX`, because [they were not WAL-logged](https://www.postgresql.org/docs/9.6/indexes-types.html) before Postgres 10), whereas logical `pg_dump`/restore omits planner statistics and rebuilds tables and indexes without production bloat (so use a physical copy when investigating bloat or index layout, and always run `ANALYZE` after a logical restore before comparing plans).

Database Lab Engine is open source, you can find the code, ongoing work, and the Issue tracker here: https://gitlab.com/postgres-ai/database-lab.

Here is the list of some tasks that Database Lab Engine can help solve:

1. Troubleshoot SQL queries and DML: with query planner settings matching production, you can run `EXPLAIN` or `EXPLAIN (ANALYZE, BUFFERS)` on `SELECT`, `INSERT`, `UPDATE`, and `DELETE`, and test `TRUNCATE` directly on a disposable clone (PostgreSQL's grammar rejects `EXPLAIN TRUNCATE`). Remember that `EXPLAIN ANALYZE` executes the statement and its side effects, and copy-on-write isolates local files only -- before testing writes, block outbound connections from clones to production on the network level, so writes cannot reach the production primary. Redirecting foreign servers to test databases is not enough: `dblink` also accepts a connection string directly, without any foreign server. See also: [Joe bot](/products/joe).
1. Verify an index idea: it is easy to create an index and check if it helps optimize your queries.
1. Check database migrations (DB schema changes) or massive data modifications and highlight potentially dangerous steps, to avoid performance degradation and downtime on production.

A single Database Lab instance can provide multiple thin Postgres clones (full-size and fully independent) simultaneously. It becomes possible thanks to copy-on-write (CoW) technology. The only option supported in version 0.1 is ZFS; however, there are plans to support other technologies in the future.

Database Lab can be installed either on a physical machine or a VM. Both on-premise or cloud setups are possible. Users communicate with Database Lab using either REST API or client CLI. The first version of Database Lab has certain limitations:

- it works on Ubuntu 18.04 only,
- only Postgres versions 9.6, 10, 11, and 12 are supported,
- in addition to ZFS, the installation of Postgres and Golang is required (it is planned to get rid of this requirement in version 0.2, fully switching to containers).

<!--truncate-->

<aside className="article-corrections" aria-label="Article corrections">
<details>
<summary>Corrections on <time dateTime="2026-12-25">2026-12-25</time>: limits of physical copies, and dblink</summary>

- A physical copy does not preserve everything: unlogged tables are empty after recovery, and on Postgres 9.6, hash indexes need `REINDEX`.
- Redirecting foreign servers does not stop all writes to production, because `dblink` accepts a connection string directly. Now the article recommends blocking outbound connections from clones to production.

Verified against PostgreSQL 9.6 and 12 docs, and [`dblink.c`](https://github.com/postgres/postgres/blob/REL_12_1/contrib/dblink/dblink.c#L181-L205).

</details>
<details>
<summary>3 corrections made on <time dateTime="2026-12-08">2026-12-08</time></summary>

<p className="article-corrections-topic">Logical dump/restore omits planner statistics and removes production bloat</p>
<div className="article-corrections-pair">
<div className="article-corrections-removed">

**− Removed**

Listed `pg_basebackup`, archive restore, and `dump/restore` together as equally yielding "reliable (close to production) results."

</div>
<div className="article-corrections-added">

**+ Added**

Distinguished physical backups from logical `pg_dump`/restore: `pg_dump` omits planner statistics and rebuilds indexes without production bloat. Use a physical backup to investigate bloat or index layout, and run `ANALYZE` after a logical restore before comparing plans.

</div>
</div>

<p className="article-corrections-topic">PostgreSQL EXPLAIN rejects TRUNCATE</p>
<div className="article-corrections-pair">
<div className="article-corrections-removed">

**− Removed**

Listed `TRUNCATE` alongside `UPDATE`, `DELETE`, and `INSERT` under `EXPLAIN` / `EXPLAIN (BUFFERS, ANALYZE)`.

</div>
<div className="article-corrections-added">

**+ Added**

Clarified that PostgreSQL accepts `SELECT`, `INSERT`, `UPDATE`, and `DELETE` as `EXPLAIN` targets, while `TRUNCATE` is rejected by `EXPLAIN` and should be tested directly on a disposable clone.

</div>
</div>

<p className="article-corrections-topic">Writable foreign tables can still affect production during EXPLAIN ANALYZE</p>
<div className="article-corrections-pair">
<div className="article-corrections-removed">

**− Removed**

Stated that testing `UPDATE`/`DELETE`/`INSERT` via `EXPLAIN (BUFFERS, ANALYZE)` puts the production primary under no risks.

</div>
<div className="article-corrections-added">

**+ Added**

Added a safety caveat: `EXPLAIN ANALYZE` executes the statement and its side effects, and copy-on-write isolates local files only. Block outbound clone connections to production before running write tests.

</div>
</div>

Verified against PostgreSQL 9.6 and 12.1 source (`gram.y`, `postgres_fdw.c`), official documentation (`explain.sgml`, `postgres-fdw.sgml`, `pg_dump.sgml`), and the [pgTrue audit](https://pgtrue.postgres.ai/shared/brief/01a25472-e6e7-7ee2-9f54-41ea3e1007c1).

</details>
</aside>

Links:

- [Database Lab tutorial](/docs/tutorials/database-lab-tutorial)
- Please support the project giving a GitLab star: https://gitlab.com/postgres-ai/database-lab
- [Join our Slack](https://slack.postgres.ai/) to discuss Database Lab and share your feedback with us
- [Source code and issue tracker](https://gitlab.com/postgres-ai/database-lab)
- [Release notes](https://gitlab.com/postgres-ai/database-lab/-/releases)

[![pgTrue fact-check](https://pgtrue.postgres.ai/badge/01a25472-e6e7-7ee2-9f54-41ea3e1007c1/radar.svg?v=13)](https://pgtrue.postgres.ai/shared/brief/01a25472-e6e7-7ee2-9f54-41ea3e1007c1)

<BlogFooter author={nik} />
