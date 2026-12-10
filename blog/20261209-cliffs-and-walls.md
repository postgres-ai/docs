---
title: "Cliffs & Walls: see Postgres hard limits and performance cliffs before production hits them"
date: 2026-12-09 14:00:00
slug: 20261209-cliffs-and-walls
authors: [nik, denis, tanya]
description: "PostgresAI Console now tracks 25 version-aware PostgreSQL 14-19 hard walls and performance cliffs with forecast cones, a Buy runway simulator, and a PG 18/19 upgrade simulator."
image: /assets/blog/20261209-cliffs-and-walls-og.png
hide_cover_image: true
tags: [Postgres insights, monitoring, forecasting, performance, internals, wait events]
---

import Head from '@docusaurus/Head'
import { BlogFigure } from '@site/src/components/BlogFigure'

<Head>
  <meta property="og:image:width" content="1200" />
  <meta property="og:image:height" content="630" />
  <meta property="og:image:alt" content="Cliffs & Walls: PostgresAI Launch Week 2 Day 3 card showing a linear-from-zero storage forecast cone, hard wall at 64 TiB, and +51d Buy runway shift across 25 PostgreSQL 14-19 checks." />
</Head>

<div className="pgai-longread">

<div className="pgai-hero">
<p className="pgai-hero-deck">Threshold alerts page you after an outage begins. Cliffs &amp; Walls forecasts deterministic Postgres limits months ahead and flags armed performance cliffs before production traffic trips them.</p>
</div>

<p className="pgai-lede">Today is Day 3 of <a href="/launch-week">PostgresAI Launch Week 2</a>. On Day 1 we open-sourced our <a href="/blog/20261207-postgres-agent-skills">PostgreSQL 17-19 agent skills</a> and <a href="/blog/20261207-pg-ash-2-0">pg_ash 2.0</a>. Yesterday we shipped <a href="/blog/20261208-monitoring-v4">Monitoring v4</a>. Today we are launching <strong>Cliffs &amp; Walls</strong> in PostgresAI Console: continuous forecasting and precursor detection across <strong>25 PostgreSQL 14-19 failure modes</strong> (11 hard walls and 14 performance cliffs).</p>

<BlogFigure
  n={1}
  src="/assets/blog/20261209-cliffs-and-walls-fig1-overview.png"
  darkSrc="/assets/blog/20261209-cliffs-and-walls-fig1-overview-dark.png"
  alt="PostgresAI Console Walls and cliffs overview rendered with sample AWS RDS PG 17.6 data, showing projected timelines across 30-90 days, 90-180 days, and 180d-1 year buckets, condition-triggered cliffs, reclaimable storage runway (+51d), and the Simulate PG 18 / PG 19 switcher"
>

**Walls and cliffs overview (sample data).** One view combines projected hard limits (with p50 median and p10-p90 uncertainty bands), condition-triggered performance cliffs, reclaimable storage runway (`+51d`), and a one-click PG 18 / PG 19 upgrade simulator.

</BlogFigure>

Cliffs & Walls is available on **Growth** (`$128/mo`, 90-day retention) and **Scale** (`$512/mo`, 13-month retention) plans (Starter at `$16/mo` keeps 14-day retention and excludes forecasting). Start a **14-day free trial on your first plan (no credit card required on Growth)** at [console.postgres.ai/addorg](https://console.postgres.ai/addorg), or run `npx pgai skills` to connect your AI coding agent.

</div>

<!--truncate-->

<div className="pgai-longread">

## Walls vs. Cliffs: why static alerts miss both

Most Postgres incidents follow two distinct failure shapes, and generic threshold alerts ("disk > 80%", "CPU > 80%") miss both:

- **A Wall saturates a hard ceiling, and TPS drops straight to 0 (hard outage).** Examples include cloud disk limits, 4-byte `int4` primary keys (`2,147,483,647`), `max_connections`, and transaction ID (XID) wraparound (`~2.144B` age). Throughput looks normal right up to the ceiling; once the resource hits 100%, Postgres refuses new writes or connections. Because resource growth leaves a measurable trail, we can fit a trend and project a crossing window (median p50 with an 80% p10-p90 cone) weeks or months ahead.

<BlogFigure
  src="/assets/blog/20261209-cliffs-and-walls-concept-wall.png"
  darkSrc="/assets/blog/20261209-cliffs-and-walls-concept-wall-dark.png"
  alt="Hard Wall: resource utilization climbs toward MAX with a forecast cone while throughput stays normal until the exact crossing point, where TPS drops abruptly to 0"
>

**Hard Wall.** Resource climbs steadily toward a hard ceiling; TPS stays normal right up to the forecasted hit, then drops straight to 0.

</BlogFigure>

- **A Performance Cliff saturates an internal fast-path or cache, forcing Postgres into a slower fallback mode.** The database keeps running, so static alerts stay green, but throughput degrades -- faster or slower depending on the bottleneck, settling at a painful non-zero floor or cascading all the way to 0 under load. On PG 14-17, a hot table with **16+ indexes (17+ table and index locks)** overflows the 16 per-backend fast-path lock slots into `LWLock:LockManager`. Inside a long transaction, 65 nested `SAVEPOINT` statements overflow the 64-slot `PGPROC` cache into `LWLock:SubtransSLRU`.

<BlogFigure
  src="/assets/blog/20261209-cliffs-and-walls-concept-cliff.png"
  darkSrc="/assets/blog/20261209-cliffs-and-walls-concept-cliff-dark.png"
  alt="Performance Cliff: an internal fast-path or cache overflows into a slower fallback mode while static alerts stay green, causing TPS to degrade to a lower non-zero plateau or collapse to near 0"
>

**Performance Cliff.** An internal boundary overflows into a slower fallback mode; Postgres keeps running, but TPS degrades to a lower non-zero plateau or collapses toward 0 under heavier load.

</BlogFigure>

Traditional APMs and cloud dashboards do not know PostgreSQL version-specific internals -- such as 16 vs. 64 vs. 128 fast-path lock slots across PG 17, 18, and 19, the 64-subtransaction `PGPROC` cache, or 64-bit `MultiXactOffset` in PG 19. Combining version-aware internals, robust forecasting, interactive **Buy runway** and **PG 18/19 upgrade simulation**, and direct AI agent handoff (`>_ Work with AI`) turns raw telemetry into an early-warning system built specifically for Postgres.

Cliffs & Walls models cliffs in two honest modes:

- **Condition-triggered (precursor-only) cliffs:** When compound preconditions align under load (like `C3` in Figure 5), Console flags the exact triggers right away and refuses to invent a calendar date.
- **Wait-event and saturation runway cliffs (`Class B`):** Once 21+ days of Active Session History (ASH) wait data shows a sustained climb toward your vCPU count (like `C1` in Figure 4), Console plots an AAS-vs-vCPUs runway cone. It does the same for capacity-crossing cliffs such as `C4` when a UUIDv4 index working set grows toward RAM.

## How the forecast math works (and when dates appear)

Production telemetry is noisy, seasonal, and full of step drops after maintenance, so naive linear regression breaks fast. For cumulative walls, we fit a **Theil-Sen median slope** paired with **Random-Walk-with-Drift 80% prediction intervals**. For cyclic peaks, we apply **Bartlett AR(1) variance inflation** over a **weekly peak envelope** so weekend troughs do not hide Monday spikes. Two-sided changepoint detection resets the baseline after step drops (such as `VACUUM FREEZE`, `DROP`, or `pg_repack`) and applies BIC-gated slope shifts when traffic genuinely accelerates.

We never invent a forecast date from two days of noisy data. Each check unlocks as soon as its minimum history window is present:

- **Day 1 (instant):** Structural and compound cliff checks (`W8`, `W10`, `C1`, `C3`, `C5-C7`, `C11`, `C13-C14`) plus current utilizations.
- **6 hours / 24 hours (fast-burn hourly):** WAL and replication-slot disk (`W9` at 6 hours) and XID / MultiXact wraparound (`W4`, `W5` at 24 hours).
- **14 days:** Slow monotonic walls (`W1`, `W2`, `W3`, `W11`) and `C4` UUIDv4 index working set.
- **21 days (weekly seasonality at 28 days+):** Peak-envelope cones for cyclic limits (`W6` `max_connections`, `C8` disk IOPS, and wait-event AAS cliffs).

## What we cover today: 25 checks across Postgres 14-19

Every check in the catalog is version-aware across PostgreSQL 14 through 19 and platform-aware across AWS RDS, Aurora, Supabase, Google Cloud SQL, Azure Flexible (64 TiB on SSD v2), and self-hosted clusters. Today we track **11 hard walls** and **14 performance cliffs**:

<div className="pgai-table">

| 11 Hard Walls | 14 Performance Cliffs |
| --- | --- |
| `W1` Total storage ceiling (cloud or host disk) | `C1` `LWLock:LockManager` fast-path overflow (16+ indexes / 17+ locks on PG 14-17) |
| `W2` Single relation 32 TiB limit | `C2` `work_mem` temp file spilling |
| `W3` `int4` PK and sequence exhaustion (`2^31 - 1`) | `C3` `LWLock:SubtransSLRU` & >64 subtransaction overflow |
| `W4` Transaction ID (XID) wraparound (`~2.144B`) | `C4` Random-key UUIDv4 index outgrowing RAM |
| `W5` MultiXact members & offset exhaustion (member/offset exhaustion fixed in PG 19; 32-bit MultiXactId still wraps) | `C5` `LISTEN/NOTIFY` global commit lock & queue |
| `W6` Connection ceiling (`max_connections`) | `C6` `LWLock:SInvalWrite/Read` 4,096-message queue wrap |
| `W7` Heavyweight lock table capacity | `C7` MultiXact SLRU contention (FKs & row locks) |
| `W8` Global 32-bit OID & system catalog churn | `C8` Disk IOPS & throughput saturation |
| `W9` WAL & replication slot disk exhaustion | `C9` Single-threaded replica WAL apply & large `DROP` stalls |
| `W10` 1,600-column table limit (including dropped columns) | `C10` Autovacuum worker & throughput saturation |
| `W11` Per-relation TOAST OID exhaustion (`2^32` `chunk_id` OIDs / TOAST values) | `C11` `lock_timeout == deadlock_timeout` DDL pileups |
| | `C12` Buffer eviction & `work_mem` OOM |
| | `C13` `WALInsert` lock & checkpoint storms |
| | `C14` Invalid indexes blocking HOT updates |

</div>

Below are two wall examples and two cliff examples rendered from the live Console UI with realistic sample data.

## Wall example 1: Total storage ceiling (`W1_total_storage`) + Buy runway

Cloud Postgres volumes have hard upper bounds (64 TiB on AWS RDS, Google Cloud SQL, and Azure Flexible SSD v2; 60 TiB on Supabase). When storage hits that ceiling, Postgres stops accepting writes and can crash or switch to read-only mode.

<BlogFigure
  n={2}
  src="/assets/blog/20261209-cliffs-and-walls-fig2-wall-storage.png"
  darkSrc="/assets/blog/20261209-cliffs-and-walls-fig2-wall-storage-dark.png"
  alt="W1_total_storage detail view (sample data) showing a 64.0 TiB AWS RDS hard wall shifted from ~115d (Apr 3) to ~167d (May 25) via the checked Buy runway simulator (+52d, 7.1 TiB freed), linear Y-axis from 0 in binary IEC TiB, and Work with AI button"
>

**Wall example 1 -- `W1_total_storage` (sample data).** The baseline forecast projects a 64.0 TiB ceiling hit around Apr 3, 2027 (`~115d`). With all five **Buy runway simulator** actions checked on the right (`7.1 TiB` freed across bloat and unused, redundant, and invalid indexes), the green **With cleanup** cone shifts the projected hit by `+52d` to May 25, 2027 (`~167d`).

</BlogFigure>

Instead of only telling you "disk is at 75%", PostgresAI pairs the forecast cone with a **Buy runway simulator** backed by live bloat and index diagnostics. You can toggle each cleanup action (repacking `4.0 TiB` of table bloat for `+29d`, dropping `1.5 TiB` of unused indexes for `+11d`, running `REINDEX CONCURRENTLY` for `+8d`) and send the exact plan to your coding agent via **`>_ Work with AI`**.

## Wall example 2: Connection ceiling (`W6_max_connections`)

Ordinary application roles do not get all of `max_connections`: on PG 16+, they are capped at `max_connections - reserved_connections - superuser_reserved_connections`. Once that usable ceiling fills, every new application request fails with `too many clients already`.

<BlogFigure
  n={3}
  src="/assets/blog/20261209-cliffs-and-walls-fig3-wall-connections.png"
  darkSrc="/assets/blog/20261209-cliffs-and-walls-fig3-wall-connections-dark.png"
  alt="W6_max_connections detail view (sample data) showing daily peak connections trending toward a 487 usable connection hard wall in ~90d (83-97d), action threshold arriving in ~1.4d (2026-12-10), weekly peak envelope adjustment, and PgBouncer mitigation steps"
>

**Wall example 2 -- `W6_max_connections` (sample data).** Daily peak connections (weekly peak envelope adjusted) project hitting the 487-connection usable ceiling around Mar 9 (`~90d`, 83-97d range), with the action threshold (`390`) arriving in `~1.4 days` (`2026-12-10`).

</BlogFigure>

Raising `max_connections` blindly trades a connection wall for context-switch overhead and memory pressure. The mitigation panel points straight to PgBouncer transaction pooling and `idle_in_transaction_session_timeout` so you reclaim leaked sessions before the wall hits.

## Cliff example 1: `LWLock:LockManager` fast-path overflow (`C1_lockmanager_fastpath`)

Every `SELECT` briefly locks the table and all of its indexes. On PG 14 through 17, each backend has a hardcoded limit of **16 fast-path lock slots**. Once a hot table reaches **16+ indexes (17+ table and index locks)** -- or a prepared statement locks many partitions -- queries spill into the shared heavyweight lock table and contend on `LWLock:LockManager`.

<BlogFigure
  n={4}
  src="/assets/blog/20261209-cliffs-and-walls-fig4-cliff-lockmanager.png"
  darkSrc="/assets/blog/20261209-cliffs-and-walls-fig4-cliff-lockmanager-dark.png"
  alt="C1_lockmanager_fastpath detail view (sample data) showing At risk badge, PG 17 16+ indexes (17+ relation locks) fast-path overflow explanation, wait-event peak AAS forecast cone trending toward the 16 vCPU cliff threshold, and PG 18 upgrade mitigation"
>

**Cliff example 1 -- `C1_lockmanager_fastpath` (sample data).** On PG 17.6, tables with 16+ indexes (17+ relation locks) arm this cliff. Because 44 days of ASH history shows wait-event peak AAS climbing steadily, Console plots a `Class B` runway cone toward the 16-vCPU cliff threshold (with the 8.0 AAS action threshold in `~60d`).

</BlogFigure>

Two clean fixes resolve this cliff: drop unused and redundant indexes on high-QPS tables, or upgrade. **PostgreSQL 18** expands fast-path capacity from 16 to 64 slots by default, organized as **4 OID-hashed 16-slot groups** (so hash collisions can still spill below 64 if you hit an unlucky bucket). **PostgreSQL 19** raises the default `max_locks_per_transaction` to `128` and adds `pg_stat_lock.fastpath_exceeded` so you can observe spills directly. Clicking **Simulate PG 18** or **Simulate PG 19** on the overview shows how an upgrade changes your risk profile.

## Cliff example 2: `LWLock:SubtransSLRU` & >64 subtransaction overflow (`C3_subtrans_slru`)

Some cliffs do not creep up on a calendar -- they trip the moment two or three preconditions align under load. When a transaction opens more than 64 nested `SAVEPOINT` statements (common in ORM nested transactions or PL/pgSQL `EXCEPTION` blocks inside loops) while a long-running transaction pins the snapshot horizon, backends overflow the 64-slot `PGPROC` cache and stall on `LWLock:SubtransSLRU`.

<BlogFigure
  n={5}
  src="/assets/blog/20261209-cliffs-and-walls-fig5-cliff-subtrans.png"
  darkSrc="/assets/blog/20261209-cliffs-and-walls-fig5-cliff-subtrans-dark.png"
  alt="C3_subtrans_slru detail view (live PG 16.8 incident fixture) showing Active badge, Condition-triggered threshold panel explaining no fake calendar date, exact compound preconditions (5 backends overflowed >64 subxids, 1450s longest active transaction, 74.2% Subtrans SLRU hit ratio), and PG17+ SLRU banks and configurable subtransaction_buffers mitigation"
>

**Cliff example 2 -- `C3_subtrans_slru` (live PG 16.8 incident fixture).** In this PG 16.8 incident capture, compound preconditions trip without an AAS calendar forecast, so Console refuses to draw a fake date chart. Instead, it flags the exact preconditions firing now (`5` overflowed backends, `1450s` horizon-pinning transaction, `74.2%` SLRU hit ratio) along with concrete mitigation steps, including upgrading to PG 17+ for SLRU banks and configurable `subtransaction_buffers`.

</BlogFigure>

## Where this is going: 10x more walls and cliffs from AI-driven research

These **25 walls and cliffs** are our starting baseline. Over the past few months we have been running continuous AI-driven benchmark experiments across PostgreSQL 17, 18, and 19 internals -- probing lock paths, SLRU caches, planner regressions, vacuum behavior, and cloud storage limits.

We are using that pipeline to expand this catalog **10x**, turning reproducible failure modes directly into version-aware Console checks, CLI commands, and agent skills. Next in line from our own PG 17-19 benchmark work:

- **PostgreSQL 19 `pg_stat_lock.fastpath_exceeded` and `REPACK (CONCURRENTLY)` ceilings:** Direct fast-path spill telemetry plus lock-queue and disk-headroom guardrails for native online repack.
- **Execution-6 prepared-statement partition lock storms:** Detecting partitioned tables where switching to a generic plan on the 6th execution suddenly locks every partition and triggers `LWLock:LockManager`.
- **Autovacuum score regressions:** Catching tables whose vacuum priority drifts behind insert/update churn before dead tuples and XID age snowball.

## Get started today

Cliffs & Walls is live today in PostgresAI Console on **Growth** (`$128/mo`, 90-day retention) and **Scale** (`$512/mo`, 13-month retention) plans (Starter at `$16/mo` keeps 14-day retention and excludes forecasting):

1. **Start a 14-day free trial on your first plan (no credit card required on Growth):** Create an organization at [console.postgres.ai/addorg](https://console.postgres.ai/addorg) and connect your Postgres 14-19 cluster (AWS RDS, Aurora, Supabase, Google Cloud SQL, Azure Flexible, or self-hosted).
2. **Use with your AI coding agent:** Run `npx pgai skills` to install our open-source Postgres 17-19 skills and hand any Wall or Cliff straight to Antigravity, Claude Code, Codex, Cursor, or OpenCode using `>_ Work with AI`.

Follow the rest of Launch Week 2 at [postgres.ai/launch-week](/launch-week).

</div>
