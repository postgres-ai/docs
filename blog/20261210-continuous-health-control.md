---
title: "Continuous Health Control: AI + human Postgres experts"
date: 2026-12-10 14:00:00
slug: 20261210-continuous-health-control
authors: [denis, nik, tanya, dmitry]
description: "Dashboards alone do not fix databases. PostgresAI Continuous Health Control combines automated Issues, Weekly Health Reports (W001), Deep Checkups (beta), human Postgres expert escalation, and full MCP and CLI parity."
image: /assets/blog/20261210-health-control-v2-og.png
hide_cover_image: true
tags: [Postgres insights, monitoring, checkups, AI agents, health control, Launch Week]
---

import Head from '@docusaurus/Head'
import { BlogFigure } from '@site/src/components/BlogFigure'

<Head>
  <meta property="og:image:width" content="1200" />
  <meta property="og:image:height" content="630" />
  <meta property="og:image:alt" content="Continuous Health Control: AI analysis backed by human Postgres experts. Automated Issues, Weekly Health Reports (W001), Deep Checkups, Human Escalation, and full MCP and CLI parity." />
</Head>

<div className="pgai-longread">

<div className="pgai-hero">
<p className="pgai-hero-deck">Dashboards show you graphs after users feel the outage. Continuous Health Control catches the earliest signs of unhealthiness -- pairing 24/7 AI analysis with senior human Postgres experts before trouble hits production.</p>
</div>

<p className="pgai-lede">Today is Day 4 of <a href="/launch-week">PostgresAI Launch Week 2</a>. This week we shipped our <a href="/blog/20261207-postgres-agent-skills">Postgres 17-19 agent skills</a> and <a href="/blog/20261207-pg-ash-2-0">pg_ash 2.0</a>, <a href="/blog/20261208-monitoring-v4">Monitoring v4</a>, and <a href="/blog/20261209-cliffs-and-walls">Cliffs &amp; Walls</a>. Today we are putting the full loop together: <strong>Continuous Health Control</strong>, combining automated AI analysis with real human Postgres experts. We are also publishing our partner deep dive on <a href="https://clickhouse.com/blog/postgresai-clickhouse-managed-postgres">running PostgresAI on ClickHouse Managed Postgres</a>.</p>

<figure>
<video
  autoPlay
  muted
  loop
  playsInline
  controls
  preload="auto"
  poster="/assets/blog/20261210-health-control-v2-promo-poster.png"
  aria-label="Continuous Health Control overview: automated Issues from day one, Monday Weekly Health Reports (W001), Deep Checkups, human expert escalation, and full MCP and CLI parity across coding agents"
  style={{ display: 'block', width: '100%', aspectRatio: '16 / 9', objectFit: 'contain', borderRadius: '12px', border: '1px solid var(--pgai-block-border)' }}
>
  <source src="/assets/blog/20261210-health-control-v2-promo.mp4" type="video/mp4" />
</video>
<figcaption><strong>Continuous Health Control in action.</strong> From day-one automated Issues and Monday health reports to Deep Checkups, human expert reviews, and one-command agent handoff. Shown with anonymized <code>acme-billing-prod</code> screenshots.</figcaption>
</figure>

PostgresAI analyzes all your metrics across **AWS Aurora, AWS RDS, [ClickHouse Managed Postgres](/clickhouse), [Supabase](/supabase), and self-managed Postgres**, and we plan to connect even more managed Postgres platforms soon. Start a **14-day free trial** on your first plan (no credit card required on Starter or Growth) at [console.postgres.ai/addorg](https://console.postgres.ai/addorg).

</div>

<!--truncate-->

<div className="pgai-longread">

## Catching the earliest signs of unhealthiness

Every team we talk to already has monitoring dashboards. They still get paged at 3 a.m. by lock storms, creeping bloat, missed minor upgrades, or a hot table whose autovacuum fell behind three weeks ago.

Graphs wait for someone to look at them, and threshold alerts only fire after latency is already bad. Yesterday we launched [Cliffs & Walls](/blog/20261209-cliffs-and-walls) to forecast hard limits and performance cliffs weeks or months ahead, backed by our ongoing internal research across modern PostgreSQL versions (PG 14 through 19).

Continuous Health Control turns that early-warning signal into a daily operating loop. AI handles 24/7 scanning, correlation, and first-pass triage across your metrics; human Postgres experts step in on high-stakes change-risk reviews, complex lock or upgrade risks, and tricky root causes. The two amplify each other so you catch the earliest signs of unhealthiness before users feel anything.

## Automated Issues from day one

As soon as you connect a cluster, PostgresAI runs automated health checks across configuration, indexes, bloat, autovacuum, lock waits, and version posture. You do not need to write alert rules first.

Issues open right after setup and whenever suspicious behavior appears. Common triggers include:

- **Unpatched PostgreSQL CVEs (`A013`):** outdated minor versions with known security or data-corruption fixes.
- **Unused, redundant, or invalid indexes:** wasted disk, slower writes, and blocked HOT updates.
- **Suboptimal queries and query-plan regressions:** sudden jumps in execution time, buffer reads, or temp spilling.
- **Severe table and index bloat:** dead tuples piling up alongside long-running `xmin` horizon holders.
- **Heavyweight lock storms and `LWLock` contention:** blocking chains and fast-path or SLRU bottlenecks.
- **Risky default settings:** untuned autovacuum, missing logging, untuned checkpointer, and missing timeouts (`statement_timeout`, `lock_timeout`, `idle_in_transaction_session_timeout`).

PostgresAI files or updates each Issue in Console and notifies your team by email or Slack. Each Issue carries:

- **Evidence and provenance:** exact check code, affected relation or `queryid`, timestamps, and underlying metric snapshots.
- **Severity and blast radius:** what breaks if you ignore it, and how fast the trend is moving.
- **Concrete next steps:** exact SQL diagnostics, safe online remediation steps, and a one-click handoff to your AI coding agent.

<BlogFigure
  n={1}
  src="/assets/blog/20261210-health-control-v2-fig2-cve-checkup-light.png"
  darkSrc="/assets/blog/20261210-health-control-v2-fig2-cve-checkup-dark.png"
  alt="Automated A013 CVE triage Issue in PostgresAI Console for anonymized cluster acme-billing-prod showing severity, affected PostgreSQL version, security evidence, and recommended upgrade actions"
>

**Automated CVE triage Issue (`A013`, anonymized `acme-billing-prod`).** Opened automatically in Console with version provenance, affected CVE details, and concrete remediation steps.

</BlogFigure>

## Weekly Health Reports (`W001`)

Day-to-day alerts catch acute fires, while slow drift hides in the noise. Every Monday, PostgresAI generates a **Weekly Health Report (`W001`)** and delivers it to your inbox and Console.

Instead of forcing you to click through twenty charts, `W001` gives engineering leads and on-call engineers one structured brief covering the past seven days:

- **Per-second Active Session History (ASH/AAS):** weekly load profile, peak saturation windows, and dominant wait events with honest `CPU*` labels.
- **Top queries by `queryid`:** execution time, buffer reads, and WAL volume with week-over-week deltas so regressions stand out immediately.
- **Open Issues and hygiene drift:** newly opened findings, bloat growth on busy tables, and resolved items from the prior week.
- **One-command agent handoff:** pull the full report straight into your terminal with `npx pgai issues view <issue-id>` and let your coding agent draft the migration or index fix.

<BlogFigure
  n={2}
  src="/assets/blog/20261210-health-control-v2-email.png"
  alt="Monday Weekly Health Report W001 email delivered to Gmail for anonymized cluster acme-billing-prod showing executive health summary, ASH peak highlights, and direct links to Console Issues"
>

**Monday Weekly Health Report in your inbox (anonymized `acme-billing-prod`).** Every Monday morning, `W001` lands directly in email with key health highlights, regressions, and links into Console.

</BlogFigure>

<BlogFigure
  n={3}
  src="/assets/blog/20261210-health-control-v2-fig1-weekly-report-light.png"
  darkSrc="/assets/blog/20261210-health-control-v2-fig1-weekly-report-dark.png"
  alt="Weekly Health Report W001 in PostgresAI Console for anonymized cluster acme-billing-prod showing per-second Active Session History AAS summary, top queries by queryid with week-over-week deltas, and CLI agent handoff"
>

**Weekly Health Report (`W001`) in Console (anonymized `acme-billing-prod`).** Full ASH/AAS breakdown, week-over-week `queryid` deltas, and a one-command handoff for coding agents.

</BlogFigure>

## Deep Checkups (beta)

Automated checks catch known patterns continuously, while deeper architectural reviews need human judgment on top of full telemetry. Today we are opening **Deep Checkups (beta)** inside PostgresAI Console.

A Deep Checkup pairs our full automated checkup suite with a structured audit backed by PostgresAI experts. It reviews schema and index efficiency, vacuum and wraparound headroom, query plan stability, storage runway, and upgrade readiness across your cluster.

- **Included in Scale (`$512/mo`):** 2 Deep Checkups per month are included on the Scale plan.
- **Add more on any plan:** Teams on Starter, Growth, or Scale can purchase **+2 additional Deep Checkups for `$500`** as a one-off pack whenever a major release, traffic event, or migration is coming up.

## Human Escalation and change-risk reviews

AI agents excel at 24/7 scanning, telemetry correlation, and first-pass triage. When stakes are high, you still want a senior human Postgres engineer reviewing the plan before you touch production.

With Human Escalation, you can request **change-risk reviews (CR audits)** -- such as a 500 GiB `pg_repack` on `public.order_events`, a major-version upgrade, or a high-risk schema migration -- as well as deep incident forensics when a root cause is subtle.

From any Issue or Checkup in Console, escalate directly to a PostgresAI senior engineer. Our AI attaches the automated pre-flight analysis -- metrics, lock-impact checks, `EXPLAIN` plans, and cluster configuration -- so the human expert starts with complete evidence instead of asking you for ten screenshots. AI and human experts amplify each other: the machine does the heavy data gathering, and the engineer verifies the edge cases.

<BlogFigure
  n={4}
  src="/assets/blog/20261210-health-control-v2-fig3-human-escalation-light.png"
  darkSrc="/assets/blog/20261210-health-control-v2-fig3-human-escalation-dark.png"
  alt="Human Escalation change-request review thread in PostgresAI Console for anonymized cluster acme-billing-prod showing a 500 GiB pg_repack review on public.order_events with automated pre-flight checks and senior PostgresAI engineer sign-off"
>

**Human Escalation for a 500 GiB `pg_repack` (anonymized `acme-billing-prod`).** Automated pre-flight checks attach directly to the CR review thread on `public.order_events` so a PostgresAI senior engineer can verify lock behavior, disk headroom, and rollback steps before execution.

</BlogFigure>

On the Scale plan (`$512/mo`), human expert requests are answered within **24 business hours** (two requests per month included; additional packs of two for `$500`).

## Full MCP and CLI parity

Everything you see in PostgresAI Console is also available from your terminal and inside your AI coding agent. We built full parity across the `npx pgai` CLI and our MCP server so agents can read the same evidence your engineers read, without touching production table rows.

Supported surfaces include **Issues, Weekly Reports, Monitoring SQL, Dashboards, Projects, Billing, and Supabase**, working out of the box with **Antigravity, OpenCode, Claude Code, Codex, and Cursor**:

```bash
# Install Postgres 17-19 + PostgresAI skills for your agent
npx pgai skills

# Sign in and register the MCP server
npx pgai auth login
npx pgai mcp install

# Inspect open Issues and pull Monday's W001 report
npx pgai issues list
npx pgai issues view <issue-id>
```

Once connected, your agent can inspect an `A013` CVE finding, pull Monday's `W001` query deltas, verify wait events in `npx pgai mon sql`, and draft a verified PR against your application repository.

## Partner spotlight: ClickHouse Managed Postgres

Continuous Health Control works wherever your Postgres runs -- **AWS Aurora, AWS RDS, [ClickHouse Managed Postgres](/clickhouse), [Supabase](/supabase), and self-managed Postgres**, with more managed platforms on the way.

Today we also published a joint walkthrough on the ClickHouse blog: [PostgresAI on ClickHouse Managed Postgres](https://clickhouse.com/blog/postgresai-clickhouse-managed-postgres). If you run transactional workloads there, see our [PostgresAI for ClickHouse](/clickhouse) setup overview and read the guide to connect monitoring, ASH, and automated health checks in minutes.

## Get started today

Continuous Health Control is live today in PostgresAI Console:

1. **Start a 14-day free trial:** Create an organization at [console.postgres.ai/addorg](https://console.postgres.ai/addorg) (no credit card required on Starter or Growth) and connect Aurora, RDS, ClickHouse Managed Postgres, Supabase, or self-managed Postgres.
2. **Connect your AI coding agent:** Run `npx pgai skills` and `npx pgai mcp install` to bring Issues, `W001` Weekly Reports, and Monitoring SQL into Antigravity, OpenCode, Claude Code, Codex, or Cursor.
3. **Need a Deep Checkup or CR review?** Compare plans on [postgres.ai/pricing](/pricing), upgrade to Scale (`$512/mo`, 2 Deep Checkups included monthly), or grab a 2-pack for `$500` right from Console.

Follow the final day of Launch Week 2 at [postgres.ai/launch-week](/launch-week).

[![pgTrue fact-check](https://pgtrue.postgres.ai/badge/01a276e7-e8c4-78e1-a2bf-f19336c42d95/radar.svg?v=13)](https://pgtrue.postgres.ai/shared/brief/01a276e7-e8c4-78e1-a2bf-f19336c42d95)

</div>
