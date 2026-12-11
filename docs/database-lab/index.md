---
title: DBLab Engine
description: "DBLab Engine documentation: instant copy-on-write PostgreSQL database branching and thin cloning for development, CI/CD, and AI-agent workflows."
sidebar_label: Overview
hide_title: false
slug: /database-lab
---

import useBaseUrl from '@docusaurus/useBaseUrl';

<img src={useBaseUrl('assets/database-lab/dblab.png')} width="256" align="right" vspace="20" hspace="20" />

## DBLab 5 guides (pre-release)

DBLab 5 is currently in pre-release (ZFS-only). No `pgai` build on npm has the DBLab 5 commands yet. Stable production setups run DBLab 4.2 (ZFS or LVM).

- [DBLab 5 overview](/docs/database-lab/dblab-5-overview)
- [DBLab 5 architecture](/docs/database-lab/architecture)
- [How to verify database migrations](/docs/database-lab/how-to-verify-migrations)
- [How to use embedded Joe](/docs/database-lab/how-to-use-embedded-joe)
- [How to run logical CDC and PII masking](/docs/database-lab/how-to-logical-cdc-and-masking)
- [How to pull and push ZFS snapshots with macOS](/docs/database-lab/how-to-zfs-pull-push-macos)
- [How to run PII-isolated Supabase previews](/docs/database-lab/how-to-supabase-pii-isolated)

## Tutorials and explanations
- [DBLab tutorial for any PostgreSQL database](/docs/tutorials/database-lab-tutorial)
- [DBLab tutorial for Amazon RDS Postgres](/docs/tutorials/database-lab-tutorial-amazon-rds)
- [Supported databases](/docs/database-lab/supported-databases)
- [DBLab UI](/docs/database-lab/user-interface)
- [Prometheus monitoring](/docs/database-lab/prometheus-monitoring)
- [Data masking](/docs/database-lab/masking)
- [DB Migration Checker](/docs/database-lab/db-migration-checker)
- [Telemetry](/docs/database-lab/telemetry)

## References
- [DBLab Engine components](/docs/reference-guides/database-lab-engine-components)
- [DBLab Engine API reference (OpenAPI 3.1 interactive)](/docs/reference-guides/database-lab-engine-api-reference)
- [PostgresAI CLI reference (`pgai dblab` and `pgai joe`)](/docs/reference-guides/postgresai-cli-reference)
- [PostgresAI MCP reference](/docs/reference-guides/postgresai-mcp-reference)
- [Client CLI reference (`dblab`)](/docs/reference-guides/dblab-client-cli-reference)
- [DBLab Engine configuration reference](/docs/reference-guides/database-lab-engine-configuration-reference)

## User guides
- [How to create DBLab clones](/docs/dblab-howtos/cloning/create-clone)
- [How to connect to DBLab clones](/docs/dblab-howtos/cloning/connect-clone)
- [How to reset DBLab clone](/docs/dblab-howtos/cloning/reset-clone)
- [How to destroy DBLab clone](/docs/dblab-howtos/cloning/destroy-clone)
- [Protect clones from manual and automatic deletion](/docs/dblab-howtos/cloning/clone-protection)
- [How to upgrade Postgres to a new major version in a DBLab clone](/docs/dblab-howtos/cloning/clone-upgrade)
- [How to install and initialize DBLab CLI](/docs/dblab-howtos/cli/cli-install-init)

## Overview
Explore the [DBLab Engine product page](/products/dblab_engine) and the [DBLab vs Aurora cloning & branching comparison](/compare/dblab-vs-aurora-cloning).

**DBLab Engine** – an open-source technology that is one of the core components of the DBLab / PostgresAI Platform, it implements instant cloning and database branching with constant time and money overhead.

DBLab Engine is used to build powerful, state-of-the-art development and testing environments, based on a simple idea: with modern thin cloning and database branching, it becomes possible to iterate 100x faster in development and testing. It is extremely helpful for teams of any size that want to achieve high development velocity and the most competitive "time to market" characteristics and save budgets on non-production infrastructure.

**DBLab Platform** (a.k.a. PostgresAI Console) is a paid SaaS offering developed and maintained by [PostgresAI](https://postgres.ai). It provides GUI, user management, permissions control, token management, audit, and more.

## DBLab Engine (open source)
DBLab Engine is distributed under Apache 2.0 license.

Repositories:
- GitLab: https://gitlab.com/postgres-ai/database-lab,
- GitHub https://github.com/postgres-ai/database-lab-engine (mirror).

> DBLab Engine code is hosted and developed on GitLab.com. Why? GitLab Inc. is our (PostgresAI) long-term client and early adopter (see [GitLab Development Docs](https://docs.gitlab.com/development/database/database_lab/)). GitLab has an open-source version. Last but not least: GitLab uses PostgreSQL.<br/><br/>
>However, nowadays, not many open-source projects are hosted at GitLab.com, unfortunately.<br/> ⭐️ Please support the project giving a star on GitLab! It's on [the main page of the DBLab Engine repository](https://gitlab.com/postgres-ai/database-lab), at the upper right corner:
>
>![Add a GitLab star](/assets/star.gif)
>
> You're welcome to add a GitHub star too – there is a mirror here: https://github.com/postgres-ai/database-lab-engine.

DBLab Engine includes the server with API with basic single-user authentication, UI, and client CLI.

As an example, cloning of 10 TiB PostgreSQL database takes less than 2 seconds when a single user is using the DBLab Engine instance, and up to 30 seconds when 15 users are working with it at the same time. Moreover, such cloning (called "thin cloning") does not increase budgets: on a single mid-size machine with a single physical copy of the database, it is possible to run dozens of thin clones simultaneously.

Thin cloning is possible thanks to [copy-on-write](https://en.wikipedia.org/wiki/Copy-on-write) capabilities provided by either [ZFS filesystem](https://en.wikipedia.org/wiki/ZFS) or [LVM2](https://en.wikipedia.org/wiki/Logical_Volume_Manager_%28Linux%29) (other options such as hardware-based support of thin cloning, can be developed thanks to the modular and open architecture of DBLab Engine).

Some problems that can be solved by using DBLab:

- help build independent development and testing environments involving a full-size database without extra time or money spent,
- provide temporary full-size database clones for SQL query optimization (see also: [Joe bot](https://postgres.ai/products/joe/), which works on top of DBLab),
- help verify database migrations (DB schema changes) and massive data operations.

### Features
- Works well both on-premises and in clouds.
- Thin provisioning in seconds thanks to copy-on-write (CoW) provided by [ZFS](https://en.wikipedia.org/wiki/ZFS) and a special methodology for preparing PostgreSQL database snapshots. There is also an option to use [LVM](https://en.wikipedia.org/wiki/Logical_Volume_Manager_%28Linux%29) instead of ZFS.
- Unlimited size of databases (Postgres database size [is unlimited](https://www.postgresql.org/docs/current/limits.html), ZFS volume can be up to 21^28 bytes, or [256 trillion yobibytes](https://en.wikipedia.org/wiki/ZFS)).
- Supports PostgreSQL from version 10 up to the most recently released version.
- Thin cloning takes only a few seconds, regardless of the database size.
- REST API.
- Client CLI included.
- UI included in all versions.
- Automated deletion of clones after a specified number of minutes of inactivity (configurable), and an optional retention policy that expires unused branches and snapshots (4.2+).
- Protection from deletion, to avoid automated and accidental deletions, for clones, branches and snapshots.
- Postgres major version upgrade of a single clone in place, to rehearse an upgrade on production-like data (4.2+).
- Continuously updated original copy of data is supported.
- Multiple snapshots to allow provisioning of various versions of the database.
- Custom PostgreSQL Docker images to work with extended PostgreSQL setups (extensions, additional tools, or even modified PostgreSQL engine).

### Paid versions: DBLab SE and EE
DBLab Engine is also packaged in two paid offerings:
- **DBLab SE (Standard Edition)** – standalone DBLab Engine, installed via [PostgresAI Console](https://postgres.ai/docs/dblab-howtos/administration/install-dle-from-postgres-ai) or [AWS Marketplace](https://aws.amazon.com/marketplace/pp/prodview-wlmm2satykuec), ideal for small to mid-size teams. It extends the free open-source option with commercial support and compatibility with various Postgres flavors such as AWS RDS and RDS Aurora, GCP CloudSQL, Heroku, Supabase, Timescale Cloud, PostGIS.
- **DBLab EE (Enterprise Edition)** – full-fledged solution that includes enterprise features like unified control plane, user management, comprehensive audit capabilities, SSO, holistic query optimization workflows, and more.

Version comparison and pricing info – see the [DBLab pricing](https://postgres.ai/pricing) page.

You can install DBLab SE using these options:
- [PostgresAI Console](https://postgres.ai/docs/dblab-howtos/administration/install-dle-from-postgres-ai)
- [AWS Marketplace](https://aws.amazon.com/marketplace/pp/prodview-wlmm2satykuec)

For DBLab EE inquiries, reach out to the PostgresAI team: **<a href="mailto:contact@postgres.ai">contact@postgres.ai</a>**.


### More
- [Repository](https://gitlab.com/postgres-ai/database-lab)
- [Issue tracker](https://github.com/postgres-ai/database-lab-engine/issues) (for bug reports, feature proposals)
- [Slack](https://slack.postgres.ai/)
