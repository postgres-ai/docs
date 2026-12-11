---
title: How to run logical CDC and PII masking
sidebar_label: Logical CDC & masking
description: "Continuous masked logical replication in DBLab 5: exported-slot consistent snapshots, pgoutput CDC, DDL support matrix, RDS/Supabase split-owner support, deterministic AES-Feistel PII masking, fail_closed quarantine, and SlotGuard."
keywords:
  - "PostgreSQL logical CDC"
  - "DBLab 5 masking"
  - "PostgreSQL PII masking"
  - "RDS logical replication DDL"
  - "Supabase masking"
  - "fail_closed PII quarantine"
---

:::info Pre-release (DBLab v5 beta)
Logical CDC and unified masking ship in DBLab 5 pre-release. No `pgai` build on npm has the DBLab 5 commands yet. Until one is published, the CLI commands below fail.
:::

DBLab 5 runs both initial snapshot loading and continuous `pgoutput` logical replication (CDC) through one Go masking engine (`internal/masking` + `internal/logicalcdc`). Managed Postgres providers such as AWS RDS, Aurora, Supabase, and Google Cloud SQL work without installing any C extensions on the source database.

![DBLab 5 logical CDC and PII masking status](/assets/database-lab/v5/logical-cdc-masking-status.png)

## Why DBLab 5 uses a unified masking and CDC pipeline

Earlier masking workflows forced a choice between periodic full logical dumps (slow and stale) or installing extensions such as `anon` in `shared_preload_libraries` (not available on managed providers).

DBLab 5 solves both problems in one pipeline:

1. **Consistent multi-schema bootstrap**: exports a single database-wide consistent replication slot snapshot, keeping cross-schema foreign keys consistent (critical for Supabase `auth` + `public` schemas).
2. **Continuous streaming**: reads `pgoutput` WAL changes (`INSERT`, `UPDATE`, `DELETE`) and runs every row through the exact same masking transforms used during initial copy.
3. **Zero C extensions on source**: DDL capture uses pure-SQL event triggers (`ddl_command_end` and `sql_drop`) emitting JSON markers via `pg_logical_emit_message`, with a catalog-diff fallback when event triggers are unavailable.

## GitOps masking configuration

Store your masking policy in version control as YAML. Every transform is deterministic given a secret salt so joins, foreign keys, and debugging correlations stay intact across snapshots and CDC events.

```yaml
version: "1"
salt_env: DBLAB_MASKING_SALT
git_sha: "a1b2c3d"
new_column_policy: fail_closed  # hold promotion when new columns appear (default: auto_obfuscate)

rules:
  - table: public.users
    column: id
    transform: deterministic_fk_hash
    fk_group: user_id
  - table: public.orders
    column: user_id
    transform: deterministic_fk_hash
    fk_group: user_id
  - table: public.users
    column: email
    transform: format_preserving_email
  - table: public.users
    column: phone
    transform: format_preserving_phone
  - table: public.users
    column: full_name
    transform: format_preserving_name
  - table: public.users
    column: ssn_last4
    transform: format_preserving_ssn
  - table: public.users
    column: ssn_raw
    transform: drop_column
  - table: public.users
    column: raw_kyc_payload
    transform: nullify
  - table: public.users
    column: password_hash
    transform: redact
  - table: public.audit_tokens
    transform: exclude_table
```

Supported transforms (verified strictly by `ParseConfigYAML` with `KnownFields(true)`):

- `deterministic_fk_hash`, `unique_generator`, `auto_obfuscate`: integer values pass through a keyed AES-Feistel permutation scoped per `fk_group` or column and partitioned separately across `smallint`, `integer`, and `bigint` ranges on each side of zero. Masked keys never collide, preserve their sign, and fit the narrowest integer type that held the original value, so foreign keys of mixed integer widths in one `fk_group` still match.
- Format-preserving PII transforms: `format_preserving_email`, `format_preserving_phone`, `format_preserving_ssn`, `format_preserving_name`.
- General transforms: `salted_hash`, `redact`, `nullify`, `check_preserving`.
- Structural exclusions: `exclude_table` (skip entire table; must omit `column`) and `drop_column` (omit sensitive non-PK/non-FK columns from both initial copy and CDC output while satisfying `fail_closed` coverage).

The target database records the masking algorithm version. If the algorithm version changes, CDC refuses to resume an existing target until you run an explicit `--force-resync --initial-copy`.

## Step 1: Run read-only preflight checks

Before creating any slot or publication, run `npx pgai@beta dblab cdc check` (`POST /cdc/check`). Preflight is strictly read-only and exits with code `4` if any required check fails.

```bash
export DBLAB_ENGINE_URL="http://localhost:2345"
export DBLAB_TOKEN="your-admin-verification-token"

npx pgai@beta dblab cdc check \
  --source-dsn "postgresql://cdc_user@prod-db.example.com:5432/app?sslmode=verify-full" \
  --source-password-env DBLAB_CDC_SOURCE_PASSWORD \
  --target-dsn "postgresql://postgres@127.0.0.1:5432/app" \
  --target-password-env DBLAB_CDC_TARGET_PASSWORD \
  --masking-config masking.yml
```

What preflight checks:

- Postgres version and `wal_level = logical`
- Available replication slots and `max_slot_wal_keep_size`
- Role privileges (`REPLICATION`, publication access)
- Publication and slot state
- `REPLICA IDENTITY` on every published table (warns or fails if tables lack a primary key or `REPLICA IDENTITY FULL` for updates/deletes)
- `IDENTIFY_SYSTEM` connectivity and target database writability

Pass passwords through engine environment variables (`^DBLAB_CDC_SOURCE_[A-Z0-9_]+$` and `^DBLAB_CDC_TARGET_[A-Z0-9_]+$`) rather than embedding passwords in DSNs.

## Step 2: Start continuous masked CDC

```bash
npx pgai@beta dblab cdc start \
  --source-dsn "postgresql://cdc_user@prod-db.example.com:5432/app?sslmode=verify-full" \
  --source-password-env DBLAB_CDC_SOURCE_PASSWORD \
  --target-dsn "postgresql://postgres@127.0.0.1:5432/app" \
  --target-password-env DBLAB_CDC_TARGET_PASSWORD \
  --slot dblab_cdc_slot \
  --publication dblab_cdc_pub \
  --create-publication \
  --create-slot \
  --initial-copy \
  --ddl-mode event_trigger \
  --install-ddl-trigger \
  --masking-config masking.yml \
  --pool dblab_pool
```

You can also declare CDC in `server.yml` under `logicalCDC` so it starts with the engine.

## Monitoring and controls in the DBLab 5 UI

In the role-gated **CDC & Masking** tab (available to admins in Platform Console and after token login in standalone CE), operators can monitor and control the pipeline directly:

- **Replication state**: active logical replication displays as `replicating` (distinguished from PostgreSQL physical streaming replication) rather than `streaming`; stopped consumers show `stopped` or `idle`.
- **Time and WAL lag**: replication lag shows elapsed time since the last applied event alongside WAL lag in bytes and the percentage of `max_slot_wal_keep_size`.
- **Auto-refresh and manual refresh**: while CDC is replicating, the panel polls status every 5 seconds with an **Auto-refresh: 5s** toggle, plus a manual **Refresh** button.
- **Start / Stop controls**: the action bar shows **Start CDC** when stopped and **Stop CDC** when replicating, preventing conflicting actions.
- **Live preflight (`POST /cdc/check`)**: clicking **Preflight check** runs the real read-only `POST /cdc/check` endpoint against the Source DSN and Target DSN entered in the form and lists each check (`pass`, `warn`, or `fail`).
- **Live PII discovery (`POST /masking/discover`)**: clicking **Discover PII columns** submits the Schema JSON (and optional base masking YAML) to `POST /masking/discover` and displays each discovered column, PII category, recommended transform, and whether your current masking YAML already covers it.

## DDL support matrix and managed Postgres compatibility

Postgres `pgoutput` replicates row changes (`INSERT`, `UPDATE`, `DELETE`, `TRUNCATE`), while schema DDL requires capture on top. DBLab 5 is explicit about what it handles automatically, what triggers a fallback resync, and what requires human approval:

| DDL / schema event | Event trigger mode (`ddl_command_end` / `sql_drop`) | Catalog-diff fallback (`CatalogDiffFallback`) | Behavior in DBLab 5 |
| --- | --- | --- | --- |
| `ALTER TABLE ADD COLUMN` | Captured via `pg_logical_emit_message` | Detected on catalog poll | Under `fail_closed`, holds snapshot promotion until column is classified or approved. |
| `ALTER TABLE DROP COLUMN` / `RENAME COLUMN` | Captured | Detected on catalog poll | Applied to target; unmapped rename under `fail_closed` triggers hold. |
| `ALTER TABLE ALTER COLUMN TYPE` | Captured | Detected on catalog poll | Triggers table resync or full logical refresh depending on compatibility. |
| `DROP TABLE` / `TRUNCATE TABLE` | Captured | Detected on catalog poll | Applied cleanly on target. |
| `REPLICA IDENTITY` downgrade (`FULL` to `DEFAULT` / `NOTHING`) | Detected | Detected on catalog poll | Flags table and triggers resync / warning because old key values are missing from WAL. |
| `ALTER TYPE` (enum/composite changes) | Captured | May require resync | Replayed when safe; otherwise triggers full logical refresh. |
| Extension-owned objects / tables without PK | Skipped or flagged in preflight | Flagged in preflight | Preflight reports tables without PK or `REPLICA IDENTITY FULL` before start. |

### AWS RDS and Supabase split-owner support

On AWS RDS, Aurora, Supabase, and Cloud SQL, the application admin role (for example `gate_admin` or `postgres`) often owns the publication while a platform-managed superuser role (`rdsadmin`, `supabase_admin`, `cloudsqladmin`) owns event triggers.

DBLab 5's `VerifyBootstrapOwnership` checks publication ownership and event-trigger ownership independently against trusted provider roles while still failing closed on empty or untrusted trigger owners. If your managed provider restricts event triggers entirely, set `--ddl-mode catalog_diff` to rely on `CatalogDiffFallback`.

## `fail_closed` quarantine and column approval workflow

When a developer adds a new column in production (for example `public.users.tax_id`), DBLab 5 refuses to guess whether the column contains PII:

1. CDC sets `held_promotion = true` and persists the hold in `cdc_hold.json` (surviving engine restarts).
2. While a hold is active on a pool, snapshot creation routes return HTTP `409`, scheduled snapshots are skipped, and full refreshes do not promote unreviewed data.
3. Inspect the hold with `npx pgai@beta dblab cdc status`.
4. Update `masking.yml` with the proper transform (or confirm the column is safe), then clear the hold:

```bash
npx pgai@beta dblab cdc status
npx pgai@beta dblab cdc approve-column public.users loyalty_tier --rule redact --resume
```

To release a hold by stopping CDC completely (and optionally cleaning up source objects):

```bash
npx pgai@beta dblab cdc stop --drop-slot --drop-publication --uninstall-ddl-trigger
```

## Protecting production WAL with `SlotGuard`

A stalled logical replication slot can retain WAL on production until disk fills up. `SlotGuard` monitors slot lag against `max_slot_wal_keep_size` continuously without blocking WAL consumption:

- **60% of `max_slot_wal_keep_size`**: reports `state: "warning"` and lag alerts in `GET /cdc/status` and metrics while continuing to consume WAL.
- **80% of `max_slot_wal_keep_size`**: reports `state: "critical"` and lag alerts in `GET /cdc/status` while continuing to consume WAL (`paused` stays `false`, because stopping consumption would only grow the slot backlog).
- **Lost slot (`RESTART_LSN IS NULL`)**: marks `slot_lost: true` and halts CDC cleanly until an operator runs an explicit resync.

Always configure `max_slot_wal_keep_size` on your source Postgres server before enabling production CDC.
