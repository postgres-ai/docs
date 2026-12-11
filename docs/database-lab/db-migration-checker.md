---
title: DB Migration Checker
sidebar_label: DB Migration Checker
hide_title: false
description: Automatically test Postgres DDL and DML migrations on full-size DBLab thin clones in CI/CD pipelines, detecting long locks and collecting pg_stat_* metrics.
keywords:
  - "DB migration in CI"
  - "Database Lab DB migration"
  - "Test DB migrations in CI/CD"
  - "Automated Postgres DDL testing in CI/CD"
  - "Automated DB migration testing in CI/CD"
---

DB Migration Checker runs pending database migrations against an ephemeral full-size DBLab thin clone in CI/CD, detects long-held locks, collects `pg_stat_*` artifacts, and destroys the clone when the run finishes.

## What it checks

- **Realistic execution:** Migrations run on a full-size clone (or masked copy) provisioned in seconds, catching slow table rewrites and index builds before production.
- **Lock duration guard:** Fails migrations that hold dangerous locks longer than `max_lock_duration` (10 seconds by default).
- **Execution artifacts:** Collects Postgres statistics (`pg_stat_*` views) and migration logs for review.
- **Isolated environment:** Runs migrations inside an isolated container against an ephemeral clone without touching production.

## Setup

1. Make sure DBLab Engine is running.
2. Download the example config to `~/.dblab/ci_checker/configs/ci_checker.yml` and edit it according to the [DB Migration Checker configuration reference](/docs/reference-guides/db-migration-checker-configuration-reference):

   ```bash
   mkdir -p ~/.dblab/ci_checker/configs

   curl -fsSL https://gitlab.com/postgres-ai/database-lab/-/raw/master/engine/configs/config.example.ci_checker.yml \
     --output ~/.dblab/ci_checker/configs/ci_checker.yml
   ```

3. Start the DB Migration Checker container (pin to the release tag matching your DBLab Engine):

   ```bash
   sudo docker run \
     --name dblab_ci_checker \
     --label dblab_control \
     --detach \
     --restart on-failure \
     --publish 2500:2500 \
     --volume /var/run/docker.sock:/var/run/docker.sock \
     --volume /tmp/ci_checker:/tmp/ci_checker \
     --volume ~/.dblab/ci_checker/configs:/home/dblab/configs \
     postgresai/dblab-ci-checker:<version>
   ```

4. In your migrations repository, add secrets `DLMC_CI_ENDPOINT` (your checker endpoint, exposed securely over HTTPS or private CI runner networking) and `DLMC_VERIFICATION_TOKEN`.
5. Add the [Database Lab GitHub Action](https://github.com/marketplace/actions/database-lab-realistic-db-testing-in-ci) to your workflow (or call the DBLab API / CLI directly from any CI system).

## Action parameters

- `commands` (list, required): migration commands to run on the clone
- `dbname` (string, optional): target database name
- `migration_envs` (list, optional): environment variables passed to the migration container
- `download_artifacts` (string, optional, default `"false"`): store collected artifacts
- `observation_interval` (string, optional, default `10`): metric sampling interval in seconds
- `max_lock_duration` (string, optional, default `10`): maximum allowed duration for dangerous locks in seconds
- `max_duration` (string, optional, default `"3600"`): maximum observation duration in seconds

## Supported migration tools

Any tool that connects to standard Postgres works, including Sqitch, Flyway, Liquibase, Rails Active Record migrations, Alembic, Prisma, and Django migrations. Pre-built Docker images are published at [`postgresai/migration-tools`](https://hub.docker.com/r/postgresai/migration-tools), or you can supply any custom Docker image that stays running while commands execute.
