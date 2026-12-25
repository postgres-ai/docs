---
author: "Nikolay Samokhvalov"
authorimg: /assets/images/nik.jpg
date: 2021-10-29 23:55:00
publishDate: 2021-10-29 23:55:00
linktitle: "How partial, covering, and multicolumn indexes may slow down UPDATEs in PostgreSQL"
title: "How partial, covering, and multicolumn indexes may slow down UPDATEs in PostgreSQL"
weight: 0
image: /assets/thumbnails/20211029-how-partial-and-covering-indexes-affect-update-performance-in-postgresql.jpeg
description: "How partial, covering (INCLUDE), and multicolumn indexes affect PostgreSQL HOT updates and write amplification — with benchmarks and tuning advice."
tags:
  - Postgres insights
  - Performance
  - Optimization tuning
  - Partial indexes
  - Multicolumn indexes
  - Covering Indexes
  - HOT updates
---

import { DbLabBanner } from '@site/src/components/DbLabBanner'
import { BlogFooter } from '@site/src/components/BlogFooter'
import { nik } from '@site/src/config/authors'

_Based on a true story._

_This article was originally published [in 2018](https://medium.com/@samokhvalov/how-partial-indexes-affect-update-performance-in-postgres-d05e0052abc). This is a reviewed and extended version of it. The discussed findings can be applied to any actual major version of PostgreSQL._

## Primum non nocere

"Primum non nocere" – this is a fundamental principle that is well-known to anyone working in healthcare: "first, do no harm". It is a reminder: when considering any action that is supposed to improve something, we always need to look at the global picture to see if there might be something else that be damaged by the same action.

This is a great principle and it is used not only in healthcare, of course. I strongly believe that it has to be used in database optimization too, and we need better tools to make it happen.

<!--truncate-->

<aside className="article-corrections" aria-label="Article corrections">

<details open>
<summary>Corrections on <time dateTime="2026-12-25">2026-12-25</time>: PostgreSQL version of the 2021 run and the size of the covering index</summary>

Two earlier notes here were wrong about the 2021 run. One said that it was on PostgreSQL 11.13, and the other said that the version was not recorded. [The log](https://gitlab.com/-/snippets/2193918/raw/main/1_2.macos_m1.log) shows PostgreSQL 14.0 and the settings that were changed.

This also brings back the original explanation of the covering index size (30 MiB vs. 21 MiB): B-tree deduplication. I checked it again on Postgres 18.7.

Other changes:

- Added a table with the results from the log. The summary picture has a wrong size for the 1-column index after the `UPDATE`s: it says 6.9 MiB, and the log shows 6960 kB (6.8 MiB) both before and after.
- A partial index makes the whole `UPDATE` non-HOT, for all indexes on the table. The text could be read as if this was decided for each index.
- `pgstatindex` reports leaf density. Free space comes from `pgstattuple`.

The 2021 benchmark was not rerun.

</details>

<details>
<summary>Corrections on <time dateTime="2026-12-19">2026-12-19</time>: Reproducibility protocol</summary>

Added an environment-and-reproducibility block in the Experiments section, with steps for a reproducible trial on PostgreSQL 17, 18, and 19. Guarded the HOT-ratio query against division by zero and noted per-trial counter deltas. (This entry also said that the PostgreSQL version was not recorded. That was wrong, see the entry above.)

</details>

<details>
<summary>Round 2 clarification on <time dateTime="2026-12-12">2026-12-12</time>: Portable pgbench recipe and HOT limits</summary>

Moved the database argument after all pgbench options, added explicit vacuum after a fresh PostgreSQL 11 load, and qualified the effect of losing HOT eligibility.

**Measurement scope:** The 2021 results (PostgreSQL 14.0) and the cited PostgreSQL 13 INCLUDE example are historical single-environment observations. The random seed is not recorded, so the exact timings cannot be reproduced. They illustrate mechanisms, not universal speedups or slowdowns. The corrected commands are a starting point for fresh trials; capture hardware, settings, seeds, raw plans, HOT deltas, and repeated runs for a reproducible comparison.

Earlier “Removed” excerpts below are a historical correction record, not current advice or executable instructions.

</details>

<details>
<summary>9 corrections made on <time dateTime="2026-12-08">2026-12-08</time></summary>

<p className="article-corrections-topic">Syntax error in introductory CREATE INDEX examples</p>

<div className="article-corrections-pair">
<div className="article-corrections-removed">

**− Removed**

`create index i_myindex on table mytable ...`

</div>
<div className="article-corrections-added">

**+ Added**

Removed the invalid `table` keyword (`create index i_myindex on mytable ...`).

</div>
</div>

<p className="article-corrections-topic">pgbench 15+ removed --report-latencies</p>

<div className="article-corrections-pair">
<div className="article-corrections-removed">

**− Removed**

`--report-latencies`

</div>
<div className="article-corrections-added">

**+ Added**

Replaced with `-r` (supported across pgbench 11 through 19; pgbench 15 renamed the long flag to `--report-per-command`).

</div>
</div>

<p className="article-corrections-topic">PostgreSQL 16+ BRIN exception for HOT updates</p>

<div className="article-corrections-pair">
<div className="article-corrections-removed">

**− Removed**

if we include a column in an index definition UPDATEs changing values in that column cannot be HOT anymore

</div>
<div className="article-corrections-added">

**+ Added**

Added the PostgreSQL 16+ exception for summarizing indexes: updates that change only BRIN-indexed columns can still be HOT (`relcache.c:5304-5307`), while the rule still applies to B-tree and other non-summarizing indexes.

</div>
</div>

<p className="article-corrections-topic">DELETE does not modify index entries directly</p>

<div className="article-corrections-pair">
<div className="article-corrections-removed">

**− Removed**

any new index created slightly slows down write operations (UPDATEs, DELETEs, INSERTs)

</div>
<div className="article-corrections-added">

**+ Added**

Clarified that extra indexes add work to `INSERT`s and non-HOT `UPDATE`s, whereas ordinary `DELETE`s leave index entries in place for `VACUUM` to remove later (`nodeModifyTable.c:2365-2366`).

</div>
</div>

<p className="article-corrections-topic">Formatted index size does not prove zero bloat</p>

<div className="article-corrections-pair">
<div className="article-corrections-removed">

**− Removed**

the index doesn't get bloat under these UPDATEs

</div>
<div className="article-corrections-added">

**+ Added**

Noted that `\di+` only reports total formatted size, not internal leaf density or dead entries (`pgstatindex` measures `avg_leaf_density`, and `pgstattuple` measures free space).

</div>
</div>

<p className="article-corrections-topic">Clone plans vs. production plans</p>

<div className="article-corrections-pair">
<div className="article-corrections-removed">

**− Removed**

it will provide query plans that are identical to production

</div>
<div className="article-corrections-added">

**+ Added**

Softened to "usually produces the same query plans as production" and noted that independent `ANALYZE` samples can still change plans, so compare clone and production plans before approving an index change.

</div>
</div>

<p className="article-corrections-topic">Single-run INCLUDE write-speed demo caveat</p>

<div className="article-corrections-pair">
<div className="article-corrections-removed">

**− Removed**

changing values of the "extra" column in a covering index is lighter (hence, faster) than the same change in the case when the column is a part of the column list in a multicolumn index

</div>
<div className="article-corrections-added">

**+ Added**

Qualified that Franck's single-run PG 13 demo (constant leading key, 6.48s vs. 7.49s) suggests `INCLUDE` can be faster in some patterns, and advised benchmarking with production key distributions and update patterns.

</div>
</div>

<p className="article-corrections-topic">Smaller index size does not guarantee faster scans</p>

<div className="article-corrections-pair">
<div className="article-corrections-removed">

**− Removed**

the smaller your index is, the faster the corresponding index scan will be

</div>
<div className="article-corrections-added">

**+ Added**

Clarified that smaller indexes often improve cache residency and can lower B-tree height, though lookup cost depends on tree height and tuple density -- always compare `EXPLAIN (ANALYZE, BUFFERS)`.

</div>
</div>

<p className="article-corrections-topic">PostgreSQL 11 INCLUDE pivot truncation can still change index size</p>

<div className="article-corrections-pair">
<div className="article-corrections-removed">

**− Removed**

for Postgres 11, the index size will be the same

</div>
<div className="article-corrections-added">

**+ Added**

Noted that even in PostgreSQL 11 (before PG 13 deduplication), `INCLUDE` truncates non-key attributes from upper B-tree pivot tuples (`nbtutils.c:2124`), so sizes can still differ and should be measured directly.

</div>
</div>

Verified against PostgreSQL 11.13, 15.0, and 16.0 source and docs ([`gram.y`](https://github.com/postgres/postgres/blob/REL_11_13/src/backend/parser/gram.y#L7382-L7384), [`pgbench.c`](https://github.com/postgres/postgres/blob/REL_15_0/src/bin/pgbench/pgbench.c#L6534), [`nodeModifyTable.c`](https://github.com/postgres/postgres/blob/REL_11_13/src/backend/executor/nodeModifyTable.c#L2365-L2366), [`relcache.c`](https://github.com/postgres/postgres/blob/REL_16_0/src/backend/utils/cache/relcache.c#L5304-L5307), [`nbtutils.c`](https://github.com/postgres/postgres/blob/REL_11_13/src/backend/access/nbtree/nbtutils.c#L2124)) and [pgTrue audit report](https://pgtrue.postgres.ai/shared/brief/01a25415-ff7c-7c8b-8b76-43c156d456df).

</details>
</aside>

One day, a few years ago, when I already started to help Silicon Valley startups with Postgres performance optimization, I broke this rule. Postgres has a lot of features and it provides plenty of ways to optimize query performance, so it may be very tempting to start using some clever optimization right away. You have a query, you see a way to optimize, you collect the data showing how faster the query will be, you've got approval from the engineering team you help – what else do you need to deploy this optimization? What could possibly get wrong? If you are a database consultant or a DBA/DBRE with a few years of experience, I'm sure you were in these shoes.

"Primum non nocere" – this must be applied to query optimization too. If you found a great way to optimize a query, you should ask: "might this optimization make the performance of some other queries worse?". Well, in many cases the answer is "probably, yes", and if you know how to check it or – better! – have good tooling to answer this question holistically (we'll talk about it in the end), you're bringing your performance optimization and database change management to the next level.

Back to my old case, here is what happened. I found that some query was dealing with a relatively small fraction of rows in the table, but the query execution was based on some regular index. Postgres indexes come with a lot of various flavors: besides the type of the index you may choose, there are multicolumn, functional, partial, and – since Postgres 11 – covering indexes. For the SELECT queries, I was optimizing, using a partial index was a natural choice. It improved the SELECT indeed, as expected. But it also made UPDATEs to the same table significantly slower!

This was a big surprise. I know that this will be a surprise to many of my readers too. Let's buckle up and travel through a series of short experiments to explore how this may happen: we'll check various index options looking at the performance of both SELECT and UPDATE queries, and in the end, we'll try to draw some useful conclusions, as well as discuss how we can build an optimization approach that would follow the "first, do no harm" principle.

First, a few words about what partial and covering indexes are – feel free to scroll down to the "Experiments" if you know it.

<DbLabBanner />

## Partial indexes

[Partial index](https://en.wikipedia.org/wiki/Partial_index) is a good way to save some disk space and improve record lookup performance. The common rule is "use it when you can afford it" -- in other words, if all your queries involve some filter, it is often a good idea to include that filter in the index definition to reduce its size (smaller indexes fit better in cache and can lower B-tree height, though lookup cost depends on tree height and tuple density, so compare `EXPLAIN (ANALYZE, BUFFERS)` before replacing a full index).

Here is an example from [Postgres documentation](https://www.postgresql.org/docs/current/indexes-partial.html) on this topic:

```sql
create index orders_unbilled_index
on orders (order_nr)
where billed is not true;
```

– if the query we're optimizing includes the same filter on the `billed` column, this index will be considered by the query planner. And the filter targets quite a small part of the overall row volume in the table, we should see a significant performance improvement for the corresponding index scans.

Partial indexes are smaller, they target the rows we need – sounds like an obvious win (of course, if our queries have filters in the WHERE clauses matching the WHERE clauses in the partial index you're going to use). But as we'll soon see, switching to partial indexes can break the "Primum non nocere" principle.

## Multicolumn and covering indexes. Index-only scans

Indexes are used not only to locate the data we need, but also read and use that data. This can be done via using either multicolumn or – since Postgres 11 – covering indexes. Covering indexes contain values from additional columns but these values are not used as keys in B-tree. (Strictly speaking, a multicolumn index that has all columns a query needs is "covering" too. In this article, I use this word only for indexes with `INCLUDE`.)

So the first option to include a value to the column is using a multicolumn index:

```sql
create index i_myindex
on mytable
using btree(col1, col2);
```

The second option -- a covering index:

```sql
create index i_myindex
on mytable
using btree(col1)
include(col2);
```

If our `SELECT` involves only those columns whose values are present in the index, we can rely on Index-only Scans -- they can be a much faster alternative to Index scans when the visibility map avoids heap fetches. Keep visibility maps maintained and check `Heap Fetches`. On PostgreSQL 11, a fresh insert-only load does not trigger ordinary autovacuum vacuuming (insert-triggered vacuum arrived in PostgreSQL 13), so explicitly `VACUUM (ANALYZE) asset` after loading and before comparing index-only scans. Tuning dead-tuple thresholds alone cannot vacuum that fresh load; old snapshots can still prevent pages from becoming all-visible. Franck Pachot explores it very well in his article ["Boosts Secondary Index Queries with Index Only Scan"](https://dev.to/yugabyte/boosts-secondary-index-queries-with-index-only-scan-5e7j).

I had always an impression that covering indexes are mostly useful in the case of `UNIQUE` index and unique constraint enforcement -- if we have a unique index and want to add a column to it, we cannot just extend the list of columns because it would change the uniqueness constraint. Instead, we add it to `INCLUDE`. Franck also shared a single-run PG 13 demo ([archived fiddle](https://web.archive.org/web/20211201000000/https://dbfiddle.uk/?rdbms=postgres_13&fiddle=4fc59c7e6a05b14f1dd03b3d2f8859e1)) where updating the payload column on 1M rows with a constant leading key took 6.48s with `INCLUDE` vs. 7.49s with a 2-key index -- suggesting `INCLUDE` can be faster for some payload-update patterns, though you should benchmark with your production key distribution and update pattern before choosing `INCLUDE` for write speed.

## Experiments

To explore various index options, we will use only what is available in any PostgreSQL database. I've documented the whole experiment series in a GitLab snippet: https://gitlab.com/-/snippets/2193918, so you can repeat the steps easily. In the same snippet you can also find the result of execution that I've got on the laptop used to write this post (Macbook Air, M1 2020, with PostgreSQL 14.0). The numbers discussed further are those that I had on this hardware.

### Environment and reproducibility

All TPS and index-size numbers below come from one run on October 26, 2021. The snippet has both [the script](https://gitlab.com/-/snippets/2193918/raw/main/1_1.sh) and [the full log](https://gitlab.com/-/snippets/2193918/raw/main/1_2.macos_m1.log):

- **Hardware:** MacBook Air (2020), Apple M1, 8 cores, built-in SSD (RAM size is not recorded in the 2021 log).
- **Software:** PostgreSQL 14.0 (aarch64) and `pgbench` 14.0.
- **Changed settings:** `max_wal_size = '32GB'`, `checkpoint_timeout = '30min'`, `log_min_duration_statement = '1s'`, `log_statement = 'none'`. The log does not show other settings, including `shared_buffers`.
- **Workload:** `pgbench -j4 -c12 --protocol=prepared --time=30`, one run for each combination of query and index.
- **Before each index variant:** `VACUUM FULL ANALYZE asset` and `pg_stat_reset()`.

The random seed is not fixed, and there are no repeated runs. So use these numbers to understand how HOT updates behave, and measure again on your own hardware.

To run a reproducible comparison on PostgreSQL 17, 18, or 19:
- Record host CPU, RAM, storage, OS, `SELECT version();`, and non-default `pg_settings`.
- Pin the random generator with `SELECT setseed(0.5);` before loading `asset`.
- Run `VACUUM (ANALYZE) asset;` after loading data and creating baseline indexes so visibility maps and planner statistics are ready before testing (PostgreSQL 13+ added insert-triggered autovacuum, but an explicit `VACUUM (ANALYZE)` guarantees all-visible pages before your first measurement).
- Warm up caches, run at least three trials per index variant, and capture `EXPLAIN (ANALYZE, BUFFERS)` plans (on PostgreSQL 18+, `EXPLAIN ANALYZE` includes `BUFFERS` by default), before-and-after `pg_stat_user_tables` deltas, and `pgstatindex` leaf density.

### DB schema

Consider a simple example:

```sql
create table asset(
  id bigserial primary key,
  owner_id int8 not null,
  created_at timestamptz default now(),
  c1 int8,
  c2 int8,
  c3 int8,
  price int8
);
```

Let’s assume that in this table we store information about some assets, and let’s fill it with some sample data:

```sql
insert into asset(
  owner_id,
  c1,
  c2,
  c3,
  price
)
select
  round(random() * 10000),
  round(random() * 1000000), -- c1
  round(random() * 1000000),
  round(random() * 1000000),
  round(random() * 10000000) -- price
from generate_series(1, 600000) i;

```

And let’s add more sample data, this time with "unknown" price:

```sql
insert into asset(
  owner_id,
  c1,
  c2,
  c3,
  price
)
select
  round(random() * 10000),
  round(random() * 1000000), -- c1
  round(random() * 1000000),
  round(random() * 1000000),
  null                                      -- price is unknown (yet)
from generate_series(600001, 1000000) i;

create index on asset(c1);
create index on asset(c2);
create index on asset(c3);

vacuum analyze asset;
```

Now we have 1 million records, 40% of them having yet-unknown (null) price.

As you can see, we created 3 indexes on int8 columns `c1`, `c2`, and `c3` – let's assume that some useful data is stored in that columns. The presense of these indexes, as we'll see later, make regular UPDATEs more expensive – not a rare condition that is known as ["write amplification"](https://use-the-index-luke.com/blog/2016-07-29/on-ubers-choice-of-databases#update).

### Workload

We will use 3 types of queries.

Consider situation when we need to quickly find the sum of prices of all assets that belong to a specific owner:

```sql
select sum(price)
from asset
where owner_id = :owner_id;
```

Additionally, we'll check the following query too:

```sql
select sum(price)
from asset
where
  owner_id = :owner_id
  and price is not null;
```

Semantically, it is equivalent to the previous query because `sum(..)` doesn't take into account NULL values. However, as we will see, the original query cannot use a partial index with `where price is not null`. Theoretically, PostgreSQL planner could have a proper optimization for such case, but currently it doesn't have it.

Finally, UPDATEs. Prices change from time to time, so any record might be UPDATEd to have a new, corrected price value. We will use the following query as an example (excuse it for being quite pessimistic, making prices only grow all the time):

```sql
update asset
set price = price + 10
where id = :id;
```

We are going to use the standard PostgreSQL benchmarking tool `pgbench` to generate workload – we will create 3 files with custom single-query transaction and specify proper number of clients/jobs suitable (I used `-j4 -c12` in my case):

```bash
echo "=== ### Benchmark scripts ==="
echo "\\set owner_id random(1, 1000)" > selects.bench
echo "select sum(price) from asset where owner_id = :owner_id;" >> selects.bench

echo "\\set owner_id random(1, 1000)" > selects_not_null.bench
echo "select sum(price) from asset where owner_id = :owner_id and price is not null;" >> selects_not_null.bench

echo "\\set id random(1, 600000)" > updates.bench
echo "update asset set price = price + 10 where id = :id;" >> updates.bench

for test in selects selects_not_null updates; do
  pgbench --no-vacuum \
    -r --time=30 --progress=10 \
    --jobs=4 --client=12 \
    --protocol=prepared \
    --file="${test}.bench" test
done
```

### Indexes

What index do we need to use to make our queries fast? Here are some ideas that should naturally come to a DBA's mind:

- The UPDATE should be fast already – we should have a lookup using the primary key there because we need to find a row with specific `id` value. So we should think about optimizing the SELECT queries only.
- To be able to find all records belonging to some owner (filter `where owner_id = :owner_id`) efficiently, we need to have an index on the `owner_id` column.
- If we consider the SELECT query with additional filter `... and price is not null`), then it is reasonable to assume that making the index _partial_ should improve the index scan speed: `create index ... where price is not null`. Worth checking it.
- To avoid dealing with heap, we can include `price` values into the index itself. There are two ways to do it: either make the index multicolumn (`(owner_id, price)`) or start using a [covering index](https://www.postgresql.org/docs/current/indexes-index-only-scans.html?pg-docs-bot-redirected=https%253A%252F%252Fwww.postgresql.org%252Fdocs%252F11%252Findexes-index-only-scans.html) (keyword `INCLUDE` in the index definition). Convering indexes were introduced in PostgreSQL 11. Regardless of the method we choose, with both `owner_id` and `price` values presented in the index, Postgres can extract those values from the index itself and dealing with heap (table data) is not needed anymore. In the best case, it won't touch the heap at all performing an Index-only scan – it will happen if all pages are marked visible. Otherwise, Postgres needs to check the proper entries in the heap – it is reported as `Heap Fetches: XX` in the output of `explain (analyze, buffers)` for the query. To keep the number of Heap fetches low (therefore, the Index-only scan really fast), one might need to tune autovacuum to encourage it to process the table more frequently and take measures to prevent big lags of so-called "xmin horizon" – however, this question is outside of the scope of this article.

With these considerations in mind, we are ready to have the list of the indexes for our benchmark series:

1. No additional indexes – let's check this too, just for the sake of completeness.
2. 1-column index:
   ```sql
   create index i_1column
   on asset
   using btree(owner_id);
   ```
3. Multicolumn index:
   ```sql
   create index i_2columns
   on asset
   using btree(owner_id, price);
   ```
4. Partial index:
   ```
   create index i_partial
   on asset
   using btree(owner_id)
   where price is not null;
   ```
5. Covering index:
   ```sql
   create index i_covering
   on asset
   using btree(owner_id)
   include (price);
   ```
6. Finally, partial covering index:
   ```sql
   create index i_partial_covering
   on asset
   using btree(owner_id)
   include (price)
   where price is not null;
   ```

### What we look at

First of all, we are interested in how all three queries behave – `pgbench` provides latency and TPS numbers. In these experiments, we are aiming to get as much as possible from the resources we have, so our primary metric will be TPS achieved.

Next, we are interested in seeing what plans the Postgres planner choses for all of three queries in each case: we'll use simple `explain <query>;` – without actual execution because we're interested only in structure. Note that the plan chosen can vary depending on the value used – we'll use `1` both for `id` in the UPDATE query and for `owner_id` in the SELECT queries, assuming that the plan will be the same for all other values because they should be evenly distributed, in our very synthetic case.

Finally, we are interested to know the size of the indexes are how it changes after our 30-second UPDATE workload. To do so, we'll use this simple command in `psql`, two times – before and after UPDATEs:

```
\di+ i_*
```

Oh, and one more thing – the most important one! We'll check how many of the UPDATEs were "HOT":

```sql
select
  n_tup_upd,
  n_tup_hot_upd,
  round(100 * n_tup_hot_upd::numeric / nullif(n_tup_upd, 0), 2) as hot_ratio
from pg_stat_user_tables
where relname = 'asset';
```

Because `n_tup_upd` and `n_tup_hot_upd` are cumulative counters, record their values before and after each trial and compute the HOT ratio from the deltas.

"HOT" stands for _Heap Only Tuples_, this is an internal technique of how PostgreSQL may perform an UPDATE of a tuple. It's not well documented in the main PostgreSQL documentation, but here is a few tips helpful for those who are interested to learn about it:

- check out the Postgres source code: [README.HOT](https://github.com/postgres/postgres/blob/master/src/backend/access/heap/README.HOT) explain details in plain English very well,
- read the article by Laurenz Albe: ["HOT updates in PostgreSQL for better performance"](https://www.cybertec-postgresql.com/en/hot-updates-in-postgresql-for-better-performance/) (2020),
- dive into the implementation details with Hironobu Suzuki: the chapter 7 ["Heap Only Tuple and Index-Only Scans"](https://www.interdb.jp/pg/pgsql07.html) of his "The Internals of PostgreSQL" series is very deep,
- learn from Egor Rogov: ["MVCC in PostgreSQL-5. In-page vacuum and HOT updates"](https://habr.com/en/company/postgrespro/blog/483768/) (2020), it's the 5th part of his series of articles related to Postgres MVCC.

As already mentioned, [the GitLab snippet](https://gitlab.com/-/snippets/2193918) has all the details in the form of shell script (can be run uzing `bash` or `zsh`). It also includes the step to collect the data we need.

## Results

The raw results I had on my hardware can be found in [the same GitLab snippet](https://gitlab.com/-/snippets/2193918). Here is the summary:

<p align="center">
  <a
    href="/assets/blog/20211029-partial_and_covering_indexes_and_hot_updates_summary.png"
    target="blank"
  >
    <img
      src="/assets/blog/20211029-partial_and_covering_indexes_and_hot_updates_summary.png"
      alt="Summary: partial, covering, and multi-column index vs. HOT updates in PostgreSQL"
    />
  </a>
</p>

The same numbers from [the log](https://gitlab.com/-/snippets/2193918/raw/main/1_2.macos_m1.log) (the picture says 6.9 MiB for the 1-column index after the `UPDATE`s, but the log shows the same 6960 kB before and after):

| Index | `SELECT`, TPS | `SELECT` with `price is not null`, TPS | `UPDATE`, TPS | HOT updates | Index size before → after `UPDATE`s |
|---|---:|---:|---:|---:|---:|
| no additional index | 51 | 41 | 46,780 | 96.11% | |
| `i_1column` | 46,713 | 37,911 | 48,264 | 97.52% | 6.8 → 6.8 MiB |
| `i_2columns` | 113,322 | 115,529 | 30,117 | 0% | 21 → 42 MiB |
| `i_partial` | 48 | 53,700 | 28,863 | 0% | 4.0 → 8.2 MiB |
| `i_covering` | 108,582 | 100,228 | 28,945 | 0% | 30 → 55 MiB |
| `i_partial_covering` | 49 | 117,715 | 30,187 | 0% | 18 → 36 MiB |

What index version would you choose for the queries we analyze? Looking at this picture, I'd probably stay with the 1-column index. It demonstrates quite good performance for the `SELECT` queries (not excellent, though), it is very fast for the `UPDATE`s, and its formatted size in `\di+` stayed unchanged during the 30-second `UPDATE` run (note: `\di+` reports total size only, not internal leaf density or dead entries -- to verify bloat, use `pgstatindex` for `avg_leaf_density` and `pgstattuple` for `free_space`).

Of course, for different kinds of queries and data, the picture could be different. And in some circumstances, I might want to choose the covering or 2-column index -- this could happen if I needed better `SELECT` speed and cared about `UPDATE`s less.

## Lessons learned

- The key lesson: for B-tree and other non-summarizing indexes, if we include a column in an index definition, `UPDATE`s changing values in that column cannot be HOT anymore, and this may make `UPDATE`s significantly slower. (Note: starting in PostgreSQL 16, summarizing indexes such as BRIN no longer block HOT updates when only BRIN-indexed columns change.) Most (~97%) of the `UPDATE`s changing `price` were HOT for the case with 1-column index on `owner_id` and, of course, for the case without an additional index defined. But once `price` becomes a part of the B-tree index definition, all updates lose their "HOTness". And this is very noticeable: the TPS value drops from ~48k to ~28-30k -- so we have ~40% degradation. The level of degradation depends on how big is the difference between HOT and regular `UPDATE`s: the more indexes we have on the table, the bigger this difference can be.
- One might easily expect this effect to happen (though it's still easy to forget about it) when using a column in multicolumn or covering indexes. But partial indexes demonstrate this behavior too and this may be very surprising. If we put a column definition in the `WHERE` clause of `CREATE INDEX`, `UPDATE`s changing values in that column cannot be HOT anymore. Postgres decides this once for the whole `UPDATE`, so all other indexes on the table get new entries too. This can increase write work, but does not guarantee slower updates: updates that already lacked space on the original heap page had no HOT benefit to lose. Measure the initial HOT fraction and update throughput before and after adding the index. Optimizing `SELECT`s using a partial index and not checking the behavior of the `UPDATE` queries would break the "Primum non nocere" rule.
- It is well-known that any new index adds maintenance work to `INSERT`s and non-HOT `UPDATE`s (ordinary `DELETE`s leave index entries in place for `VACUUM` to clean up later, so measure `DELETE` latency and `VACUUM` work separately) -- and that normal overhead is usually much smaller than losing HOT updates (in fact, without any additional index, we had even slightly lower TPS for the `UPDATE` queries than for the case with 1-column index: 46k vs. 48k).
- The covering index turned out to be significantly bigger than the 2-column one: 30 MiB vs. 21 MiB (PostgreSQL 14.0). This is because B-tree deduplication, added in Postgres 13, [is not implemented for indexes with `INCLUDE`](https://www.postgresql.org/docs/14/btree-implementation.html#BTREE-DEDUPLICATION). In our table, 40% of the rows have unknown price, so the 2-column index has many identical `(owner_id, NULL)` entries, and Postgres merges them. I checked this again on Postgres 18.7 with the same data distribution, and got 21 MiB for the 2-column index and 30 MiB for the covering one. With `deduplicate_items = off`, the 2-column index is 30 MiB too, so don't expect this difference on Postgres 11 and 12.

You might have additional interesting thoughts. I would love to hear them! Ping me in Twitter to discuss it: [@samokhvalov](https://twitter.com/samokhvalov).

## Holistic approach: performance regression testing in CI/CD pipelines

How would we avoid similar problems when making database changes? We live in the era of very advanced CI/CD tools and methodologies, so a reasonable answer here would be "let's have some set of tests that will help us detect and prevent performance degradation".

This may sound complicated, but the good news is that we already have all the building blocks to build required for this. The core block here is [Database Lab Engine (DLE)](https://postgres.ai/docs/database-lab) – a tool that provides instant thin clones of PostgreSQL databases. Cloning speed does not depend on the size of the database, and on a single machine with a single storage volume, we can run dozens of clones simultaneously.

Fast and cheap cloning is essential -- it allows you to have automated testing based on large data volumes right in CI/CD pipelines. If DLE is [properly tuned](https://postgres.ai/docs/dblab-howtos/administration/postgresql-configuration#postgresql-configuration-in-clones), it will usually generate the same query plans as production even on weaker hardware (though independent `ANALYZE` samples can still change planner choices, so compare clone and production plans for the same query and parameters before approving an index change).

Then, to have reliable regression testing of query performance, we need to define the set of queries that are critical to business and define parameters for them (parameters are important – for the same query, Postgres planner may choose different plans for different parameters used). This procedure is not yet fully automated; it requires some effort for initial setup and further maintenance. However, once properly done, we have a workflow in which any change is automatically tested to check if the change will affect some critical query's performance.

For example, for the idea to switch from the 1-column index to a partial one demonstrated in this article, the performance regression testing tool would suggest that the UPDATE queries are going to get significant performance degradation if we deploy the change – so the engineers responsible for the change review now see the risks and have good data to make the decision on the change approval.

Primum non nocere. First, do no harm.

[![pgTrue fact-check](https://pgtrue.postgres.ai/badge/01a25415-ff7c-7c8b-8b76-43c156d456df/radar.svg?v=13)](https://pgtrue.postgres.ai/shared/brief/01a25415-ff7c-7c8b-8b76-43c156d456df)

<BlogFooter author={nik} />
