---
title: PostgresAI Platform overview
sidebar_label: Overview
slug: /platform
description: "Overview of the PostgresAI Console (Platform): unified control plane for Postgres monitoring, daily health checkups, Issues, and DBLab Engine."
---

The PostgresAI Platform ([PostgresAI Console](https://console.postgres.ai)) is the control plane for PostgresAI monitoring, automated daily checkups, tracked Issues, and DBLab Engine.

## What the Platform provides

- **Monitoring and daily checkups:** Centralized view of Postgres metrics, Active Session History (ASH), and daily checkup reports filed as tracked Issues.
- **DBLab Engine management:** Deploy and manage DBLab instances, view query optimization history from `pgai joe`, and inspect `EXPLAIN` plan visualizations (FlameGraph, Depesz, PEV2) inside a private workspace.
- **Access control and audit:** Per-organization and personal API tokens, role-based access, and [audit logs with SIEM forwarding](/docs/dblab-howtos/platform/audit-logs).
- **CLI and MCP integration:** Authenticate once with `npx pgai auth login` to query metrics (`pgai mon sql`), inspect Issues, run `pgai joe`, or connect AI coding agents over MCP.

## Getting started

Sign in at [console.postgres.ai](https://console.postgres.ai) with Google, GitHub, GitLab, or LinkedIn and create an organization.

- [Install PostgresAI monitoring](/docs/postgresai-howtos/install-postgres-ai-monitoring-from-postgresai-console)
- [Install DBLab Engine from PostgresAI Console](/docs/dblab-howtos/administration/install-dle-from-postgres-ai)
- [PostgresAI Platform security](/docs/platform/security)
- [Pricing](/pricing), [Terms of Service](/tos/), and [Privacy Policy](/privacy/)
