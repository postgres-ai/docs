---
author: "Nikolay Samokhvalov"
date: 2024-01-27 23:21:12
publishDate: 2024-01-27 23:21:12
linktitle: "Postgres.AI Bot. Towards LLM OS for Postgres"
title: "Postgres.AI Bot. Towards LLM OS for Postgres"
weight: 0
image: /assets/thumbnails/postgres-ai-bot-announcement-2.jpg
tags:
  - Product announcements
  - Postgres.AI bot
  - AI
  - LLM
---

import { BlogFooter } from '@site/src/components/BlogFooter'
import { nik } from '@site/src/config/authors'
import { TwitterEmbedScript } from '@site/src/components/TwitterEmbedScript'

I'm happy to present our new product, [Postgres.AI Bot](https://postgres.ai/bot). It is powered by OpenAI's GPT-4 Turbo and is designed to help engineers improve their experience when working with PostgreSQL. This bot has a vast knowledge base with over 110,000 entries, including documentation, source code for different PostgreSQL versions, and related software like PgBouncer, Patroni, and pgvector. It also integrates expert articles and blogs.

In addition, the bot can conduct two types of experiments to verify ideas:
1. Single-session on thin clones provided by [Postgres.AI DBLab Engine](https://postgres.ai/docs/database-lab) to check SQL syntax and behavior of PostgreSQL planner and executor, and 
2. Full-fledged benchmarks (pgbench) on separate VMs in Google Cloud to study Postgres behavior under various workloads. For each iteration, 70+ artifacts are automatically collected and used by the bot to analyze and visualize experiment results.

Our ambitious goal for 2024 – conduct 1 million database experiments in both shared and dedicated environments, aiding both the bot's knowledge and the improvement of these projects, particularly in performance. To achieve this, we became a part of [Google Cloud's AI startup program](https://cloud.google.com/startup/ai?hl=en).

In this blog post, we discuss some details of how the bot is implemented, what it is capable of, share its first exciting achievements, and talk about the future.

<!--truncate-->

<aside className="article-corrections" aria-label="Article corrections">

<details open>
<summary>Corrections on <time dateTime="2026-12-25">2026-12-25</time>: Public records for the January 2024 benchmarks</summary>

On December 19 we wrote that the machine types, OS, PostgreSQL minor version, settings, scale factor, client counts, and duration of these benchmarks were missing. That was wrong. They are in public GitLab issues and CI job logs. The provenance section now has them, with TPS numbers and links.

We also added results from February 2024: `pg_stat_statements` has a large overhead on a 360-vCPU AMD machine too, so the problem is not specific to Intel. And we replaced "does not have this overhead" for `pg_stat_kcache` 2.2.3 with the measured numbers.

No benchmark was rerun.

</details>

<details>
<summary>Corrections on <time dateTime="2026-12-19">2026-12-19</time>: Benchmark provenance and reproducible pgbench harness</summary>

Added an explicit provenance and reproducibility note inside the "1 million database experiments" section detailing what data is missing from this January 2024 announcement (expired GitLab job artifacts, exact GCP machine types, kernel and OS versions, exact PostgreSQL 16 minor build, `postgresql.conf` settings, `pgbench` scale factor and client/thread counts, run duration, and repeated-run variance). Added a self-contained `pgbench` protocol so readers can test `pg_stat_statements` contention on PostgreSQL 16, 17, 18, or 19 in their own environment.

No benchmark has been rerun and no new grade is claimed; the live pgTrue report below is unchanged.

</details>

<details>
<summary>Round 2 clarification on <time dateTime="2026-12-12">2026-12-12</time>: Historical experiment provenance</summary>

Distinguished the original experiment reports from reproducible benchmark evidence.

**Measurement scope:** The latency, throughput, and hardware comparisons in this January 2024 announcement are historical exploratory observations, not a controlled reproducible benchmark or a current Intel-versus-AMD recommendation. The linked example job's artifacts have expired; this article does not retain the matching exact PostgreSQL builds, full settings, dataset, commands, and repeated-run results. The FlameGraphs illustrate hypotheses to investigate, not proof of a general hardware effect. Reproduce on a pinned environment with repeated matched trials before drawing a performance conclusion.

Earlier “Removed” excerpts below are a historical correction record, not current advice or executable instructions.

</details>
<details>
<summary>1 correction made on <time dateTime="2026-12-08">2026-12-08</time></summary>

<p className="article-corrections-topic">Supported PostgreSQL major version range (January 2024 vs. current)</p>
<div className="article-corrections-pair">
<div className="article-corrections-removed">

**− Removed**

Described PostgreSQL 12 to 16 as "currently supported" without tying that range to the January 2024 publication date.

</div>
<div className="article-corrections-added">

**+ Added**

Dated the 12-16 range to January 2024 and added a version note: PostgreSQL 12 has since reached end of life (12.22) and newer majors including PostgreSQL 17 and 18 have shipped; check the [PostgreSQL versioning policy](https://www.postgresql.org/support/versioning/) and the live environment for currently offered versions.

</div>
</div>

Verified against PostgreSQL release notes (`release-12.sgml`, `release-18.sgml`) and the [pgTrue audit](https://pgtrue.postgres.ai/shared/brief/01a2544b-1746-747d-886c-f7a2376dbd96).

</details>
</aside>

## Concept
GPT-4, launched in March 2023, opened up new possibilities across various fields. Our mission at Postgres.AI is to enhance the experience of working with Postgres for engineers, making it faster to become proficient.

Typically, it takes about 10 years to become a "Postgres expert", and I always said this should not be so. Prior to 2023, we developed several tools to address this challenge, with DBLab Engine being the key one. This tool facilitates database branching and allows engineers to develop and test with full-size, cost-effective writable Postgres clones. With a full-size writable database in hand, any engineer can start learning SQL and Postgres aspects drastically faster.

With LLM, we can go even further. Much further.

The concept is straightforward: any question an engineer has can be answered by the LLM, but we need to ensure the answers are reliable and grounded, we need to minimize the risks of false positives (a.k.a. "hallucinations"). This is where RAG – [retrieval augmented generation](https://ai.meta.com/blog/retrieval-augmented-generation-streamlining-the-creation-of-intelligent-natural-language-processing-models/) – comes in. Our RAG knowledge base (RAG KB), currently with over 110,000 items, includes documentation, source code, and high-quality how-to articles for Postgres and its major software.

In November 2023, Andrej Karpathy released an insightful [1-hour introduction video](https://www.youtube.com/watch?v=zjkBMFhNj_g), where he discussed the concept of "LLM OS":

<div style={{textAlign: 'center'}}>
  <blockquote class="twitter-tweet"><p lang="en" dir="ltr">LLM OS. Bear with me I&#39;m still cooking.<br/><br/>Specs:<br/>- LLM: OpenAI GPT-4 Turbo 256 core (batch size) processor @ 20Hz (tok/s)<br/>- RAM: 128Ktok<br/>- Filesystem: Ada002 <a href="https://t.co/6n95iwE9fR">pic.twitter.com/6n95iwE9fR</a></p>&mdash; Andrej Karpathy (@karpathy) <a href="https://twitter.com/karpathy/status/1723140519554105733?ref_src=twsrc%5Etfw">November 11, 2023</a></blockquote>
</div>

This sparked our "aha" moment. It perfectly aligned with what we were already working on: placing LLM at the core, surrounded by tools to streamline various tasks for Postgres engineers. These tasks include checking documentation, delving into source code when necessary, testing SQL queries across different Postgres versions, reproducing bugs, and conducting benchmarks. Inspired by this, we started prototyping *LLM OS for Postgres*.

## Fundamental principles
In developing this system, we adhere to two critical consulting principles I established during my Postgres consulting career.

### Consulting principle #1: High-quality sources
We always need to rely on reliable sources of knowledge. These include:
- **Documentation:** The Postgres documentation is nearly flawless.
- **Source Code:** The quality here is considered perfect for our purposes. Despite any bugs, inspecting the source code is invaluable for understanding the inner workings. The Postgres source code is notably well-commented and includes comprehensive READMEs.
- **Credible articles and blog posts:** Only from verified authors.

Transparency about our knowledge sources is crucial. We always credit the author and provide links to original materials. This practice is not just about respect; it also builds trust. Basing our reasoning on such solid foundations convinces others more effectively.

### Consulting principle #2: Verification with DB experiments
A fundamental approach is to always question ideas and verify them through experimentation. This is particularly important to me. Establishing trust, especially at the beginning of a working relationship, can be challenging. Demonstrating concepts through experiments has consistently aided in building this trust.

It has always been important to validate my own ideas, which often led to refinements or the discovery of flaws. 

Although experiments are enriching, they usually require significant effort. This challenge is addressed through automation. Our new Postgres.AI bot elevates experimenting with Postgres to a new level, saving considerable time and resources.

### IVO – immediately validatable output
Another principle is one of the first lessons we have learned at Google AI Startup school, from [Zack Akil](https://www.zackakil.com/): if the system you're building has IVO – immediately validatable output – then you're on a right path. It means that the generative AI (GenAI) output should be possible to quickly and easily validate. This idea is close to [the Shift-left testing concept](https://en.wikipedia.org/wiki/Shift-left_testing), and it is fully aligned with the 2nd consulting principle above.

This principle leads to two important conclusions for our case:
1. Users who understand the risks of false positives in LLM answers (called "hallucinations" in the field of GenAI) and are ready to iterate achieve much better results. Therefore, our goal is to explain this to our users and offer them paths to iterate conveniently.
2. LLM assistant systems working with programming code (such as [GitHub Copilot](https://github.com/features/copilot)) follow the IVO principle relatively easy, because it is usually not difficult to verify the generated code or code changes – it doesn't take time. But for the field of databases, there is "statefulness": to verify an idea reliably, we need to deal with large, realistic data sets. **Postgres.AI's own solution to this problem is database branching provided by [DBLab Engine](https://github.com/postgres-ai/database-lab-engine)** – with it, the bot can iterate, obtaining clones/branches of multi-terabyte datasets in a few seconds, without extra costs at all.

## Architecture
Here is a simple overview of the bot's system, followed by some specifics:

<p align="center">
  <img src="/assets/blog/20240127-postgres-ai-bot-arch-7-light.png" alt="Postgres.AI bot architecture"/>
</p>

At the heart of the system, we have the LLM with "superprompt" (a standardized prompt used in all conversations for consistency), and the bot's main module written in Python. When choosing LLM, we decided to use the best currently available on the market: GPT-4 Turbo, in conjunction with OpenAI's [Assistants API](https://platform.openai.com/docs/assistants/overview). This provides a state machine where each active conversation is in one of several states (or `status`; see [the docs](https://platform.openai.com/docs/api-reference/runs/object#runs/object-status)), such as `queued`, `in_progress`, `requires_action`, and others.

A key state is `requires_action`. In this state, the Assistant API is waiting for a response from the bot's main module, which can execute various functions. Currently, we have these:
- `get_extra_content` – the primary RAG function for searching the RAG KB and compiling results.
- `debug_mode` – toggles debug mode on or off for a conversation thread.
- `run_db_experiment_shared_env` – conducts a database experiment in a shared environment (DBLab clone).
- `run_db_experiment_dedicated_env` – executes a database experiment in a dedicated environment (benchmark).
- `run_db_experiment_wait` – waits till the end of ongoing experiment and analyze results.
- `make_a_plot` – visualizes experiment results.
- `fetch_whole_web_page` – retrieves entire web pages from specific domains for inclusion in responses (limited to specific websites only).

Each function is driven by its own prompt and parameters. Interestingly, the LLM decides which function to call at each conversation step, which can involve multiple calls for a single answer or no calls at all. Here is an example:

<p align="center">
  <img src="/assets/blog/20240127-postgres-ai-bot-example1.png" alt="Postgres.AI bot example 1" />
</p>

In this case:
- The query was to find docs and source code for `pg_stat_statements` in PostgreSQL 16. The bot correctly interpreted the jargon words I used.
- A request for debug mode was also identified, though the request was not explicit.
- Consequently, it triggered three functions: `debug_mode`, followed by two `get_extra_content` calls.
- The bot, guided by the "superprompt", suggested testing changes and offered to conduct an experiment, potentially exploring the impact of `pg_stat_statements.track_utility = on` for certain workloads.

## Retrieval Augmented Generation (RAG)
RAG is implemented using these components:
- Database: Postgres and [pgvector](https://github.com/pgvector/pgvector), running on Google Cloud's GKE.
- API: [PostgREST](https://postgrest.org/en/stable/) provides a convenient and efficient way to turn our Postgres database into a RESTful API. This allows for seamless interaction and data retrieval.
- Custom Crawler and Scraper: These tools are designed to methodically collect and process a wide range of materials. This includes the documentation and source code for Postgres and related software like PgBouncer, pgBackRest, WAL-G, Patroni, pgvector. This ensures that our knowledge base is comprehensive and up-to-date.
- Vectorizer: using OpenAI API, it generates vectors for all content pieces, they are used in pgvector's similarity search.

### Similarity search
For current size of the knowledge base, we are satisfied with performance of similarity search pgvector provides – and there is big room for growth: we still use [IVFFlat](https://github.com/pgvector/pgvector?tab=readme-ov-file#ivfflat) and older version of pgvector. We plan to upgrade and start using [HNSW](https://github.com/pgvector/pgvector?tab=readme-ov-file#hnsw) before the KB reaches 1M entries. We also in talks with the Timescale team who develop their own solution, [Timescale Vector](https://www.timescale.com/blog/how-we-made-postgresql-the-best-vector-database/?utm_campaign=vectorlaunch&utm_source=timescale-ai&utm_medium=direct&utm_content=timescale-ai), providing additional features for performance.

### Mailing lists
After we launched alpha 1, we received multiple requests to include mailing lists to the KB. It makes sense: a lot of deep discussions, recipes, pieces of advice, bug reports – all this is present in the Postgres mailing list archives. It is not uncommon for a Postgres expert to search in mailing lists when troubleshooting some issue.

We're working on adding mailing list archives to the RAG KB. A challenging part of it is the level of trust that UGC has in general – unlike docs and source code, messages from places the mailing lists and similar other places are of unknown quality (unless we know it was Tom Lane speaking). To mitigate this, we start dividing content into groups:
- the highest level of trustworthiness: source code
- high level: docs, verified posts and articles, messages from well-known people
- unknown level: anything else

### Authorship
From very beginning, being author of various posts and articles myself, I realized the problem of authorship. Thus, we developed a special approach for those who create great content related to Postgres:
1. Our promise is that the bot, when using some content such as a blog post, mentions the author and provides a link to the original page – unlike "bare" ChatGPT that "remembers something" about the material and never mentions where it learned it from. This is possible thanks to RAG KB and embeddings.
2. For blog posts and articles, we use the content only after explicit permission from the author.

Here is [an example](https://postgres.ai/chats/018d42c9-3a42-7c6d-a72e-364a7651fc1c) where the bot uses my own post:

<p align="center">
  <img src="/assets/blog/20240127-postgres-ai-bot-example2.png" alt="Postgres.AI bot example 2"/>
</p>

This approach is fully aligned with the first consulting principle we discussed above.

We started with these great sources:
- [CYBERTEC blog](https://www.cybertec-postgresql.com/en/blog/) – perhaps, the biggest source of Postgres howto articles, strongly oriented on practical tasks (I use it myself in my work for many years)
- [OnGres blog](https://ongres.com/blog/) – our partner, building great stuff such as StackGres
- Individual authors creating awesome content: [Haki Benita](https://hakibenita.com/), [Franck Pachot](https://dev.to/franckpachot).

## Database experiments
To implement the second consulting principle, Verification, we decided to build two types of automation.

### Shared-environment experiments
To check SQL or planner behavior, when one or two database connections are enough, it is ideal to conduct the experiment in a shared environment using thin clones provided by [Postgres.AI DBLab Engine](https://postgres.ai/docs/database-lab). At publication (January 2024), we had 5 DBLab Engines set up for each Postgres major version supported at that time (from 12 to 16), and the bot could request a new clone at any time, taking ~1s using [copy-on-write](https://en.wikipedia.org/wiki/Copy-on-write) for data. (PostgreSQL 12 has since reached end of life and newer major versions including PostgreSQL 17 and 18 have shipped -- check the [PostgreSQL versioning policy](https://www.postgresql.org/support/versioning/) and the live environment for currently offered versions.)

### Dedicated-environment experiments
To study Postgres as a whole, to analyze the behavior of all its components such as the buffer pool, lock manager, we need experiments on separate VMs in GCP. Machine provisioning and software installation are managed by [Autobase](https://github.com/vitabaks/autobase) (formerly postgresql_cluster); it installs the needed version of Postgres, [Patroni](https://github.com/zalando/patroni), various extensions, including those used for observability. Experiments are conducted using `pgbench` or `psql`, depending on the needs. Optionally, the bot can request installation of arbitrary software, compile a patched version from source code, tune Postgres, and much more. Although postgresql_cluster can provision a Patroni cluster consisting of multiple nodes, experiments are currently limited to only one node, the primary. An experiment can consist of multiple iterations. Before each iteration, caches (both page cache and Postgres buffer pool) are automatically flushed and cumulative statistic system is reset. After each iteration, artifacts are automatically collected and stored in the PostgresAI database, for further analysis.

All automation is done via GitLab pipelines. For each experimentation step, we collect 70+ artifacts such as information about machine, Postgres version, all settings, content of all `pg_stat_***` views. You can find an example in [this GitLab pipeline's data](https://gitlab.com/postgres-ai/postgresql-consulting/tests-and-benchmarks/-/jobs/5969127912) (artifacts have since expired; the job page is still available).

## Google Cloud AI Startup Program
Recently, Postgres.AI was accepted to [Google Cloud's AI startup program](https://cloud.google.com/startup/ai?hl=en), receiving $350k in cloud credits, as well as access to other benefits. This is a great help for us, allowing us to move faster in bot development, research, and knowledge base growth.

## 1 million database experiments
We have started the "1 million database experiments" project. We have already conducted several hundred experiments and currently are preparing to expand in various areas:
- study Postgres planner behavior (various versions, settings, workloads)
- compare Postgres performance on different platforms (e.g., Intel, AMD, and ARM), operation systems, file systems, and so on
- understand the overhead of using various extensions, especially observability tools like pg_stat_statements
- benchmark various Postgres-related open-source tools in the areas such as connection pooling, backups, message queue
- collect the database of various edge and corner cases, demonstrating potential issues – for example, the behavior of subtransactions or LWLock:LockManager spikes. 

One of the very first results obtained was achieving 2 million TPS on a single Postgres 16 node running on 4th-gen AMD EPYC with 360 vCPUs:

<div style={{textAlign: 'center'}}>
  <blockquote class="twitter-tweet"><p lang="en" dir="ltr">2 million TPS<br/><br/>Postgres 16, SELECT-only pgbench (w/o prepared statements), 4th-gen AMD EPYC with 360 vCPUs in GCP <a href="https://t.co/vtu0WhlibN">{"https://t.co/vtu0WhlibN"}</a> <a href="https://t.co/3Ji89Ed90Z">pic.twitter.com/3Ji89Ed90Z</a></p>&mdash; PostgresAI (@postgres_ai) <a href="https://twitter.com/postgres_ai/status/1747690825709215793?ref_src=twsrc%5Etfw">January 17, 2024</a></blockquote>
</div>

When working on this, chatting with the bot, we have obtained 2 interesting findings:

First, we needed to remove extension pg_stat_kcache, which provides physical-level metrics (CPU, disk IO) for query analysis. The extension maintainers quickly reacted to this finding with a fix, which was released in version 2.2.3. With 200 clients, TPS went from 349,642 to 995,952 with the patch. Of course, we asked the bot to test it again:

<div style={{textAlign: 'center'}}>
  <blockquote class="twitter-tweet"><p lang="en" dir="ltr">🪄 Magic continues with <a href="https://twitter.com/postgres_ai?ref_src=twsrc%5Etfw">@postgres_ai</a> :<br/><br/>- <a href="https://twitter.com/Adrien_nayrat?ref_src=twsrc%5Etfw">@Adrien_nayrat</a> raises the question about pg_stat_kcache overhead<br/>- <a href="https://twitter.com/VKukharik?ref_src=twsrc%5Etfw">@VKukharik</a> shares details in <a href="https://t.co/YC3FmCiDqZ">{"https://t.co/YC3FmCiDqZ"}</a><br/>- <a href="https://twitter.com/rjuju123?ref_src=twsrc%5Etfw">@rjuju123</a> issues a fix in a few hours<br/>- <a href="https://twitter.com/VKukharik?ref_src=twsrc%5Etfw">@VKukharik</a> and <a href="https://twitter.com/postgres_ai?ref_src=twsrc%5Etfw">@postgres_ai</a> test with patch, success!<br/><br/>I explored the patch… <a href="https://t.co/dJyI2e4zPY">{"https://t.co/dJyI2e4zPY"}</a> <a href="https://t.co/TQaIvYUUBY">pic.twitter.com/TQaIvYUUBY</a></p>&mdash; Nikolay Samokhvalov (@samokhvalov) <a href="https://twitter.com/samokhvalov/status/1748424687808610633?ref_src=twsrc%5Etfw">January 19, 2024</a></blockquote>
</div>

The second issue is related to `pg_stat_statements`, standard de facto tool for query analysis in Postgres, used literally in every database we're dealing with. Surprisingly, working with the bot, we found out that in certain situations (when a lot of backends execute the same query), the performance overhead is drastically different on 4th-gen Intel Xeon Scalable ("Sapphire Rapids") and 4th-gen AMD EPYC. To understand this, we looked at FlameGraphs (details are in [this issue](https://gitlab.com/postgres-ai/postgresql-consulting/tests-and-benchmarks/-/issues/52); click on the FlameGraphs to explore them):

<p align="center">
  <img src="/assets/blog/20240127-postgres-ai-bot-pgss-intel-issue.png" alt="pg_stat_statements overhead on modern Intel vs. AMD" />
</p>

<p align="center">
  <a href="/assets/blog/20240127_amd_with_pgss.perf.svg" target="blank">
    <img src="/assets/blog/20240127_amd_with_pgss.perf.svg" alt="FlameGraph showing pg_stat_statements overhead on 4th-gen AMD EPYC" />
  </a>
</p>

<p align="center">
  <a href="/assets/blog/20240127_intel_with_pgss.perf.svg" target="blank">
    <img src="/assets/blog/20240127_intel_with_pgss.perf.svg" alt="FlameGraph showing pg_stat_statements overhead on 4th-gen Intel Xeon Scalable" />
  </a>
</p>

As we can see, on Intel, a lot of time is spent on `s_lock`. (Update: one month later, we saw a large overhead on AMD too, with more vCPUs. On `c3d-standard-360` with 400 clients, TPS went from 2,297,697 to 921,181 with `pg_stat_statements`, see [Issue 53](https://gitlab.com/postgres-ai/postgresql-consulting/tests-and-benchmarks/-/issues/53).) This issue needs further investigation and discussion; I briefly discussed it with several Postgres contributors, and two of them independently expressed an idea to implement sampling for `pg_stat_statements`.

### Experiment provenance and how to reproduce

These are exploratory benchmarks from January 2024. The CI artifacts have expired, but the job logs are public, and they have the exact commands and the `pgbench` output. In all tests, `pgbench` ran on the same VM as Postgres, with one run for each client count, and TPS is what `pgbench` reported without the initial connection time.

**1. 2 million TPS** ([job log](https://gitlab.com/postgres-ai/postgresql-consulting/tests-and-benchmarks/-/jobs/5950662698), [chat](https://postgres.ai/chats/018d1878-a9bd-7734-95bb-f3ef73cdb077), January 17, 2024)
- **VM:** `c3d-standard-360` (360 vCPU, AMD EPYC 9B14, 1,440 GB RAM), 100 GB persistent disk, Ubuntu 22.04, kernel 6.2.0-1019-gcp.
- **PostgreSQL:** 16.1, `pgbench` 16.1.
- **Settings:** defaults of the [`postgresql_cluster` playbook](https://github.com/vitabaks/postgresql_cluster/blob/4d383deccfb59df3118aa73927fa85d246d8d835/vars/main.yml): `shared_buffers` = 25% of RAM, `max_connections = 500`, `huge_pages = try`, `jit = off`. Preloaded: `pg_wait_sampling`.
- **Data:** `pgbench -i -s 100`.
- **Workload:** `pgbench -c $c -j $c -S -T 300`.

| Clients | 1 | 50 | 100 | 150 | 200 | 250 | 300 | 350 | 400 | 450 |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| TPS | 12,609 | 658,606 | 1,106,582 | 1,215,021 | 1,265,285 | 1,581,914 | 1,872,156 | **2,180,922** | 2,124,461 | 2,081,144 |

A [10-minute series](https://gitlab.com/postgres-ai/postgresql-consulting/tests-and-benchmarks/-/jobs/5913883227) on the same machine type six days earlier had its peak at 350 clients too: 2,514,577 TPS.

**2. `pg_stat_kcache` before and after the patch** ([job log](https://gitlab.com/postgres-ai/postgresql-consulting/tests-and-benchmarks/-/jobs/5969127910), January 19, 2024)
- Same machine type, OS, PostgreSQL version, playbook, and scale factor, with a 1,000 GB persistent disk. Preloaded: `pg_stat_statements`, `auto_explain`, `pg_stat_kcache`, `pg_wait_sampling`.
- **Workload:** `pgbench -S -P 10 -T 600 -c 200 -j 200`.
- **Result:** 349,642 TPS before the patch and 995,952 TPS after it.
- The [report for the maintainers](https://github.com/powa-team/pg_stat_kcache/issues/41) has an archive with full settings, logs, and wait event profiles from an earlier run.

**3. `pg_stat_statements` on Intel and AMD** ([Issue 52](https://gitlab.com/postgres-ai/postgresql-consulting/tests-and-benchmarks/-/issues/52), January 2024)
- **VMs:** `c3-standard-176` (176 vCPU, Intel Xeon Platinum 8481C, 704 GB RAM) and `c3d-standard-180` (180 vCPU, AMD EPYC 9B14, 720 GB RAM), 10 TB SSD persistent disk, Ubuntu 22.04.
- **PostgreSQL:** 16 from the official repository (16.1 was the current minor version).
- **Settings:** `shared_buffers = 128GB`, `max_connections = 2000`, the rest is default.
- **Data:** `pgbench -i -s 1000`.
- **Workload:** `pgbench -j $c -c $c -S -T120 -n -P10`, 1 to 600 clients.
- **Result:** the TPS chart, FlameGraphs, and `perf stat` output are in the issue.

In February 2024, we ran a similar test with 10-minute runs, scale factor 1000, and PostgreSQL 16.1 ([Issue 53](https://gitlab.com/postgres-ai/postgresql-consulting/tests-and-benchmarks/-/issues/53)):

| Machine | Clients | TPS without `pg_stat_statements` | TPS with it | Change |
|---|---:|---:|---:|---:|
| `c3-standard-176` ([log](https://gitlab.com/postgres-ai/postgresql-consulting/tests-and-benchmarks/-/jobs/6222513461)) | 200 | 1,406,538 | 335,246 | -76% |
| `c3-standard-176` | 400 | 1,131,254 | 246,415 | -78% |
| `c3d-standard-360` ([log](https://gitlab.com/postgres-ai/postgresql-consulting/tests-and-benchmarks/-/jobs/6223580223)) | 200 | 1,364,291 | 976,031 | -28% |
| `c3d-standard-360` | 400 | 2,297,697 | 921,181 | -60% |

To test `pg_stat_statements` spinlock contention on your own hardware with PostgreSQL 16, 17, 18, or 19:

```bash
# 1. Record host, OS, PostgreSQL version, and non-default settings
lscpu && uname -a
psql -d test -c "select version();"
psql -d test -c "select name, setting, unit from pg_settings where source <> 'default' order by name;"

# 2. Initialize the pgbench dataset (about 15 GB, it must fit in shared_buffers)
pgbench -i -s 1000 test

# 3. Run repeated SELECT-only simple-protocol trials (matching the non-prepared workload)
# Compare shared_preload_libraries = '' against shared_preload_libraries = 'pg_stat_statements'
# The contention needs many active backends, so use at least as many clients as vCPUs
# (max_connections must be higher than this number)
c=$(nproc)
for run in 1 2 3; do
  pgbench -S -n -c "$c" -j "$c" -T 120 -P 10 test
done
```

Collect `perf` profiles during steady state and compare medians across repeated matched trials before drawing CPU-vendor conclusions.

## Public by default
We strongly believe that Open Source plays key role in technological progress, and PostgreSQL, being one of the key projects in the Open Source ecosystem, should have more materials being open. If when talking to the bot, we produce an interesting result, it is worth sharing it with others (of course, if sensitive data is not involved into the discussion).

This is why by default, all communication is recorded to the Postgres.AI database and is publicly available, such as the example above: [https://postgres.ai/chats/018d42c9-3a42-7c6d-a72e-364a7651fc1c](https://postgres.ai/chats/018d42c9-3a42-7c6d-a72e-364a7651fc1c). Not only Q&A sessions with the bot – synthetic experiments (those not including sensitive data) are shared too.

## Paid version – "PRO"
We experiment with various business models. The first option we have developed is the "PRO" plan that currently costs $500/month ($300 with current promotional offer) and suits well for smaller teams.

It includes the following:
- private channel in Slack
- private communication
- up to 10 teammates can join the channel and participate in discussions with the bot
- high total limit on messages: 1,000 requests/month
- human support on the bot and Postgres-related topics with response time up to 3 business days

To learn more, please reach out to the team at bot@postgres.ai.

## First feedback
We have received very positive feedback from early adopters. Many of them are constantly checking the answers from the bot against answers provided by ChatGPT, noticing that the bot's answers are much more helpful and precise.

Worth mentioning that the quality of the *questions* our early adopters bring to the bot is extremely high – thanks to the fact that these engineers are experts themselves, from companies like AWS, EDB, GitLab, Timescale.

Some people look much forward and raise interesting ideas. Just a couple of them:
- ability to create a patch for Postgres (we plan to add this – a "hacker toolset")
- desire to have a similar system for all major open source ecosystems (we don't plan it, at least for now).

## Future plans
This post is already huge, so it wouldn't make sense to provide the long list of ideas and plans we have (it's growing like a snowball).

Instead, let me conclude with the idea that we see two big horizons that are going to define the development roadmap for the bot.

### Testing
All kinds of testing, related to databases. Think automated pull request reviews from database perspective, highlighting all potential issues: risks of long exclusive locks for schema changes, forgotten indexes or LIMIT in queries, SELECT+1 pattern. The bot detects potential issues, tests them in efficient environments, demonstrates to developers, explains, proposes fixes.

### Education
The best way to learn anything, including databases and SQL, is through practice. For databases and SQL, it means work with large datasets. This is solved by Postgres.AI DBLab Engine. With Postgres.AI bot, it will become possible to practice on large datasets, according to some plan and at convenient pace the user chooses. And if something is not clear, the bot would always explain.

## Join!
- Join the alpha testing program: https://postgres.ai/bot
- Reach out to me if you have ideas for collaboration: nik@postgres.ai

[![pgTrue fact-check](https://pgtrue.postgres.ai/badge/01a2544b-1746-747d-886c-f7a2376dbd96/radar.svg?v=13)](https://pgtrue.postgres.ai/shared/brief/01a2544b-1746-747d-886c-f7a2376dbd96)

---

<TwitterEmbedScript />