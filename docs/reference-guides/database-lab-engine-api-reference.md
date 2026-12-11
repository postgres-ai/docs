---
title: DBLab Engine API reference
sidebar_label: DBLab API
hide_table_of_contents: true
description: "DBLab Engine API reference: interactive DBLab 5 pre-release OpenAPI 3.1.0 explorer (84 paths, 104 operations) and stable DBLab 4.x endpoints."
keywords:
  - "database lab API"
  - "dblab engine API"
  - "DBLab 5 API"
  - "OpenAPI 3.1"
  - "postgres cloning API"
  - "database branching API"
---

import Tabs from '@theme/Tabs';
import TabItem from '@theme/TabItem';
import DblabApiExplorer from '@site/src/components/DblabApiExplorer';

DBLab exposes a REST API on port `2345`. Call it directly from `curl`, CI pipelines, AI agents, or through the [`pgai` CLI](/docs/reference-guides/postgresai-cli-reference) and the [DBLab UI](/docs/database-lab/user-interface).

<Tabs groupId="dblab-api-version" queryString>
<TabItem value="v5" label="DBLab 5 (beta)" default>

:::info Pre-release (`/api/v5/*` beta)
The `/api/v5/*` endpoints and OpenAPI 3.1.0 contract below document DBLab 5 pre-release. No `pgai` build on npm has the DBLab 5 commands yet. Every DBLab 4.x root route remains stable and unchanged.
:::

DBLab 5 adds the `/api/v5` contract in OpenAPI 3.1.0 (`84` paths, `104` operations) while keeping all DBLab 4.x root routes intact for existing GitLab pipelines, `dblab` CLI scripts, and Platform proxies. Set your `DBLAB_ENGINE_URL` and optional `Verification-Token` below to generate snippets or send requests directly from your browser.

<DblabApiExplorer />

## Authentication

Send the `Verification-Token` header on every request except `GET /healthz` and `GET /metrics`:

```bash
curl -s -H "Verification-Token: $DBLAB_TOKEN" \
  http://localhost:2345/api/v5/capabilities
```

Admin routes under `/admin/*`, `/pull/*`, and CDC write routes require the engine's shared verification token and reject personal tokens.

## v5 response envelope and exit codes

Every JSON response under `/api/v5/*` uses one uniform envelope:

```json
{
  "ok": true,
  "requestId": "5f0c9a2e",
  "exitCode": 0,
  "data": {},
  "meta": {
    "apiVersion": "v5",
    "engineVersion": "5.0.0",
    "durationMs": 12
  }
}
```

On failure, `ok` is `false` and `error` carries a stable machine code:

```json
{
  "ok": false,
  "requestId": "5f0c9a2e",
  "exitCode": 4,
  "error": {
    "code": "CHECK_FAILED",
    "message": "Migration failed policy checks: 1 table rewrite(s), 1 AccessExclusiveLock violation(s)."
  },
  "data": {},
  "meta": {}
}
```

Branch on `exitCode` first and `error.code` second. Never parse `error.message` in automation.

| `exitCode` | Meaning | Expected client action |
| --- | --- | --- |
| `0` | Success | Continue workflow. |
| `1` | Engine or transport error | Retry with backoff; escalate `requestId` if errors persist. |
| `2` | Validation or compatibility error | Fix the request or target mismatch; the same request will fail again. |
| `3` | Human action required | Stop and show `error.message` and `error.actionRequiredUrl` to a human. |
| `4` | Policy or check rejected the action | Stop; do not retry or bypass. Fix the migration, schema, or policy prerequisite. |

## Capability discovery

Call `GET /api/v5/capabilities` at the start of any agent or CI session. The response reports every feature group as `available`, `partial`, or `unavailable`, along with runtime facts (`postgresMajor`, pool mode `zfs`, and any unmet requirements such as `postgres>=18` for subclones).

## Embedded Scalar viewer on your engine

In addition to the in-docs explorer above, every running DBLab 5 engine serves an embedded Scalar API Reference viewer on port `2345` (and at `:2346/api` when behind the embedded UI proxy). That engine-hosted viewer loads `/api/openapi-v5.yaml` by default, works offline with a vendored bundle, supports `Cmd+K` search, and switches to the legacy 4.x OpenAPI 3.0 spec (`/api/swagger-spec/dblab_openapi.yaml`).

## Backward compatibility with DBLab 4.x

DBLab 5 keeps every DBLab 4.x root path listed under the **DBLab 4.x (stable)** tab, with identical HTTP status codes and JSON response shapes.

</TabItem>
<TabItem value="v4" label="DBLab 4.x (stable)">

External DBLab 4.x API references:

- [DBLab API Reference (latest)](https://dblab.readme.io/)
- [DBLab 4.0.x API Reference](https://dblab.readme.io/v4.0.0/)
- [DLE 3.5.x API Reference](https://dblab.readme.io/v3.5.0/)

Most endpoints added in 4.1 and 4.2 (listed below; `POST /admin/probe-source` is not in the spec yet) are defined in [`engine/api/swagger-spec/dblab_openapi.yaml` at v4.2.0](https://gitlab.com/postgres-ai/database-lab/-/blob/v4.2.0/engine/api/swagger-spec/dblab_openapi.yaml). Every engine also serves its own Swagger UI on port `2345`.

## Authentication

All API endpoints (except `/healthz` and `/metrics`) require the `Verification-Token` header:

```bash
curl -H "Verification-Token: YOUR_TOKEN" http://localhost:2345/status
```

## Endpoint summary

### Instance

| Method | Path | Description |
|--------|------|-------------|
| GET | `/status` | Instance status, info, and list of clones |
| GET | `/healthz` | Health check (no auth required) |
| GET | `/metrics` | Prometheus metrics (no auth required, DLE 4.1+) |
| GET | `/instance/retrieval` | Data refresh status |
| POST | `/full-refresh` | Trigger full data refresh (DLE 4.0+) |

### Clones

| Method | Path | Description |
|--------|------|-------------|
| GET | `/clones` | List all clones (DLE 4.0+) |
| POST | `/clone` | Create a clone |
| GET | `/clone/{id}` | Retrieve a clone |
| PATCH | `/clone/{id}` | Update a clone (protection status) |
| DELETE | `/clone/{id}` | Delete a clone |
| POST | `/clone/{id}/reset` | Reset a clone to a snapshot |
| POST | `/clone/{id}/upgrade` | Upgrade a clone to a newer Postgres major (DBLab 4.2+) |

### Snapshots

| Method | Path | Description |
|--------|------|-------------|
| GET | `/snapshots` | List all snapshots |
| GET | `/snapshot/{id}` | Retrieve a snapshot (DLE 4.0+) |
| POST | `/snapshot` | Create a snapshot (DLE 4.0+) |
| POST | `/snapshot/clone` | Create a snapshot from a clone (DLE 4.0+) |
| DELETE | `/snapshot/{id}` | Delete a snapshot (DLE 4.0+) |
| PATCH | `/snapshot/{id}` | Update snapshot deletion protection (DBLab 4.2+) |
| GET | `/branch/snapshot/{id}` | Retrieve a branch snapshot (DLE 4.0+) |
| POST | `/branch/snapshot` | Create a branch snapshot from clone (DLE 4.0+) |

### Branches (DLE 4.0+)

| Method | Path | Description |
|--------|------|-------------|
| GET | `/branches` | List all branches |
| POST | `/branch` | Create a branch |
| DELETE | `/branch/{branchName}` | Delete a branch |
| PATCH | `/branch/{branchName}` | Update branch deletion protection (DBLab 4.2+) |
| GET | `/branch/{branchName}/log` | Retrieve branch log (snapshot history) |

### Observation (experimental)

| Method | Path | Description |
|--------|------|-------------|
| POST | `/observation/start` | Start observation session |
| POST | `/observation/stop` | Stop observation session |
| GET | `/observation/summary/{clone_id}/{session_id}` | Get observation summary |
| GET | `/observation/download` | Download observation artifact |

### Admin

| Method | Path | Description |
|--------|------|-------------|
| GET | `/admin/config` | Get config (JSON projection) |
| POST | `/admin/config` | Set config |
| GET | `/admin/config.yaml` | Get full config (YAML) |
| POST | `/admin/test-db-source` | Test source database connection |
| POST | `/admin/probe-source` | Probe a source database and propose a logical retrieval configuration (DBLab 4.2+) |
| GET | `/admin/ws-auth` | WebSocket authentication |

## New in DBLab Engine 4.2

- **`POST /clone/{id}/upgrade`**: upgrade a clone to the Postgres major the instance is configured for (`provision.pgUpgradeImage`). The optional body field `dockerImage` overrides the image the upgraded clone runs. The response is the plan the engine derived (`targetVersion`, `dockerImage`); the clone enters the `UPGRADING` state and the result is visible on `GET /clone/{id}` (`status`, `dbVersion`). `GET /status` reports the instance-wide target as `cloneUpgrade.targetVersion`. See [Upgrade Postgres in a clone](/docs/dblab-howtos/cloning/clone-upgrade).
- **`PATCH /branch/{branchName}` and `PATCH /snapshot/{id}`**: deletion protection for branches and snapshots, with the same body as clone protection (`protected`, `protectionDurationMinutes`). Protected entities are skipped by the [retention sweep](/docs/reference-guides/database-lab-engine-configuration-reference#section-retention-automatic-deletion-of-unused-branches-and-snapshots) and cannot be deleted manually.
- **`POST /admin/probe-source`**: connects to a source database and returns a proposed configuration (provider, Postgres version and image, databases, `shared_buffers`, preload libraries). Used by the UI Simple mode and by [`dblab local-install`](/docs/reference-guides/dblab-client-cli-reference#command-local-install).
- **`clone_upgrade` webhook**: sent when a clone upgrade succeeds. See [Webhook configuration](/docs/reference-guides/database-lab-engine-configuration-reference#section-webhooks-webhook-configuration).
- **`ownerUser` on clones**: when `platform.bindClonesToUser` is enabled, a clone created with a personal token carries the creator's email in `db.ownerUser` (and `owner_user` in the `clone_create` webhook payload). See [Per-user clone access](/docs/dblab-howtos/administration/teleport-integration#per-user-clone-access).

## New in DBLab Engine 4.1

- **`/metrics` endpoint**: Prometheus metrics for monitoring (no authentication required). See [Prometheus monitoring](/docs/database-lab/prometheus-monitoring).
- **Protection leases**: The `CreateClone` and `UpdateClone` requests now accept a `protectionDurationMinutes` field for time-limited clone protection. The `Clone` response includes `protectedTill` showing when protection expires. See [Clone protection](/docs/dblab-howtos/cloning/clone-protection).
- **`clone_delete` webhook**: A new webhook trigger type for clone deletion events. See [Webhook configuration](/docs/reference-guides/database-lab-engine-configuration-reference#section-webhooks-webhook-configuration).

</TabItem>
</Tabs>
