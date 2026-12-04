---
title: Metrics reference
sidebar_label: Overview
sidebar_position: 1
---

# Metrics reference

Reference documentation for all metrics collected by PostgresAI monitoring.

For Monitoring v4, use [`npx pgai mon sql`](/docs/monitoring/sql-reference) to query collected metrics and telemetry with SQL. The SQL reference covers the v4 views, metric dictionary, and diagnostic queries; the Prometheus names below describe the v3 stack.

## Metric sources

PostgresAI monitoring collects metrics from multiple PostgreSQL sources:

| pgwatch metric group | Underlying view(s) | Dashboard usage |
|----------------------|--------------------|-----------------|
| `pg_stat_statements` | `pg_stat_statements` | 02, 03 |
| `pg_stat_activity` / `wait_events` | `pg_stat_activity` | 01, 04 |
| `table_stats` / `pg_stat_all_tables` | `pg_stat_all_tables` | 07, 08, 09 |
| `pg_stat_all_indexes` / `pg_statio_all_indexes` | `pg_stat_all_indexes`, `pg_statio_all_indexes` | 10, 11 |
| `pg_stat_replication` / `replication` | `pg_stat_replication` | 06 |
| `bgwriter` / `checkpointer` | `pg_stat_bgwriter`, `pg_stat_checkpointer` (PG 17+) | 01 |
| `db_stats` | `pg_stat_database` | 01 |
| `pg_stat_io` | `pg_stat_io` (PG 16+, native bytes in PG 18+) | 14 |
| `pg_stat_slru` / `multixact_size` | `pg_stat_slru`, `pg_get_multixact_stats()` (PG 19) | 12 |
| `lock_waits` / `xmin_horizon` | `pg_locks`, `pg_stat_activity`, `pg_replication_slots` | 07, 13 |
| `pg_table_bloat` / `pg_btree_bloat` | Catalog & `pg_stats` estimators (with tail totals) | 08, 10 |
| `host_*` (managed clouds) | CloudWatch/EM/PI (RDS/Aurora), `node_exporter` (Supabase), ClickHouse Cloud Prometheus | 01, 99 |

## Version-aware PostgreSQL 14–19 coverage {#pg-version-coverage}

PostgresAI monitoring defines **57 metric groups** in release `0.18.0` (**50 collected by default** in the `full` preset), including **9 groups with version-specific SQL across PG 14–19** (13 groups with multi-version SQL overall) so newer PostgreSQL views are picked up automatically without breaking older versions:

| PostgreSQL version | Version-aware views & columns collected |
|---|---|
| **PG 14+** | `pg_stat_activity.query_id` join on `wait_events`; `lock_waits` with `blocker_pid`, `blocker_query_id`, and blocker transaction age; `pg_stat_database` session stats (`session_time`, `active_time`, `idle_in_transaction_time`, abandoned/fatal/killed sessions); `pg_stat_slru`; `xmin_horizon` & `xmin_horizon_blockers`; table/B-tree bloat estimates with tail totals; `pg_wal` directory size |
| **PG 16+** | `pg_stat_io` I/O counts, timings, and bytes by `backend_type`; `table_stats` partitioned root-table rollups and scan timestamps |
| **PG 17+** | `pg_stat_checkpointer` split (`num_timed`, `num_requested`, restartpoints, write/sync times, buffers); `pg_stat_statements` `shared_blk_read_time` / `shared_blk_write_time` split; `pg_stat_progress_vacuum` updated dead-tuple byte columns |
| **PG 18+** | `pg_stat_io` native `read_bytes` / `write_bytes` / `extend_bytes` columns (replacing PG 16–17 `op_bytes` multiplication) |
| **PG 19** | Native `pg_catalog.pg_get_multixact_stats()` for MultiXact SLRU tracking (tested through RC1; 19.0 GA validation in progress) |

## Metric naming convention

pgwatch exports each series as:

```
pgwatch_{metric-group}_{column}
```

Examples (these are the names you query in VictoriaMetrics/Grafana):
- `pgwatch_pg_stat_statements_calls` — query calls (no `_total` suffix)
- `pgwatch_pg_stat_activity_count` — session count
- `pgwatch_pg_stat_all_tables_seq_tup_read` — tuples read by sequential scans
- `pgwatch_db_stats_xact_commit` — transactions committed

There is no `pg_{source}_{metric_name}` naming in this stack; all series carry the `pgwatch_`
prefix and use the column name (not a `_total`/`_seconds` suffix convention).

## Collection intervals

Intervals are set per metric group in `config/pgwatch-prometheus/metrics.yml` (the `full` preset).
Representative defaults:

| Metric group | Default interval |
|--------------|------------------|
| `pg_stat_activity`, `wait_events` | 15s |
| `pg_stat_statements` | 30s |
| `table_stats`, `pg_stat_all_tables`, `pg_stat_all_indexes` | 30s |
| `db_stats`, `bgwriter`, `replication` | 30s |
| `settings` | 300s |
| Bloat groups (`pg_table_bloat`, `pg_btree_bloat`) | 7200s |

## Metric categories

### [pg_stat_statements metrics](/docs/monitoring/metrics/pg-stat-statements)

Query performance metrics including:
- Execution counts and timing
- Row counts
- Buffer usage
- Planning time

### [Wait event metrics](/docs/monitoring/metrics/wait-events)

Active session history data:
- Wait event types and categories
- Session state distribution
- Lock wait analysis

### [Table metrics](/docs/monitoring/metrics/table-metrics)

Table-level statistics:
- Sequential vs index scans
- Dead tuple counts
- HOT update ratios
- Table sizes

### [Index metrics](/docs/monitoring/metrics/index-metrics)

Index usage and health:
- Scan counts
- Tuple reads
- Index sizes
- Bloat estimates

### [System metrics](/docs/monitoring/metrics/system-metrics)

PostgreSQL system-level metrics:
- Connection counts
- Transaction rates
- Checkpoint activity
- Buffer cache statistics

## Prometheus/VictoriaMetrics queries

All metrics are stored in VictoriaMetrics (Prometheus-compatible). Example queries:

### Rate calculations

```promql
# Queries per second
rate(pgwatch_pg_stat_statements_calls[5m])

# Transactions per second
rate(pgwatch_db_stats_xact_commit[5m])
```

### Aggregations

```promql
# Active sessions across all databases (the activity metric carries a `state` label)
sum(pgwatch_pg_stat_activity_count{state="active"})

# Average exec time per call by database. There is no mean_exec_time series;
# derive it from the cumulative exec_time_total (ms) and calls counters.
sum by (datname) (rate(pgwatch_pg_stat_statements_exec_time_total[5m]))
/
sum by (datname) (rate(pgwatch_pg_stat_statements_calls[5m]))
```

## Related documentation

- [Dashboard overview](/docs/monitoring/dashboards) — How metrics are visualized
- [Getting started](/docs/monitoring/getting-started) — Installation and setup
