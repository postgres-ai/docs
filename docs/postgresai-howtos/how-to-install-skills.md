---
title: "Install Postgres agent skills"
sidebar_label: "Install Postgres agent skills"
description: "Install, inspect, update, and cleanly uninstall open-source Apache-2.0 PostgreSQL 17, 18, and 19 agent skills across Claude Code, Codex, Cursor, OpenCode, and Antigravity."
keywords:
  - "postgres agent skills"
  - "postgresql skills"
  - "pgai skills"
  - "claude code"
  - "codex"
  - "cursor"
  - "opencode"
  - "antigravity"
---

# Install Postgres agent skills

PostgresAI ships six vendor-agnostic Apache-2.0 PostgreSQL agent skills for PostgreSQL 17, 18, and 19 alongside a scoped `postgresai` platform skill for monitoring and checkups. Every skill installs offline from the `pgai` CLI package with no account, login, or network fetch required, and every version-tagged SQL block is verified against live PostgreSQL 17, 18, and 19 servers.

## Quick install

Run one command to install the five default PostgreSQL skills plus the scoped `postgresai` skill for every supported coding agent detected on your machine:

```bash
npx pgai skills
```

If you already installed the CLI globally (`npm install -g postgresai` or `brew install postgresai`), run `pgai skills` instead of `npx pgai skills`. By default, the installer writes to your home-directory agent paths so every repository on your machine can use the skills right away.

Use these flags to customize what gets installed and where it lands:

```bash
# Include the opt-in PostgreSQL C core development skill
npx pgai skills --include-hacking

# Install into the current repository instead of your home directory
npx pgai skills --project

# Target specific agents (comma-separated, repeatable, or "all")
npx pgai skills --agent claude,codex,cursor,opencode,agy,universal

# Install a single skill (or comma-separated list)
npx pgai skills --skill postgres-migrations,postgres-query-tuning
```

If you prefer [skills.sh](https://skills.sh) for interactive selection and lockfile tracking, or want to pick only the standalone PostgreSQL skills without the `postgresai` platform skill, install directly from GitHub:

```bash
npx skills add postgres-ai/postgresai
```

In Claude Code, you can also install the standalone PostgreSQL skills through the native plugin marketplace (zero platform skill included):

```bash
claude plugin marketplace add postgres-ai/postgresai
claude plugin install postgres-skills@postgresai
```

To include PostgresAI monitoring and checkup tooling alongside the PostgreSQL skills via Claude Code plugins, install `pgai@postgresai` instead.

## Included skills

The full source lives under Apache-2.0 in [postgres-ai/postgresai/skills](https://github.com/postgres-ai/postgresai/tree/main/skills). Each skill opens with a compact `SKILL.md` router and a `Never generate` blocklist, then loads deeper reference files on demand so your coding agent keeps its context window clean.

| Skill | Default | Scope (PostgreSQL 17, 18, and 19) |
|---|---|---|
| [`postgres-migrations`](https://github.com/postgres-ai/postgresai/tree/main/skills/postgres-migrations) | Yes | Zero-downtime DDL, lock matrices, `lock_timeout` retries, `NOT NULL NOT VALID`, `ADD COLUMN` + `ANALYZE`, FK deadlocks, `int4` to `int8` swaps, batched backfills, logical upgrades |
| [`postgres-query-tuning`](https://github.com/postgres-ai/postgresai/tree/main/skills/postgres-query-tuning) | Yes | Buffer-first `EXPLAIN (ANALYZE, BUFFERS)`, `pg_stat_statements` triage, composite/GIN/BRIN/GiST indexes, `OR` + `LIMIT` traps, prepared-statement plan cliffs, AIO, `ON CONFLICT DO SELECT` |
| [`postgres-operations`](https://github.com/postgres-ai/postgresai/tree/main/skills/postgres-operations) | Yes | Autovacuum tuning, `pg_repack` and PG 19 `REPACK (CONCURRENTLY)`, `xmin` and wraparound blockers, PG 19 `Buffer:*` waits, PgBouncer, WAL and checkpoints, replication, PITR |
| [`postgres-schema-design`](https://github.com/postgres-ai/postgresai/tree/main/skills/postgres-schema-design) | Yes | `BIGINT` identity vs `uuidv7()`, column alignment, `text` + `CHECK`, JSONB and TOAST, partition lock budgets, 64-subtransaction SLRU limits, index-friendly RLS |
| [`postgres-testing`](https://github.com/postgres-ai/postgresai/tree/main/skills/postgres-testing) | Yes | Three-state migration proofs, lock-queue verification, `pg_restore_*_stats()`, cold vs warm cache runs, `pg_stat_statements` diffs, `pgbench`, thin clones |
| [`postgres-hacking`](https://github.com/postgres-ai/postgresai/tree/main/skills/postgres-hacking) | Opt-in (`--include-hacking`) | Meson and Autotools builds with `-Dcassert=true` and sanitizers, regress/isolation/TAP tests, injection points, reproducers, `pgindent`/`cfbot`, `pgsql-hackers` etiquette |
| [`postgresai`](https://github.com/postgres-ai/postgresai/tree/main/skills/postgresai) | Yes | Scoped PostgresAI platform skill that activates only when you ask to onboard, monitor, or run checkups with PostgresAI (`postgres.ai` or `pgai`) |

## Supported agents and paths

Without `--agent`, `pgai skills` inspects your home directory and `PATH` for installed tools and writes to each detected agent's skills directory. If no supported agent is detected yet, the installer falls back to `claude` and `universal` so both Claude Code and tools reading `.agents/skills` pick up the skills immediately.

| Agent | `--agent` value | Global path (default) | Project path (`--project`) |
|---|---|---|---|
| Claude Code | `claude` | `~/.claude/skills/<skill>/` | `.claude/skills/<skill>/` |
| Codex | `codex` | `~/.codex/skills/<skill>/` | `.agents/skills/<skill>/` |
| Cursor | `cursor` | `~/.cursor/skills/<skill>/` | `.cursor/skills/<skill>/` |
| OpenCode | `opencode` | `~/.config/opencode/skills/<skill>/` | `.agents/skills/<skill>/` |
| Antigravity | `agy` (or `antigravity`) | `~/.gemini/config/skills/<skill>/` | `.agents/skills/<skill>/` |
| Shared / universal | `universal` | `~/.agents/skills/<skill>/` | `.agents/skills/<skill>/` |

Pass `--agent all` to target every path in the table at once. When multiple selected agents share the same destination path under `--project`, `pgai skills` deduplicates the write and prints every agent served by that path.

## Inspect and update

Preview every target path and planned action without writing anything to disk:

```bash
npx pgai skills --dry-run
```

Check which skills are installed, missing, modified, or linked across your detected agents (add `--project`, `--agent`, or `--json` as needed):

```bash
npx pgai skills list
```

To update your skills after a new `pgai` release, run `npx pgai skills` again. The installer writes reference files before `SKILL.md` using atomic renames, updates unmodified older bundled files (pruning stale dropped ones), skips files that are already up to date, and preserves user-modified files unless you pass `--force`.

## Uninstall

Remove installed skills cleanly at any time using any of the three equivalent commands:

```bash
npx pgai skills uninstall
npx pgai skills remove
npx pgai skills --uninstall
```

Without `--skill`, uninstall checks all bundled skills (including `postgres-hacking` if installed) across your detected global agent paths. Combine uninstall with `--project`, `--dry-run`, `--agent`, or `--skill` to preview or scope removal:

```bash
# Preview what would be removed without deleting anything
npx pgai skills uninstall --dry-run

# Remove skills from the current project directory
npx pgai skills uninstall --project

# Remove one skill from a single agent
npx pgai skills uninstall --skill postgres-hacking --agent claude
```

Removal is designed to stay strictly inside bundled skill files and never destroy your own work:

- **User-modified files are preserved.** Before deleting any bundled file, the CLI compares its contents byte-for-byte against the bundled version and refuses to remove files you edited locally, printing the exact path so you decide whether to delete your changes manually.
- **Unrelated files are preserved.** The uninstaller never runs a recursive directory delete; it removes only known bundled files (and stale installer temp files) and refuses to delete directories that contain extra non-bundled files, removing skill directories only after they become empty.
- **Symlinks are never followed.** Every path component below your home or project root is checked with `lstat`, so symlinked skill directories or files are never traversed, modified, or unlinked by `pgai skills`.

## Next steps

- [Postgres agent skills: free guardrails for coding agents](/blog/20261207-postgres-agent-skills) for production traps, benchmark methodology, and 13-arm results
- [How to install MCP for AI coding tools](/docs/postgresai-howtos/how-to-install-mcp) to pair skills with live PostgresAI MCP telemetry
- [PostgresAI CLI](/docs/postgresai-howtos/postgresai-cli) for authentication, checkups, and issue workflows
