---
title: How to use embedded Joe
sidebar_label: Embedded Joe
description: "Optimize PostgreSQL queries on full-size DBLab 5 clones with embedded Joe: per-user sessions, branch-following clones, cold/warm EXPLAIN (ANALYZE, BUFFERS), offline plan formatting, and automated optimization evidence bundles."
keywords:
  - "embedded Joe DBLab 5"
  - "pgai joe"
  - "EXPLAIN ANALYZE BUFFERS"
  - "PostgreSQL query optimization"
  - "joe_optimize"
  - "pgprism"
---

:::info Pre-release (DBLab v5 beta)
Embedded Joe inside `dblab-server` ships in DBLab 5 pre-release. No `pgai` build on npm has the DBLab 5 commands yet. Until one is published, the CLI commands below fail.
:::

DBLab 5 embeds Joe directly inside `dblab-server`. You do not need to deploy a separate Joe Bot container or Slack bridge to run isolated `EXPLAIN (ANALYZE, BUFFERS)` and `CREATE INDEX` experiments on production-sized thin clones.

![DBLab 5 embedded Joe workbench](/assets/database-lab/v5/embedded-joe-workbench.png)

## How embedded Joe sessions work

Each Joe session owns a persistent identifier, command history, and a thin clone on a target branch:

- **Per-user isolation**: sessions are scoped per caller. Engine limits default to `500` total sessions (`server.joe.maxSessions`) and `50` sessions per user (`server.joe.maxUserSessions`).
- **Auto-provisioned clones**: running `pgai joe create --branch main` provisions a clone automatically when you omit `--clone`.
- **Branch-following clones**: switching branches with `pgai joe branch <branch>` provisions a clone on the new branch and cleans up the old engine-created clone. Inside a git repository with `.dblab/branches.json` bindings (`pgai dblab branch bind`), `pgai joe` resolves the bound clone automatically so `joe exec` never runs DDL on another branch's clone.
- **Statement timeout**: every Joe statement is cancelled after `server.joe.statementTimeout` (`5m` by default, SQLSTATE `57014`). For very large index builds that exceed 5 minutes, connect directly to the clone via `psql`.
- **Restricted clones**: embedded Joe refuses clones created with `--restricted`; connect to restricted clones with their own user credentials.

## Buffers-first optimization workflow

Follow one simple rule to keep query tuning honest: compare buffer counts (`shared_hit_blocks + shared_read_blocks`) first and wall-clock execution time second. Buffer counts stay stable even when host CPU load fluctuates.

### 1. Create a session and measure the baseline

```bash
export DBLAB_ENGINE_URL="http://localhost:2345"
export DBLAB_TOKEN="your-verification-token"

# Create a persistent session on branch main (auto-provisions a clone)
pgai joe create --name orders-tuning --branch main

# Optional: inspect plan shape without executing the query
pgai joe plan "select * from orders where customer_id = 42 order by created_at desc limit 20"

# Measure cold run (pass 1) and warm run (pass 2)
pgai joe explain \
  "select * from orders where customer_id = 42 order by created_at desc limit 20" \
  --passes 2
```

### 2. Create a savepoint and test a candidate index

Create a savepoint before creating an index so you can rewind cleanly between competing index ideas (`checkpoint` is also accepted as an alias):

```bash
# Find the session's clone ID
pgai joe sessions

# Create a savepoint on that clone
pgai dblab savepoint create <clone-id> --name before-index

# Build a candidate index on the clone (plain create index is faster on clones)
pgai joe exec "create index idx_orders_customer_created on orders (customer_id, created_at desc);"
pgai joe exec "analyze orders;"

# Measure cold and warm passes again
pgai joe explain \
  "select * from orders where customer_id = 42 order by created_at desc limit 20" \
  --passes 2
```

On an isolated clone, plain `CREATE INDEX` is safe and fast. In the SQL you deliver for production, always write `CREATE INDEX CONCURRENTLY`.

### 3. Rewind and compare another candidate

Never leave two experimental indexes on the same clone when measuring, because they affect planner choices and buffer pool usage for each other. Rewind to the savepoint before testing the next idea:

```bash
pgai dblab savepoint rewind <clone-id> --name before-index
```

### 4. Switch branches, inspect history, and clean up

```bash
# Switch the active session to another DBLab branch
pgai joe branch feat-orders-v2

# Switch default session pointer stored in ~/.config/postgresai/joe-v5.json
pgai joe switch <session-id>

# Review recent commands and durations
pgai joe history --limit 20

# Delete the session and its auto-created clone
pgai joe delete <session-id>
```

## Offline buffers-first plan formatting (`pgai joe format`)

`pgai joe format` (alias `pgai joe plan-format`) converts any `EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON)` output into Joe's buffers-first text format without talking to a server:

```bash
psql "$CLONE_DSN" -Atc \
  "explain (analyze, buffers, format json) select * from orders where customer_id = 42 limit 20" \
  | pgai joe format -
```

Pass `--block-size 8192` if you need to override the default 8 KiB Postgres block size when computing byte volumes.

## Automated optimization evidence bundles (`joe_optimize`)

When using the PostgresAI MCP server (`--surface dblab` or `all`), the `joe_optimize` tool automates the entire comparison loop:

1. Creates a base savepoint on the clone.
2. Runs baseline cold passes (rewinding between cold passes so `shared_buffers` starts empty) and warm passes.
3. For each candidate index or query rewrite (up to 10 candidates), rewinds to base, applies the candidate, measures build time and lock mode, runs cold and warm passes, and records the new index size.
4. Rewinds the clone back to the base savepoint so nothing is left dirty.
5. Outputs a reproducible Markdown and JSON evidence bundle with speedup factor, buffer reduction percentage, production `CREATE INDEX CONCURRENTLY` DDL, snapshot ID, Postgres and glibc versions, and a link to visualize plans on `https://pgprism.dev`.

## Testing RLS query performance

On a Supabase clone, run `EXPLAIN (ANALYZE, BUFFERS)` with real user JWT claims so Row-Level Security predicates execute against full-size tables:

- Over MCP (`joe_explain` with local `dsn`), pass `jwt_claims` and `role: "authenticated"`.
- Over SQL or `psql`, wrap the explain in a rolled-back transaction using `SET LOCAL`:

```sql
begin;
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000001042","role":"authenticated"}';
explain (analyze, buffers) select id from orders limit 20;
rollback;
```

## Configuration

Tune embedded Joe limits in `server.yml`:

```yaml
server:
  joe:
    statementTimeout: 5m
    maxSessions: 500
    maxUserSessions: 50
```
