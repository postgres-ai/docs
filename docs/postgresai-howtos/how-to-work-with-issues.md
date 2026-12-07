---
title: How to work with Issues
sidebar_label: Work with Issues
description: View, manage, and resolve issue reports in PostgresAI Console.
keywords:
  - "postgresai issues"
  - "issue reports"
  - "resolve in cursor"
---

# How to work with Issues

PostgresAI generates daily issue reports with detected problems and recommended actions for your Postgres databases. This guide shows how to view, manage, and resolve issues.

## Prerequisites

- A PostgresAI account with an active monitoring instance

## View issues in PostgresAI Console

Open [PostgresAI Console](https://console.postgres.ai/) and click **Issues** in the left sidebar to see all issue reports.

[![PostgresAI Console: Issues list with generated issue reports](/assets/install-postgres-ai-monitoring-from-postgresai-console/install-postgres-ai-monitoring-from-postgresai-console-10.png)](/assets/install-postgres-ai-monitoring-from-postgresai-console/install-postgres-ai-monitoring-from-postgresai-console-10.png)

## Manage an issue

Click an issue to open its details page. You can:

- **Assignees**: assign the issue to a team member.
- **Status & labels**: update status and labels as needed.
- **Resolve in Cursor**: open the issue in Cursor to work through the recommended steps in your AI-assisted workflow.

[![PostgresAI Console: Issue details page with assignees, status, and the Resolve in Cursor action](/assets/install-postgres-ai-monitoring-from-postgresai-console/install-postgres-ai-monitoring-from-postgresai-console-11.png)](/assets/install-postgres-ai-monitoring-from-postgresai-console/install-postgres-ai-monitoring-from-postgresai-console-11.png)

## Work with issues via CLI

You can also manage issues using the PostgresAI CLI (no global installation required):

```bash
# List open issues (add --status all to include closed ones)
npx pgai issues list

# View a specific issue
npx pgai issues view <issue_id>

# Post a comment
npx pgai issues post-comment <issue_id> "comment"
```

`issues list` shows open issues by default; pass `--status closed` or `--status all` for the rest. If you signed in with a global token (**All my organizations**), add `--org <alias>` or `--org-id <id>` to each command, or set `PGAI_ORG` — see [organization selection](/docs/reference-guides/postgresai-cli-reference#organization-selection).

By default, `issues` commands print human-friendly YAML when stdout is a terminal, and switch to JSON when piped or redirected. Force JSON explicitly with `--json` for scripting:

```bash
npx pgai issues list --json | jq '.[] | {id, title}'
```

See the [PostgresAI CLI reference](/docs/reference-guides/postgresai-cli-reference#command-issues) for the full `issues` command set (including `create`, `update`, action items, and file attachments).

## Integrate with AI coding tools

Issues can be resolved directly in AI coding tools that support MCP integration:

1. Install MCP: `npx pgai@rc mcp install`
2. Open the issue in your AI coding tool (Claude Code, Antigravity, Codex, Cursor, or OpenCode)
3. Follow the AI-guided steps to resolve the issue

See [How to install MCP](/docs/postgresai-howtos/how-to-install-mcp) for setup instructions.
