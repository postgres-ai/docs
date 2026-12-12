import React from "react"
import Layout from "@theme/Layout"
import Link from "@docusaurus/Link"
import JsonLd, { ORGANIZATION } from "@site/src/components/JsonLd"
import { RepoCard } from "@site/src/components/RepoCard"
import { DblabEibCounter } from "@site/src/components/DblabEibCounter/DblabEibCounter"
import styles from "./styles.module.css"

const DBLAB_JSON_LD = {
  "@type": "SoftwareApplication",
  name: "DBLab Engine",
  url: "https://postgres.ai/products/dblab_engine/",
  description:
    "Fast thin database branching and cloning in seconds (after initial seeding) for compatible PostgreSQL 10+ databases, with fixed storage and compute costs for development, testing, and CI/CD.",
  applicationCategory: "DeveloperApplication",
  license: "https://www.apache.org/licenses/LICENSE-2.0",
  sameAs: ["https://github.com/postgres-ai/database-lab-engine", "https://gitlab.com/postgres-ai/database-lab"],
  publisher: ORGANIZATION,
}

const START_URL = "https://console.postgres.ai/"
const DOCS_URL = "/docs/database-lab"
const AWS_URL = "https://aws.amazon.com/marketplace/pp/prodview-wlmm2satykuec"
const GITHUB_URL = "https://github.com/postgres-ai/database-lab-engine"

type LinkItem = { label: string; to: string }

const BENEFITS: { title: string; body: React.ReactNode }[] = [
  {
    title: "Full-size branches in seconds",
    body: "Create an isolated, writable copy of a multi-terabyte Postgres database in seconds after initial seeding, without waiting hours for backups or dumps.",
  },
  {
    title: "Parallel work for humans and AI agents",
    body: "Give every developer, CI pipeline, and AI coding agent its own database copy so migrations and experiments run in parallel instead of colliding on shared staging.",
  },
  {
    title: "Real execution plans before production",
    body: (
      <>
        Test <code>EXPLAIN (ANALYZE, BUFFERS)</code>, new indexes, DDL locks, and major Postgres upgrades against
        production-sized data with zero load on production.
      </>
    ),
  },
  {
    title: "O(1) compute and storage cost",
    body: (
      <>
        Runs on ZFS or LVM with RDS, Aurora, Cloud SQL, Supabase, ClickHouse Managed Postgres, or self-managed Postgres
        10--19. All branches share one base snapshot and fixed compute (<Link to="/blog/20250721-dblab-engine-4-0-released">O(1) economics</Link>),
        and Postgres 18+ subclones even share one container and buffer pool. Managed DBLab Cloud starts at $49/mo plus storage.
      </>
    ),
  },
]

const STEPS: { title: string; body: string }[] = [
  {
    title: "Sync once",
    body: "DBLab maintains a fresh snapshot from physical backups, WAL streaming, or logical dumps, with optional PII masking before branches are created.",
  },
  {
    title: "Branch in seconds",
    body: "Copy-on-write storage starts an isolated Postgres instance in seconds. Unchanged data blocks stay shared; only writes inside the branch take extra disk space.",
  },
  {
    title: "Reset or discard",
    body: "Reset a branch to a clean snapshot in seconds between test runs, or let DBLab remove idle branches automatically.",
  },
]

const COMMANDS: { note: string; command: string }[] = [
  {
    note: "Create a branch for the pull request",
    command: "dblab clone create --id pr-4821 --username dev --password secret",
  },
  {
    note: "Run the migration on full-size data",
    command: 'psql "postgres://dev:secret@localhost:6000/app" -f migration.sql',
  },
  {
    note: "Go back to a clean snapshot",
    command: "dblab clone reset pr-4821",
  },
  {
    note: "Remove the branch after the merge",
    command: "dblab clone destroy pr-4821",
  },
]

const WORKFLOWS: { title: string; body: string; links: LinkItem[] }[] = [
  {
    title: "CI/CD migration verification",
    body: "Run every schema migration on a full-size branch inside pull requests to catch lock queues, slow backfills, and regressions before merge.",
    links: [{ label: "Database Lab docs", to: DOCS_URL }],
  },
  {
    title: "SQL tuning & AI-agent sandboxes",
    body: "Let engineers and AI agents test query rewrites and indexes safely on realistic data volumes.",
    links: [{ label: "PostgresAI monitoring", to: "/products/monitoring" }],
  },
  {
    title: "Major upgrades & realistic dev environments",
    body: "Rehearse multi-version upgrades and give every engineer a production-like database with masked sensitive data.",
    links: [
      { label: "Clone upgrade guide", to: "/docs/dblab-howtos/cloning/clone-upgrade" },
      { label: "Realistic test environments", to: "/products/realistic-test-environments" },
    ],
  },
]

const OSS_LIMITATIONS: { title: string; body: React.ReactNode }[] = [
  {
    title: "Single shared password, no user management",
    body: (
      <>
        API and UI access rely on one shared verification token (<code>verificationToken</code>), with no individual
        user accounts, personal tokens, role-based access control, or per-user clone ownership.
      </>
    ),
  },
  {
    title: "Standalone dblab CLI only",
    body: (
      <>
        No integration with the <code>postgresai</code> (<code>pgai</code>) CLI, MCP server for AI agents, or{" "}
        <Link href={START_URL}>console.postgres.ai</Link> for unified multi-instance management and monitoring
        workflows.
      </>
    ),
  },
  {
    title: "No enterprise security, compliance, or support",
    body: (
      <>
        No multi-user SSO, audit logs, SIEM forwarding (Splunk, QRadar), per-user{" "}
        <Link to="/docs/dblab-howtos/administration/teleport-integration">Teleport</Link> access control,
        managed-cloud source support (RDS, Aurora, Cloud SQL, Supabase), or SLA-backed support.
      </>
    ),
  },
]

const MORE_LINKS: LinkItem[] = [
  { label: "DBLab 5 (beta) & DBLab Cloud announcement", to: "/blog/20261211-dblab-5-and-dblab-cloud" },
  { label: "Compare editions & pricing", to: "/pricing#dblab-pricing" },
  { label: "Compare DBLab vs Aurora cloning", to: "/compare/dblab-vs-aurora-cloning" },
  { label: "GitLab case study", to: "/resources/case-studies/gitlab" },
  { label: "Community Slack", to: "https://slack.postgres.ai/" },
]

const DBLabEngine = () => {
  return (
    <Layout
      title="DBLab Engine: database branching for Postgres"
      description="DBLab Engine gives every developer, pull request, and AI coding agent an isolated, writable copy of a Postgres database in seconds (after initial seeding), for PostgreSQL 10–19 with fixed storage and compute costs."
    >
      <JsonLd data={DBLAB_JSON_LD} />
      <main className={styles.page}>
        <header className={styles.hero}>
          <div className={styles.heroText}>
            <p className={styles.eyebrow}>DBLab Engine</p>
            <h1 className={styles.title}>Database branching for any Postgres</h1>
            <p className={styles.lede}>
              Give every developer, pull request, and AI coding agent an isolated, writable copy of your production
              database in seconds. Only changed blocks use extra disk space, and it works with PostgreSQL 10–19
              anywhere: RDS, Aurora, Cloud SQL, Supabase, or self-managed.
            </p>
            <div className={styles.actions}>
              <Link className={styles.primary} href={START_URL}>
                Get started
              </Link>
              <Link className={styles.secondary} to={DOCS_URL}>
                Read the docs
              </Link>
            </div>
            <p className={styles.also}>
              Also on{" "}
              <Link className={styles.quiet} href={AWS_URL}>
                AWS Marketplace
              </Link>{" "}
              and{" "}
              <Link className={styles.quiet} href={GITHUB_URL}>
                GitHub
              </Link>
            </p>
          </div>
          <DblabEibCounter className={styles.counter} />
        </header>

        <section className={styles.section} aria-labelledby="why">
          <h2 id="why">Why teams branch Postgres with DBLab</h2>
          <ul className={styles.cards}>
            {BENEFITS.map((benefit) => (
              <li key={benefit.title} className={styles.card}>
                <h3>{benefit.title}</h3>
                <p>{benefit.body}</p>
              </li>
            ))}
          </ul>
        </section>

        <section className={styles.section} aria-labelledby="growth">
          <h2 id="growth">Cumulative Postgres data branched (2020--2026)</h2>
          <figure className={styles.chartCard}>
            <img
              className={styles.chartLight}
              src="/assets/blog/20261210-dblab-5-and-dblab-cloud-fig1-virtual-data.png"
              alt="Cumulative global virtual Postgres data branched on DBLab from 2020 to 2026 YTD, rising from 0.2 PiB in 2020 to an estimated 6.64 EiB in 2026"
              loading="lazy"
            />
            <img
              className={styles.chartDark}
              src="/assets/blog/20261210-dblab-5-and-dblab-cloud-fig1-virtual-data-dark.png"
              alt="Cumulative global virtual Postgres data branched on DBLab from 2020 to 2026 YTD, rising from 0.2 PiB in 2020 to an estimated 6.64 EiB in 2026"
              loading="lazy"
            />
            <figcaption className={styles.chartCaption}>
              Estimated cumulative virtual Postgres data branched across more than 496k CoW clones and instant resets
              through December 10, 2026 (6.64 EiB estimated; 5.38 EiB conservative floor).{" "}
              <Link to="/blog/20261211-dblab-5-and-dblab-cloud">Read the DBLab 5 (beta) announcement</Link>.
            </figcaption>
          </figure>
        </section>

        <section className={styles.section} aria-labelledby="how">
          <h2 id="how">How it works</h2>
          <div className={styles.how}>
            <ol className={styles.steps}>
              {STEPS.map((step, index) => (
                <li key={step.title} className={styles.step}>
                  <span className={styles.stepNum} aria-hidden="true">
                    {index + 1}
                  </span>
                  <div>
                    <h3>{step.title}</h3>
                    <p>{step.body}</p>
                  </div>
                </li>
              ))}
            </ol>
            <pre className={styles.term} tabIndex={0} aria-label="Example: DBLab CLI commands for one pull request">
              {COMMANDS.map(({ note, command }) => (
                <span key={command} className={styles.cmd}>
                  <span className={styles.comment}>
                    # {note}
                    {"\n"}
                  </span>
                  <span className={styles.line}>
                    <span className={styles.prompt} aria-hidden="true">
                      ${" "}
                    </span>
                    {command}
                    {"\n"}
                  </span>
                </span>
              ))}
            </pre>
          </div>
        </section>

        <section className={styles.section} aria-labelledby="workflows">
          <h2 id="workflows">Built for three everyday workflows</h2>
          <ul className={styles.workflows}>
            {WORKFLOWS.map((workflow) => (
              <li key={workflow.title} className={styles.workflow}>
                <h3>{workflow.title}</h3>
                <p>{workflow.body}</p>
                <p className={styles.links}>
                  {workflow.links.map((link) => (
                    <Link key={link.to} to={link.to}>
                      {link.label}
                    </Link>
                  ))}
                </p>
              </li>
            ))}
          </ul>
        </section>

        <section className={`${styles.section} ${styles.band}`} aria-labelledby="open-source">
          <div className={styles.bandText}>
            <h2 id="open-source">Open-source Community Edition and Enterprise</h2>
            <p>
              DBLab Engine Community Edition is open source under the Apache 2.0 license for solo engineers and small
              self-hosted setups. For teams, note the open-source edition’s limitations compared to DBLab SE and
              Enterprise (EE):
            </p>
            <ul className={styles.limits}>
              {OSS_LIMITATIONS.map((item) => (
                <li key={item.title}>
                  <strong>{item.title}:</strong> {item.body}
                </li>
              ))}
            </ul>
            <p className={styles.links}>
              {MORE_LINKS.map((link) => (
                <Link key={link.to} to={link.to}>
                  {link.label}
                </Link>
              ))}
            </p>
          </div>
          <div className={styles.repo}>
            <RepoCard
              title="DBLab Engine"
              logoUrl="/assets/landing/dblab.svg"
              description="Thin database branching and cloning for PostgreSQL 10–19 in dev, CI/CD, and AI-agent workflows."
              repoName="postgres-ai/database-lab-engine"
              repoUrl="https://github.com/postgres-ai/database-lab-engine"
              githubButtonText="Star us"
            />
          </div>
        </section>
      </main>
    </Layout>
  )
}

export default DBLabEngine
