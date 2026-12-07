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
