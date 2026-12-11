---
title: Walls catalog (W1–W11)
sidebar_label: Walls catalog (W1–W11)
description: Reference for all 11 hard Postgres and cloud storage ceilings tracked by Walls and cliffs.
---

# Walls catalog (W1–W11)

Walls are hard architectural or platform ceilings. Crossing a wall causes write errors, forced read-only safety stops, or service outages.

| ID | Wall | Hard ceiling | Predictability | Key v4 metrics |
|---|---|---|---|---|
| **W1** | Total storage ceiling | RDS 64 TiB, Cloud SQL 64 TiB, Supabase 60 TiB, Azure Flex 32/64 TiB, Aurora 128 TiB (256 TiB on 17.5+/16.9+/15.13+), or host disk | Class A (14d+ / 30d high) | `db_size`, `pg_wal_size`, `host_disk_size_bytes`, `pg_table_bloat`, `unused_indexes` |
| **W2** | Single relation 32 TiB wall | 32 TiB per fork (`8 KiB × (2^32 - 2)` blocks) | Class A (14d+) | `table_size_detailed`, `pg_total_relation_size` |
| **W3** | 4-byte `int4` PK and sequence exhaustion | `2,147,483,647` (`2^31 - 1`), including `int8` sequences feeding `int4` columns | Class A (14d+) | `pg_int4_headroom` |
| **W4** | Transaction ID (XID) wraparound | `xidStopLimit` (~2.144B); `vacuum_failsafe_age` (1.6B); `xidWarnLimit` (40M rem. PG14–18, 100M rem. PG19+) | Class A (24h hourly / 7d daily) + Class C (`xmin` blockers) | `pg_database_wraparound`, `pg_table_wraparound`, `xmin_horizon` |
| **W5** | MultiXact members and offset exhaustion | `2^32` members (~20 GiB) pre-PG19; member-space wall **eliminated in PG19** (64-bit `MultiXactOffset`; 32-bit `MultiXactId` wraparound still applies) | Class A (24h hourly / 7d daily) + Class C (blind spot) | `multixact_size`, `pg_database_wraparound` |
| **W6** | Connection ceiling (`max_connections`) | `max_connections - reserved_connections - superuser_reserved_connections` (`reserved_connections` on PG16+) | Class B (0d + 21d daily max) | `db_stats`, `pg_stat_activity`, `settings` |
| **W7** | Heavyweight lock table exhaustion | `max_locks_per_transaction × (max_connections + max_prepared_transactions)` | Class B (live proximity) | `pg_fastpath_pressure`, `locks_mode`, `settings` |
| **W8** | Global OID and system catalog churn | `2^32` global OIDs (~80 days at 100 `CREATE TEMP TABLE`/s, ~6 OIDs each) | Class C (canary) | `pg_schema_limits` (`catalog_dead_tuples`) |
| **W9** | WAL and replication slot disk exhaustion | `pg_wal` + retained slot lag vs free disk | Class A (6h hourly / 3d daily) + Class C | `pg_wal_size`, `replication_slots`, `archive_lag`, `host_disk_free_bytes` |
| **W10** | Table column limit (1,600) | `1,600` live + dropped `pg_attribute` entries | Class D (0d) | `pg_schema_limits` (`max_table_attnum`) |
| **W11** | TOAST OID exhaustion per relation (`2^32` `chunk_id`s) | `4,294,967,295` out-of-line TOAST values per table; severe `LWLock:OidGen` collision cliff past 1B–3B | Class A (14d+) + `LWLock:OidGen` precursor | `pg_schema_limits` (`max_toast_reltuples` chunk upper-bound proxy, `max_toast_size_bytes`), `wait_events` |

## Key failure modes

### W1: Total storage and Buy runway
Reclaiming bloat or dropping unused indexes delays the 64 TiB cloud storage wall without hardware migration. Drop unused, redundant, and invalid indexes first (instant space recovery, zero table rewrite), then repack bloated tables using `pg_repack` / `pg_squeeze` (or native `REPACK (CONCURRENTLY)` on PG19) while keeping at least 2× largest-table free disk headroom.

### W3: `int8` sequences feeding `int4` columns
A common failure mode is an 8-byte sequence attached to a 4-byte `integer` primary key column. `pg_int4_headroom` joins `pg_sequence` with `pg_depend` and `pg_attribute` (skipping relations holding `AccessExclusiveLock`) so `effective_max` is clamped to `2,147,483,647` whenever the target column type is `int4`.

### W5: Pre-PG19 MultiXact failsafe blind spot
On Postgres 14–18, `vacuum_multixact_failsafe_age` checks `mxid_age(relminmxid)` (MultiXact ID age, not member-file usage). Heavy concurrent foreign-key `FOR KEY SHARE` locks can fill `pg_multixact/members` toward 4B members (~20 GiB) while MXID age looks completely normal. Walls and cliffs flags this blind spot explicitly on PG14–18 and marks the member-space wall eliminated on PG19+ (while noting that 32-bit `MultiXactId` counter wraparound at 2^31 still applies).

### W11: Per-table TOAST OID exhaustion and `LWLock:OidGen` storms
Each out-of-line TOAST value receives a 32-bit `chunk_id` OID checked for uniqueness in that table's TOAST index via `GetNewOidWithIndex()`. Once a TOAST relation accumulates 1B–3B entries (live + dead), inserts and updates stall on `LWLock:OidGen` with `LOG: still searching for an unused OID in relation pg_toast_NNNNN`, and the table becomes unwritable at `2^32 - 1`. Monitoring uses `pg_class.reltuples` on TOAST relations (~2 KiB chunks) as a conservative upper-bound proxy (since multi-chunk values share one `chunk_id`). Vacuuming reclaims dead `chunk_id`s; partitioning gives each partition its own 32-bit TOAST OID space.
