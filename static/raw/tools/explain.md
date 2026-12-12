# Agentic Postgres EXPLAIN (ANALYZE, BUFFERS) Analyzer (pgprism)

URL: https://postgres.ai/tools/explain
Engine: Apache-2.0 `pgprism` (https://github.com/NikolayS/pgprism)
Execution: 100% browser-local on web, or locally via CLI and MCP (no plan upload). Zero login required for local analysis.

## Run the exact same engine locally in CLI (no plan upload)

Analyze a saved JSON or text plan file and print a compact Markdown report for AI agents:

```bash
npx pgai@latest plan analyze plan.json --llm
```

Pipe a query directly from `psql` via stdin (`plan analyze` reads stdin when no file argument is passed):

```bash
psql -XqAt -c "explain (analyze, buffers, settings, format json) select 1" \
  | npx pgai@latest plan analyze --llm
```

### Sample `--llm` output

```markdown
# PostgreSQL execution plan summary
- Execution time: 23.45 ms
- Planning time: 0.603 ms
- CPU* / I/O split: 76% CPU* (17.86 ms) / 24% I/O (5.58 ms)
- Buffers (total): hit 523 MiB, read 6.95 MiB, written 4.04 MiB (98.7% hit)

## Findings (7)
- [HIGH] Row estimate underestimated by 1,579x (`Nested Loop`) -- Expected 38 rows total, got 60k.
- [HIGH] 93.8% rows discarded by filter (`Seq Scan on customers c`) -- Removed 37.5k of 40k rows after reading them.
```

## Connect your coding agent via MCP

Install the PostgresAI MCP server for Claude Code, Cursor, Codex, OpenCode, or Antigravity:

```bash
npx pgai@latest mcp install
```

MCP tools for query optimization:

- `analyze_explain_plan`: local `pgprism` parser and diagnostic engine (no login, no plan upload).
  - Input parameters:
    - `plan` (string, required): PostgreSQL `EXPLAIN` output in JSON or text format (psql framing is stripped automatically).
    - `format` (string, optional): output format (e.g. `llm` Markdown summary or structured JSON diagnostics).
- `joe_explain`: runs `EXPLAIN (ANALYZE, BUFFERS)` on a DBLab thin clone via PostgresAI Console.
  - Requires Console authentication (`npx pgai auth`) and a target `project` or `instance_id`.
  - Runs `EXPLAIN` against the clone; use DBLab clone / session tools or SQL execution in the clone to create candidate indexes before re-running `joe_explain`.

## Install Postgres 17-19 engineering skills

```bash
npx pgai skills
```

Installs Apache-2.0 Postgres engineering skills, including `postgres-query-tuning` and `postgres-testing`, so your coding agent follows verified indexing, lock-safety, and before/after `EXPLAIN (ANALYZE, BUFFERS)` verification steps.

## Safe EXPLAIN capture syntax

Always include `BUFFERS` so work is measured in 8 KiB pages rather than cache-dependent timing alone. JSON format preserves fields across Postgres versions: `WAL` (PG 13+), `Serialization` (PG 17+), and `Index Searches`, fractional `Actual Rows`, and `Disabled` (PG 18+).

```sql
-- Read-only query
explain (analyze, buffers, settings, format json)
select o.id, o.total_cents
from public.orders o
where o.status = 'paid'
  and o.channel = 'api'
order by o.created_at desc
limit 50;
```

### Warning for write queries (`INSERT`, `UPDATE`, `DELETE`)

Run write queries on a DBLab thin clone (`npx pgai dblab clone create ...`) or an isolated staging database. Do not assume `BEGIN; EXPLAIN (ANALYZE, BUFFERS) ...; ROLLBACK;` is side-effect-free on production: it still acquires row and table locks, writes WAL, advances sequences, creates dead tuples, and can fire triggers.

## 12 automatic pgprism diagnostics

| Code | Trigger condition | Starting fix |
|---|---|---|
| `row-misestimate` | Estimated vs actual rows off by 10x or more | Run `ANALYZE`, add `CREATE STATISTICS`, or simplify predicates |
| `disk-spill` | Sort, Hash, HashAggregate, Tuplestore, or temp buffers hit disk | Reduce input rows earlier or raise session `work_mem` |
| `lossy-bitmap` | Bitmap Heap Scan reports lossy pages | Increase `work_mem` or tighten the index predicate |
| `filter-discard` | Filter, join filter, or recheck removes 80%+ of read rows (1,000+ rows) | Add a composite or partial index covering the filter |
| `heap-fetches` | Index Only Scan fetches heap tuples (100+ fetches or 25%+ of rows) | Run `VACUUM` and tune autovacuum for visibility map health |
| `shared-reads` | Node reads 128+ shared blocks or spends 5+ ms on I/O | Cut pages scanned before tuning storage or cache |
| `worker-shortfall` | Fewer parallel workers launched than planned | Check `max_parallel_workers` and `max_worker_processes` |
| `memoize-pressure` | Memoize hit rate below 50%, or evictions/overflows recorded | Check join key skew and `hash_mem_multiplier * work_mem` |
| `high-loops` | 1,000+ loops consuming 15%+ of self time | Fix outer row misestimates or replace Nested Loop with Hash Join / better index |
| `no-buffers` | `EXPLAIN ANALYZE` ran without `BUFFERS` | Re-run with `EXPLAIN (ANALYZE, BUFFERS)` |
| `jit-overhead` | JIT compilation takes 20%+ of execution time (at least 5 ms) | Test higher `jit_above_cost` or `jit = off` for short OLTP queries |
| `disabled-node` | PG 18+ node executed with `Disabled = true` | Check `enable_*` settings or why no enabled plan path existed |

## Related PostgresAI resources

- Interactive analyzer: https://postgres.ai/tools/explain
- DBLab Engine thin clones: https://postgres.ai/products/dblab_engine
- PostgresAI Console (DBLab & SQL optimization history): https://console.postgres.ai/addorg
- Postgres 17-19 agent skills: https://postgres.ai/skills
- MCP install guide: https://postgres.ai/docs/postgresai-howtos/how-to-install-mcp
- Supabase monitoring: https://postgres.ai/supabase
- Pricing: https://postgres.ai/pricing
- Why EXPLAIN (ANALYZE, BUFFERS) matters: https://postgres.ai/blog/20220106-explain-analyze-needs-buffers-to-improve-the-postgres-query-optimization-process
