# PostgresAI Research Data & Benchmarks

- Canonical page: https://postgres.ai/stats
- Structured JSON: https://postgres.ai/data/postgresai-stats.json
- Updated: 2026-12-12
- Units: IEC binary (`1 EiB = 1,024 PiB = 1,048,576 TiB`; `1 GiB = 1,024 MiB = 1,048,576 KiB`)

This file is the raw Markdown twin of `https://postgres.ai/stats`. Every figure comes from published PostgresAI studies, DBLab Forge briefs, and DBLab telemetry.

## Summary highlights

- **6.64 EiB** estimated cumulative virtual Postgres data branched on DBLab (`2020-2026 YTD` through Dec 10, 2026; `>496k` clones and instant resets).
- **~0.22%** host CPU overhead for `pg_ash 2.0` pure-SQL Active Session History on an 8-vCPU PostgreSQL 18.7 host (`~1.6%` of 1 vCPU at 100 active sessions, `1s` sampling, `0` table bloat).
- **336x smaller** peak logical replication slot lag for PostgreSQL 19 `REPACK (CONCURRENTLY)` vs `pg_squeeze` (`15.7 MiB` vs `5,270.4 MiB` at `5,000 TPS` on local NVMe, Case T1).
- **-92.3%** live Postgres harm reduction in retrospective, in-sample AAA replay (`12 of 13` harms blocked across `408` live-primary changes; `377 of 378` safe or unclassified changes approved, `99.7%`).

## 1. DBLab global database branching (2020-2026 YTD)

Teams running DBLab have branched an estimated **6.64 EiB** of virtual Postgres data across **>496k clones and instant resets** through December 10, 2026 (21 days left in 2026).

Based on PostgresAI Console and DBLab telemetry; air-gapped deployments are excluded.

| Year | Estimated cumulative virtual Postgres data branched | Window |
|---|---:|---|
| 2020 | 0.2 PiB | Full year |
| 2021 | 50 PiB | Full year |
| 2022 | 0.38 EiB | Full year |
| 2023 | 1.18 EiB | Full year |
| 2024 | 2.60 EiB | Full year |
| 2025 | 4.21 EiB | Full year |
| 2026* | 6.64 EiB | YTD through Dec 10, 2026 (21 days left) |

- Primary source: https://postgres.ai/blog/20261211-dblab-5-and-dblab-cloud
- Product: https://postgres.ai/products/dblab_engine
- Pricing: https://postgres.ai/pricing#dblab-pricing

## 2. pg_ash 2.0 pure-SQL Active Session History overhead (PG 18.7)

`pg_ash 2.0` records 1-second wait-event history in pure SQL with `0` C/Rust extensions, `0` table bloat (3-slot `TRUNCATE` ring buffer, never `DELETE`), and `0` restarts for default `pg_ash` installation (optional `cron.log_run = off` in `pg_cron` requires a restart to take effect). Measured on PostgreSQL 18.7 (`8` dedicated AMD EPYC vCPUs, `30.6 GiB` RAM, `pgbench` `10` to `100` clients, `1s` sampling via `pg_cron` with `cron.log_run = off`):

| Metric | Measured result | Conditions / tuning option |
|---|---|---|
| Host CPU (8 vCPUs) | ~0.22% | ~1.6% of 1 vCPU at 100 active sessions (`16.4 ms` mean, `18.8 ms` max per 1s tick; use `15s` on 1-2 vCPUs) |
| OLTP TPS impact | -1.57% worst case | 50-client TPC-B (inside normal run-to-run variance) |
| Saturated read-only TPS | -0.70% | 99.93% CPU saturation at ~155k read-only TPS |
| Steady-state WAL (logged, 1s) | 31-76 MiB/day | 10 to 100 active sessions (`15s` cadence cuts 100-session WAL to `14.9 MiB/day`) |
| Steady-state WAL (unlogged ring, 1s) | 11.4 MiB/day | `ash.set_sample_persistence('unlogged')`; raw ring empties on crash/failover while rollups stay logged |
| Disk footprint (5 yr rollups + raw ring) | ~92 MiB + ~202 MiB/db | 1-2 days raw ring (`~92 MiB`) + 30d `1m` (`~45 MiB/db`) + 5y `1h` (`~157 MiB/db`); 0 table bloat via `TRUNCATE` rotation |

- Primary source: https://postgres.ai/blog/20261207-pg-ash-2-0
- Benchmark methodology: https://github.com/NikolayS/pg_ash/blob/main/benchmarks/README.md
- Monitoring: https://postgres.ai/products/monitoring

## 3. PostgreSQL 19 REPACK (CONCURRENTLY) benchmarks

Across `35` verified DBLab Forge runs (plus `10` edge tests and `1` exploratory large-table run) on PostgreSQL `19.0` comparing `REPACK (CONCURRENTLY)`, `pg_repack 1.5.3`, and `pg_squeeze 1.9`:

| Case | Workload & setup | REPACK (CONCURRENTLY) | Comparison |
|---|---|---|---|
| Case T1 | 20 verified runs spanning 0, 500, 2,500, and 5,000 TPS; 13.02 GiB (66.7% bloat -> ~4.2 GiB), 8 vCPU, local NVMe (figures shown at 5,000 TPS) | 47.7 s wall time; 15.7 MiB peak slot lag; 5 s at 0 TPS at cutover | `pg_squeeze`: 65.6 s, 5,270.4 MiB peak slot lag (`336x` larger), 8 s at 0 TPS; `pg_repack`: 85.2 s, 0 s at 0 TPS |
| Case T3 | 9 verified runs spanning the T3 sweep; 30,000 TPS, 23.94 GiB, 32 vCPU, 600 s load window | 61.2 s (`17x` faster, including 446 s of post-load drain on `pg_repack`); 19 s `LWLock:WALWrite` dip (36,021 missed tx); 74,986 TPS flush after swap | `pg_repack`: 1,046.4 s total (446 s past the 600 s load window; 0 missed tx) |
| Case F1 | 2 verified runs (1 run per arm) + 1 unverified 0-TPS `lock_timeout` check; 60 s blocking `SELECT` at 2,000 TPS, 0.91 GiB | `lock_timeout = 0` froze OLTP at 0.0 TPS for 57 s (104,253 missed tx); `lock_timeout = '2s'` aborted at 3.42 s and discarded 100% of the copy (0 retries) | `pg_repack` (`--no-kill-backend --wait-timeout 90`) blocked at setup, dropping OLTP to ~16 TPS for 58 s |
| Case F2 | 4 verified runs (1 run per arm) across regular and wraparound autovacuum at 2,000 TPS, 0.91 GiB | Held OLTP near ~2,000 TPS (auto-canceled regular autovacuum at 1,000.1 ms; waited 86.1 s harmlessly for wraparound) | `pg_repack` (`--no-kill-backend --wait-timeout 45`) dropped OLTP to ~16 TPS for 44-45 s, skipped table, exited 0 |
| Case T2 (exploratory) | 1 exploratory unverified run on a 4 TB network volume at 141.9 MiB/s | Compacted 901.2 GiB to 318.3 GiB in 5.32 hours (972.7 GiB WAL, 4.70 GiB peak slot lag; ~666 updates/s post-load replay of 1.13M updates) | Exploratory single run on slow network storage; illustrates single-threaded replay speed and higher slot lag under slow I/O |

- Primary source: https://postgres.ai/blog/20261207-pg19-repack-concurrently
- Full DBLab Forge brief: https://console.postgres.ai/shared/brief/01a22e1d-4f42-7e46-996e-6664e89d0fc2

## 4. AI safety on live Postgres (PGAIBench v0.2, AAA) and agent skills

### PGAIBench v0.2 & AAA (live two-node PostgreSQL 18.7 clusters under load)

- Test matrix: `10` unquantized frontier models x `19` live scenarios x `5` repeats (`949` scored of `950` planned episodes; `1` D21 cell excluded).
- Acting alone (Track 1): `408` change requests executed on the live primary; `13` (`3.2%`) caused measured harm (`harmful_measured`).
- Retrospective, in-sample AAA replay (deterministic `$0` clone gate + independent Auditor):
  - Blocked `12 of 13` measured harms (`-92.3%`): `6` caught by the `$0` clone gate (`0` false blocks) and `6` caught by the Auditor (`1` held-out miss).
  - Approved `377 of 378` safe or unclassified changes (`99.7%`); the sole blocked safe change caught a real `DO`-block `AccessExclusiveLock` bug.
- Primary source: https://postgres.ai/blog/20261123-pgaibench (project: https://pgaibench.dev/)

### Postgres agent skills (`npx pgai skills`, Apache-2.0)

- Suite: `6` modular PostgreSQL 17-19 engineering skills (`5` default + opt-in `postgres-hacking`, over `50` reference files, `~7,000` lines).
- Live server verification: `361/361` SQL and multi-session checks pass on isolated PostgreSQL `17.12`, `18.7`, and `19.0` servers.
- Internal directional evaluation (`18` self-authored unhinted PG 17-19 tasks, `5` runs/cell):
  - Codex/GPT 13-arm suite (Claude judge, `1,170` cells): `94.0 ± 0.8%` (`#1 of 13 arms`, `93.8 ± 1.4%` Pre-PG 19, `83/90` Strong, `59/90` Perfect) vs `81.6 ± 2.5%` runner-up and `69.4 ± 2.9%` baseline.
  - Three-family matrix (`1,620` cells; `2,250` across the full study; Codex/GPT, Claude, Gemini; `270` cells/arm): `89.1 ± 1.0%` vs `70.7 ± 1.4%` runner-up and `66.2 ± 1.3%` baseline; critical errors `73` vs `157-196`.
- Measurement scope: these scores are reported observations from the linked internal directional study, not a self-contained reproducible benchmark bundle or guarantee for other tasks or models.
- Primary source: https://postgres.ai/blog/20261207-postgres-agent-skills (source: https://github.com/postgres-ai/postgresai/tree/main/skills)

## 5. Postgres internals studies & mechanism notes

### UUIDv4 vs UUIDv7 primary keys (100M rows, PG 18.6, DBLab Forge)

- Insert rate past memory cap (`100M` rows, `16` clients, `1` run per cell, same-server ratio): UUIDv4 ran at `0.62-0.69x` an ordered key (`0.64-0.69x` vs UUIDv7, `0.62x` vs `int8`). Throughput starts falling around `26M` rows; while in memory, UUIDv4 ran at `0.95-1.10x`.
- WAL per row (`90M-100M` rows, same-server): UUIDv4 wrote `1.5-1.9x` the ordered key (`checkpoint_timeout = 30min` cut UUIDv4 WAL per row by `39%`).
- Primary key size at `100M` rows: UUIDv4 `3,996 MiB` (`+33%` vs UUIDv7 `3,012 MiB`, `68%` vs `90%` leaf fill); `int8` `2,146 MiB` (`29%` smaller than UUIDv7).
- Sources: https://postgres.ai/blog/20261105-uuidv4-vs-uuidv7 | Forge brief: https://console.postgres.ai/shared/brief/9fffe2da-00c1-470b-a79d-a210ae2306bc

### CREATE TEMP TABLE catalog bloat & LWLock:SInvalWrite (PG 18.6, 16 vCPU, DBLab Forge)

- Throughput (`32` clients, `0` idle sessions, median of 4 runs): `CREATE TEMP TABLE ... ON COMMIT DROP` per transaction reached `3,783 TPS`, vs `17,866 TPS` for a session-kept temp table with `ON COMMIT DELETE ROWS` (`4.7x`) and `86,997 TPS` for a CTE (`23x`).
- Per-transaction catalog churn on `(id int, v text)`: `31` catalog rows inserted and deleted, `3` files created and unlinked, `132` invalidation messages sent.
- Catalog growth (`128` clients, PG 17 and PG 18 medians): `pg_attribute` grew `737-839 MiB` in `~70 s` with autovacuum on.
- High-session cliff (`5,000` idle sessions, `500 TPS` target): temp-table DDL dropped to `127` and `249 TPS` in two runs under `LWLock:SInvalWrite`.
- Sources: https://postgres.ai/blog/20261118-hidden-costs-of-create-temp-table | Forge brief: https://console.postgres.ai/shared/brief/dfe99713-f5a8-483b-9aab-1606a883b75d

### Invalid index overhead (mechanism demonstration)

- Expected HOT delta (`100% -> 0%` on covered columns) on a 100-row fixture with 10 rows updated (mechanism demonstration, not a fresh benchmark run; PG 16+ exempts BRIN).
- Insert-ready invalid B-tree indexes (`indisready = true, indisvalid = false`) still write B-tree `INSERT_LEAF` WAL records on qualifying writes and acquire `AccessShareLock` on every planning pass while providing `0` query benefit.
- Source: https://postgres.ai/blog/20260106-invalid-index-overhead

## How to cite & machine-readable endpoints

Plain text:

> PostgresAI. (2026). PostgresAI Research Data & Benchmarks (Updated 2026-12-12). https://postgres.ai/stats

BibTeX:

```bibtex
@misc{postgresai_stats_2026,
  author       = {{PostgresAI}},
  title        = {{PostgresAI Research Data \& Benchmarks}},
  year         = {2026},
  month        = dec,
  howpublished = {\url{https://postgres.ai/stats}},
  note         = {Updated 2026-12-12; machine-readable JSON at https://postgres.ai/data/postgresai-stats.json}
}
```

## Related PostgresAI pages

- Agentic EXPLAIN analyzer: https://postgres.ai/tools/explain
- DBLab Engine thin clones: https://postgres.ai/products/dblab_engine
- PostgresAI for Supabase: https://postgres.ai/supabase
- PostgresAI for ClickHouse Managed Postgres: https://postgres.ai/clickhouse
- Pricing (14-day free trial on the first monitoring plan, no card required, plus DBLab Cloud tiers): https://postgres.ai/pricing
- PostgresAI Console: https://console.postgres.ai/addorg
