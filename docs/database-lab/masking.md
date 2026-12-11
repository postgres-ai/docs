---
title: DBLab data masking and obfuscation
sidebar_label: Data masking and obfuscation
description: Mask or obfuscate PII in Postgres before provisioning DBLab thin clones, using anonymized dumps, snapshot-time SQL transforms, or DBLab 5 unified logical CDC masking.
keywords:
  - "PostgreSQL masking"
  - "Postgres data obfuscation"
  - "Postgres data anonymization"
  - "DBLab masking"
  - "PostgreSQL PII compliance"
---

DBLab Engine creates thin clones from a single underlying dataset on copy-on-write storage. If you mask or remove PII once before DBLab creates a snapshot, every developer, CI job, and AI agent clone created from that snapshot gets the masked data. In-place transforms can leave original values in old row versions on disk. When residual PII is not acceptable, load an anonymized dump.

## Masking options in DBLab 4 (stable)

You define and enforce the masking rules yourself; DBLab 4 does not include automatic PII discovery. Two workflows are supported:

1. **Load an anonymized logical dump:** Generate the anonymized dump in the production environment and transfer only the sanitized archive to DBLab. Follow the [existing dump restore workflow](/docs/dblab-howtos/administration/data/dump#how-to-restore-from-an-already-existing-dump) with `logicalRestore` and `logicalSnapshot`. Leave `logicalDump` out of this job sequence. It clears its output directory before dumping the configured source with `pg_dump`. Generating the anonymized dump adds load and takes time.
2. **Transform data during snapshot preparation:** Run SQL or [PostgreSQL Anonymizer](https://postgresql-anonymizer.readthedocs.io/en/stable/static_masking/) static masking before DBLab creates a snapshot. Put the SQL in [`logicalSnapshot.options.dataPatching.queryPreprocessing`](/docs/reference-guides/database-lab-engine-configuration-reference#job-logicalsnapshot) or [`physicalSnapshot.options.promotion.queryPreprocessing`](/docs/reference-guides/database-lab-engine-configuration-reference#job-physicalsnapshot). The `preprocessingScript` option runs a shell script on the host, not SQL.

   For physical snapshots, set `physicalSnapshot.options.promotion.enabled: true`. With promotion disabled (the default), DBLab can create a snapshot without running the masking SQL. On DBLab 4, restart DBLab Engine after changing the physical `queryPreprocessing` settings so the snapshot job loads them.

   An in-place `UPDATE` or `DELETE` leaves original row versions in table files, planner statistics (`pg_statistic`, `pg_statistic_ext_data`), and WAL files. Clone users are superusers by default and can read these files. To clean table files and planner statistics:
   - Put the transforms in `queryPath` files and start every file with `\set ON_ERROR_STOP on` so a failed statement aborts snapshot preparation rather than shipping unmasked data.
   - Add a last file that runs `VACUUM FULL` on the changed tables, `ANALYZE` on those tables, `VACUUM FULL pg_statistic`, `VACUUM FULL pg_statistic_ext_data` (Postgres 12 and later), and `CHECKPOINT`. Files run in name order. Do not put `VACUUM` in `inline`: `inline` runs as one transaction, and `VACUUM` fails there.
   - Create a test clone from the newly prepared snapshot and verify the masked columns before granting user access. `pg_wal` in the snapshot can still hold earlier values. If residual PII on disk is unacceptable, use an anonymized logical dump.
   - To limit filesystem access on clones, create clones with [restricted users](/docs/reference-guides/dblab-client-cli-reference#subcommand-create) (<code style={{whiteSpace: 'nowrap'}}>--restricted</code>).

In both approaches, protect the DBLab host and any intermediate storage according to your security policy. See [Platform security](/docs/platform/security) for network and access isolation.

## Unified logical CDC and masking (DBLab 5 pre-release)

DBLab 5 introduces a built-in Go masking engine unified with continuous `pgoutput` logical replication (CDC). It replaces periodic masked dumps and source-side C extensions:

- Works with managed Postgres providers (AWS RDS, Aurora, Supabase, Google Cloud SQL) with zero C extensions on the source database.
- Applies the same YAML masking policy during both initial snapshot load and continuous WAL streaming (`INSERT`, `UPDATE`, `DELETE`).
- Supports deterministic key-preserving transforms (AES-Feistel) so joins and foreign keys stay intact, format-preserving PII transforms (email, phone, name, SSN), `drop_column`, `nullify`, `redact`, and `fail_closed` quarantine when new unmapped columns appear.

The DBLab 5 commands are pending publication in the npm `pgai` package. See [How to run logical CDC and PII masking](/docs/database-lab/how-to-logical-cdc-and-masking) for setup and CLI availability.

## Impact on query plans

Static masking and obfuscation rewrite table rows, which changes physical layout, bloat, and planner statistics. After SQL transforms in `queryPreprocessing`, run `ANALYZE` on modified tables so planner row estimates stay reasonable. Keep in mind that physical buffer counts in `EXPLAIN (ANALYZE, BUFFERS)` on heavily rewritten tables can still differ from production.
