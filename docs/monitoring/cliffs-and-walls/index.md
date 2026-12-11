---
title: Walls and cliffs
sidebar_label: Overview
description: Version-aware forecasting for Postgres hard limits (walls) and non-linear performance cliffs across Console, CLI, and MCP.
---

# Walls and cliffs

Postgres databases fail in two distinct ways:

- **Walls** are hard ceilings where writes stop or queries fail. Examples: 64 TiB cloud disk caps, the 32 TiB single-relation limit, 4-byte integer primary keys, XID wraparound, pre-PG19 MultiXact member exhaustion, and per-table TOAST OID exhaustion.
- **Performance cliffs** are non-linear phase transitions where latency spikes or throughput collapses after crossing an internal threshold. Examples: `LWLock:LockManager` fast-path overflow, >64 subtransactions, UUIDv4 indexes outgrowing RAM, `LISTEN`/`NOTIFY` commit serialization, and `SInval` queue wrap.

Walls and cliffs evaluates 11 walls (W1–W11) and 14 performance cliffs (C1–C14) using one shared engine across PostgresAI Console, `npx pgai cliffs`, and MCP tools.

**Plan availability and data window:** In PostgresAI Console, Walls and cliffs is included in **Growth ($128/cluster/month, 90-day retention)**, **Scale ($512/cluster/month, 13-month retention)**, and **Enterprise**. It is **not** included in **Starter ($16/cluster/month, 14-day retention)**. Most trend forecasts require **at least 14 days of continuous history** (21+ days for weekly-cyclic capacity peaks and 28+ days for weekly seasonal adjustment); fast-burn walls (WAL/slot disk, XID, MultiXact) forecast earlier, and structural traps report on Day 0.

## Four predictability classes

Not every risk has a calendar breach date. Assigning a date to a compound lock cliff creates false precision. Every item belongs to one of four classes:

- **Class A (Monotonic runway):** Smoothly accumulating resources toward a hard ceiling (total storage, table size, `int4` primary keys, TOAST OIDs, XID or MultiXact burn). Produces calibrated `p10` (conservative), `p50` (expected), and `p90` (optimistic) crossing dates once the check's minimum post-changepoint window is met.
- **Class B (Threshold proximity & peak envelopes):** Workload metrics approaching a performance cliff. Weekly-cyclic capacity metrics (connections, disk IOPS) project the weekly peak envelope once 21+ days (3+ weekly cycles) exist; bursty queueing cliffs (temp file spilling, standby replay lag, autovacuum saturation) report live proximity and precursors without extrapolating multi-year linear dates.
- **Class C (Compound / triggered cliffs):** Non-linear cliffs that fire when two or more preconditions collide (`SubtransSLRU`, `SInval`, `NOTIFY` global lock, `MultiXact` SLRU, `WALInsert`). Only the compound-precondition and instant state have no calendar ETA; they report precursor readiness (`safe`, `watch`, `armed`, `firing`) on Day 0. For wait-event cliffs (`C1`, `C3`, `C6`, `C7`, `C13`), the wait-event AAS series gets a 21-day `p10`/`p50`/`p90` trend cone against vCPUs.
- **Class D (Structural / configuration hazards):** Deterministic traps detectable on Day 0 with zero monitoring history (`lock_timeout == deadlock_timeout`, invalid indexes blocking HOT updates, table index counts exceeding PG version fast-path slots, tables over 500 GiB at risk of `DROP TABLE` standby stalls).

## Forecasting method and minimum data windows

The forecaster runs directly on aggregated metrics from monitoring v4 (`pgai-mon` DuckDB) or legacy v3 (VictoriaMetrics) with zero external batch pipelines:

| Check group | Granularity | Minimum history before ETA | Statistical model |
|---|---|---|---|
| **Fast-burn incidents** (`W9` WAL / slot disk) | Hourly (auto) or daily | **6 hours** (hourly) / **3 days** (daily) | Hourly fast-burn (`hourly_burn`) / AR(1) trend (`ar1_trend`) |
| **Dual-speed counters** (`W4` XID, `W5` MultiXact) | Hourly (auto) or daily | **24 hours** (hourly) / **7 days** (daily) | Random-Walk-with-Drift (Hyndman §5.5) |
| **Slow monotonic walls** (`W1` storage, `W2` table, `W3` `int4`, `W11` TOAST, `C4` UUIDv4 index) | Daily (`last`) | **14 days** (`medium` 14–29d, `high` ≥ 30d) | Theil-Sen drift + Random-Walk-with-Drift 80% interval |
| **Weekly-cyclic peaks** (`W6` connections, `C8` disk IOPS) | Daily (`max`) | **21 days** (weekly peak envelope at ≥ 28d) | Theil-Sen trend + Bartlett AR(1) 80% interval + weekday peak lift |
| **Wait-event cliffs** (`C1`, `C3`, `C6`, `C7`, `C13`) | Daily peak AAS vs vCPUs | **21 days** | Trend cone (`p10`/`p50`/`p90` against vCPUs) |
| **Bursty / queueing cliffs** (`C2` temp spill, `C9` replay lag, `C10` autovacuum) & **Class C/D compound-precondition / instant state** | Instant / live | **0 hours** (Day 0, no calendar ETA) | Live threshold proximity + compound precursors |

1. **Two-sided changepoint detection:** Detects both downward step-resets of 15% or more (`VACUUM (FREEZE)`, `DROP TABLE`, `pg_repack`) and BIC-gated piecewise-linear slope shifts (sudden growth accelerations or slowdowns), fitting only the active regime.
2. **Robust weekly seasonality & peak envelope:** When 28 or more daily samples (4 full weeks) exist, detrends with Theil-Sen median slope (outlier-resistant) before estimating day-of-week offsets; for Class B peak metrics, restores the peak weekday lift so weekday breaches are never under-predicted on quiet weekends.
3. **Calibrated autocorrelation-aware 80% intervals:** Monotonic series use the analytical Random-Walk-with-Drift variance `σ_Δ² · h · (1 + h / m)` (Hyndman & Athanasopoulos §5.5); trend-stationary peak series apply Bartlett AR(1) effective-sample-size inflation `(1 + ρ₁) / (1 - ρ₁)`. Both the SVG forecast cone and the printed `p10`/`p50`/`p90` breach dates are solved from the exact same trajectory equation.
4. **Manual baseline override (`--since`):** Pass `--since YYYY-MM-DD` to ignore history before a known scale-up, archival, or cleanup event.
5. **Minimum history gating:** Refuses to emit a crossing date below the check's minimum window (`data_quality: "insufficient"`) or when the trend is flat/declining; on provisional `early` windows, only the median `p50` (not `p10`) escalates severity.

## Version-aware evaluation (PG14–PG19)

Thresholds and active risks adapt to the cluster's exact Postgres major version and cloud platform:

- **PG17+:** SLRU bank partitioning and configurable SLRU buffer GUCs soften `SubtransSLRU` and `MultiXact` SLRU contention.
- **PG18+:** Fast-path lock slots expand from 16 (hardcoded in PG14–17) to dynamic (`nextpow2(max_locks_per_transaction)`): default 64 on PG18, 128 on PG19. PG18 also adds native `uuidv7()`, `autovacuum_worker_slots`, and eager freezing.
- **PG19+:** 64-bit `MultiXactOffset` eliminates the 32-bit MultiXact member exhaustion wall (`W5`; 32-bit `MultiXactId` counter wraparound still applies), `xidWarnLimit` rises from 40M to 100M remaining, and native `REPACK (CONCURRENTLY)` avoids `pg_repack`'s 1s `lock_timeout` autovacuum cancellation failure.

Use the **Simulate PG 18** / **Simulate PG 19** toggle in Console or `npx pgai cliffs simulate --upgrade-to 19` to preview how an upgrade changes your cluster's active walls and cliffs.

## Mitigation, Buy runway, and `>_ Work with AI`

1. **Buy runway simulator (`W1_total_storage`):** Joins bloat and index-health metrics (`pg_table_bloat`, `pg_btree_bloat`, `unused_indexes`, `redundant_indexes`, `pg_invalid_indexes`) to calculate how many extra days of storage runway each cleanup action buys at your current growth rate.
2. **Actionable mitigation steps:** Each wall or cliff detail view lists ordered mitigation steps, version-specific behavior, and precursor signals.
3. **`>_ Work with AI`:** Click **Work with AI** on any wall or cliff in Console to copy a structured diagnostic brief containing the current status, utilization, `p10`/`p50`/`p90` forecast, Postgres version behavior, upgrade simulation diff, and mitigation steps. Paste it into Claude Code, Codex, or Cursor, or let your agent query the same data directly through the [CLI and MCP tools](./cli-and-mcp.md).

## Related pages

- [Walls catalog (W1–W11)](./walls-catalog.md)
- [Performance cliffs catalog (C1–C14)](./cliffs-catalog.md)
- [CLI, MCP, and v4 test fixtures](./cli-and-mcp.md)
