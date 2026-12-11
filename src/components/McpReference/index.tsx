import React, { useMemo, useState } from "react";
import { renderInlineCode } from "../InlineCodeText";
import styles from "./styles.module.css";
import { V5_CLI_PACKAGE } from "../CliNavigator";

type Surface = "all" | "dblab" | "monitoring";
type SafetyFilter = "all" | "readonly" | "write";
type Client = "claude-code" | "cursor" | "codex" | "antigravity" | "opencode";
type Transport = "stdio" | "http";

export interface ToolParam {
  name: string;
  type: string;
  required?: boolean;
  desc: string;
}

export interface McpToolItem {
  name: string;
  surface: "dblab" | "monitoring";
  description: string;
  readOnly: boolean;
  destructive: boolean;
  idempotent: boolean;
  scope: string;
  hostedNote?: string;
  params: ToolParam[];
  sampleCall: string;
}

export const TOOLS: McpToolItem[] = [
  // ---- 18 DBLab 5 & Joe tools (--surface dblab or all) ----
  {
    name: "dblab_probe",
    surface: "dblab",
    description:
      "Inspect a source Postgres database before a Cloud DBLab deploy: PG version, glibc, extensions, PII hints, retrieval mode, and monthly estimate. Read-only.",
    readOnly: true,
    destructive: false,
    idempotent: true,
    scope: "dblab:read",
    hostedNote: "Hosted mode skips direct local DSN connections (`inspect_locally`).",
    params: [
      { name: "db_url", type: "string", required: true, desc: "Source `postgresql://` URL." },
      { name: "provider", type: "generic | rds | aurora | supabase", desc: "Optional provider override." },
      { name: "size", type: "string", desc: "Server size for price estimate (`S`, `M`, `L`; default `S`)." },
      { name: "disk_gib", type: "number", desc: "Disk size in GiB for estimate." },
      { name: "inspect_locally", type: "boolean", desc: "Read version, glibc, extensions, and PII hints over a read-only session (local stdio only; default true)." },
    ],
    sampleCall: `{
  "name": "dblab_probe",
  "arguments": {
    "db_url": "postgresql://reader@db.example.com:5432/app",
    "provider": "rds"
  }
}`,
  },
  {
    name: "dblab_status",
    surface: "dblab",
    description:
      "Engine discovery and health: `status` (`GET /status`), `capabilities` (`GET /api/v5/capabilities`), and `healthz` (`GET /healthz`). Read-only.",
    readOnly: true,
    destructive: false,
    idempotent: true,
    scope: "dblab:read",
    params: [
      { name: "action", type: "status | capabilities | healthz", required: true, desc: "Health or discovery check." },
      { name: "project", type: "string", required: true, desc: "Project ID or alias." },
    ],
    sampleCall: `{
  "name": "dblab_status",
  "arguments": {
    "action": "capabilities",
    "project": "my-app"
  }
}`,
  },
  {
    name: "dblab_branch",
    surface: "dblab",
    description:
      "Manage DBLab branches (`list`, `create`, `delete`, `log`, `protect`) and bind a git worktree to a branch (`bind_worktree`).",
    readOnly: false,
    destructive: true,
    idempotent: false,
    scope: "list/log: dblab:read; create/delete/protect/bind_worktree: dblab:write",
    hostedNote: "`bind_worktree` reads local git metadata and is available on local stdio only.",
    params: [
      { name: "action", type: "list | create | delete | log | bind_worktree | protect", required: true, desc: "Branch operation." },
      { name: "project", type: "string", required: true, desc: "Project ID or alias (`pgai projects`)." },
      { name: "branch", type: "string", desc: "Target branch name." },
      { name: "base_branch", type: "string", desc: "Parent branch for `create`." },
      { name: "snapshot_id", type: "string", desc: "Specific snapshot ID for `create`." },
      { name: "worktree_path", type: "string", desc: "Path to local git worktree (`bind_worktree`)." },
      { name: "protected", type: "boolean", desc: "Enable or disable deletion protection (`protect`)." },
      { name: "protection_duration_minutes", type: "number", desc: "Protection duration in minutes (`protect`)." },
      { name: "delete_at", type: "string", desc: "RFC3339 scheduled deletion time (`protect`, mutually exclusive with `protected=true`)." },
    ],
    sampleCall: `{
  "name": "dblab_branch",
  "arguments": {
    "action": "create",
    "project": "my-app",
    "branch": "feat-orders",
    "base_branch": "main"
  }
}`,
  },
  {
    name: "dblab_clone",
    surface: "dblab",
    description:
      "Manage thin clones (`list`, `status`, `create`, `reset`, `destroy`, `protect`) and PG 18 `file_copy_method = clone` subclones (`parent_clone_id`). Returns ID, status, and safe connection fields.",
    readOnly: false,
    destructive: true,
    idempotent: false,
    scope: "list/status: dblab:read; create/reset/destroy/protect: dblab:write",
    params: [
      { name: "action", type: "list | status | create | reset | destroy | protect", required: true, desc: "Clone operation." },
      { name: "project", type: "string", required: true, desc: "Project ID or alias." },
      { name: "clone_id", type: "string", desc: "Clone identifier." },
      { name: "branch", type: "string", desc: "Branch to clone from." },
      { name: "snapshot_id", type: "string", desc: "Snapshot ID to clone or reset to." },
      { name: "parent_clone_id", type: "string", desc: "Create a PG 18 subclone inside an existing parent clone." },
      { name: "count", type: "number", desc: "Subclone count to pre-create with `parent_clone_id` (default 1)." },
      { name: "template_db", type: "string", desc: "Immutable template database name (`parent_clone_id`)." },
      { name: "target_db", type: "string", desc: "Target database name inside the clone (`parent_clone_id`)." },
      { name: "protected", type: "boolean", desc: "Protect clone from idle auto-deletion (`create`/`protect`)." },
      { name: "protection_duration_minutes", type: "number", desc: "Protection duration in minutes (`protect`)." },
      { name: "db_user", type: "string", desc: "Clone database username." },
      { name: "db_password", type: "string", desc: "Clone database password." },
    ],
    sampleCall: `{
  "name": "dblab_clone",
  "arguments": {
    "action": "create",
    "project": "my-app",
    "clone_id": "task-42",
    "branch": "main"
  }
}`,
  },
  {
    name: "dblab_snapshot",
    surface: "dblab",
    description:
      "Manage ZFS snapshots: `list`, `get`, `create` (from a clone), `destroy`, and `protect` (deletion protection or RFC3339 `delete_at`).",
    readOnly: false,
    destructive: true,
    idempotent: false,
    scope: "list/get: dblab:read; create/destroy/protect: dblab:write",
    params: [
      { name: "action", type: "list | get | create | destroy | protect", required: true, desc: "Snapshot action." },
      { name: "project", type: "string", required: true, desc: "Project ID or alias." },
      { name: "snapshot_id", type: "string", desc: "Snapshot ID (`get`/`destroy`/`protect`)." },
      { name: "clone_id", type: "string", desc: "Source clone ID (`create`)." },
      { name: "branch", type: "string", desc: "Filter `list` by branch." },
      { name: "message", type: "string", desc: "Snapshot message (`create`)." },
      { name: "force", type: "boolean", desc: "Force `destroy` even with dependent clones." },
      { name: "protected", type: "boolean", desc: "Enable or disable deletion protection (`protect`)." },
      { name: "protection_duration_minutes", type: "number", desc: "Protection duration in minutes (`protect`)." },
      { name: "delete_at", type: "string", desc: "RFC3339 scheduled deletion time (`protect`)." },
    ],
    sampleCall: `{
  "name": "dblab_snapshot",
  "arguments": {
    "action": "protect",
    "project": "my-app",
    "snapshot_id": "dblab_pool/branch/main@snap_1",
    "protected": true,
    "protection_duration_minutes": 1440
  }
}`,
  },
  {
    name: "dblab_subclone",
    surface: "dblab",
    description:
      "Manage PG 18 fast in-clone database subclones (`file_copy_method = clone`): `list`, `create`, `reset`, and `delete` inside a parent clone.",
    readOnly: false,
    destructive: true,
    idempotent: false,
    scope: "list: dblab:read; create/reset/delete: dblab:write",
    params: [
      { name: "action", type: "list | create | reset | delete", required: true, desc: "Subclone action." },
      { name: "project", type: "string", required: true, desc: "Project ID or alias." },
      { name: "clone_id", type: "string", required: true, desc: "Parent clone ID." },
      { name: "name", type: "string", desc: "Subclone database name (`create`)." },
      { name: "db", type: "string", desc: "Subclone database name (`reset`/`delete`)." },
      { name: "count", type: "number", desc: "Number of subclones to pre-create (`create`)." },
      { name: "template_db", type: "string", desc: "Immutable template database name (`create`)." },
      { name: "target_db", type: "string", desc: "Source or target database name inside the clone (`create`)." },
      { name: "max_relation_files", type: "number", desc: "Optional relation-file preflight cap (`create`)." },
      { name: "record_size", type: "string", desc: "Optional ZFS recordsize hint (`create`)." },
    ],
    sampleCall: `{
  "name": "dblab_subclone",
  "arguments": {
    "action": "create",
    "project": "my-app",
    "clone_id": "task-42",
    "count": 4,
    "template_db": "app_template"
  }
}`,
  },
  {
    name: "dblab_checkpoint",
    surface: "dblab",
    description:
      "Create, list, rewind (preserving the same clone DSN), or delete sub-second ZFS savepoints of a running clone (tool name `dblab_checkpoint` kept for backward compatibility).",
    readOnly: false,
    destructive: true,
    idempotent: false,
    scope: "list: dblab:read; create/rewind/delete: dblab:write",
    params: [
      { name: "action", type: "create | list | rewind | delete", required: true, desc: "Savepoint action." },
      { name: "project", type: "string", required: true, desc: "Project ID or alias." },
      { name: "clone_id", type: "string", desc: "Clone ID." },
      { name: "checkpoint_id", type: "string", desc: "Savepoint identifier (compatibility alias for `name`)." },
      { name: "name", type: "string", desc: "Savepoint name (auto-generated on `create` if omitted)." },
      { name: "message", type: "string", desc: "Optional description." },
      { name: "branch", type: "string", desc: "Filter `list` by branch." },
      { name: "force", type: "boolean", desc: "Force `delete` even with dependent clones." },
    ],
    sampleCall: `{
  "name": "dblab_checkpoint",
  "arguments": {
    "action": "create",
    "project": "my-app",
    "clone_id": "task-42",
    "name": "before-ddl"
  }
}`,
  },
  {
    name: "dblab_verify_migration",
    surface: "dblab",
    description:
      "Verify migration SQL on a clone (`mode=verify`: savepoint, apply, observe locks/rewrites, rewind) or run read-only static analysis (`mode=analyze`, no clone required).",
    readOnly: false,
    destructive: true,
    idempotent: false,
    scope: "mode=analyze: dblab:read; mode=verify: dblab:write",
    params: [
      { name: "project", type: "string", required: true, desc: "Project ID or alias." },
      { name: "sql", type: "string", required: true, desc: "Migration SQL to verify or analyze." },
      { name: "mode", type: "verify | analyze", desc: "`verify` (default) runs on a clone; `analyze` runs static analysis via `/verify-migration/analyze`." },
      { name: "clone_id", type: "string", desc: "Clone ID (required for `mode=verify`)." },
      { name: "rewind", type: "boolean", desc: "Rewind to pre-migration savepoint after verification (`mode=verify`, default true)." },
    ],
    sampleCall: `{
  "name": "dblab_verify_migration",
  "arguments": {
    "project": "my-app",
    "mode": "verify",
    "clone_id": "task-42",
    "sql": "alter table orders add column notes text;",
    "rewind": true
  }
}`,
  },
  {
    name: "dblab_diff",
    surface: "dblab",
    description:
      "Compute schema and optional row-count diff between two clones, branches, or savepoints, with PostgREST breaking-change warnings for exposed schemas.",
    readOnly: true,
    destructive: false,
    idempotent: true,
    scope: "dblab:read",
    params: [
      { name: "project", type: "string", required: true, desc: "Project ID or alias." },
      { name: "from", type: "string", required: true, desc: "Source clone ID or `branch:<name>`." },
      { name: "to", type: "string", required: true, desc: "Target clone ID, `branch:<name>`, or `savepoint:<name>` (`checkpoint:<name>` alias accepted)." },
      { name: "source_branch", type: "string", desc: "Optional source branch selector." },
      { name: "target_branch", type: "string", desc: "Optional target branch selector." },
      { name: "checkpoint_name", type: "string", desc: "Optional target savepoint name." },
      { name: "scope", type: "schema | data | both", desc: "Diff scope." },
      { name: "tables", type: "string[]", desc: "Optional table filter." },
      { name: "exposed_schemas", type: "string[]", desc: "PostgREST `db-schemas` to check (default `[\"public\"]`)." },
    ],
    sampleCall: `{
  "name": "dblab_diff",
  "arguments": {
    "project": "my-app",
    "from": "task-42",
    "to": "savepoint:before-ddl",
    "scope": "both",
    "exposed_schemas": ["public"]
  }
}`,
  },
  {
    name: "dblab_cdc",
    surface: "dblab",
    description:
      "Continuous logical CDC with DDL tracking and unified PII masking: `status`, `check` (read-only preflight), `start`, `stop`, and `approve_column`.",
    readOnly: false,
    destructive: true,
    idempotent: false,
    scope: "status/check: dblab:read; start/stop/approve_column: dblab:write",
    params: [
      { name: "action", type: "status | check | start | stop | approve_column", required: true, desc: "CDC operation." },
      { name: "project", type: "string", required: true, desc: "Project ID or alias." },
      { name: "source_dsn", type: "string", desc: "Source Postgres DSN (`check`/`start`; use `source_password_env`, never inline passwords)." },
      { name: "target_dsn", type: "string", desc: "Target Postgres DSN (`check`/`start`)." },
      { name: "source_password_env", type: "string", desc: "Engine env var name (`^DBLAB_CDC_SOURCE_[A-Z0-9_]+$`)." },
      { name: "target_password_env", type: "string", desc: "Engine env var name (`^DBLAB_CDC_TARGET_[A-Z0-9_]+$`)." },
      { name: "source_sslpassword_env", type: "string", desc: "Engine env var for source SSL client key passphrase." },
      { name: "target_sslpassword_env", type: "string", desc: "Engine env var for target SSL client key passphrase." },
      { name: "slot_name", type: "string", desc: "Logical replication slot name." },
      { name: "publication_name", type: "string", desc: "Logical replication publication name." },
      { name: "create_publication", type: "boolean", desc: "Create publication if missing (`start`)." },
      { name: "create_slot", type: "boolean", desc: "Create or recreate replication slot (`start`)." },
      { name: "temporary_slot", type: "boolean", desc: "Use a temporary replication slot (`start`)." },
      { name: "force_resync", type: "boolean", desc: "Reset replication position and re-copy tables (`start`)." },
      { name: "install_ddl_trigger", type: "boolean", desc: "Install pure-SQL DDL capture event trigger on source (`start`)." },
      { name: "run_initial_copy", type: "boolean", desc: "Run masked initial snapshot copy before WAL streaming (`start`)." },
      { name: "start_lsn", type: "string", desc: "Explicit WAL start LSN (`start`)." },
      { name: "ddl_capture_mode", type: "event_trigger | catalog_diff", desc: "DDL capture strategy (`start`)." },
      { name: "masking_config_yaml", type: "string", desc: "GitOps masking policy YAML string." },
      { name: "masking_config", type: "object", desc: "GitOps masking policy JSON object." },
      { name: "pool", type: "string", desc: "Target ZFS storage pool name." },
      { name: "drop_slot", type: "boolean", desc: "Drop logical replication slot on `stop`." },
      { name: "drop_publication", type: "boolean", desc: "Drop publication on `stop`." },
      { name: "uninstall_ddl_trigger", type: "boolean", desc: "Uninstall DDL event trigger on `stop`." },
      { name: "table", type: "string", desc: "Table name or `table.column` shorthand (`approve_column`)." },
      { name: "column", type: "string", desc: "Column name (`approve_column`)." },
      { name: "rule", type: "string", desc: "Masking rule to bind (`approve_column`)." },
      { name: "resume", type: "boolean", desc: "Resume CDC immediately after approval (`approve_column`)." },
    ],
    sampleCall: `{
  "name": "dblab_cdc",
  "arguments": {
    "action": "approve_column",
    "project": "my-app",
    "table": "public.users",
    "column": "loyalty_tier",
    "rule": "redact",
    "resume": true
  }
}`,
  },
  {
    name: "dblab_masking",
    surface: "dblab",
    description:
      "Standalone PII masking policy validation (`validate`), PII column discovery (`discover`), and relational FK-closed subset planning (`subset_plan`). Read-only.",
    readOnly: true,
    destructive: false,
    idempotent: true,
    scope: "dblab:read",
    params: [
      { name: "action", type: "validate | discover | subset_plan", required: true, desc: "Masking analysis action." },
      { name: "project", type: "string", required: true, desc: "Project ID or alias." },
      { name: "config_yaml", type: "string", desc: "Masking policy YAML (`validate`/`subset_plan`)." },
      { name: "config", type: "object", desc: "Masking policy JSON object (`validate`/`subset_plan`)." },
      { name: "base_config_yaml", type: "string", desc: "Existing base masking policy YAML (`discover`)." },
      { name: "base_config", type: "object", desc: "Existing base masking policy JSON object (`discover`)." },
      { name: "subsetting", type: "object", desc: "Optional subsetting configuration (`subset_plan`)." },
      { name: "schema", type: "object", desc: "Database schema JSON object." },
    ],
    sampleCall: `{
  "name": "dblab_masking",
  "arguments": {
    "action": "validate",
    "project": "my-app",
    "config_yaml": "version: \\"1\\"\\nsalt_env: DBLAB_MASKING_SALT\\nnew_column_policy: fail_closed\\nrules:\\n  - table: public.users\\n    column: email\\n    transform: format_preserving_email\\n"
  }
}`,
  },
  {
    name: "dblab_pull",
    surface: "dblab",
    description:
      "Bidirectional ZFS snapshot sync: `remotes_list`, `remotes_add`, `remotes_remove`, `manifest`, `sync` (pull), `push`, and `abort_receive`.",
    readOnly: false,
    destructive: true,
    idempotent: false,
    scope: "remotes_list/manifest or dry_run=true: dblab:read; mutating sync/push/remotes/abort: dblab:write",
    params: [
      { name: "action", type: "remotes_list | remotes_add | remotes_remove | manifest | sync | push | abort_receive", required: true, desc: "Sync or remote action." },
      { name: "project", type: "string", required: true, desc: "Project ID or alias." },
      { name: "name", type: "string", desc: "Remote name (`remotes_add`/`remotes_remove`)." },
      { name: "url", type: "string", desc: "Remote engine URL (`remotes_add`)." },
      { name: "token_env", type: "string", desc: "Engine env var holding remote token (`remotes_add`)." },
      { name: "remote", type: "string", desc: "Configured remote name (`sync`/`push`)." },
      { name: "branch", type: "string", desc: "Branch name (`manifest`/`sync`/`push`)." },
      { name: "target_dataset", type: "string", desc: "Target ZFS child dataset (`sync`/`push`/`abort_receive`)." },
      { name: "snapshot", type: "string", desc: "Specific snapshot name or GUID (`sync`/`push`)." },
      { name: "base_guid", type: "string", desc: "Incremental base snapshot GUID (`push`)." },
      { name: "resume_token", type: "string", desc: "ZFS receive resume token (`push`)." },
      { name: "require_masked", type: "boolean", desc: "Enforce masked-only transfer policy (`sync`/`push`)." },
      { name: "resume", type: "boolean", desc: "Resume interrupted receive (`sync`)." },
      { name: "force", type: "boolean", desc: "Allow non-fast-forward transfer (`sync`/`push`)." },
      { name: "skip_intermediaries", type: "boolean", desc: "Omit intermediate snapshots (`sync`/`push`)." },
      { name: "dry_run", type: "boolean", desc: "Compute plan and compatibility check only (`sync`/`push`)." },
    ],
    sampleCall: `{
  "name": "dblab_pull",
  "arguments": {
    "action": "sync",
    "project": "my-app",
    "remote": "staging-arm64",
    "branch": "main",
    "dry_run": true
  }
}`,
  },
  {
    name: "dblab_governance",
    surface: "dblab",
    description:
      "DBLab 5 governance policy, provenance, and pre-flight evaluation: `policy_get`, `policy_set`, `provenance`, and `evaluate`.",
    readOnly: false,
    destructive: false,
    idempotent: false,
    scope: "policy_get/provenance/evaluate: dblab:read; policy_set: dblab:write",
    params: [
      { name: "action", type: "policy_get | policy_set | provenance | evaluate", required: true, desc: "Governance action." },
      { name: "project", type: "string", required: true, desc: "Project ID or alias." },
      { name: "policy", type: "object", desc: "Quota and isolation policy JSON object (`policy_set`)." },
      { name: "id", type: "string", desc: "Snapshot, branch, or clone ID (`provenance`)." },
      { name: "snapshot_id", type: "string", desc: "Snapshot ID (`provenance`/`evaluate`)." },
      { name: "eval_action", type: "clone | pull", desc: "Action to evaluate against policy (`evaluate`)." },
      { name: "user", type: "string", desc: "Actor username (`evaluate`)." },
      { name: "agent", type: "string", desc: "Actor agent identifier (`evaluate`)." },
      { name: "requested_storage_bytes", type: "number", desc: "Requested storage bytes (`evaluate`)." },
    ],
    sampleCall: `{
  "name": "dblab_governance",
  "arguments": {
    "action": "evaluate",
    "project": "my-app",
    "eval_action": "clone",
    "snapshot_id": "dblab_pool/branch/main@snap_1",
    "agent": "claude-code"
  }
}`,
  },
  {
    name: "dblab_supabase",
    surface: "dblab",
    description:
      "Start, inspect, or stop a Supabase companion stack on a clone (`db`, `api`, `full`, optional `pii_isolated` zero-egress network and `app_container_image`), mint RLS JWTs via `auth_as`, or read captured Mailpit emails via `inbox`.",
    readOnly: false,
    destructive: true,
    idempotent: false,
    scope: "status: dblab:read; start/stop/auth_as/inbox: dblab:write",
    params: [
      { name: "action", type: "start | status | stop | auth_as | inbox", required: true, desc: "Supabase stack action." },
      { name: "project", type: "string", required: true, desc: "Project ID or alias." },
      { name: "clone_id", type: "string", required: true, desc: "Clone or branch ID." },
      { name: "tier", type: "db | api | full", desc: "Companion stack profile (`start`)." },
      { name: "pii_isolated", type: "boolean", desc: "Attach stack to a zero-egress internal Docker network (`start`)." },
      { name: "app_container_image", type: "string", desc: "Optional preview app container image (`start`)." },
      { name: "user_id", type: "string", desc: "JWT subject (`auth_as`)." },
      { name: "email", type: "string", desc: "User email (`auth_as`) or recipient filter (`inbox`)." },
      { name: "role", type: "string", desc: "Postgres role (`auth_as`; default `authenticated`)." },
      { name: "claims", type: "object", desc: "Extra JWT claims such as `app_metadata` (`auth_as`)." },
      { name: "ttl_s", type: "number", desc: "Token lifetime in seconds (`auth_as`; default 3600, max 86400)." },
      { name: "limit", type: "number", desc: "Max Mailpit messages (`inbox`; default 10, max 50)." },
    ],
    sampleCall: `{
  "name": "dblab_supabase",
  "arguments": {
    "action": "auth_as",
    "project": "my-app",
    "clone_id": "task-42",
    "email": "user1042@example.com",
    "role": "authenticated"
  }
}`,
  },
  {
    name: "joe_sessions",
    surface: "dblab",
    description:
      "Manage embedded DBLab 5 Joe sessions: `list`, `get`, `create`, `switch_branch`, `delete`, `history`, `plan` (plan-only EXPLAIN), `reset`, and `format` (offline JSON plan formatter).",
    readOnly: false,
    destructive: true,
    idempotent: false,
    scope: "list/get/history/format: dblab:read; create/switch_branch/delete/plan/reset: dblab:write",
    params: [
      { name: "action", type: "list | get | create | switch_branch | delete | history | plan | reset | format", required: true, desc: "Session or plan action." },
      { name: "project", type: "string", desc: "Project ID or alias." },
      { name: "session_id", type: "string", desc: "Session ID (`get`/`switch_branch`/`delete`/`history`/`plan`/`reset`)." },
      { name: "name", type: "string", desc: "Session label (`create`/`switch_branch`)." },
      { name: "clone_id", type: "string", desc: "Existing clone ID (`create`)." },
      { name: "branch", type: "string", desc: "Target branch name (`create`/`switch_branch`)." },
      { name: "snapshot_id", type: "string", desc: "Snapshot ID to provision from (`create`)." },
      { name: "query", type: "string", desc: "SQL query to EXPLAIN (`plan`)." },
      { name: "passes", type: "number", desc: "Number of passes 1..10 (`plan`)." },
      { name: "limit", type: "number", desc: "Max history entries 1..1000 (`history`)." },
      { name: "plan", type: "object | string", desc: "EXPLAIN (FORMAT JSON) payload (`format`)." },
    ],
    sampleCall: `{
  "name": "joe_sessions",
  "arguments": {
    "action": "create",
    "project": "my-app",
    "name": "orders-tuning",
    "branch": "main"
  }
}`,
  },
  {
    name: "joe_explain",
    surface: "dblab",
    description:
      "Run EXPLAIN (ANALYZE, BUFFERS) on an isolated clone with configurable cold and warm passes, returning buffers and timing per pass. Supports `jwt_claims` for RLS testing over a local DSN.",
    readOnly: false,
    destructive: false,
    idempotent: false,
    scope: "dblab:write",
    hostedNote: "Direct `dsn` and `jwt_claims` run on local stdio only.",
    params: [
      { name: "query", type: "string", required: true, desc: "SQL query to analyze." },
      { name: "project", type: "string", desc: "Cloud project ID or alias." },
      { name: "instance_id", type: "string", desc: "Joe instance ID (instead of `project`)." },
      { name: "clone_id", type: "string", desc: "Target clone ID." },
      { name: "dsn", type: "string", desc: "Direct clone DSN (local stdio only)." },
      { name: "cold_passes", type: "number", desc: "Cold pass count (default 1)." },
      { name: "warm_passes", type: "number", desc: "Warm pass count (default 2)." },
      { name: "jwt_claims", type: "object", desc: "Simulate Supabase `request.jwt.claims` (`dsn` only)." },
      { name: "role", type: "string", desc: "Role to set with `jwt_claims` (default `authenticated`)." },
      { name: "include_plan", type: "boolean", desc: "Return full JSON plan (default false: compact outline)." },
    ],
    sampleCall: `{
  "name": "joe_explain",
  "arguments": {
    "project": "my-app",
    "clone_id": "task-42",
    "query": "select * from orders where customer_id = 42 order by created_at desc limit 20",
    "cold_passes": 1,
    "warm_passes": 2
  }
}`,
  },
  {
    name: "joe_exec",
    surface: "dblab",
    description: "Run DDL or test statements (`CREATE INDEX`, `ANALYZE`, etc.) on an isolated clone. Never targets production.",
    readOnly: false,
    destructive: true,
    idempotent: false,
    scope: "dblab:write",
    hostedNote: "Direct `dsn` runs on local stdio only.",
    params: [
      { name: "sql", type: "string", required: true, desc: "DDL or test SQL to execute on the clone." },
      { name: "project", type: "string", desc: "Cloud project ID or alias." },
      { name: "instance_id", type: "string", desc: "Joe instance ID." },
      { name: "clone_id", type: "string", desc: "Target clone ID." },
      { name: "dsn", type: "string", desc: "Direct clone DSN (local stdio only)." },
    ],
    sampleCall: `{
  "name": "joe_exec",
  "arguments": {
    "project": "my-app",
    "clone_id": "task-42",
    "sql": "create index on orders (customer_id, created_at desc);"
  }
}`,
  },
  {
    name: "joe_optimize",
    surface: "dblab",
    description:
      "Automated optimization loop for a slow query: baseline cold/warm passes, test each candidate index or rewrite on a savepoint, rewind between candidates, and emit a reproducible evidence bundle with speedup, buffer reduction, lock impact, index size, and `CREATE INDEX CONCURRENTLY` SQL.",
    readOnly: false,
    destructive: true,
    idempotent: false,
    scope: "format: dblab:read; run: dblab:write",
    hostedNote: "Direct `dsn` runs on local stdio only.",
    params: [
      { name: "action", type: "run | format", required: true, desc: "`run` executes the loop; `format` renders an evidence bundle as Markdown." },
      { name: "project", type: "string", desc: "Cloud project ID or alias." },
      { name: "clone_id", type: "string", desc: "Target clone ID." },
      { name: "dsn", type: "string", desc: "Direct clone DSN (local stdio only)." },
      { name: "query", type: "string", desc: "Slow SQL query to optimize (`run`)." },
      { name: "candidates", type: "Array<{name, sql?, query?}>", desc: "Up to 10 candidate indexes or query rewrites." },
      { name: "cold_passes", type: "number", desc: "Cold passes per candidate (default 1)." },
      { name: "warm_passes", type: "number", desc: "Warm passes per candidate (default 3)." },
      { name: "keep_checkpoints", type: "boolean", desc: "Retain candidate savepoints after loop completes." },
      { name: "bundle", type: "object", desc: "Evidence bundle object for `action=format`." },
    ],
    sampleCall: `{
  "name": "joe_optimize",
  "arguments": {
    "action": "run",
    "project": "my-app",
    "clone_id": "task-42",
    "query": "select * from orders where customer_id = 42 order by created_at desc limit 20",
    "candidates": [
      {
        "name": "idx_orders_customer_created",
        "sql": "create index idx_orders_customer_created on orders (customer_id, created_at desc)"
      }
    ]
  }
}`,
  },

  // ---- 17 Console & Monitoring tools (--surface monitoring / pgai or all) ----
  {
    name: "mon_sql",
    surface: "monitoring",
    description:
      "Run one read-only DuckDB SELECT against a Monitoring v4 (`pgai-mon`) Parquet telemetry store (not the production database). Discover views with `duckdb_views()`, metrics with `metric_dict`, samples with `pgai_samples(...)`, and counter rates with `prom_rate`/`prom_increase_pure`. Pass exactly one of `project` or `instance_id`.",
    readOnly: true,
    destructive: false,
    idempotent: true,
    scope: "monitoring (org API key)",
    params: [
      { name: "query", type: "string", required: true, desc: "One read-only DuckDB SELECT or WITH ... SELECT; enforced by pgai-mon." },
      { name: "project", type: "string", desc: "Project ID, alias, or name (pass exactly one of `project` or `instance_id`)." },
      { name: "instance_id", type: "string", desc: "Monitoring instance UUID (pass exactly one of `project` or `instance_id`)." },
      { name: "limit", type: "integer", desc: "Optional client-side row cap (use SQL LIMIT to reduce remote work)." },
      { name: "timeout_seconds", type: "integer", desc: "Wait budget in seconds (1..1800)." },
      { name: "org_id", type: "number", desc: "Required when using a global `pai_global_` token." },
    ],
    sampleCall: `{
  "name": "mon_sql",
  "arguments": {
    "project": "my-app",
    "query": "select metric, count(*) as series_count from series group by metric order by series_count desc limit 20"
  }
}`,
  },
  {
    name: "deploy_monitoring",
    surface: "monitoring",
    description:
      "Put a Postgres database under PostgresAI Cloud monitoring (same flow as `pgai mon deploy`). Supports Starter shared monitoring and Scale dedicated boxes, AWS PrivateLink, and Supabase Management API. Billed deploys require `yes: true`.",
    readOnly: false,
    destructive: false,
    idempotent: false,
    scope: "monitoring (org API key)",
    params: [
      { name: "database_url", type: "string", desc: "`postgresql://` URL with password (optional when `ip_first: true` on shared machine)." },
      { name: "plan", type: "starter | scale", desc: "Monitoring plan (`starter` shared machine or `scale` dedicated box)." },
      { name: "provider", type: "string", desc: "`generic` (alias `self-managed`), `clickhouse`, `rds`, or `supabase` (auto-detected if omitted)." },
      { name: "yes", type: "boolean", desc: "Accept free trial or billed price/location (without it, returns `action_required` with price)." },
      { name: "cloud", type: "string", desc: "Cloud for dedicated box: `aws` or `hetzner`." },
      { name: "location", type: "string", desc: "Region/location on the selected cloud." },
      { name: "vcpus", type: "integer", desc: "Source server vCPU count (1..1024) for AAS zone thresholds." },
      { name: "monitoring_user", type: "string", desc: "Monitoring role name (default `postgres_ai_mon`)." },
      { name: "ip_first", type: "boolean", desc: "Return fixed allowlist IPs or reserve a dedicated box IP before provisioning." },
      { name: "ip_allowed", type: "boolean", desc: "Confirm the reserved IP has been allowlisted (`step: allow_ip`)." },
      { name: "privatelink", type: "boolean", desc: "Monitor private RDS over AWS PrivateLink." },
      { name: "vpce_service", type: "string", desc: "CloudFormation `VpceServiceName` output for RDS PrivateLink." },
      { name: "host_stats", type: "boolean", desc: "Collect host CPU/memory/disk/IOPS metrics over PrivateLink." },
      { name: "host_stats_role", type: "string", desc: "CloudFormation `HostStatsRoleArn` output." },
      { name: "clickhouse_key", type: "string", desc: "ClickHouse Cloud API key `<key-id>:<key-secret>`." },
      { name: "coupon", type: "string", desc: "Stripe promotion code." },
      { name: "aws_profile", type: "string", desc: "Read-only AWS CLI profile name for RDS inspection." },
      { name: "no_aws", type: "boolean", desc: "Skip reading RDS metadata via local AWS CLI." },
      { name: "terraform", type: "boolean", desc: "Emit a Terraform module instead of a CloudFormation link for PrivateLink." },
      { name: "monitoring_password", type: "string", desc: "Password from a previous `prepare_db` result (paired with `nonce`)." },
      { name: "nonce", type: "string", desc: "Nonce from a previous `prepare_db` result." },
      { name: "org_id", type: "number", desc: "Required when using a global token." },
      { name: "debug", type: "boolean", desc: "Enable verbose debug logs." },
    ],
    sampleCall: `{
  "name": "deploy_monitoring",
  "arguments": {
    "database_url": "postgresql://postgres:secret@db.example.com:5432/app?sslmode=require",
    "plan": "starter",
    "vcpus": 4
  }
}`,
  },
  {
    name: "list_issues",
    surface: "monitoring",
    description: "List issues from PostgresAI Console with pagination metadata. Returns `id`, `title`, `status` (`open`/`closed`), and `created_at`.",
    readOnly: true,
    destructive: false,
    idempotent: true,
    scope: "console (org API key)",
    params: [
      { name: "org_id", type: "number", desc: "Organization ID (required with global tokens)." },
      { name: "status", type: "open | closed", desc: "Filter by status (omit for both open and closed)." },
      { name: "limit", type: "number", desc: "Max issues to return." },
      { name: "offset", type: "number", desc: "Pagination offset (default 0)." },
      { name: "hidden_only", type: "boolean", desc: "List only hidden staff issues." },
      { name: "debug", type: "boolean", desc: "Enable verbose debug logs." },
    ],
    sampleCall: `{
  "name": "list_issues",
  "arguments": {
    "status": "open",
    "limit": 20
  }
}`,
  },
  {
    name: "view_issue",
    surface: "monitoring",
    description: "View a specific issue with its comments and `seen_by` list. Viewing records the token owner as an AI agent.",
    readOnly: false,
    destructive: false,
    idempotent: true,
    scope: "console (org API key)",
    params: [
      { name: "issue_id", type: "string", required: true, desc: "Issue ID (UUID)." },
      { name: "org_id", type: "number", desc: "Organization ID (required with global tokens)." },
      { name: "debug", type: "boolean", desc: "Enable verbose debug logs." },
    ],
    sampleCall: `{
  "name": "view_issue",
  "arguments": {
    "issue_id": "00000000-0000-0000-0000-000000000001"
  }
}`,
  },
  {
    name: "create_issue",
    surface: "monitoring",
    description: "Create a new issue in PostgresAI Console. Local files in `attachments` are uploaded to PostgresAI storage and appended as markdown links.",
    readOnly: false,
    destructive: false,
    idempotent: false,
    scope: "console (org API key)",
    params: [
      { name: "title", type: "string", required: true, desc: "Issue title." },
      { name: "description", type: "string", desc: "Issue description (supports `\\n` newlines)." },
      { name: "org_id", type: "number", desc: "Organization ID (required with global tokens)." },
      { name: "project_id", type: "number", desc: "Project ID to associate with the issue." },
      { name: "labels", type: "string[]", desc: "Labels to apply." },
      { name: "attachments", type: "string[]", desc: "Local file paths to upload and append." },
      { name: "is_hidden", type: "boolean", desc: "Create as a staff-internal hidden issue." },
      { name: "debug", type: "boolean", desc: "Enable verbose debug logs." },
    ],
    sampleCall: `{
  "name": "create_issue",
  "arguments": {
    "title": "High seq scans on orders",
    "description": "Missing composite index on (customer_id, created_at desc)."
  }
}`,
  },
  {
    name: "update_issue",
    surface: "monitoring",
    description: "Update an existing issue's title, description, status (`0`=open, `1`=closed), labels, attachments, `is_hidden`, or `notify`.",
    readOnly: false,
    destructive: false,
    idempotent: true,
    scope: "console (org API key)",
    params: [
      { name: "issue_id", type: "string", required: true, desc: "Issue ID (UUID)." },
      { name: "org_id", type: "number", desc: "Organization ID (required with global tokens)." },
      { name: "title", type: "string", desc: "New title." },
      { name: "description", type: "string", desc: "New description." },
      { name: "status", type: "number", desc: "Status: `0` (open) or `1` (closed)." },
      { name: "labels", type: "string[]", desc: "Labels to set." },
      { name: "attachments", type: "string[]", desc: "Local file paths to upload and append." },
      { name: "is_hidden", type: "boolean", desc: "Hide (`true`) or unhide (`false`) a staff issue." },
      { name: "notify", type: "boolean", desc: "Send email/Slack alert when unhiding (`is_hidden: false`)." },
      { name: "debug", type: "boolean", desc: "Enable verbose debug logs." },
    ],
    sampleCall: `{
  "name": "update_issue",
  "arguments": {
    "issue_id": "00000000-0000-0000-0000-000000000001",
    "status": 1
  }
}`,
  },
  {
    name: "post_issue_comment",
    surface: "monitoring",
    description: "Post a comment or reply on an issue. Either `content` or `attachments` must be non-empty.",
    readOnly: false,
    destructive: false,
    idempotent: false,
    scope: "console (org API key)",
    params: [
      { name: "issue_id", type: "string", required: true, desc: "Issue ID (UUID)." },
      { name: "org_id", type: "number", desc: "Organization ID (required with global tokens)." },
      { name: "content", type: "string", desc: "Comment text." },
      { name: "parent_comment_id", type: "string", desc: "Parent comment ID (UUID) for replies." },
      { name: "attachments", type: "string[]", desc: "Local file paths to upload and append." },
      { name: "debug", type: "boolean", desc: "Enable verbose debug logs." },
    ],
    sampleCall: `{
  "name": "post_issue_comment",
  "arguments": {
    "issue_id": "00000000-0000-0000-0000-000000000001",
    "content": "Verified index speedup on clone task-42."
  }
}`,
  },
  {
    name: "update_issue_comment",
    surface: "monitoring",
    description: "Edit an existing issue comment. Either `content` or `attachments` must be non-empty.",
    readOnly: false,
    destructive: false,
    idempotent: true,
    scope: "console (org API key)",
    params: [
      { name: "comment_id", type: "string", required: true, desc: "Comment ID (UUID)." },
      { name: "org_id", type: "number", desc: "Organization ID (required with global tokens)." },
      { name: "content", type: "string", desc: "Updated comment text." },
      { name: "attachments", type: "string[]", desc: "Local file paths to upload and append." },
      { name: "debug", type: "boolean", desc: "Enable verbose debug logs." },
    ],
    sampleCall: `{
  "name": "update_issue_comment",
  "arguments": {
    "comment_id": "00000000-0000-0000-0000-000000000002",
    "content": "Updated with warm-pass buffer counts."
  }
}`,
  },
  {
    name: "list_action_items",
    surface: "monitoring",
    description: "List remediation action items attached to an issue (`sql_action`, `configs`, approval status, completion state).",
    readOnly: true,
    destructive: false,
    idempotent: true,
    scope: "console (org API key)",
    params: [
      { name: "issue_id", type: "string", required: true, desc: "Issue ID (UUID)." },
      { name: "org_id", type: "number", desc: "Organization ID (required with global tokens)." },
      { name: "debug", type: "boolean", desc: "Enable verbose debug logs." },
    ],
    sampleCall: `{
  "name": "list_action_items",
  "arguments": {
    "issue_id": "00000000-0000-0000-0000-000000000001"
  }
}`,
  },
  {
    name: "view_action_item",
    surface: "monitoring",
    description: "View one or more action items with full details. Pass `action_item_id` or `action_item_ids`.",
    readOnly: true,
    destructive: false,
    idempotent: true,
    scope: "console (org API key)",
    params: [
      { name: "action_item_id", type: "string", desc: "Single action item ID (UUID)." },
      { name: "action_item_ids", type: "string[]", desc: "Multiple action item IDs (UUIDs)." },
      { name: "org_id", type: "number", desc: "Organization ID (required with global tokens)." },
      { name: "debug", type: "boolean", desc: "Enable verbose debug logs." },
    ],
    sampleCall: `{
  "name": "view_action_item",
  "arguments": {
    "action_item_id": "00000000-0000-0000-0000-000000000003"
  }
}`,
  },
  {
    name: "create_action_item",
    surface: "monitoring",
    description: "Create a proposed SQL or Postgres configuration action item on an issue. Stores proposals only; does not execute them.",
    readOnly: false,
    destructive: false,
    idempotent: false,
    scope: "console (org API key)",
    params: [
      { name: "issue_id", type: "string", required: true, desc: "Issue ID (UUID)." },
      { name: "title", type: "string", required: true, desc: "Action item title." },
      { name: "description", type: "string", desc: "Detailed description." },
      { name: "sql_action", type: "string", desc: "Proposed SQL command (e.g. `DROP INDEX CONCURRENTLY idx_unused;`)." },
      { name: "configs", type: "Array<{parameter, value}>", desc: "Proposed Postgres configuration changes." },
      { name: "org_id", type: "number", desc: "Organization ID (required with global tokens)." },
      { name: "debug", type: "boolean", desc: "Enable verbose debug logs." },
    ],
    sampleCall: `{
  "name": "create_action_item",
  "arguments": {
    "issue_id": "00000000-0000-0000-0000-000000000001",
    "title": "Add composite index on orders",
    "sql_action": "create index concurrently idx_orders_customer_created on orders (customer_id, created_at desc);"
  }
}`,
  },
  {
    name: "update_action_item",
    surface: "monitoring",
    description: "Update an action item's title, description, completion (`is_done`), or approval `status` (`waiting_for_approval`, `approved`, `rejected`). Does not execute stored SQL.",
    readOnly: false,
    destructive: false,
    idempotent: true,
    scope: "console (org API key)",
    params: [
      { name: "action_item_id", type: "string", required: true, desc: "Action item ID (UUID)." },
      { name: "org_id", type: "number", desc: "Organization ID (required with global tokens)." },
      { name: "title", type: "string", desc: "New title." },
      { name: "description", type: "string", desc: "New description." },
      { name: "is_done", type: "boolean", desc: "Mark as done (`true`) or not done (`false`)." },
      { name: "status", type: "waiting_for_approval | approved | rejected", desc: "Approval workflow state." },
      { name: "status_reason", type: "string", desc: "Reason for approval or rejection (applies with `status`)." },
      { name: "debug", type: "boolean", desc: "Enable verbose debug logs." },
    ],
    sampleCall: `{
  "name": "update_action_item",
  "arguments": {
    "action_item_id": "00000000-0000-0000-0000-000000000003",
    "is_done": true
  }
}`,
  },
  {
    name: "list_reports",
    surface: "monitoring",
    description: "List checkup reports stored in PostgresAI Console (metadata: `id`, `project`, `status`, timestamps). Supports `before_date` filtering.",
    readOnly: true,
    destructive: false,
    idempotent: true,
    scope: "console (org API key)",
    params: [
      { name: "org_id", type: "number", desc: "Organization ID (required with global tokens)." },
      { name: "project_id", type: "number", desc: "Filter by numeric project ID." },
      { name: "status", type: "string", desc: "Filter by status (e.g. `completed`)." },
      { name: "limit", type: "number", desc: "Max reports to return (default 20)." },
      { name: "before_date", type: "string", desc: "Filter reports created before date (e.g. `2026-12-01`)." },
      { name: "all", type: "boolean", desc: "Paginate and return all matching reports." },
      { name: "debug", type: "boolean", desc: "Enable verbose debug logs." },
    ],
    sampleCall: `{
  "name": "list_reports",
  "arguments": {
    "limit": 10
  }
}`,
  },
  {
    name: "list_report_files",
    surface: "monitoring",
    description: "List JSON or Markdown files inside a checkup report (metadata only). Pass `report_id` or `check_id`.",
    readOnly: true,
    destructive: false,
    idempotent: true,
    scope: "console (org API key)",
    params: [
      { name: "org_id", type: "number", desc: "Organization ID (required with global tokens)." },
      { name: "report_id", type: "number", desc: "Checkup report ID (optional if `check_id` is supplied)." },
      { name: "type", type: "json | md", desc: "File type (default `json`)." },
      { name: "check_id", type: "string", desc: "Filter by check ID (e.g. `H002`, `F004`)." },
      { name: "debug", type: "boolean", desc: "Enable verbose debug logs." },
    ],
    sampleCall: `{
  "name": "list_report_files",
  "arguments": {
    "report_id": 1234,
    "type": "json"
  }
}`,
  },
  {
    name: "get_report_data",
    surface: "monitoring",
    description: "Fetch the JSON or Markdown content of checkup report files. Pass `report_id` or `check_id`.",
    readOnly: true,
    destructive: false,
    idempotent: true,
    scope: "console (org API key)",
    params: [
      { name: "org_id", type: "number", desc: "Organization ID (required with global tokens)." },
      { name: "report_id", type: "number", desc: "Checkup report ID (optional if `check_id` is supplied)." },
      { name: "type", type: "json | md", desc: "File type (default `json`)." },
      { name: "check_id", type: "string", desc: "Filter by check ID (e.g. `H002`, `F004`)." },
      { name: "debug", type: "boolean", desc: "Enable verbose debug logs." },
    ],
    sampleCall: `{
  "name": "get_report_data",
  "arguments": {
    "report_id": 1234,
    "check_id": "H002"
  }
}`,
  },
  {
    name: "upload_file",
    surface: "monitoring",
    description: "Upload a local file to PostgresAI storage and return the storage URL plus a ready-to-paste markdown link.",
    readOnly: false,
    destructive: false,
    idempotent: false,
    scope: "console (org API key)",
    params: [
      { name: "path", type: "string", required: true, desc: "Local file path to upload (absolute or relative to CWD)." },
      { name: "org_id", type: "number", desc: "Organization ID (required with global tokens)." },
      { name: "debug", type: "boolean", desc: "Enable verbose debug logs." },
    ],
    sampleCall: `{
  "name": "upload_file",
  "arguments": {
    "path": "./plan-evidence.png"
  }
}`,
  },
  {
    name: "download_file",
    surface: "monitoring",
    description:
      "Download a file from PostgresAI storage into the authorized workspace directory (CWD or `PGAI_MCP_ALLOWED_DIRS`). Rejects symlinks and uses exclusive create unless `overwrite: true` (`destructiveHint: true` because it writes to disk).",
    readOnly: false,
    destructive: true,
    idempotent: false,
    scope: "console (org API key)",
    params: [
      { name: "url", type: "string", required: true, desc: "Full storage URL or relative storage path (e.g. `/files/123/foo.png`)." },
      { name: "output_path", type: "string", desc: "Optional local destination inside the authorized workspace directory (default: filename from URL in CWD)." },
      { name: "overwrite", type: "boolean", desc: "Allow overwriting an existing file at `output_path` (default false)." },
      { name: "org_id", type: "number", desc: "Organization ID (required with global tokens)." },
      { name: "debug", type: "boolean", desc: "Enable verbose debug logs." },
    ],
    sampleCall: `{
  "name": "download_file",
  "arguments": {
    "url": "/files/123/report.json",
    "output_path": "./report.json",
    "overwrite": false
  }
}`,
  },
];

const CLIENT_LABELS: Record<Client, string> = {
  "claude-code": "Claude Code",
  cursor: "Cursor",
  codex: "Codex",
  antigravity: "Antigravity",
  opencode: "OpenCode",
};

export function generateClientConfig(client: Client, surface: Surface, transport: Transport): {
  installCmd: string;
  configPath: string;
  configJson: string;
  note?: string;
} {
  if (transport === "http") {
    const endpoint = "https://mcp.example.com/mcp";
    return {
      installCmd: `npx ${V5_CLI_PACKAGE} mcp serve --host 127.0.0.1 --port 8787 --surface dblab --resource-url ${endpoint}`,
      configPath: "Streamable HTTP MCP client config (PGAI_API_KEY bearer token + RFC 9728 metadata)",
      configJson: JSON.stringify(
        {
          mcpServers: {
            postgresai: {
              type: "http",
              url: endpoint,
              headers: {
                Authorization: "Bearer ${PGAI_API_KEY}",
              },
            },
          },
        },
        null,
        2
      ),
    };
  }

  // Show what pgai cli/lib/mcp-install.ts writes: it always registers bare `pgai`.
  const v5 = surface !== "monitoring";
  const installCmd = v5
    ? `npx ${V5_CLI_PACKAGE} mcp install ${client} --surface ${surface}`
    : `npx pgai@rc mcp install ${client}`;
  const args = ["-y", "pgai", "mcp", "start", ...(v5 ? ["--surface", surface] : [])];
  const note = v5
    ? "No `pgai` build on npm has the `--surface` option yet. Until one is published, `mcp install --surface` and the entry it adds both fail."
    : undefined;

  if (client === "claude-code") {
    return {
      installCmd,
      configPath: "CLI command executed by `mcp install claude-code`",
      configJson: `claude mcp add -s user postgresai -- npx ${args.join(" ")}`,
      note,
    };
  }
  if (client === "codex") {
    return {
      installCmd,
      configPath: "CLI command executed by `mcp install codex`",
      configJson: `codex mcp add postgresai -- npx ${args.join(" ")}`,
      note,
    };
  }
  if (client === "opencode") {
    return {
      installCmd,
      configPath: "~/.config/opencode/opencode.json (uses `environment`, not `env`)",
      configJson: JSON.stringify(
        {
          $schema: "https://opencode.ai/config.json",
          mcp: {
            postgresai: {
              type: "local",
              command: ["npx", ...args],
              enabled: true,
            },
          },
        },
        null,
        2
      ),
      note,
    };
  }
  const configPath = client === "cursor" ? "~/.cursor/mcp.json" : "~/.gemini/config/mcp_config.json";
  return {
    installCmd,
    configPath,
    configJson: JSON.stringify(
      {
        mcpServers: {
          postgresai: {
            command: "npx",
            args,
          },
        },
      },
      null,
      2
    ),
    note,
  };
}

function ChevronIcon({ open }: { open: boolean }) {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 16 16"
      fill="none"
      aria-hidden="true"
      className={`${styles.chevronSvg} ${open ? styles.chevronSvgOpen : ""}`}
    >
      <path
        d="M4.25 6.25L8 10L11.75 6.25"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function ToolCard({ tool }: { tool: McpToolItem }) {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(tool.sampleCall);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // Clipboard unavailable
    }
  };

  return (
    <div className={styles.toolCard}>
      <button
        type="button"
        className={styles.toolHeader}
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
      >
        <code className={styles.toolName}>{tool.name}</code>
        <div className={styles.badges}>
          <span className={styles.badgeNeutral}>{tool.surface}</span>
          {tool.readOnly ? (
            <span className={styles.badgeSafe}>readOnly</span>
          ) : tool.destructive ? (
            <span className={styles.badgeDanger}>destructive</span>
          ) : (
            <span className={styles.badgeWarn}>write</span>
          )}
          {tool.idempotent && <span className={styles.badgeNeutral}>idempotent</span>}
          <ChevronIcon open={open} />
        </div>
      </button>

      {open && (
        <div className={styles.toolBody}>
          <p className={styles.toolDesc}>{renderInlineCode(tool.description)}</p>
          <div className={styles.badges}>
            <span className={styles.badgeNeutral}>scope: {tool.scope}</span>
            {tool.hostedNote && <span className={styles.badgeNeutral}>{renderInlineCode(tool.hostedNote)}</span>}
          </div>

          <div className={styles.tableWrap}>
            <table className={styles.schemaTable}>
              <thead>
                <tr>
                  <th>Argument</th>
                  <th>Type</th>
                  <th>Description</th>
                </tr>
              </thead>
              <tbody>
                {tool.params.map((p) => (
                  <tr key={p.name}>
                    <td>
                      <code>{p.name}</code>
                      {p.required && <span className={styles.reqMark}>*</span>}
                    </td>
                    <td>
                      <code className={styles.typeCode}>{p.type}</code>
                    </td>
                    <td>{renderInlineCode(p.desc)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className={styles.codeBlock}>
            <div className={styles.codeHeader}>
              <span>Sample MCP tools/call payload</span>
              <button type="button" className={styles.copyBtn} onClick={handleCopy}>
                {copied ? "Copied" : "Copy"}
              </button>
            </div>
            <pre className={styles.codePre}>{tool.sampleCall}</pre>
          </div>
        </div>
      )}
    </div>
  );
}

export function McpReference(): JSX.Element {
  const [surface, setSurface] = useState<Surface>("all");
  const [safetyFilter, setSafetyFilter] = useState<SafetyFilter>("all");
  const [client, setClient] = useState<Client>("claude-code");
  const [transport, setTransport] = useState<Transport>("stdio");
  const [search, setSearch] = useState("");
  const [copiedCmd, setCopiedCmd] = useState(false);
  const [copiedCfg, setCopiedCfg] = useState(false);

  const generated = useMemo(
    () => generateClientConfig(client, surface, transport),
    [client, surface, transport]
  );

  const visibleTools = useMemo(() => {
    const q = search.trim().toLowerCase();
    return TOOLS.filter((t) => {
      if (surface === "dblab" && t.surface !== "dblab") return false;
      if (surface === "monitoring" && t.surface !== "monitoring") return false;
      if (safetyFilter === "readonly" && !t.readOnly) return false;
      if (safetyFilter === "write" && t.readOnly) return false;
      if (!q) return true;
      return (
        t.name.toLowerCase().includes(q) ||
        t.description.toLowerCase().includes(q) ||
        t.scope.toLowerCase().includes(q) ||
        t.params.some((p) => p.name.toLowerCase().includes(q) || p.desc.toLowerCase().includes(q))
      );
    });
  }, [surface, safetyFilter, search]);

  const copyText = async (text: string, which: "cmd" | "cfg") => {
    try {
      await navigator.clipboard.writeText(text);
      if (which === "cmd") {
        setCopiedCmd(true);
        setTimeout(() => setCopiedCmd(false), 1500);
      } else {
        setCopiedCfg(true);
        setTimeout(() => setCopiedCfg(false), 1500);
      }
    } catch {
      // Clipboard unavailable
    }
  };

  return (
    <div className={styles.root}>
      <div className={styles.panel}>
        <h4 className={styles.panelTitle}>Client configuration generator</h4>
        <p className={styles.panelSub}>
          Choose your AI coding tool, tool surface, and transport. For local direct-engine mode without PostgresAI
          Cloud, set <code>DBLAB_ENGINE_URL</code> and <code>DBLAB_TOKEN</code> in your environment.
        </p>

        <div className={styles.row}>
          <span className={styles.rowLabel}>Client</span>
          {(Object.keys(CLIENT_LABELS) as Client[]).map((c) => (
            <button
              key={c}
              type="button"
              className={`${styles.pill} ${client === c ? styles.pillActive : ""}`}
              onClick={() => setClient(c)}
            >
              {CLIENT_LABELS[c]}
            </button>
          ))}
        </div>

        <div className={styles.row}>
          <span className={styles.rowLabel}>Surface</span>
          {(
            [
              ["all", "all (35 tools)"],
              ["dblab", "dblab (18 DBLab + Joe tools)"],
              ["monitoring", "monitoring / pgai (17 Console tools)"],
            ] as Array<[Surface, string]>
          ).map(([s, label]) => (
            <button
              key={s}
              type="button"
              className={`${styles.pill} ${surface === s ? styles.pillActive : ""}`}
              onClick={() => setSurface(s)}
            >
              {label}
            </button>
          ))}
        </div>

        <div className={styles.row}>
          <span className={styles.rowLabel}>Transport</span>
          <button
            type="button"
            className={`${styles.pill} ${transport === "stdio" ? styles.pillActive : ""}`}
            onClick={() => setTransport("stdio")}
          >
            Local stdio (mcp start)
          </button>
          <button
            type="button"
            className={`${styles.pill} ${transport === "http" ? styles.pillActive : ""}`}
            onClick={() => setTransport("http")}
          >
            Hosted Streamable HTTP (mcp serve)
          </button>
        </div>

        <div className={styles.codeBlock}>
          <div className={styles.codeHeader}>
            <span>{transport === "stdio" ? "One-line CLI install" : "Start Streamable HTTP server"}</span>
            <button
              type="button"
              className={styles.copyBtn}
              onClick={() => copyText(generated.installCmd, "cmd")}
            >
              {copiedCmd ? "Copied" : "Copy"}
            </button>
          </div>
          <pre className={styles.codePre}>{generated.installCmd}</pre>
        </div>

        <div className={styles.codeBlock}>
          <div className={styles.codeHeader}>
            <span>{renderInlineCode(generated.configPath)}</span>
            <button
              type="button"
              className={styles.copyBtn}
              onClick={() => copyText(generated.configJson, "cfg")}
            >
              {copiedCfg ? "Copied" : "Copy"}
            </button>
          </div>
          <pre className={styles.codePre}>{generated.configJson}</pre>
        </div>
        {generated.note && (
          <p className={styles.panelNote}>
            {renderInlineCode(generated.note)}
          </p>
        )}
      </div>

      <div className={styles.searchBar}>
        <input
          type="search"
          className={styles.searchInput}
          placeholder="Search all 35 MCP tools, arguments, or scopes (e.g. verify, savepoint, mon_sql, joe_optimize, dblab:read)..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <div className={styles.safetyPills}>
          {(
            [
              ["all", "All"],
              ["readonly", "Read-only"],
              ["write", "Write / Destructive"],
            ] as Array<[SafetyFilter, string]>
          ).map(([f, label]) => (
            <button
              key={f}
              type="button"
              className={`${styles.pill} ${safetyFilter === f ? styles.pillActive : ""}`}
              onClick={() => setSafetyFilter(f)}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className={styles.listMeta}>
        <span>
          Showing <strong>{visibleTools.length}</strong> of {TOOLS.length} tools
        </span>
        {(search || surface !== "all" || safetyFilter !== "all") && (
          <button
            type="button"
            className={styles.copyBtn}
            onClick={() => {
              setSearch("");
              setSurface("all");
              setSafetyFilter("all");
            }}
          >
            Reset filters
          </button>
        )}
      </div>

      <div className={styles.toolList}>
        {visibleTools.map((tool) => (
          <ToolCard key={tool.name} tool={tool} />
        ))}
        {visibleTools.length === 0 && <div className={styles.panel}>No MCP tools match your filter.</div>}
      </div>
    </div>
  );
}

export default McpReference;
