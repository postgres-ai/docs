---
title: Start using PostgresAI Platform
sidebar_label: Start using Platform
description: Sign in to the PostgresAI Console, create or join an organization, and connect PostgresAI monitoring or DBLab Engine.
---

Sign in to the [PostgresAI Console](https://console.postgres.ai/) using Google, GitHub, GitLab, or LinkedIn. By creating an account, you agree to the [PostgresAI Terms of Service](/tos/).

Create a new organization (representing your team or company), or ask a colleague to invite you to an existing one. All instances, tokens, monitoring data, and Issues live inside an organization.

From there, pick your starting point:

1. **PostgresAI monitoring:** Connect a Postgres cluster in minutes for continuous observability and daily checkups — see [Install monitoring from Console](/docs/postgresai-howtos/install-postgres-ai-monitoring-from-postgresai-console).
2. **DBLab Engine:** Provision instant thin clones for development, migration testing, and query tuning — see [Install DBLab from Console](/docs/dblab-howtos/administration/install-dle-from-postgres-ai) or the [DBLab tutorial](/docs/tutorials/database-lab-tutorial).
3. **CLI and AI agents:** Authenticate with `npx pgai auth login` to use [`pgai` CLI](/docs/postgresai-howtos/postgresai-cli), [`pgai joe`](/docs/postgresai-howtos/joe-cli), and [MCP](/docs/postgresai-howtos/how-to-install-mcp).

Self-hosted monitoring and DBLab keep database access inside your network; hosted monitoring connects with a read-only role and collects metadata only without reading table rows. Observed DBLab sessions (DB Migration Checker) send Postgres logs to the Platform. See [Platform security](/docs/platform/security) for details, or [contact us](/contact/) if you have questions.
