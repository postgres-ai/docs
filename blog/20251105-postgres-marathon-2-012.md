---
title: "#PostgresMarathon 2-012: Ultra-fast replica creation with pgBackRest"
date: 2025-11-05 23:59:59
slug: 20251105-postgres-marathon-2-012-ultra-fast-replica-creation-pgbackrest
authors: [nik, maxim]
tags: [Postgres insights, PostgresMarathon, cloning, pgBackRest, performance]
---

Suppose you need to create a replica for a 1 TiB database. You have a fast server with NVMe storage and 75 Gbps network, but `pg_basebackup` typically delivers only 300-500 MiB/s due to its single-threaded architecture -- regardless of how powerful your hardware is (even on 8x local NVMe RAID0 with a 75 Gbps link, our single-threaded baseline topped out at 1.10 GiB/s).

The solution: replace `pg_basebackup` with pgBackRest and leverage parallel processing to achieve significantly faster replica creation, saturating (≈97% of) line rate on a 75 Gbps link.

**Note:** This is an R&D-style exploration focused on performance benchmarking on idle systems, not a production-ready automation guide. Many considerations important for production environments (monitoring, retry logic, integration with orchestration tools, etc.) are intentionally omitted to focus on the core performance characteristics.

<!--truncate-->

<aside className="article-corrections" aria-label="Article corrections">

<details open>
<summary>Corrections on <time dateTime="2026-12-19">2026-12-19</time>: Clamping process-max to valid range and documenting benchmark workload</summary>

Fixed the production `--process-max` shell formula (`$(($(nproc)/2))` evaluates to `0` on a 1-vCPU host, which pgBackRest rejects because valid values are `1..999`); it now clamps to at least `1` (and the draft bandwidth formula in Ideas for next iteration is clamped as well). Added explicit benchmark workload details (idle primary with no concurrent queries/WAL generation, reproducible 70-database `pgbench -i -s 1000` corpus setup, full `i4i.32xlarge` memory spec, and honest disclosure of unlogged November 2025 OS/pgBackRest minor version details) plus a PostgreSQL 17/18/19 note.

No benchmarks were rerun; all reported timings remain historical November 2025 observations.

</details>

<details>
<summary>Fresh-report corrections on <time dateTime="2026-12-12">2026-12-12</time>: Restore safety and benchmark boundaries</summary>

Addressed the fresh December 12 report: removed the direct repository-file move and cleanup shortcut because external tablespaces can be left behind; finalization now requires supported restore with explicit destination and tablespace mappings. Fixed INI comment syntax, separated SQL/replication access, documented backup-role settings visibility, validated an explicitly chosen slot name, and removed manual standby-checkpoint advice. Clarified repository versus spool I/O, effective checksum verification, backup-only timings, and link-speed limits.

Earlier “Removed” excerpts remain historical records, not executable advice. No benchmark has been rerun and no new grade is claimed; the live radar/report below is unchanged.

</details>

<details>
<summary>Follow-up clarification on <time dateTime="2026-12-12">2026-12-12</time>: Current recipe versus historical audit excerpts</summary>

The report available during the earlier follow-up quoted an October snapshot; the fresh December 12 report is addressed above. The December 8 changes had already corrected those nine earlier claims: backup reads do not use PostgreSQL AIO workers; network LZ4 remains enabled by default; full backups do not omit zero-filled regions; SQL-role checks and temporary config selection are explicit; the slot is reserved before backup and selected by the standby; rates, speedup, and scaling arithmetic are corrected. This follow-up makes the execution prerequisites below explicit. Original elapsed times are historical observations, not rerun measurements.

Earlier “Removed” excerpts are a historical correction record, not current advice or instructions to execute. These edits do not constitute a new benchmark or a new pgTrue grade; the live report remains linked below.

</details>

<details>
<summary>9 corrections made on <time dateTime="2026-12-08">2026-12-08</time></summary>

<p className="article-corrections-topic">PostgreSQL 18 AIO does not accelerate pg_basebackup</p>

<div className="article-corrections-pair">
<div className="article-corrections-removed">

**− Removed**

PostgreSQL 18's new asynchronous I/O (`io_method=worker` and `io_workers=3`) can speed it up significantly ... roughly matching the 3 default I/O workers

</div>
<div className="article-corrections-added">

**+ Added**

PostgreSQL 18's `basebackup_read_file()` (`src/backend/backup/basebackup.c:2115-2123`) reads backup files synchronously via `pg_pread` and does not use `io_workers`. Increasing `io_workers` does not speed up `pg_basebackup`.

</div>
</div>

<p className="article-corrections-topic">pgBackRest SQL prerequisite role</p>

<div className="article-corrections-pair">
<div className="article-corrections-removed">

**− Removed**

Passwordless psql connection for `$REPLICATION_USER` to `$PRIMARY` (standard SQL connectivity for pgBackRest verification...)

</div>
<div className="article-corrections-added">

**+ Added**

When `pg1-user` is not set in `pgbackrest.conf`, pgBackRest connects locally on `$PRIMARY` as the remote OS user (`postgres`) or `PGUSER`, not `$REPLICATION_USER`. `$REPLICATION_USER` is used for streaming replication (`primary_conninfo`), physical replication slot creation, and `pg_basebackup`.

</div>
</div>

<p className="article-corrections-topic">Physical replication slot timing, immediate reservation, and primary_slot_name</p>

<div className="article-corrections-pair">
<div className="article-corrections-removed">

**− Removed**

Post-backup comment in Finalization: `SELECT pg_create_physical_replication_slot('replica_slot_name');` without `immediately_reserve=true` and without setting `primary_slot_name`.

</div>
<div className="article-corrections-added">

**+ Added**

Moved slot creation before `pgbackrest ... backup` using `pg_create_physical_replication_slot('$SLOT_NAME', true)` (`immediately_reserve = true`) and wired `primary_slot_name = '$SLOT_NAME'` into `postgresql.auto.conf`, with a reminder to drop the slot if replica creation is aborted.

</div>
</div>

<p className="article-corrections-topic">compress-type=none leaves network LZ4 compression enabled</p>

<div className="article-corrections-pair">
<div className="article-corrections-removed">

**− Removed**

Testing: no network compression (`compress-type=none`) ... Network compression (`--compress-level-network=1`) provides only 5-6% improvement

</div>
<div className="article-corrections-added">

**+ Added**

`compress-type=none` disables repository compression only; pgBackRest's `compress-level-network` defaults to `1` (LZ4) on remote reads. The explicit `--compress-level-network=1` runs used the same compression level as the default runs, so the 5-6% difference reflects run-to-run variance. Use `--compress-level-network=0` for an uncompressed transport baseline.

</div>
</div>

<p className="article-corrections-topic">Full backups do not skip sparse or zero-filled blocks</p>

<div className="article-corrections-pair">
<div className="article-corrections-removed">

**− Removed**

Sparse file regions and zero-filled blocks that aren't transmitted ... skipping sparse regions and zero-filled blocks

</div>
<div className="article-corrections-added">

**+ Added**

pgBackRest full backups copy full file contents (`src/command/backup/file.c`) without skipping sparse or zero-filled regions. Logical throughput exceeded the 8.73 GiB/s physical link rate because default LZ4 network compression (`compress-level-network=1`) shrank the wire payload.

</div>
</div>

<p className="article-corrections-topic">Benchmark commands omitted --config="$CONFIG_FILE"</p>

<div className="article-corrections-pair">
<div className="article-corrections-removed">

**− Removed**

`time pgbackrest --stanza="$STANZA_TMP" --type=full --process-max=4 backup` (omitted `--config="$CONFIG_FILE"`)

</div>
<div className="article-corrections-added">

**+ Added**

Added `--config="$CONFIG_FILE"` to every benchmark `pgbackrest` command (`CONFIG_FILE` is a shell variable, not a `PGBACKREST_*` environment variable) and noted that the temporary config must remain present.

</div>
</div>

<p className="article-corrections-topic">Table GiB/s and TiB/hour arithmetic (1,024 GiB/TiB)</p>

<div className="article-corrections-pair">
<div className="article-corrections-removed">

**− Removed**

Rows 1-8 divided `1,023` instead of `1.023 × 1,024 = 1,047.55 GiB` by wall-clock seconds (e.g., 32 processes listed `10.13 GiB/s` and `35.61 TiB/hour`).

</div>
<div className="article-corrections-added">

**+ Added**

Recomputed all rows consistently from 1.023 TiB (1,047.55 GiB) divided by measured seconds (e.g., 32 processes at 101s gives `10.37 GiB/s` and `36.46 TiB/hour`; `pg_basebackup` at 950s gives `1.10 GiB/s` and `3.88 TiB/hour`), and noted that the static chart reflects the earlier calculation.

</div>
</div>

<p className="article-corrections-topic">128-process compressed speedup arithmetic</p>

<div className="article-corrections-pair">
<div className="article-corrections-removed">

**− Removed**

`pgBackRest + compress | 128 | 127 | 8.25 | 29.00 | 8.1x`

</div>
<div className="article-corrections-added">

**+ Added**

`950s / 127s = 7.48x` (rounded to `7.5x`), not `8.1x`.

</div>
</div>

<p className="article-corrections-topic">Parallel scaling efficiency through 16 processes</p>

<div className="article-corrections-pair">
<div className="article-corrections-removed">

**− Removed**

performance doubles with each doubling of parallelism up to 16 processes (96% efficiency)

</div>
<div className="article-corrections-added">

**+ Added**

96% scaling efficiency from 4 to 8 processes (575s to 298s), 91% from 8 to 16 processes (298s to 164s), and 88% overall across the 4x jump from 4 to 16 processes (`575 / 164 / 4 = 87.7%`).

</div>
</div>

Verified against PostgreSQL 18.0 source and docs ([`basebackup.c`](https://github.com/postgres/postgres/blob/REL_18_0/src/backend/backup/basebackup.c#L2115-L2123), [`func.sgml`](https://github.com/postgres/postgres/blob/REL_18_0/doc/src/sgml/func.sgml#L29579-L29582), [`config.sgml`](https://github.com/postgres/postgres/blob/REL_18_0/doc/src/sgml/config.sgml#L4958-L4961)), pgBackRest 2.57.0 source ([`config.yaml`](https://github.com/pgbackrest/pgbackrest/blob/release/2.57.0/src/build/config/config.yaml#L813-L817), [`backup/file.c`](https://github.com/pgbackrest/pgbackrest/blob/release/2.57.0/src/command/backup/file.c#L180-L181), [`storage/remote/read.c`](https://github.com/pgbackrest/pgbackrest/blob/release/2.57.0/src/storage/remote/read.c#L194-L200), [`help.xml`](https://github.com/pgbackrest/pgbackrest/blob/release/2.57.0/src/build/help/help.xml#L1959-L1964)), and [pgTrue audit report](https://pgtrue.postgres.ai/shared/brief/9f32e744-4150-4ff0-a747-4aea251c27d2).

</details>
</aside>

*// 2025-11-12: Reviewed and updated for accuracy*

## pg_basebackup is single-threaded

The standard approach to creating a Postgres replica uses `pg_basebackup`:

```bash
pg_basebackup \
  --write-recovery-conf \
  --wal-method=stream \
  --checkpoint=fast \
  --progress \
  --verbose \
  --host=$PRIMARY \
  --username=$REPLICATION_USER \
  --pgdata=$PG_DATA_DIR
```

Despite having fast NVMe storage and 75 Gbps network capacity, `pg_basebackup` is fundamentally limited by its single-threaded design. On typical production hosts, `pg_basebackup` often delivers 300-500 MiB/s regardless of how much spare hardware capacity sits idle.

In our experiment on `i4i.32xlarge` machines (8x local NVMe SSDs in RAID0, 75 Gbps network, PostgreSQL 18.0 with default [`io_method=worker`](https://postgresqlco.nf/doc/en/param/io_method/) and [`io_workers=3`](https://postgresqlco.nf/doc/en/param/io_workers/)), `pg_basebackup` reached 1.10 GiB/s (1.023 TiB in 950 seconds). That is faster than the common 300-500 MiB/s rule of thumb, but PostgreSQL 18's [asynchronous I/O](https://www.postgresql.org/docs/18/runtime-config-resource.html#GUC-IO-METHOD) does not accelerate this backup path: `basebackup_read_file()` in [`src/backend/backup/basebackup.c`](https://github.com/postgres/postgres/blob/REL_18_0/src/backend/backup/basebackup.c#L2115-L2123) reads files synchronously via `pg_pread`, without dispatching reads to `io_workers`. For large databases on fast storage and networking, a single thread still leaves most of the available bandwidth unused.

Multi-threaded `pg_basebackup` has been a recurring topic on pgsql-hackers over the years ([one](https://www.postgresql.org/message-id/CAEHH7R5sBCRyiu5_qanE741VWGE-LPbVnCdxJZh2U1y1BRPW7A@mail.gmail.com), [two](https://www.postgresql.org/message-id/CADM=Jeg3ZN+kPQpiSfeWCXr=xgpLrq4cBQE5ZviUxygKq3VqiA@mail.gmail.com)). However, the feature was never completed or merged. To this day, `pg_basebackup` remains single-threaded.

**Note:** Do not increase `io_workers` expecting faster `pg_basebackup` runs in PostgreSQL 18. Because `basebackup_read_file()` uses synchronous `pg_pread`, AIO worker settings do not speed up the backup read path, and measuring any PG17 vs. PG18 difference requires a controlled comparison on the same host.

## Alternative: pgBackRest 

pgBackRest is primarily a backup and restore tool for Postgres, but nothing prevents using it to copy a data directory from one server to another — which is exactly what we need for replica creation. This approach becomes highly efficient with `--process-max=8` or higher. The setup requires no special configuration on the source database — neither Postgres nor pgBackRest need to be pre-configured on the primary server.

### Prerequisites

1. Passwordless SSH access to `postgres@$PRIMARY` via private key, with local PostgreSQL access on `$PRIMARY` as the `postgres` OS user (when `pg1-user` is not set in `pgbackrest.conf`, pgBackRest connects locally on `$PRIMARY` using the remote OS user or `PGUSER`; alternatively, configure `pg1-user` with the required backup-function privileges **and** visibility of the settings pgBackRest checks: `server_version_num`, `data_directory`, `archive_mode`, `archive_command`, and `checkpoint_timeout`. For a non-superuser, an administrator must review and grant suitable settings visibility, such as `pg_read_all_settings`. Verify these rows as the actual backup role before `stanza-create`; backup-function privileges alone are insufficient)
2. Physical replication connectivity for `$REPLICATION_USER` to `$PRIMARY` (streaming and `pg_basebackup`), **plus a separate ordinary SQL connection to database `postgres` from the destination for slot creation**. The role needs `LOGIN`, `REPLICATION` (or superuser), database `CONNECT`, and matching authentication rules for both connection types. A `pg_hba.conf` entry for physical `replication` alone does not authorize `psql -d postgres`. Verify SQL access before starting the backup; it is separate from pgBackRest's local backup-role connection
3. pgBackRest installed on both primary and replica servers with the same version. Use a recent version (2.55+) to ensure PostgreSQL 18 support and optimal performance features

All configuration is performed on the destination server, similar to `pg_basebackup`.

### Configuration

First, verify your environment:

```bash
postgres --version
pgbackrest --version
uname -a
lsblk -o NAME,SIZE,MODEL
```

Set up variables:

```bash
export PRIMARY=primary-db
export REPLICATION_USER=replica
export STANZA_TMP=replica_load
export HOSTNAME=$(hostname)
# Choose a unique, unused name for this standby; do not derive it from a hostname.
# Standard PostgreSQL builds allow 1-63 lowercase ASCII letters, digits, or underscores.
export SLOT_NAME=replica_bench_01

export PG_DIR=/var/lib/postgresql/18
export PG_DATA_DIR="$PG_DIR/main"
export TMP_DIR="$PG_DIR/pgbackrest_tmp"
export CONFIG_FILE="$TMP_DIR/pgbackrest.conf"

# Primary's PGDATA path (must match actual path on primary server)
export PRIMARY_PGDATA=/var/lib/postgresql/18/main

# Number of parallel processes (adjust based on your network and CPU)
# Start with 8-16, increase to 32 for 10+ Gbps networks
export N=16

mkdir -p "$TMP_DIR" "$PG_DATA_DIR" && chmod 700 "$TMP_DIR" "$PG_DATA_DIR"
```

**Repository throughput matters:** `$TMP_DIR` is the destination repository for backup files, so measure its sustained write throughput. The reported change from NVMe RAID to a slower EBS-backed path reduced observed throughput from 9+ GiB/s to 110 MiB/s (roughly 80x); that is a result for those configurations, not a universal NVMe-versus-EBS rule. `spool-path` does not carry the full backup's data files: it is used for asynchronous archive operations and internal restore work. Size and place the spool separately for those uses; this experiment does not isolate a spool-performance effect. See [pgBackRest spool-path](https://pgbackrest.org/configuration.html#section-general/option-spool-path).

Create a temporary configuration file to avoid overwriting /etc/pgbackrest.conf:

```bash
# If backing up from a standby rather than primary, add:
# pg2-host=replica-db
# pg2-path=$PG_DATA_DIR

cat <<EOS > "$CONFIG_FILE"
[$STANZA_TMP]
pg1-host=$PRIMARY
pg1-path=$PRIMARY_PGDATA

repo99-path=$TMP_DIR
repo99-type=posix
repo99-retention-full=1
spool-path=$TMP_DIR/spool
expire-auto=n
start-fast=y
log-level-console=info 
# Disables repository compression only; network compression still defaults to 1 (LZ4).
compress-type=none
# Add compress-level-network=0 if you want to disable network compression too
archive-check=n
log-path=/var/log/postgresql/
EOS
```

### Execution

```bash
# Stop on a failed command, including slot creation; do not continue with an unprotected backup.
set -euo pipefail

# Keep the repository/config on failure for diagnosis or supported restore.
# Never delete a repository automatically while it may hold required tablespaces or WAL.
# Validate before inserting the name into SQL; reject empty, dotted, uppercase, or long names.
if [[ ! "$SLOT_NAME" =~ ^[a-z0-9_]+$ ]] || (( ${#SLOT_NAME} > 63 )); then
    echo "ERROR: choose an unused slot name of 1-63 lowercase ASCII letters, digits, or underscores"
    exit 1
fi

# Ordinary SQL access is distinct from physical replication authentication.
psql -X -v ON_ERROR_STOP=1 -h "$PRIMARY" -U "$REPLICATION_USER" -d postgres \
  -c 'select current_user, current_database();'

# Create stanza with error handling
pgbackrest --config="$CONFIG_FILE" --stanza="$STANZA_TMP" stanza-create || {
    echo "ERROR: Failed to create stanza. Common causes:"
    echo "  - Can't SSH to $PRIMARY (test: ssh postgres@$PRIMARY 'echo ok')"
    echo "  - Wrong pg1-path in config (verify PGDATA path on primary)"
    echo "  - pgBackRest not installed on primary (check: ssh postgres@$PRIMARY 'which pgbackrest')"
    echo "  - Postgres not running on primary"
    exit 1
}

# Before starting the backup, reserve WAL on the primary with a physical replication slot.
# Passing `true` sets immediately_reserve=true so PostgreSQL retains WAL from this point onward
# (without `true`, WAL is not reserved until a replica connects). If you abort replica creation,
# drop this slot so the primary does not retain WAL indefinitely:
psql -X -v ON_ERROR_STOP=1 -h "$PRIMARY" -U "$REPLICATION_USER" -d postgres -c \
  "select pg_create_physical_replication_slot('$SLOT_NAME', true);"

# If backing up from standby, add --backup-standby=y
# If pgBackRest waits for standby replay, inspect replay progress and lag.
# Let pgBackRest request its own checkpoint after the replay target is reached.
# A manual CHECKPOINT cannot advance WAL replay; during recovery it requests a restartpoint.
time pgbackrest \
  --config="$CONFIG_FILE" \
  --stanza="$STANZA_TMP" \
  --type=full \
  --process-max="$N" \
  backup 

# Start with --process-max=8 for a balance of speed and resource usage
# Increase to 16-32 for maximum speed on fast networks (10+ Gbps)
# Note: with compress-type=none, pgBackRest defaults to --compress-level-network=1 (LZ4).
# Pass --compress-level-network=0 if you want uncompressed transport.
```

If CPU resources are constrained on the source server, reduce priority for pgBackRest processes on the primary:

```bash
# Add to primary server cron during backup window
* * * * * for pid in $(pgrep pgbackrest); do renice 19 -p "$pid"; done
```

Before copying, verify the new physical slot has a non-null `restart_lsn` on the primary and that `$SLOT_NAME` names this standby's dedicated slot. Monitor retained WAL and free disk throughout the copy; a slot can lose required WAL under `max_slot_wal_keep_size`, and unrestricted retention can fill the primary's disk. If retention is lost, stop and take a new backup. On an aborted run, verify no standby uses the slot before removing it; the commands here do not remove primary slots or automatically delete the repository.

### Finalization: supported restore, not a repository-file move

**Do not move only `backup/.../pg_data` and then delete the repository.** External tablespace files can live outside that directory; moving their links does not move their targets, and deleting the temporary repository would remove those copies and leave an incomplete standby. Before copying, inventory source tablespaces (for example, inspect `pg_tablespace` for entries other than `pg_default` and `pg_global`) and plan destination mappings. Do not perform tablespace DDL during the backup/restore procedure.

This article's measured command ends at **backup completion**, not at a ready replica. To provision a standby, follow the documented [pgBackRest restore workflow](https://pgbackrest.org/user-guide.html) and [restore command options](https://pgbackrest.org/command.html#command-restore):

1. Keep the repository and configuration intact. Stop the destination PostgreSQL instance and verify the intended destination data directory is empty. Do not clear an existing data directory to make this example work.
2. Restore **on the destination**, explicitly selecting its local data directory rather than inheriting the backup configuration's primary `pg1-host`/`pg1-path`. Use supported standby restore and explicit destination tablespace mappings for every external tablespace; do not copy the raw repository layout. The restore command and paths must be reviewed for your topology before execution.
3. Configure streaming from the primary with the intended `primary_conninfo` and the dedicated `primary_slot_name` (set to the actual value chosen for `$SLOT_NAME`). This benchmark disables archive checks; verify that the primary still retains every WAL segment needed for recovery and catch-up. Where WAL archiving is configured, use a tested archive recovery path as well.
4. Start the destination, verify it is in recovery and streaming through the intended slot, check all tablespaces, and wait for WAL catch-up. Only after successful validation should an operator retire an unneeded temporary repository; retain it while any recovery configuration depends on it. A slot still used by the standby must remain in place.

The earlier raw-file shortcut is intentionally no longer an executable recipe. Supported restore and readiness checks were **not timed** in the historical results below; they add work that must be included in an end-to-end provisioning measurement.

## Performance benchmarks

Testing environment (historical November 2025 run, not rerun):
- **Database & dataset:** 1.023 TiB across 70 `pgbench` databases (~100 million rows each, ~7 billion rows total). To reproduce an equivalent ~1 TiB dataset on a test host, initialize 70 databases at scale factor 1000 (`pgbench -i -s 1000` creates 100M rows and ~14.9 GiB per database):
  ```bash
  for i in $(seq -w 1 70); do
    createdb "bench_$i"
    pgbench -i -s 1000 "bench_$i"
  done
  ```
- **Concurrent workload during runs:** Idle primary and destination hosts (no concurrent client read/write queries or WAL generation during the timed copies). A busy production primary will add CPU, storage, and WAL overhead.
- **Hardware:** 2x AWS `i4i.32xlarge` (128 vCPUs, 1,024 GiB RAM, 8x 3,750 GB local NVMe SSDs in RAID0 per host).
- **Network:** 75 Gbps = 9.375 GB/s (decimal) = 8.73 GiB/s (binary). We report GiB/s below.
- **Software & configuration:** PostgreSQL 18.0 (default `io_method=worker`, `io_workers=3`; note that `pg_basebackup`'s `basebackup_read_file()` reads synchronously via `pg_pread` and does not use AIO workers -- this remains true across PostgreSQL 17, 18, and 19) and pgBackRest 2.55+ (exact pgBackRest minor version, OS/kernel version, and `data_checksums` state were not archived in the original November 2025 notes; note that PostgreSQL 18 `initdb` enables `data_checksums` by default unless `--no-data-checksums` is passed).
- **Compression & checksums:** no repository compression (`compress-type=none`); `compress-level-network` was left at its pgBackRest default of `1` (LZ4 compression over the network; set `compress-level-network=0` to benchmark uncompressed transport). Page checksum verification was not explicitly set in the config (pgBackRest validates page checksums automatically when a cluster has `data_checksums=on`).
- **Cold cache:** between tests, we restarted PostgreSQL on the replica and flushed OS page cache on both servers (`sync; echo 3 > /proc/sys/vm/drop_caches`). This is imperfect but ensures reasonably cold conditions for each run.

The following are separate historical benchmark runs, not a sequential provisioning script. For each new test, verify the temporary directory/config and stanza from Configuration/Execution still exist (recreate them if retired), use a fresh empty destination for `pg_basebackup`, and verify the dedicated slot and WAL-retention prerequisites before pgBackRest copying. Pass `--config="$CONFIG_FILE"` on every pgBackRest invocation. Do not run the sequence against an existing standby data directory.

Results (historical cold-cache timings):

```bash
# pg_basebackup baseline (PostgreSQL 18.0)
time pg_basebackup \
  --pgdata="$PG_DATA_DIR" \
  --write-recovery-conf \
  --wal-method=stream \
  --checkpoint=fast \
  --progress \
  --verbose \
  --host=$PRIMARY \
  --username=$REPLICATION_USER
# real    950s (15.8 minutes) - 1.10 GiB/s

# pgbackrest with 4 processes (default compress-level-network=1)
time pgbackrest --config="$CONFIG_FILE" --stanza="$STANZA_TMP" --type=full --process-max=4 backup
# real   575s (9.6 minutes) - 1.82 GiB/s

# pgbackrest with 8 processes
time pgbackrest --config="$CONFIG_FILE" --stanza="$STANZA_TMP" --type=full --process-max=8 backup
# real   298s (5.0 minutes) - 3.52 GiB/s

# pgbackrest with 16 processes
time pgbackrest --config="$CONFIG_FILE" --stanza="$STANZA_TMP" --type=full --process-max=16 backup
# real   164s (2.7 minutes) - 6.39 GiB/s

# pgbackrest with 32 processes
time pgbackrest --config="$CONFIG_FILE" --stanza="$STANZA_TMP" --type=full --process-max=32 backup
# real   101s (1.7 minutes) - 10.37 GiB/s - network saturated

# pgbackrest with 64 processes
time pgbackrest --config="$CONFIG_FILE" --stanza="$STANZA_TMP" --type=full --process-max=64 backup
# real   107s (1.8 minutes) - 9.79 GiB/s - network limited

# pgbackrest with 128 processes
time pgbackrest --config="$CONFIG_FILE" --stanza="$STANZA_TMP" --type=full --process-max=128 backup
# real   133s (2.2 minutes) - 7.88 GiB/s - SSH overhead reduces throughput

# pgbackrest with 64 processes + explicit --compress-level-network=1 (same as default)
time pgbackrest --config="$CONFIG_FILE" --stanza="$STANZA_TMP" --type=full --process-max=64 --compress-level-network=1 backup
# real   101s (1.7 minutes) - 10.37 GiB/s (run-to-run variance vs. 107s default run)

# pgbackrest with 128 processes + explicit --compress-level-network=1 (same as default)
time pgbackrest --config="$CONFIG_FILE" --stanza="$STANZA_TMP" --type=full --process-max=128 --compress-level-network=1 backup
# real   127s (2.1 minutes) - 8.25 GiB/s (run-to-run variance vs. 133s default run)
```

## Analysis

Throughput values below are calculated from the stated 1.023 TiB (1,047.55 GiB) database size divided by measured wall-clock seconds, and speedup is `950s / duration`:

| method | process max | duration (s) | tput (logical), GiB/s | TiB/hour | speedup |
|--------|-------------|--------------|------------------------|----------|---------|
| pg_basebackup | 1 | 950 | 1.10 | 3.88 | 1.0x |
| pgBackRest | 4 | 575 | 1.82 | 6.40 | 1.7x |
| pgBackRest | 8 | 298 | 3.52 | 12.36 | 3.2x |
| pgBackRest | 16 | 164 | 6.39 | 22.46 | 5.8x |
| **pgBackRest** | **32** | **101** | **10.37** | **36.46** | **9.4x** |
| pgBackRest | 64 | 107 | 9.79 | 34.42 | 8.9x |
| pgBackRest | 128 | 133 | 7.88 | 27.69 | 7.1x |
| pgBackRest (explicit `--compress-level-network=1`) | 64 | 101 | 10.37 | 36.46 | 9.4x |
| pgBackRest (explicit `--compress-level-network=1`) | 128 | 127 | 8.25 | 29.00 | 7.5x |


**Note:** These measurements include startup overhead (connection establishment, initial handshakes). For larger databases (10+ TiB), the startup overhead becomes negligible and sustained throughput approaches the peak values shown. For example, a 10 TiB transfer at the 32-process rate would take approximately 1000 seconds rather than 1010 seconds (101s × 10; this is a very rough estimate, as an example).

Here is a visualization (note: the static chart reflects the earlier table calculation before the 1,024 GiB/TiB recalculation above):

![Performance comparison results](/assets/blog/20251105-postgres-marathon-2-012-results.png)

**Note on throughput calculations:** These rates are calculated as logical database size (1.023 TiB = 1,047.55 GiB) divided by wall-clock time. The 10.37 GiB/s logical rate exceeds the theoretical 75 Gbps physical network limit (8.73 GiB/s) because pgBackRest's default network LZ4 compression (`compress-level-network=1`, which remains active when `compress-type=none`) compresses remote file reads before sending them over the wire. Note that pgBackRest full backups copy full file contents (`src/command/backup/file.c`) and do not omit sparse or zero-filled file regions; LZ4 compression shrinks compressible pgbench pages and empty space in transit instead.

The actual on-wire throughput peaks at approximately 8.5 GiB/s (measured via network interface counters), achieving ~97% of the theoretical limit when accounting for protocol overhead. When sizing real transfers, base estimates on measured compressed bytes and your workload's compressibility (and compare against `--compress-level-network=0` if you want an uncompressed wire baseline).

Key observations:

- **Single-threaded `pg_basebackup` ceiling:** `pg_basebackup` achieved 1.10 GiB/s (950s) on 8x local NVMe RAID0 and 75 Gbps networking, leaving most of the hardware idle. PostgreSQL 18's `basebackup_read_file()` reads synchronously via `pg_pread` rather than `io_workers`, so AIO settings do not accelerate it
- **Strong scaling up to 16 processes:** scaling efficiency is 96% from 4 to 8 processes (575s to 298s), 91% from 8 to 16 processes (298s to 164s), and 88% overall across the 4x jump from 4 to 16 processes (575s to 164s)
- **Network saturation at 32 processes:** on-wire saturation at ~8.5 GiB/s (~97% of theoretical 8.73 GiB/s); logical throughput reaches 10.37 GiB/s because default LZ4 network compression (`compress-level-network=1`) shrinks the wire payload
- **Optimal configuration:** `--process-max=32` provides best performance (9.4x faster than `pg_basebackup`)
- **Network compression default caveat:** `compress-type=none` does not disable network compression (`compress-level-network` defaults to `1`, LZ4). Passing `--compress-level-network=1` explicitly ran the same compression setting as the default runs, so the 5-6% difference (107s vs. 101s at 64 processes; 133s vs. 127s at 128 processes) reflects run-to-run variance rather than a compression speedup. To measure uncompressed transport, set `--compress-level-network=0`
- **Diminishing returns beyond 32:** higher parallelism adds SSH overhead without throughput improvement
- **For the stated 1.023 TiB database:** the timed backup commands fell from 950s (15.8 minutes) to 101s (1.7 minutes), about an 89% reduction. This excludes subsequent restore/file placement, standby startup, and WAL catch-up; it is not an end-to-end replica readiness time

## Practical considerations

For production deployments:

1. Start with `--process-max=$(( $(nproc) > 1 ? $(nproc) / 2 : 1 ))` to balance performance with system load (pgBackRest accepts `1..999` processes and rejects `0`, so clamp `$(nproc)/2` to at least `1` on 1-vCPU hosts and at most `999`)
2. Monitor CPU usage on both source and destination during backup
3. Remember that `compress-type=none` still leaves network LZ4 compression enabled at `--compress-level-network=1`. Benchmark `--compress-level-network=0` vs. `1` on your actual data and link speed before changing it
4. Consider using `renice` on the source server (or native `--priority` in pgBackRest 2.58.0+, range `-20..19`) if CPU contention affects production workload
5. Ensure sufficient I/O capacity on the destination to handle parallel writes
6. For high parallelism (64+), increase SSH limits: `MaxStartups=200:30:300` and `MaxSessions=200` in `/etc/ssh/sshd_config`. Alternatively, SSH ControlMaster creates a single persistent connection that all subsequent SSH sessions multiplex through -- we haven't tested this approach yet, but it's worth exploring for reducing connection overhead at high parallelism levels
7. Check `data_checksums` and the effective `checksum-page` setting. For online backups of checksummed clusters, pgBackRest enables page-checksum verification by default, so explicitly adding `--checksum-page=y` may not change the work or throughput. If the cluster has no page checksums, the flag cannot create them; pgBackRest warns and disables that verification. Do not infer a penalty from the flag alone; compare effective settings and measured runs. Our historical runs did not explicitly set the flag

The observed backup-stage speedup can shorten one part of replica provisioning. Measure from the start of backup through supported restore, standby startup, and WAL catch-up before setting a readiness or disaster-recovery target; those later stages were not measured here.

## When to use standard pg_basebackup instead

While pgBackRest provides significant performance benefits for large databases with fast infrastructure, stick with standard `pg_basebackup` in these scenarios:

- **Small databases (< 100 GiB):** setup overhead and complexity outweigh speed benefits. The time saved is minimal and not worth the additional configuration
- **Slow storage (non-NVMe):** disk I/O becomes the bottleneck before network utilization. Parallel processing won't help if storage can't keep up
- **Limited network:** benchmark `pg_basebackup` on the intended host before adding parallel copying. The cited 300–500 MiB/s range is about 2.52–4.19 Gbps of payload, below 8 Gbps (about 954 MiB/s before protocol overhead). Faster hosts can do more, but the range does not justify assuming a 5–8 Gbps link is already saturated
- **Resource-constrained primary:** limited CPU or memory makes parallel processing counterproductive. The overhead of managing multiple processes can degrade primary performance
- **Simple environments:** when 15 minutes vs 2 minutes doesn't justify the additional complexity. Sometimes operational simplicity is more valuable than raw speed

## Ideas for next iteration

While these benchmarks demonstrate significant performance improvements, there's room for further optimization. For the next iteration, it is worth exploring:

- **SSH ControlMaster for connection multiplexing:** instead of increasing SSH connection limits, use SSH ControlMaster to create a single persistent connection that all pgBackRest processes multiplex through. This could reduce connection overhead at high parallelism levels (64+ processes)

- **Network tuning for high-bandwidth connections:** for 75+ Gbps networks, kernel tuning can help fully utilize available bandwidth. Settings worth considering: `net.core.rmem_max`, `net.core.wmem_max`, `net.ipv4.tcp_rmem`, `net.ipv4.tcp_wmem`, `net.core.netdev_max_backlog`, and `net.ipv4.tcp_congestion_control` (BBR)

- **Process count formula:** instead of trial and error, we could develop a formula to calculate optimal process count based on network bandwidth and available CPU cores, something like this (this is a rough draft):

    ```bash
    # Optimal process count calculation based on empirical data:
    # Our tests: 32 processes saturated 75 Gbps (≈2.5 Gbps per process)
    NETWORK_GBPS=75
    BASELINE=$(( NETWORK_GBPS / 3 ))  # Conservative starting point
    (( BASELINE < 1 )) && BASELINE=1  # Clamp to pgBackRest minimum (1..999)
    PROCESS_COUNT=$(( BASELINE < $(nproc) ? BASELINE : $(nproc) ))
    (( PROCESS_COUNT > 999 )) && PROCESS_COUNT=999
    
    # For 75 Gbps and 128 cores: baseline = 25 processes
    # In practice, add 20-30% overhead: 25 × 1.3 ≈ 32 processes (matches our optimal)
    # Start with the baseline and increase if CPU and network headroom allows
    ```

- **Measure actual network throughput and uncompressed baseline:** our current numbers show "effective" throughput (logical size ÷ time), which exceeds the physical 75 Gbps limit because default LZ4 network compression (`compress-level-network=1`) shrank the wire payload. For the next iteration, compare `--compress-level-network=0` vs. `1` and record NIC counters (`ifstat` / `sar -n DEV`) alongside compressed byte totals

- **Testing on newer AWS instances:** AWS `i7i` and `i7ie` instances feature 100 Gbps network connectivity (vs. 75 Gbps on `i4i`), which could deliver approximately 30% better throughput -- potentially reaching 13+ GiB/s with pgBackRest at `--process-max=32` or higher

- **Controlled PostgreSQL version comparison for `pg_basebackup`:** benchmark PostgreSQL 17 vs. PostgreSQL 18 `pg_basebackup` on identical `i4i.32xlarge` hardware (noting that PG18's `basebackup_read_file()` reads synchronously via `pg_pread`, so `io_method` and `io_workers` do not affect it)

These optimizations may help push throughput even higher and reduce the overhead we observed at very high parallelism levels.

## Key takeaways

- `pg_basebackup`'s single-threaded architecture limits throughput regardless of hardware capabilities (and PostgreSQL 18's AIO workers do not accelerate `basebackup_read_file()`)
- pgBackRest with parallel processing can utilize full network and disk bandwidth
- it makes sense to expect much better throughput to start at `--process-max=8` or higher
- optimal process count depends on available CPU cores, network bandwidth, and disk I/O capacity
- in this experiment, pgBackRest reduced the measured backup stage by up to 9.4x; a replica-readiness speedup needs a separate end-to-end measurement
- the setup requires no special configuration on the source database
- all operations are performed from the destination server, similar to `pg_basebackup` workflow
- repository write throughput matters; the reported roughly 80x difference belongs to the tested storage configurations, not a universal spool or storage-brand rule

## Acknowledgments

Thanks to David Steele (pgBackRest creator) and Michael Christofides (pgMustard) for corrections and feedback on this article. Our discussion with David also inspired [PR #2693](https://github.com/pgbackrest/pgbackrest/pull/2693) adding native process priority support to pgBackRest.

Further tool: for fast, writable full-size Postgres copies in development, CI, or migration testing without waiting for physical restores, see [DBLab Engine](/products/dblab_engine).

[![pgTrue fact-check](https://pgtrue.postgres.ai/badge/9f32e744-4150-4ff0-a747-4aea251c27d2/radar.svg?v=13)](https://pgtrue.postgres.ai/shared/brief/9f32e744-4150-4ff0-a747-4aea251c27d2)
