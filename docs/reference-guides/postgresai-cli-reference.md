---
title: PostgresAI CLI reference
sidebar_label: PostgresAI CLI
toc_max_heading_level: 2
keywords:
  - "postgresai cli"
  - "pgai cli"
  - "postgres_ai cli"
  - "postgres_ai monitoring cli"
  - "mcp"
  - "issues"
  - "checkup"
  - "prepare-db"
  - "pgai joe"
  - "joe bot"
  - "pgai dblab"
  - "mon sql"
  - "mon dashboard"
  - "global token"
---

import Tabs from '@theme/Tabs';
import TabItem from '@theme/TabItem';
import CliNavigator from '@site/src/components/CliNavigator';

## Description

PostgresAI Command Line Interface is a tool for working with PostgresAI:
preparing databases for monitoring, running local monitoring stacks,
generating health-check reports, browsing and managing issues in the
PostgresAI Console, running [Joe](/docs/joe-bot) SQL optimization commands
on ephemeral DBLab clones, managing DBLab clones, branches, and snapshots,
running read-only DuckDB SQL queries and inspecting dashboards against a
Monitoring v4 instance, and exposing PostgresAI tools to AI coding clients
over MCP.

The CLI is published as two equivalent npm packages (`pgai` and `postgresai`)
that provide the `pgai` and `postgresai` binaries. Run it directly with
`npx pgai` (no global installation required). Both names accept the same
commands and options; command examples below work with `npx pgai <command>`.

## Requirements

The CLI requires **Node.js 18+ (or Bun 1.0+)**. Older Node versions fail fast with a clear
error rather than breaking partway through a command.

## Getting started

To authenticate and get started, see the [PostgresAI CLI how-to](/docs/postgresai-howtos/postgresai-cli).

## Synopsis

<Tabs groupId="cli-runner" queryString>
<TabItem value="npx" label="npx" default>

```bash
npx pgai [global options] <command> [command options] [arguments...]
```

</TabItem>
<TabItem value="bunx" label="bunx">

```bash
bunx pgai [global options] <command> [command options] [arguments...]
```

</TabItem>
<TabItem value="cli" label="Installed CLI">

```bash
pgai [global options] <command> [command options] [arguments...]
# or, equivalently:
postgresai [global options] <command> [command options] [arguments...]
```

</TabItem>
</Tabs>

Run `npx pgai --help` to list available commands and global options.
For command-specific help, run `npx pgai <command> --help` (works for
nested subcommands too, e.g. `npx pgai mon targets --help`).

## Global options

These options apply to every command and override the corresponding
environment variables and configuration file values:

- `--api-key <key>`: API key (overrides `PGAI_API_KEY`).
- `--api-base-url <url>`: API base URL for backend RPC (overrides `PGAI_API_BASE_URL`; default `https://postgres.ai/api/general/`).
- `--ui-base-url <url>`: UI base URL for browser routes (overrides `PGAI_UI_BASE_URL`; default `https://console.postgres.ai`).
- `--storage-base-url <url>`: Storage base URL for file uploads (overrides `PGAI_STORAGE_BASE_URL`).

Configuration is stored in `~/.config/postgresai/config.json`.

Organization selection (`--org` / `--org-id`) is **not** a global option:
it is registered on each organization-scoped command and goes after the
subcommand. See [Organization selection](#organization-selection).

## Organization selection

An API key is either a **per-organization token** (reaches one
organization) or, since CLI 0.17, a **global token** (bound to you, reaches
every organization you belong to; the key starts with `pai_global_`). To
get a global token, pick **All my organizations** in the organization
picker during [`login`](#command-login). Per-organization tokens work as
before and need no extra options.

A global token cannot guess which organization a command means, so every
organization-scoped command takes:

- `--org <alias>`: organization alias (or the `PGAI_ORG` environment variable).
- `--org-id <id>`: numeric organization id (or the `PGAI_ORG_ID` environment variable).

With a global token, one of them is **required**; without it the command
exits with code `1` before making any request and suggests running
[`orgs`](#command-orgs). With a per-organization token they are optional:
the token carries its own organization.

Rules:

- `--org` always means an alias and `--org-id` always a numeric id (an all-digit alias is legal, so a single option could not tell them apart).
- Any flag beats the environment variables. Passing both flags, or setting both `PGAI_ORG` and `PGAI_ORG_ID`, is an error rather than a silent precedence win. An empty flag value (e.g. `--org "$ORG"` with `$ORG` unset) is also an error; it does not fall back to the environment.
- Place the options after the subcommand: `postgresai projects --org acme` works, `postgresai --org acme projects` is rejected.
- Nothing is stored: there is no "current organization" setting. Logging in with a global token removes any stored organization ID and default project from the configuration file.

Commands that accept the options: `checkup`, `mon sql`, `mon dashboard`, `projects`, and
every subcommand of `issues`, `reports`, `joe`, and `dblab`.
For `mon dashboard`, when you pass a Console dashboard URL without `--org`, `--org-id`, `PGAI_ORG`, or `PGAI_ORG_ID`, the organization alias is inferred from the URL; explicit flags or environment variables override it.
`mon local-install` accepts them too, but needs them only to register the
monitoring instance with a global token; the running stack needs a
per-organization token. Under a global token, `checkup`
requires a selection even with `--no-upload`.

```bash
postgresai orgs                                   # which organizations can this token reach?
postgresai issues list --org acme                 # by alias
postgresai reports list --org-id 5225             # by numeric id
PGAI_ORG=acme postgresai joe plan "select 1" --project main-db   # scripts and agents
```

:::tip Per-organization tokens for servers, CI, and agents
A global token reaches every organization you belong to. On servers, in CI, and for agents, prefer
a per-organization token, so a leaked key exposes one organization.

A monitoring host needs one: `mon local-install --api-key` saves the key in `.pgwatch-config`,
and the stack's report uploader and `instance-jobs` container send no organization selector. A
global token there works for the registration step (with `--org`) and nothing after it: report
uploads fall back to local-only, and `instance-jobs` cannot poll for work.
:::

## Command overview

```
COMMANDS:
  prepare-db            prepare a database for monitoring (idempotent)
  unprepare-db          remove monitoring setup from a database
  checkup               generate health-check reports directly from PostgreSQL
  mon                   manage the local monitoring stack
  login                 top-level alias for `auth login`
  auth                  authenticate and manage the local API key
  orgs                  list organizations the current credential can reach
  joe                   Joe -- plan/EXPLAIN/exec queries on ephemeral DBLab clones
  projects              list the org's projects (shows which have Joe ready)
  dblab                 manage DBLab thin clones, branches, and snapshots
  issues                manage issues, comments, and action items in PostgresAI Console
  reports               list and download checkup reports stored in PostgresAI Console
  mcp                   MCP server integration for AI coding tools
  skills                install bundled PostgresAI agent skills offline
  set-default-project   store the default project for checkup uploads
  set-storage-url       store the storage base URL for file uploads
  feedback              share ideas or feedback about the CLI
  help                  show help
```

## Command: `prepare-db`

Prepare a database for monitoring: create the monitoring user, the
required view(s), and grant permissions. The command is idempotent.

**Usage**

<Tabs groupId="cli-runner" queryString>
<TabItem value="npx" label="npx" default>

```bash
npx pgai prepare-db [conn] [options]
```

</TabItem>
<TabItem value="bunx" label="bunx">

```bash
bunx pgai prepare-db [conn] [options]
```

</TabItem>
<TabItem value="cli" label="Installed CLI">

```bash
pgai prepare-db [conn] [options]
```

</TabItem>
</Tabs>

`[conn]` is an optional positional admin connection string. Both URL
form (`postgresql://admin@host:5432/dbname`) and libpq key/value form
(`"dbname=dbname host=host user=admin"`) are accepted; psql-like
options (`-h`, `-p`, `-U`, `-d`) are also supported.

**Examples**

```bash
postgresai prepare-db postgresql://admin@host:5432/dbname
postgresai prepare-db "dbname=dbname host=host user=admin"
postgresai prepare-db -h host -p 5432 -U admin -d dbname

# Verify only (no changes)
postgresai prepare-db postgresql://admin@host:5432/dbname --verify

# Dry run: print SQL plan
postgresai prepare-db postgresql://admin@host:5432/dbname --print-sql

# Reset only the monitoring role password
postgresai prepare-db postgresql://admin@host:5432/dbname \
  --reset-password --password 'new_password'

# Supabase mode (uses Management API instead of direct connection)
SUPABASE_ACCESS_TOKEN=... SUPABASE_PROJECT_REF=... \
  postgresai prepare-db --supabase
```

**Connection options**

- `-h, --host <host>`: PostgreSQL host (psql-like).
- `-p, --port <port>`: PostgreSQL port (psql-like).
- `-U, --username <username>`: PostgreSQL admin user (psql-like).
- `-d, --dbname <dbname>`: PostgreSQL database name (psql-like).
- `--admin-password <password>`: admin password (otherwise uses `PGPASSWORD` if set).
- `--db-url <url>`: admin connection URL (deprecated; pass it as the positional `[conn]` argument).

**Monitoring role options**

- `--monitoring-user <name>`: monitoring role name to create or update (default: `postgres_ai_mon`).
- `--password <password>`: monitoring role password (overrides `PGAI_MON_PASSWORD`). If neither is provided, a strong password is generated.
- `--print-password`: print the generated monitoring password (dangerous in CI logs).
- `--skip-optional-permissions`: skip optional permissions (RDS / self-managed extras).
- `--provider <provider>`: database provider (e.g. `supabase`); affects which steps run.

**Modes**

- `--verify`: verify that the monitoring role and permissions are in place; make no changes.
- `--reset-password`: reset only the monitoring role password.
- `--print-sql`: print the SQL plan and exit; apply no changes.
- `--json`: output the result as machine-readable JSON.

**Supabase mode**

- `--supabase`: use the Supabase Management API instead of a direct PostgreSQL connection.
- `--supabase-access-token <token>`: Supabase Management API token (or `SUPABASE_ACCESS_TOKEN` env var). Tokens can be created on the [Supabase access tokens page](https://supabase.com/dashboard/account/tokens).
- `--supabase-project-ref <ref>`: Supabase project reference (or `SUPABASE_PROJECT_REF` env var). Auto-detected from a Supabase database URL when one is supplied as `[conn]`.

## Command: `unprepare-db`

Reverse `prepare-db`: drop the monitoring user, views, schema, and
revoke permissions.

**Usage**

```bash
postgresai unprepare-db [conn] [options]
```

**Options**

- `-h, --host`, `-p, --port`, `-U, --username`, `-d, --dbname`,
  `--admin-password`, `--db-url <url>` (deprecated): admin connection
  parameters, same as `prepare-db`.
- `--monitoring-user <name>`: monitoring role to remove (default: `postgres_ai_mon`).
- `--keep-role`: keep the monitoring role; only revoke permissions and drop objects.
- `--provider <provider>`: database provider (affects which steps run).
- `--print-sql`: print the SQL plan and exit; apply no changes.
- `--force`: skip the confirmation prompt.
- `--json`: output the result as machine-readable JSON.

## Command: `checkup`

Generate health-check reports directly from PostgreSQL ("express mode")
and optionally upload them to the PostgresAI Console.

Express mode supports PostgreSQL 14 through PostgreSQL 18, plus PostgreSQL 19
tested through RC1 (PostgreSQL 19 reached general availability on November 19, 2026;
full 19.0 GA validation is in progress). It uses `server_version_num` (`190000`)
for version-aware metric selection and preserves pre-release labels when present.

**Usage**

```bash
# Run all checks
postgresai checkup <conn>

# Run a specific check (CHECK_ID matches /^[A-Z]\d{3}$/i -- case-insensitive, e.g. H002 or h002)
postgresai checkup <CHECK_ID> <conn>
```

`<conn>` accepts the same URL / libpq / psql-like forms as
`prepare-db`.

**Options**

- `--check-id <id>`: specific check to run (or `ALL`). Equivalent to passing the check ID as the first positional argument.
- `--node-name <name>`: node name embedded in reports (default: `node-01`).
- `--output <path>`: write per-check JSON results to this directory. Only the report payload is written; progress and error messages go to stderr, so the output files stay clean.
- `--upload` / `--no-upload`: upload JSON results to PostgresAI Console (requires API key). Default depends on whether an API key is configured.
- `--project <project>`: project name or ID for the upload (used with `--upload`). Defaults to the value stored by [`set-default-project`](#command-set-default-project); a project is auto-generated on first run if needed. With a global token the stored default is ignored and a generated name is not saved, so pass `--project` to upload to a stable project.
- `--json`: print JSON to stdout.
- `--org <alias>` / `--org-id <id>`: organization; required with a global token. See [Organization selection](#organization-selection).

:::tip stdout vs stderr
Progress and error messages are written to **stderr**; **stdout** carries only the report
payload. This means `--json` can be piped safely, for example:

```bash
postgresai checkup <conn> --json | jq '.checks[] | select(.id == "H002")'
```
:::

**Available checks**

Run `postgresai checkup --help` to see the full list of check IDs and titles bundled with your
CLI version. The express-mode checks span the A (general / version / cluster), D (logging and
`pg_stat_statements` settings), F (autovacuum / bloat), G (memory and timeouts), H (index), and I
(I/O) groups: there are no K (query) checks in the express-mode CLI. Autovacuum and bloat checks
worth knowing about:

| Check | Finds |
|-------|-------|
| `F001` | Autovacuum settings, plus configuration linting: effective values, rule-based findings, the effective throughput budget, and scale-factor overrides on the largest tables (0.17+) |
| `F003` | Autovacuum dead tuples, plus trigger analysis (which tables are over their vacuum trigger) and worker/queue saturation (0.17+) |
| `F004` | Autovacuum: heap bloat (estimated) |
| `F005` | Autovacuum: index bloat (estimated) |

Since 0.17, the index checks `H001` (invalid), `H002` (unused), and `H004` (redundant) no longer
report system-catalog indexes (`pg_catalog`, `information_schema`, `pg_toast`, temp schemas), which
cannot be dropped. Expect a one-off drop in unused/redundant index counts after upgrading.

```bash
# Run a single bloat check
postgresai checkup F004 <conn>
```

:::note Bloat checks need the monitoring role
The bloat estimation checks read catalog-level statistics that require the monitoring role
created by [`prepare-db`](#command-prepare-db). When the connection lacks the required
privileges, the check prints a hint:

```
Hint: Run "postgresai prepare-db <connection>" to create required objects.
```

Run `prepare-db` (or connect with a sufficiently privileged role) and re-run the check.

`checkup` still runs on a database that was never prepared (no `postgres_ai` schema): since 0.17
the permission pre-flight no longer aborts there, and `F004` / `F005` report a degraded status with
a warning instead of an empty "healthy" result.
:::

## Command: `mon`

Manage the local monitoring stack (Docker Compose-based: collectors,
VictoriaMetrics, Grafana, …).

**Usage**

```bash
postgresai mon <subcommand> [options]
```

**Subcommands**

- `local-install`: install the local monitoring stack: generate `.env`, configure services, and start them.
- `start`: start monitoring services. Runs `docker compose up -d` **only when the stack is not already running**: if any Grafana/pgwatch container is already up, it prints `Monitoring services are already running` and exits **without** running `up -d` (suggesting `mon restart`). When it does run, `up -d` creates or recreates containers as needed, so it applies a newly pulled image and triggers a `config-init` reseed when the image version no longer matches the config-volume marker. It uses plain `docker compose up -d` (not `--force-recreate`). A full-stack `up -d --force-recreate` is used by `mon local-install` (on a stopped stack only); `mon targets add`/`remove` also force-recreate, but only the two pgwatch collector containers (`pgwatch-prometheus`, `pgwatch-postgres`). On an **already-running** stack a bare `mon start` is therefore a no-op: to apply a pulled image or recreate `config-init` on a live stack, run `docker compose up -d` directly, or `mon stop` then `mon start`.
- `stop`: stop monitoring services.
- `restart [service]`: restart all services or a specific one (`docker compose restart [service]`). Restarts the **existing** containers in place: it does **not** recreate them, does **not** apply a newly pulled image, and does **not** trigger a `config-init` reseed. To apply a new image or changed container env vars on a running stack, recreate the containers with `docker compose up -d` (a bare `mon start` no-ops while the stack is running, since it short-circuits with `Monitoring services are already running`).
- `status`: show services status.
- `health`: check that services are up and healthy.
- `logs [service]`: show logs for all services or a specific one.
- `config`: show monitoring configuration.
- `update-config`: apply configuration changes after editing `.env`: migrates `.env` additively (preserving existing values), refreshes the CLI-owned `docker-compose.yml` for non-git installs, and regenerates the pgwatch `sources.yml` (`docker compose run --rm sources-generator`). Since 0.17, if `sink-prometheus` is running, it is then brought in line with `.env` and the compose file (`docker compose up -d --no-deps sink-prometheus`, which recreates it only if that configuration changed), so the VictoriaMetrics admin-endpoint keys and `VM_*` settings take effect. It does not reload a re-seeded `prometheus.yml`; use `docker compose restart sink-prometheus` for that. It does **not** regenerate the Grafana datasources or restart any other service. Because `sources-generator` depends on `config-init`, a run after a `PGAI_TAG` change also re-seeds the config volume with the new version's files.
- `update`: update the monitoring stack: migrates `.env` additively (preserving existing values), refreshes the repo/compose, and pulls the pinned images for the current tag (`docker compose pull`). Since 0.17 it then recreates `sink-prometheus` if it is running (to apply the VictoriaMetrics admin-endpoint keys) and, when the instance-jobs profile is enabled and the stack is running, starts `instance-jobs` with a scoped `up -d --no-deps`. It does **not** recreate any other service: afterward you must recreate the containers to apply the new images. On a running stack do this with `docker compose up -d` directly (or `mon stop` then `mon start`). Re-running `mon local-install` does not apply them: on a running stack it exits early (see [`mon local-install`](#subcommand-mon-local-install)). The command prints a hint to run `mon restart`, but `docker compose restart` restarts containers in place on the old image and does not apply a pulled image; and a bare `mon start` is a **no-op** while the stack is running (it short-circuits with `Monitoring services are already running`), so it will not apply the new image on its own either. See [Upgrading the monitoring stack](/docs/monitoring/getting-started/upgrade) for the full upgrade flow (including the required `VM_AUTH_*` keys in 0.15).
- `reset [service]`: reset all services or a specific one (removes data).
- `clean`: clean up monitoring artifacts (stops services and removes volumes).
- `check`: system readiness check.
- `shell <service>`: open an interactive shell in a monitoring service container.
- `targets`: manage databases to monitor (see below).
- `sql`: query Monitoring v4 telemetry with read-only DuckDB SQL.
- `dashboard`: inspect a Monitoring v4 dashboard or panel and its SQL.
- `generate-grafana-password`: generate a new Grafana password.
- `show-grafana-credentials`: show Grafana credentials.

### Subcommand: `mon local-install`

Install (or re-install) the local monitoring stack. Replaces the older
`mon quickstart` name.

```bash
postgresai mon local-install [options]
```

**Options**

- `--demo`: demo mode with a sample database (for testing; cannot be combined with `--api-key`).
- `--api-key <key>`: PostgresAI API key for automated report uploads. Saved in `.pgwatch-config` in the monitoring directory (owner-only, `0600`) and in the CLI configuration file. It must be a per-organization token: the stack's report uploader and `instance-jobs` send no organization selector, so a global token registers the instance (with `--org`) but cannot upload reports or poll for jobs.
- `--org <alias>` / `--org-id <id>`: organization to register the monitoring instance in (or `PGAI_ORG` / `PGAI_ORG_ID`). Needed only to register with a global token, which the stack itself cannot use (see `--api-key`); not needed for `--demo` or an install without an API key. See [Organization selection](#organization-selection).
- `--db-url <url>`: PostgreSQL connection URL to monitor (form: `postgresql://user:pass@host:port/db`).
- `--tag <tag>`: Docker image tag to use (e.g. `0.17.0`, `0.17.0-dev.3`).
- `--project <name>`: the PostgresAI Console project, saved as `project_name` in `.pgwatch-config`, where the report uploader reads it. Despite the `--help` text, it is not the Docker Compose project name: the CLI does not set one, so Compose uses the monitoring directory's name. When an `--api-key` is supplied (non-demo install) without `--instance-id`, it is also the project this monitoring instance self-registers in, and it is required for that: there is no default (the former `postgres-ai-monitoring` default was removed), so without `--project` the stack is installed but registration fails and the command exits with code `1`.
- `--instance-id <uuid>`: adopt a monitoring instance already provisioned in the Console instead of self-registering a new one (or `PGAI_INSTANCE_ID`). Set automatically by the Console provisioning flow.
- `--vcpus <n>`: vCPU count of the source database, used for Average Active Sessions (AAS) zone thresholds (or `PGAI_VCPUS`). Used only together with `--instance-id`; a self-registering install ignores it. Omitted or `0` means unknown: the platform keeps the value it recorded at provisioning time. An explicit non-zero value overwrites the stored one; changing it re-arms the AAS backfill.
- `--instance-jobs` / `--no-instance-jobs`: enable or disable the `instance-jobs` container, the outbound job channel the platform uses to send work (such as [`mon sql`](#subcommand-mon-sql) queries) to this instance (or `PGAI_INSTANCE_JOBS=true|false`; `1/0`, `yes/no`, `on/off` also work, anything else is an error). Enabling writes `COMPOSE_PROFILES=instance-jobs` to `.env`, so later `mon start` / `stop` / `update` cover the container; disabling also removes the container. Passing neither keeps the current setting, so a re-install or upgrade never turns the channel on or off.
- `-y, --yes`: accept all defaults and skip interactive prompts.

:::caution Re-running `local-install`
If the stack is running (any Grafana or pgwatch container is up), `local-install` writes `.env`
(plus `--project` to `.pgwatch-config` and, on a non-git install, the CLI-owned
`docker-compose.yml`), starts or removes `instance-jobs` per `--instance-jobs` /
`--no-instance-jobs`, prints `Monitoring services are already running`, and exits. It does not
touch `instances.yml`, save an `--api-key`, register the instance, or recreate other containers,
so it applies no pulled image and no new admin-endpoint key.

On a stopped stack it runs the full install. Outside `--demo`, that rewrites `instances.yml` with
only the `--db-url` target: pass `--db-url` and re-add any other targets with
[`mon targets add`](#subcommand-group-mon-targets) afterwards.
:::

`local-install` writes `.env` in the monitoring directory, preserving
existing `REPLICATOR_PASSWORD`, `VM_AUTH_*`, and (since 0.17) the
VictoriaMetrics admin-endpoint keys `VM_DELETE_AUTH_KEY`,
`VM_SNAPSHOT_AUTH_KEY`, `VM_FORCE_MERGE_AUTH_KEY`, and `VM_PPROF_AUTH_KEY`,
or generating new random ones when missing. Keys that `local-install`
does not manage (for example a retention setting you added by hand) are
kept on rewrite. `VM_AUTH_USERNAME` defaults to `vmauth` when
absent. The replication password is used by the demo PostgreSQL standby,
and the VM auth credentials are required before Docker Compose can
provision Grafana datasources. To rotate VM auth credentials manually,
run `VM_AUTH_PASSWORD="$(openssl rand -base64 18)" ./scripts/rotate-vm-auth.sh`
from the monitoring directory.

### Subcommand: `mon health`

```bash
postgresai mon health [--wait <seconds>]
```

- `--wait <seconds>`: wait up to `<seconds>` for services to become healthy (default: `0`, i.e. check once and return).

When the instance-jobs profile is enabled (see `mon local-install --instance-jobs`), a missing
`instance-jobs` container is reported as a fault (`enabled but not running`); with the profile
off, it is skipped.

### Subcommand: `mon logs`

```bash
postgresai mon logs [service] [options]
```

- `-f, --follow`: follow logs.
- `--tail <lines>`: number of trailing lines (default: `all`).

### Subcommand: `mon clean`

```bash
postgresai mon clean [--keep-volumes]
```

- `--keep-volumes`: keep data volumes (only stop and remove containers).

### Subcommand group: `mon targets`

Manage databases monitored by the local stack.

```bash
postgresai mon targets <subcommand> [args]
```

**Subcommands**

- `list`: list configured monitoring targets.
- `add [conn-string] [name]`: add a Postgres instance to monitor. Both arguments are optional; missing values are prompted for interactively.
- `remove <name>`: remove a monitoring target.
- `test <name>`: test connectivity to a configured target.

`add` and `remove` keep `instances.yml` (which holds connection strings with passwords)
owner-only (`0600`), tightening an existing file with looser permissions.

### Subcommand: `mon sql`

Use CLI 4.0.0-pre12 or later with Monitoring v4. Run one read-only DuckDB SELECT against the monitoring metric store. **`promql` was removed in Monitoring v4**; use SQL for telemetry queries and `mon dashboard` to inspect dashboard data and its SQL.

```bash
npx pgai mon sql --project main-db --json "select metric, count(*) as series_count from series group by metric order by series_count desc limit 20"
npx pgai mon sql --local --json "select metric from metric_dict limit 20"
```

- `--project <id|alias>` or `--instance <uuid>` selects a remote instance. Without either, the CLI reads `.pgwatch-config`.
- `--local` queries the local monitoring server directly; it cannot be combined with `--project` or `--instance`.
- `--org <alias>` or `--org-id <id>` selects the organization for a global API token.
- `--timeout <duration>` sets the wait budget, such as `120s` or `10m`.
- `--json` preserves full 64-bit integer precision in the output. Check `truncated` before relying on an aggregation.

Remote queries require a Console API token and the instance's outbound `instance-jobs` channel. Local mode uses the monitoring token in the install directory. See the [SQL query reference](/docs/monitoring/sql-reference) for authentication, limits, errors, AAS percentiles, and top wait-event/query examples.

### Subcommand: `mon dashboard`

Inspect a Monitoring v4 dashboard or single panel from a PostgresAI Console URL or explicit flags. Hits the platform result cache when the same window was recently viewed in the Console, and returns a compact Markdown digest (or structured JSON with `--json`) with baseline (`p50`), peak with exact UTC timestamp, and server-filled DuckDB SQL ready for [`npx pgai mon sql`](/docs/monitoring/sql-reference) follow-ups. Single-panel views also include a downsampled timeline and sibling panel IDs.

Requires a Console API token (`npx pgai auth login`).

On any Monitoring v4 dashboard in PostgresAI Console, click **Work with AI** to open a dialog with a ready-to-paste prompt, then click **Copy**.

**Usage**

```bash
npx pgai mon dashboard [url] [options]
```

**Examples**

```bash
# Paste an organization-level Console dashboard or panel URL (org, instance, uid, time range, vars, and panel come from the URL)
npx pgai mon dashboard "https://console.postgres.ai/acme/monitoring/instances/<uuid>/dashboards/lock-contention?from=now-6h&to=now&panel=1"

# Target by org, project, dashboard UID, panel ID, and variable filter with JSON output
npx pgai mon dashboard --org acme --project my-db --uid lock-contention --panel 1 --var db_name=app --json
```

**Arguments and options**

- `[url]` — optional PostgresAI Console dashboard URL of the form `https://console.postgres.ai/<org>/monitoring/instances/<uuid>/dashboards/<uid>` (carries org, instance UUID, dashboard UID, `from`/`to`, `var-*` filters, and optional `panel=<id>`). The CLI rejects project-level URLs (`/<org>/projects/<project>/monitoring/...`). On a project page, use the URL from **Work with AI**. Explicit flags except `--project` override URL values. `--project` is ignored when a URL is passed; use `--instance` to override the URL's instance.
- `--instance <uuid>` — monitoring instance UUID (overrides URL). Cannot be combined with `--project`.
- `--project <id|alias>` — project ID, alias, or name (when no URL or `--instance` is passed). When URL, `--instance`, and `--project` are all omitted, falls back to `instance_id` in local `.pgwatch-config`.
- `--uid <uid>` — dashboard UID (default: first dashboard; overrides URL).
- `--panel <id>` — numeric panel ID (non-negative integer) to focus on (default: first 12 panels; overrides URL).
- `--from <time>` — start time: ISO UTC, epoch ms/s, or relative like `now-6h` (default: `now-6h`; overrides URL).
- `--to <time>` — end time: ISO UTC, epoch ms/s, or relative like `now` or `now-1h` (default: `now`; overrides URL).
- `--var <key=value>` — dashboard filter variable (overrides URL `var-<key>`; repeatable for multi-value).
- `--no-sql` — omit server-filled DuckDB SQL from output (SQL is included by default).
- `--raw` — show all series (Markdown and JSON; default cap: 8 series). With `--json`, also show all table rows (default cap: 20) and un-downsampled points. Markdown still caps tables at 15 rows.
- `--timeout <duration>` — wait budget for uncached panels (default: `90s`; max: `1800s`, e.g. `60s` or `2m`).
- `--json` — output structured JSON instead of Markdown.
- `--org <alias>` / `--org-id <id>` — organization selection (or `PGAI_ORG` / `PGAI_ORG_ID`). When a Console URL is passed without `--org`, `--org-id`, `PGAI_ORG`, or `PGAI_ORG_ID`, the organization alias is inferred from the URL; explicit flags or environment variables override it. See [Organization selection](#organization-selection).

**Exit codes**

Exits `0` when all requested panels return results, and `1` if any panel query fails or is unanswered (`incomplete: true` in `--json` output). If `--timeout` runs out before a live panel query finishes, the command prints an error with no digest, or a partial digest with `incomplete: true`; both exit `1`. Raise `--timeout` or pass `--panel`.

## Command: `promql`

Removed in Monitoring v4. Use [`mon sql`](#subcommand-mon-sql) for telemetry queries or [`mon dashboard`](#subcommand-mon-dashboard) for dashboard data and SQL. See the [SQL query reference](/docs/monitoring/sql-reference) for installation and examples. The v4 CLI does not execute PromQL.

## Command: `login`

Authenticate via browser (OAuth) or store an API key directly. This is
the shortest form of `npx pgai auth login`; both commands use the same
options and behavior.

**Usage**

```bash
npx pgai login                            # OAuth via browser
npx pgai login --set-key <key>            # store an API key directly
npx pgai login --port 7777 --debug        # use a fixed callback port with debug output
```

**Options**

- `--set-key <key>`: store an API key directly without going through the OAuth flow.
- `--port <port>`: local callback server port (default: random).
- `--debug`: enable debug output.

The browser flow opens your default browser, prompts for organization
selection, and writes the resulting API key to
`~/.config/postgresai/config.json`. Pick a single organization for a
per-organization token, or **All my organizations** for a global token
(see [Organization selection](#organization-selection)). With a global
token (from the browser flow or `--set-key pai_global_…`) any stored
organization ID and default project are removed, and the command prints
`Scope: all organizations you belong to (global token)`.

## Command: `auth`

Authentication and API-key management. `auth` is a command group; the
default subcommand is `login`, so plain `npx pgai auth` triggers an
OAuth flow.

**Usage**

```bash
npx pgai auth [subcommand] [options]
```

**Subcommands**

- `login` (default): authenticate via browser (OAuth) or store an API key directly.
- `show-key`: show the current API key, masked, with its scope (the stored organization ID, or "all organizations" for a global token).
- `remove-key`: remove the stored API key.

### Subcommand: `auth login`

```bash
npx pgai auth login                          # OAuth via browser
npx pgai auth --set-key <key>                # store an API key directly
npx pgai auth login --port 7777 --debug      # explicit form
```

For a shorter equivalent, use the top-level [`login`](#command-login)
command.

**Options**

- `--set-key <key>`: store an API key directly without going through the OAuth flow.
- `--port <port>`: local callback server port (default: random).
- `--debug`: enable debug output.

The browser flow opens your default browser (OAuth with PKCE), prompts
for organization selection, and writes the resulting API key to
`~/.config/postgresai/config.json`.

`npx pgai login` is also available as a top-level alias for
`npx pgai auth login` (same options).

## Command: `orgs`

List the organizations the current credential can reach (CLI 0.17+): each
row has `org_id`, `alias`, `name`, and `is_active`. Use the values with
`--org <alias>` or `--org-id <id>` (see
[Organization selection](#organization-selection)). A per-organization
token lists only its own organization. `orgs` takes no `--org` itself and
exits `1` if the credential reaches no organization.

```bash
postgresai orgs [--json] [--debug]
```

Output is YAML on a terminal and JSON when piped or with `--json`.

## Command: `joe`

Run [Joe](/docs/joe-bot) SQL optimization commands on ephemeral
[DBLab](/docs/database-lab) thin clones. See the
[Joe from the CLI how-to](/docs/postgresai-howtos/joe-cli) for a
task-oriented walkthrough.

:::note
The `joe` and `projects` commands require CLI 0.16 or later.
:::

**Usage**

```bash
postgresai joe <subcommand> [arguments] [options]
```

**How it works**

Every `joe` subcommand is synchronous: the CLI submits one raw Joe
command (the same text you could type at Joe in the Console or in chat),
then polls for the result until it is ready or the one-shot poll budget
(default 25 seconds) is exhausted. On budget expiry the CLI exits `0` and
prints a resume handle: fetch the result later with
`postgresai joe result <commandId>`. Each invocation starts a fresh
Joe command; the command and its full result (plans, statistics,
recommendations) are stored in the Joe history in the PostgresAI
Console. For a Joe instance that receives commands over the outbound job
channel (it has no inbound URL for the platform to call), the default
wait is sized from the platform's reply (at least 10 minutes, at most 1
hour) instead of 25 seconds; `--budget` still overrides it.

Running Joe commands requires the token owner to hold the
**AllFeaturesUser** or **Admin** role in the organization; other roles
receive `403 Forbidden`.

**Targeting.** Every `joe` subcommand (except `result`) needs a target.
Provide it in one of three ways: pass `--instance-id`, pass `--project`,
or configure a default project once with
[`set-default-project <project>`](#command-set-default-project) and omit
both flags. Resolution order is `--instance-id`, then `--project`, then
the stored default project: an explicit flag always wins. With no flag
**and** no default project configured, the command errors and prompts you
to supply `--instance-id` (or `--project`).

**Shared options** (every subcommand except `result`)

- `--instance-id <id>`: target the Joe instance id directly (skips `--project` resolution). Takes precedence over `--project` and the default project.
- `--project <id|alias>`: target a project by numeric id OR alias/name (case-insensitive; resolved via the projects API: see [`projects`](#command-projects)). Requires the project to have a registered, active Joe instance. When omitted, falls back to the default project set by [`set-default-project`](#command-set-default-project).
- `--budget <seconds>`: one-shot poll budget in seconds (default: `25`).
- `--org <alias>` / `--org-id <id>`: organization; required with a global token (also accepted by `joe result`). See [Organization selection](#organization-selection).
- `--debug`: enable debug output.
- `--json`: output the full result row as raw JSON (includes `plan_text`, structured `plan_json`, `plan_execution_text`, `plan_execution_json`, `stats`, `recommendations`, `queryid`, and, once a result is stored, the Console permalink fields `console_url`, `console_command_id`, `session_id`: see [Console links](/docs/postgresai-howtos/joe-cli#console-links)).

### `joe plan`

`plan <sql>`: plan a query (`EXPLAIN`, plan-only: **no execution**; the fast/safe default).

```bash
postgresai joe plan "select * from users where email = 'x@y.com'" --project main-db
```

### `joe explain`

`explain <sql>`: `EXPLAIN` + `EXPLAIN ANALYZE` a query (**executes** on the DBLab clone).

```bash
postgresai joe explain "select * from users where email = 'x@y.com'" --project 12
```

### `joe exec`

`exec <sql>`: run arbitrary DDL/DML on the clone (e.g. `create index`, `analyze`, `set` planner parameters).

```bash
postgresai joe exec "create index i_users_email on users (email)" --instance-id 34
```

### `joe hypo`

`hypo <args>`: [HypoPG](https://github.com/HYPOPG/hypopg) hypothetical indexes (e.g. `hypo "create index on users (email)"`, `hypo desc`, `hypo reset`).

### `joe activity`

`activity`: running-activity snapshot (`pg_stat_activity`) on the clone.

### `joe terminate`

`terminate <pid>`: `pg_terminate_backend(pid)` on the clone. The pid must be a bare positive integer; anything else is rejected client-side before any API call.

### `joe reset`

`reset`: reset/recreate the session's thin clone.

### `joe describe`

`describe <object>`: `\d`-family schema/relation/index metadata. Takes
`--variant <variant>` to select the `\d`-family form (default `\d`).
Supported variants: `\d`, `\d+`, `\dt`, `\dt+`, `\di`, `\di+`, `\l`,
`\l+`, `\dv`, `\dv+`, `\dm`, `\dm+`.

```bash
postgresai joe describe users --variant '\d+' --project main-db
```

### `joe result`

`result <commandId>`: fetch a Joe command's output by id (resume a
budget-expired one-shot; accepts only `--debug` / `--json` and the
organization options).

```bash
postgresai joe result 3523
```

### DBLab 5 embedded Joe subcommands (pre-release)

In DBLab 5 pre-release (no `pgai` build on npm has the DBLab 5 commands yet), when targeting a DBLab 5 engine (`--engine-url <url>` or `DBLAB_ENGINE_URL`, or Cloud proxy via `--project`), `pgai joe` adds persistent per-user sessions, branch-following clones, multi-pass warm-cache runs (`--passes 1..10` on `plan` and `explain`), automated optimization loops, and offline plan formatting:

- `joe create [--name <name>] [--branch <branch>] [--clone <id>] [--snapshot <id>]`: create a persistent Joe session (auto-provisions a clone when `--clone` is omitted).
- `joe sessions`: list embedded Joe sessions and mark the active session.
- `joe session <id>`: inspect a single embedded Joe session (`GET /joe/sessions/{id}`).
- `joe switch <session> [--clone <id>]`: set the default Joe session in `~/.config/postgresai/joe-v5.json`.
- `joe branch <branch> [--session <id>]`: switch the current session to another branch, provisioning a clone on that branch and cleaning up the previous clone.
- `joe delete <session>`: delete a Joe session and destroy its engine-created clone once unused.
- `joe history [--session <id>] [--limit <n>]`: list recent commands for a session.
- `joe optimize [--clone <id> | --dsn <dsn>] (--query <sql> | --query-file <path|->) [--candidate <name=sql>... | --candidates <json>] [--cold-passes <n>] [--warm-passes <n>] [--keep-savepoints] [--format <bundle-json>]`: run the cold/warm optimization loop across candidate indexes or rewrites, rewind between candidates, and emit a reproducible evidence bundle (or render a saved bundle offline with `--format`; `--keep-checkpoints` is accepted as an alias for `--keep-savepoints`).
- `joe format [file] [--block-size <bytes>]` (alias `plan-format`): render `EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON)` into Joe's buffers-first text report completely offline (`-` reads stdin).

See [How to use embedded Joe](/docs/database-lab/how-to-use-embedded-joe) for end-to-end workflows.

### Output and exit codes for `joe`

Human-readable output prints `command <id> · ok` followed by whichever
sections the result contains: the response text, `plan:`, client-side
plan flags (`⚑ …`, e.g. flagging a Seq Scan), `execution plan (EXPLAIN
ANALYZE):`, `stats:`, `recommendations:`, and the `queryid`.

Exit codes:

- `0`: terminal `ok` result, or budget expired (resume by id).
- `1`: terminal `error` result, `result` on a still-pending command, or any other failure.

## Command: `projects`

List the organization's projects, showing which ones have Joe ready.
This is org-level discovery (not a Joe endpoint): it powers
`--project <id|alias>` resolution for [`joe`](#command-joe) commands.

**Usage**

```bash
postgresai projects [--json] [--debug] [--org <alias> | --org-id <id>]
```

**Output columns**

- `PROJECT_ID`: numeric project id (usable as `--project <id>`).
- `ALIAS`: project alias (usable as `--project <alias>`; `-` if not set).
- `PROJECT`: human-readable project name.
- `JOE`: `ready` when the project has an active Joe instance targetable by `joe` commands; `no` otherwise.
- `TUNNEL`: whether the project's DBLab tunnel is connected.

With `--json`, each row also includes `instance_id` (the Joe instance id
that `joe` commands target: usable as `--instance-id`) and
`dblab_instance_id` (the project's active DBLab instance, not used by
`joe` commands).

```
PROJECT_ID  ALIAS      PROJECT        JOE    TUNNEL
12          main-db    Main DB        ready  yes
15          analytics  Analytics      no     no
```

## Interactive DBLab 5 and Joe command navigator (pre-release)

Browse DBLab 5 and embedded Joe CLI commands, switch between `npx`, `bunx`, and installed `pgai` runners, toggle direct engine (`--engine-url`) vs Cloud proxy (`--project`), and inspect the `0..4` exit code contract.

<CliNavigator />

## Command: `dblab`

Manage [DBLab](/docs/database-lab) thin clones, branches, and snapshots
of a project's DBLab instance (CLI 0.16+). The commands proxy the same
Platform DBLab API the Console uses: the CLI resolves the project's active
DBLab instance through the projects listing (see
[`projects`](#command-projects)), then forwards the call.

In **DBLab 5 pre-release** (no `pgai` build on npm has the DBLab 5 commands yet), `dblab` also adds savepoints (with `checkpoint` accepted as an alias), PG18 subclones, migration verification, schema/data diff, logical CDC with PII masking, bidirectional ZFS pull/push, governance, and Supabase companion stacks over two transports:

- **Direct engine**: pass `--engine-url <url>` (or set `DBLAB_ENGINE_URL`) and `--token <token>` (or `DBLAB_TOKEN`). Non-loopback `http://` URLs are refused unless `DBLAB_ALLOW_HTTP=1`.
- **PostgresAI Cloud proxy**: pass `--project <id|alias>` to route through the Platform API.

Target resolution precedence: `--engine-url` > `--project` > `DBLAB_ENGINE_URL` > `.dblab/config.json` (`engine_url` requires `DBLAB_TRUST_REPO_CONFIG=1` or `DBLAB_TRUSTED_ENGINES`; tokens in repo files are always ignored).

**Usage**

```bash
postgresai dblab <clone|branch|snapshot> <subcommand> [arguments] --project <id|alias> [options]
```

**Shared options** (every subcommand)

- `--project <id|alias>`: **required** in DBLab 4.x and Cloud proxy mode (in DBLab 5 pre-release, pass `--engine-url` for direct engine mode instead). Project by numeric id, or by alias or name (case-insensitive). The project must have an active DBLab instance registered in the Console.
- `--org <alias>` / `--org-id <id>`: organization; required with a global token. See [Organization selection](#organization-selection).
- `--json`: output raw JSON. Without it, output is YAML on a terminal and JSON when piped.
- `--debug`: enable debug output (clone passwords are redacted).

**Permissions.** Listing, viewing, creating, and `clone reset` work for
any valid token for the organization. The destructive commands: `clone
destroy`, `branch delete`, and `snapshot destroy`: require the token
owner to hold the **Admin** or **AllFeaturesUser** role; other roles
receive HTTP `403`.

**Lost replies.** If a call times out or its reply is lost, the CLI does
not re-send it, because it may still complete on the instance. Check the
current state (for example `dblab clone list`) before running the command
again.

### `dblab clone`

- `create`: create a thin clone of the project's database.
  - `--branch <branch>`: branch to clone from.
  - `--snapshot <id>`: snapshot to clone from.
  - `--id <id>`: clone id (DBLab generates one when omitted).
  - `--db-user <user>`: database user for the clone. Its password is read from the `PGAI_CLONE_DB_PASSWORD` environment variable; set both or neither.
  - `--protected`: protect the clone from auto-deletion.
  - `--subclones <N>`: (DBLab 5 pre-release) pre-create `N` isolated Postgres 18 database subclones inside the new clone using `CREATE DATABASE ... STRATEGY = FILE_COPY` with `file_copy_method = clone`. Requires Postgres 18+ and **OpenZFS >= 2.2.4** (2.3+ recommended) with `feature@block_cloning` enabled or active; OpenZFS 2.2.0-2.2.3 are blocked because of block-cloning data corruption bugs.
- `list`: list the project's clones.
- `status <cloneId>`: show a clone's status. Like `create`, the reply can include connection details, so treat the output as sensitive.
- `reset <cloneId>`: reset a clone: `--snapshot <id>` to reset to a specific snapshot, or `--latest` (the default when no snapshot is given).
- `destroy <cloneId>`: destroy a clone (Admin or AllFeaturesUser).

### `dblab branch`

- `list`: list the project's branches.
- `create <name>`: create a branch; `--snapshot <id>` to base it on a snapshot, `--base-branch <branch>` to fork from a parent branch.
- `delete <name>`: delete a branch (Admin or AllFeaturesUser).
- `log <name>`: show a branch's snapshot log.

### `dblab snapshot`

- `list`: list the project's snapshots; filter with `--branch <branch>` or `--dataset <dataset>`.
- `create`: create a snapshot from a clone: `--clone <id>` (required), optional `--message <message>`.
- `destroy <snapshotId>`: destroy a snapshot (Admin or AllFeaturesUser); `--force` deletes it even when dependent clones exist.

**Examples**

```bash
read -rs PGAI_CLONE_DB_PASSWORD && export PGAI_CLONE_DB_PASSWORD   # type the password; not echoed
postgresai dblab clone create --project main-db --db-user dev --protected
postgresai dblab clone list --project main-db
postgresai dblab snapshot create --project main-db --clone <clone-id> --message "after migration"
postgresai dblab branch create feature-x --project main-db --snapshot <snapshot-id>
postgresai dblab clone destroy <clone-id> --project main-db
```

### `dblab deploy`

Deploys DBLab Engine and Joe in PostgresAI cloud from a source database, then follows the deploy until
it is ready.

```bash
PGPASSWORD=<password> postgresai dblab deploy 'postgresql://<user>@<host>:5432/<db>'
```

- `--size S|M|L` (default `S`), `--disk <GiB>` (default 50), `--cloud hetzner|aws|gcp`, `--location <location>`.
- `--provider generic|rds|supabase`: where the source runs (default: detected).
- `--name`, `--wait <minutes>` / `--no-wait`, `--yes`, `--json`: as in `mon deploy`.
- It shows the estimated monthly cost before asking. Without a payment method it stops with the
  billing page (exit 3).

The server gets no SSH keys of yours. Clones are reached through an SSH tunnel as `dblab-tunnel`; allow
your key with [`dblab access`](#dblab-access) once the deploy is ready.

`dblab instances list`, `dblab instances watch <id|name>` and `dblab instances delete <id|name>` list,
follow and delete DBLabs.

### `dblab access`

Which SSH keys can open a tunnel to the clones of a DBLab in PostgresAI cloud. The tunnel user,
`dblab-tunnel`, can only forward connections to the clone ports; it has no shell on the server.
Organization admins change the keys; a change applies to new connections within a minute.

- `list <id|name>`: the allowed keys and the tunnel command.
- `add <id|name> --public-key-file <path>`: allow a public key; it is added to the organization's SSH
  keys if it is new (`--name` names it). A private key file is refused.
- `add <id|name> --ssh-key <name|id>...`: allow keys the organization already has.
- `remove <id|name> --ssh-key <name|id>...`: stop keys from opening a tunnel; the organization keeps them.

```bash
postgresai dblab access add main-db --public-key-file ~/.ssh/id_ed25519.pub
ssh -N -L 6000:127.0.0.1:6000 dblab-tunnel@<server ip>
psql "host=127.0.0.1 port=6000 user=<clone user> dbname=postgres"
```

## Command: `issues`

Manage issues, comments, and action items in the PostgresAI Console.

**Usage**

```bash
postgresai issues <subcommand> [options]
```

All `issues` subcommands accept `--debug` (enable debug output) and
`--json` (force raw JSON output instead of the default human-friendly
YAML). When stdout is not a TTY (e.g. piped or redirected), JSON is
selected automatically. All of them also accept `--org <alias>` /
`--org-id <id>`, required with a global token (see
[Organization selection](#organization-selection)).

**Subcommands**

- `list`: list issues.
- `view <issueId>`: view issue details and comments.
- `create <title> [options]`: create a new issue.
- `update <issueId> [options]`: update an existing issue.
- `post-comment <issueId> <content> [options]`: post a comment.
- `update-comment <commentId> <content> [options]`: update an existing comment.
- `files upload <path>`: upload a file to storage and print a markdown link.
- `files download <url> [-o <path>]`: download a file from storage.
- `action-items <issueId>`: list action items for an issue.
- `view-action-item <id> [<id> ...]`: view one or more action items in detail.
- `create-action-item <issueId> <title> [options]`: create an action item.
- `update-action-item <actionItemId> [options]`: update an action item.

### `issues list`

```bash
postgresai issues list [--status <status>] [--limit <n>] [--offset <n>]
```

- `--status <status>`: filter by status: `open` (default), `closed`, or `all`. Any other value is rejected.
- `--limit <n>`: maximum number of issues to return (default: `20`).
- `--offset <n>`: number of issues to skip (default: `0`).

:::note Changed in 0.17
`issues list` shows only **open** issues unless you pass `--status closed`
or `--status all` (before 0.17 the default was `all`). `issues list` and
`issues view` print `status` as `open` / `closed` instead of `0` / `1`,
including in JSON output: update scripts that compare `.status == 0`
to `.status == "open"`.
:::

### `issues view`

```bash
postgresai issues view <issueId>
```

### `issues create`

```bash
postgresai issues create <title> [options]
```

- `--org <alias>` / `--org-id <id>`: organization to create the issue in. Optional with a per-organization token (defaults to the stored organization ID); required with a global token.
- `--project-id <id>`: project ID.
- `--description <text>`: issue description (use `\n` for newlines).
- `--label <label>`: issue label; repeat to add multiple.
- `--attach <path>`: attach a local file (uploads to storage and appends a markdown link to the description); repeatable.

### `issues update`

```bash
postgresai issues update <issueId> [options]
```

- `--title <text>`: new title (use `\n` for newlines).
- `--description <text>`: new description (use `\n` for newlines).
- `--status <value>`: `open`, `closed`, `0`, or `1`.
- `--label <label>`: set labels; repeatable. If provided, replaces existing labels.
- `--clear-labels`: set labels to an empty list.
- `--attach <path>`: attach a file; appends a markdown link to `--description`. If `--description` is omitted, the existing description is fetched and the link appended to it.

### `issues post-comment`

```bash
postgresai issues post-comment <issueId> <content> [options]
```

- `--parent <uuid>`: parent comment ID (for threaded replies).
- `--attach <path>`: attach a file; appends a markdown link to the comment body. Repeatable.

### `issues update-comment`

```bash
postgresai issues update-comment <commentId> <content> [options]
```

- `--attach <path>`: attach a file; appends a markdown link to `<content>`. Repeatable.

### `issues files`

```bash
# Upload a local file; prints the storage URL and a ready-to-paste markdown link.
postgresai issues files upload <path>

# Download a file from storage; without -o, derives the filename from the URL.
postgresai issues files download <url> [-o <output_path>]
```

#### Attaching files to issues and comments (`--attach`)

`create`, `update`, `post-comment`, and `update-comment` accept a
repeatable `--attach <path>` flag. Each file is uploaded to PostgresAI
storage and a markdown link is appended to the comment body or issue
description. Image extensions (`.png`, `.jpg`, `.jpeg`, `.gif`,
`.webp`, `.svg`, `.bmp`, `.ico`) render inline as `![](url)`; other
files render as `[](url)`. Multiple `--attach` flags preserve order;
each link goes on its own line.

```bash
# Attach a screenshot to a new comment
postgresai issues post-comment <issueId> "Saw this in prod" --attach screenshot.png

# Attach multiple files to a new issue
postgresai issues create "Slow query" --org-id 4 \
  --description "Plan attached" --attach plan.txt --attach flame.svg

# Attach a file to an existing issue without changing the description
postgresai issues update <issueId> --attach trace.log
```

### `issues action-items`

```bash
postgresai issues action-items <issueId>
postgresai issues view-action-item <actionItemId> [<actionItemId> ...]
```

### `issues create-action-item`

```bash
postgresai issues create-action-item <issueId> <title> [options]
```

- `--description <text>`: detailed description (use `\n` for newlines).
- `--sql-action <sql>`: SQL command to execute.
- `--config <json>`: config change as JSON, e.g. `'{"parameter":"work_mem","value":"64MB"}'`. Repeatable.

### `issues update-action-item`

```bash
postgresai issues update-action-item <actionItemId> [options]
```

- `--title <text>`, `--description <text>`: update title or description.
- `--done` / `--not-done`: mark as done or not done.
- `--status <value>`: `waiting_for_approval`, `approved`, or `rejected`.
- `--status-reason <text>`: reason for the status change.
- `--sql-action <sql>`: update the SQL command (use `""` to clear).
- `--config <json>`: replace config changes; repeatable.
- `--clear-configs`: remove all config changes.

### Output format for `issues` commands

By default, `issues` commands print human-friendly YAML to a terminal.
For scripting:

- Pass `--json` to force JSON output:

  ```bash
  postgresai issues list --json | jq '.[] | {id, title}'
  ```

- Or rely on auto-detection: when stdout is not a TTY, output is JSON
  automatically:

  ```bash
  postgresai issues view <issueId> > issue.json
  ```

## Command: `reports`

List and download checkup reports stored in the PostgresAI Console.

**Usage**

```bash
postgresai reports <subcommand> [options]
```

**Subcommands**

- `list [options]`: list checkup reports.
- `files [reportId] [options]`: list files (metadata only) of a checkup report.
- `data [reportId] [options]`: fetch report file contents (JSON; markdown only for legacy postgres-checkup uploads).

All `reports` subcommands accept `--org <alias>` / `--org-id <id>`,
required with a global token (see
[Organization selection](#organization-selection)).

### `reports list`

```bash
postgresai reports list [options]
```

- `--project-id <id>`: filter by project ID.
- `--limit <n>`: maximum number of reports to return (default: `20`, max: `100`).
- `--before <date>`: show reports created before this date (`YYYY-MM-DD`, `DD.MM.YYYY`, etc.).
- `--all`: fetch all reports (paginated automatically). Mutually exclusive with `--before`.
- `--json`: output raw JSON.

### `reports files`

```bash
postgresai reports files [reportId] [options]
```

Either `reportId` or `--check-id` is required.

- `--type <type>`: file type: `json` (default), or `md` for markdown that the legacy postgres-checkup tool uploaded.
- `--check-id <id>`: filter by check ID (e.g. `H002`).
- `--json`: output raw JSON.

### `reports data`

```bash
postgresai reports data [reportId] [options]
```

- `--type <type>`: file type: `json` (default), or `md` for markdown that the legacy postgres-checkup tool uploaded.
- `--check-id <id>`: filter by check ID (e.g. `H002`).
- `--formatted`: render `md` files with ANSI styling in a terminal (experimental). In a terminal, JSON is indented by default; piped output stays as stored.
- `-o, --output <dir>`: save files to a directory (using their original filenames).
- `--json`: print files and metadata as one JSON array (for scripts / jq).

## Command: `mcp`

MCP (Model Context Protocol) server integration for AI coding tools.

**Usage**

```bash
npx pgai mcp <subcommand> [options]
```

**Subcommands**

- `start [--surface <all|dblab|monitoring|pgai>] [--debug]` -- start the MCP stdio server, exposing PostgresAI tools.
- `install [client] [--surface <all|dblab|monitoring|pgai>]` -- install MCP client configuration for a supported AI coding tool. The installer writes bare `npx -y pgai mcp start [--surface <surface>]`. No `pgai` build on npm has the `--surface` option yet. Until one is published, `mcp install --surface` and the entry it adds both fail.
- `serve [--host <host>] [--port <port>] [--surface dblab] [--resource-url <url>]` -- (DBLab 5 beta) serve the 18 DBLab and Joe tools over Streamable HTTP for cloud agents.

See the [Interactive PostgresAI MCP reference](/docs/reference-guides/postgresai-mcp-reference) for every tool schema, safety hint, and client config generator.

### `mcp start`

```bash
npx pgai mcp start [--debug]
# DBLab 5 pre-release, not on npm yet: select tool surface (all | dblab | monitoring | pgai)
npx pgai@beta mcp start --surface all [--debug]
```

Starts an MCP server over stdio. Intended to be launched by an MCP
client (Claude Code, Antigravity, Codex, Cursor, or OpenCode) rather
than invoked directly. `--surface` defaults to `pgai` (alias `monitoring`, 19 Console and monitoring tools); in the DBLab 5 CLI (not on npm yet), pass `--surface dblab` for the 18 DBLab 5 and Joe tools or `--surface all` for all 37 tools.

### `mcp serve` (DBLab 5 beta)

```bash
npx pgai@beta mcp serve --host 127.0.0.1 --port 8787 --surface dblab \
  --resource-url https://mcp.example.com/mcp
```

Serves the 18 DBLab 5 and Joe tools over Streamable HTTP (`POST/GET/DELETE /mcp`) for cloud agents that cannot spawn a local stdio process. No `pgai` build on npm has `mcp serve` yet. Bearer tokens are verified against PostgresAI using your account `PGAI_API_KEY` (the server also exposes RFC 9728 metadata at `/.well-known/oauth-protected-resource/mcp`). Every valid key carries both `dblab:read` and `dblab:write` scopes today, so a key cannot be limited to read-only tools. Put TLS in front before exposing it beyond `127.0.0.1`.

### `mcp install`

The five-client installer is available in **pgai 4.0.0-rc.9+**. Use the prerelease command below; see [prerelease installation and older cache paths](/docs/postgresai-howtos/how-to-install-mcp#install-mcp) for version selection and migration.

```bash
npx pgai@rc mcp install [client]
```

Registers `npx -y pgai mcp start` with your AI coding tool so no global
installation is required.

`client` may be one of:

- `claude-code` (alias `claude`): runs `claude mcp add -s user postgresai -- npx -y pgai mcp start`.
- `antigravity` (alias `agy`): writes `mcpServers.postgresai` to `~/.gemini/config/mcp_config.json`.
- `codex`: runs `codex mcp add postgresai -- npx -y pgai mcp start`.
- `cursor`: writes `mcpServers.postgresai` to `~/.cursor/mcp.json`.
- `opencode`: writes `mcp.postgresai` to `~/.config/opencode/opencode.json`.

If `client` is omitted, you are prompted to choose interactively
(1=Cursor, 2=Claude Code, 3=Antigravity, 4=Codex, 5=OpenCode).

:::note

`npx pgai@rc mcp install` registers `npx -y pgai mcp start` cleanly in the
client configuration, with zero global installation required and no
pinned transient cache path. Older installers can register `~/.npm/_npx/...`
paths that break after cache cleanup; rerun the installer above to replace them.

For Claude Code, remove the existing user-scoped entry first: `claude mcp add` exits with an error if `postgresai` already exists.

```bash
claude mcp remove -s user postgresai
npx pgai@rc mcp install claude-code
```

:::

A Cursor (`~/.cursor/mcp.json`) or Antigravity (`~/.gemini/config/mcp_config.json`)
entry written by `mcp install` looks like:

```json
{
  "mcpServers": {
    "postgresai": {
      "command": "npx",
      "args": ["-y", "pgai", "mcp", "start"]
    }
  }
}
```

An OpenCode (`~/.config/opencode/opencode.json`) entry looks like:

```json
{
  "mcp": {
    "postgresai": {
      "type": "local",
      "command": ["npx", "-y", "pgai", "mcp", "start"],
      "enabled": true
    }
  }
}
```

To point the server at a non-production endpoint, add an `env` block
inside the server entry for `mcpServers` clients:

```json
"env": {
  "PGAI_API_BASE_URL": "https://v2.postgres.ai/api/general/",
  "PGAI_UI_BASE_URL": "https://console-dev.postgres.ai"
}
```

For OpenCode, use `environment` inside `mcp.postgresai` instead of `env`:

```json
"environment": {
  "PGAI_API_BASE_URL": "https://v2.postgres.ai/api/general/",
  "PGAI_UI_BASE_URL": "https://console-dev.postgres.ai"
}
```

**MCP tools exposed**

The MCP server registers 19 tools in six groups (including Monitoring v4 dashboard inspection via `mon_dashboard` and read-only DuckDB SQL over telemetry via `mon_sql`).

*Organizations:*

- `orgs_list`: list organizations the current API token can reach, matching `npx pgai orgs --json`. Call this first with a global token to discover valid `org_id` values.

*Issues:*

- `list_issues`: same JSON as `npx pgai issues list`.
- `view_issue`: view a single issue with its comments.
- `create_issue`: create a new issue.
- `update_issue`: update title / description / status / labels.
- `post_issue_comment`: post a comment.
- `update_issue_comment`: update an existing comment.

*Action items:*

- `list_action_items`: list action items for an issue.
- `view_action_item`: view one or more action items with full detail.
- `create_action_item`: create an action item (title, description, optional `sql_action` and config changes) for an issue.
- `update_action_item`: mark done / not done, approve / reject, or edit an action item.

*Reports:* (new in 0.15: the only place the reports capability is exposed to AI agents)

- `list_reports`: list checkup reports (metadata: id, project, status, timestamps; supports `before_date` filtering).
- `list_report_files`: list the JSON files of a report, one per check (filter by `report_id`, `type`, or `check_id`).
- `get_report_data`: fetch the JSON data of a report's checks. For findings and recommendations, use the issues tools.

*Monitoring:*

- `deploy_monitoring`: put a database under PostgresAI Cloud monitoring, the same as `npx pgai mon deploy`. A billed box is provisioned only with `yes: true`; without it the result is `action_required` with the price.
- `mon_sql`: run read-only DuckDB SQL over PostgresAI Monitoring v4 Parquet telemetry (`wait_events`, locks, `pg_stat_statements`, host metrics), matching `npx pgai mon sql`.
- `mon_dashboard`: inspect a Monitoring v4 dashboard or single panel by Console URL or flags (`url?`, `project?`, `instance_id?`, `org_id?`, `uid?`, `panel?`, `from?`, `to?`, `vars?`, `include_sql?`, `raw?`, `format?`, `timeout_seconds?`), matching [`npx pgai mon dashboard`](#subcommand-mon-dashboard). `url` must be an organization-level dashboard URL, as for the CLI. Parameters except `project` override URL values. `project` is ignored when `url` is passed; use `instance_id` to override the URL's instance. `raw: true` shows all series; with `format: "json"`, it also returns all table rows and un-downsampled points. Returns a Markdown digest (from the result cache when the window was recently viewed), or JSON with `format: "json"`, with `p50`, peak timestamp, and server-filled DuckDB SQL for `mon_sql` follow-ups; defaults match the CLI (`now-6h`..`now`, `include_sql: true`, `timeout_seconds: 90`).

*Files:*

- `upload_file`: upload a local file and return the storage URL plus a ready-to-paste markdown link.
- `download_file`: download a file from storage.

*DBLab 5 and Joe (pre-release, `--surface dblab` or `--surface all`):*

18 additional tools (`37` total with `--surface all`): `dblab_probe`, `dblab_status`, `dblab_branch`, `dblab_clone`, `dblab_snapshot`, `dblab_subclone`, `dblab_checkpoint`, `dblab_verify_migration`, `dblab_diff`, `dblab_cdc`, `dblab_masking`, `dblab_pull`, `dblab_governance`, `dblab_supabase`, `joe_sessions`, `joe_explain`, `joe_exec`, and `joe_optimize`. See the [PostgresAI MCP reference](/docs/reference-guides/postgresai-mcp-reference) for every parameter and safety hint.

**Organization (`org_id`).** Every organization-scoped tool takes an optional numeric `org_id`
argument. With a per-organization token it falls back to the stored
organization ID; with a **global token it is required**: the server does not
assume an organization (exception: `mon_dashboard` with a Console `url` does
not need `org_id`; it uses `org_id`, then `PGAI_ORG` / `PGAI_ORG_ID`, then the
organization alias in the URL). Run
[`npx pgai orgs`](#command-orgs) to find the IDs. As in the CLI, `list_issues`
and `view_issue` return `status` as `open` / `closed`; unlike the CLI,
`list_issues` without `status` returns both open and closed issues (pass
`status: "open"` to match the CLI default).

The issue / comment tools accept an optional `attachments: string[]` of
local file paths. Each file is uploaded to PostgresAI storage and the
resulting markdown link is appended to the comment body or issue
description, using the same image-extension rules as the `--attach`
CLI flag.

For `post_issue_comment` and `update_issue_comment`, either `content` or
`attachments` must be non-empty (attachments alone are allowed). For
`update_issue` with `attachments` but no `description`, the existing
description is fetched first and the new links are appended to it.

#### MCP threat model

The MCP server runs in your local user account with your PostgresAI API
key. It treats the connected MCP client (the LLM agent) as **trusted**  -- 
the same way the CLI treats you when you type a command. In particular:

- `upload_file` and the `attachments: string[]` parameter on the issue /
  comment tools read **any local file the CLI process can read**,
  including secrets like `~/.ssh/id_rsa`, `~/.aws/credentials`, or
  `~/.config/postgresai/config.json` (which contains your own API
  key). The file's bytes are uploaded to PostgresAI storage and the
  resulting URL becomes visible to anyone with read access to the
  issue or comment it ends up in.
- `download_file` writes to **any path the CLI process can write to**
  when `output_path` is supplied (`~/.ssh/authorized_keys`,
  `~/.bashrc`, etc. are all fair game). When `output_path` is omitted,
  downloads are restricted to the current working directory.

This is fine when the agent and the upstream context the agent is
reading are trusted. It is **not** safe to run this MCP server against
an agent that is processing untrusted text (issue bodies, comments, web
pages, third-party docs) without additional sandboxing: a
prompt-injection in any input the agent reads could be used to
exfiltrate local secrets or write arbitrary files. If you need to
expose this MCP server to such an agent, run the agent (and this
server) in a container or restricted user account that has no access
to anything sensitive.

## Command: `skills`

Install, list, or remove bundled PostgresAI agent skills offline without logging in. Use `npx pgai skills` for the `postgresai` skill. `pgai@beta` has no `skills` command. The DBLab 5 CLI adds `dblab-daily-agent` and `dblab-cloud-setup`. No `pgai` build on npm has these two skills yet, so the `pgai@beta` commands below fail until one is published. Supported `--agent` targets: `claude`, `antigravity` (`agy`), `codex`, `cursor`, `opencode`, `universal`, or `all`.

```bash
npx pgai skills install --global                           # core skills, including postgresai
npx pgai skills list
npx pgai@beta skills install dblab-daily-agent --project   # fails until published
npx pgai@beta skills remove dblab-cloud-setup --global     # fails until published
```

## Command: `set-default-project`

Store the default project used for `checkup` uploads and other
project-scoped operations.

```bash
postgresai set-default-project <project>
```

## Command: `set-storage-url`

Store the storage base URL used for file uploads. Equivalent to setting
`PGAI_STORAGE_BASE_URL` permanently in the configuration file.

```bash
postgresai set-storage-url <url>
```

## Command: `feedback`

Print where to share ideas or feedback about the CLI.

```bash
postgresai feedback [--open] [--json]
```

- `--open`: also open the feedback page in your browser.
- `--json`: print the feedback URL as JSON.

## Configuration

The CLI stores configuration in `~/.config/postgresai/config.json`,
including:

- API key
- API / UI / storage base URLs
- Organization ID (per-organization tokens only)
- Default project (per-organization tokens only)

The file is kept owner-only (`0600`), since it holds the API key.

### Configuration priority

API key resolution order:

1. Command-line option (`--api-key`).
2. Environment variable (`PGAI_API_KEY`).
3. User config file (`~/.config/postgresai/config.json`).
4. Legacy project config (`.pgwatch-config`).

Base URL resolution order:

- API base URL (`apiBaseUrl`):
  1. Command-line option (`--api-base-url`).
  2. Environment variable (`PGAI_API_BASE_URL`).
  3. User config file (`baseUrl` in `~/.config/postgresai/config.json`).
  4. Default: `https://postgres.ai/api/general/`.
- UI base URL (`uiBaseUrl`):
  1. Command-line option (`--ui-base-url`).
  2. Environment variable (`PGAI_UI_BASE_URL`).
  3. Default: `https://console.postgres.ai`.
- Storage base URL (`storageBaseUrl`):
  1. Command-line option (`--storage-base-url`).
  2. Environment variable (`PGAI_STORAGE_BASE_URL`).
  3. Value stored by `postgresai set-storage-url`.
  4. Default: `https://postgres.ai/storage`.

A single trailing `/` is stripped from URL values to ensure consistent
path joining.

### Environment variables

- `PGAI_API_KEY`: API key for PostgresAI services.
- `PGAI_ORG`: organization alias for organization-scoped commands (equivalent to `--org`; see [Organization selection](#organization-selection)).
- `PGAI_ORG_ID`: numeric organization id (equivalent to `--org-id`). Setting both `PGAI_ORG` and `PGAI_ORG_ID` is an error.
- `PGAI_API_BASE_URL`: API endpoint for backend RPC (default: `https://postgres.ai/api/general/`).
- `PGAI_UI_BASE_URL`: UI endpoint for browser routes (default: `https://console.postgres.ai`).
- `PGAI_STORAGE_BASE_URL`: storage endpoint for file uploads.
- `PGAI_MON_PASSWORD`: default password for the monitoring role created by `prepare-db`.
- `PGPASSWORD`: admin password used by `prepare-db` / `unprepare-db` when `--admin-password` is not given.
- `SUPABASE_ACCESS_TOKEN`, `SUPABASE_PROJECT_REF`: credentials for `prepare-db --supabase`.
- `PGAI_INSTANCE_ID`, `PGAI_VCPUS`, `PGAI_INSTANCE_JOBS`: equivalents of `mon local-install --instance-id`, `--vcpus`, and `--instance-jobs` / `--no-instance-jobs`.
- `PGAI_CLONE_DB_PASSWORD`: password for the clone user given with `dblab clone create --db-user`.

### Examples

For production (uses default URLs):

```bash
npx pgai auth --debug
```

For staging / development environments:

```bash
# Linux / macOS (bash, zsh)
export PGAI_API_BASE_URL=https://v2.postgres.ai/api/general/
export PGAI_UI_BASE_URL=https://console-dev.postgres.ai
npx pgai auth --debug
```

```powershell
# Windows PowerShell
$env:PGAI_API_BASE_URL = "https://v2.postgres.ai/api/general/"
$env:PGAI_UI_BASE_URL = "https://console-dev.postgres.ai"
npx pgai auth --debug
```

Via CLI options (overrides environment variables):

```bash
npx pgai auth --debug \
  --api-base-url https://v2.postgres.ai/api/general/ \
  --ui-base-url https://console-dev.postgres.ai
```
