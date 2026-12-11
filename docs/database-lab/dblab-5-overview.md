---
title: DBLab 5 overview
sidebar_label: DBLab 5 overview
description: "What is new in DBLab 5: ZFS copy-on-write savepoints, unified UI navigation, PG 18 subclones, embedded Joe, unified PII masking with logical CDC, bidirectional ZFS pull/push, zero-egress Supabase previews, and the agent-first API contract."
keywords:
  - "DBLab 5"
  - "Database Lab 5"
  - "PostgreSQL branching"
  - "PostgreSQL thin clones"
  - "AI coding agents Postgres"
---

:::info Pre-release (DBLab v5 beta)
DBLab 5 is currently in pre-release. No `pgai` build on npm has the DBLab 5 commands yet. Until one is published, the `npx pgai@beta` commands on these pages fail. Production DBLab 4.2 setups continue to use the stable 4.x documentation and images until v5 reaches GA.
:::

DBLab 5 expands Database Lab into a full Postgres branching and verification engine for both engineers and AI coding agents. A single Go binary (`dblab-server`) now covers thin cloning, sub-second savepoints, migration verdicts, embedded Joe query optimization, unified PII masking with logical CDC, bidirectional ZFS sync, and per-branch Supabase preview stacks.

Existing DBLab 4.x root HTTP routes, GitLab CI pipelines, `dblab` CLI scripts, and Platform Console proxies continue to work with zero breaking changes.

![DBLab 5 Agent Studio overview](/assets/database-lab/v5/agent-studio-overview.png)

## What DBLab 5 adds

- **Sub-second savepoints and same-DSN rewind**: save a clone's state while Postgres keeps running, test risky DDL or DML, and rewind back to the savepoint without changing the clone host or port. The primary CLI command is `pgai dblab savepoint ...` (`checkpoint` remains a backward-compatible alias).
- **Unified DBLab 5 UI navigation**: a single top-level tab bar with zero nested tabs (`Overview`, `Branches`, `Snapshots`, `Clones`, `Logs`, `Configuration`, `SQL & Plans`, plus role-gated admin tabs `CDC & Masking` and `Sync & Governance`), modernized `Clone`, `CreateClone`, `Branch`, `CreateBranch`, `Snapshot`, and `CreateSnapshot` pages, and strict `< 5.0` isolation so DBLab 4.x instances keep the classic UI. See [DBLab Engine user interface](/docs/database-lab/user-interface).
- **Migration verification verdicts**: apply migration SQL on a clone under the lock and rewrite observer. Get structured `pass`, `warn`, or `fail` verdicts with exact `AccessExclusiveLock` durations, `relfilenode` table rewrites, static hazards, and `exitCode: 4` on policy violations. See [How to verify migrations](/docs/database-lab/how-to-verify-migrations).
- **Embedded Joe inside `dblab-server`**: run per-user SQL optimization sessions with branch-following clones, cold and warm `EXPLAIN (ANALYZE, BUFFERS)` passes, `CREATE INDEX` experiments, and offline plan formatting via `npx pgai@beta joe`. See [How to use embedded Joe](/docs/database-lab/how-to-use-embedded-joe).
- **Unified PII masking and continuous logical CDC**: stream changes from managed Postgres (including AWS RDS, Aurora, and Supabase) through a single Go masking engine using deterministic key-preserving transforms, pure-SQL DDL capture, and `fail_closed` new-column quarantine. See [How to run logical CDC and PII masking](/docs/database-lab/how-to-logical-cdc-and-masking).
- **Bidirectional ZFS pull and push**: pull a large masked branch snapshot from a remote Linux ARM64 DBLab engine to a local Apple Silicon Mac (Colima), iterate locally, and push the resulting branch snapshot back. See [How to pull and push ZFS snapshots with macOS](/docs/database-lab/how-to-zfs-pull-push-macos).
- **Zero-egress Supabase previews**: spin up per-branch PostgREST, GoTrue Auth, Mailpit inbox, and an optional preview app container on an `internal: true` Docker network with `auth-as` JWT impersonation and blocked external webhooks. See [How to run PII-isolated Supabase previews](/docs/database-lab/how-to-supabase-pii-isolated).
- **Postgres 18 subclones**: create multiple isolated databases inside a single clone using `CREATE DATABASE ... STRATEGY = FILE_COPY` with `file_copy_method = clone` on ZFS when running Postgres 18 or newer. You can pre-create subclones during clone creation in the `CreateClone` UI or with `pgai dblab clone create --subclones <N>`. Subclones require **OpenZFS >= 2.2.4** (2.3+ recommended) with `feature@block_cloning` enabled or active on the pool; DBLab blocks block cloning on OpenZFS 2.2.0-2.2.3 because those releases shipped block-cloning data corruption bugs.
- **Deterministic API, CLI, and MCP contract**: every `/api/v5/*` response uses one JSON envelope (`ok`, `requestId`, `exitCode`, `data`, `error`, `meta`) with deterministic exit codes `0..4`, paired with `GET /api/v5/capabilities` discovery, 18 DBLab + Joe MCP tools, and 3 bundled skills for Claude Code, Antigravity, Codex, Cursor, and OpenCode. Install `postgresai` with `npx pgai skills install`. `pgai@beta` has no `skills` command, so `npx pgai@beta skills install` for `dblab-daily-agent` and `dblab-cloud-setup` fails until a DBLab 5 build is published.

## Why DBLab 5 is ZFS-only

DBLab 5 removes LVM thin-clone support and targets OpenZFS exclusively.

Branching, sub-second clone savepoints, same-DSN rewind, incremental `zfs send` / `zfs receive`, and Postgres 18 block cloning all rely on ZFS primitives. Carrying LVM stubs meant maintaining a degraded mode that could not run v5 workflows.

If you start DBLab 5 over an LVM pool, the engine exits with code `1` and logs `LVM thin cloning was removed in DBLab 5` without modifying the volume. To move an older 4.x LVM deployment to DBLab 5, stop the engine, clean up existing clone logical volumes, create a ZFS pool on separate disks under `/var/lib/dblab`, and let DBLab 5 run initial retrieval into the new ZFS pool.

For storage hardware, DBLab 5 uses local NVMe with ZFS by default. L2ARC and SLOG remain optional and experimental rather than default settings.

## Standalone CE vs PostgresAI Platform Console

DBLab 5 ships the full open-source engine (Apache 2.0) and works with zero cloud dependency:

| Capability | Standalone DBLab 5 CE | PostgresAI Platform Console (SE / EE) |
| --- | --- | --- |
| Thin clones, branches, savepoints, rewind | Included | Included |
| Migration verdicts, schema/data diff, embedded Joe | Included | Included |
| Unified masking, logical CDC, ZFS pull/push, Supabase stack | Included | Included |
| Embedded Agent Studio UI and Scalar OpenAPI 3.1 viewer | Included (`:2346` / `:2345`) | Embedded in unified multi-instance Console |
| Authentication | Shared `Verification-Token` | SSO, RBAC, personal tokens, audit logs |
| `pgai` CLI and MCP transport | Direct `--engine-url` / `DBLAB_ENGINE_URL` | Proxied `--project` + hosted Streamable HTTP MCP |
| Managed database images and commercial support | Self-built / community images | RDS, Aurora, Cloud SQL, Supabase, Timescale, PostGIS images |

## Upgrading from DBLab 4.2.2

A DBLab 5 engine started over existing 4.2.2 `meta/`, `configs/`, and ZFS pools keeps every existing clone, snapshot, and branch running without a data migration step.

Before switching images:

1. Confirm your pool uses ZFS.
2. Back up `meta/` and `configs/`. Rolling back from DBLab 5 to 4.2 on the same state is not supported.
3. Stop the 4.2 container with a grace period above the built-in 30-second shutdown timeout (`docker stop --time 60`) and verify exit code `0`.
4. Set `retrieval.refresh.skipStartRefresh: true` in `server.yml` before the first DBLab 5 start so you can verify existing clones before retrieval rotates snapshots.
5. Start the `postgresai/dblab-server` v5 container with the same volume mounts and check `docker logs` for `Continue without performing initial data refresh`.

## Pre-release highlights (v5 beta)

Recent updates in the DBLab 5 pre-release line:

- **Unified UI and modernized workflows**: replaced nested Agent Studio tabs with one top-level tab bar across CE and Platform Console, modernized `Clone`, `CreateClone`, `Branch`, `CreateBranch`, `Snapshot`, and `CreateSnapshot` pages, gated `CDC & Masking` and `Sync & Governance` to admins in Platform Console, and enforced strict `< 5.0` version isolation.
- **Savepoints terminology**: renamed `Checkpoints` to `Savepoints` across UI, docs, and CLI (`pgai dblab savepoint ...`) while keeping `Rewind` and accepting `checkpoint` as a backward-compatible CLI alias. Savepoints now live directly inside the `Clone` detail page.
- **PG 18 subclone pre-creation and OpenZFS guardrails**: added subclone pre-creation during clone creation (UI and `pgai dblab clone create --subclones <N>`) and enforced **OpenZFS >= 2.2.4** preflight checks to block the 2.2.0-2.2.3 block-cloning corruption range.
- **CDC & Masking UI improvements**: changed the active replication state label to `replicating` (distinct from physical streaming replication), added time-based lag alongside WAL bytes, added a 5-second auto-refresh toggle plus manual refresh, cleaned up Start/Stop CDC controls, and wired live `POST /cdc/check` preflight and `POST /masking/discover` PII discovery panels.

## Next steps

- [DBLab 5 architecture](/docs/database-lab/architecture)
- [Interactive DBLab 5 API reference](/docs/reference-guides/database-lab-engine-api-reference)
- [Interactive PostgresAI CLI reference](/docs/reference-guides/postgresai-cli-reference)
- [Interactive PostgresAI MCP reference](/docs/reference-guides/postgresai-mcp-reference)
