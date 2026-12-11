---
title: Walls and cliffs CLI, MCP, and test fixtures
sidebar_label: CLI, MCP, and fixtures
description: Run Walls and cliffs from npx pgai, call MCP tools from AI agents, and test all 25 walls and cliffs using built-in v4 monitoring fixtures.
---

# Walls and cliffs CLI, MCP, and test fixtures

Every check in Console runs through the same engine in `npx pgai` and the PostgresAI MCP server.

## CLI usage (`npx pgai@latest cliffs`)

### 1. Console monitoring mode (v4 DuckDB or legacy v3 VictoriaMetrics)

Pass `--org <alias>` (or `--org-id <id>` / `PGAI_ORG`) when using a global API token, and target a cluster with `--project <id|alias>` or `--instance <uuid>`. Cloud platform ceilings are auto-detected from monitoring telemetry and can be overridden with `--platform <type>` or `--storage-limit-gib <n>`.

```bash
# Full evaluation with 30 days of monitoring history (default)
npx pgai@latest cliffs --project prod-main --org acme --days 30

# Target a specific monitoring instance and include SAFE and UNKNOWN items
npx pgai@latest cliffs --instance <uuid> --org acme --all

# Machine-readable cliffs-and-walls/v1 JSON (includes projected cone points)
npx pgai@latest cliffs --project prod-main --org acme --json

# Ignore samples before a known scale-up or cleanup date
npx pgai@latest cliffs --project prod-main --org acme --since 2026-11-15

# Inspect one wall or cliff in detail (precursors, Buy runway, mitigation)
npx pgai@latest cliffs inspect W1_total_storage --project prod-main --org acme

# Simulate upgrading to Postgres 18 or 19
npx pgai@latest cliffs simulate --upgrade-to 19 --project prod-main --org acme
```

### 2. Zero-setup direct Postgres mode (`--db`)

Runs read-only structural and proximity checks directly against any Postgres 14–19 server inside `BEGIN READ ONLY` transactions with `SET LOCAL statement_timeout` (safe behind PgBouncer, Supabase Pooler, and RDS Proxy; works with a least-privilege `pg_monitor` role plus `SELECT` on user sequences for `W3_int4_pk_sequence`; requires no Console API key or `--org`):

```bash
npx pgai@latest cliffs --db "postgresql://postgres_ai_mon@host:5432/mydb" --all
npx pgai@latest cliffs inspect C1_lockmanager_fastpath --db "postgresql://..."
npx pgai@latest cliffs simulate --upgrade-to 19 --db "postgresql://..."
```

Set the password in `PGPASSWORD` or `~/.pgpass`, not in the URI.

### 3. Built-in v4 monitoring fixtures (`--fixture`)

Six deterministic v4 monitoring datasets cover every wall (W1–W11) and every performance cliff (C1–C14) so teams and CI can verify CLI and MCP output identically:

```bash
# List all 6 fixture scenarios
npx pgai@latest cliffs --list-fixtures

# Preview a specific scenario
npx pgai@latest cliffs --fixture rds-pg17-pressure
npx pgai@latest cliffs --fixture lock-and-slru-storm
npx pgai@latest cliffs --fixture storage-wal-replica-crisis
npx pgai@latest cliffs --fixture schema-memory-traps
npx pgai@latest cliffs --fixture pg19-upgraded-clean
npx pgai@latest cliffs --fixture early-history-4d
```

## MCP tools (`pgai mcp start`)

The PostgresAI MCP server exposes four Walls and cliffs tools for AI agents:

| Tool | Purpose |
|---|---|
| `list_walls_and_cliffs` | Evaluate all 11 walls and 14 cliffs for a project (supports `history_days`, `platform`, `include_safe`, `include_cone_points`). |
| `inspect_wall_or_cliff` | Deep-dive one wall or cliff by ID (`W1_total_storage`, `C1_lockmanager_fastpath`, etc.) with forecast cone, precursors, Buy runway math, and mitigation steps. |
| `simulate_upgrade_cliffs` | Compute exact walls eliminated and cliffs improved when upgrading to a target PG major version (`18` or `19`). |
| `query_monitoring` | Run ad-hoc read-only monitoring queries against v4 (`pgai-mon` DuckDB SQL) or legacy v3 (VictoriaMetrics PromQL) with automatic dialect detection. |
