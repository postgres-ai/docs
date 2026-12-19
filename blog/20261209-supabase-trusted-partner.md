---
title: "PostgresAI joins Supabase Trusted Partners: 1-click Postgres health analysis"
date: 2026-12-09 14:00:00
slug: 20261209-supabase-trusted-partner
authors: [denis]
description: "PostgresAI is a Supabase Launch Week 16 Trusted Partner. Connect a Supabase project in 1 click with no database password, and get Active Session History, automated checkups, Cliffs & Walls forecasting, and AI-assisted root cause analysis."
image: /assets/supabase-social-card.png
hide_cover_image: true
tags: [Supabase, Launch Week, ASH, forecasting, AI agents, monitoring]
---

import Head from '@docusaurus/Head'
import { BlogFigure } from '@site/src/components/BlogFigure'

<Head>
  <meta property="og:image:width" content="1200" />
  <meta property="og:image:height" content="630" />
  <meta property="og:image:alt" content="Supabase Trusted Partner: PostgresAI for Supabase. 1-click OAuth, ASH and AAS, Cliffs and Walls." />
</Head>

<div className="pgai-longread">

<div className="pgai-hero">
<p className="pgai-hero-deck">Supabase Postgres, without guessing: connect a project in 1 click, with no database password, and see what will break before production hits it.</p>
</div>

<p className="pgai-lede">Today is Day 3 of <a href="/launch-week">PostgresAI Launch Week 2</a>. On Monday we open-sourced our <a href="/blog/20261207-postgres-agent-skills">Postgres 17-19 agent skills</a>, and yesterday we released <a href="/blog/20261208-monitoring-v4">PostgresAI Monitoring v4</a>. Today, Supabase named PostgresAI a <a href="https://supabase.com/blog/secure-database-access-for-trusted-partners">Launch Week 16 Trusted Partner</a>. With <a href="/supabase">PostgresAI for Supabase</a>, you can connect a Supabase project running a current Postgres 17 release in 1 click, with zero static database passwords and no manual connection strings.</p>

<figure>
<video
  controls
  muted
  playsInline
  preload="metadata"
  poster="/assets/video/postgresai-supabase-v4-demo-poster.jpg"
  aria-label="53-second demo: connect a Supabase project to PostgresAI, see a lock storm in Active Session History, review the Cliffs and Walls forecast and prioritized SQL fixes, then hand the evidence to a coding agent with npx pgai skills"
  style={{ display: 'block', width: '100%', borderRadius: '12px', border: '1px solid var(--pgai-block-border)' }}
>
  <source src="/assets/video/postgresai-supabase-v4-demo.mp4" type="video/mp4" />
</video>
<figcaption><strong>1-click Supabase in 53 seconds.</strong> Connect a project, catch a lock storm in Active Session History, see Cliffs &amp; Walls and prioritized SQL fixes, and hand the evidence to your coding agent. Demo with sample data.</figcaption>
</figure>

Connect your Supabase project at [console.postgres.ai/?partner=supabase&org=](https://console.postgres.ai/?partner=supabase&org=) and start a **14-day free trial** (on your first plan; no credit card required on Starter or Growth).

</div>

<!--truncate-->

<div className="pgai-longread">

## Passwordless by design: Supabase Database Token Access

The integration uses Supabase's new [Database Token Access for Trusted Partners](https://supabase.com/blog/secure-database-access-for-trusted-partners) and project-scoped OAuth. On Supabase's consent screen, you choose the exact projects to connect. Supabase creates a dedicated Postgres role for PostgresAI in each one, and PostgresAI signs in with short-lived OAuth access tokens instead of your database password.

- **Rotating your database password never breaks collection.** PostgresAI never holds it.
- **You can tell PostgresAI apart in your Postgres logs.** Its connections run under its own role.
- **You can revoke access anytime** from your Supabase organization settings.

Database Token Access works on current Supabase Postgres 17 releases with SSL enforcement on; if it is off, setup asks before turning it on. As with every Supabase Trusted Partner, the partner role can read all table data. Older projects, or teams that want a monitoring-only database role, can connect with the `pg_monitor` option instead.

## Why health analysis, not more dashboards

Teams on Supabase ship fast, often with AI coding agents writing migrations, Row Level Security (RLS) policies, and queries every day. They do not want to run Prometheus, maintain Grafana dashboards, or tune exporters.

As data and traffic grow, the usual Postgres bottlenecks still show up: lock storms, missing or redundant indexes, slow RLS plans, bloat, autovacuum lag, and pooler pressure. CPU and memory graphs rarely tell you which query caused a latency spike, or which table will hit a wall next quarter.

## Active Session History on every Supabase project

**Average Active Sessions (AAS)** is how many sessions are running or waiting at any moment. Compare it with your vCPU count: well below it, the CPU has headroom; above it, sessions are queuing (for CPU, locks, or I/O) and latency climbs. **Active Session History (ASH)** breaks that number down by what sessions are waiting on (`CPU*`, locks, I/O, `LWLock`), so you see the bottleneck in seconds instead of guessing across 20 charts.

ASH is how the largest Postgres fleets are run, but it usually takes custom collectors and PromQL. With the Supabase integration, ASH and AAS start collecting within minutes on every connected project, even small ones, with zero PromQL.

<BlogFigure
  n={1}
  src="/assets/blog/20261209-supabase-trusted-partner-fig1-ash.png"
  darkSrc="/assets/blog/20261209-supabase-trusted-partner-fig1-ash-dark.png"
  alt="PostgresAI Console Active session history panel for 2026-12-09 05:16 to 07:56 UTC: a mostly quiet baseline of CPU, IO and LWLock bars, then a red Lock spike at 06:37:30 UTC with a tooltip showing Lock 45, CPU* 6, Total AAS 51 and window p95 2.5, p99 14.7; a legend table with Mean, p95, p99 and Max per series (Total AAS mean 0.963, max 51), and the Work with AI button"
>

**A lock storm in Console v4.** At 06:37:30 UTC, Total AAS jumps to 51, and 45 of those sessions are waiting on `Lock`. The legend shows `Mean | p95 | p99 | Max` per wait event, and `>_ Work with AI` hands the window to your coding agent.

</BlogFigure>

## Beyond graphs: checkups, Cliffs & Walls, and AI-assisted RCA

- **Automated health checkups in 30 minutes:** PostgresAI audits indexes (unused, redundant, invalid), bloat, autovacuum, timeouts, and query regressions.
- **Prioritized Issues with exact SQL fixes:** each finding comes with evidence and ready-to-run SQL.
- **Cliffs & Walls forecasting:** storage runway, transaction ID wraparound, and capacity cliffs, before they become outages.
- **AI-assisted root cause analysis (RCA):** click `>_ Work with AI` in any Issue, query live telemetry with `npx pgai mon sql`, or connect through MCP, so Antigravity, Claude Code, Codex, Cursor, and OpenCode work from real wait-event history instead of guessing from your schema files.

```bash
npx pgai skills
```

## What Supabase teams catch in production

> “PostgresAI gave our team immediate visibility into lock contention, index waste, and autovacuum issues on Supabase before they turned into outages. Instead of guessing what will break as we grow, we get concrete SQL fixes and clear capacity forecasts.”
>
> -- Jiahui J., Head of Platform Engineering, Outtake

## Get started in 1 click

<div className="pgai-table">

| Plan | Price | Retention | Concurrent non-prod clusters | Highlights |
| --- | ---: | --- | ---: | --- |
| **Starter** | `$16/mo` | 14 days | Up to 2 | Primary only, health checks, prioritized Issues, Console dashboards, CLI/MCP, 14-day free trial on first plan, no card |
| **Growth** | `$128/mo` | 90 days | Up to 5 | Everything in Starter with 90-day retention, Cliffs & Walls forecasting, 14-day free trial on first plan, no card |
| **Scale** | `$512/mo` | 13 months | Up to 20 | Primary + up to 5 replicas, dedicated monitoring host, Cliffs & Walls forecasting, 2 human expert escalations/month, 14-day free trial on first plan |

</div>

Every plan includes free non-prod and staging clusters, so you can test index changes and migrations before production. See [PostgresAI for Supabase](/supabase) for the full overview and [postgres.ai/pricing](/pricing) for plan details, then run `npx pgai skills` to connect your AI coding agents.

<div style={{ marginTop: '2rem', marginBottom: '2.5rem' }}><a className="button button--primary button--lg" href="https://console.postgres.ai/?partner=supabase&org=">Connect Supabase (1-click OAuth)</a></div>

Launch Week 2 continues all week at [postgres.ai/launch-week](/launch-week). Tomorrow we unveil our next release!

[![pgTrue fact-check](https://pgtrue.postgres.ai/badge/01a27706-c500-7c4a-99b8-b1b226ae98e3/radar.svg?v=13)](https://pgtrue.postgres.ai/shared/brief/01a27706-c500-7c4a-99b8-b1b226ae98e3)

</div>
