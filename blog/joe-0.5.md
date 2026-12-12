---
slug: joe-0-5
author: 'Nikolay Samokhvalov'
date: 2020-02-26 21:42:00
linktitle: Announcing Joe bot, an SQL query optimization assistant
title: Joe bot, an SQL query optimization assistant, updated to version 0.5.0
description: Postgres.ai team is proud to present version 0.5.0 of Joe bot, an SQL query optimization assistant
weight: 0
image: /assets/joe-3-silhouettes.svg
tags:
  - Product announcements
  - Postgres.ai
  - Joe
  - PostgreSQL
  - release
  - SQL
  - EXPLAIN
---

import { BlogFooter } from '@site/src/components/BlogFooter'
import { nik } from '@site/src/config/authors'

## Meet Joe

_Update: this post reached the HN top, see **[the discussion of Joe bot at Hacker News](https://news.ycombinator.com/item?id=22432254)**!_

Joe is a Postgres query optimization assistant. Joe allows to boost the development process:

- eliminating annoying waiting time needed to provision copies of large databases for development and testing purposes,
- helping engineers understand details of SQL query performance.

Joe works on top of [Database Lab](https://postgres.ai/docs/database-lab#overview). Every time when an engineer starts communicating with Joe, a new full-size copy of the database is provisioned.

This process is fully automated and takes only a few seconds, even for multi-terabyte databases. Such database copies are called "thin clones" because multiple clones share the same data blocks, so provisioning is super fast, and disk space consumption is very low. The clones are fully independent, so developers can modify databases. Finally, with matching data, statistics, and planner settings, SQL execution plans closely match production -- provided you also match bind parameter values and generic vs. custom plan caching (`PREPARE`/`EXECUTE` and `plan_cache_mode`), since a cached generic plan in production can differ from an ad hoc `EXPLAIN` on a clone. Always compare the clone's baseline plan against production before evaluating an index.

Currently, Joe is provided only in the form of Slack chatbot. Slack was chosen to improve the level of collaboration of developers and DBAs. Alternative commucation ways (including beloved psql) are planned for future versions.

More about Joe features you can find in ["What Is Joe Bot?"](https://postgres.ai/docs/joe-bot).

### Demo

![Joe demo](/assets/joe/demo.gif)

<!--truncate-->

<aside className="article-corrections" aria-label="Article corrections">
<details>
<summary>1 correction made on <time dateTime="2026-12-08">2026-12-08</time></summary>

<p className="article-corrections-topic">Clone vs. production plan equivalence under prepared statements</p>
<div className="article-corrections-pair">
<div className="article-corrections-removed">

**− Removed**

Stated unconditionally that "SQL execution plans are identical to production."

</div>
<div className="article-corrections-added">

**+ Added**

Qualified that matching data, statistics, and planner settings is not enough on its own: bind values and generic vs. custom plan caching (`plan_cache_mode`) can produce different plans (for example, a cached generic `Seq Scan` vs. a custom `Index Only Scan`). Compare the clone's baseline plan against production under matching bind values and plan mode before evaluating an index.

</div>
</div>

Verified against PostgreSQL 12.2 source (`src/backend/utils/cache/plancache.c`, `src/test/regress/expected/plancache.out`), official documentation (`prepare.sgml`), and the [pgTrue audit](https://pgtrue.postgres.ai/shared/brief/01a2547b-c6a5-70d3-9c1a-9f7f652afaf3).

</details>
</aside>

If you have Slack app installed, try the live demonstration:

- Add the Database Lab community to your Slack: https://slack.postgres.ai/.
- Go to the `#joe-bot-demo` public channel.
- Start with the `help` command, `explain` any queries, apply any changes to database schema using `exec`, quickly rollback changes with `reset`.

### What's new in version 0.5.0

Version 0.5.0 adds support of Slack API signed secrets, automated notifications when long-lasting jobs are done, various improvements in EXPLAIN plan processing, more. The full list of changes can be found in [Changelog](https://gitlab.com/postgres-ai/joe/-/releases).

### Links:

- What Is Joe Bot? https://postgres.ai/docs/joe-bot
- Tutorial: https://postgres.ai/docs/tutorials/joe-setup
- Open-source repository: https://gitlab.com/postgres-ai/joe/
- Changelog: https://gitlab.com/postgres-ai/joe/-/releases
- Bug reports, ideas, and pull/merge requests are welcome: https://github.com/postgres-ai/joe/issues
- Community Slack (English): https://slack.postgres.ai/. After joining, the live demo of Joe is available in the #joe-bot-demo channel: https://database-lab-team.slack.com/archives/CTL5BB30R

[![pgTrue fact-check](https://pgtrue.postgres.ai/badge/01a2547b-c6a5-70d3-9c1a-9f7f652afaf3/radar.svg?v=13)](https://pgtrue.postgres.ai/shared/brief/01a2547b-c6a5-70d3-9c1a-9f7f652afaf3)

<BlogFooter author={nik} />
