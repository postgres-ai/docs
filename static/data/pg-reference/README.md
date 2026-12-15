# Reference catalog sources

The input catalogs come from `postgres-ai/growth`, branch `seo-geo/ops-2026-12`:

- [GUC extraction](https://gitlab.com/postgres-ai/growth/-/blob/seo-geo/ops-2026-12/seo-geo/data/pg-14-19-guc-diff.json)
- [Wait events and SQLSTATE extraction](https://gitlab.com/postgres-ai/growth/-/blob/seo-geo/ops-2026-12/seo-geo/data/pg-14-19-reference-catalog.json)

Snapshot date: December 1, 2026. Sources use official Postgres release tags
`REL_14_0` through `REL_19_0`. Wait-event table coverage starts at PG 17.

## Corrections for the preview

The GUC extractor missed 16 PG 19 declarations, including `statement_timeout`.
We restored them from [guc_parameters.dat](https://github.com/postgres/postgres/blob/REL_19_0/src/backend/utils/misc/guc_parameters.dat).
The corrected PG 19 count is 439; the two removals from PG 18 are
`escape_string_warning` and `io_workers`.

The interface compares semantic boot defaults. It normalizes boolean values,
empty-string disabling values, time expressions, and enum spelling. It excludes
build-dependent developer defaults and resolves IO-concurrency macros for each
release. See `raw_defaults` for the original expressions.

- IO concurrency uses prefetch-enabled values before PG 18. Sources: the release's
  `src/include/storage/bufmgr.h` and GUC table.
- `update_process_title` depends on the platform; a move to a macro did not change that.
- `log_connections` changed type in PG 18, but its default still disables logging.
- `shared_buffers` uses 8 KiB blocks here. These are boot defaults, not a claim
  about what `initdb` or a hosting provider writes to a new cluster's configuration.
- `wal_summary_keep_time` remains 10 days; an added source comment is not a default change.

Reproduce the GUC corrections with the original input file and the PG 19 source:

```sh
python3 scripts/normalize-pg-reference.py \
  /path/to/original/pg-14-19-guc-diff.json \
  /path/to/REL_19_0/guc_parameters.dat \
  static/data/pg-reference/pg-14-19-guc-diff.json
```

Runtime wait-event names follow Postgres's
[wait-event generator](https://github.com/postgres/postgres/blob/REL_19_0/src/backend/utils/activity/generate-wait_event_types.pl).
The UI also exposes the source identifier. SQLSTATE `53200` retains its official
`out_of_memory` condition; only the linked guide covers lock-table exhaustion.

This is a Draft preview. Source verification and visual review do not replace
production workload tests. No database settings are changed by this page.
