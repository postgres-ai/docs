---
title: How to run PII-isolated Supabase previews
sidebar_label: Supabase & PII isolation
description: "Run per-branch Supabase companion stacks on DBLab 5 thin clones: PostgREST, GoTrue Auth, Mailpit inbox, auth-as JWT impersonation, zero-egress --pii-isolated Docker networks, and preview app containers."
keywords:
  - "DBLab Supabase"
  - "Supabase branching thin clone"
  - "zero-egress PII preview"
  - "Supabase auth-as RLS testing"
  - "Mailpit Supabase DBLab"
---

:::info Pre-release (DBLab v5 beta)
Per-branch Supabase companion stacks and `--pii-isolated` networks ship in DBLab 5 pre-release. No `pgai` build on npm has the DBLab 5 commands yet. Until one is published, the CLI commands below fail.
:::

DBLab 5 attaches a per-branch Supabase companion stack directly to any thin clone. Developers, preview deployments, and AI agents can test PostgREST queries, Row-Level Security (RLS) policies, and auth email flows against full-size data without leaking emails or webhooks to external systems.

The screenshot shows the Supabase & Gov panel before setup: no clone, no stack, and `--pii-isolated` off.

![DBLab 5 Supabase companion stack panel in the empty state: no clone, no stack, PII isolation off](/assets/database-lab/v5/supabase-pii-isolated-stack.png)

## Stack profiles (`--tier`)

Choose the companion footprint you need per clone or branch:

| Tier | Services launched alongside the Postgres clone | Best for |
| --- | --- | --- |
| `db` | `postgres` clone + sink blocking (`pg_net` / webhooks) | Direct SQL, migration testing, `psql` / ORM tests |
| `api` (default) | `postgres`, `postgrest`, `gotrue`, `kong`, `mailpit` | API testing, RLS verification, auth-as flows, AI agents |
| `full` | `api` + Storage overlay and Studio services | Full-stack PR previews and UI QA |

## Zero-egress PII isolation (`--pii-isolated`)

When previewing an application against unmasked or sensitive staging data, pass `--pii-isolated`:

```bash
export DBLAB_ENGINE_URL="http://localhost:2345"
export DBLAB_TOKEN="your-verification-token"

npx pgai@beta dblab supabase up task-42 \
  --tier api \
  --pii-isolated \
  --app-image ghcr.io/acme/web:pr-42
```

What `--pii-isolated` guarantees at the Docker network layer:

1. **Internal-only network (`internal: true`)**: DBLab creates a per-branch Docker network with no external default route and attaches the Postgres clone, Supabase companion services, and optional `--app-image` container to it.
2. **Non-internal networks detached**: standard `bridge` networks are detached from the clone container while internal engine management networks (`dle_network_*`) stay attached.
3. **Host TCP port unbound**: while isolated, the clone's host port is unbound and companions connect over the internal DNS alias. Neither the preview app nor Postgres extensions can reach production APIs, Stripe/Twilio webhooks, or real user mailboxes.
4. **Persists across clone operations**: isolation state is persisted and automatically re-applied after clone resets, checkpoint rewinds, major upgrades, and engine restarts.

Check stack status and endpoints:

```bash
npx pgai@beta dblab supabase status task-42
```

## Impersonating users with `auth-as` and testing RLS speed

Testing RLS policies on an empty database proves syntax only; on a full-size DBLab clone you catch missing indexes that turn RLS checks into sequential scans.

Mint a short-lived JWT for any user in `auth.users` via `POST /api/v5/supabase/branch/{id}/auth-as` (or MCP tool `dblab_supabase` with `action: "auth_as"`):

```bash
# Mint a JWT for a real (or masked) user on clone task-42
AUTH_JSON=$(curl -s -X POST "$DBLAB_ENGINE_URL/api/v5/supabase/branch/task-42/auth-as" \
  -H "Verification-Token: $DBLAB_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"email": "user1042@example.com", "role": "authenticated"}')

JWT=$(echo "$AUTH_JSON" | jq -r '.data.token')

# Query PostgREST as that exact user
curl -s "$API_URL/rest/v1/orders?select=id,total&limit=5" \
  -H "apikey: $ANON_KEY" \
  -H "Authorization: Bearer $JWT"
```

The `auth-as` response also includes ready-to-run `SET LOCAL` SQL (`data.rlsSessionSql`) so you can run `EXPLAIN (ANALYZE, BUFFERS)` directly in Postgres with identical JWT claims:

```sql
begin;
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000001042","role":"authenticated"}';
explain (analyze, buffers) select id, total from orders limit 5;
rollback;
```

## Capturing auth emails in the local Mailpit inbox

Sign-up, password-reset, and magic-link emails sent by GoTrue stay inside the branch's Mailpit sink and never leave the host. Read OTP codes and confirmation links programmatically via the inbox endpoint (or `dblab_supabase` with `action: "inbox"`):

```bash
curl -s -H "Verification-Token: $DBLAB_TOKEN" \
  "$DBLAB_ENGINE_URL/api/v5/supabase/branch/task-42/inbox?limit=5" \
  | jq '.data[0] | {subject, otpCodes, magicLinks}'
```

Outbound `pg_net` HTTP calls and database webhooks are blocked or captured on the clone so background triggers cannot hit production endpoints during preview testing.

## Checking PostgREST breaking changes in schema diffs

Before merging a migration on a Supabase project, run a schema diff with `includePostgREST: true` (or MCP `dblab_diff` with `exposed_schemas: ["public"]`). DBLab flags dropped tables, dropped or renamed columns, and incompatible type changes on exposed PostgREST schemas via `postgrestWarnings` and `hasBreakingPostgREST`.

## Tearing down the stack

```bash
npx pgai@beta dblab supabase down task-42
```

This stops and removes the companion containers, preview app container, and per-branch internal network.
