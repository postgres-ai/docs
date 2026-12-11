---
title: DBLab Engine user interface
sidebar_label: DBLab UI
description: "DBLab 5 unified UI and PostgresAI Platform Console embedding: single-bar navigation with zero nested tabs, modernized clone/branch/snapshot pages, savepoints, PG 18 subclones, embedded Joe, migration verdicts, and role-gated CDC masking and governance."
keywords:
  - "DBLab Engine UI"
  - "DBLab 5 Agent Studio"
  - "DLE user interface"
  - "Built-in DBLab UI"
---

:::info DBLab 4.2 (stable) vs DBLab 5 (pre-release)
The Agent Studio UI described below ships in **DBLab 5 pre-release**. No `pgai` build on npm has the DBLab 5 commands yet. DBLab 4.2 deployments continue to run the classic embedded DBLab 4.x UI on port `2346` with the same `embeddedUI` configuration and SSH tunnel access pattern.
:::

DBLab 5 ships a unified **Agent Studio UI** as an automatically managed satellite container alongside `dblab-server`. When connected to PostgresAI Platform Console, the same top-level navigation and modernized pages appear inside the multi-instance Console with SSO, RBAC, personal tokens, and audit logs. See the [Pricing page](/pricing) for edition differences.

![DBLab 5 Agent Studio UI](/assets/database-lab/v5/agent-studio-overview.png)

## Unified navigation and version isolation

DBLab 5 uses a single top-level tab bar with zero nested tabs:

- **Core tabs (all users)**: `Overview`, `Branches`, `Snapshots`, `Clones`, `Logs`, `Configuration`, and `SQL & Plans`.
- **Admin tabs (role-gated)**: `CDC & Masking` and `Sync & Governance`. In PostgresAI Platform Console, these two tabs appear only for organization admins; in standalone CE, they are available after verification-token login.
- **Strict `< 5.0` isolation**: engines running DBLab 4.x keep the classic 4.x interface. The UI checks the engine version and does not render v5 tabs, modernized v5 pages, or `/api/v5/*` requests against `< 5.0` instances.

## Modernized pages and workflows

- **Clones (`Clone` and `CreateClone`)**: create thin clones, pre-create Postgres 18 subclones right from the `CreateClone` form (requires PG 18+ and OpenZFS >= 2.2.4), copy wrapped `pgai` CLI snippets, inspect connection details, take sub-second **Savepoints** directly inside the `Clone` detail page, and **Rewind** clones on the same DSN.
- **Branches and snapshots (`Branch`, `CreateBranch`, `Snapshot`, `CreateSnapshot`)**: inspect branch history and snapshot provenance, fork branches, promote clones to snapshots, and manage deletion protection without switching between legacy and studio layouts.
- **SQL & Plans (embedded Joe and migration verdicts)**: run `EXPLAIN (ANALYZE, BUFFERS)` and `CREATE INDEX` experiments across persistent per-user sessions, run migration SQL against a clone, and inspect lock durations, table rewrites, hazards, and schema/data diffs.
- **CDC & Masking (admin)**: monitor logical replication with the `replicating` state label (distinct from physical streaming replication), view time-based replication lag alongside WAL bytes, toggle 5-second auto-refresh or click **Refresh**, use context-aware **Start CDC** / **Stop CDC** controls, run live read-only preflight checks (`POST /cdc/check`), discover unmasked PII columns (`POST /masking/discover`), and review `fail_closed` quarantined columns.
- **Sync & Governance (admin)**: manage bidirectional ZFS pull/push remotes, per-branch Supabase preview stacks (including `--pii-isolated` status and Mailpit inbox), snapshot provenance, and governance policies.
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
