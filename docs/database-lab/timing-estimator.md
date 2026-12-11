---
title: Query timing on DBLab clones vs. production
sidebar_label: Query timing vs. production
description: Why Postgres query execution times differ between DBLab thin clones and production, and how to compare EXPLAIN (ANALYZE, BUFFERS) plans reliably.
keywords:
  - "Query timing"
  - "Query duration"
  - "DBLab EXPLAIN ANALYZE"
  - "Database Lab timing"
---

DBLab thin clones let you test queries, indexes, and schema changes on full-size Postgres data without touching production. Execution times on a clone, however, should not be compared directly to production timings.

## Why timings differ

- **Copy-on-write storage:** DBLab clones run on ZFS or LVM2 copy-on-write storage rather than a dedicated production filesystem (such as ext4 or cloud block storage tuned for production IOPS).
- **Shared host and cache state:** Multiple clones share one machine's CPU, RAM, and disk I/O, and the Postgres buffer pool and OS page cache on a clone are usually smaller or colder than production.
- **No production concurrency:** A clone has no background production write traffic, lock contention, or checkpoint pressure unless you simulate it.

## What to compare instead

When Postgres version, extensions, statistics, and planner settings are [configured to match production](/docs/dblab-howtos/administration/postgresql-configuration#postgresql-configuration-in-clones), focus on plan structure and data volumes rather than raw milliseconds:

- **Plan structure:** Compare join order, scan types, and index usage before and after your change.
- **Buffers and rows:** In physical mode, compare shared buffer hits and reads from `EXPLAIN (ANALYZE, BUFFERS)` (buffers read plus buffers hit stays stable even when cache warmth varies). In logical mode, compare actual row counts and plan shape.
- **Relative before/after runs:** Run the original and optimized queries back-to-back on the same clone after warming the cache (discard the first cold run) to measure relative improvement.

:::note Removed experimental feature
An experimental `estimator` option for forecasting production timing was removed in DBLab Engine 3.4.0.
:::
