---
authors: bogdan
date: 2025-07-21 00:00:00
publishDate: 2025-07-21 00:00:00
linktitle: "DBLab 4.0: instant database branching with O(1) economics"
title: "DBLab 4.0: instant database branching with O(1) economics"
weight: 0
image: /assets/thumbnails/dblab-4.0-blog.png
tags:
  - Product announcements
  - Launch Week
  - DBLab Engine
  - Database Lab Engine
---

import { BlogFooter } from '@site/src/components/BlogFooter'
import { bogdan } from '@site/src/config/authors'

The cost of experimentation determines the pace of innovation. In database development, this cost has traditionally been measured in hours and thousands of dollars per environment. DBLab Engine 4.0 changes this equation fundamentally with instant database branching.

New version delivers comprehensive database branching for Postgres with unique set of characteristics:
- Git-like semantics: branches are named pointers to snapshots
- `O(1)` baseline scaling for shared base storage and host compute while active clones fit within one instance (per-clone changed-block deltas and extra compute for heavy concurrency scale with workload)
- True open source (Apache 2.0 license)

<!--truncate-->

<aside className="article-corrections" aria-label="Article corrections">

<details open>
<summary>Round 2 clarification on <time dateTime="2026-12-12">2026-12-12</time>: ZFS prerequisite and clone-latency scope</summary>

Historical snapshots/branches require ZFS; LVM clones latest data only. The cited sub-two-second result is one 10 TiB example, not a measured bound across sizes.

**Measurement scope:** The clone latencies and cost table are historical reported observations and an illustrative pricing scenario, not a reproducible cross-size benchmark or current price quote. The article does not publish a complete matching hardware, PostgreSQL build, dataset, and timing harness for the latency figures. Measure clone readiness on your intended storage backend, sizes, and concurrency before setting CI timeouts.

Earlier “Removed” excerpts below are a historical correction record, not current advice or executable instructions.

</details>
<details>
<summary>7 corrections made on <time dateTime="2026-12-08">2026-12-08</time></summary>

<p className="article-corrections-topic">Scope O(1) cost scaling to shared base infrastructure</p>
<div className="article-corrections-pair">
<div className="article-corrections-removed">

**− Removed**

Described DBLab 4.0 unconditionally as offering "O(1) scaling for both storage and compute costs" and a "fixed price regardless of clone count."

</div>
<div className="article-corrections-added">

**+ Added**

Qualified that the shared base data copy and single DBLab host stay fixed (`O(1)` baseline) while workloads fit on one instance, whereas changed blocks retained per clone (including full table rewrites) and extra vCPUs for high concurrency scale with workload and should be budgeted separately.

</div>
</div>

<p className="article-corrections-topic">Fix branch name, clone port, and psql login flags in branching CLI recipe</p>
<div className="article-corrections-pair">
<div className="article-corrections-removed">

**− Removed**

Created branch `dev-migration1` then requested `--branch dev-migration` (missing `1`), hardcoded `-p 6001` (which can target another clone from the port pool), and omitted `-U postgres` and `-d <database-name>` from `psql`.

</div>
<div className="article-corrections-added">

**+ Added**

Matched `--branch dev-migration1`, replaced hardcoded port `6001` with `<clone-port>` retrieved from `dblab clone status migration-test`, and added `-U postgres -d <database-name>` to the `psql` command.

</div>
</div>

<p className="article-corrections-topic">macOS ARM64 Colima setup requires DBLab 4.1+</p>
<div className="article-corrections-pair">
<div className="article-corrections-removed">

**− Removed**

Linked the macOS Colima setup guide directly under DBLab 4.0 without noting its updated version requirement.

</div>
<div className="article-corrections-added">

**+ Added**

Added a version note: the linked macOS / ARM64 Colima setup guide now requires DBLab Engine 4.1 or later and a current Colima release.

</div>
</div>

<p className="article-corrections-topic">Qualify clone provisioning latency under concurrency and O(1) column meaning</p>
<div className="article-corrections-pair">
<div className="article-corrections-removed">

**− Removed**

Stated "2 seconds per clone, always" and labeled the scaling table column "Time to provision N clones" as `O(1)` without specifying concurrency.

</div>
<div className="article-corrections-added">

**+ Added**

Clarified that `<2 seconds` is single-user provisioning latency (reported for the cited 10 TiB example, not a bound across database sizes), while heavy concurrency increases queueing latency (up to ~30 seconds with 15 simultaneous users on a 10 TiB database, as reported later in this post). Relabeled the table column to "Provisioning time vs. database size" and advised sizing CI timeouts for expected concurrency.

</div>
</div>

<p className="article-corrections-topic">Reconcile Aurora db.r7i.2xlarge monthly rate and RAM in pricing note</p>
<div className="article-corrections-pair">
<div className="article-corrections-removed">

**− Removed**

Used `$846.80/month` per Aurora `db.r7i.2xlarge` in the cost table while writing `~$426/month` (and a `647 GiB RAM` typo) in the pricing footnote below it, without stating region or purchase term.

</div>
<div className="article-corrections-added">

**+ Added**

Aligned the pricing footnote with the table's On-Demand 730-hour/month assumption (`$846.80/month`, `64 GiB RAM`), added the Aurora storage rate (`$0.10/GiB/month`), fixed `$798,92` to `$798.92`, and noted that readers should verify current AWS rates for their region and purchase term.

</div>
</div>

<p className="article-corrections-topic">Clarify billed duration for the $730+/month RDS test environment cost</p>
<div className="article-corrections-pair">
<div className="article-corrections-removed">

**− Removed**

Listed "Pay $730+ for that single test environment (RDS)" for a migration test without stating the billed duration.

</div>
<div className="article-corrections-added">

**+ Added**

Clarified that `$730+/month` is the monthly On-Demand compute rate for a continuously running `db.r7i.2xlarge` RDS instance (plus storage); shorter-lived ephemeral instances cost their prorated runtime and storage duration.

</div>
</div>

<p className="article-corrections-topic">Single-clone PostgreSQL major upgrades shipped in DBLab 4.2+</p>
<div className="article-corrections-pair">
<div className="article-corrections-removed">

**− Removed**

Listed "Major upgrade as a feature" only under Future work.

</div>
<div className="article-corrections-added">

**+ Added**

Added an update note: DBLab 4.2+ supports in-place PostgreSQL major version upgrades on a single clone for upgrade rehearsals on production-like data.

</div>
</div>

Verified against [DBLab Engine docs](https://postgres.ai/docs/database-lab), the [macOS setup guide](https://postgres.ai/docs/dblab-howtos/administration/run-database-lab-on-mac), the [DBLab configuration reference](https://postgres.ai/docs/reference-guides/database-lab-engine-configuration-reference), PostgreSQL 17.5 `psql` documentation (`psql-ref.sgml`), and the [pgTrue audit](https://pgtrue.postgres.ai/shared/brief/01a2545a-54d3-7bc5-b43f-41d469e66e5c).

</details>
</aside>

In test environments, we now face three distinct workload types demanding fast and inexpensive full-scale database provisioning:
1. **Human developers** - ad hoc experimentation, query optimization, feature development
2. **CI/CD pipelines** - gets every change tested before production (e.g., schema changes), achieving 100% coverage for database changes
3. **AI agents** - massive parallel experimentation, trying hundreds to thousands of approaches

The third category is new and growing explosively. AI agents don't just need one or two test environments - they need hundreds or thousands of experimental databases, created and destroyed in rapid succession. Traditional database management makes this prohibitively expensive. With DBLab 4.0, the shared base storage and host cost stays fixed while experiments fit within the instance's compute and delta-storage capacity.

## Key concepts

Before diving into the new features, here's how DBLab's terminology maps to practical usage:

- **Snapshot** - static (read-only) state of database
- **Clone** - endpoint, PostgreSQL server, writable
- **Branch** - named pointer to snapshot (Git concept)

## What's new in 4.0

### 1. Snapshots on demand

**Storage prerequisite:** the historical-snapshot and branch workflows below require ZFS. LVM can clone only the latest data; it cannot return to an arbitrary retained historical snapshot. Choose the backend before relying on these workflows.

While DBLab has always created snapshots automatically, v4.0 gives control to users:

```bash
# Create a clone to work with
dblab clone create --branch main --id my-clone-id --username postgres --password <your-password>

# Connect to your clone using the port returned by `dblab clone create` and make some changes
psql -h localhost -p <clone-port> -U postgres -d <database-name>
...

# Create a snapshot from your clone to save your work
dblab commit --message "Added new indexes" --clone-id my-clone-id

# Now, you can destroy your clone to free up resources
dblab clone destroy --clone-id my-clone-id

# You or your team can return to that state by creating a new clone from the snapshot
dblab clone create --snapshot-id <snapshot-id> --id my-clone-id --username postgres --password <your-password>
```

**Why it matters**: This enables true experiment-centric development. Test risky changes in an isolated clone, save successful state in snapshots, and share work with your team. You're allowed to fail → allowed to learn, with ability to spawn new clones from retained snapshots on ZFS (LVM cloning is limited to the latest data).

And what's most important, multiple humans, CI pipelines, and AI agents can now test the result of your work *independently*.


### 2. Instant database branching

DBLab 4.0 introduces true database branches - named pointers to snapshots that you can create, switch, and manage just like Git branches. Here's how it looks like:
```
PGDATA (1 TiB) ━━━━●━━━━━━━━━━━━━━━━━●━━━━━━━━━━━━━━━● ← main branch
                   │                 │
                   └──● snapshot1.1  └──● snapshot2.1  ← experiment-branch
                      │                 
                      └──────● snapshot1.2             ← feature-branch
```

Example workflow:
```bash
# Create a new dev branch based on this snapshot
dblab branch --snapshot-id <snapshot-id> dev-migration1

# Create a clone from dev-migration1 to test migrations
dblab clone create --branch dev-migration1 --id migration-test --username postgres --password <your-password>

# Create a snapshot before making changes
dblab commit --clone-id migration-test --message "before migration"

# Inspect the port assigned to migration-test from DBLab's portPool, then run your migration
dblab clone status migration-test
psql -h localhost -p <clone-port> -U postgres -d <database-name> -f migration.sql

# Migration successful? Create a new snapshot
dblab commit --clone-id migration-test --message "after migration"

# Something went wrong? Reset clone to previous snapshot
dblab clone reset --snapshot-id <snapshot-id>
```

**Why it matters**: This makes database work close to what we already have in Git. For example, we can have a DBLab branch for each Git branch, and collaborate effectively.

### 3. Webhooks for automation

Integrate DBLab into your workflows with webhooks for major events. Add this to your [configuration](/docs/reference-guides/database-lab-engine-configuration-reference#section-webhooks-webhook-configuration):

```yaml
webhooks:
  hooks:
    - url: "https://monitoring.example.com/webhook/dblab"
      secret: "webhook-secret-token"
      trigger:
        - clone_create
        - clone_reset
    - url: "https://ci.example.com/api/v1/database-ready"
      trigger:
        - clone_create
```

**Why it matters**: This enables sophisticated CI/CD pipelines and ChatOps workflows, making database experimentation a first-class citizen in your development process. For instance, you can automate creation of REST API layer (think PostgREST, Supabase) for each clone.

### 4. macOS support

DBLab Engine 4.0 introduced macOS support using Colima, a lightweight Linux VM with ZFS modules installed inside the VM, giving you full database branching capabilities on macOS. Perfect for offline development, secure environments, or when you need local database experimentation without cloud dependencies.

**Update:** The linked [macOS setup guide](/docs/dblab-howtos/administration/run-database-lab-on-mac) now covers both Intel and Apple Silicon Macs and requires **DBLab Engine 4.1 or later** (and a current Colima release) for the ARM64 / Colima compatibility fixes.

**Why it matters**: Database development anywhere - on airplanes, in secure facilities, or offline.

### 5. Full refresh on demand

For logical mode, users can now initiate full refresh using API, CLI, or UI. This was one of the most requested features among DBLab 3.5 users, addressing the need for manual control over data synchronization when automatic refresh isn't sufficient.

```bash
# Trigger full refresh via CLI
dblab instance full-refresh
```

**Why it matters**: Gives teams complete control over when and how their data gets updated, ensuring they always work with the most relevant data for their specific testing scenarios.


## The O(1) revolution

Traditional database cloning scales linearly - double the developers, double the costs. DBLab changes the equation:

**Traditional approach - [O(N)](https://en.wikipedia.org/wiki/Time_complexity#Linear_time):**
- 10 developers need 10 database copies
- 1 TiB of data becomes 10 TiB of storage
- $8,477.6/month in cloud costs (10 × RDS db.r7i.2xlarge + storage)
- Hours of waiting multiplied by frustration

**DBLab approach - [O(1)](https://en.wikipedia.org/wiki/Time_complexity#Constant_time) baseline:**
- 10 developers share one DBLab instance
- 1 TiB of base data remains ~1 TiB (plus changed-block deltas retained by active clones)
- ~$800/month baseline for the shared host and base storage (excluding per-clone delta storage and any host scale-up if peak concurrent workloads exceed one instance)
- Under 2 seconds per clone for a single user (reported on 10 TiB, not established for every database size; up to ~30 seconds under heavy concurrency such as 15 simultaneous users on a 10 TiB database)

This changes how teams work with databases - every developer gets their own full-scale environment without paying per-copy base storage and compute.

**How different database cloning approaches scale**

| Approach | Provisioning time vs. database size | Shared base compute cost | Shared base storage cost |
|----------|-------------------------------------|--------------------------|--------------------------|
| **Traditional (thick) cloning** | O(N) | O(N) | O(N) |
| **EC2 + EBS volumes from snapshots** | O(N) | O(N) | O(N) |
| **RDS clones** | O(N) | O(N) | O(N) |
| **Aurora thin clones; Neon** | O(1) | O(N) | O(1) |
| **DBLab thin clones** | **O(1)** | **O(1)** | **O(1)** |

DBLab achieves `O(1)` baseline scaling across **all three dimensions** -- single-clone provisioning time independent of database size, shared base compute, and shared base storage -- while active clones fit within the shared host's capacity. (Batch readiness time for N clones still depends on request concurrency, queueing, and host capacity, so set CI readiness timeouts based on measured concurrency; likewise, budget changed-block deltas -- including full table rewrites -- and extra vCPUs if peak concurrency exceeds one instance.)


This comparison assumes developers do not limit themselves in experimentation with full-size databases, including true testing in CI and AI-driven workflows for development and testing.

**Real-world baseline cost example: 10 developers, 1 TiB database (base infrastructure, excluding per-clone deltas)**

| Solution type | Approach | Single-clone provisioning time | Base storage cost | Compute cost | Total |
|--------------|----------|-------------------|--------------|--------------|--------|
| **RDS thick clones** | Full copies (traditional) | hours (with warming up because of lazy load) | 1 TiB × 10 developers × $117.76 = $1,177.60 | 10 × db.r7i.2xlarge × $730 = $7,300 | **$8,477.60** |
| **RDS Aurora thin clones** | Aurora CoW storage, separate compute | minutes | ~1 TiB × $102.40 = $102.40 (plus IO costs) | 10 × db.r7i.2xlarge × $846.80 = $8,468 | **$8,570.40** (plus IO costs) |
| **DBLab branching** | CoW storage + shared compute | Illustrative: a few seconds; measure for this size/concurrency | ~1 TiB × $81.92 = $81.92 | 1 × r7i.2xlarge × $386 + DBLab SE $331 = $717 | **$798.92** |

The difference in base infrastructure cost is stark: DBLab's shared baseline is ~90% lower than 10 dedicated RDS instances, while the separately reported sub-two-second result came from a 10 TiB single-user trial, not this pricing scenario. Measure provisioning latency for the scenario you deploy.

*Pricing estimates assume On-Demand rates (730 hours/month) as of July 2025: RDS Postgres `db.r7i.2xlarge` (8 vCPU, 64 GiB RAM) at $730/month, RDS Aurora for Postgres `db.r7i.2xlarge` (8 vCPU, 64 GiB RAM) at $846.80/month (note: Reserved Instance pricing or other AWS regions will produce lower or different totals -- verify current rates for your region and purchase term), DBLab SE on `r7i.2xlarge` at $717/month ($386 EC2 + $331 DBLab SE), EBS gp3 storage at $0.08/GiB/month (1 TiB = $81.92/month), EBS gp2 at $0.115/GiB/month (1 TiB = $117.76/month), and Aurora storage at $0.10/GiB/month (1 TiB = $102.40/month). Table totals reflect base infrastructure and exclude storage for per-clone data changes and extra host capacity if peak concurrency exceeds one `r7i.2xlarge` instance.*

## Why instant matters: the experimentation bottleneck

Consider a typical development scenario: testing a complex migration on production-scale data. With traditional approaches:

- **Wait 2-4 hours** for thick clone provisioning
- **Pay $730+/month** if you keep a dedicated RDS test instance (`db.r7i.2xlarge` plus storage) running continuously (or pay prorated hourly compute plus storage for the test instance's billed lifetime)
- **Think twice** before trying alternative approaches
- **Share environments** between developers to control costs

This friction kills experimentation. Developers take fewer risks, test less thoroughly, and ship more conservatively.

Fast branching changes everything. Consider how teams work today:

**Without instant branching:**
- Wait hours for test environments
- Share staging databases to save costs
- Test directly on production (!)
- Delay experiments until "worth the wait"

**With instant DBLab branching:**
- Every developer gets their own branch for every feature
- QA can spin up isolated environments for each test scenario
- CI/CD pipelines can test migrations on full-scale data
- AI agents can explore hundreds of optimization paths in parallel

When creating a branch or a clone takes seconds on shared infrastructure without provisioning a separate full-size RDS instance per test, teams actually run those experiments.

<p align="center">
  <img
    src="/assets/blog/dblab-4.0-animation.gif"
    alt="DBLab 4.0: instant database branching with O(1) economics"
    width="80%"
    loading="eager"
  />
</p>

## Performance at scale

Testing with production workloads demonstrates:
- **Clone creation (single user)**: the cited 10 TiB single-user example reported &lt;2 seconds; this is not a measured bound across database sizes (concurrent requests queue and can take longer)
- **Snapshot creation**: O(1) operation regardless of database size
- **Branch switching**: Instant (pointer update only)
- **Concurrent users**: 15 users on 10 TiB database with up to 30-second clone creation under load (size readiness timeouts accordingly)

## Open source foundation

We're releasing DBLab Engine 4.0 under Apache 2.0, so teams can:
- Deploy on any infrastructure
- Customize for specific needs
- Avoid vendor lock-in
- Contribute improvements back to the community

Commercial support is available through:
- **DBLab SE (Standard Edition)**: Adds commercial support, monitoring, and compatibility images for managed PostgreSQL services (RDS, Aurora, CloudSQL, Heroku, Supabase, Timescale Cloud)
- **DBLab EE (Enterprise Edition)**: Full platform with user management, audit with SIEM, SSO, and enterprise features

## Future work
We're working on:

**1. Support logical replication:**

Continuously updated state in "logical" mode, like already implemented for "physical" mode. One disk (dataset) would be enough to have multiple snapshots.

**2. ZFS send/recv for instance synchronization:**

Support sync between DBLab instances, including sync from staging DBLab to local DBLab installed on laptops.

**3. Major upgrade as a feature:**

Support testing new Postgres versions in DBLab. **Update:** Starting in DBLab 4.2, single-clone in-place PostgreSQL major version upgrades are supported so teams can rehearse major upgrades on production-like data.

## Where to start

1. **Try the demo**: [demo.dblab.dev](https://demo.dblab.dev) (token: `demo-token`)
2. **Deploy DBLab SE**: [AWS Marketplace](https://aws.amazon.com/marketplace/pp/prodview-wlmm2satykuec) or [Postgres AI Console](https://console.postgres.ai)
3. **Install open source**: [How-to](https://postgres.ai/docs/dblab-howtos/administration/install-dle-manually)
4. **Enterprise inquiries**: Contact [team@postgres.ai](mailto:team@postgres.ai) for DBLab EE

---

DBLab 4.0 represents our vision of experiment-centric Postgres management fully realized. By making database environments as fluid and manageable as code, we're enabling teams to move faster while reducing risk.

[Get Started](https://postgres.ai/docs/database-lab) | [GitLab](https://gitlab.com/postgres-ai/database-lab) | [Join our Slack](https://slack.postgres.ai)

[![pgTrue fact-check](https://pgtrue.postgres.ai/badge/01a2545a-54d3-7bc5-b43f-41d469e66e5c/radar.svg?v=13)](https://pgtrue.postgres.ai/shared/brief/01a2545a-54d3-7bc5-b43f-41d469e66e5c)

<BlogFooter author={bogdan} />