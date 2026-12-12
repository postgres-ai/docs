---
title: "DBLab 5 beta and DBLab Cloud: git worktree for Postgres"
date: 2026-12-11 14:00:00
slug: 20261211-dblab-5-and-dblab-cloud
authors: [nik, artem, denis]
description: "DBLab 5 (beta) and DBLab Cloud ($49/mo + $0.15/GiB/mo provisioned storage) bring instant ZFS clones, Savepoints and Rewind, Postgres 18+ subclones, and continuous masked CDC to every developer and coding agent."
image: /assets/blog/20261210-dblab-5-and-dblab-cloud-og.png
hide_cover_image: true
tags: [Postgres insights, database branching, thin cloning, DBLab, AI agents, testing]
---

import Head from '@docusaurus/Head'
import { BlogFigure } from '@site/src/components/BlogFigure'

<Head>
  <meta property="og:image:width" content="1200" />
  <meta property="og:image:height" content="630" />
  <meta property="og:image:alt" content="DBLab 5 and DBLab Cloud: git worktree for Postgres, instant branching since 2019, 6.64 EiB branched, starting at $49/mo in beta." />
</Head>

<div className="pgai-longread">

<div className="pgai-hero">
<p className="pgai-hero-deck">We built Postgres database branching and copy-on-write (CoW) clones in 2019. Today we are opening <strong>DBLab 5 (beta)</strong> and <strong>DBLab Cloud (beta)</strong> so every developer and parallel AI coding agent gets an isolated, production-like Postgres branch in seconds.</p>
</div>

<p className="pgai-lede">Today is Day 5 of <a href="/launch-week">PostgresAI Launch Week 2</a>. Earlier this week we open-sourced our <a href="/blog/20261207-postgres-agent-skills">Postgres agent skills</a> and <a href="/blog/20261207-pg-ash-2-0">pg_ash 2.0</a>, shipped <a href="/blog/20261208-monitoring-v4">Monitoring v4</a>, launched <a href="/blog/20261209-cliffs-and-walls">Cliffs &amp; Walls</a> with our <a href="/blog/20261209-supabase-trusted-partner">Supabase Trusted Partner</a> integration, and shipped <a href="/blog/20261210-continuous-health-control">Continuous Health Control</a> alongside <a href="/clickhouse">ClickHouse Managed Postgres</a> support. Today we wrap up Launch Week with <strong>DBLab 5 (beta)</strong> and managed <strong>DBLab Cloud (beta)</strong>.</p>

Start a DBLab Cloud instance in [PostgresAI Console](https://console.postgres.ai/addorg), run `npx pgai skills` to connect your coding agent, or check pricing at [/pricing#dblab-pricing](/pricing#dblab-pricing).

</div>

<!--truncate-->

<div className="pgai-longread">

## Database branching since 2019

We started building Postgres database branching and CoW clones in 2019, before "database branching" was a common term. Back then, teams waited hours for multi-terabyte restores or tested schema changes against empty fixtures and hoped production would behave the same way.

Through December 10, 2026 (with 21 days left in the year), teams running DBLab have created more than **496k CoW clones and instant resets**. Multi-terabyte CI databases drive the total to an estimated **6.64 EiB** (`1 exbibyte = 1,048,576 TiB`), with a conservative floor of **5.38 EiB**.

<BlogFigure
  n={1}
  src="/assets/blog/20261210-dblab-5-and-dblab-cloud-fig1-virtual-data.png"
  darkSrc="/assets/blog/20261210-dblab-5-and-dblab-cloud-fig1-virtual-data-dark.png"
  alt="Cumulative global virtual Postgres data branched on DBLab from 2020 to 2026 (in progress, 21 days left), rising from 0.2 PiB in 2020 to an estimated 6.64 EiB in 2026 YTD on a linear 0-based Y-axis"
>

**Estimated cumulative global virtual Postgres data branched (2020-2026*).** `*2026` covers YTD through Dec 10 (21 days left). Console-managed instances use reported logical `dataSize`; non-Console opt-in telemetry instances (`data_used`) are scaled using the audited `2.82x` median Console ZFS ratio (`5.38 EiB` floor at `1.60x`), excluding unmatched telemetry clones and air-gapped deployments.

</BlogFigure>

For a public example of DBLab in daily development and CI, read GitLab's engineering documentation on [Database Lab](https://docs.gitlab.com/development/database/database_lab/) and their [database migration testing pipeline](https://docs.gitlab.com/development/database/database_migration_pipeline/).

## `git worktree` for Postgres

Software teams now run parallel AI coding agents across Antigravity, OpenCode, Claude Code, Codex, and Cursor. Each agent gets its own `git worktree` for code, so five tasks run side by side without stepping on each other.

Most database setups still force those five agents onto one shared staging Postgres instance or onto empty local containers. Shared staging breaks when two agents run conflicting migrations, and empty containers hide real table sizes, planner statistics, and lock contention.

```bash
# Pair a git worktree with its own full-size Postgres branch
git worktree add ../wt-feat-billing -b feat-billing
npx pgai dblab branch create feat-billing --org "$ORG" --project "$PROJECT" --base-branch main

# Create a clone with 3 Postgres 18 subclones and an initial savepoint in one command
PGAI_CLONE_DB_PASSWORD="$CLONE_PASS" npx pgai dblab clone create \
  --org "$ORG" --project "$PROJECT" --db-user tester --id wt-feat-billing --branch feat-billing \
  --subclones 3 --savepoint before-migration

# Rewind the clone back to the savepoint in place under the same DSN
npx pgai dblab savepoint rewind wt-feat-billing --name before-migration --org "$ORG" --project "$PROJECT"
```

DBLab gives each coding agent an isolated, full-size Postgres branch in seconds. A new branch takes almost no extra space: 10 parallel branches of a 1 TiB database share unchanged blocks via ZFS copy-on-write, so disk usage is 1 TiB plus the blocks each branch changes. A table rewrite costs that table's size, in that branch only. An agent can run a risky `ALTER TABLE`, check lock modes and `EXPLAIN (ANALYZE, BUFFERS)` plans on production-like data, rewind its clone to a previous savepoint, and iterate until the migration is safe.

<BlogFigure
  n={2}
  src="/assets/blog/20261211-dblab-5-v4-fig2-create-clone-cli.png"
  alt="DBLab 5 Create clone form beside the live CLI and Agent preview panel showing copy-ready npx pgai dblab clone create, subclone create, and clone status commands"
>

**Create clone with live CLI & Agent preview.** Every core DBLab 5 screen generates copy-ready `npx pgai dblab` commands as you edit the form, so humans and coding agents move between UI and terminal without losing context.

</BlogFigure>

## DBLab vs. Aurora branching

Aurora has offered fast storage cloning since 2017 and recently added Aurora PostgreSQL database branching in preview. If you run Postgres outside Aurora, or if you need fast in-place resets for CI and AI agents, the differences matter quickly:

- **O(1) economics for both compute and storage:** In Aurora branching, every branch spins up a separate database instance (Serverless v2 scales to zero when idle, while active branches each consume their own compute). With [DBLab Engine](/products/dblab_engine), all clones share one server's fixed compute and ZFS storage pool ([O(1) economics](/blog/20250721-dblab-engine-4-0-released)), and Postgres 18+ **subclones** share one container and buffer pool too. That trades strict CPU/IOPS isolation for much lower fixed cost across many parallel agents (use `EXPLAIN (ANALYZE, BUFFERS)` for deterministic plan checks).
- **Works with any Postgres:** DBLab runs against Amazon RDS, Aurora, Supabase, Google Cloud SQL, ClickHouse Managed Postgres, and self-hosted Postgres 14-19. You do not need to move to a proprietary storage engine to branch your database.
- **In-place resets and savepoints:** Create, branch, take on-demand savepoints, and rewind CoW clones on a single server in seconds, keeping the same host and port for agent loops and CI jobs.
- **Open-source core:** DBLab Engine is Apache 2.0. Run it managed in DBLab Cloud or self-host it inside your own infrastructure.

For a deeper breakdown, see our [DBLab vs. Aurora cloning and branching comparison](/compare/dblab-vs-aurora-cloning).

## What is new in DBLab 5

DBLab 5 (beta) packs Postgres branching, verification, and SQL optimization into a single Go binary (`dblab-server`), built for both engineers and AI coding agents:

- **Savepoints and Rewind:** Snapshots on demand are now called **Savepoints**. Take a named savepoint before a risky step, diff schema and data, and **Rewind** the clone back in place under the same host, port, and credentials (Postgres restarts, so clients simply reconnect).
- **Postgres 18+ subclones:** Create isolated databases inside a single running clone for parallel test workers or coding agents -- sharing one Postgres container and buffer pool to save RAM.
- **Continuous CDC with DDL capture:** Stream live changes from RDS, Aurora, Supabase, Cloud SQL, or self-hosted Postgres over logical replication, capturing `ALTER TABLE` and `CREATE TABLE` via source event triggers with no C extensions required.
- **Unified "green zone" PII masking:** One GitOps YAML policy masks data in flight during both initial sync and live CDC, keeping raw PII off the DBLab disk. Optional `fail_closed` quarantine holds newly added unmasked columns until approved (alongside the default `auto_obfuscate` mode).
- **Git-like `push` and `pull` with macOS support:** Pull a masked `<100 GiB` database from a remote Linux server to Apple Silicon macOS (Colima), run parallel `git worktree` branches locally, and push snapshots back when ready.
- **Built-in Joe and MCP:** Run cold and warm `EXPLAIN (ANALYZE, BUFFERS)` passes and `CREATE INDEX` experiments through 18 DBLab and Joe MCP tools.
- **In-place major-version upgrades with version skip + full Postgres 19 support:** Upgrade an existing thin clone across up to 4 Postgres major versions in one step (for example, PG 15 to PG 19) with automatic rollback on failure. Test `pg_upgrade`, extensions, and query plans on production-sized data ([clone upgrade guide](/docs/dblab-howtos/cloning/clone-upgrade)), or pin exact minor versions for bug reproduction.
- **Modernized UI, API, and CLI:** One clean top-level navigation in standalone CE and PostgresAI Console (DBLab `< 5.0` stays untouched), copy-ready Agent/CLI snippets beside every workflow, a 104-operation REST API ([API reference](/docs/reference-guides/database-lab-engine-api-reference)), and `dblab` / `npx pgai dblab` CLI ([CLI reference](/docs/reference-guides/dblab-client-cli-reference), [UI docs](/docs/database-lab/user-interface)).

<BlogFigure
  n={3}
  src="/assets/blog/20261211-dblab-5-v4-fig3-agent-savepoints.png"
  alt="DBLab 5 Connection panel showing Agent, psql, SSH tunnel, and JDBC tabs with a copy-ready coding agent prompt for savepoint create and rewind alongside CLI commands"
>

**One-click handoff to coding agents.** Copy a ready prompt for Claude Code, Cursor, Codex, or Antigravity with the clone DSN and `savepoint create` / `savepoint rewind` commands, or switch tabs for `psql`, SSH tunnel, and JDBC.

</BlogFigure>

## Regular DBLab clones vs. Postgres 18+ subclones

Both regular DBLab clones and Postgres 18+ subclones are copy-on-write (CoW) clones, just at different layers. Postgres 18 added `file_copy_method = clone` (used with `CREATE DATABASE ... STRATEGY = FILE_COPY`), which copies a database fast using filesystem block cloning. As Radim Marek explains in [How PostgreSQL branching works](https://boringsql.com/posts/how-postgresql-branching/), it cannot branch a live database on its own because Postgres blocks `CREATE DATABASE ... TEMPLATE` if even one session is connected.

DBLab 5 combines both layers:

- **Regular DBLab clones (ZFS):** Each clone is its own physical Postgres instance with its own `shared_buffers` (usually kept small -- fortunately, `shared_buffers` does not affect query planner behavior). That gives every clone an independent lifecycle, including its own Savepoints, Rewind, resets, and in-place major-version upgrades to check for plan flips.
- **Postgres 18+ subclones:** Multiple logical databases created inside a single physical Postgres instance (one DBLab clone, where nothing is connected to the template database). Running 1 regular clone with 10 subclones inside uses far less RAM than running 10 regular clones. The tradeoff is shared lifecycle: a clone reset, Savepoint, or Rewind affects every subclone inside that clone together.

**Rule of thumb:**
- Use **separate DBLab clones** when different engineers work in parallel, when you need to upgrade a clone to compare major-version behavior, or when an agent needs independent Savepoints and Rewind.
- Use **subclones** when one engineer runs multiple parallel agents or test workers that do not need independent Savepoints or resets.

<BlogFigure
  n={4}
  src="/assets/blog/20261211-dblab-5-v4-fig4-savepoints-subclones.png"
  alt="DBLab 5 inline Savepoints and Rewind panel above PG18 Subclones showing 3 ready databases (db_1, db_2, db_3) with Copy DSN, Reset, and Delete buttons"
>

**Savepoints and Postgres 18+ subclones in one view.** Save a clone state before a risky migration, rewind in place under the same DSN, or create isolated PG 18+ subclones (`db_1`, `db_2`, `db_3`) inside the same Postgres container.

</BlogFigure>

## Continuous CDC and PII-free DBLab

DBLab 5 streams live production changes over logical replication with event-trigger DDL capture, while applying one GitOps masking YAML policy in flight across both initial sync and ongoing CDC.

<BlogFigure
  n={5}
  src="/assets/blog/20261211-dblab-5-v4-fig5-cdc-ddl-quarantine.png"
  alt="DBLab 5 Logical replication and slot health dashboard showing replicating state, sub-second lag, event_trigger DDL capture, and fail_closed PII quarantine approval queue"
>

**Continuous CDC with DDL capture and PII quarantine.** Track sub-second logical replication lag, slot health, and `event_trigger` DDL capture, while optional `fail_closed` drift policy holds newly added unmasked columns before snapshot promotion.

</BlogFigure>

<BlogFigure
  n={6}
  src="/assets/blog/20261211-dblab-5-v4-fig6-masking-yaml.png"
  alt="DBLab 5 Unified PII Masking and Subsetting panel showing GitOps masking YAML with fail_closed policy and format_preserving_email transform alongside Validate YAML, Discover PII columns, and Plan FK subset buttons"
>

**Unified GitOps masking and subsetting.** Validate deterministic masking rules (`format_preserving_email`, `redact`, `salted_hash`), auto-discover unmasked PII columns, and compute FK-closed subsetting plans from one YAML policy.

</BlogFigure>

## DBLab Cloud (beta)

Until now, running DBLab meant provisioning your own VM, configuring ZFS pools, and managing snapshots yourself. **DBLab Cloud (beta)** removes that setup work so you can launch a managed Postgres branching server in minutes, starting at **$49/mo** plus **$0.15/GiB/mo** provisioned storage.

Every clone on a server shares one storage pool, so you pay for one base copy plus changed blocks. See all compute tiers and Enterprise / Dedicated options (VPC peering, PrivateLink, BYOC, self-hosted DBLab EE) at [/pricing#dblab-pricing](/pricing#dblab-pricing).

## Beta notes and upgrade path

DBLab Engine `v5.0.0-beta.1` and DBLab Cloud are in **public beta** today. Some experimental features, CLI flags, API endpoints, and UI labels may change before release candidates and final `v5.0.0`.

- **Drop-in upgrade from ZFS-based DBLab 4.x:** Existing ZFS DBLab 4.x configurations continue to work in DBLab 5 (LVM support is removed in v5).
- **Masking validation:** Validate masking YAML with `POST /masking/validate` and verify masked output on a test clone before pointing a policy at regulated production data.
- **OpenZFS version for PG 18+ subclones:** Subclones are disabled automatically on hosts running OpenZFS `< 2.2.4` (upgrade OpenZFS to `>= 2.2.4` with block cloning enabled, or run Ubuntu 26.04 with `zfs-2.4.1`).
- **Cloud `push` and `pull`:** `push` and `pull` sync is not supported in DBLab Cloud yet.

## Try it today

1. Create your organization and launch a DBLab Cloud server at [console.postgres.ai/addorg](https://console.postgres.ai/addorg).
2. Run `npx pgai skills` to equip your coding agent with Postgres guardrails and DBLab workflows.
3. Compare tiers and storage options at [/pricing#dblab-pricing](/pricing#dblab-pricing).

Have ideas, edge cases, or feedback on DBLab 5 beta or DBLab Cloud? Reach out to us at [contact@postgres.ai](mailto:contact@postgres.ai).

</div>
