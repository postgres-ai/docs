---
title: How to install MCP for AI coding tools
sidebar_label: Install MCP
description: Install MCP integration for Claude Code, Antigravity, Codex, Cursor, and OpenCode.
keywords:
  - "pgai mcp"
  - "postgresai mcp"
  - "mcp integration"
  - "claude code"
  - "antigravity"
  - "codex"
  - "cursor"
  - "opencode"
---

# How to install MCP for AI coding tools

MCP (Model Context Protocol) lets AI coding tools interact with PostgresAI services, including Console monitoring, issues, reports, and (in DBLab 5 beta) thin clones and embedded Joe query optimization. This guide shows how to install the PostgresAI MCP server with `npx pgai` (no global installation required).

For interactive JSON config generation and the complete schema of every tool, see the [PostgresAI MCP reference](/docs/reference-guides/postgresai-mcp-reference).

## Supported tools

- **Claude Code** (`claude-code`, alias `claude`)
- **Antigravity** (`antigravity`, alias `agy`)
- **Codex** (`codex`)
- **Cursor** (`cursor`)
- **OpenCode** (`opencode`)

## Prerequisites

- **Node.js 18+** (for `npx`)
- One authentication mode:
  - **PostgresAI Cloud**: run `npx pgai auth login` (works for monitoring, Console issues/reports, and Cloud-proxied DBLab instances).
  - **Direct local or self-hosted DBLab 5 engine (beta)**: export `DBLAB_ENGINE_URL` and `DBLAB_TOKEN` (no Cloud account required when using `--surface dblab`).

## Authenticate

```bash
npx pgai auth login
```

This opens your browser to sign in and stores your API key in `~/.config/postgresai/config.json`.

## Install MCP

The five-client installer is available in **pgai 4.0.0-rc.9+**.

:::note Prerelease installation

Use `npx pgai@rc mcp install` while npm's `latest` tag is 4.0.0-rc.6; `rc` provides the five-client installer. To pin the installer, use <code>npx pgai<span>@</span>4.0.0-rc.9 mcp install</code>.

Older installers can register a transient `~/.npm/_npx/...` executable path that breaks after cache cleanup. Rerun the installer below to replace that entry.

For Claude Code, remove the existing user-scoped entry first: `claude mcp add` exits with an error if `postgresai` already exists.

```bash
claude mcp remove -s user postgresai
npx pgai@rc mcp install claude-code
```

:::

Run the following command to configure MCP for your AI coding tool:

```bash
npx pgai@rc mcp install
```

Without arguments, `mcp install` prints a numbered menu and asks you to pick a tool:

```
Available AI coding tools:
  1. Cursor
  2. Claude Code
  3. Antigravity
  4. Codex
  5. OpenCode
Select your AI coding tool (1-5):
```

To skip the prompt, pass the client name as an argument:

```bash
npx pgai@rc mcp install <client>
```

| Client | CLI argument / alias | What `npx pgai@rc mcp install` does |
|--------|----------------------|----------------------------------|
| Claude Code | `claude-code` (alias `claude`) | Runs `claude mcp add -s user postgresai -- npx -y pgai mcp start` |
| Antigravity | `antigravity` (alias `agy`) | Writes `mcpServers.postgresai` to `~/.gemini/config/mcp_config.json` |
| Codex | `codex` | Runs `codex mcp add postgresai -- npx -y pgai mcp start` |
| Cursor | `cursor` | Writes `mcpServers.postgresai` to `~/.cursor/mcp.json` |
| OpenCode | `opencode` | Writes `mcp.postgresai` to `~/.config/opencode/opencode.json` |

:::note Zero global installation required

`npx pgai@rc mcp install` registers `npx -y pgai mcp start` in your client configuration. You do not need to install `postgresai` globally, and the client starts the MCP server cleanly without pinning a transient cache path.

:::

### DBLab 5 beta tool surfaces (`--surface`)

In DBLab 5 pre-release, pass `--surface` to choose which tools the MCP client loads:

- `--surface all`: all 37 tools (18 DBLab 5 and Joe tools plus 19 Console/monitoring tools).
- `--surface dblab`: only the 18 DBLab 5 and Joe tools (`dblab_*`, `joe_*`).
- `--surface monitoring` (alias `pgai`, default when omitted): only the 19 Console and monitoring tools.

```bash
npx pgai@beta mcp install claude-code --surface all
```

The installer writes `npx -y pgai mcp start --surface all`. No `pgai` build on npm has the `--surface` option yet. Until one is published, `mcp install --surface` and the entry it adds both fail.

## Verify installation

After installation, restart your AI coding tool. The default PostgresAI MCP server exposes 19 Console and monitoring tools in six groups (and 18 additional DBLab 5 and Joe tools with `--surface dblab` or `--surface all`; see the [`mcp` section of the CLI reference](/docs/reference-guides/postgresai-cli-reference#command-mcp) and the [PostgresAI MCP reference](/docs/reference-guides/postgresai-mcp-reference) for full details):

- **Organizations:** `orgs_list` -- list organizations the current API token can reach (useful first with a global token to discover `org_id` values).
- **Issues:** `list_issues`, `view_issue`, `create_issue`, `update_issue`, `post_issue_comment`, `update_issue_comment` -- browse and manage issues and their comments in PostgresAI Console.
- **Action items:** `list_action_items`, `view_action_item`, `create_action_item`, `update_action_item` -- manage action items on an issue (including the approval workflow).
- **Reports:** `list_reports`, `list_report_files`, `get_report_data` -- list and read checkup reports stored in PostgresAI Console.
- **Monitoring:** `deploy_monitoring`, `mon_sql`, `mon_dashboard` -- deploy PostgresAI Cloud monitoring for a database, run read-only DuckDB SQL over monitoring telemetry, and inspect Monitoring v4 dashboards or panels by Console URL or flags.
- **Files:** `upload_file`, `download_file` -- upload local files to PostgresAI storage and download them back.
- **DBLab 5 and Joe (beta, `--surface dblab` or `all`):** `dblab_probe`, `dblab_status`, `dblab_branch`, `dblab_clone`, `dblab_snapshot`, `dblab_subclone`, `dblab_checkpoint`, `dblab_verify_migration`, `dblab_diff`, `dblab_cdc`, `dblab_masking`, `dblab_pull`, `dblab_governance`, `dblab_supabase`, `joe_sessions`, `joe_explain`, `joe_exec`, `joe_optimize`.

To check the install landed, inspect your client config file. For Cursor (`~/.cursor/mcp.json`) or Antigravity (`~/.gemini/config/mcp_config.json`):

```bash
cat ~/.cursor/mcp.json
```

You should see a `postgresai` entry under `mcpServers` with `"command": "npx"` and `"args": ["-y", "pgai", "mcp", "start"]`.

If you authenticated with a global token (**All my organizations**), every organization-scoped tool call needs an `org_id` argument; the server does not assume an organization (exception: `mon_dashboard` with a Console dashboard `url` does not need `org_id`; it uses `org_id`, then `PGAI_ORG` / `PGAI_ORG_ID`, then the organization alias in the URL). Call `orgs_list` or run `npx pgai orgs` to list the IDs your token can reach.

## Manual configuration

If you prefer to configure MCP by hand:

### Claude Code and Codex

```bash
# Claude Code
claude mcp add -s user postgresai -- npx -y pgai mcp start

# Codex
codex mcp add postgresai -- npx -y pgai mcp start
```

### Cursor and Antigravity

Add a `postgresai` entry under `mcpServers` in `~/.cursor/mcp.json` (Cursor) or `~/.gemini/config/mcp_config.json` (Antigravity):

```json
{
  "mcpServers": {
    "postgresai": {
      "command": "npx",
      "args": ["-y", "pgai", "mcp", "start"]
    }
  }
}
```

### OpenCode

Add a `postgresai` entry under `mcp` in `~/.config/opencode/opencode.json`:

```json
{
  "mcp": {
    "postgresai": {
      "type": "local",
      "command": ["npx", "-y", "pgai", "mcp", "start"],
      "enabled": true
    }
  }
}
```

OpenCode uses `environment` for environment overrides, not `env` (used by `mcpServers` clients).

See the [`mcp install` section of the CLI reference](/docs/reference-guides/postgresai-cli-reference#mcp-install) for environment overrides (such as pointing to a non-production endpoint).

## Hosted Streamable HTTP for cloud agents (DBLab 5 beta)

For cloud agents that cannot spawn a local stdio process, `npx pgai@beta mcp serve` exposes the 18 DBLab and Joe tools over Streamable HTTP. No `pgai` build on npm has `mcp serve` yet, so this command fails until one is published:

```bash
npx pgai@beta mcp serve --host 127.0.0.1 --port 8787 --surface dblab \
  --resource-url https://mcp.example.com/mcp
```

Bearer tokens sent in `Authorization: Bearer <token>` are verified against PostgresAI using your account `PGAI_API_KEY` (the server also publishes RFC 9728 metadata at `/.well-known/oauth-protected-resource/mcp`). Every valid key carries both `dblab:read` and `dblab:write` scopes today, so a key cannot be limited to read-only tools. Place a TLS reverse proxy in front of `127.0.0.1:8787` before exposing it beyond localhost.

## Next steps

- [PostgresAI MCP reference](/docs/reference-guides/postgresai-mcp-reference) -- interactive config generator and schemas for all 35 tools
- [How to work with issues](/docs/postgresai-howtos/how-to-work-with-issues) -- manage issue reports in AI coding tools
- [How to verify database migrations](/docs/database-lab/how-to-verify-migrations) -- pre-release DBLab 5 migration gate
- [How to use embedded Joe](/docs/database-lab/how-to-use-embedded-joe) -- pre-release DBLab 5 query optimization workflow
