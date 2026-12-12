---
slug: dle-2-2-release
author: 'Nikolay Samokhvalov'
date: 2021-02-22 06:45:00
publishDate: 2021-02-22 06:45:00
linktitle: 'Database Lab Engine 2.2 and Joe Bot 0.9'
title: 'Database Lab Engine 2.2 and Joe Bot 0.9'
description: 'Database Lab Engine 2.2.0 and SQL Optimization Chatbot “Joe” 0.9.0 released: multiple pools for automated “logical” initialization, production timing estimation (experimental), and improved security.'
weight: 0
image: /assets/thumbnails/dle-2.2-blog.png
tags:
  - Product announcements
  - Database Lab Engine
  - PostgreSQL staging
  - database migration testing
  - SQL performance chatbot
  - Joe bot
  - SQL performance assistant
  - database migrations CI
  - thin PostgreSQL clones
---

import { BlogFooter } from '@site/src/components/BlogFooter'
import { nik } from '@site/src/config/authors'

## About Database Lab Engine

The Database Lab Engine (DLE) is an open-source experimentation platform for PostgreSQL databases. The DLE instantly creates full-size thin clones of your production database which you can use to:

1. Test database migrations
1. Optimize SQL queries
1. Deploy full-size staging applications

The Database Lab Engine can generate thin clones for any size database, eliminating the hours (or days!) required to create “thick” database copies using conventional methods. Thin clones are independent, fully writable, and closely mirror production: physical clones preserve production data layout and planner statistics, whereas logical clones rebuild tables/indexes and run `ANALYZE` after restore (where sampling differences can occasionally change query plans, so compare baseline plans and row estimates with production `EXPLAIN` before deciding on index changes).

Learn more about the Database Lab Engine and sign up for an account at [https://postgres.ai/](https://postgres.ai/).

## Database Lab Engine 2.2.0

Database Lab Engine (DLE) 2.2.0 further improves support for both types of PostgreSQL data directory initialization and synchronization: “physical” and “logical”. Particularly, for the “logical” type (which is useful for managed cloud PostgreSQL such as Amazon RDS users), it is now possible to set up multiple disks or disk arrays and automate data retrieval on a schedule. DLE rotates inactive pools without interrupting running clones -- note that DLE skips both the active pool and any inactive pool with running clones (logging a skip without returning an error if no eligible pool is free), so keep at least one inactive pool free of clones and monitor the timestamp of the latest successful refresh.

<!--truncate-->

<aside className="article-corrections" aria-label="Article corrections">

<details open>
<summary>Round 2 clarification on <time dateTime="2026-12-12">2026-12-12</time>: Apache license release boundary</summary>

DBLab Engine 3.5.0 already used Apache 2.0; 4.0.0 was not the first Apache-licensed release.

**Measurement scope:** Clone-speed descriptions are historical product observations, not a benchmark with a universal latency guarantee. This release announcement does not publish a complete version-pinned hardware, dataset, concurrency, and timing harness for those observations.

Earlier “Removed” excerpts below are a historical correction record, not current advice or executable instructions.

</details>
<details>
<summary>7 corrections made on <time dateTime="2026-12-08">2026-12-08</time></summary>

<p className="article-corrections-topic">Logical clones can choose different plans after post-restore ANALYZE</p>
<div className="article-corrections-pair">
<div className="article-corrections-removed">

**− Removed**

Stated without distinction that thin clones "will generate the same query plans" as production.

</div>
<div className="article-corrections-added">

**+ Added**

Distinguished physical clones from logical clones: DLE runs `ANALYZE` after a logical restore, and random sampling on large tables can occasionally change plan choices even with identical rows and settings. Compare logical clone plans and row estimates against production `EXPLAIN` before approving an index change.

</div>
</div>

<p className="article-corrections-topic">Running clones can cause scheduled multi-pool refresh to skip</p>
<div className="article-corrections-pair">
<div className="article-corrections-removed">

**− Removed**

Implied scheduled multi-pool refresh always cleans up the oldest data and produces a fresh snapshot.

</div>
<div className="article-corrections-added">

**+ Added**

Noted that DLE 2.2.0 skips the active pool and any pool with running clones, logging the skip and returning success without creating a new snapshot when no eligible pool is free. Keep an inactive pool free of clones and monitor the latest successful refresh timestamp.

</div>
</div>

<p className="article-corrections-topic">Typo in containerConfig / Docker shared-memory flag (--shm--size)</p>
<div className="article-corrections-pair">
<div className="article-corrections-removed">

**− Removed**

Wrote `--shm--size` with an extra hyphen between `shm` and `size`.

</div>
<div className="article-corrections-added">

**+ Added**

Corrected to `shm-size` under `containerConfig` in DLE config (which DLE translates to Docker's `--shm-size` flag).

</div>
</div>

<p className="article-corrections-topic">Row-Level Security bypass for restricted clone table owners</p>
<div className="article-corrections-pair">
<div className="article-corrections-removed">

**− Removed**

Stated that matching data, statistics, and planner settings guarantees plans identical to production in structure and data volumes.

</div>
<div className="article-corrections-added">

**+ Added**

Added a qualification: when DLE creates a restricted clone user, it transfers table ownership in the selected database, and PostgreSQL exempts table owners from Row-Level Security (RLS) unless `FORCE ROW SECURITY` is set. Compare plans under roles with equivalent row visibility.

</div>
</div>

<p className="article-corrections-topic">Non-superuser status alone does not block all external transfer paths</p>
<div className="article-corrections-pair">
<div className="article-corrections-removed">

**− Removed**

Claimed using a non-superuser login makes it "impossible to use `plpythonu`, `COPY TO PROGRAM`, FDW, or `dblink`" to copy data out.

</div>
<div className="article-corrections-added">

**+ Added**

Clarified what non-superuser status blocks by itself (creating untrusted `plpythonu` functions, and by default lacking `pg_execute_server_program`) vs. what still depends on effective grants and network controls (`pg_execute_server_program` membership for `COPY TO PROGRAM`, `EXECUTE` on existing `plpythonu` functions, `postgres_fdw` mappings, and password-authenticated `dblink` connections). Review role memberships, callable functions, foreign mappings, and outbound firewall rules before granting access.

</div>
</div>

<p className="article-corrections-topic">Experimental duration estimator removed in DLE 3.4.0</p>
<div className="article-corrections-pair">
<div className="article-corrections-removed">

**− Removed**

Described the experimental production duration estimator without noting its later removal.

</div>
<div className="article-corrections-added">

**+ Added**

Added an update note: this experimental feature was removed in DLE 3.4.0.

</div>
</div>

<p className="article-corrections-topic">Apache 2.0 was already present in DBLab Engine 3.5.0</p>
<div className="article-corrections-pair">
<div className="article-corrections-removed">

**− Removed**

Stated in present tense that both Joe Bot and Database Lab Engine are distributed under AGPLv3.

</div>
<div className="article-corrections-added">

**+ Added**

Dated AGPLv3 to this release and added an update note: DBLab Engine 3.5.0 already ships under Apache License 2.0, as does 4.0.0, while Joe Bot's repository still lists AGPLv3.

</div>
</div>

Verified against DLE v2.2.0 and v4.0.0 source (`docker.go`, `restore.go`, `postgres_mgmt.go`, `pool_manager.go`, `retrieval.go`, `LICENSE`), PostgreSQL 13.2 source and docs (`copy.c`, `dblink.c`, `rls.c`, `analyze.sgml`, `postgres-fdw.sgml`, `plpython.sgml`), [timing-estimator docs](https://postgres.ai/docs/database-lab/timing-estimator), and the [pgTrue audit](https://pgtrue.postgres.ai/shared/brief/01a25474-41f5-7e5e-9242-77fe328b79e9).

</details>
</aside>

Other improvements include:

- Auto completion for the client CLI (“dblab”)
- Clone container configuration -- Docker parameters can now be defined in DLE config under `containerConfig` (such as `"shm-size": 1gb`, which maps to Docker's `--shm-size` flag and helps avoid shared-memory errors in newer Postgres versions when parallel workers are used)
- Allow requesting a clone with non-superuser access — This appears as a new option in the API and CLI called “restricted”

Database Lab Engine links:

- [Database Lab Engine 2.2.0 release notes](https://gitlab.com/postgres-ai/database-lab/-/releases)
- [Resources](https://postgres.ai/resources/) – interactive tutorial and case studies
- [Blog](https://postgres.ai/blog/)
- [Tutorial for RDS users](https://postgres.ai/docs/tutorials/database-lab-tutorial-amazon-rds)
- [Tutorial for any PostgreSQL database](https://postgres.ai/docs/tutorials/database-lab-tutorial)
- [Database Lab Engine configuration reference](https://postgres.ai/docs/reference-guides/database-lab-engine-configuration-reference)

## Joe Bot 0.9.0 - A Virtual DBA for SQL Optimization

“Joe Bot”, a virtual DBA for SQL optimization, is a revolutionary new way to troubleshoot and optimize PostgreSQL query performance. Instead of running EXPLAIN or EXPLAIN (ANALYZE, BUFFERS) directly in production, users send queries for troubleshooting to Joe Bot. Joe Bot uses the Database Lab Engine (DLE) to:

- Generate a fresh thin clone
- Execute the query on the clone
- Return the resulting execution plan to the user

The returned plan closely matches production in structure and data volumes when:

- thin clones have the same data and statistics as production (at a specified point in time -- keep in mind that logical clones run `ANALYZE` after restore, where sampling differences can occasionally change plans),
- the PostgreSQL planner configuration on clones matches production, and
- the query is tested under a role with equivalent Row-Level Security (RLS) visibility (note that when DLE creates a restricted clone login, it transfers table ownership in that database, and PostgreSQL exempts table owners from RLS unless `FORCE ROW SECURITY` is enabled).

Joe Bot users not only get reliable and risk-free information on how a query will be executed on production but also they can easily apply any changes to their own thin clones and see how query behavior is affected. For example, it is possible to add a new index and see if it actually helps to speed up the query.

One key aspect of Joe Bot, is the fact that users do not see the data directly, they only work with metadata. Therefore, teams without access to production data can be granted permissions to use this tool [1]

The main change in Joe Bot 0.9.0 is improved security: in past versions, a DB superuser was used, and now a non-superuser role is used for all requests. Removing superuser status blocks creating untrusted language functions like `plpythonu` and removes default superuser bypasses, though non-superuser status alone does not guarantee blocking all outbound data paths: `COPY TO PROGRAM` depends on `pg_execute_server_program` membership, existing `plpythonu` functions depend on `EXECUTE` grants, `postgres_fdw` depends on local grants and user mappings, and `dblink` permits password-authenticated connections by non-superusers. Before granting bot access, review effective role memberships, callable functions, foreign mappings, and outbound firewall rules in addition to upgrading. All users are strongly recommended to upgrade as soon as possible.

Another major new feature is the production duration estimator, currently in an “experimental” state. This feature is intended to help users understand how long a specific operation - for example, an index creation operation - will actually take on the production database, which is likely to have a different physical infrastructure (for example a different filesystem, more RAM, and/or more CPU cores) than the thin clone running on the DLE. Read more: [“Query duration difference between Database Lab and production environments”](https://postgres.ai/docs/database-lab/timing-estimator). *(Update: this experimental feature was removed in DLE 3.4.0.)*

SQL Optimization Chatbot “Joe Bot” links:

- [SQL Optimization Chatbot ("Joe Bot") 0.9.0 release notes](https://gitlab.com/postgres-ai/joe/-/releases/0.9.0)
- [Documentation](https://postgres.ai/docs/joe-bot)
- [Tutorial: Start using Joe Bot for PostgreSQL query optimization](https://postgres.ai/docs/tutorials/joe-setup)

---

(1) Although only metadata is returned from Joe Bot, it is possible to probe data for specific values using `EXPLAIN ANALYZE`. Please consult security experts in your organization before providing Joe Bot to people without production-level access.

---

At the time of this release, both Joe Bot and Database Lab Engine were distributed under the OSI-approved AGPLv3 license. *(Update: DBLab Engine 3.5.0 already ships under Apache License 2.0, as does 4.0.0, while Joe Bot's project page still lists AGPLv3. See the [v3.5.0 license](https://github.com/postgres-ai/database-lab-engine/blob/v3.5.0/LICENSE); the [v3.4.1 license](https://github.com/postgres-ai/database-lab-engine/blob/v3.4.1/LICENSE) still specifies AGPLv3 for the engine outside its component exceptions.)*

---

Your feedback is highly appreciated!

- Twitter: [@Database_Lab](https://twitter.com/Database_Lab)
- [Community Slack with Joe Bot live demo](https://slack.postgres.ai) (English), and [Telegram group](https://t.me/databaselabru) (Russian)
- [Database Lab Engine repository](https://gitlab.com/postgres-ai/database-lab), with the [issue tracker](https://github.com/postgres-ai/database-lab-engine/issues)
- [SQL Optimization Chatbot repository](https://gitlab.com/postgres-ai/joe), with the [issue tracker](https://github.com/postgres-ai/joe/issues)

[![pgTrue fact-check](https://pgtrue.postgres.ai/badge/01a25474-41f5-7e5e-9242-77fe328b79e9/radar.svg?v=13)](https://pgtrue.postgres.ai/shared/brief/01a25474-41f5-7e5e-9242-77fe328b79e9)

<BlogFooter author={nik} />
