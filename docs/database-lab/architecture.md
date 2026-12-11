---
title: DBLab 5 architecture
sidebar_label: Architecture
description: "Inside DBLab 5: single Go binary package boundaries, ZFS copy-on-write storage, /api/v5 envelope bridge, embedded Joe, unified masking + logical CDC, bidirectional ZFS sync, and Platform Console integration."
keywords:
  - "DBLab 5 architecture"
  - "ZFS copy-on-write Postgres"
  - "dblab-server internals"
  - "PostgreSQL thin cloning architecture"
---

:::info Pre-release (DBLab v5 beta)
This page documents the pre-release DBLab 5 architecture. No `pgai` build on npm has the DBLab 5 commands yet.
:::

DBLab 5 keeps operations simple by shipping one Go server binary (`dblab-server`) that orchestrates OpenZFS datasets, Docker clone containers, companion services, and embedded Joe sessions.

## High-level topology

```mermaid
flowchart TD
    Clients["AI Agents (MCP) / pgai CLI / CI / Agent Studio UI"] -->|"HTTP :2345 (/api/v5/* or 4.x root)"| Server["dblab-server (Go binary)"]
    Platform["PostgresAI Platform Console (Optional)"] -->|"Proxied API + Personal Tokens"| Server

    Server --> Provision["Provision & Pool Manager (ZFS)"]
    Server --> Cloning["Clones, Savepoints, Rewind & PG18 Subclones"]
    Server --> Joe["Embedded Joe (Sessions, Explain, Exec)"]
    Server --> Observer["Migration Verdicts & Schema/Data Diff"]
    Server --> CDC["Logical CDC & Unified Masking Engine"]
    Server --> Pull["Bidirectional ZFS Pull / Push"]
    Server --> Supa["Supabase Companion Stack & PII Isolation"]

    Source["Source PostgreSQL (RDS / Aurora / Supabase / Self-managed)"] -->|"Physical (WAL-G, pgBackRest) or Logical CDC"| CDC
    CDC -->|"Masked ZFS snapshots"| ZFS[("OpenZFS Pool (/var/lib/dblab)")]
    Provision --> ZFS
    Cloning --> ZFS
    Pull <-->|"Streaming zfs send / zfs receive"| Remote["Remote DBLab 5 Engine"]
    ZFS -->|"CoW thin clones"| Containers["Isolated PostgreSQL Clone Containers (:6000-6099)"]
    Supa -->|"internal: true zero-egress Docker network"| Containers
```

## Core packages inside `dblab-server`

Every v5 capability lives in a focused internal package under `engine/internal/`:

| Subsystem | Package | Responsibility |
| --- | --- | --- |
| Storage and pools | `internal/provision` | ZFS pool discovery, datasets, snapshots, and Postgres clone containers |
| Clones and savepoints | `internal/cloning` | Clone lifecycle, crash-consistent `@cp_*` savepoints, same-DSN rewind, PG 18 subclones |
| Retrieval and probe | `internal/retrieval` | Physical restore (WAL-G, pgBackRest, `pg_basebackup`), logical dump/restore, source probing |
| Unified masking | `internal/masking` | GitOps YAML policy, AES-Feistel integer key permutation, format-preserving transforms, `drop_column`, FK-closed subsetting |
| Continuous logical CDC | `internal/logicalcdc` | Exported-slot initial copy, `pgoutput` WAL streaming, pure-SQL DDL triggers, catalog-diff fallback, `SlotGuard` |
| Observation and verdicts | `internal/observer`, `internal/srv/verdict.go` | Lock sampling during migration runs, `relfilenode` rewrite checks, `pass`/`warn`/`fail` verdicts |
| Schema and data diff | `internal/diff` | Schema diff, optional row/size deltas, idempotent SQL output, PostgREST breaking-change warnings |
| Embedded Joe | `internal/joe` | Multi-session `explain`, `plan`, `exec`, `reset`, branch-following clones, plan formatting, history |
| Supabase stack | `internal/supabase` | Per-branch companion profiles (`db`, `api`, `full`), `auth-as` JWTs, Mailpit inbox, zero-egress isolation |
| Bidirectional sync | `internal/pull` | Remote registry, manifest negotiation, architecture/PG/glibc checks, streaming `zfs send`/`receive`, resume tokens |
| Governance and parity | `internal/governance`, `internal/srv/parity.go` | Snapshot/clone provenance stamps, masked-only enforcement, per-user quotas, PG/glibc parity checks |
| Agent-first HTTP bridge | `internal/srv/v5` | Uniform JSON envelope, exit codes `0..4`, capability catalog, OpenAPI 3.1 contract |

## Storage layer: ZFS copy-on-write

All clones, branches, and savepoints share unchanged data blocks on a single OpenZFS pool (typically on local NVMe storage):

- **Snapshots and branches**: base snapshots live under the configured pool dataset. Creating a branch points a ZFS dataset reference at a snapshot in milliseconds without copying database files.
- **Thin clones**: each clone is a writable ZFS clone mounted into a Postgres container on a port from `provision.portPool` (default `6000..6099`). Only modified 8 KiB Postgres pages consume additional disk space.
- **Savepoints (`@cp_*`) and rewind**: taking a savepoint creates a ZFS snapshot of the active clone dataset while Postgres keeps running. Rewinding stops Postgres inside the clone container, rolls back the ZFS dataset to the savepoint snapshot, and restarts Postgres on the same host and port. Because the DSN stays unchanged, clients and agents reconnect immediately.
- **Postgres 18 subclones**: when a clone runs Postgres 18 or newer on ZFS, DBLab uses `CREATE DATABASE ... STRATEGY = FILE_COPY` with `file_copy_method = clone` (ZFS Block Cloning / BRT) to spin up multiple isolated databases inside one clone container. You can pre-create subclones at clone creation (`pgai dblab clone create --subclones <N>` or the `CreateClone` UI) or manage them later via `POST /clone/{id}/subclones`. Preflight requires **OpenZFS >= 2.2.4** (2.3+ recommended) and `feature@block_cloning` set to `enabled` or `active`; OpenZFS 2.2.0-2.2.3 are blocked due to block-cloning data corruption bugs.

## Dual HTTP surface: 4.x root routes and `/api/v5/*`

`dblab-server` serves two API layers from the same handlers:

1. **Root paths (`/status`, `/clones`, `/branches`, `/snapshots`, ...)**: keep exact DBLab 4.x JSON bodies and HTTP status codes so existing GitLab CI pipelines, Go `dblab` CLI scripts, and Platform proxies require zero changes.
2. **Versioned agent API (`/api/v5/*`)**: wraps every route in one consistent envelope (`ok`, `requestId`, `exitCode`, `data`, `error`, `meta`) and exposes `GET /api/v5/capabilities` so clients can detect available features before calling them.

`TestCatalog_MatchesOpenAPISpec` in CI enforces that the router, capability report, and `engine/api/openapi-v5.yaml` stay in sync.

## Security and isolation boundaries

- **Admin boundary**: routes under `/admin/*`, `/pull/*`, and CDC write endpoints require the engine's shared `Verification-Token` and reject personal user tokens.
- **Zero-egress PII preview networks**: when `--pii-isolated` is enabled on a branch, DBLab attaches the clone and its Supabase/app companions to a per-branch Docker network created with `internal: true`, detaches non-internal bridge networks, and unbinds the clone's host TCP port. Isolation persists across restarts, resets, rewinds, and upgrades.
- **ZFS receive hardening**: incoming ZFS streams pipe directly into `zfs receive -s -u` with `-x` stripping 14 untrusted properties (`mountpoint`, `canmount`, `exec`, `setuid`, `devices`, `encryption`, and related keys). Every received snapshot is stamped `dle:received=true`, and DBLab removes `postgresql.auto.conf` from new clones started from received snapshots before Postgres starts.
- **Provenance and governance**: snapshots carry ZFS provenance properties (`dle:provenance_*`, `dle:pg_version`, `dle:parent_branch`). Inbound pushed snapshots are always marked `masked = false` so governance policies (`requireMaskedForPull`, `requireMaskedForAgents`) never trust unverified headers.

## Platform Console vs standalone deployment

Standalone DBLab 5 CE runs `dblab-server` plus its embedded Agent Studio UI satellite container (`:2346`) and embedded Scalar API viewer (`:2345`).

When connected to **PostgresAI Platform Console**, the Platform proxies API calls per project (`--project <id|alias>` in `pgai`), issues scoped personal tokens, records audit logs, enforces organization RBAC, and hosts multi-instance dashboards and Streamable HTTP MCP endpoints.
