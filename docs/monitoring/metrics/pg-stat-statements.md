---
title: pg_stat_statements metrics
sidebar_label: pg_stat_statements
sidebar_position: 2
---

# pg_stat_statements metrics

Query-level performance metrics from the `pg_stat_statements` extension.

## Prerequisites

The `pg_stat_statements` extension must be installed and configured:

```sql
-- Check if installed
select * from pg_extension where extname = 'pg_stat_statements';

-- Install if missing
create extension if not exists pg_stat_statements;
```

Required `postgresql.conf` settings:

```ini
shared_preload_libraries = 'pg_stat_statements'
pg_stat_statements.track = 'all'
pg_stat_statements.max = 10000
```

## Collection scope

Since 0.17, the `pg_stat_statements` metric is collected **cluster-wide**: one query reads the
statistics of every non-template database in the cluster, whichever database pgwatch connects to.
Earlier versions reported only the connected database, so activity in other databases was invisible
unless each one was a separate target.

- Each database keeps its own top 100 queries (by total execution time, among queries with at least
  3 calls and 1 second of total execution time), labeled with `datname`. The number of series
  therefore grows with the number of databases.
- The bundled dashboards still show only the connected database. Their database selector lists
  the databases that report `pgwatch_db_size_size_b`, and the `db_size` metric covers only the
  connected one, so the query panels of dashboards 01, 02, 03, and 05 filter the other databases
  out. To see a database there, give it its own target; to see its collected series without one,
  use Grafana Explore or [`postgresai promql`](/docs/reference-guides/postgresai-cli-reference#command-promql)
  with a `datname` selector.
- Query texts are not cluster-wide. The `pgss_queryid_queries` metric, which supplies the query
  text shown in the dashboards and reports, still reads only the connected database. Keep a target
  per database whose query texts you need.
- The monitoring role needs `pg_read_all_stats` to see other roles' queries; without it,
  PostgreSQL hides their `queryid` and text. `pg_monitor` includes it, and `prepare-db` grants both.

## Core metrics

All series are exported as `pgwatch_pg_stat_statements_<column>`. Times are in **milliseconds**
(not seconds), buffer usage is reported in **bytes** (not blocks), and counters do **not** carry a
`_total` suffix unless the column name itself ends in `_total`. There are no `mean_*` series.

### Execution metrics

| Metric | Type | Description |
|--------|------|-------------|
| `pgwatch_pg_stat_statements_calls` | Gauge | Number of query executions |
| `pgwatch_pg_stat_statements_exec_time_total` | Gauge | Total execution time (ms) |
| `pgwatch_pg_stat_statements_rows` | Gauge | Rows returned or affected |

### Planning metrics

| Metric | Type | Description |
|--------|------|-------------|
| `pgwatch_pg_stat_statements_plans_total` | Gauge | Number of times the statement was planned |
| `pgwatch_pg_stat_statements_plan_time_total` | Gauge | Total planning time (ms) |

### Buffer metrics (bytes)

| Metric | Type | Description |
|--------|------|-------------|
| `pgwatch_pg_stat_statements_shared_bytes_hit_total` | Gauge | Shared buffer hits (bytes) |
| `pgwatch_pg_stat_statements_shared_bytes_read_total` | Gauge | Shared bytes read from disk |
| `pgwatch_pg_stat_statements_shared_bytes_written_total` | Gauge | Shared bytes written |
| `pgwatch_pg_stat_statements_shared_bytes_dirtied_total` | Gauge | Shared bytes dirtied |

### Block I/O timing metrics

| Metric | Type | Description |
|--------|------|-------------|
| `pgwatch_pg_stat_statements_block_read_total` | Gauge | Block read time (ms) |
| `pgwatch_pg_stat_statements_block_write_total` | Gauge | Block write time (ms) |

### WAL metrics

| Metric | Type | Description |
|--------|------|-------------|
| `pgwatch_pg_stat_statements_wal_records` | Gauge | WAL records generated |
| `pgwatch_pg_stat_statements_wal_fpi` | Gauge | WAL full-page images |
| `pgwatch_pg_stat_statements_wal_bytes` | Gauge | WAL bytes generated |

### Temp I/O metrics

| Metric | Type | Description |
|--------|------|-------------|
| `pgwatch_pg_stat_statements_temp_bytes_read` | Gauge | Temp bytes read |
| `pgwatch_pg_stat_statements_temp_bytes_written` | Gauge | Temp bytes written |

Version awareness: on PostgreSQL 14–16, block I/O timing reads `blk_read_time` and `blk_write_time`; on PostgreSQL 17+, it automatically switches to `shared_blk_read_time` and `shared_blk_write_time`.

## Derived metrics (`dM/dt`, `dM/dc`, `%M`) {#derived-metrics}

Raw `pg_stat_statements` counters are cumulative. PostgresAI collects **16 core columns** per query (top 100 queries per database with `calls >= 3` and `exec_time_total >= 1000 ms`, including per-query planning time/count and WAL records, full-page images, and WAL bytes) and applies the three-family derived methodology introduced in [How to work with pg_stat_statements (Part 1)](/docs/postgres-howtos/performance-optimization/monitoring/pg-stat-statements-part-1):

| Family | Formula | Purpose | Where available in `0.18.0` |
|--------|---------|---------|-----------------------------|
| **`dM/dt`** (rate per second) | `rate(metric[5m])` | Reduce overall resource consumption (QPS, s/s, rows/s, buffer B/s, WAL B/s, temp B/s) | Dashboard 02 (calls, exec & plan time, rows, shared hit/read/written/dirtied, WAL bytes & FPI, temp read/written); Dashboard 03 (calls, exec time, rows, shared hit, WAL bytes & FPI, temp read/written); PromQL; checkup reports |
| **`dM/dc`** (per-call average) | `rate(metric[5m]) / rate(calls[5m])` | Improve user-facing latency and catch plan flips (ms/call, rows/call, bytes/call, WAL/call) | Dashboard 02 & Dashboard 03 (matching panel coverage above); PromQL; checkup reports |
| **`%M`** (workload share) | `query_metric / total_workload` | Share of the collected workload per database (top 100 queries above the collection thresholds) | Daily checkup reports (`other` = collected queries outside the Top-N; total covers only collected queries); Dashboard 02 stacked Top-N shows relative share among the collected Top-100 queries |

Current collection boundaries in `0.18.0`:
- `pg_stat_statements` collection does not yet include `local_blks_*`, `jit_*`, `wal_buffers_full`, PG 18 `parallel_workers_*`, `toplevel`, or `usename`, nor `pg_stat_statements_info.dealloc`.
- `shared_blks_read` counts misses from PostgreSQL `shared_buffers` (some served from the OS page cache rather than physical disk), and `pg_stat_statements` skips statements that fail with errors or `statement_timeout`.

## Labels

The `pg_stat_statements` metric is grouped only by database and query id, so it carries these
labels (plus the instance labels):

| Label | Description | Example |
|-------|-------------|---------|
| `queryid` | Unique query identifier | `-4021163671685...` |
| `datname` | Database name | `myapp` |
| `cluster` | Cluster identifier (from `custom_tags.cluster`) | `production` |
| `node_name` | Node identifier | `primary` |

There is no `usename` label on `pg_stat_statements` metrics, and the cluster label is `cluster`
(not `cluster_name`).

## Query text labels: `pgwatch_query_info`

The `pg_stat_statements` series carry only `queryid`. The query text comes from a separate series,
`pgwatch_query_info`, with value `1` and one series per query id. Join it to add the text to a
chart legend or a query result.

- Served by `monitoring_flask_backend` at `/query_info_metrics`, which VictoriaMetrics scrapes
  every 5 minutes (scrape job `query-info`). The texts come from the Postgres sink, where pgwatch
  stores the normalized query texts.
- Only query ids seen in the last 10 minutes are exported (`QUERYID_ACTIVE_MINUTES`, default
  `10`). An older query id has no `pgwatch_query_info` series, so the join drops it.
- Every text label has the form `queryid | text`. The `raw_` labels cut the normalized text
  (whitespace collapsed) at the length limit and end it with `...`. The other `displayname*`
  labels shorten the text to the same limit but keep the useful parts, such as table names.

Labels:

- `queryid`: the query id, the same value as on the `pg_stat_statements` series.
- `displayname`, `displayname_medium`, `displayname_long`: shortened text, 30, 60 and 100
  characters.
- `displayname_raw_short`, `displayname_raw_medium`, `displayname_raw_long`: the text cut at 30,
  60 and 100 characters.
- `displayname_full`: the first 500 characters of the text.
- `displayname_queryid`: the query id alone.

Example, the top queries by total time with their text:

```promql
topk(10, sum by (queryid) (rate(pgwatch_pg_stat_statements_exec_time_total[5m])))
  * on (queryid) group_left(displayname_raw_long)
  max by (queryid, displayname_raw_long) (pgwatch_query_info)
```

## Common queries

### Top queries by total time

```promql
topk(10,
  sum by (queryid, datname) (
    rate(pgwatch_pg_stat_statements_exec_time_total[5m])
  )
)
```

### Query call rate

```promql
sum by (queryid) (
  rate(pgwatch_pg_stat_statements_calls[5m])
)
```

### Average query latency (ms per call)

There is no mean series; derive it from the cumulative `exec_time_total` (ms) and `calls`:

```promql
sum by (queryid) (rate(pgwatch_pg_stat_statements_exec_time_total[5m]))
/
sum by (queryid) (rate(pgwatch_pg_stat_statements_calls[5m]))
```

### Buffer hit ratio per query (bytes)

```promql
sum by (queryid) (rate(pgwatch_pg_stat_statements_shared_bytes_hit_total[5m]))
/
(
  sum by (queryid) (rate(pgwatch_pg_stat_statements_shared_bytes_hit_total[5m]))
  +
  sum by (queryid) (rate(pgwatch_pg_stat_statements_shared_bytes_read_total[5m]))
)
```

### Queries with high planning time ratio

```promql
rate(pgwatch_pg_stat_statements_plan_time_total[5m])
/
(rate(pgwatch_pg_stat_statements_plan_time_total[5m]) + rate(pgwatch_pg_stat_statements_exec_time_total[5m]))
> 0.1
```

## Dashboard usage

These metrics are used in:

- [02. Query analysis](/docs/monitoring/dashboards/query-analysis) — Top-N queries
- [03. Single query](/docs/monitoring/dashboards/single-query) — Query deep-dive

## Troubleshooting

### Metrics show zero or missing

1. Verify extension is loaded:
   ```sql
   select * from pg_stat_statements limit 1;
   ```

2. Check `pg_stat_statements.track` setting:
   ```sql
   show pg_stat_statements.track;
   ```

3. Ensure the monitoring user has access. The product requires the built-in `pg_monitor` role,
   which includes `pg_read_all_stats` (since 0.17, `prepare-db` also grants `pg_read_all_stats`
   explicitly):
   ```sql
   grant pg_monitor to postgres_ai_mon;
   ```

### queryid changes after PostgreSQL upgrade

The `queryid` hash algorithm may change between major PostgreSQL versions. This is expected behavior — historical data with old queryids will appear as different queries.

### High memory usage from pg_stat_statements

Reduce `pg_stat_statements.max` if memory is constrained:

```sql
-- Check current usage
select count(*) from pg_stat_statements;

-- Reduce max entries (requires restart)
-- postgresql.conf: pg_stat_statements.max = 5000
```

## Related metrics

- [Wait events](/docs/monitoring/metrics/wait-events) — What queries are waiting on
- [Table metrics](/docs/monitoring/metrics/table-metrics) — Table access patterns
