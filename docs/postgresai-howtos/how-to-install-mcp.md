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

MCP (Model Context Protocol) lets AI coding tools interact with PostgresAI services. This guide shows how to install the PostgresAI MCP server with `npx pgai` (no global installation required).

## Supported tools

- **Claude Code** (`claude-code`, alias `claude`)
- **Antigravity** (`antigravity`, alias `agy`)
- **Codex** (`codex`)
- **Cursor** (`cursor`)
- **OpenCode** (`opencode`)

## Prerequisites

- **Node.js 18+** (for `npx`)
- Authenticated with PostgresAI (see below)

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

## Verify installation

After installation, restart your AI coding tool. The PostgresAI MCP server exposes 17 tools in five groups (see the [`mcp` section of the CLI reference](/docs/reference-guides/postgresai-cli-reference#command-mcp) for full details):

- **Issues:** `list_issues`, `view_issue`, `create_issue`, `update_issue`, `post_issue_comment`, `update_issue_comment` — browse and manage issues and their comments in PostgresAI Console.
- **Action items:** `list_action_items`, `view_action_item`, `create_action_item`, `update_action_item` — manage action items on an issue (including the approval workflow).
- **Reports:** `list_reports`, `list_report_files`, `get_report_data` — list and read checkup reports stored in PostgresAI Console.
- **Monitoring:** `deploy_monitoring`, `mon_sql` — deploy PostgresAI Cloud monitoring for a database and run read-only DuckDB SQL over monitoring telemetry.
- **Files:** `upload_file`, `download_file` — upload local files to PostgresAI storage and download them back.

To check the install landed, inspect your client config file. For Cursor (`~/.cursor/mcp.json`) or Antigravity (`~/.gemini/config/mcp_config.json`):

```bash
cat ~/.cursor/mcp.json
```

You should see a `postgresai` entry under `mcpServers` with `"command": "npx"` and `"args": ["-y", "pgai", "mcp", "start"]`.

If you authenticated with a global token (**All my organizations**), every organization-scoped tool call needs an `org_id` argument; the server does not assume an organization. Run `npx pgai orgs` to list the IDs your token can reach.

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

## Next steps

- [How to work with issues](/docs/postgresai-howtos/how-to-work-with-issues) — manage issue reports in AI coding tools
