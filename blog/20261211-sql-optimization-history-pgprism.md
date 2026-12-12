---
title: "SQL Optimization History: local pgprism plan viewer, automatic diagnostics, and AI handoff"
date: 2026-12-11 14:00:00
slug: 20261211-sql-optimization-history-pgprism
authors: [tanya]
description: "Inspect Postgres execution plans locally in PostgresAI Console with pgprism, 12 automatic diagnostics, stored table context, one-click AI handoff, and matching pgai CLI and MCP commands."
image: /assets/blog/20261211-sql-opt-og.png
hide_cover_image: true
tags: [Postgres insights, query optimization, EXPLAIN, pgprism, AI agents, CLI, MCP]
---

import Head from '@docusaurus/Head'
import { BlogFigure } from '@site/src/components/BlogFigure'

<Head>
  <meta property="og:image:width" content="1200" />
  <meta property="og:image:height" content="630" />
  <meta property="og:image:alt" content="Embedded pgprism execution plan viewer inside PostgresAI Console showing summary metrics, automatic diagnostics, and the per-node execution table." />
</Head>

<div className="pgai-longread">

<div className="pgai-hero">
<p className="pgai-hero-deck">SQL Optimization History in PostgresAI Console now includes an embedded <a href="https://pgprism.dev"><code>pgprism</code></a> plan viewer, stored Postgres and table context, one-click AI handoff, and matching <code>pgai</code> CLI and MCP commands.</p>
</div>

<p className="pgai-lede">Joe runs <code>EXPLAIN (ANALYZE, BUFFERS)</code> on copy-on-write (CoW) thin clones powered by <a href="/blog/20261211-dblab-5-and-dblab-cloud">DBLab 5</a>. Because these clones are fast and O(1) in both storage and compute (no extra cost per extra branch or clone), you get production-like execution plans without putting load on production. Saved plans (whether run through Joe or uploaded directly) now render locally in your browser with open-source <a href="https://pgprism.dev"><code>pgprism</code></a>, so EXPLAIN output stays inside <a href="https://console.postgres.ai">PostgresAI Console</a> together with the stored Postgres version and table definitions.</p>

<BlogFigure
  n={1}
  src="/assets/blog/20261211-sql-opt-fig1-pgprism-light.png"
  darkSrc="/assets/blog/20261211-sql-opt-fig1-pgprism-dark.png"
  alt="Embedded pgprism viewer in PostgresAI Console showing summary metrics, 14 automatic diagnostics, and the per-node execution table with buffers, time, row estimates, and spill flags."
>

**Embedded `pgprism` plan viewer in PostgresAI Console.** Summary metrics, automatic diagnostics linked to their plan nodes, and the node table sorted by buffers, time, or row estimates.

</BlogFigure>

</div>

<!--truncate-->

<div className="pgai-longread">

## Embedded `pgprism` plan viewer

Every saved query renders in `pgprism` with 5 views (`Table`, `Tree`, `Flame`, `Text`, `JSON`) and 7 metrics (`Exclusive time`, `Inclusive time`, `Buffers (all)`, `Disk reads`, `I/O time`, `Rows`, `Cost`).

You can highlight the **Hot path**, filter nodes, and open **Breakdown** for totals by relation/index and by node type. On `EXPLAIN` commands, **Depesz**, **PEV2**, and **Flamegraph** remain available under **Open in**, and **Ask AI about this plan** remains below the plan.

## 12 automatic plan diagnostics

`pgprism` checks every plan locally and links each finding directly to the matching node:

- `row-misestimate`: large gap between planned and actual rows
- `disk-spill`: sorts, hashes, or materializations spilling to disk
- `lossy-bitmap`: `Bitmap Heap Scan` downgraded to lossy blocks
- `filter-discard`: high share of rows dropped by a filter, join filter, or index recheck
- `heap-fetches`: `Index Only Scan` hitting the heap frequently
- `shared-reads`: heavy shared block reads instead of buffer hits
- `worker-shortfall`: fewer parallel workers launched than planned
- `memoize-pressure`: `Memoize` low hit rate (under 50%), evictions, or overflows
- `high-loops`: node executed 1,000+ loops taking at least 15% of self time
- `no-buffers`: `EXPLAIN ANALYZE` plan captured without `BUFFERS`
- `jit-overhead`: JIT taking a large share of execution time
- `disabled-node`: planner-disabled node executed (`Disabled: true` in Postgres 18+)

## Query context and linked Issues

Saved commands now store and display:

- **Postgres version** (for example, `PG 18.3`)
- **Tables** (collapsible): `reltuples`, `relpages`, relation size, and full `\d+` definitions and indexes
- **Query ID** with automatic links to PostgresAI Issues mentioning it
- **Source**: `From session #N`, `Added by AI agent`, `Added via CLI`, or `Added manually`

## AI handoff: `Copy for AI` and `Solve with AI`

Each command page has two ways to pass a plan to Claude Code, Codex, Cursor, OpenCode, or Antigravity:

- **Copy for AI** copies one Markdown context bundle with the SQL, Postgres version, comment, statistics, table stats/`\d+` definitions, and the `pgprism` plan summary.
- **Solve with AI** shows the CLI command together with MCP and PostgresAI skills setup so your agent can work with the plan from the terminal.

<BlogFigure
  n={2}
  src="/assets/blog/20261211-sql-opt-fig2-context-light.png"
  darkSrc="/assets/blog/20261211-sql-opt-fig2-context-dark.png"
  alt="Saved command header in PostgresAI Console showing Copy for AI, Solve with AI, Share, source tag, Postgres version, Query ID, collapsed SQL query, comment, and expanded table sizes and \d+ buttons."
>

**Stored query context and AI handoff.** Source tag, Postgres version, `Query ID`, table sizes with `\d+` definitions, and `Copy for AI` / `Solve with AI` actions at the top of the command page.

</BlogFigure>

## Redesigned Add query

The Add query form now uses a single **Execution plan** field that accepts JSON or text from `EXPLAIN` or `EXPLAIN (ANALYZE, BUFFERS)`. Format detection and `psql` border cleanup run automatically, and SQL is optional if you only have the plan.

Under **Database & table context**, you can paste `\d+ <table>`, `\d+` relation listings, or `pg_class` output to populate rows, pages, size, and definitions (sequences and indexes are skipped). You can edit table metrics inline or open the `Schema (\d+)` popover editor for full definitions. On the right side, the **The same using CLI or AI** panel shows a live `npx pgai@latest joe add-query` command prefilled with your org, project, and Postgres version, along with first-time auth, MCP, and skills setup.

<BlogFigure
  n={3}
  src="/assets/blog/20261211-sql-opt-fig3-add-query-light.png"
  darkSrc="/assets/blog/20261211-sql-opt-fig3-add-query-dark.png"
  alt="Redesigned Add query page in PostgresAI Console showing SQL input, auto-detected JSON EXPLAIN plan, parsed table context rows, and the right-hand The same using CLI or AI panel with prefilled pgai commands."
>

**Redesigned Add query screen.** Single auto-detecting plan field, `\d+` table parser, and the right-hand **The same using CLI or AI** panel prefilled with org, project, and Postgres version.

</BlogFigure>

## Matching `pgai` CLI and MCP tools

Analyze a local plan offline without uploading it:

```bash
npx pgai@latest plan analyze plan.json

psql -XqAt \
  -c "explain (analyze, buffers, format json)
      select * from orders where account_id = 42;" \
  | npx pgai@latest plan analyze --llm
```

Through Joe, `joe explain` runs `EXPLAIN (ANALYZE, BUFFERS)` on an ephemeral [DBLab 5](/blog/20261211-dblab-5-and-dblab-cloud) CoW thin clone. Because DBLab clones are fast and O(1) in both storage and compute (no extra cost per branch or clone), you get production-like plans without touching production. You can also fetch saved results or upload plans from any Postgres instance:

```bash
# Run EXPLAIN ANALYZE on a DBLab clone (with diagnostics)
npx pgai@latest joe explain \
  "select * from orders where account_id = 42" \
  --org <org> \
  --project <project> \
  --llm

# Run estimate-only EXPLAIN without executing the query
npx pgai@latest joe plan \
  "select * from orders where account_id = 42" \
  --org <org> \
  --project <project> \
  --llm

# Fetch a Joe command as LLM Markdown (with diagnostics)
npx pgai@latest joe result <id> \
  --org <org> \
  --llm

# Upload query, plan, PG version, and table context JSON
npx pgai@latest joe add-query \
  --org <org> \
  --project <project> \
  --query "select * from orders where account_id = 42" \
  --plan @plan.json \
  --tables-json @tables.json \
  --pg-version "18.3"
```

Corresponding MCP tools (see the [PostgresAI MCP reference](/docs/reference-guides/postgresai-mcp-reference) and [MCP install guide](/docs/postgresai-howtos/how-to-install-mcp)): `analyze_explain_plan` (offline), `joe_explain`, `joe_result`, and `joe_add_query` (tagged `Added by AI agent`).

## Try it

Paste any plan into the public, browser-local [Agentic EXPLAIN Analyzer](/tools/explain) with no login required, open **Query optimization** → **History** or **Add query** in [PostgresAI Console](https://console.postgres.ai), or run `npx pgai@latest plan analyze` on any local `EXPLAIN` file.

</div>
