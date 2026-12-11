---
title: "PostgresAI Monitoring v4: Parquet, DuckDB SQL, and agent-native Postgres observability"
date: 2026-12-08 14:00:00
slug: 20261208-monitoring-v4
authors: [denis]
description: "Rebuilt around one Rust binary (pgai-mon), Parquet in S3, and embedded DuckDB SQL for native Console v4 dashboards, 19-tool MCP, and parallel Postgres experiments."
image: /assets/blog/20261208-monitoring-v4-og.png
hide_cover_image: true
tags: [Postgres insights, monitoring, observability, AI agents, wait events, open source]
---

import Head from '@docusaurus/Head'
import { BlogFigure } from '@site/src/components/BlogFigure'

<Head>
  <meta property="og:image:width" content="1200" />
  <meta property="og:image:height" content="630" />
  <meta property="og:image:alt" content="PostgresAI Monitoring v4: single Rust binary (pgai-mon), Parquet in S3, embedded DuckDB SQL, native Console v4 dashboards, CLI, and 19-tool MCP." />
</Head>

<div className="pgai-longread">

<div className="pgai-hero">
<p className="pgai-hero-deck">Postgres monitoring should not stop at graphs. It should install itself, understand what it sees, and tell you, or your coding agent, what to do next.</p>
</div>

<p className="pgai-lede">Today is Day 2 of <a href="/launch-week">PostgresAI Launch Week 2</a>. Yesterday we open-sourced our <a href="/blog/20261207-postgres-agent-skills">PostgreSQL 17-19 agent skills</a> (<code>npx pgai skills</code>) and <a href="/blog/20261207-pg-ash-2-0">pg_ash 2.0</a> for pure-SQL Active Session History. Today we are releasing <strong>PostgresAI Monitoring v4</strong> in public beta, our fourth-generation observability engine, rebuilt around one Rust binary, Parquet in S3, and embedded DuckDB SQL, tailored for agentic workflows and parallel database experiments.</p>

<BlogFigure
  n={1}
  src="/assets/blog/20261208-monitoring-v4-fig1-console.png"
  alt="PostgresAI Console v4 native Active Session History dashboard showing a Lock storm peaking at Total AAS 51 (Lock 45, CPU* 6) with flush stacked wait-event bars, hover tooltip showing Window p95 28.5 and p99 46.5, Total AAS and per-wait-event Mean/p50/p95/p99/Max legend table, and the top-right Work with AI button"
>

**PostgresAI Console v4 native dashboard.** Live Active Session History (ASH) on an 8-vCPU Supabase Postgres instance showing a `Lock` storm peaking at `Total AAS` 51 (`Lock` 45, `CPU*` 6), with hover `Window p95 28.5 · p99 46.5`, per-wait-event `Mean | p50 | p95 | p99 | Max` legend table, per-chart `>_` handoff, and the top-right `>_ Work with AI` button.

</BlogFigure>

Start a **14-day free trial** (no credit card required) at [console.postgres.ai/addorg](https://console.postgres.ai/addorg), or run `npx pgai skills` to set up monitoring with your AI coding agent.

</div>

<!--truncate-->

<div className="pgai-longread">

## Four generations of PostgresAI monitoring

We did not jump to Rust, Parquet, and DuckDB because they are trendy. We earned this architecture across four distinct generations of running production Postgres monitoring for real teams:

- **Generation 1 (`pgwatch` + InfluxDB):** We started with Cybertec's open-source `pgwatch` and built our own opinionated Postgres dashboards on top of InfluxDB. It let us collect deep Postgres internals quickly and prove what metrics actually matter during incidents.
- **Generation 2 (TimescaleDB):** We moved storage to TimescaleDB, and it was great. Querying time-series metrics in SQL felt natural for Postgres engineers, and operational visibility improved right away.
- **Generation 3 (PromQL + VictoriaMetrics + Grafana):** As we took on larger enterprise clusters, we moved to PromQL, VictoriaMetrics, and Grafana. VictoriaMetrics was fast and rock-solid, and Grafana gave engineers rich dashboards. For a long time, Gen 3 did a great job serving our clients, powering our RCAs, and driving automated health analysis.

Then two things changed how we, and our users, work with Postgres.

First, in recent months we ran **millions of automated Postgres experiments** internally to study performance cliffs, lock storms, index behavior, and upgrade regressions. Second, **AI coding agents** became daily participants in database engineering. Gen 3 hit three walls that no amount of PromQL tuning could fix:

1. **Per-host operational weight:** Spinning up a full TSDB and Grafana stack for every short-lived staging, preview, or experiment cluster was slow and expensive.
2. **PromQL fights coding agents:** Asking an agent to correlate a slow `queryid`, wait-event spikes, lock-blocker chains, and host CPU across PromQL expressions is brittle. Every agent already speaks SQL fluently.
3. **History died with temporary clusters:** When a benchmark cluster or preview environment shut down, its telemetry vanished or stayed trapped inside a running TSDB box.

So we built **Generation 4**.

<BlogFigure
  n={2}
  src="/assets/blog/20261208-monitoring-v4-fig2-architecture.png"
  darkSrc="/assets/blog/20261208-monitoring-v4-fig2-architecture-dark.png"
  alt="PostgresAI Monitoring v4 system architecture: Gen 1-3 evolution to Gen 4 single Rust binary (pgai-mon) with CRC32 WAL, day-partitioned Parquet and 1h/1d rollups in S3, sandboxed read-only DuckDB SQL worker, outbound instance-jobs relay, and Console v4, 19-tool MCP, CLI, and Grafana surfaces"
>

**From Gen 1-3 to Gen 4.** Replacing the multi-container TSDB stack with one Rust binary (`pgai-mon`), Parquet files in S3, and a sandboxed embedded DuckDB worker cuts storage and compute overhead sharply while giving humans and agents one SQL surface.

</BlogFigure>

## Inside Monitoring v4: one Rust binary, Parquet in S3, embedded DuckDB

Monitoring v4 replaces the old collector and TSDB stack with **`pgai-mon`**, a single lightweight Rust binary.

- **Columnar Parquet storage with rollups:** `pgai-mon` collects Postgres system views and cloud host metrics, writes WAL segments, and compacts closed UTC days into day-partitioned Parquet files with 1-hour and 1-day rollups. Files live on local disk by default, or in S3 object storage (`PGAI_MON_STORE=s3://...`) so archives outlive both the target database and the monitoring host.
- **Embedded DuckDB in an isolated worker:** Every ad-hoc query runs inside a read-only SQL worker with strict memory caps and timeouts. Neither an engineer nor an AI agent can disrupt metric collection or execute arbitrary SQL against your production Postgres tables.
- **Metadata-only, least-privileged collection:** Monitoring connects through a dedicated read-only `postgres_ai_mon` role (`pg_monitor`). It collects system view counters, wait events, object definitions, and normalized query texts with `$1`, `$2` placeholders, never your application table rows.

## The most complete Postgres monitoring and DB health methodology

Good Postgres monitoring is not just raw counters. Built on PostgresAI's performance analysis methodology, Monitoring v4 collects all core Postgres metrics and the derivatives that actually explain regressions:

- **Query workload (`pg_stat_statements`):** All 16 columns (execution, planning, shared/temp buffers, WAL) plus normalized `query_text_names`, surfaced as per-second rates (`dM/dt`), per-call averages (`dM/dc`), and workload share (`%M`).
- **Active Session History (ASH) and AAS for SLOs:** Continuous wait-event sampling grouped by `wait_event_type`, `wait_event`, and `query_id`. Average Active Sessions (AAS) gives you a single golden signal: compare AAS against host vCPUs to tell headroom from CPU saturation or lock contention in seconds, and track p50/p95/peak AAS as a solid basis for database SLOs.
- **Honest `CPU*` labels:** When `pg_stat_activity` reports `wait_event IS NULL`, Postgres is either burning CPU or sitting in an uninstrumented wait (see [gaps.wait.events](https://gaps.wait.events/)). We label it `CPU*` (never plain `CPU`) and pair it with `host_*` CPU metrics so neither you nor your agent draws the wrong conclusion.
- **Locks, autovacuum, bloat, and wraparound:** Lock-wait chains (`blocker_query_id`, `blocked_query_id`, blocker transaction age), long transactions, `idle in transaction`, autovacuum workers and queue, `xmin` horizon holders that block cleanup, table and index bloat estimates, and unused, redundant, or invalid indexes.
- **Full Postgres 14-19 support from day one:** Including Postgres 19's new `pg_stat_lock` (`fastpath_exceeded`, `waits`), `pg_stat_statements` 1.13 (`generic_plan_calls`, `custom_plan_calls`), `pg_stat_wal` (`wal_fpi_bytes`), `pg_stat_autovacuum_scores`, `pg_stat_recovery`, and `pg_stat_progress_repack`.

## More than dashboards: insights, Issues, and `>_ Work with AI`

In our own end-to-end validation runs, dashboard data arrives within minutes and the first automated health findings appear without manual analysis. Instead of dropping you into a wall of graphs, PostgresAI Console combines:

- **Native Console v4 dashboards:** Zoom, `Previous range` comparison, single-`queryid` drill-down, and ASH timelines directly inside [console.postgres.ai](https://console.postgres.ai/) with no separate Grafana logins to manage. (The Apache 2.0 self-hosted core still ships with Grafana.)
- **Health Matrix, prioritized Issues, and weekly health reports:** Automated health checks open ranked Issues with evidence and recommended next steps, plus weekly health and performance overviews delivered to email or Slack.
- **Forecasting built on millions of experiments:** Using what we learned across millions of automated Postgres experiments in recent months, Monitoring v4 lays the groundwork for forecasting upcoming capacity and performance bottlenecks before they page you. (We are releasing our forecasting tool separately tomorrow; stay tuned for Day 3.)
- **One-click handoff to AI agents:** When you inspect a dashboard manually, every dashboard has a **`>_ Work with AI`** button and every chart has a **`>_`** icon in the top-right corner. Click it to hand that exact chart, time window, and underlying SQL straight to your coding agent.

## The agentic loop: CLI, 19-tool MCP, and `npx pgai mon sql`

Connect Claude Code, Codex, Cursor, OpenCode, or Antigravity in minutes:

```bash
npx pgai skills       # install PG 17-19 + postgresai skills
npx pgai auth login   # sign in once
npx pgai mcp install  # register the 19-tool MCP server
```

When latency spikes overnight and recovers before anyone opens `psql`, your agent runs a clean read-only loop without touching production data:

1. **Check open findings:** `npx pgai issues list` surfaces active health Issues (bloat, unused indexes, autovacuum lag, `xmin` holds).
2. **Pull a compact dashboard digest:** `npx pgai mon dashboard "<console-url>"` returns baseline p50, peak timestamps, top series, and the exact filled SQL behind each panel.
3. **Drill into raw Parquet telemetry:** `npx pgai mon sql` queries wait events, lock chains, and `query_text_names` directly in SQL.

For example, to list the top 5 wait events and the top 5 ranked `query_id`s per event over the last hour (excluding background server processes):

```bash
npx pgai mon sql --project my-prod "
  with by_query as (
    select
      concat_ws(':', nullif(labels['wait_event_type'], 'CPU*'),
                labels['wait_event']) as wait_event,
      labels['query_id'] as query_id,
      sum(value)::int as samples
    from pgai_samples('pgwatch_wait_events_total',
      [['datname', '!=', 'server_process'], ['datname', '!=', '']],
      epoch_ms(now() - interval 1 hour), epoch_ms(now()))
    where not stale and isfinite(value)
    group by all
  )
  select
    wait_event,
    sum(samples)::int as samples,
    array_to_string(
      list(query_id order by samples desc, query_id)
        filter (where try_cast(query_id as bigint) is not null and query_id <> '0')[:5],
      ', '
    ) as top_queryids
  from by_query
  group by 1 order by 2 desc limit 5
"
```

```text
wait_event          samples  top_queryids
------------------  -------  -----------------------------
Lock:transactionid      171  -7514152763537218973, ...
LWLock:LockManager       38  482910447182930112, ...
CPU*                     31  881203419901283741, ...
IO:DataFileRead          14  -370359998942231564
Client:ClientRead         8  881203419901283741
```

From there, the agent joins `query_text_names` on `queryid` to inspect the blocking SQL, checks `pg_stat_statements` deltas, and drafts a migration or query fix grounded in our [Postgres 17-19 skills](/blog/20261207-postgres-agent-skills). See the full view catalog and agent cookbook in the [`pgai mon sql` reference](/docs/monitoring/sql-reference).

## Built for production fleets and parallel experiments

Because Monitoring v4 cuts storage and compute overhead so sharply, you do not have to limit observability to a single production primary. Every managed plan now covers both production and concurrent non-production clusters (staging, preview environments, and temporary experiment clusters) with zero extra per-host surprise bills:

- **Production clusters:** Full dashboards, automated health checks, prioritized Issues, smart alerts, and weekly health reports.
- **Non-production and experiment clusters:** Full metrics and dashboards with zero alert noise. On S3-backed shared plans, when you tear down a temporary experiment cluster, it stops counting toward your active allowance while its S3 Parquet archive stays queryable through the Console UI, CLI, and MCP for your plan's full retention window.

<BlogFigure
  n={3}
  src="/assets/blog/20261208-monitoring-v4-fig3-lifecycle-v2.svg"
  darkSrc="/assets/blog/20261208-monitoring-v4-fig3-lifecycle-v2-dark.svg"
  alt="Lifecycle: a production cluster and concurrent non-production and experiment clusters (+2 Starter, +5 Growth, +20 Scale, zero alert noise) write to a persistent S3 Parquet archive (14 days, 3 months, 13 months). A torn-down cluster's archive stays queryable via UI, CLI and MCP as if still alive."
>

**Production + parallel experiments on one architecture.** Spin up temporary clusters to test risky migrations or index changes, tear them down when done, and compare their archived telemetry side by side later.

</BlogFigure>

## Plans, open-source core, and 14-day free trials

The Monitoring v4 collector (`pgai-mon`), CLI, 19-tool MCP server, and Postgres 17-19 skills are **Apache 2.0 open source** at [github.com/postgres-ai/postgresai](https://github.com/postgres-ai/postgresai) (with Grafana dashboards included for self-hosting).

On the managed PostgresAI platform ([console.postgres.ai](https://console.postgres.ai/)), plans differ by retention, replica capacity, non-production allowance, forecasting, and human expert escalation, not by hiding core Postgres metrics:

<div className="pgai-table">

| Plan | Price | Retention | Concurrent non-prod clusters | Highlights |
| --- | ---: | --- | ---: | --- |
| **Starter** | `$16/mo` | 14 days | Up to 2 | Primary only, native Console dashboards, automated health checks, CLI/MCP, 14-day free trial (no card on first plan) |
| **Growth** | `$128/mo` | 90 days | Up to 5 | Primary only, 90-day retention, native Console dashboards, automated health checks, [Walls and cliffs](/docs/monitoring/cliffs-and-walls) forecasting, CLI/MCP, 14-day free trial (no card on first plan) |
| **Scale** | `$512/mo` | 13 months | Up to 20 | Primary + up to 5 replicas, dedicated monitoring host, PrivateLink, Grafana, [Walls and cliffs](/docs/monitoring/cliffs-and-walls) forecasting, 2 human expert escalations/month, 14-day trial (first plan) |

</div>

See [postgres.ai/pricing](/pricing) for full plan details and Enterprise options.

## Get started today

Monitoring v4 is available today in **public beta** (shipping as `4.0.0-pre*` on npm while we finalize the 4.0 GA cut):

1. **With your AI coding agent:** Run `npx pgai skills` and ask your agent to set up PostgresAI Monitoring for your Postgres database (works with RDS, Aurora, Supabase, Neon, Cloud SQL, Azure, and self-managed PG 14-19).
2. **In PostgresAI Console:** Create an organization at [console.postgres.ai/addorg](https://console.postgres.ai/addorg) and start a **14-day free trial** on Starter or Growth with no credit card required.
3. **Still running Gen 3?** Legacy Gen 3 deployments remain supported on the `GEN3_STABLE` branch while `main` moves forward on Monitoring v4.

Launch Week 2 continues all week at [postgres.ai/launch-week](/launch-week). Tomorrow we unveil our next release!

</div>
