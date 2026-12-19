---
title: "DBLab 5 beta and DBLab Cloud: git worktree for Postgres"
date: 2026-12-11 14:00:00
slug: 20261211-dblab-5-and-dblab-cloud
authors: [nik, artem, denis]
description: "DBLab 5 (beta) and DBLab Cloud ($49/mo + $0.15/GiB/mo provisioned storage) bring regular DBLab clones, Savepoints and Rewind, Postgres 18+ subclones, and continuous CDC with in-flight masking to every developer and coding agent."
image: /assets/blog/20261210-dblab-5-and-dblab-cloud-og.png
hide_cover_image: true
tags: [Postgres insights, database branching, thin cloning, DBLab, AI agents, testing]
---

import Head from '@docusaurus/Head'
import { BlogFigure } from '@site/src/components/BlogFigure'

<Head>
  <meta property="og:image:width" content="1200" />
  <meta property="og:image:height" content="630" />
  <meta property="og:image:alt" content="DBLab 5 and DBLab Cloud: git worktree for Postgres, thin clones since 2019, 6.64 EiB branched, starting at $49/mo in beta." />
</Head>

<div className="pgai-longread">

<div className="pgai-hero">
<p className="pgai-hero-deck">We started building thin Postgres clones on ZFS in 2019, and added named branches in DBLab 4.0. Today we are opening <strong>DBLab 5 (beta)</strong> and <strong>DBLab Cloud (beta)</strong> so each developer or coding agent can create an isolated, full-size Postgres clone in seconds.</p>
</div>

<p className="pgai-lede">Today is Day 5 of <a href="/launch-week">PostgresAI Launch Week 2</a>. Earlier this week we open-sourced our <a href="/blog/20261207-postgres-agent-skills">Postgres agent skills</a> and <a href="/blog/20261207-pg-ash-2-0">pg_ash 2.0</a>, shipped <a href="/blog/20261208-monitoring-v4">Monitoring v4</a>, launched <a href="/blog/20261209-cliffs-and-walls">Cliffs &amp; Walls</a> with our <a href="/blog/20261209-supabase-trusted-partner">Supabase Trusted Partner</a> integration, and shipped <a href="/blog/20261210-continuous-health-control">Continuous Health Control</a> alongside <a href="/clickhouse">ClickHouse Managed Postgres</a> support. Today we wrap up Launch Week with <strong>DBLab 5 (beta)</strong> and managed <strong>DBLab Cloud (beta)</strong>.</p>

Start a DBLab Cloud server in [PostgresAI Console](https://console.postgres.ai/addorg), run `npx pgai skills` to install the PostgresAI skills, or check pricing at [/pricing#dblab-pricing](/pricing#dblab-pricing).

</div>

<!--truncate-->

<div className="pgai-longread">

## Thin clones since 2019

We started building thin Postgres clones on ZFS in 2019, before "database branching" was a common term, and added named branches in DBLab 4.0. Back then, teams waited hours for multi-terabyte restores or tested schema changes against empty fixtures and hoped production would behave the same way.

Through December 10, 2026 (with 21 days left in the year), teams running DBLab have created more than **496k clones and instant resets**, branching an estimated **6.64 EiB** of virtual Postgres data (`1 exbibyte = 1,048,576 TiB`).

<BlogFigure
  n={1}
  src="/assets/blog/20261210-dblab-5-and-dblab-cloud-fig1-virtual-data.png"
  darkSrc="/assets/blog/20261210-dblab-5-and-dblab-cloud-fig1-virtual-data-dark.png"
  alt="Cumulative global virtual Postgres data branched on DBLab from 2020 to 2026 YTD, rising from 0.2 PiB in 2020 to an estimated 6.64 EiB in 2026 on a linear 0-based Y-axis"
>

**Estimated cumulative virtual Postgres data branched, 2020-2026 (through Dec 10, 2026).** Based on PostgresAI Console and DBLab telemetry (air-gapped deployments excluded); see the full dataset in [PostgresAI Research Data & Benchmarks](/stats).

</BlogFigure>

For a public example of DBLab in daily development and CI, read GitLab's engineering documentation on [Database Lab](https://docs.gitlab.com/development/database/database_lab/) and their [database migration testing pipeline](https://docs.gitlab.com/development/database/database_migration_pipeline/).

## `git worktree` for Postgres

Software teams now run parallel AI coding agents across Antigravity, OpenCode, Claude Code, Codex, and Cursor. Each agent gets its own `git worktree` for code, so five tasks run side by side without stepping on each other.

Most database setups still force those five agents onto one shared staging Postgres instance or onto empty local containers. Shared staging breaks when two agents run conflicting migrations, and empty containers hide real table sizes, planner statistics, and lock contention.

```bash
# Pair a git worktree with its own full-size Postgres branch
git worktree add ../wt-feat-billing -b feat-billing
npx pgai dblab branch create feat-billing --org "$ORG" --project "$PROJECT" --base-branch main

# Create a clone with 3 Postgres 18+ subclones and an initial Savepoint
PGAI_CLONE_DB_PASSWORD="$CLONE_PASS" npx pgai dblab clone create \
  --org "$ORG" --project "$PROJECT" --db-user tester --id wt-feat-billing --branch feat-billing \
  --subclones 3 --savepoint before-migration

# Rewind the clone to the Savepoint under the same DSN (all 3 subclones rewind together)
npx pgai dblab savepoint rewind wt-feat-billing --name before-migration --org "$ORG" --project "$PROJECT"
```

Savepoints and Postgres 18+ subclones are explained below.

DBLab gives each coding agent its own full-size Postgres clone in seconds. Clones share unchanged blocks on the same ZFS pool, so additional storage depends on writes, WAL, and retained snapshots. A table rewrite costs the size of that table and its indexes, plus the WAL it generates, in that clone only. An agent can run a risky `ALTER TABLE`, check lock modes and query plans on full-size data, Rewind its clone to a Savepoint, and iterate until the migration is safe.

<BlogFigure
  n={2}
  src="/assets/blog/20261211-dblab-5-v4-fig2-create-clone-cli.png"
  alt="DBLab 5 Create clone form beside the live CLI and Agent preview panel showing copy-ready npx pgai dblab clone create, subclone create, and clone status commands"
>

**Create clone with live CLI & Agent preview.** Every core DBLab 5 screen generates copy-ready `npx pgai dblab` commands as you edit the form. Copy the command to a terminal or pass it to an agent.

</BlogFigure>

## DBLab vs. Aurora branching

Aurora has offered fast storage cloning since 2017 and recently added Aurora PostgreSQL database branching in preview. The main differences:

- **Fixed cost for many clones:** In Aurora branching, every branch runs its own database instance (Serverless v2 scales an idle branch to zero, while each active branch consumes its own compute). With [DBLab Engine](/products/dblab_engine), all clones share one server's fixed compute and ZFS pool ([O(1) economics](/blog/20250721-dblab-engine-4-0-released)), and Postgres 18+ **subclones** share one Postgres instance too. That trades CPU and IOPS isolation for fixed cost across many parallel agents. Use `EXPLAIN` to compare plan shape (with matching `effective_cache_size` and planner settings), and run `EXPLAIN (ANALYZE, BUFFERS)` on a dedicated clone when measuring execution.
- **Works with managed and self-hosted Postgres:** DBLab runs against Amazon RDS, Aurora, Supabase, Google Cloud SQL, ClickHouse Managed Postgres, and self-hosted Postgres 14-19. You do not need to move to a proprietary storage engine to branch your database.
- **In-place reset and Rewind:** Reset a clone or Rewind it to a Savepoint in seconds. Host and port stay the same, which fits agent loops and CI jobs.
- **Open-source core:** DBLab Engine is Apache 2.0. Run it managed in DBLab Cloud or self-host it inside your own infrastructure.

For a deeper breakdown, see our [DBLab vs. Aurora cloning and branching comparison](/compare/dblab-vs-aurora-cloning).

## What is new in DBLab 5

DBLab 5 (beta) ships as one Go binary, `dblab-server`. What is new:

- **Savepoints and Rewind:** A Savepoint is a named ZFS snapshot of a clone taken on demand. It has no relation to SQL `SAVEPOINT`, and Rewind restores the clone snapshot rather than running `pg_rewind`. Take a Savepoint before a risky step, inspect schema and data changes, and Rewind the clone in place under the same host, port, and credentials (Postgres restarts, so clients reconnect).
- **Postgres 18+ subclones:** Create several databases inside one regular DBLab clone for parallel test workers or coding agents. Because they run inside one Postgres instance, 10 subclones use less RAM than 10 regular clones.
- **Continuous CDC with DDL capture:** Stream row changes over logical replication (`pgoutput`) and capture DDL via source event triggers (falling back to `catalog_diff` where managed providers restrict event triggers), with no additional C extension required.
- **In-flight masking policy:** One YAML masking policy covers both the initial copy and live CDC, masking configured columns in memory before writing to the DBLab target. For newly added unmapped columns, `auto_obfuscate` generates a rule by default, while optional `fail_closed` blocks snapshot promotion until reviewed.
- **Git-like `push` and `pull` with macOS support:** Pull a masked snapshot from a compatible ARM64 Linux DBLab server to an Apple Silicon Mac running Colima, run parallel `git worktree` clones locally, and push snapshots back when ready. Both servers must pass architecture, Postgres version, collation, and ZFS compatibility checks.
- **Built-in Joe and MCP:** Run `EXPLAIN (ANALYZE, BUFFERS)` passes and `CREATE INDEX` experiments through 18 DBLab and Joe MCP tools.
- **In-place major-version upgrades:** Upgrade a regular DBLab clone across up to 4 Postgres major versions in one step (for example, Postgres 14 to Postgres 18; Postgres 19 version detection is included in the beta, while shipped upgrade configs currently target up to Postgres 18). If an upgrade fails, DBLab restarts the original cluster when possible; otherwise it rebuilds the clone from its origin snapshot, discarding changes since clone creation. Rewind cannot cross a major-version upgrade. See the [clone upgrade guide](/docs/dblab-howtos/cloning/clone-upgrade).
- **New UI, API, and CLI:** One navigation bar across standalone CE and PostgresAI Console (DBLab `< 5.0` stays untouched), copy-ready Agent/CLI snippets beside every workflow, a 104-operation REST API ([API reference](/docs/reference-guides/database-lab-engine-api-reference)), and `dblab` / `npx pgai dblab` CLI ([CLI reference](/docs/reference-guides/dblab-client-cli-reference), [UI docs](/docs/database-lab/user-interface)).

<BlogFigure
  n={3}
  src="/assets/blog/20261211-dblab-5-v4-fig3-agent-savepoints.png"
  alt="DBLab 5 Connection panel showing Agent, psql, SSH tunnel, and JDBC tabs with a copy-ready coding agent prompt for savepoint create and rewind alongside CLI commands"
>

**One-click handoff to coding agents.** Copy a ready prompt for Claude Code, Cursor, Codex, or Antigravity with the clone DSN and `savepoint create` / `savepoint rewind` commands, or switch tabs for `psql`, SSH tunnel, and JDBC.

</BlogFigure>

## Regular DBLab clones vs. Postgres 18+ subclones

By design, a regular DBLab clone is a [copy-on-write (CoW)](https://en.wikipedia.org/wiki/Copy-on-write) ZFS clone of a full database snapshot paired with a dedicated, properly configured Postgres container. Because all clones share one server, they have O(1) compute economics: creating an extra clone costs no extra money.

Each regular clone still runs its own Postgres instance and uses some memory, starting with its `shared_buffers`. That `shared_buffers` allocation is configurable and we usually keep it small by design (planner choices rely on `effective_cache_size` rather than `shared_buffers`), but server RAM is still finite. The big upside of a regular clone is full isolation: you can take on-demand snapshots (Savepoints), Rewind, or run an in-place major-version upgrade per clone -- unlike subclones, where snapshots and Rewind apply to the whole parent clone.

Postgres 18 added `file_copy_method = clone`, which lets `CREATE DATABASE ... STRATEGY = FILE_COPY` clone file blocks instead of copying bytes (when OpenZFS block cloning is enabled). As Radim Marek explains in [How PostgreSQL branching works](https://boringsql.com/posts/how-postgresql-branching/), this feature alone cannot branch a live database because `CREATE DATABASE ... TEMPLATE` fails while any session is connected to the template database.

DBLab 5 combines both layers by letting you create **Postgres 18+ subclones** inside a regular DBLab clone from a locked template database (`ALLOW_CONNECTIONS = false`):

- **Regular DBLab clones:** Separate Postgres instances on one ZFS pool. Each clone has its own `shared_buffers`, WAL, Savepoints, Rewind, resets, and in-place major-version upgrades.
- **Postgres 18+ subclones:** Separate databases inside one regular clone. Running 1 regular clone with 10 subclones uses less RAM than 10 regular clones because they share one Postgres instance. You can reset an individual subclone on its own, while a parent clone Savepoint, Rewind, or reset applies to all subclones inside it together.

**Rule of thumb:**
- Use **separate regular DBLab clones** when different engineers work in parallel, when you need an in-place major-version upgrade, or when an agent needs independent Savepoints and Rewind.
- Use **subclones** for parallel workers or agents that need separate databases and lower RAM overhead while sharing one Postgres instance and its Savepoints.

<BlogFigure
  n={4}
  src="/assets/blog/20261211-dblab-5-v9-clones-vs-subclones.png"
  variants
  alt="Two-panel architecture diagram comparing regular DBLab clones (separate Postgres instances with dedicated shared_buffers, WAL, Savepoints, and major upgrades over a shared ZFS base snapshot) with Postgres 18+ subclones (databases db_1 to db_10 created inside one clone from a locked template database using FILE_COPY and OpenZFS block cloning)"
>

**Regular DBLab clones vs. Postgres 18+ subclones.** Each regular clone runs its own Postgres instance with its own `shared_buffers`, WAL, Savepoints, and Rewind. Subclones are separate databases (`db_1` through `db_10`) created inside one regular clone from a locked template database (`ALLOW_CONNECTIONS = false`). Individual subclones can reset independently, while parent clone Savepoints, Rewind, and resets apply to all subclones together.

</BlogFigure>

## Continuous CDC with in-flight masking

DBLab 5 runs the initial copy from an exported consistent snapshot (writing masked rows via `COPY`) and streams ongoing row changes over logical replication (`pgoutput`). Because `pgoutput` does not carry DDL, source event triggers emit logical messages (`pg_logical_emit_message`) and DBLab reconciles schema changes (falling back to `catalog_diff` where managed providers restrict event triggers), with no additional C extension required.

One YAML masking policy applies deterministic transforms (`format_preserving_email`, `redact`, `salted_hash`) in memory before writing configured columns to the DBLab target across both initial copy and live CDC. Check `provenance.masking_policy_sha` in `GET /cdc/status` for the active CDC policy. For newly added unmapped columns, `auto_obfuscate` generates a rule by default; optional `fail_closed` blocks snapshot promotion until reviewed. CDC updates the target database, while ZFS snapshots capture immutable point-in-time states for clones.

In DBLab 3 and 4, snapshot-time masking (`queryPreprocessing`) ran SQL on the restored copy. Raw rows reached the DBLab disk first, and in-place `UPDATE` statements could leave original values in old row versions and WAL. With logical CDC in DBLab 5, `dblab-server` masks configured columns in memory before writing to the target Postgres database, so the target database, its WAL, ZFS snapshots, and clones receive only masked values for those columns. The transform runs in `dblab-server` because `pgoutput` cannot change column values and managed Postgres does not allow custom logical decoding output plugins. If raw data must stay inside your production network, run self-hosted DBLab inside that VPC over TLS and verify masking coverage before exporting snapshots or clones (in DBLab Cloud, rows pass through PostgresAI-hosted server memory during ingest).

<BlogFigure
  n={5}
  src="/assets/blog/20261211-dblab-5-v9-cdc-masking.png"
  variants
  alt="Three-zone pipeline diagram comparing DBLab 3/4 disk preprocessing with DBLab 5 in-memory CDC masking: Source Postgres streams snapshot SELECT rows, pgoutput changes, and schema events into dblab-server for YAML row masking and new-column drift policy (auto_obfuscate or fail_closed promotion hold) before writing masked columns to the Target DB, immutable ZFS snapshots, and clones inside an optional self-hosted prod VPC boundary"
>

**Continuous CDC with in-flight masking.** Row data (initial copy and `pgoutput` DML) passes through YAML masking rules in `dblab-server` memory, while schema changes (event-trigger messages or `catalog_diff`) go through DDL reconciliation and the new-column policy (`auto_obfuscate` or `fail_closed` promotion hold). New ZFS snapshots capture immutable point-in-time states for regular clones.

</BlogFigure>

**Limits to keep in mind:**

- Masking works per configured column: unmapped existing columns, free text, or `jsonb` values pass through unless covered by rules (validate coverage before sharing clones).
- Deterministic transforms produce pseudonymized data: keep the salt out of git and keep access controls on clones.
- Applies to logical mode (physical mode copies data files as they are). An initial logical copy omits source bloat (though ongoing CDC can accumulate dead tuples over time), and transforms like `redact` change column value distributions.
- Adding a rule for an already-synced column requires a resync for new snapshots.

## DBLab Cloud (beta)

Until now, running DBLab meant provisioning your own VM, configuring ZFS pools, and managing snapshots yourself. **DBLab Cloud (beta)** removes that setup work so you can launch a managed Postgres branching server in minutes, starting at **$49/mo** plus **$0.15/GiB/mo** provisioned storage.

Every clone on a server shares one storage pool, so you pay for one base copy plus changed blocks. See all compute tiers and Enterprise / Dedicated options (VPC peering, PrivateLink, BYOC, self-hosted DBLab EE) at [/pricing#dblab-pricing](/pricing#dblab-pricing).

## Beta notes and upgrade path

DBLab Engine `v5.0.0-beta.0` and DBLab Cloud are in **public beta** today. Some experimental features, CLI flags, API endpoints, and UI labels may change before release candidates and final `v5.0.0`.

- **Upgrade from ZFS-based DBLab 4.2.2:** We tested upgrading ZFS-based DBLab `4.2.2` servers to DBLab 5 (LVM support is removed in v5). Back up your configuration and metadata before upgrading.
- **Masking validation:** Validate your masking policy with `POST /masking/validate` and verify masked output on a test clone before pointing a policy at regulated production data.
- **CDC footprint on the source:** CDC requires `wal_level = logical`, a publication, and a logical replication slot. The slot retains WAL while DBLab is down or behind, so set `max_slot_wal_keep_size` and monitor slot lag. Tables need a primary key or replica identity for `UPDATE` and `DELETE`.
- **OpenZFS for Postgres 18+ subclones:** DBLab requires OpenZFS `>= 2.2.4` and `feature@block_cloning` enabled or active on the pool. Check that `zfs_bclone_enabled=1` on Linux; if it is disabled, DBLab warns that subclones can fall back to full copies.
- **Cloud `push` and `pull`:** `push` and `pull` sync is not supported in DBLab Cloud yet.

## Try it today

1. Create your organization and launch a DBLab Cloud server at [console.postgres.ai/addorg](https://console.postgres.ai/addorg).
2. Run `npx pgai skills` to give your coding agent the Postgres skills and DBLab workflows.
3. Compare tiers and storage options at [/pricing#dblab-pricing](/pricing#dblab-pricing).

Send feedback and bug reports on the beta to [contact@postgres.ai](mailto:contact@postgres.ai).

[![pgTrue fact-check](https://pgtrue.postgres.ai/badge/01a276b0-3c5e-7324-9cb5-8ca400c1bba0/radar.svg?v=13)](https://pgtrue.postgres.ai/shared/brief/01a276b0-3c5e-7324-9cb5-8ca400c1bba0)

</div>
