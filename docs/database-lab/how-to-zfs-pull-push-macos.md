---
title: How to pull and push ZFS snapshots with macOS
sidebar_label: ZFS pull & push (macOS)
description: "Bidirectional ZFS send/receive between a remote Linux ARM64 DBLab 5 engine (AWS Graviton / Hetzner) and a local Apple Silicon Mac running Colima: compatibility checks, incremental sync, resume tokens, and security controls."
keywords:
  - "DBLab ZFS pull"
  - "DBLab ZFS push"
  - "DBLab macOS Apple Silicon"
  - "Colima OpenZFS Postgres"
  - "bidirectional ZFS send receive"
---

:::info Pre-release (DBLab v5 beta)
Bidirectional ZFS pull and push ships in DBLab 5 pre-release. No `pgai` build on npm has the DBLab 5 commands yet. Until one is published, the CLI commands below fail.
:::

DBLab 5 lets you pull a large Postgres branch snapshot (for example a 50 GiB masked production database) from a remote Linux DBLab engine to your local Apple Silicon Mac running Colima, develop and test migrations offline with sub-second checkpoints, and push a resulting branch snapshot back to a cloud DBLab engine.

The screenshot shows the ZFS Pull / Push panel before setup: no remote, so pull and push stay disabled.

![DBLab 5 ZFS Pull / Push panel in the empty state: no remote, no sync run](/assets/database-lab/v5/zfs-pull-push-remotes.png)

## Compatibility requirement: match architecture, PG major, and glibc

Because `zfs send` transfers raw Postgres binary data pages and B-tree indexes directly, both the source and destination engines must match on:

- **CPU architecture**: pair an **ARM64** remote engine (such as AWS Graviton or Hetzner CAX ARM64) with an **Apple Silicon Mac** (ARM64 Colima Linux VM), or x86_64 with x86_64.
- **Postgres major version**: e.g. Postgres 17 on both sides.
- **glibc and ICU collation versions**: mismatched glibc versions silently corrupt text B-tree index ordering. Use matching container base images (for example `postgres:17-bookworm` on both sides).
- **OpenZFS features and uncollapsed PG 18 BRT subclones**: checked automatically before any stream bytes move.

On mismatch, the receiving engine rejects the transfer with HTTP `409` and CLI exit code `2` before moving data.

## Step 1: Prepare your local Apple Silicon DBLab engine

On macOS with Apple Silicon, run DBLab 5 inside Colima with OpenZFS enabled:

1. Start Colima and initialize the ZFS pool (`colima start` and `colima ssh < engine/scripts/init-zfs-colima.sh`).
2. Start `dblab-server` on `http://localhost:2345` with an ARM64 Postgres image matching your remote engine's major version and glibc.
3. Verify your local engine is reachable:

```bash
export DBLAB_ENGINE_URL="http://localhost:2345"
export DBLAB_TOKEN="your-local-admin-token"

curl -s -H "Verification-Token: $DBLAB_TOKEN" \
  "$DBLAB_ENGINE_URL/api/v5/parity/matrix" | jq
```

## Step 2: Register the remote engine

All `/pull/*` endpoints require the engine's shared admin `Verification-Token` (personal tokens are rejected). Remote URLs must use `https://` (plain `http://` is permitted only on loopback for local tests).

```bash
npx pgai@beta dblab pull remotes add staging-arm64 https://dblab-arm64.internal.example.com \
  --token-env DBLAB_REMOTE_TOKEN
```

List registered remotes at any time with `npx pgai@beta dblab pull remotes list` (`GET /api/v5/pull/remotes`; stored tokens are never echoed back).

## Step 3: Dry-run and pull a branch snapshot to macOS

Always run `--dry-run` first to verify compatibility, snapshot selection, and whether an incremental transfer is possible:

```bash
# Dry-run: fetch manifest and run compatibility checks without moving bytes
npx pgai@beta dblab pull staging-arm64 main --dry-run

# Execute the pull into a child dataset under your local ZFS pool
npx pgai@beta dblab pull staging-arm64 main \
  --target-dataset dblab_pool/received \
  --require-masked
```

How snapshot selection and incremental sync work:

- **First pull**: streams a full ZFS snapshot into `<pool>/received` (never directly into a bare pool root or a dataset the local engine snapshots itself).
- **Subsequent pulls**: DBLab compares snapshot GUIDs in the remote manifest against your local dataset and automatically streams only incremental ZFS deltas.
- **Omitting intermediate snapshots**: pass `--skip-intermediaries` (or enable masked-only governance policy, which omits intermediate snapshots automatically when masked data is required).
- **Branch behavior**: once the snapshot lands locally, create branches and thin clones from it as usual (`npx pgai@beta dblab branch create`, `npx pgai@beta dblab clone create`).

## Step 4: Resume interrupted transfers or abort partial state

Large pulls over hotel Wi-Fi or VPN connections are safe to resume. DBLab receives streams with `zfs receive -s -u` so OpenZFS stores a native resume token on disk:

```bash
# Resume an interrupted pull from the exact byte offset
npx pgai@beta dblab pull staging-arm64 main --target-dataset dblab_pool/received --resume
```

Before invoking `zfs`, the engine decodes incoming resume tokens (both native endian and XDR OpenZFS nvlists) and verifies that the token matches the authorized target dataset.

If an interrupted transfer is stale and you want to discard partial receive state (`zfs receive -A`):

```bash
npx pgai@beta dblab pull-abort --target-dataset dblab_pool/received
```

### Handling concurrency and mid-stream resume outcomes

- **Single receive per target dataset (`HTTP 423 RECEIVE_IN_PROGRESS`)**: only one pull, push receive, or abort-receive may operate on a given target dataset at a time. A second overlapping request fails immediately with HTTP `423` (`RECEIVE_IN_PROGRESS`) without disturbing the active transfer.
- **Resumed stream ended before branch head (`HTTP 502 RESUME_ENDED_BEFORE_HEAD`)**: if a resumed stream finishes delivering an earlier snapshot before reaching the current branch head, DBLab marks the delivered snapshot, leaves the branch pointer unchanged, and returns HTTP `502` so you can repeat the pull to catch up to head.

## Step 5: Push a local branch snapshot back to a remote engine

After iterating locally on macOS (for example, seeding test data or preparing a feature branch), you can push the branch snapshot back to a remote DBLab engine:

```bash
# 1. Dry-run compatibility check (calls POST /pull/push with dry_run=true -> remote /pull/push-plan)
npx pgai@beta dblab push staging-arm64 feat-orders \
  --target-dataset dblab_pool/received \
  --dry-run

# 2. Stream the branch snapshot directly to the remote engine (zero buffering)
npx pgai@beta dblab push staging-arm64 feat-orders \
  --target-dataset dblab_pool/received
```

Pass `--snapshot <name>` to push a specific local snapshot or `--base-guid <guid>` to specify an explicit incremental base.

## Security and governance controls

DBLab 5 enforces strict guardrails on every received ZFS stream:

- **Zero-buffer streaming and property stripping**: HTTP request bodies pipe directly into `zfs receive -s -u` with `-x` stripping 14 untrusted ZFS properties (`mountpoint`, `canmount`, `exec`, `setuid`, `devices`, `keylocation`, `encryption`, and related properties). Only allowlisted `dle:*` and `dblab:*` properties are applied after receive.
- **Pool containment**: `target_dataset` must be a child dataset (`<pool>/<child>`) inside one of the engine's configured pools. Bare pool roots, `..` paths, and foreign pools return HTTP `400`. Forced receives (`--force`) into `<pool>/branch` (where active branch and clone datasets live) are always refused.
- **`postgresql.auto.conf` cleanup**: every received snapshot is marked `dle:received=true`. When you create or reset a clone from a received snapshot, DBLab removes `postgresql.auto.conf` from the new clone data directory before Postgres starts so untrusted `ALTER SYSTEM` parameters (`archive_command`, `shared_preload_libraries`, etc.) from a remote stream can never execute on your host.
- **Inbound push masking governance**: inbound pushed snapshots are never trusted as masked based on request headers. Both admission and provenance stamping record `masked = false` on inbound pushes, so a remote engine with `requireMaskedForPull` enabled rejects unverified inbound pushes.
