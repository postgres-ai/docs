---
title: DBLab Engine user interface
sidebar_label: DBLab UI
description: "DBLab 5 Agent Studio UI and PostgresAI Platform Console embedding: manage branches, thin clones, checkpoints, embedded Joe sessions, migration verdicts, CDC masking, and Supabase preview stacks."
keywords:
  - "DBLab Engine UI"
  - "DBLab 5 Agent Studio"
  - "DLE user interface"
  - "Built-in DBLab UI"
---

:::info DBLab 4.2 (stable) vs DBLab 5 (pre-release)
The Agent Studio UI described below ships in **DBLab 5 pre-release**. No `pgai` build on npm has the DBLab 5 commands yet. DBLab 4.2 deployments continue to run the classic embedded DBLab 4.x UI on port `2346` with the same `embeddedUI` configuration and SSH tunnel access pattern.
:::

DBLab 5 ships a modernized **Agent Studio UI** as an automatically managed satellite container alongside `dblab-server`. When connected to PostgresAI Platform Console, the same workflows appear inside the multi-instance Console with SSO, RBAC, personal tokens, and audit logs. See the [Pricing page](/pricing) for edition differences.

![DBLab 5 Agent Studio UI](/assets/database-lab/v5/agent-studio-overview.png)

## What the DBLab 5 UI includes

- **Overview and parity health**: pool usage, snapshot freshness, retrieval status, Postgres/glibc parity report, and `/api/v5/capabilities` matrix.
- **Branches, clones, and checkpoints**: create thin clones, inspect connection details, take sub-second checkpoints, rewind clones on the same DSN, and manage PG 18 subclones.
- **Embedded Joe workbench**: run `EXPLAIN (ANALYZE, BUFFERS)` and `CREATE INDEX` experiments across persistent per-user sessions, inspect buffers-first plans, and review command history.
- **Migration verification and schema diff**: run migration SQL against a clone, inspect lock durations, table rewrites, hazards, and schema/data diffs.
- **Logical CDC and PII masking**: inspect replication lag, `SlotGuard` status, `fail_closed` quarantined columns, and approve reviewed columns.
- **Supabase preview stacks and ZFS remotes**: manage per-branch Supabase companion stacks (including `--pii-isolated` status and Mailpit inbox) and bidirectional ZFS pull/push remotes.
- **Embedded Scalar OpenAPI 3.1 viewer**: explore and test all `/api/v5/*` endpoints directly at `:2345` or `:2346/api`.

## How it works

`dblab-server` starts the embedded UI container automatically on startup, reloads it whenever `embeddedUI` settings change in `server.yml`, and stops it cleanly during engine shutdown.

## Accessing the UI

By default, the embedded UI container binds to `127.0.0.1:2346` over HTTP for local access. For remote access, always use an SSH tunnel or a TLS-terminating reverse proxy (NGINX, Caddy, or Envoy).

Authentication options:

- **Verification token** (`server.verificationToken` in `server.yml`): used on standalone DBLab CE and SE engines.
- **Personal tokens and SSO**: available when registered with PostgresAI Platform Console (DBLab EE).

Running with an empty `verificationToken` disables UI authentication and is strongly discouraged outside isolated local development.

## Platform Console embedding

Teams running multiple DBLab engines connect them to **PostgresAI Platform Console**. Console embeds the DBLab 5 workspace behind organization authentication so engineers and AI agents (`pgai --project <alias>`) can access clones, Joe sessions, and migration verdicts without sharing raw engine admin tokens.
