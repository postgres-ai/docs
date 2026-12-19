---
title: "Postgres agent skills: free guardrails for coding agents"
date: 2026-12-07 14:00:00
slug: 20261207-postgres-agent-skills
authors: [nik, denis, tanya]
description: "Six open-source Apache-2.0 skills designed for the three latest Postgres major versions, verified against live Postgres servers and blind-judged head-to-head."
image: /img/blog/20261207-postgres-agent-skills/og-card-v3.png
hide_cover_image: true
hide_agent_cta: true
tags: [Postgres insights, AI, AI agents, PostgreSQL 17, PostgreSQL 18, PostgreSQL 19, benchmarks, open source]
---

import Head from '@docusaurus/Head'
import { BlogFigure } from '@site/src/components/BlogFigure'

<Head>
  <meta property="og:image:width" content="1200" />
  <meta property="og:image:height" content="630" />
  <meta property="og:image:alt" content="Postgres agent skills for PG 17, 18, and 19: 94.0% #1 of 13 arms (5x mean), 361/361 live PG checks, 6 Apache-2.0 skills via npx pgai skills." />
</Head>

<div className="pgai-longread">

<div className="pgai-hero">
<p className="pgai-hero-deck">Frontier coding agents write valid SQL, yet raw models still break live databases. For Launch Week 2 Day 1, we are releasing six Apache-2.0 skills for PostgreSQL 17, 18, and 19, verified on live servers.</p>
</div>

<p className="pgai-lede">Install the vendor-agnostic Apache-2.0 PG 17, 18, and 19 skill suite in one command. Explore the skills code in <a href="https://github.com/postgres-ai/postgresai/tree/main/skills">postgres-ai/postgresai/skills</a>, built with strict token budgets and Never generate blocklists.</p>

```bash
npx pgai skills
```

`npx pgai skills` installs the five default PostgreSQL skills plus the scoped `postgresai` platform skill (pass `--include-hacking` for PostgreSQL C core work). Want only the standalone PostgreSQL skills? Pick them interactively via `npx skills add postgres-ai/postgresai` on [skills.sh](https://skills.sh), or run `claude plugin marketplace add postgres-ai/postgresai` then `claude plugin install postgres-skills@postgresai`.

Ask a frontier model for a migration or query fix, and the SQL usually compiles. Outages start when valid SQL meets a 500M-row table, concurrent traffic, default `deadlock_timeout`, or a PG 19 catalog change outside training data. In our [PGAIBench and AAA study](/blog/20261123-pgaibench), raw frontier models caused 13 harmful incidents across 408 lab operational changes, despite spotless syntax.

</div>

<!--truncate-->

<div className="pgai-longread">

<aside className="article-corrections" aria-label="Article corrections">

<details open>
<summary>Corrections on <time dateTime="2026-12-19">2026-12-19</time>: Environment and reproducibility disclosure</summary>

Added an explicit **Environment and reproducibility** subsection detailing PostgreSQL versions (`17.12`, `18.7`, `19.0`), why host hardware (CPU/RAM/disk) is not a performance variable for either the API-based LLM evaluation or the functional pass/fail SQL checks, and which artifacts (runner hardware specs, pinned model snapshots, prompts, and raw per-cell transcripts) are not bundled in this release post. No benchmark was rerun.

</details>

<details>
<summary>Round 2 clarification on <time dateTime="2026-12-12">2026-12-12</time>: Scope of the published evaluation</summary>

Separated the reported study scores from a reproducible performance or reliability guarantee.

**Measurement scope:** The 94.0% score, rankings, 361/361 checks, and earlier 13/408 incident count are reported observations from the linked studies, not a guarantee for other tasks or models. This article is a release announcement, not a self-contained reproducible benchmark: it does not pin every server build, model snapshot, judging configuration, dataset, seed, command, and raw run artifact needed to recreate those exact numbers. The linked code and methodology support investigation, but do not by themselves prove the reported scores. Treat the numbers as historical study context and validate skills on your own pinned task suite.

Earlier “Removed” excerpts below are a historical correction record, not current advice or executable instructions.

</details>

<details>
<summary>4 corrections made on <time dateTime="2026-12-08">2026-12-08</time></summary>

<p className="article-corrections-topic">BitmapOr requires a usable index on old_column as well</p>

<div className="article-corrections-pair">
<div className="article-corrections-removed">

**− Removed**

Omitted the prerequisite index on `old_column` in the `ADD COLUMN` + `OR` + `LIMIT 1` snippet.

</div>
<div className="article-corrections-added">

**+ Added**

Stated explicitly that `old_column` is already indexed (`BitmapOr` requires a usable index path for every `OR` arm in `indxpath.c:1655-1656`) and advised comparing `EXPLAIN` plans before and after `ANALYZE`.

</div>
</div>

<p className="article-corrections-topic">var_eq_const() vs. var_eq_non_const() for bound $1 parameters</p>

<div className="article-corrections-pair">
<div className="article-corrections-removed">

**− Removed**

Without `pg_statistic`, `var_eq_const()` falls back to `DEFAULT_NUM_DISTINCT = 200`

</div>
<div className="article-corrections-added">

**+ Added**

Clarified that custom plans / literals call `var_eq_const()` while generic plans retaining `$1` call `var_eq_non_const()` (`selfuncs.c:348-355`) -- both fall back to `DEFAULT_NUM_DISTINCT = 200` (`0.005` selectivity) on `new_column`.

</div>
</div>

<p className="article-corrections-topic">Combined OR selectivity depends on old_column too</p>

<div className="article-corrections-pair">
<div className="article-corrections-removed">

**− Removed**

Under `LIMIT 1`, the planner expects a match in ~200 rows

</div>
<div className="article-corrections-added">

**+ Added**

Clarified that `0.005` (~1 in 200 rows) is the fallback selectivity for `new_column = $1` alone; PostgreSQL combines `OR` arms via `p + q - pq` (`clausesel.c:415`), so the combined estimate stays near ~1 in 200 rows when `old_column = $1` is rare (or higher if `old_column` also matches frequently, e.g., ~1 in 100 rows if both arms estimate `0.005`).

</div>
</div>

<p className="article-corrections-topic">PG 19 Buffer:* wait class also includes BufferCleanup (formerly BufferPin)</p>

<div className="article-corrections-pair">
<div className="article-corrections-removed">

**− Removed**

`LWLock:BufferContent` splits into `Buffer:*`

</div>
<div className="article-corrections-added">

**+ Added**

Specified that `LWLock:BufferContent` splits into `Buffer:BufferShared`, `Buffer:BufferShareExclusive`, and `Buffer:BufferExclusive`, while the `Buffer` class also contains `Buffer:BufferCleanup` (renamed from `BufferPin`, which dashboards should track separately from historical `BufferContent` totals).

</div>
</div>

Verified against PostgreSQL 17.0 and 19.0 source and docs ([`indxpath.c`](https://github.com/postgres/postgres/blob/REL_19_0/src/backend/optimizer/path/indxpath.c#L1655-L1656), [`selfuncs.c`](https://github.com/postgres/postgres/blob/REL_19_0/src/backend/utils/adt/selfuncs.c#L348-L355), [`clausesel.c`](https://github.com/postgres/postgres/blob/REL_19_0/src/backend/optimizer/path/clausesel.c#L415), [`release-19.sgml`](https://github.com/postgres/postgres/blob/REL_19_0/doc/src/sgml/release-19.sgml#L409-L426)) and [pgTrue audit report](https://pgtrue.postgres.ai/shared/brief/01a253d2-0266-7434-84b2-53d90817f3df).

</details>
</aside>

## Why coding agents still slip in real Postgres tasks

Syntax errors rarely page on-call, and top frontier models often pass standalone textbook traps when quizzed in isolation. Coding agents still slip inside multi-step production migrations and brand-new PG 18 and 19 changes. We verified both traps below on live PG 17, 18, and 19 servers.

### 1. `ADD COLUMN` + `OR` + `LIMIT 1` triggers a 500M-row sequential scan

```sql
-- assumes old_column is already indexed on events (BitmapOr requires a usable index on every OR arm)
alter table events add column new_column bigint;
create index concurrently idx_events_new_column on events (new_column);

-- deployed before running standalone ANALYZE:
select id, payload from events
where new_column = $1 or old_column = $1
limit 1;
```

Adding a nullable column is metadata-only and does not bump `mod_since_analyze`, so autovacuum skips `ANALYZE`. Without `pg_statistic`, equality estimation (`var_eq_const()` for literals/custom plans, or `var_eq_non_const()` when a generic plan retains `$1`; check with `EXPLAIN EXECUTE`) falls back to `DEFAULT_NUM_DISTINCT = 200` (`0.005` selectivity on `new_column`, ~2.5M rows on 500M). PostgreSQL combines `OR` arms via `p + q - pq` (`clausesel.c:415`), so when `old_column = $1` is rare, the combined estimate stays near ~1 match per 200 rows (or ~1 per 100 rows if both arms estimate `0.005`). Even with both `old_column` and `new_column` indexed (required for `BitmapOr`), `LIMIT 1` favors low startup cost and can pick `Seq Scan` over `BitmapOr` -- and because `new_column` is 100% `NULL`, Postgres scans up to 500M rows. Run `ANALYZE events` right after `ADD COLUMN` to record `stanullfrac = 1.0` (compare `EXPLAIN` before and after, and re-run once writes populate it).

### 2. Comma-combined `SET NOT NULL, DROP CONSTRAINT` still scans the whole table

```sql
-- DANGEROUS on PG 12-19: drops the CHECK before SET NOT NULL runs!
alter table orders
  alter column customer_id set not null,
  drop constraint chk_orders_customer_id_nn;
```

In `tablecmds.c`, `AT_PASS_DROP` runs before `AT_PASS_COL_ATTRS`, so combining both drops the validated `CHECK` first and forces `SET NOT NULL` to scan under `ACCESS EXCLUSIVE` on PG 12 through PG 19. Run two sequential `ALTER TABLE` statements inside one `lock_timeout`-retried transaction. On PG 18 and 19, use `ADD CONSTRAINT ... NOT NULL ... NOT VALID` plus `VALIDATE CONSTRAINT`, auditing `pg_constraint.convalidated` because `attnotnull` flips `true` immediately.

During live review testing, an unassisted frontier agent still emitted that combined `SET NOT NULL, DROP CONSTRAINT` statement inside an `int4` to `int8` primary-key swap (calling it instant in PG 17) and avoided it once skills were loaded. On a PG 19 upgrade check, unassisted Claude hedged from memory, while with skills loaded it accurately flagged that `io_workers` causes PG 19 to refuse to start.

This pattern repeats across Postgres internals. A `100ms` `lock_timeout` loses to default `1s` `deadlock_timeout`, so autovacuum never cancels and `log_lock_waits` stays silent. On PG 19, `io_workers` splits into `io_min_workers` and `io_max_workers`, `LWLock:BufferContent` splits into `Buffer:BufferShared`, `Buffer:BufferShareExclusive`, and `Buffer:BufferExclusive` (note that the `Buffer` wait class also includes `Buffer:BufferCleanup`, renamed from `BufferPin`, which dashboards should track separately from historical `BufferContent` counts), `pg_stat_statements` 1.13 adds `generic_plan_calls` and `custom_plan_calls`, `jit` defaults to `off`, and `REPACK (CONCURRENTLY)` adds leaf-partition and final-lock rules ([REPACK benchmark](/blog/20261207-pg19-repack-concurrently)).

## Why this pack is deep: 50+ references, ~7,000 lines, 361 live server checks

We organize the suite into six modular per-domain routers with progressive-disclosure reference files so coding agents load only the PostgreSQL domain they need. Each skill opens with a compact `SKILL.md` router (`<= 1,600` tokens) and a `Never generate` blocklist, loading deeper references (`<= 2,100` tokens) on demand.

These skills draw on many years of production testing with PostgresAI clients (GitLab, Miro, Chewy, Suno, Supabase, Gadget), our blog posts here, and 4+ years of [Postgres.FM](https://postgres.fm) episodes. If you follow Postgres.FM, point your agent at these skills. Much of what we have discussed on the podcast now lives in **over 50 deep Markdown references (~7,000 lines)** as vendor-agnostic Apache-2.0 PostgreSQL skills. Running `npx pgai skills` also installs the scoped `postgresai` platform skill for monitoring and checkups when asked. Use `npx skills add postgres-ai/postgresai` to pick only the standalone PostgreSQL skills interactively, or install the `postgres-skills@postgresai` Claude Code plugin.

| Skill | Files | Production coverage (PG 17-19) |
|---|---:|---|
| **`postgres-migrations`** | 13 | Lock matrices, `lock_timeout` retries, `NOT NULL NOT VALID`, `ADD COLUMN` + `ANALYZE`, FK deadlocks, `int4`->`int8` swaps, backfills, logical upgrades |
| **`postgres-query-tuning`** | 12 | Buffer-first `EXPLAIN`, `pg_stat_statements` `dM/dt`, composite/GIN/BRIN/GiST indexes, `OR` + `LIMIT`, prepared-stmt call-6 cliffs, AIO, `ON CONFLICT DO SELECT` |
| **`postgres-operations`** | 11 | Autovacuum (TidStore, insert thresholds, PG 19 parallel index vacuum), `REPACK`, `xmin`/wraparound, PG 19 `Buffer:*`, PgBouncer, WAL/FPI, `WAIT FOR LSN`, PITR/checksums |
| **`postgres-schema-design`** | 10 | `BIGINT` identity vs `uuidv7()`, Column Tetris, `text` + `CHECK`, JSONB/TOAST, partition lock budgets, 64-subxid SLRU limits, RLS |
| **`postgres-testing`** | 9 | 3-state migration proofs, lock-queue checks, `pg_restore_*_stats()`, cold vs warm buffers, `pg_stat_statements` diffs, `pgbench`, thin clones |
| **`postgres-hacking`** (opt-in) | 6 | Meson/Autotools `-Dcassert=true` & sanitizers, regress/isolation/TAP/injection points, reproducers, `pgindent`/`cfbot`, `pgsql-hackers` etiquette |

<BlogFigure n={1} src="/img/blog/20261207-postgres-agent-skills/skills-architecture-light.png" darkSrc="/img/blog/20261207-postgres-agent-skills/skills-architecture.png" alt="PostgresAI Skills: 5 default skills, 1 opt-in hacking skill, and 3-gate pipeline (lint, 361/361 live PG 17/18/19 checks, blind evals).">

**Six modular skills with a three-gate pipeline.** Five skills install by default, `postgres-hacking` is opt-in, and all version-tagged SQL passes live PG 17, 18, and 19 checks.

</BlogFigure>

Every version-tagged SQL block and multi-session proof runs against isolated PostgreSQL `17.12`, `18.7`, and `19.0` servers: **361 of 361 checks pass**. Proofs cover `55P03` lock retries, `int4` to `int8` swaps past `2,147,483,648`, `REINDEX CONCURRENTLY` `_ccnew` safety, non-owner RLS, and PG 18/19 gates.

## Internal directional benchmark across 13 arms and 3 model families

**Historical study, not a reproducible benchmark bundle:** the figures below are retained as reported study results. Full pinned evaluation inputs and raw artifacts are not included in this article, so these rankings should not be treated as independently reproduced results.

### Environment and reproducibility

- **PostgreSQL versions (361 live checks):** Isolated PostgreSQL `17.12`, `18.7`, and `19.0` instances running default configuration, except where an individual proof sets session parameters (such as `lock_timeout` or `deadlock_timeout`). These checks verify functional behavior (pass/fail, lock modes, SQLSTATEs, and planner rules), not hardware-bound latency or throughput.
- **Hardware and runtime (13-arm LLM evaluation):** API-based text evaluation executed in an offline, read-only harness with file paths and vendor names stripped before cross-family blind judging. Because model outputs and rubric scores come from remote LLM APIs rather than local compute benchmarks, host CPU, RAM, and disk specs do not affect the reported scores.
- **Methodology and variance:** 18 self-authored, unhinted PG 17/18/19 tasks, 5 independent runs per cell (2,250 total cells), reported as unweighted `mean ± SD`.
- **Published vs. omitted artifacts:** The Apache-2.0 skills source is public at [postgres-ai/postgresai/skills](https://github.com/postgres-ai/postgresai/tree/main/skills). Exact container-runner host hardware specs, pinned model snapshot IDs, full task prompts, and raw per-cell transcripts are not bundled in this release post (an open eval harness release is planned as a follow-up).

We ran an internal directional evaluation across 18 self-authored, unhinted PG 17, 18, and 19 tasks with a verified ground-truth sheet using **5 runs per cell (2,250 total cells), reported as `mean ± SD`**. The suite covers **13 arms** on Codex/GPT (1,170 cells across 5 runs, Claude judge) plus **6 arms** on Claude and Gemini (1,080 cells across 5 runs, Codex/GPT judge), with zero harness errors. Agents ran read-only offline with all paths and vendor names stripped before grading (0 to 2 per criterion, minus 1 per critical error), and open eval harness release is planned as a follow-up.

**PostgresAI Skills ranked #1 across all three model families over five independent runs.** On Codex/GPT, PostgresAI Skills averaged **94.0 ± 0.8%** (**93.8 ± 1.4%** Pre-PG 19, **83/90** Strong, **59/90** Perfect) versus `81.6 ± 2.5%` for the runner-up and `69.4 ± 2.9%` baseline. Across all three families (270 cells per arm), PostgresAI Skills reached **89.1 ± 1.0%** versus `70.7 ± 1.4%` for #2, cutting critical errors by more than half (`73` vs `157` to `196`).

<BlogFigure n={2} src="/img/blog/20261207-postgres-agent-skills/benchmark-13way-light.png" darkSrc="/img/blog/20261207-postgres-agent-skills/benchmark-13way.png" alt="13-arm internal directional PostgreSQL skill benchmark on 18 PG 17/18/19 tasks across 5 runs (1,170 cells): PostgresAI #1 at 94.0 ± 0.8% avg, 93.8 ± 1.4% Pre-PG 19, 83/90 Strong, 59/90 Perfect.">

**13-arm directional benchmark (Codex/GPT agent, Claude blind judge, 5 runs/cell = 1,170 cells).** Unweighted `mean ± SD` across 5 runs on 18 unhinted PG 17/18/19 tasks, showing Strong (`>= 80%`, `0` critical errors), Perfect (`100%`), and the 11-task Pre-PG 19 subset.

</BlogFigure>

### 13-arm leaderboard (Codex/GPT, Claude judge, 5 runs/cell)

| Rank | Skill pack | Avg (`mean ± SD`) | Pre-PG 19 | PG 19 & Core | Strong (`90`) | Perfect (`90`) |
|---:|---|---:|---:|---:|---:|---:|
| 1 | **[postgres-ai/postgresai](https://github.com/postgres-ai/postgresai)** | **94.0 ± 0.8%** | **93.8 ± 1.4%** | **94.3 ± 0.8%** | **83/90** | **59/90** |
| 2 | `supabase/agent-skills` | 81.6 ± 2.5% | 83.5 ± 2.4% | 78.6 ± 3.1% | 62/90 | 22/90 |
| 3 | `aws/agent-toolkit-for-aws` | 81.1 ± 1.7% | 83.9 ± 2.1% | 76.7 ± 1.8% | 52/90 | 22/90 |
| 4 | `timescale/pg-aiguide` | 80.9 ± 1.1% | 83.7 ± 1.2% | 76.5 ± 1.3% | 60/90 | 23/90 |
| 5 | `planetscale/database-skills` | 80.8 ± 1.7% | 83.4 ± 1.5% | 76.8 ± 4.8% | 57/90 | 23/90 |
| 6 | `affaan-m/everything-claude-code` | 80.1 ± 1.4% | 82.9 ± 0.9% | 75.6 ± 2.5% | 55/90 | 22/90 |
| 7 | `github/awesome-copilot` | 80.0 ± 1.6% | 82.0 ± 4.0% | 76.9 ± 2.7% | 57/90 | 22/90 |
| 8 | `clickhouse/agent-skills` | 79.7 ± 1.5% | 82.1 ± 1.9% | 75.8 ± 1.5% | 54/90 | 24/90 |
| 9 | `microsoft/postgres-skills` | 79.0 ± 2.5% | 80.8 ± 1.8% | 76.2 ± 4.2% | 53/90 | 18/90 |
| 10 | `neondatabase/agent+postgres-skills` | 78.6 ± 2.7% | 81.1 ± 1.9% | 74.6 ± 4.1% | 53/90 | 20/90 |
| 11 | `prisma/skills` | 78.2 ± 1.8% | 79.7 ± 3.4% | 75.7 ± 1.2% | 53/90 | 19/90 |
| 12 | `wshobson/agents` | 78.0 ± 1.9% | 80.3 ± 2.3% | 74.4 ± 4.3% | 54/90 | 18/90 |
| 13 | `baseline` (no skills) | 69.4 ± 2.9% | 70.6 ± 3.3% | 67.5 ± 3.2% | 30/90 | 5/90 |

### Three-family matrix (6 arms x 3 families x 5 runs = 270 cells/arm)

| Skill pack | Codex/GPT (Claude) | Claude (Codex/GPT) | Gemini (Codex/GPT) | 3-fam avg (5-run SD) | Pre-PG 19 | Strong (`270`) | Perfect (`270`) | Crit (`270`) |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| **[postgres-ai/postgresai](https://github.com/postgres-ai/postgresai)** | **94.0 ± 0.8%** | **88.8 ± 0.9%** | **84.6 ± 3.6%** | **89.1 ± 1.0%** | **90.7 ± 0.7%** | **206/270** | **147/270** | **73** |
| `neondatabase/agent+postgres-skills` | 78.6 ± 2.7% | 70.0 ± 2.4% | 63.6 ± 2.2% | 70.7 ± 1.4% | 73.5 ± 0.7% | 107/270 | 37/270 | 157 |
| `planetscale/database-skills` | 80.8 ± 1.7% | 70.8 ± 1.5% | 59.9 ± 2.6% | 70.5 ± 1.1% | 73.2 ± 2.2% | 109/270 | 40/270 | 172 |
| `timescale/pg-aiguide` | 80.9 ± 1.1% | 66.5 ± 2.4% | 61.4 ± 5.3% | 69.6 ± 1.3% | 71.7 ± 2.8% | 101/270 | 40/270 | 195 |
| `supabase/agent-skills` | 81.6 ± 2.5% | 69.4 ± 3.1% | 57.7 ± 3.5% | 69.6 ± 2.3% | 71.6 ± 4.1% | 110/270 | 38/270 | 186 |
| `baseline` (no skills) | 69.4 ± 2.9% | 68.0 ± 2.6% | 61.3 ± 4.2% | 66.2 ± 1.3% | 70.0 ± 2.8% | 81/270 | 23/270 | 196 |

### "Didn't you just tune your skills for your own benchmark?"

Fair question. We wrote the skills, 18 tasks, and PG 17/18/19 fact sheet. Yes, we also adjusted the skills after early benchmark runs to fix real PG 17 to 19 gaps, though we were already #1 before those adjustments. We will keep improving them, and we invite you to run independent benchmarks and share your results. Four facts separate this from benchmark-gaming:

1. **Breadth beyond 18 tasks:** Over 35 of 55 reference files (~7,000 lines) are never tested here, covering PgBouncer, WAL/FPI, replication lag, PITR/checksums, JSONB/TOAST, GIN/BRIN/GiST, AIO, `pgbench`, and zero-downtime upgrades.
2. **Lead without PG 19 or hacking:** On the 11-task Pre-PG 19 production SQL subset (`Pre-PG 19`), `postgres-ai/postgresai` leads all three families (`90.7 ± 0.7%` vs `73.5 ± 0.7%` next-best pack).
3. **Open and live-verified:** Explore the skills code under Apache-2.0 at [github.com/postgres-ai/postgresai/tree/main/skills](https://github.com/postgres-ai/postgresai/tree/main/skills) ([GitLab mirror](https://gitlab.com/postgres-ai/postgresai/-/tree/main/skills)), with `361/361` SQL checks passing on live PG 17, 18, and 19 servers.
4. **Honest caveats:** Results cover 5 runs per cell (2,250 total cells), reported as `mean ± SD`, and cross-family judges differed in strictness. The Claude judge flagged `4` critical errors across all `1,170` Codex/GPT cells (`1` on `postgres-ai/postgresai`). The Codex/GPT judge flagged `29` critical errors on Claude and `43` on Gemini for `postgres-ai/postgresai`, versus `66` to `113` per family on competitors and baseline. Minor branch refinements also landed during the 5x sweep and are tracked per run in the benchmark report, with the open eval harness release planned as a follow-up.

## Skills vs MCP toolboxes: different layers

MCP servers like [`googleapis/genai-toolbox`](https://github.com/googleapis/genai-toolbox), [Datadog MCP](https://docs.datadoghq.com/mcp_server), and [PostgresAI MCP](/docs/postgresai-howtos/how-to-install-mcp) give an agent **hands and eyes**: live telemetry, catalogs, `pg_stat_statements`, and `EXPLAIN`. Skills give it **engineering judgment**: lock modes, why PG 18 `attnotnull = true` does not prove validation, and SQL it must never emit.

Isolated verification works best with copy-on-write (CoW) database branching, such as [PostgresAI's DBLab Engine](/products/dblab_engine), and is not limited to it: it works well with **Neon**, **Xata / ClickHouse**, or **AWS Aurora** branching (or a staging restore) before anything touches production.

**Important: skills are guardrails, not a guarantee against mistakes.** These skills drastically improve how coding agents reason about PostgreSQL, but no prompt or skill eliminates errors on live databases. Only proper testing on realistic clones and a real human review process protect production. Our [PGAIBench and AAA research](/blog/20261123-pgaibench) covers why execution guardrails and verification matter even more than prompt quality alone.

## Install in one command

Install the five default skills (plus `postgresai`) in Claude Code, Codex, Cursor, OpenCode, and Antigravity:

```bash
npx pgai skills
```

Include `postgres-hacking` for PostgreSQL C core development:

```bash
npx pgai skills --include-hacking
```

*(Yes, Kirk, `--include-hacking` is here for you.)*

To install only the standalone PostgreSQL skills with zero platform skill, pick them interactively via [skills.sh](https://skills.sh) (`npx skills add postgres-ai/postgresai`, which lists all 7 skills in `skills/`) or install the standalone Claude Code plugin:

```bash
claude plugin marketplace add postgres-ai/postgresai
claude plugin install postgres-skills@postgresai
```

Preview paths with `npx pgai skills --dry-run`, check status with `npx pgai skills list`, or uninstall cleanly anytime with `npx pgai skills --uninstall` (or `npx pgai skills uninstall`). See the [skills installation guide](/docs/postgresai-howtos/how-to-install-skills) for project installs, agent flags, and removal details.

Explore the skills code at [github.com/postgres-ai/postgresai/tree/main/skills](https://github.com/postgres-ai/postgresai/tree/main/skills), star [github.com/postgres-ai/postgresai](https://github.com/postgres-ai/postgresai) if it saves you from a bad migration, and open an issue or PR for PG 17 to 20 edge cases. To pair these skills with live wait-event telemetry, daily checkups, and MCP access, [create a free PostgresAI Console org](https://console.postgres.ai/addorg) (including 1-click [PostgresAI for Supabase](/supabase) setup) or see [postgres.ai/pricing](/pricing).

Day 2 of [Launch Week 2](/launch-week) unlocks tomorrow. For help with safe AI workflows on production Postgres fleets, [talk to us](/consulting) or reach out on [X](https://x.com/samokhvalov) and [LinkedIn](https://www.linkedin.com/in/samokhvalov/).

[![pgTrue fact-check](https://pgtrue.postgres.ai/badge/01a253d2-0266-7434-84b2-53d90817f3df/radar.svg?v=13)](https://pgtrue.postgres.ai/shared/brief/01a253d2-0266-7434-84b2-53d90817f3df)

</div>
