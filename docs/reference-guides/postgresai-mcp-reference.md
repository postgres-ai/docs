---
title: PostgresAI MCP reference
sidebar_label: PostgresAI MCP
hide_table_of_contents: true
description: "Interactive Model Context Protocol (MCP) reference for DBLab 5, Joe, and PostgresAI Console: --surface options, all 35 tool schemas, safety hints, scopes, and client config generator."
keywords:
  - "postgresai mcp"
  - "dblab mcp"
  - "joe mcp"
  - "mcp server"
  - "claude code postgres"
  - "antigravity postgres"
  - "codex postgres"
  - "cursor postgres"
  - "opencode postgres"
  - "streamable http mcp"
---

import McpReference from '@site/src/components/McpReference';

:::info Pre-release (DBLab v5 beta)
The 18 DBLab 5 and Joe MCP tools (`--surface dblab` and `--surface all`) and `mcp serve` ship in DBLab 5 pre-release. No `pgai` build on npm has them or the `--surface` option yet. Until one is published, the `npx pgai@beta` commands on this page fail. The 17 Console and monitoring tools (`--surface monitoring` / `pgai`) are available today in `npx pgai`.
:::

The PostgresAI CLI ships an MCP (Model Context Protocol) server that exposes DBLab 5 branching, migration verification, embedded Joe query optimization, and PostgresAI Console monitoring tools to AI coding agents.

You can run the server over local stdio (`npx pgai@beta mcp start`) for desktop and CLI agents, or over Streamable HTTP authenticated with your account `PGAI_API_KEY` bearer token (`npx pgai@beta mcp serve`) for cloud agents.

## Tool surfaces (`--surface`)

Control which tools an agent sees by passing `--surface` to `mcp start` or `mcp install`:

| `--surface` value | Tools exposed | Use case |
| --- | --- | --- |
| `monitoring` (alias `pgai`, default) | 17 Console and monitoring tools (`mon_sql`, issues, comments, action items, checkup reports, files, monitoring deploy) | Observability, health checks, and incident triage |
| `dblab` | 18 DBLab 5 and Joe tools (`dblab_*`, `joe_*`) | Engine discovery, thin cloning, PG 18 subclones, snapshots, checkpoints, migration verification/analysis, schema diff, logical CDC, masking, ZFS pull/push, governance, Supabase previews, and Joe sessions/optimization |
| `all` | All 35 tools (`monitoring` + `dblab`) | Full database engineering workflow in one MCP server |

## Safety annotations and scopes

Every tool publishes MCP annotations (`readOnlyHint`, `destructiveHint`, `idempotentHint`) so MCP clients can prompt before destructive actions:

- **Tools declaring `destructiveHint: true` (13 of 35)**: `dblab_branch`, `dblab_clone`, `dblab_snapshot`, `dblab_subclone`, `dblab_checkpoint`, `dblab_verify_migration`, `dblab_cdc`, `dblab_pull`, `dblab_supabase`, `joe_sessions`, `joe_exec`, `joe_optimize`, and `download_file` (which writes files to disk).
- **Read-only tools (`readOnlyHint: true`)**: `dblab_probe`, `dblab_status`, `dblab_diff`, `dblab_masking`, `mon_sql`, `list_issues`, `view_action_item`, `list_action_items`, `list_reports`, `list_report_files`, and `get_report_data`.
- `dblab_verify_migration` supports both `mode: "verify"` (runs against a clone) and `mode: "analyze"` (read-only static analysis via `/verify-migration/analyze`).

On the hosted Streamable HTTP server (`npx pgai@beta mcp serve`), every valid `PGAI_API_KEY` carries both `dblab:read` and `dblab:write` scopes today. A key cannot be limited to read-only tools: any key can call `joe_exec`, the delete actions, `dblab_supabase` `auth_as`, and `dblab_cdc` start/stop. The per-call scope split below is planned and is not enforced yet:

- `dblab:read` (planned): required to connect and to call read-only tools (`dblab_probe`, `dblab_diff`, `dblab_status`, `dblab_masking`), `dblab_verify_migration` with `mode: "analyze"`, `dblab_pull` read actions (`remotes_list`, `manifest`, or `sync`/`push` with `dry_run: true`), or read actions (`list`, `get`, `status`, `log`, `format`, `check`, `history`, `policy_get`, `provenance`, `evaluate`).
- `dblab:write` (planned): required for mutations, SQL execution on clones, and credential minting (`dblab_verify_migration` with `mode: "verify"`, `joe_explain`, `joe_exec`, `joe_optimize` with `action: "run"`, and mutating actions on `dblab_branch`, `dblab_clone`, `dblab_snapshot`, `dblab_subclone`, `dblab_checkpoint`, `dblab_cdc`, `dblab_pull`, `dblab_governance`, `dblab_supabase`, and `joe_sessions`).

## Local stdio vs hosted Streamable HTTP

- **Local stdio (`npx pgai@beta mcp start`)**: runs inside your machine alongside Cursor, Claude Code, Codex, Antigravity, or OpenCode. Supports both PostgresAI Cloud (`PGAI_API_KEY`) and direct engine access (`DBLAB_ENGINE_URL` + `DBLAB_TOKEN`), plus local-only features (`bind_worktree`, direct clone `dsn`, and `jwt_claims` RLS passes).
- **Hosted Streamable HTTP (`npx pgai@beta mcp serve`)**: implements the MCP Streamable HTTP transport (`POST/GET/DELETE /mcp`). Clients send `Authorization: Bearer <token>` using your PostgresAI account `PGAI_API_KEY` (the server also publishes RFC 9728 metadata at `/.well-known/oauth-protected-resource/mcp`). Local-only features (`dsn`, `bind_worktree`, `inspect_locally`) are disabled on the hosted surface. Put a TLS reverse proxy in front before exposing `mcp serve` beyond `127.0.0.1`.

## Interactive client config generator and tool explorer

<McpReference />

## Related guides

- [How to install MCP for AI coding tools](/docs/postgresai-howtos/how-to-install-mcp)
- [PostgresAI CLI reference](/docs/reference-guides/postgresai-cli-reference)
- [DBLab 5 overview](/docs/database-lab/dblab-5-overview)
