import React, { useMemo, useState } from "react";
import { renderInlineCode } from "../InlineCodeText";
import styles from "./styles.module.css";

type Runner = "pgai" | "npx" | "bunx";
type TargetMode = "engine" | "cloud";

// The one package ref for every v5 CLI and MCP snippet and every DBLab 5 docs page (a test checks the pages).
// No v5 build is on npm yet. When one is published, set the exact version here and on the pages.
export const V5_CLI_PACKAGE = "pgai@beta";

interface CliFlag {
  flag: string;
  desc: string;
}

export interface CliCommandItem {
  id: string;
  category: string;
  command: string;
  summary: string;
  exampleArgs: string;
  examplePrefix?: string;
  supportsTarget: boolean;
  cloudOnly?: boolean;
  exitCodes: string;
  adminOnly?: boolean;
  flags: CliFlag[];
}

const CATEGORIES = [
  "All",
  "Setup & probe",
  "Branches & worktrees",
  "Clones & subclones",
  "Savepoints",
  "Verify & diff",
  "Joe sessions & plans",
  "Logical CDC & masking",
  "ZFS pull & push",
  "Supabase",
  "Governance",
] as const;

export const COMMANDS: CliCommandItem[] = [
  {
    id: "dblab-status-capabilities",
    category: "Setup & probe",
    command: "dblab status | capabilities",
    summary:
      "Inspect engine health and storage pools (`GET /status`) or discover DBLab 5 feature availability and runtime requirements (`GET /api/v5/capabilities`).",
    exampleArgs: "dblab capabilities",
    supportsTarget: true,
    exitCodes: "0, 1, 2",
    flags: [
      { flag: "dblab status", desc: "Show engine status, pools, clones, and retrieval state." },
      { flag: "dblab capabilities", desc: "Return feature catalog (`available`, `partial`, `unavailable`) and runtime facts." },
    ],
  },
  {
    id: "dblab-probe",
    category: "Setup & probe",
    command: "dblab probe [dsn]",
    summary:
      "Inspect a source Postgres instance in under 10 seconds: version, glibc/collation, extensions, database size, PII hints, provider, retrieval mode, and proposed DBLab configuration.",
    exampleArgs: 'dblab probe "postgresql://reader@db.example.com:5432/app"',
    supportsTarget: true,
    exitCodes: "0, 1, 2",
    flags: [
      { flag: "--provider <provider>", desc: "Override provider detection: supabase, rds, aurora, cloudsql, self-managed." },
      { flag: "--timeout <seconds>", desc: "Probe deadline in seconds (default 10, max 120)." },
      { flag: "PGAI_DB_URL", desc: "Alternative env var for the DSN so the password stays out of argv." },
    ],
  },
  {
    id: "pgai-skills-install",
    category: "Setup & probe",
    command: "skills install [skill] | list | remove [skill]",
    summary:
      "Install bundled AI coding skills offline for Claude Code, Antigravity, Codex, Cursor, OpenCode, or `.agents/skills`. Install `postgresai` with `npx pgai skills`; `pgai@beta` has no `skills` command. The DBLab 5 skills `dblab-daily-agent` and `dblab-cloud-setup` are in no `pgai` build on npm yet, so this command fails until one is published.",
    exampleArgs: "skills install dblab-daily-agent --project",
    supportsTarget: false,
    exitCodes: "0, 1",
    flags: [
      { flag: "[skill]", desc: "Optional positional skill name (`postgresai`, `dblab-daily-agent`, or `dblab-cloud-setup`); omit to target all bundled skills." },
      { flag: "--global / --project", desc: "Install into user home (default) or current project directory." },
      { flag: "--agent <agents>", desc: "Comma-separated agents (`claude`, `antigravity`/`agy`, `codex`, `cursor`, `opencode`, `universal`, `all`)." },
      { flag: "--json", desc: "Output machine-readable JSON." },
    ],
  },
  {
    id: "dblab-branch-ops",
    category: "Branches & worktrees",
    command: "dblab branch list | create | delete | log | protect",
    summary: "List branches, create a branch from a base branch or snapshot, view branch commit log, set deletion protection or scheduled `deleteAt`, or delete a branch.",
    exampleArgs: "dblab branch protect feat-orders --duration-minutes 1440",
    supportsTarget: true,
    exitCodes: "0, 1, 2",
    flags: [
      { flag: "branch list / log <name>", desc: "List all branches or show snapshot history for a branch (`--project`)." },
      { flag: "branch create <name>", desc: "Create a branch (`--project <id|alias>`, `--base-branch <branch>`, `--snapshot <id>`)." },
      { flag: "branch protect <name>", desc: "Set/clear deletion protection (`--unprotect`, `--duration-minutes <n>`, or `--delete-at <rfc3339>`)." },
      { flag: "branch delete <name>", desc: "Delete an unused branch (`--project`)." },
    ],
  },
  {
    id: "dblab-branch-bind",
    category: "Branches & worktrees",
    command: "dblab branch bind | unbind | current | bindings",
    summary:
      "Bind the current git branch, worktree, or PR number to a DBLab branch and clone inside repo-local `.dblab/branches.json`. `pgai joe` follows this binding automatically.",
    exampleArgs: "dblab branch bind --dblab-branch feat-orders --clone task-42",
    supportsTarget: false,
    exitCodes: "0, 2",
    flags: [
      { flag: "--dblab-branch <name>", desc: "DBLab branch name (default: derived from git branch)." },
      { flag: "--clone <id>", desc: "DBLab clone ID to bind to this worktree." },
      { flag: "--pr <number>", desc: "PR or MR number (auto-detected in CI)." },
      { flag: "--git-branch <name>", desc: "Override current git branch." },
    ],
  },
  {
    id: "dblab-clone-ops",
    category: "Clones & subclones",
    command: "dblab clone create | list | status | reset | destroy | protect",
    summary:
      "Create, inspect, reset, protect (`PATCH /clone/{id}`), or destroy thin Postgres clones in seconds on ZFS copy-on-write storage. Legacy clone commands require `--project`.",
    examplePrefix: 'PGAI_CLONE_DB_PASSWORD="$DB_PASS"',
    exampleArgs: "dblab clone create --id task-42 --branch main --db-user agent",
    supportsTarget: true,
    cloudOnly: true,
    exitCodes: "0, 1, 2",
    flags: [
      { flag: "--project <id|alias>", desc: "Required project ID or alias for `clone create|list|status|reset|destroy`." },
      { flag: "--db-user <user> + PGAI_CLONE_DB_PASSWORD", desc: "Clone database user and password env var (required together on `clone create`)." },
      { flag: "--id / --branch / --snapshot", desc: "Clone ID and source branch or snapshot ID." },
      { flag: "--protected / clone protect <clone-id>", desc: "Protect clone from idle auto-deletion (`clone protect` supports `--engine-url` or `--project`, `--unprotect`, `--duration-minutes <n>`)." },
      { flag: "--subclones <n>", desc: "Pre-create `n` PG 18 in-clone database subclones during `clone create` (requires Postgres 18+ and OpenZFS >= 2.2.4 with `feature@block_cloning`)." },
    ],
  },
  {
    id: "dblab-subclone-ops",
    category: "Clones & subclones",
    command: "dblab subclone create | list | reset | delete <clone-id>",
    summary:
      "Manage PG 18 fast in-clone database subclones (`CREATE DATABASE ... STRATEGY = FILE_COPY` with `file_copy_method = clone` on OpenZFS >= 2.2.4; 2.2.0-2.2.3 blocked) inside a parent clone container.",
    exampleArgs: "dblab subclone create task-42 --count 4 --template-db app_template",
    supportsTarget: true,
    exitCodes: "0, 1, 2",
    flags: [
      { flag: "--name <name> / --count <n>", desc: "Subclone database name or number of subclones to pre-create." },
      { flag: "--template-db <db> / --target-db <db>", desc: "Immutable template database and target database name inside the clone." },
      { flag: "--max-relation-files <n> / --record-size <size>", desc: "Preflight relation-file cap and ZFS recordsize hint." },
      { flag: "reset <clone-id> <db> / delete <clone-id> <db>", desc: "Reset a subclone from its template or drop it." },
    ],
  },
  {
    id: "dblab-snapshot-ops",
    category: "Clones & subclones",
    command: "dblab snapshot list | create | protect | destroy",
    summary: "List available ZFS snapshots, promote a clone state to a snapshot, set deletion protection or scheduled `deleteAt`, or delete an unused snapshot.",
    exampleArgs: "dblab snapshot protect dblab_pool/branch/main@snap_1 --duration-minutes 1440",
    supportsTarget: true,
    exitCodes: "0, 1, 2",
    flags: [
      { flag: "--branch <name>", desc: "Filter `snapshot list` by branch." },
      { flag: "--clone <id> --project <id|alias> / --message <text>", desc: "Create a snapshot from a clone. `--clone` and `--project` are required; `--message` is optional." },
      { flag: "snapshot protect <id>", desc: "Set/clear protection (`--unprotect`, `--duration-minutes <n>`, `--delete-at <rfc3339>`)." },
    ],
  },
  {
    id: "dblab-savepoint-create",
    category: "Savepoints",
    command: "dblab savepoint create | list <clone-id>",
    summary:
      "Take a sub-second ZFS savepoint of a running clone without stopping Postgres or dropping active connections (`checkpoint` is accepted as an alias).",
    exampleArgs: "dblab savepoint create task-42 --name before-migration",
    supportsTarget: true,
    exitCodes: "0, 1, 2",
    flags: [
      { flag: "--name <name>", desc: "Savepoint name (auto-generated timestamp name if omitted)." },
    ],
  },
  {
    id: "dblab-savepoint-rewind",
    category: "Savepoints",
    command: "dblab savepoint rewind | delete <clone-id>",
    summary:
      "Rewind a clone back to a savepoint while keeping the same host and port (DSN stays unchanged), or delete a savepoint (`checkpoint` is accepted as an alias).",
    exampleArgs: "dblab savepoint rewind task-42 --name before-migration",
    supportsTarget: true,
    exitCodes: "0, 1, 2",
    flags: [
      { flag: "--name <name|id>", desc: "Required savepoint name or ID." },
    ],
  },
  {
    id: "dblab-verify",
    category: "Verify & diff",
    command: "dblab verify <clone-id> --file <path|->",
    summary:
      "Apply a migration SQL script on a clone under the lock and rewrite observer. Exits with code 4 when the migration violates lock duration, table rewrite, or hazard policies.",
    exampleArgs: "dblab verify task-42 --file migrations/0042_orders.sql --max-lock-ms 500",
    supportsTarget: true,
    exitCodes: "0, 1, 2, 4",
    flags: [
      { flag: "--file <path|->", desc: "Required SQL file path, or `-` to read from stdin." },
      { flag: "--max-lock-ms <ms>", desc: "Maximum allowed AccessExclusiveLock duration in milliseconds (default 500)." },
      { flag: "--allow-rewrite", desc: "Do not fail the policy verdict on full table rewrites." },
    ],
  },
  {
    id: "dblab-verify-analyze",
    category: "Verify & diff",
    command: "dblab verify-analyze --file <path|->",
    summary:
      "Run read-only static migration hazard analysis (`POST /verify-migration/analyze`) without executing SQL on a clone.",
    exampleArgs: "dblab verify-analyze --file migrations/0042_orders.sql",
    supportsTarget: true,
    exitCodes: "0, 1, 2",
    flags: [
      { flag: "--file <path|->", desc: "Required SQL file path, or `-` to read from stdin." },
    ],
  },
  {
    id: "dblab-diff",
    category: "Verify & diff",
    command: "dblab diff <source> <target>",
    summary:
      "Compute schema diff and optional per-table row deltas between two clones, branches, or savepoints, including idempotent SQL and PostgREST warnings.",
    exampleArgs: "dblab diff task-42 savepoint:before-migration --include-data",
    supportsTarget: true,
    exitCodes: "0, 1, 2",
    flags: [
      { flag: "--include-data", desc: "Include per-table row count and size deltas." },
    ],
  },
  {
    id: "joe-sessions",
    category: "Joe sessions & plans",
    command: "joe create | sessions | session <id> | switch | branch | delete",
    summary:
      "Manage persistent per-user embedded Joe sessions on DBLab 5. Creating or switching branches provisions a thin clone automatically and cleans up the old one.",
    exampleArgs: "joe create --branch main --name orders-tuning",
    supportsTarget: true,
    exitCodes: "0, 1, 2",
    flags: [
      { flag: "joe session <id>", desc: "Inspect a single embedded Joe session (`GET /joe/sessions/{id}`)." },
      { flag: "--name / --branch / --clone / --snapshot", desc: "Configure session label, branch, existing clone, or source snapshot." },
    ],
  },
  {
    id: "joe-explain-exec",
    category: "Joe sessions & plans",
    command: "joe plan | explain | exec | reset | history",
    summary:
      "Run plan-only EXPLAIN, buffers-first EXPLAIN (ANALYZE, BUFFERS) with warm passes, or DDL experiments (CREATE INDEX, ANALYZE) inside an isolated clone session.",
    exampleArgs: 'joe explain "select * from orders where customer_id = 42 order by created_at desc limit 20" --passes 2',
    supportsTarget: true,
    exitCodes: "0, 1, 2",
    flags: [
      { flag: "--clone <id>", desc: "Target clone ID (defaults to git branch binding or active Joe session)." },
      { flag: "--session <id>", desc: "Explicit Joe session ID." },
      { flag: "--passes <1-10>", desc: "Run N passes and report the warm-cache pass (DBLab 5)." },
      { flag: "--limit <n>", desc: "Limit rows returned by `joe history` (1..1000)." },
    ],
  },
  {
    id: "joe-optimize",
    category: "Joe sessions & plans",
    command: "joe optimize",
    summary:
      "Run the automated cold/warm Joe optimization loop on an isolated clone across candidate indexes or rewrites, rewind between candidates, and output a reproducible evidence bundle (or render a saved bundle offline with `--format`).",
    exampleArgs: 'joe optimize --clone task-42 --query "select * from orders where customer_id = 42 limit 20" --candidate "idx_orders=create index idx_orders on orders (customer_id)"',
    supportsTarget: true,
    exitCodes: "0, 1, 2",
    flags: [
      { flag: "--clone <id> / --dsn <dsn>", desc: "Target clone ID or direct clone DSN (or `PGAI_CLONE_DSN`)." },
      { flag: "--query <sql> / --query-file <path|->", desc: "Slow query to optimize." },
      { flag: "--candidate <name=sql> / --candidates <json>", desc: "Repeatable inline DDL candidate or JSON array of candidates." },
      { flag: "--cold-passes <n> / --warm-passes <n>", desc: "Cold and warm EXPLAIN passes per candidate (defaults: 1 and 3)." },
      { flag: "--keep-savepoints / --format <bundle-json>", desc: "Retain candidate savepoints (`--keep-checkpoints` alias accepted), or format a saved bundle as Markdown offline." },
    ],
  },
  {
    id: "joe-format",
    category: "Joe sessions & plans",
    command: "joe format [file]",
    summary:
      "Render EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON) into Joe's buffers-first text report completely offline (file or stdin).",
    exampleArgs: "joe format plan.json --block-size 8192",
    supportsTarget: false,
    exitCodes: "0, 2",
    flags: [
      { flag: "--block-size <bytes>", desc: "Postgres block size in bytes (default 8192, range 1024..65536)." },
      { flag: "alias: plan-format", desc: "`pgai joe plan-format` is an alias for `pgai joe format`." },
    ],
  },
  {
    id: "dblab-masking",
    category: "Logical CDC & masking",
    command: "dblab masking validate | discover | subset-plan",
    summary:
      "Validate a GitOps masking YAML/JSON policy, discover PII-candidate columns in a schema JSON, or generate an FK-closed relational subsetting plan.",
    exampleArgs: "dblab masking validate --config masking.yml --schema schema.json",
    supportsTarget: true,
    exitCodes: "0, 1, 2",
    flags: [
      { flag: "validate --config <file> [--schema <file>]", desc: "Validate masking policy YAML/JSON against an optional schema (`-` reads stdin)." },
      { flag: "discover --schema <file> [--base-config <file>]", desc: "Discover unclassified PII columns (`POST /masking/discover`)." },
      { flag: "subset-plan --config <file> --schema <file>", desc: "Compute an FK-closed subset plan (`POST /masking/subset-plan`)." },
    ],
  },
  {
    id: "dblab-cdc-check",
    category: "Logical CDC & masking",
    command: "dblab cdc check | status",
    summary:
      "Run read-only graded prerequisite checks (wal_level, slots, max_slot_wal_keep_size, replica identity, split-owner triggers) or inspect CDC lag, holds, and provenance.",
    exampleArgs: "dblab cdc check --config cdc-config.json --masking-config masking.yml",
    supportsTarget: true,
    exitCodes: "0, 1, 2, 4",
    flags: [
      { flag: "--config <json-file>", desc: "Load CDC request JSON (CLI flags override file fields)." },
      { flag: "--source-dsn <dsn>", desc: "Source Postgres DSN (prefer `--source-password-env`)." },
      { flag: "--source-password-env <var>", desc: "Engine env var holding source password (`^DBLAB_CDC_SOURCE_[A-Z0-9_]+$`)." },
      { flag: "--masking-config <yaml-file>", desc: "GitOps YAML file with deterministic PII masking rules." },
    ],
  },
  {
    id: "dblab-cdc-lifecycle",
    category: "Logical CDC & masking",
    command: "dblab cdc start | stop | approve-column <table> [column]",
    summary:
      "Start continuous masked logical replication, stop it (optionally dropping slot/publication/triggers), or approve a quarantined column with an optional `--rule` and `--resume`.",
    exampleArgs: "dblab cdc approve-column public.users loyalty_tier --rule redact --resume",
    supportsTarget: true,
    exitCodes: "0, 1, 2",
    adminOnly: true,
    flags: [
      { flag: "--initial-copy / --force-resync", desc: "Run masked exported-snapshot initial copy before streaming WAL." },
      { flag: "--ddl-mode <mode>", desc: "DDL capture mode (`event_trigger`, `catalog_diff`)." },
      { flag: "--rule <rule> / --resume", desc: "Bind masking rule and resume CDC immediately on `approve-column` (accepts `<table> <column>` or `<table>.<column>`)." },
      { flag: "--drop-slot / --drop-publication / --uninstall-ddl-trigger", desc: "Clean up replication objects on `cdc stop`." },
    ],
  },
  {
    id: "dblab-pull-remotes",
    category: "ZFS pull & push",
    command: "dblab pull remotes list | add | remove  &  pull manifest <branch>",
    summary:
      "Register, list, or remove remote DBLab engines for bidirectional ZFS sync, or inspect a branch's snapshot manifest and compatibility metadata.",
    exampleArgs: "dblab pull remotes add staging-arm64 https://dblab-arm64.internal.example.com --token-env DBLAB_REMOTE_TOKEN",
    supportsTarget: true,
    exitCodes: "0, 1, 2",
    adminOnly: true,
    flags: [
      { flag: "pull remotes list", desc: "List configured pull/push remotes (`GET /pull/remotes`)." },
      { flag: "pull remotes add <name> <url> [--token-env <var>]", desc: "Register a remote DBLab engine (`POST /pull/remotes`)." },
      { flag: "pull remotes remove <name>", desc: "Remove a configured remote (`DELETE /pull/remotes/{name}`; alias `delete`)." },
      { flag: "pull manifest <branch>", desc: "Inspect snapshot manifest and compatibility metadata (`GET /pull/manifest/{branch}`)." },
    ],
  },
  {
    id: "dblab-pull",
    category: "ZFS pull & push",
    command: "dblab pull <remote> <branch>",
    summary:
      "Pull a ZFS snapshot stream for a branch from a remote DBLab engine with architecture/PG/glibc compatibility checks, snapshot selection (`--snapshot`), incremental transfers, and native resume tokens.",
    exampleArgs: "dblab pull prod-arm64 main --dry-run",
    supportsTarget: true,
    exitCodes: "0, 1, 2, 3, 4",
    adminOnly: true,
    flags: [
      { flag: "--dry-run", desc: "Compute the pull plan and compatibility check without moving bytes." },
      { flag: "--snapshot <id|guid>", desc: "Pull a specific remote snapshot name or GUID." },
      { flag: "--target-dataset <dataset>", desc: "Local ZFS child dataset to receive into." },
      { flag: "--require-masked / --resume / --force / --skip-intermediaries", desc: "Policy enforcement, resumable receive, and incremental flags." },
      { flag: "--timeout <seconds>", desc: "Transfer timeout in seconds (`0` = unlimited, default for streaming pull)." },
    ],
  },
  {
    id: "dblab-push",
    category: "ZFS pull & push",
    command: "dblab push <remote> <branch> | pull-abort",
    summary:
      "Stream a local ZFS branch snapshot to a remote DBLab engine (`POST /pull/push`), resume with `--resume-token`, or discard stale partial receive state (`zfs receive -A`) with `pull-abort`.",
    exampleArgs: "dblab push cloud-staging feat-orders --dry-run",
    supportsTarget: true,
    exitCodes: "0, 1, 2, 3, 4",
    adminOnly: true,
    flags: [
      { flag: "--dry-run", desc: "Run `/pull/push-plan` compatibility check without streaming bytes." },
      { flag: "--snapshot <name> / --base-guid <guid>", desc: "Specific local snapshot or incremental base GUID." },
      { flag: "--resume-token <token>", desc: "Resume an interrupted push using the remote's ZFS receive resume token." },
      { flag: "--target-dataset <dataset> / --timeout <seconds>", desc: "Remote child dataset (also used by `pull-abort`) and transfer timeout." },
    ],
  },
  {
    id: "dblab-supabase",
    category: "Supabase",
    command: "dblab supabase up | status | down | auth-as | inbox <branch-id>",
    summary:
      "Start, inspect, or tear down a per-branch Supabase companion stack (including `--pii-isolated` zero-egress previews), mint user JWTs with `auth-as`, or read captured Mailpit emails with `inbox`.",
    exampleArgs: "dblab supabase up task-42 --tier api --pii-isolated --app-image ghcr.io/acme/web:pr-42",
    supportsTarget: true,
    exitCodes: "0, 1, 2",
    flags: [
      { flag: "up <branch-id> --tier <db|api|full>", desc: "Start companion stack (`--pii-isolated`, `--app-image <image>`)." },
      { flag: "auth-as <branch-id>", desc: "Mint a JWT and RLS `SET LOCAL` SQL (`--user-id`, `--email`, `--role`, `--ttl`, `--claims`)." },
      { flag: "inbox <branch-id>", desc: "Read captured Mailpit messages (`--limit 1..50`, `--latest`)." },
      { flag: "status / down <branch-id>", desc: "Check stack status or tear down containers and isolated network." },
    ],
  },
  {
    id: "dblab-governance",
    category: "Governance",
    command: "dblab governance policy [get|set] | provenance <id> | evaluate",
    summary:
      "View or update engine governance policy (quotas, masked-only, network isolation), inspect snapshot/clone provenance, and pre-flight evaluate clone or pull actions (exits 4 when denied).",
    exampleArgs: "dblab governance evaluate --action clone --snapshot dblab_pool/branch/main@snap_1 --agent claude-code",
    supportsTarget: true,
    exitCodes: "0, 1, 2, 4",
    flags: [
      { flag: "governance policy [get] / policy set --file <json>", desc: "Read or replace the engine governance policy (`PUT /governance/policy`, admin token only)." },
      { flag: "governance provenance <id>", desc: "Inspect masking and lineage provenance for a snapshot, branch, or clone." },
      { flag: "governance evaluate --action <clone|pull>", desc: "Pre-flight check against policy (`--snapshot`, `--user`, `--agent`, `--storage-bytes`; exit 4 if denied)." },
    ],
  },
];

const EXIT_CONTRACT: Array<{
  code: number;
  label: string;
  meaning: string;
  action: string;
  sample: string;
}> = [
  {
    code: 0,
    label: "0 · OK",
    meaning: "Command succeeded.",
    action: "Parse `data` and continue the workflow.",
    sample: `{
  "ok": true,
  "code": 0,
  "data": {
    "clone_id": "task-42",
    "rewound_to": "before-migration"
  }
}`,
  },
  {
    code: 1,
    label: "1 · Failure",
    meaning: "Transport error, engine error, HTTP 401/403 token failure, or unexpected failure.",
    action: "Retry with backoff; if persistent, inspect engine logs or surface `error.message` to a human.",
    sample: `{
  "ok": false,
  "code": 1,
  "error": {
    "message": "POST /clone/task-42/checkpoint: cannot reach the engine at http://localhost:2345: timed out",
    "reason": "engine_unreachable"
  }
}`,
  },
  {
    code: 2,
    label: "2 · Validation / Compat",
    meaning: "Invalid arguments, missing target, missing binding, or incompatible architecture/PG/glibc version. Nothing changed.",
    action: "Fix the input or compatibility mismatch; repeating the same call will fail again.",
    sample: `{
  "ok": false,
  "code": 2,
  "error": {
    "message": "no DBLab target: pass --engine-url <url> (or DBLAB_ENGINE_URL) for a direct engine, or --project <id|alias> for PostgresAI Cloud",
    "reason": "no_target"
  }
}`,
  },
  {
    code: 3,
    label: "3 · Human Action",
    meaning: "A human must approve billing, sign in, or complete an external step. Non-interactive mode never prompts or launches resources.",
    action: "Stop and show `action_required_url` to the human.",
    sample: `{
  "ok": false,
  "code": 3,
  "action_required_url": "https://console.postgres.ai/org/acme/approvals/123",
  "error": {
    "message": "deploy needs a human; refusing in non-interactive mode.",
    "reason": "billing_approval_required"
  }
}`,
  },
  {
    code: 4,
    label: "4 · Policy Failed",
    meaning: "Command executed, and a safety or governance policy rejected the result (e.g. migration lock budget exceeded, CDC preflight failed, masked-only policy denied).",
    action: "Do not retry or bypass. Fix the migration, schema, or policy prerequisite.",
    sample: `{
  "ok": false,
  "code": 4,
  "error": {
    "message": "migration failed the policy: 2 violation(s)",
    "reason": "policy_failed"
  },
  "data": {
    "policy": { "passed": false, "violations": ["AccessExclusiveLock held 41870ms > 500ms", "Full table rewrite on public.orders"] }
  }
}`,
  },
];

function runnerPrefix(runner: Runner): string {
  if (runner === "npx" || runner === "bunx") return `${runner} ${V5_CLI_PACKAGE}`;
  return "pgai";
}

export function formatSnippet(item: CliCommandItem, runner: Runner, target: TargetMode, jsonMode: boolean): string {
  const lead = item.examplePrefix ? `${item.examplePrefix} ${runnerPrefix(runner)}` : runnerPrefix(runner);
  const parts = [lead, item.exampleArgs];
  if (item.supportsTarget) {
    if (item.cloudOnly || target === "cloud") {
      parts.push("--project my-app");
    } else {
      parts.push("--engine-url http://localhost:2345");
    }
  }
  if (jsonMode) parts.push("--json");
  return parts.join(" \\\n  ");
}

function CommandCard({
  item,
  runner,
  target,
  jsonMode,
}: {
  item: CliCommandItem;
  runner: Runner;
  target: TargetMode;
  jsonMode: boolean;
}) {
  const [showFlags, setShowFlags] = useState(false);
  const [copied, setCopied] = useState(false);
  const snippet = useMemo(() => formatSnippet(item, runner, target, jsonMode), [item, runner, target, jsonMode]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(snippet);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // Clipboard unavailable
    }
  };

  return (
    <div className={styles.card}>
      <div className={styles.cardHeader}>
        <code className={styles.cmdTitle}>pgai {item.command}</code>
        <div className={styles.badgeRow}>
          <span className={styles.badge}>{item.category}</span>
          <span className={styles.badge}>exit: {item.exitCodes}</span>
          {item.adminOnly && <span className={styles.badge}>admin token</span>}
        </div>
      </div>
      <p className={styles.cardSummary}>{renderInlineCode(item.summary)}</p>

      <div className={styles.snippetWrap}>
        <pre className={styles.snippetPre}>{snippet}</pre>
        <button type="button" className={styles.copyBtn} onClick={handleCopy}>
          {copied ? "Copied" : "Copy"}
        </button>
      </div>

      {item.flags.length > 0 && (
        <>
          <button
            type="button"
            className={styles.flagsToggle}
            onClick={() => setShowFlags((v) => !v)}
          >
            {showFlags ? "Hide options" : `Show options (${item.flags.length})`}
          </button>
          {showFlags && (
            <div className={styles.tableWrap}>
              <table className={styles.flagsTable}>
                <thead>
                  <tr>
                    <th>Option</th>
                    <th>Description</th>
                  </tr>
                </thead>
                <tbody>
                  {item.flags.map((f) => (
                    <tr key={f.flag}>
                      <td>
                        <code>{f.flag}</code>
                      </td>
                      <td>{renderInlineCode(f.desc)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </div>
  );
}

export function CliNavigator(): JSX.Element {
  const [runner, setRunner] = useState<Runner>("npx");
  const [target, setTarget] = useState<TargetMode>("engine");
  const [jsonMode, setJsonMode] = useState<boolean>(false);
  const [category, setCategory] = useState<string>("All");
  const [search, setSearch] = useState<string>("");
  const [activeExit, setActiveExit] = useState<number>(4);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return COMMANDS.filter((item) => {
      if (category !== "All" && item.category !== category) return false;
      if (!q) return true;
      return (
        item.command.toLowerCase().includes(q) ||
        item.summary.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
        item.flags.some((f) => f.flag.toLowerCase().includes(q) || f.desc.toLowerCase().includes(q))
      );
    });
  }, [category, search]);

  const exitSpec = EXIT_CONTRACT.find((e) => e.code === activeExit) ?? EXIT_CONTRACT[0];

  return (
    <div className={styles.navigator}>
      <div className={styles.controlPanel}>
        <div className={styles.controlRow}>
          <div className={styles.controlGroup}>
            <span className={styles.controlLabel}>Runner</span>
            {(["npx", "bunx", "pgai"] as Runner[]).map((r) => (
              <button
                key={r}
                type="button"
                className={`${styles.pill} ${runner === r ? styles.pillActive : ""}`}
                onClick={() => setRunner(r)}
              >
                {r === "pgai" ? "Installed (pgai)" : `${r} ${V5_CLI_PACKAGE}`}
              </button>
            ))}
          </div>

          <div className={styles.controlGroup}>
            <span className={styles.controlLabel}>Target</span>
            <button
              type="button"
              className={`${styles.pill} ${target === "engine" ? styles.pillActive : ""}`}
              onClick={() => setTarget("engine")}
            >
              Direct engine (--engine-url)
            </button>
            <button
              type="button"
              className={`${styles.pill} ${target === "cloud" ? styles.pillActive : ""}`}
              onClick={() => setTarget("cloud")}
            >
              Cloud proxy (--project)
            </button>
            <button
              type="button"
              className={`${styles.pill} ${jsonMode ? styles.pillActive : ""}`}
              onClick={() => setJsonMode((v) => !v)}
            >
              --json {jsonMode ? "on" : "off"}
            </button>
          </div>
        </div>

        <input
          type="search"
          className={styles.searchInput}
          placeholder="Filter DBLab 5 and Joe commands or flags (e.g. savepoint, verify, cdc, pull, pii-isolated, format)..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      <div className={styles.catRow}>
        {CATEGORIES.map((cat) => (
          <button
            key={cat}
            type="button"
            className={`${styles.catBtn} ${category === cat ? styles.catBtnActive : ""}`}
            onClick={() => setCategory(cat)}
          >
            {cat}
          </button>
        ))}
      </div>

      <div className={styles.listMeta}>
        <span>
          Showing <strong>{filtered.length}</strong> of {COMMANDS.length} commands
        </span>
        {(search || category !== "All") && (
          <button
            type="button"
            className={styles.copyBtn}
            onClick={() => {
              setSearch("");
              setCategory("All");
            }}
          >
            Reset filters
          </button>
        )}
      </div>

      <div className={styles.grid}>
        {filtered.map((item) => (
          <CommandCard
            key={item.id}
            item={item}
            runner={runner}
            target={target}
            jsonMode={jsonMode}
          />
        ))}
        {filtered.length === 0 && (
          <div className={styles.card}>No commands match your filter.</div>
        )}
      </div>

      <div className={styles.contractBox}>
        <h4 className={styles.contractTitle}>Non-interactive JSON envelope and exit code contract (0..4)</h4>
        <p className={styles.contractDesc}>
          Every DBLab 5 CLI command emits one JSON object on stdout when <code>--json</code> is set, when stdin/stdout
          is not a TTY, when <code>--non-interactive</code> is passed, or when <code>CI=true</code>. Target resolution
          precedence: <code>--engine-url</code> &gt; <code>--project</code> &gt; <code>DBLAB_ENGINE_URL</code> &gt;{" "}
          <code>.dblab/config.json</code> (tokens in repo files are always ignored).
        </p>

        <div className={styles.exitTabs}>
          {EXIT_CONTRACT.map((entry) => (
            <button
              key={entry.code}
              type="button"
              className={`${styles.pill} ${activeExit === entry.code ? styles.pillActive : ""}`}
              onClick={() => setActiveExit(entry.code)}
            >
              {entry.label}
            </button>
          ))}
        </div>

        <p className={styles.exitMeta}>
          <strong>Meaning:</strong> {renderInlineCode(exitSpec.meaning)}{" "}
          <strong>Action:</strong> {renderInlineCode(exitSpec.action)}
        </p>
        <div className={styles.snippetWrap}>
          <pre className={styles.snippetPre}>{exitSpec.sample}</pre>
        </div>
      </div>
    </div>
  );
}

export default CliNavigator;
