---
title: "99. Host stats (RDS, Aurora, Supabase, ClickHouse)"
sidebar_label: "99. Host stats"
sidebar_position: 16
keywords:
  - "PostgreSQL host metrics"
  - "RDS CloudWatch Enhanced Monitoring"
  - "Supabase host metrics"
  - "ClickHouse Managed Postgres metrics"
  - "host_* metrics"
---

# 99. Host stats

Unified host-level CPU, memory, storage, disk I/O, and network telemetry for supported managed PostgreSQL providers, normalized under a single `host_*` metric vocabulary labeled with the same `cluster` and `node_name` tags as PostgreSQL metrics.

## Supported providers (release `0.18.0`)

| Provider | Source | What Dashboard 99 shows |
|----------|--------|-------------------------|
| **Amazon RDS** | CloudWatch `AWS/RDS`, optional Enhanced Monitoring (EM), Performance Insights (PI) | Stacked CPU modes (user/system/iowait/steal/other/idle with EM), stacked memory + swap + max process RSS, storage used/free + `AllocatedStorage` limit, read/write IOPS + provisioned IOPS limit (gp3/io1/io2), read/write throughput + gp3 limit, read/write latency, network receive/transmit, collapsed PI DB load row (`host_db_load`) |
| **Amazon Aurora** | CloudWatch `AWS/RDS`, optional Enhanced Monitoring (EM), Performance Insights (PI) | Same CPU/memory/network/PI panels as RDS, plus Aurora local free storage, cluster volume used bytes, and cluster volume read/write IOPS |
| **Supabase (primary)** | `node_exporter` metrics from `/customer/v1/privileged/metrics` | Stacked CPU modes, stacked memory + swap, `/data` used/free/limit, all-device read/write IOPS, throughput, latency, network receive/transmit |
| **ClickHouse Managed Postgres** | ClickHouse Cloud `/prometheus` (`PostgresServer_*`) | Stacked CPU modes, memory used/available/cached/limit, storage used/free/limit, disk read/write IOPS, network receive/transmit (includes loopback); disk throughput and latency are not exposed by the provider endpoint |

## Current limits

- **Self-managed nodes and Helm deployments:** do not emit `host_*` series automatically, so host panels stay empty unless host metrics are collected separately.
- **Supabase read replicas:** host metric rules map the primary node only.
- **Google Cloud SQL and Azure Flexible Server:** host metrics are not yet mapped into `host_*`.

See [Host metrics reference](/docs/monitoring/metrics/system-metrics#host-metrics) for the full `host_*` panel breakdown.
