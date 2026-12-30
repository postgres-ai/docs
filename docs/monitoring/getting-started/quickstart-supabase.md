---
title: Quick start for Supabase
sidebar_label: Quick start for Supabase
sidebar_position: 8
keywords:
  - "PostgresAI for Supabase"
  - "Postgres monitoring for Supabase"
  - "PostgresAI checkup for Supabase"
  - "Supabase Grafana"
---

# Quick start guide for Supabase users

Set up [PostgresAI for Supabase](/supabase) monitoring for your Supabase databases using the built-in Supabase integration in
[PostgresAI Console](https://console.postgres.ai/).

## Overview

The Supabase integration uses OAuth to automatically discover your Supabase projects and provision
monitoring — no manual database credentials or network configuration required.

Choose **Starter ($16/cluster/month)**, **Growth ($128/cluster/month)**, or **Scale ($512/cluster/month)**. All three include Full monitoring, Checkup reports, agent workflows, issues and action plans, email and Slack notifications when PostgresAI opens or updates an issue, and async support.

- **Starter ($16/cluster/month)** covers the primary node with **14-day retention**, Console dashboards, and no included expert requests (**14-day free trial on first plan · no card required**).
- **Growth ($128/cluster/month)** covers the primary node with **90-day retention**, Console dashboards, [Trend analysis (Performance Cliffs and Walls)](/docs/monitoring/cliffs-and-walls), and no included expert requests (**14-day free trial on first plan · no card required**).
- **Scale ($512/cluster/month)** runs on a dedicated server and covers one primary + up to 5 replicas in one cluster with **13-month retention**, Grafana dashboards, [Trend analysis (Performance Cliffs and Walls)](/docs/monitoring/cliffs-and-walls), and two human expert requests per month on two topics (**14-day free trial on first plan · no card required**). Scale responses are within 24 business hours, with a one-week issue conversation.

Free trials are for an organization's first monitoring plan: one per organization, user and database. An upgrade from Starter or Growth ends any trial and bills the new plan at once.

All self-serve plans offer two additional expert requests for $500 as a one-off pack; [contact us](/contact) for pack terms.

Included monthly expert requests expire at month end and do not roll over or accumulate. Purchased-pack terms are separate; [contact us](/contact) for details.

Partner-sponsored organizations use Scale with **Billed to partner**. A Supabase referral alone does not mean your organization is sponsored. Self-paying organizations choose and pay for their own plan.

## Prerequisites

1. A [Supabase](https://supabase.com/) account with at least one project.
2. A [PostgresAI Console](https://console.postgres.ai/) account. Sign up with Google, LinkedIn,
   GitHub, or GitLab.
3. An organization in PostgresAI Console.
   [Create one](https://console.postgres.ai/addorg) if you don't have one yet.
4. A payment method on file (optional for the 14-day **Starter**, **Growth**, or **Scale** free trial; trials are for a first plan only). In your organization, open **Billing**,
   click **Edit payment methods**, and add a card in the Stripe portal.

## Step 1. Start the Supabase setup

In PostgresAI Console, open **DB health -> Monitoring instances** and click **Connect Supabase** (or **Continue with Supabase** when entering setup from a plan). If you already have monitoring instances, click **Create** instead and pick Supabase after choosing the plan.

[![PostgresAI Console: Getting started page with the Connect Supabase button](/assets/supabase-monitoring/supabase-monitoring-1.png)](/assets/supabase-monitoring/supabase-monitoring-1.png)

## Step 2. Choose your plan

Choose **Starter**, **Growth**, or **Scale** on the monitoring plan page. All three use the same monitoring product; retention, node coverage, dashboards, and expert allowance differ. Enterprise customers can [contact us](/contact).

See [Pricing](/pricing) for the comparison. The selected plan is carried through setup. Partner-sponsored organizations see Scale billed to their partner instead of self-pay prices.

## Step 3. Authorize Supabase access

During setup, you are redirected to Supabase to authorize PostgresAI.

Review the requested permissions and select the organization you want to monitor, then click
**Authorize PostgresAI**.

PostgresAI asks for three scopes: **Projects:read**, **Database:write** and **Secrets:read**.

Supabase asks for Database write access because PostgresAI creates the monitoring role through the
Supabase Management API. For host stats, PostgresAI also reads the project's secret key on demand.
It never stores the key, and each use is audit-logged.

[![Supabase OAuth: Authorize API access for PostgresAI](/assets/supabase-monitoring/supabase-monitoring-3.png)](/assets/supabase-monitoring/supabase-monitoring-3.png)

## Step 4. Select projects and deploy

After authorization, you are returned to PostgresAI Console.

1. In **Billing & plan**, confirm your selected plan and payment method (or partner sponsorship).
2. In **Supabase project**, select the **Organization** and check the **Projects to monitor**.
3. On **Scale**, optionally expand **Advanced setup** to choose the cloud provider or cloud region. Starter and Growth run on the PostgresAI shared monitoring machine.
4. Click **Start 14-day free trial & install** (or **Continue & install monitoring**; with several projects, **Continue & install (N projects)**). The free trial covers one project.

[![Set up Supabase monitoring: billing, organization, and project selection](/assets/supabase-monitoring/supabase-monitoring-4.png)](/assets/supabase-monitoring/supabase-monitoring-4.png)

*Screenshot from an earlier Console version; field and button labels now match the steps above.*

:::tip
PostgresAI automatically creates a dedicated monitoring user in your Supabase database and deploys
the monitoring stack. No manual database setup is required.
:::

## Step 5. Wait for deployment

After starting installation, the monitoring stack is provisioned and configured. On **Starter** and **Growth**, your database is placed directly on the PostgresAI shared monitoring machine and opens in Console without waiting for a dedicated VM. If the shared machine is full, your database waits in line and starts as soon as a slot frees. On **Scale**, track progress on the installation page:

1. Provisioning VM
2. Waiting for SSH
3. Installing base packages
4. Starting monitoring services
5. Finishing setup

[![Monitoring installation progress page](/assets/supabase-monitoring/supabase-monitoring-5.png)](/assets/supabase-monitoring/supabase-monitoring-5.png)

While waiting, you can set up the CLI tools:

```bash
# Authenticate
npx pgai auth login

# Install Apache 2.0 Postgres 17-19 + PostgresAI agent skills
npx pgai skills

# Set up MCP for your AI coding tool (Claude Code, Antigravity, Codex, Cursor, or OpenCode)
npx pgai mcp install
```

## Step 6. Open your dashboards

Starter and Growth users: open **DB health -> Dashboards** in Console for live ASH and AAS charts, then continue to **Step 8** to review prioritized issues. Dedicated Grafana dashboards are included in Scale only.

For Scale, once the deployment completes, the page shows **Deployment completed successfully!** Click
**Monitoring dashboards** to open your dedicated Grafana.

## Step 7. Open Grafana dashboards (Scale only)

If Grafana asks you to sign in, click **Sign in with PostgresAI**. There is no separate Grafana password to save.

[![Grafana login page with Sign in with PostgresAI button](/assets/supabase-monitoring/supabase-monitoring-7.png)](/assets/supabase-monitoring/supabase-monitoring-7.png)

Start with **01. Single node performance overview (high-level)** for a high-level health check of
your Supabase database. Key panels to check first:

1. **Active session history (ASH)** — wait events over time
2. **Sessions** — active, idle, and idle in transaction connections
3. **TPS** — transactions per second
4. **QPS** — queries per second

## Step 8. Review first issues

Monitoring is ready about 10 minutes after installation starts, and the first issues arrive within about 30 minutes. Navigate to
**Issues** in PostgresAI Console to see detected problems and recommended actions.

After the first checkup, a checkup runs every day. Each issue covers one checkup type: a later
daily checkup does not open a second issue of the same type, and does not reopen one you closed.
Every Monday (from 15:00 UTC), a weekly review issue arrives with the week's verdict, actions and
top queries.

[![PostgresAI Console: Issues page with auto-generated reports](/assets/supabase-monitoring/supabase-monitoring-8.png)](/assets/supabase-monitoring/supabase-monitoring-8.png)

Common issues detected automatically include:

- **Redundant indexes** — duplicate indexes wasting storage
- **Unused indexes** — indexes that are never scanned
- **Invalid indexes** — indexes that failed to build
- **Autovacuum tuning** — recommended configuration changes
- **Minor version updates** — available PostgreSQL updates

See [How to work with issues](/docs/postgresai-howtos/how-to-work-with-issues) for details on
managing issues, assigning team members, and integrating with AI coding tools.

## Next steps

- [PostgresAI for Supabase overview](/supabase) -- architecture, ASH panels, and FAQ
- [Dashboard guide](/docs/monitoring/dashboards/) — complete dashboard reference
- [PostgresAI CLI](/docs/postgresai-howtos/postgresai-cli) — CLI setup and commands
- [MCP integration](/docs/postgresai-howtos/how-to-install-mcp): set up MCP for Antigravity,
  Claude Code, Codex, Cursor, OpenCode, or other AI coding tools

## FAQ

### What database role is created and what permissions does it have?

Supabase setup creates, through the Supabase Management API:

- the role `postgres_ai_mon`, a member of `pg_monitor`;
- the schema `postgres_ai`;
- the extension `pg_stat_statements`, if it is not there yet;
- the views `postgres_ai.pg_statistic` and `public.pg_statistic`;
- the `SECURITY DEFINER` function `postgres_ai.table_describe`.

The CLI prints the SQL of the same steps for other databases (there, `table_describe` is
`SECURITY INVOKER` and there is no `public.pg_statistic`):

```bash
npx pgai prepare-db --print-sql
```

`npx pgai unprepare-db` drops the role, the `postgres_ai.pg_statistic` view and the
`table_describe` function. It leaves the `postgres_ai` schema, `public.pg_statistic` and
`pg_stat_statements` in place.

### What data is collected from my database?

Metadata: system view statistics, wait events, object names, and query texts with `$1`, `$2` in
place of parameters. No table data and no application data.

One exception is on by default: the health check includes the first 500 characters of the query
that holds the xmin horizon, as written, so it can contain literal values. Set
`postgresai.capture_query_preview=off` to disable it.

For host stats, PostgresAI reads the project's secret key on demand, never stores it, and logs
each use.

To review exactly what metrics are collected, examine the metric definitions:

- **Monitoring v4 metric definitions**:
  [mon/metrics.yml](https://gitlab.com/postgres-ai/postgresai/-/blob/main/mon/metrics.yml)

See also: [data privacy details](/docs/monitoring/#data-privacy-metadata-only).
