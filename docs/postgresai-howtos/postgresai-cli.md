---
title: PostgresAI CLI
sidebar_label: PostgresAI CLI
description: Use the pgai CLI with npx for authentication, MCP integration, PromQL queries, and issues management.
keywords:
  - "pgai cli"
  - "postgresai cli"
  - "postgresai monitoring cli"
  - "mcp"
  - "claude code"
  - "antigravity"
  - "codex"
  - "cursor"
  - "opencode"
---

## Reference

- [PostgresAI CLI reference](/docs/reference-guides/postgresai-cli-reference)

## Run without installing

Run `pgai` commands directly with `npx` (requires Node.js 18+; no global installation needed):

```bash
npx pgai --help
```

If you use Bun, `bunx pgai` works the same way. On macOS, you can also install the binary via Homebrew:

```bash
brew tap postgres-ai/tap https://gitlab.com/postgres-ai/homebrew-tap.git
brew install postgresai
```

## Authenticate

Authenticate via browser and store the API key locally:

```bash
npx pgai auth login
```

`npx pgai login` is a short alias for `npx pgai auth login`, with the same options.

In the browser, pick one organization, or **All my organizations** to get a
global token that works across all of them. With a global token, add
`--org <alias>` or `--org-id <id>` (or set `PGAI_ORG`) to organization-specific
commands, and run `npx pgai orgs` to list the organizations it can reach. See
[organization selection](/docs/reference-guides/postgresai-cli-reference#organization-selection).

## Install MCP (Claude Code, Antigravity, Codex, Cursor, OpenCode)

Install MCP integration for your AI coding tool:

```bash
npx pgai@rc mcp install
```

See [How to install MCP](/docs/postgresai-howtos/how-to-install-mcp) for supported clients and manual configuration snippets.

## Inspect Monitoring v4 dashboards

Fetch a Monitoring v4 dashboard or single panel (time-series digest plus server-filled DuckDB SQL) by pasting an organization-level Console dashboard URL (`/<org>/monitoring/instances/<uuid>/dashboards/<uid>`) or passing explicit flags. The CLI rejects project-level URLs. On a project page, use the URL from **Work with AI**.

```bash
# Paste an organization-level Console dashboard or panel URL
npx pgai mon dashboard "https://console.postgres.ai/acme/monitoring/instances/<uuid>/dashboards/lock-contention?from=now-6h&to=now&panel=1"

# Or target by flags and output structured JSON
npx pgai mon dashboard --org acme --project my-db --uid lock-contention --panel 1 --var db_name=app --json
```

On a Monitoring v4 dashboard in PostgresAI Console, click **Work with AI** to open a dialog with a ready-to-paste prompt, then click **Copy**. Paste the prompt into your AI coding tool. The tool runs `npx pgai mon dashboard` with the dashboard URL. Use the returned SQL for follow-ups with [`npx pgai mon sql`](/docs/monitoring/sql-reference). See [`mon dashboard` in the CLI reference](/docs/reference-guides/postgresai-cli-reference#subcommand-mon-dashboard) for all flags and MCP parameters.

## Query metrics with PromQL

Run a PromQL query on a monitoring instance's metric store:

```bash
npx pgai promql 'up' --project <project>
```

The platform queues the query and the instance answers on its next poll, so the first answer can
take up to about 10 minutes; follow-ups within a minute are fast. Options, prerequisites, and
output: [`promql` in the CLI reference](/docs/reference-guides/postgresai-cli-reference#command-promql).

## Work with issues

List open issues (pass `--status closed` or `--status all` for the rest):

```bash
npx pgai issues list
```

View a specific issue:

```bash
npx pgai issues view <issue_id>
```

Post a comment:

```bash
npx pgai issues post-comment <issue_id> "<comment>"
```
