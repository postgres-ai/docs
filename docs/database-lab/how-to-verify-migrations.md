---
title: How to verify database migrations
sidebar_label: Verify migrations
description: "Test PostgreSQL schema migrations on production-sized DBLab 5 thin clones using savepoints, lock and table-rewrite verdicts, schema diffs, same-DSN rewind, and CI pipelines."
keywords:
  - "PostgreSQL migration testing"
  - "verify migration DBLab 5"
  - "AccessExclusiveLock check"
  - "table rewrite detection"
  - "GitHub Actions Postgres migration"
  - "GitLab CI Postgres migration"
---

:::info Pre-release (DBLab v5 beta)
Migration verification verdicts and savepoints ship in DBLab 5 pre-release. No `pgai` build on npm has the DBLab 5 commands yet. Until one is published, the CLI commands below fail.
:::

Running a migration against an empty test database hides the two failures that cause production outages: long `AccessExclusiveLock` waits and full table rewrites on multi-gigabyte tables. DBLab 5 verifies migrations against a full-size thin clone in seconds, measures real lock durations and `relfilenode` changes, and exits with code `4` when a migration breaks policy.

![DBLab 5 migration verification verdict panel](/assets/database-lab/v5/migration-verdict-panel.png)

## The 4-step verification loop

1. **Savepoint** the clone before applying changes.
2. **Verify** the SQL under the lock and rewrite observer.
3. **Diff** the clone against the savepoint to inspect schema, row deltas, and PostgREST breaking changes.
4. **Rewind** the clone back to the savepoint on the exact same host and port.

### Step 1: Create a clone and savepoint

```bash
export PGAI_API_KEY="your-postgresai-api-key"
export PGAI_CLONE_DB_PASSWORD="clone-secret-password"

# Create a clone for this PR or task (through PostgresAI Cloud project proxy)
npx pgai@beta dblab clone create \
  --project main-db \
  --id pr-42 \
  --branch main \
  --db-user agent

# Create a sub-second ZFS savepoint (Postgres stays up; `checkpoint` is also accepted as an alias)
npx pgai@beta dblab savepoint create pr-42 --project main-db --name before-pr-42
```

For a direct self-hosted engine without a Cloud project, create the clone via `POST /api/v5/clone` (or the `dblab` CLI), export `DBLAB_ENGINE_URL` and `DBLAB_TOKEN`, and run `savepoint`, `verify`, and `diff` directly against the engine.

### Step 2: Run migration verification

```bash
npx pgai@beta dblab verify pr-42 \
  --project main-db \
  --file db/migrations/20261208_alter_orders.sql \
  --max-lock-ms 500
```

You can also pipe SQL from stdin with `--file -`, or pass `--json` for CI and agent parsing.

Defaults applied by the engine:

- `max_access_exclusive_ms`: `500` ms
- `lock_timeout`: `2s`
- `statement_timeout`: `5m`
- Fails on full table rewrites (`fail_on_rewrite: true`), data-loss statements (`fail_on_data_loss: true`), and non-concurrent index builds (`fail_on_non_concurrent_index: true`). Pass `--allow-rewrite` on the CLI if a rewrite is intentional.

### Step 3: Read the verdict

A `pass` or `warn` verdict returns exit code `0`. A `fail` verdict returns HTTP `422` and CLI exit code `4`:

```json
{
  "ok": false,
  "code": 4,
  "error": {
    "message": "migration failed the policy: 2 violation(s)",
    "reason": "policy_failed"
  },
  "data": {
    "result": {
      "verdict": "fail",
      "execution_time_ms": 42310,
      "succeeded": true,
      "locks": [
        {
          "relation": "public.orders",
          "lock_mode": "AccessExclusiveLock",
          "duration_ms": 41870,
          "max_duration_ms": 41870
        }
      ],
      "rewrites": [
        {
          "schema": "public",
          "table": "orders",
          "old_relfilenode": 16385,
          "new_relfilenode": 16393,
          "size_bytes": 81604378624
        }
      ],
      "hazards": [
        {
          "code": "ALTER_COLUMN_TYPE",
          "severity": "error",
          "statement_index": 0,
          "relation": "orders",
          "message": "Altering column total type on orders may rewrite the table under AccessExclusiveLock or narrow existing values.",
          "suggestion": "Consider adding a new column, backfilling in batches, and swapping columns."
        },
        {
          "code": "TABLE_REWRITE",
          "severity": "error",
          "statement_index": -1,
          "relation": "public.orders",
          "message": "Table public.orders was rewritten (relfilenode 16385 -> 16393, size 81604378624 bytes)."
        }
      ],
      "invalid_constraints": []
    }
  }
}
```

Key hazard codes to act on:

| Hazard code | Meaning | Fix |
| --- | --- | --- |
| `TABLE_REWRITE` | Postgres assigned a new `relfilenode` and copied the entire table under `AccessExclusiveLock`. | Use an expand-and-contract migration (add column, backfill in batches, swap). |
| `LOCK_DURATION_EXCEEDED` | An `AccessExclusiveLock` exceeded `--max-lock-ms`. | Split into smaller online steps and keep `SET lock_timeout` short with retries. |
| `NON_CONCURRENT_INDEX` | Plain `CREATE INDEX` blocks writes on the table. | Use `CREATE INDEX CONCURRENTLY` outside a transaction block. |
| `DROP_TABLE`, `DROP_COLUMN`, `TRUNCATE_TABLE`, `DELETE_WITHOUT_WHERE` | Destructive data-loss operation. | Require explicit human review before merging. |
| `INVALID_CONSTRAINT` | Migration left a `NOT VALID` constraint unvalidated. | Add a separate `ALTER TABLE ... VALIDATE CONSTRAINT` step. |

Only one verification runs on a given clone at a time. A concurrent call against the same clone returns HTTP `409` (`CONFLICT`).

### Step 4: Diff and rewind

Inspect schema and row-count changes relative to your savepoint, then rewind the clone to try a revised migration:

```bash
# Schema + row-count diff (includes PostgREST breaking-change checks via API)
npx pgai@beta dblab diff pr-42 savepoint:before-pr-42 --project main-db --include-data

# Rewind to the savepoint (host and port stay identical)
npx pgai@beta dblab savepoint rewind pr-42 --project main-db --name before-pr-42
```

If you only need the verdict and want the engine to create a savepoint and rewind automatically, call `POST /api/v5/clone/{id}/verify-migration` with `"reset_after": true` (or use the `dblab_verify_migration` MCP tool, which sets `rewind: true` by default).

## GitHub Actions PR verification template

```yaml
name: Verify DB Migrations (DBLab 5)

on:
  pull_request:
    paths:
      - "db/migrations/**"

jobs:
  verify-migrations:
    runs-on: ubuntu-latest
    env:
      PGAI_API_KEY: ${{ secrets.PGAI_API_KEY }}
      PGAI_CLONE_DB_PASSWORD: ${{ secrets.PGAI_CLONE_DB_PASSWORD }}
      PROJECT: main-db
      CLONE_ID: pr-${{ github.event.pull_request.number }}
    steps:
      - uses: actions/checkout@v4
        with:
          fetch-depth: 0

      - uses: actions/setup-node@v4
        with:
          node-version: 22

      - name: Create thin clone and savepoint
        run: |
          npx pgai@beta dblab clone create \
            --project "$PROJECT" \
            --id "$CLONE_ID" \
            --branch main \
            --db-user ci_agent \
            --json
          npx pgai@beta dblab savepoint create "$CLONE_ID" \
            --project "$PROJECT" \
            --name base \
            --json

      - name: Verify changed migration files
        shell: bash
        run: |
          git diff --name-only --diff-filter=AM "origin/$GITHUB_BASE_REF...HEAD" -- 'db/migrations/*.sql' |
          while IFS= read -r f; do
            echo "Verifying $f"
            npx pgai@beta dblab verify "$CLONE_ID" \
              --project "$PROJECT" \
              --file "$f" \
              --max-lock-ms 500 \
              --json
          done

      - name: Capture schema diff
        if: always()
        run: |
          npx pgai@beta dblab diff "$CLONE_ID" savepoint:base \
            --project "$PROJECT" \
            --include-data \
            --json

      - name: Destroy clone
        if: always()
        run: |
          npx pgai@beta dblab clone destroy "$CLONE_ID" --project "$PROJECT" --json
```

## GitLab CI merge request template

```yaml
verify_migrations:
  stage: test
  image: node:22-alpine
  rules:
    - if: '$CI_PIPELINE_SOURCE == "merge_request_event"'
      changes:
        - db/migrations/**/*
  variables:
    PROJECT: "main-db"
    CLONE_ID: "mr-${CI_MERGE_REQUEST_IID}"
    GIT_DEPTH: "0"
  script:
    - apk add --no-cache git
    - npx pgai@beta dblab clone create --project "$PROJECT" --id "$CLONE_ID" --branch main --db-user ci_agent --json
    - npx pgai@beta dblab savepoint create "$CLONE_ID" --project "$PROJECT" --name base --json
    - |
      set -o pipefail
      git diff --name-only --diff-filter=AM "$CI_MERGE_REQUEST_DIFF_BASE_SHA" HEAD -- 'db/migrations/*.sql' |
      while IFS= read -r f; do
        npx pgai@beta dblab verify "$CLONE_ID" --project "$PROJECT" --file "$f" --max-lock-ms 500 --json
      done
  after_script:
    - npx pgai@beta dblab clone destroy "$CLONE_ID" --project "$PROJECT" --json || true
```

## Using MCP with AI coding agents

When using `npx pgai@beta mcp start --surface dblab` (or `all`), agents can run the entire loop through `dblab_clone`, `dblab_checkpoint`, `dblab_verify_migration`, and `dblab_diff`. Because `dblab_verify_migration` rewinds automatically by default, an agent can test multiple candidate migrations on one clone and hand back the exact lock and rewrite evidence.
