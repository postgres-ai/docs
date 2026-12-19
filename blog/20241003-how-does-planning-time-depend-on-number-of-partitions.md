---
description: "AI-assisted Postgres benchmark measuring how query planning time grows with the number of table partitions."
author: "Nikolay Samokhvalov"
date: 2024-10-03 21:45:12
publishDate: 2024-10-03 21:45:12
linktitle: "AI-assisted benchmark: number of partitions vs. planning time"
title: "AI-assisted Postgres experiment: number of partitions vs. planning time"
weight: 0
image: /assets/thumbnails/ai_db_experiment_plannting_time_vs_partition_count.jpg
tags:
  - Postgres insights
  - Postgres.AI Assistant
  - Planning time
  - Performance
  - AI-assisted DB experiments
  - Partitioning
---

import { BlogFooter } from '@site/src/components/BlogFooter'
import { nik } from '@site/src/config/authors'
import { TwitterEmbedScript } from '@site/src/components/TwitterEmbedScript'
import { AssistantWidget } from '@site/src/components/AssistantWidget'

<!--

-->

In one of the recent [PostgresFM](https://postgres.fm/) episodes, Michael Christofides and Nikolay discussed planning time and what can affect it. One of the obvious negative factors we've discussed is the large number of partitions a partition table might have.

<iframe width="100%" height="180" frameborder="no" scrolling="no" seamless="" src="https://share.transistor.fm/e/28f15b6d?color=FFFFFF&background=30343C"></iframe>

In this post, we're using our [Postgres.AI assistant](https://postgres.ai/blog/20240127-postgres-ai-bot) to see how planning time depends on the number of partitions.

This is the very first blog post of its kind: it has an integrated AI that you can use to explore the topic discussed here further, to repeat the experiment, alter it in any direction, and study the Postgres behavior more effectively.

<!--truncate-->

<aside className="article-corrections" aria-label="Article corrections">

<details open>
<summary>Corrections on <time dateTime="2026-12-19">2026-12-19</time>: Environment disclosure and PostgreSQL 17-19 version scope</summary>

Added an explicit **Environment, reproducibility, and version scope** subsection documenting the PostgreSQL 16 DBLab/Docker setup, transparently disclosing that exact host hardware specs (CPU, RAM, storage, container limits) and `postgresql.conf` dumps were not archived in the October 2024 chat sessions, and adding PostgreSQL 17, 18, and 19 notes (including PG 18 `EquivalenceMember` lookup and fast-path lock-slot scaling). No benchmark was rerun.

</details>

<details>
<summary>Round 2 clarification on <time dateTime="2026-12-12">2026-12-12</time>: Historical chart labels and cache scope</summary>

Retained the earlier fixes for loader bounds, execution-versus-planning hits, workload-dependent partition sizes, parameterized generic pruning, and PostgreSQL 18 patch status. Renamed the update heading to avoid claiming only the first session query pays cold metadata cost.

**Measurement scope:** The PostgreSQL 16 experiment and charts are historical observations. The second-EXPLAIN chart's three hits are execution hits, not planning hits; its old image label is not a current claim. A full matching hardware/build/settings and repeated-run record is not retained here, so timings are illustrative rather than a reproducible baseline. For new comparisons record the exact server version and environment, loader bounds, parent relation, cache invalidations, and separate planning/execution counters.

Earlier “Removed” excerpts below are a historical correction record, not current advice or executable instructions.

</details>

<details>
<summary>6 corrections made on <time dateTime="2026-12-08">2026-12-08</time></summary>

<p className="article-corrections-topic">Second EXPLAIN's 3 buffer hits belong to Index Scan execution, not planning</p>

<div className="article-corrections-pair">
<div className="article-corrections-removed">

**− Removed**

looking at the `BUFFERS` operations used for the planning, we see it's constant, as low as 3 hits (3 * 8 KiB = 24 KiB)

</div>
<div className="article-corrections-added">

**+ Added**

In the second `EXPLAIN (ANALYZE, BUFFERS)` output, `Buffers: shared hit=3` belongs to the `Index Scan` execution node; PostgreSQL omitted the separate `Planning:` buffer section (`explain.c:621-623`) because planning used 0 buffer hits once the partition descriptor was cached.

</div>
</div>

<p className="article-corrections-topic">Advance loop bounds when repeating partition creation batches</p>

<div className="article-corrections-pair">
<div className="article-corrections-removed">

**− Removed**

`for i in 0..99 loop` ... Iterate, repeating steps 3 to 6

</div>
<div className="article-corrections-added">

**+ Added**

Clarified that each batch of 100 partitions must advance the loop bounds (`0..99`, `100..199`, `200..299`, ...) so PostgreSQL does not fail with `relation "partitioned_table_0" already exists`.

</div>
</div>

<p className="article-corrections-topic">Pooled backends still rebuild partition descriptors per parent and after partition DDL</p>

<div className="article-corrections-pair">
<div className="article-corrections-removed">

**− Removed**

only the very first query in a session behaves like was demonstrated here.

</div>
<div className="article-corrections-added">

**+ Added**

PostgreSQL caches partition descriptors per parent relation in each backend (`partdesc.c`) and invalidates them on partition DDL (`CacheInvalidateRelcache(parent)` in `heap.c:3558`), so a pooled backend pays the rebuild cost on the first query touching each parent table and again after adding, attaching, or detaching a partition.

</div>
</div>

<p className="article-corrections-topic">Generic plans prune literal constants at plan time, parameters at startup</p>

<div className="article-corrections-pair">
<div className="article-corrections-removed">

**− Removed**

partition pruning, which usually happens during the planning phase, shifts to the execution phase if generic plan is used.

</div>
<div className="article-corrections-added">

**+ Added**

Clarified that a generic plan can still prune literal lookups (`id = 1`) at planning time; pruning shifts to executor startup only for runtime parameters (`id = $1`).

</div>
</div>

<p className="article-corrections-topic">Partitioning threshold depends on workload, not a mandatory 100 GiB cutoff</p>

<div className="article-corrections-pair">
<div className="article-corrections-removed">

**− Removed**

if we have tables exceeding 100 GiB, they have to be partitioned.

</div>
<div className="article-corrections-added">

**+ Added**

Softened to an operational heuristic: the PostgreSQL documentation ties partitioning to application queries and maintenance needs (with server physical RAM as a rough rule of thumb), so size alone does not require partitioning at 100 GiB.

</div>
</div>

<p className="article-corrections-topic">CommitFest 3701 shipped in PostgreSQL 18</p>

<div className="article-corrections-pair">
<div className="article-corrections-removed">

**− Removed**

This work is still in progress (currently, patches need a next round of reviews).

</div>
<div className="article-corrections-added">

**+ Added**

Updated with status note: open when published in October 2024, CommitFest entry 3701 was committed on April 8, 2025 for PostgreSQL 18 (`d69d45a5a`, speeding up child `EquivalenceMember` lookup in the planner -- addressing planner searches rather than cold partition-descriptor builds).

</div>
</div>

Verified against PostgreSQL 16.4 and 18.0 source and docs ([`explain.c`](https://github.com/postgres/postgres/blob/REL_16_4/src/backend/commands/explain.c#L621-L623), [`partdesc.c`](https://github.com/postgres/postgres/blob/REL_16_4/src/backend/partitioning/partdesc.c#L84-L110), [`heap.c`](https://github.com/postgres/postgres/blob/REL_16_4/src/backend/catalog/heap.c#L3558), [`partprune.c`](https://github.com/postgres/postgres/blob/REL_16_4/src/backend/partitioning/partprune.c#L2003-L2004), [`ddl.sgml`](https://github.com/postgres/postgres/blob/REL_16_4/doc/src/sgml/ddl.sgml#L3762-L3765), [`release-18.sgml`](https://github.com/postgres/postgres/blob/REL_18_0/doc/src/sgml/release-18.sgml#L573)) and [pgTrue audit report](https://pgtrue.postgres.ai/shared/brief/01a25408-1348-775a-92ab-2aa335ba9a6f).

</details>
</aside>

If you, like some of us, prefer reading summaries, please [jump straight to the AI chat section](#explore-it-further) and ask for the "TL;DR" version. We don't mind.

## Why
It's quite a well-known fact that with the growth in the number of partitions, planning time also grows. [The official documentation](https://www.postgresql.org/docs/17/ddl-partitioning.html#DDL-PARTITIONING-DECLARATIVE-BEST-PRACTICES) says:

> It is important to consider the overhead of partitioning during query planning and execution. The query planner is generally able to handle partition hierarchies with up to a few thousand partitions fairly well, provided that typical queries allow the query planner to prune all but a small number of partitions. Planning times become longer and memory consumption becomes higher when more partitions remain after the planner performs partition pruning.

There is a long thread in the pgsql-hackers mailing list where this problem is discussed, and where there are patches proposed to improve this overhead:
- [[PoC] Reducing planning time when tables have many partitions](https://www.postgresql.org/message-id/flat/CAJ2pMkZNCgoUKSE%2B_5LthD%2BKbXKvq6h2hQN8Esxpxd%2Bcxmgomg%40mail.gmail.com) (pgsql-hackers discussion),
- [Reducing planning time when tables have many partitions](https://commitfest.postgresql.org/49/3701/) (commitfest entry).

When this post was published in October 2024, this work was still in progress and awaiting another round of reviews; David Rowley later committed CommitFest entry 3701 on April 8, 2025 for PostgreSQL 18 (`d69d45a5a`, speeding up child `EquivalenceMember` lookup in the planner -- addressing planner searches rather than cold partition-descriptor builds). Meanwhile, fast-growing OLTP projects need to deal with multi-terabyte tables, and partitioning is widely used. We thought it would be a good idea to conduct a simple database experiment to show how planning time depends on the number of partitions.

## Experiment steps
The idea is straightforward: let's explore how the planning time grows when the number of partitions grows, in Postgres 16.

1. Create a partitioned table, with PK:
    ```sql
    create table partitioned_table (  
        id int8 primary key,  
        data text  
    ) partition by range (id);
    ```
2.  For a simple query, measure the planning time, buffer hits and reads used for planning (and do it 5 times):
    ```sql
    explain (analyze, buffers) select * from partitioned_table where id = 1;
    ```
3. Then, using a loop in a `DO` block with PL/pgSQL, partitions were added to the table, with each partition containing 9,999 rows:
    ```sql
    do $do$      
    declare      
        i int;      
    begin      
        for i in 0..99 loop      
            execute format(    
                $sql$       
                    create table partitioned_table_%s       
                    partition of partitioned_table       
                    for values from (%s) to (%s)       
                $sql$,       
                i,       
                i * 9999 + 1,       
                (i + 1) * 9999 + 1       
            );      
                
            execute format(    
                $sql$       
                    insert into partitioned_table_%s       
                    select generate_series(%s, %s) as id, 'data'       
                $sql$,       
                i,       
                i * 9999 + 1,       
                (i + 1) * 9999       
            );      
                
            execute format(    
                $sql$       
                    create index on partitioned_table_%s (id)       
                $sql$,       
                i       
            );      
        end loop;      
    end $do$;
    ```
4. Run `vacuum analyze` on the partitioned table.
5. Repeat the `explain (analyze, buffers)` as we did for 0 partitions. This time, looking at the plain returned by explain, ensure that partition pruning is working and we have Index Scan.
6. Double-check the current number of partitions, using `pg_inherits`.
7. Iterate, repeating steps 3 to 6 while advancing the loop bounds by 100 on each batch (`0..99`, `100..199`, `200..299`, ..., `900..999` -- re-running `0..99` would fail with `relation "partitioned_table_0" already exists`) to collect data points for 0, 100, 200, ..., 1000 partitions.

## Let's do it (with AI)
We fed this detailed scenario to the Postgres AI system to start experimenting. The detailed communication can be found here: https://postgres.ai/chats/01924928-4727-78a4-a01a-c42e764f5466.

### Environment, reproducibility, and version scope (PG 16 vs. PG 17-19)

- **PostgreSQL version and deployment:** Historical October 2024 runs on PostgreSQL 16 (verified against `16.4` source and docs) inside an empty Docker-based DBLab Engine thin clone with default settings.
- **Hardware and configuration disclosure:** Exact host hardware specs (CPU model, vCPU count, RAM, storage, and container resource limits) and `postgresql.conf` dumps were not recorded in the original chat sessions ([run 1](https://postgres.ai/chats/01924928-4727-78a4-a01a-c42e764f5466), [run 2](https://postgres.ai/chats/01925880-7a47-794d-a075-ef32768a5f1d)). Because millisecond planning times depend on host CPU speed and cache state, treat the timings below as directional observations for that container rather than a portable hardware baseline; buffer hit/read counts remain hardware-independent for the same PostgreSQL version and catalog layout.
- **Sampling:** Each plotted partition-count step reflects a single measurement (a fresh connection in run 1; two back-to-back `EXPLAIN (ANALYZE, BUFFERS)` calls in one connection in run 2), so run-to-run variance is not quantified. No benchmark was rerun for this update.
- **Modern PostgreSQL 17, 18, and 19 notes:**
  - **PostgreSQL 17:** Shows the same cold-relcache vs. warm-relcache pattern for this single-key lookup.
  - **PostgreSQL 18:** Commit `d69d45a5a` (CommitFest 3701) speeds up child `EquivalenceMember` lookups when many partitions survive pruning, but does not eliminate cold partition-descriptor builds in `partdesc.c`. Fast-path locking also scales with `max_locks_per_transaction` (default 64 slots instead of 16), reducing `LWLock:LockManager` contention for moderate partition counts -- though generic plans over hundreds of partitions can still overflow fast-path slots.
  - **PostgreSQL 19:** Retains the same per-backend relcache descriptor reuse and DDL invalidation rules. For new benchmarks on PG 17, 18, or 19, record exact minor version, CPU/RAM/OS, connection-pooler behavior, and repeated runs.

Once the instructions were received, the Postgres.AI assistant communicated with DBLab Engine to provide a database clone for Postgres 16 (empty, in this case; we can consider this as regular Postgres running in Docker), created the schema and started iterating, reporting intermediate results. After several minutes, we had all the numbers, and asked AI to visualize them:
<p align="center">
  <a class="blog-responsive-image-wrapper" href="/assets/blog/20241003_planning_time_vs_number_of_partitions__planning_and_exec_time_4.png" target="blank">
    <img src="/assets/blog/20241003_planning_time_vs_number_of_partitions__planning_and_exec_time_4.png" alt="Planning and execution time vs. number of partitions in Postgres 16" />
  </a>
</p>

As we can see, the planning time grows linearly with the number of partitions, and in this environment, for this schema and query, a thousand partitions gives us 12+ ms for planning time. This is significant. On purpose, we used a primary key lookup query, to emphasize that the execution time remains very low, sub-millisecond (and it wouldn't change much with larger data sets, thanks to B-tree indexes). For 1,000 partitions, execution time was 0.354 ms, while planning time reached 12.435 – 35 times higher than execution time! And, as PostgresFM listeners know very well, we didn't forget to look at `BUFFERS`, which is also reported for the planning stage – we have linear growth here as well:
<p align="center">
  <a class="blog-responsive-image-wrapper" href="/assets/blog/20241003_planning_time_vs_number_of_partitions__buffer_hits_and_reads_4.png" target="blank">
    <img src="/assets/blog/20241003_planning_time_vs_number_of_partitions__buffer_hits_and_reads_4.png" alt="Planning buffer hits and reads vs. number of partitions in Postgres 16" />
  </a>
</p>

Is 10-12 ms a significant overhead? For OLTP – web, mobile, AI apps interacting with humans – the answer is definitely YES. As we discuss in ["What is a slow SQL query?"](https://postgres.ai/blog/20210909-what-is-a-slow-sql-query), in OLTP cases, in general, 10ms for SQL query execution (including the planning phase) should be considered "not fast". This is because human users typically notice delays exceeding 100-200ms, and one request from a user to the app usually leads to the execution of multiple SQL queries.

## Explore it further
You can explore these results further and even modify the experiment using the Postgres.AI assistant below. Feel free to ask questions, suggest modifications, or dive deeper into specific aspects of the study.

<div style={{textAlign: 'center'}}>
    <AssistantWidget
        aiContext={"Fetch https://postgres.ai/chats/01924928-4727-78a4-a01a-c42e764f5466 and https://postgres.ai/blog/20241003-how-does-planning-time-depend-on-number-of-partitions\n" +
"Be prepared to replicate experiment in DBLab:\n" +
"- display the results in the following format: number of partitions: execution plan\n" +
"- generate 2-3 data points and show intermediate results to user, before continuing\n\n" +
"Answer the following question:\n"
        }
        hints={[
              {
                hint: 'TL;DR, please',
                prompt: 'TL;DR, please',
                type: 'common'
              },
              {
                hint: 'Would it be the same on Postgres 17?',
                prompt: 'Would it be the same on Postgres 17?',
                type: 'settings'
              },
              {
                hint: 'What type of partitioning was used?',
                prompt: 'What type of partitioning was used?',
                type: 'design'
              },
              {
                hint: 'What if we have 10k partitions?',
                prompt: 'What if we have 10k partitions?',
                type: 'performance'
              },
        ]}
    />
</div>

For example, when we initially conducted this experiment, PostgreSQL 17 wasn't available. Now that it's released and supported by both DBLab Engine and the Postgres.AI assistant, you can use the tool above to compare results across different versions or explore how recent optimizations might affect planning time with partitioned tables.

Don't hesitate to experiment – your curiosity might uncover interesting insights or inspire further research!

## Conclusions
It's pretty clear that the more partitions we have, the bigger the planning time.

Of course, this is a very trivial experiment, it's imperfect in many ways, defining potential future work:
- **Statistical significance**: each data point was measured only once, which is not statistically robust; for a more comprehensive analysis, multiple measurements should be taken for each number of partitions to account for variability.
- **Connection overhead**: current implementation of our AI system implies that every SQL is executed in a separate connection; the impact of fresh connections on system catalog caching wasn't considered here, but obviously some of those buffer hits for planning were related to the initial work with system catalogs performed for the very first planning event in a session.
- **Planning buffer hits vs. planning time**: while it's clear that both planning buffer hits and planning time were growing with the growth of the number of partitions, the relationship between those numbers needs further exploration. Additionally, we could explore more complex situations: for example, having many indexes might amplify the issue with growing planning time – because during planning, Postgres needs to lock *all* indexes and tables involved in planning, using `AccessShareLock`.
- **Plan complexity**: we explored only a trivial plan, searching for a single row by partition key. With more indexes defined on the table, and more sophisticated filtering, the overhead to the planning time might be even bigger, and different effects might be observed.
- **Solution exploration**: this post focused on demonstrating the issue rather than exploring solutions.

Speaking of solutions: if the number of partitions inevitably grows, one could consider using prepared statements to let Postgres cache plans, performing the planning operations much less often. However, for parameterized queries (`id = $1`) on partitioned tables, partition pruning shifts from planning time to executor initialization when a generic plan is used (whereas literal constants like `id = 1` can still be pruned at planning time even in a generic plan). This adds overhead to the execution phase, and in certain situations can lead to higher risks of `LWLock:LockManager` contention, an infamous performance cliff. Prepared statements might still be considered a valid solution in some cases, but their use requires thorough analysis. This topic of "partitioning + prepared statements" definitely deserves a separate discussion. For now, let's agree that keeping the number of partitions reasonable is a reliable baseline.

As a common operational heuristic, many teams start considering partitioning once a table grows past ~100 GiB -- though as the [PostgreSQL documentation](https://www.postgresql.org/docs/17/ddl-partitioning.html) notes, whether partitioning actually helps depends on the application's query patterns and maintenance needs (its general rule of thumb compares table size to the server's physical RAM, not a mandatory 100 GiB threshold). If you do partition and aim to keep individual partitions under ~100 GiB with up to 1,000 partitions, that already covers ~100 TiB.

Based on all of the above, let's derive two principles to follow when partitioning large tables:
1. <s>Prefer low number of partitions, stay below 1,000 or at least below 5-10k. If you need that many, monitor planning time e.g., holistically using `pg_stat_statements` (note that by default, it has `pg_stat_statements.track_planning` disabled – to track planning time, this needs to be enabled; it is worth studying potential overhead of it separately).</s> **UPDATE:** see the post extension below. While planning time still might be at risk with partition number growth, it's definitely not the case for trivial cases like one tested here. We recommend repeating the test with your own schema and workload.
2. At the same time, keep individual partition sizes, say, below 100 GiB.

## Update (2024-10-04): cold partition metadata versus reuse
As mentioned above, in our original test a new connection was established for each query. After this article was published, David Rowley pointed out that the conclusions in it look misleading:

<div style={{textAlign: 'center'}}>
  <blockquote class="twitter-tweet"><p lang="en" dir="ltr">I just want to highlight that these results are misleading. Almost all of the additional overhead you&#39;re getting with more partitions is the repopulation of the partition descriptor in the relcache. This is because you&#39;re running 1 query before disposing of the backend.</p>&mdash; David Rowley (@davidrowley_pg) <a href="https://twitter.com/davidrowley_pg/status/1842092927390285928?ref_src=twsrc%5Etfw">October 4, 2024</a></blockquote>
</div>

Indeed, most heavily-loaded systems use connection pooling, so once a backend has built the partition descriptor for a parent table, subsequent queries on that same parent reuse it from relcache. Keep in mind that PostgreSQL caches partition descriptors per parent relation in each backend (`partdesc.c`) and invalidates them on partition DDL (`CacheInvalidateRelcache(parent)` in `heap.c:3558`), so a pooled backend still pays the rebuild cost on the first query touching a given parent table and again after adding, attaching, or detaching partitions.

To explore the behavior of the second query, I entered into the Postgres.AI Assistant widget integrated to the post:

> Let's repeat the experiment, but this time run double EXPLAIN in one call: `explain ...; explain ...;`. And take metrics for both of them. We'll need to closely look at both of them separately because we suspect that the second EXPLAIN in each case is supposed to have much lower overhead both for planning time and planning buffer hits+reads, because the very first query in each session. Let's do only one iteration at a time: first only 0 and 100 partitions, then discuss and continue with 200 and so on.
> Clarify SQL you're going to use.
> Don't forget to test the case with 0 partitions.
> Also, keep in mind we need `explain ..; explain ...;` in a single call!

Here is that session: https://postgres.ai/chats/01925880-7a47-794d-a075-ef32768a5f1d.

And as David pointed out, the overhead goes away, so **the planning time stays below 0.1 ms even when we have 1,000 partitions**!
<p align="center">
  <a class="blog-responsive-image-wrapper" href="/assets/blog/20241003_planning_time_vs_number_of_partitions__planning_and_exec_time_2nd_explain.png" target="blank">
    <img src="/assets/blog/20241003_planning_time_vs_number_of_partitions__planning_and_exec_time_2nd_explain.png" alt="Planning and execution time vs. number of partitions in Postgres 16" />
  </a>
</p>

And looking at the `BUFFERS` output on the second `EXPLAIN (ANALYZE, BUFFERS)`: planning itself used **0 buffer hits** (PostgreSQL omits the separate `Planning:` buffer section in `explain.c:621-623` when planning incurs zero buffer operations), while the constant 3 shared hits (`3 * 8 KiB = 24 KiB`) shown in the chart below belong to the `Index Scan` execution node itself, regardless of the number of partitions for this simple case:
<p align="center">
  <a class="blog-responsive-image-wrapper" href="/assets/blog/20241003_planning_time_vs_number_of_partitions__buffer_hits_and_reads_2nd_explain.png" target="blank">
    <img src="/assets/blog/20241003_planning_time_vs_number_of_partitions__buffer_hits_and_reads_2nd_explain.png" alt="Historical chart: the second EXPLAIN has 3 execution buffer hits, not planning hits" />
  </a>
</p>

This observation supports reusing connections when the same parent metadata remains valid; it does not promise that only a session's first query pays this cost. The historical chart above mislabels execution hits as planning hits: its three hits belong to the Index Scan, while planning reports zero buffer operations.



---

We encourage you [to experiment with the interactive AI assistant](#explore-it-further) provided in this post, explore how these findings apply to your specific use cases, and share your experiences with the wider Postgres community.

*Acknowledgments: We thank the people who participated in preparing the data for this blog post, reviewing it, iterating, and fixing: Vitaliy Kukharik, Dmitry Fomin, Bogdan Tsechoev, Tatiana Samokhvalova, Andrei Lepikhov, and Michael Christofides.*

[![pgTrue fact-check](https://pgtrue.postgres.ai/badge/01a25408-1348-775a-92ab-2aa335ba9a6f/radar.svg?v=13)](https://pgtrue.postgres.ai/shared/brief/01a25408-1348-775a-92ab-2aa335ba9a6f)

---

<TwitterEmbedScript />