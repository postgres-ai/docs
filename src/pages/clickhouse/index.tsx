import { commandPrefix } from '@site/src/clientModules/umamiCtaTracking'
import React, { useState } from 'react'
import Layout from '@theme/Layout'
import { PageMetadata } from '@docusaurus/theme-common'
import Link from '@docusaurus/Link'
import JsonLd, { CLICKHOUSE_JSON_LD } from '@site/src/components/JsonLd'

import styles from './styles.module.css'

const CLICKHOUSE_ONBOARDING_URL = 'https://console.postgres.ai/?partner=clickhouse&org='
const CLICKHOUSE_BLOG_URL =
  'https://clickhouse.com/blog/postgresai-clickhouse-managed-postgres'
const CLIFFS_BLOG_URL = '/blog/20261209-cliffs-and-walls'
const SKILLS_BLOG_URL = '/blog/20261207-postgres-agent-skills'
const HOST_METRICS_URL = '/docs/monitoring/metrics/system-metrics#host-metrics'
const SQL_REF_URL = '/docs/monitoring/sql-reference'
const PRIVACY_URL = '/docs/monitoring#data-privacy-metadata-only'
const SOCIAL_CARD_IMAGE = '/assets/clickhouse-social-card.png'

const DEMO_VIDEO_URL = '/assets/clickhouse/postgresai-clickhouse-demo.mp4'
const DEMO_VIDEO_POSTER_URL = '/assets/clickhouse/postgresai-clickhouse-demo-poster.png'

const PAGE_TITLE =
  'PostgresAI for ClickHouse Managed Postgres: ASH, Host Metrics, and Cliffs & Walls'
const PAGE_DESCRIPTION =
  'Continuous Postgres health analysis for ClickHouse Managed Postgres: unified ClickHouse Cloud host metrics, ASH and AAS (p95/p99), 25 Cliffs & Walls checks, and DuckDB Parquet SQL.'

const DEPLOY_COMMANDS = `# 1. Allocate a static /32 monitoring IP for your ClickHouse Cloud IP allowlist
npx pgai mon deploy --ip-first \\
  "postgresql://postgres_ai_mon:<pass>@<id>.pg.clickhouse.cloud:5432/postgres"

# 2. Add the printed /32 CIDR in ClickHouse Cloud, then finish deployment
# Export CLICKHOUSE_KEY_ID and CLICKHOUSE_KEY_SECRET (Basic Service API Reader) for host metrics
export CLICKHOUSE_KEY_ID="<service-api-reader-key-id>"
export CLICKHOUSE_KEY_SECRET="<service-api-reader-key-secret>"
npx pgai mon deploy --ip-allowed \\
  "postgresql://postgres_ai_mon:<pass>@<id>.pg.clickhouse.cloud:5432/postgres"`

const AGENT_COMMANDS = `# Authenticate (one-time)
npx pgai auth login

# Install Apache 2.0 Postgres 17-19 + PostgresAI agent skills
npx pgai skills

# Register the read-only-first MCP server (includes deploy_monitoring)
npx pgai mcp install

# Query live or torn-down ClickHouse Managed Postgres S3 Parquet telemetry with DuckDB SQL
npx pgai mon sql "select concat_ws(':', nullif(labels['wait_event_type'], 'CPU*'), labels['wait_event']) as wait_event, sum(value)::int as samples from pgai_samples('pgwatch_wait_events_total', [['datname', '!=', 'server_process']], epoch_ms(now() - interval 1 hour), epoch_ms(now())) where not stale and isfinite(value) group by 1 having sum(value) > 0 order by 2 desc limit 10" --project <project-alias>`

const ASH_PILLARS = [
  {
    label: 'AAS vs vCPUs',
    title: 'Instant headroom and saturation signal',
    description:
      'Compare Average Active Sessions against host vCPUs to spot CPU saturation, I/O stalls, and lock queues in seconds on any ClickHouse Managed Postgres cluster.',
  },
  {
    label: 'Honest CPU* labels',
    title: 'Clear wait-event attribution',
    description:
      'When pg_stat_activity reports a running session with no wait event, PostgresAI labels it CPU* so you can tell active CPU work from OS scheduling or I/O waits.',
  },
  {
    label: 'p95 / p99 SLOs',
    title: 'Wait-event and p95/p99 latency clarity with standard SQL',
    description:
      'Console v4 computes Mean, p95, p99, and Max per wait event out of the box, and every metric is queryable with standard SQL in DuckDB over S3 Parquet.',
  },
  {
    label: 'Unified host_* metrics',
    title: 'ClickHouse Cloud host telemetry next to ASH',
    description:
      'With a Basic Service API Reader key, PostgresAI scrapes ClickHouse Cloud /prometheus (PostgresServer_*) into unified host_* CPU, RAM, storage, disk IOPS, and network charts.',
  },
]

const CLIFFS_AND_WALLS_CHECKS = [
  {
    title: '11 hard walls (32 TiB table, int4 PK, XID)',
    description:
      'Forecast NVMe disk exhaustion, single-relation 32 TiB limits, int4 primary key and sequence exhaustion, max_connections, and XID wraparound with p50/p10-p90 cones.',
  },
  {
    title: '14 performance cliffs (SLRU & SInval)',
    description:
      'Flag armed cliffs before traffic trips them, including LWLock:SubtransSLRU (>64 nested SAVEPOINT overflow), LWLock:SInvalWrite (4,096-message queue wrap), and LWLock:LockManager fast-path overflow.',
  },
  {
    title: 'Unused, redundant, and invalid indexes',
    description:
      'Find indexes wasting RAM, disk, and write amplification, plus failed CREATE INDEX CONCURRENTLY builds left behind in pg_index that block HOT updates.',
  },
  {
    title: 'Table and index bloat',
    description:
      'Measure dead space in GiB on high-churn tables and indexes before sequential scans and buffer eviction push query latency up.',
  },
  {
    title: 'Autovacuum lag and xmin horizon',
    description:
      'Catch long transactions, idle-in-transaction sessions, and stale replication slots that pin the xmin horizon and block VACUUM cleanup.',
  },
  {
    title: 'Prioritized Issues in ~30 minutes',
    description:
      'Live ASH and host metrics arrive about 10 minutes after deploy, and the first automated health check issues land within 30 minutes with evidence and concrete SQL fixes.',
  },
]

const AGENT_TOOLS = [
  {
    badge: 'Apache 2.0',
    title: 'npx pgai skills',
    description:
      'Install five PostgreSQL 17-19 engineering skills plus the postgresai skill for Antigravity, OpenCode, Claude Code, Codex, and Cursor. Practical guardrails for migrations, query tuning, schema design, and operations.',
  },
  {
    badge: 'MCP server',
    title: 'npx pgai mcp install',
    description:
      'Register the read-only-first MCP server, including deploy_monitoring with automatic .pg.clickhouse.cloud detection. Your agent reads live ASH wait events, host metrics, checkup issues, and top queries directly.',
  },
  {
    badge: 'DuckDB SQL',
    title: 'npx pgai mon sql',
    description:
      'Query live and archived S3 Parquet telemetry with standard SQL. Compare baselines across torn-down ephemeral test clusters after a benchmark or migration run finishes.',
  },
  {
    badge: 'Human backup',
    title: 'ESCALATE TO POSTGRESAI EXPERT',
    description:
      'When your coding agent hits a wall on a complex lock storm, migration, or wraparound risk, escalate straight from Console Issues to a human PostgresAI engineer.',
  },
]

const CLICKHOUSE_SETUP_FACTS = [
  {
    title: 'Auto-detected .pg.clickhouse.cloud',
    description:
      'Both npx pgai mon deploy and MCP deploy_monitoring recognize .pg.clickhouse.cloud hostnames automatically and configure the ClickHouse Managed Postgres preset with zero manual YAML.',
  },
  {
    title: 'Static /32 IP allowlist workflow',
    description:
      'Run --ip-first to allocate a dedicated static /32 egress IP, add that CIDR to your ClickHouse Cloud IP access list, then finish with --ip-allowed. No 0.0.0.0/0 firewall holes.',
  },
  {
    title: 'Automatic ClickHouse Cloud host metrics',
    description:
      'Pass a Basic Service API Reader key via CLICKHOUSE_KEY_ID and CLICKHOUSE_KEY_SECRET. PostgresAI pulls PostgresServer_* metrics from ClickHouse Cloud /prometheus into unified host_* panels.',
  },
  {
    title: 'Metadata-only, zero row access',
    description:
      'The dedicated postgres_ai_mon role uses built-in pg_monitor privileges with statement_timeout and lock_timeout = 100ms guardrails. Inspect every SQL statement first with npx pgai@latest prepare-db --print-sql.',
  },
]

interface ClickHousePlan {
  name: string
  price: string
  period: string
  trial: string
  nonProd: string
  retention: string
  nodes: string
  highlights: string[]
  recommended?: boolean
}

const PLANS: ClickHousePlan[] = [
  {
    name: 'Starter',
    price: '$16',
    period: '/cluster/mo',
    trial: '14-day free trial on first plan · no card required',
    nonProd: '+2 free non-prod clusters',
    retention: '14-day retention',
    nodes: 'Primary node',
    highlights: [
      'Full Postgres metrics + unified ClickHouse Cloud host_* telemetry',
      'Deep automated health checks and prioritized Issues with SQL fixes',
      'Agentic workflow: npx pgai CLI, DuckDB SQL, MCP server, and PG 17-19 skills',
      'Email and Slack issue notifications (excludes Cliffs & Walls forecasting)',
    ],
  },
  {
    name: 'Growth',
    price: '$128',
    period: '/cluster/mo',
    trial: '14-day free trial on first plan · no card required',
    nonProd: '+5 free non-prod clusters',
    retention: '90-day retention',
    nodes: 'Primary node',
    highlights: [
      'Everything in Starter with 90-day metric history',
      'Cliffs & Walls forecasting (25 version-aware checks and precursor alerts)',
      'Compare regressions across ephemeral test clusters',
      'On-demand expert pack available ($500 for 2 requests)',
    ],
  },
  {
    name: 'Scale',
    price: '$512',
    period: '/cluster/mo',
    trial: '14-day free trial on first plan · no card required',
    nonProd: '+20 free non-prod clusters',
    retention: '13-month retention',
    nodes: 'Primary + up to 5 replicas',
    recommended: true,
    highlights: [
      'Everything in Growth with 13-month history + dedicated host & Grafana',
      'Cliffs & Walls forecasting across primary + up to 5 replicas',
      '2 human PostgresAI expert escalations/mo (24-business-hour response)',
      'Dedicated static /32 egress IP & multi-replica coverage',
    ],
  },
]

const FAQ_ITEMS = [
  {
    question: 'How does PostgresAI connect through the ClickHouse Cloud IP allowlist?',
    answer:
      'Use the two-step IP allowlist flow: run npx pgai mon deploy --ip-first to allocate a static /32 egress IP, add that CIDR to your ClickHouse Cloud IP access list, and then run --ip-allowed to finish deployment. You never need to open 0.0.0.0/0.',
  },
  {
    question: 'How do ClickHouse Cloud host metrics work?',
    answer:
      'Create a Basic Service API Reader key in ClickHouse Cloud and pass CLICKHOUSE_KEY_ID and CLICKHOUSE_KEY_SECRET during deploy (or in Console). PostgresAI scrapes the ClickHouse Cloud /prometheus endpoint (PostgresServer_*) and maps CPU modes, memory, storage, disk read/write IOPS, and network into unified host_* panels.',
  },
  {
    question: 'Can PostgresAI read my application table rows?',
    answer:
      'No. Monitoring connects as the least-privilege postgres_ai_mon role with built-in pg_monitor privileges. It reads system catalogs, statistics views, wait events, and normalized pg_stat_statements queries, never application table data. By default, checkups capture up to 500 characters of a query pinning the xmin horizon; set postgresai.capture_query_preview=off to disable that.',
  },
  {
    question: 'Can I compare metrics from ephemeral test clusters after tearing them down?',
    answer:
      'Yes. Every plan includes concurrent free non-production clusters (+2 on Starter, +5 on Growth, +20 on Scale) and archives telemetry to S3 Parquet. After you destroy a temporary ClickHouse Managed Postgres benchmark or staging cluster, its history stays queryable with npx pgai mon sql.',
  },
  {
    question: 'What happens when my AI coding agent gets stuck on a hard Postgres issue?',
    answer:
      'Click ESCALATE TO POSTGRESAI EXPERT inside Console Issues. Scale includes two human expert escalations per month with a 24-business-hour response. Starter and Growth teams can add a one-off pack of two expert requests for $500.',
  },
]

function ClickHouseMark(props: React.SVGProps<SVGSVGElement>): JSX.Element {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      role="img"
      {...props}
    >
      <rect width="24" height="24" rx="5" fill="#141412" />
      <rect x="4.5" y="5" width="2.2" height="11.2" rx="0.5" fill="#FAFF69" />
      <rect x="4.5" y="16.8" width="2.2" height="2.2" rx="0.5" fill="#FF2D20" />
      <rect x="8.1" y="5" width="2.2" height="14" rx="0.5" fill="#FAFF69" />
      <rect x="11.7" y="5" width="2.2" height="14" rx="0.5" fill="#FAFF69" />
      <rect x="15.3" y="5" width="2.2" height="14" rx="0.5" fill="#FAFF69" />
      <rect x="18.9" y="10.2" width="2.2" height="3.6" rx="0.5" fill="#FAFF69" />
    </svg>
  )
}

function CopyCommandButton({
  text,
  label = 'Copy',
  className,
}: {
  text: string
  label?: string
  className?: string
}): JSX.Element {
  const [copied, setCopied] = useState(false)

  const handleCopy = () => {
    if (typeof navigator === 'undefined' || !navigator.clipboard) return
    void navigator.clipboard.writeText(text).then(() => {
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1800)
    })
  }

  return (
    <button
      type="button"
      className={className ?? styles.copyButton}
      data-pgai-cta={commandPrefix(text) ? "npx_copy" : undefined}
      data-pgai-target={commandPrefix(text) || undefined}
      onClick={handleCopy}
      aria-live="polite"
    >
      {copied ? 'Copied' : label}
    </button>
  )
}

function FAQRow({ question, answer }: { question: string; answer: string }): JSX.Element {
  const [open, setOpen] = useState(false)

  return (
    <div className={styles.faqItem}>
      <button
        type="button"
        className={styles.faqQuestion}
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
      >
        <span>{question}</span>
        <span
          className={`${styles.faqChevron} ${open ? styles.faqChevronOpen : ''}`}
          aria-hidden="true"
        >
          +
        </span>
      </button>
      {open && <p className={styles.faqAnswer}>{answer}</p>}
    </div>
  )
}

export default function ClickHouseLandingPage(): JSX.Element {
  return (
    <Layout title={PAGE_TITLE} description={PAGE_DESCRIPTION}>
      <PageMetadata image={SOCIAL_CARD_IMAGE}>
        <meta property="og:image:width" content="1200" />
        <meta property="og:image:height" content="630" />
        <meta name="twitter:card" content="summary_large_image" />
      </PageMetadata>
      <JsonLd data={CLICKHOUSE_JSON_LD} />

      <main className={styles.page}>
        {/* 1. Hero */}
        <section className={styles.hero}>
          <div className={styles.heroGrid}>
            <div className={styles.heroCopy}>
              <div className={styles.heroTopRow}>
                <a
                  href={CLICKHOUSE_BLOG_URL}
                  className={styles.partnerBadge}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <ClickHouseMark className={styles.partnerMark} aria-hidden="true" />
                  <span>Featured on the ClickHouse Blog</span>
                  <span className={styles.partnerArrow} aria-hidden="true">
                    &#8599;
                  </span>
                </a>
              </div>

              <div className={styles.coBrandLockup} aria-label="PostgresAI and ClickHouse">
                <span className={styles.coBrandBrand}>
                  <img
                    src="/img/logo.svg"
                    alt=""
                    aria-hidden="true"
                    className={styles.coBrandLogo}
                    width={20}
                    height={20}
                  />
                  <span>PostgresAI</span>
                </span>
                <span className={styles.coBrandTimes} aria-hidden="true">
                  &times;
                </span>
                <span className={styles.coBrandBrand}>
                  <ClickHouseMark className={styles.coBrandLogo} aria-hidden="true" />
                  <span>ClickHouse</span>
                </span>
              </div>

              <h1 className={styles.heroTitle}>
                Catch Postgres cliffs on ClickHouse Managed Postgres before production hits them
              </h1>

              <p className={styles.heroLede}>
                Continuous Postgres health analysis for ClickHouse Managed Postgres: unified
                ClickHouse Cloud host metrics, ASH and AAS (p95/p99), 25 Cliffs &amp; Walls checks,
                and DuckDB Parquet SQL. Connect in minutes with a dedicated static IP, and get
                prioritized SQL fixes in 30 minutes.
              </p>

              <div className={styles.heroActions}>
                <a
                  href={CLICKHOUSE_ONBOARDING_URL}
                  className={styles.primaryCta}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Connect ClickHouse Postgres
                </a>
                <div className={styles.skillPill}>
                  <code>npx pgai skills</code>
                  <CopyCommandButton
                    text="npx pgai skills"
                    label="Copy"
                    className={styles.skillCopyBtn}
                  />
                </div>
              </div>

              <p className={styles.heroMeta}>
                14-day free trial on Starter ($16/mo), Growth ($128/mo), and Scale ($512/mo) with
                no credit card required. Read the full walkthrough on the ClickHouse Blog:{' '}
                <a href={CLICKHOUSE_BLOG_URL} target="_blank" rel="noopener noreferrer">
                  Catching Postgres cliffs early with PostgresAI on ClickHouse Managed Postgres
                </a>
                .
              </p>
            </div>

            {/* Hero Media Showcase: autostarting ClickHouse Managed Postgres demo video */}
            <div className={styles.heroMedia}>
              <div className={styles.videoSlot} data-video-slot="clickhouse-v4-demo">
                <video
                  className={styles.demoVideo}
                  src={DEMO_VIDEO_URL}
                  poster={DEMO_VIDEO_POSTER_URL}
                  autoPlay
                  muted
                  loop
                  playsInline
                  controls
                  preload="auto"
                  aria-label="PostgresAI for ClickHouse Managed Postgres product demo"
                />
              </div>
            </div>
          </div>

          <div
            className={styles.proofStrip}
            aria-label="ClickHouse Managed Postgres integration highlights"
          >
            <div className={styles.proofItem}>
              <span className={styles.proofValue}>1-command setup</span>
              <span className={styles.proofLabel}>
                Works out of the box with ClickHouse Cloud
              </span>
            </div>
            <div className={styles.proofItem}>
              <span className={styles.proofValue}>IP allowlist ready</span>
              <span className={styles.proofLabel}>
                Dedicated static IP, no open firewall rules
              </span>
            </div>
            <div className={styles.proofItem}>
              <span className={styles.proofValue}>25 Cliffs &amp; Walls</span>
              <span className={styles.proofLabel}>
                Catch storage, bloat, and lock cliffs early
              </span>
            </div>
            <div className={styles.proofItem}>
              <span className={styles.proofValue}>Read-only &amp; safe</span>
              <span className={styles.proofLabel}>
                Metadata only, zero access to table rows
              </span>
            </div>
          </div>
        </section>

        {/* 2. Enterprise ASH, AAS & ClickHouse Cloud Host Metrics */}
        <section className={styles.section}>
          <div className={styles.sectionHeader}>
            <span className={styles.eyebrow}>Active Session History &amp; Host Metrics</span>
            <h2 className={styles.sectionTitle}>
              Wait-event ASH, AAS (p95/p99), and ClickHouse Cloud host stats in one view
            </h2>
            <p className={styles.sectionLede}>
              CPU charts hide lock storms and SLRU stalls until users hit timeouts. PostgresAI
              samples <code>pg_stat_activity</code> continuously into Average Active Sessions with{' '}
              <code>Mean</code>, <code>p95</code>, <code>p99</code>, and honest <code>CPU*</code>{' '}
              labels, paired with ClickHouse Cloud <code>PostgresServer_*</code> host telemetry.
            </p>
          </div>

          <div className={styles.cardGrid2}>
            {ASH_PILLARS.map((item) => (
              <div key={item.title} className={styles.card}>
                <span className={styles.cardTag}>{item.label}</span>
                <h3 className={styles.cardTitle}>{item.title}</h3>
                <p className={styles.cardBody}>{item.description}</p>
              </div>
            ))}
          </div>

          <div className={styles.inlineLinks}>
            <Link to={HOST_METRICS_URL}>Inspect unified host_* metric mapping</Link>
            <span>·</span>
            <a href={CLICKHOUSE_BLOG_URL} target="_blank" rel="noopener noreferrer">
              Read the ClickHouse Managed Postgres walkthrough
            </a>
          </div>
        </section>

        {/* 3. Cliffs & Walls Forecasting + Health Analysis */}
        <section className={styles.section}>
          <div className={styles.sectionHeader}>
            <span className={styles.eyebrow}>Cliffs &amp; Walls Forecasting</span>
            <h2 className={styles.sectionTitle}>
              25 version-aware checks for hard walls and silent performance cliffs
            </h2>
            <p className={styles.sectionLede}>
              Static threshold alerts fire after an outage starts. PostgresAI tracks 11 hard walls
              (NVMe disk capacity, 32 TiB single-table limit, <code>int4</code> primary keys, XID
              wraparound) and 14 performance cliffs (<code>LWLock:SubtransSLRU</code>,{' '}
              <code>LWLock:SInvalWrite</code>, fast-path lock overflow) and opens prioritized Issues
              with evidence and concrete SQL fixes. Cliffs &amp; Walls forecasting requires 14+ days
              of history and is included on Growth ($128/mo) and Scale ($512/mo) plans (Starter at
              $16/mo includes automated health check Issues without forecasting).
            </p>
          </div>

          <div className={styles.cardGrid3}>
            {CLIFFS_AND_WALLS_CHECKS.map((item) => (
              <div key={item.title} className={styles.card}>
                <h3 className={styles.cardTitle}>{item.title}</h3>
                <p className={styles.cardBody}>{item.description}</p>
              </div>
            ))}
          </div>

          <div className={styles.issuePreview}>
            <div className={styles.issuePreviewHeader}>
              <span className={styles.issuePreviewTitle}>
                Example Console Issue output on ClickHouse Managed Postgres
              </span>
              <span className={styles.issuePreviewBadge}>Actionable SQL + Agent Handoff</span>
            </div>
            <pre className={styles.codeBlock}>{`[HIGH]   Cliff armed (C3): LWLock:SubtransSLRU >64 nested SAVEPOINTs with 38m idle tx
[HIGH]   Unused & redundant indexes on public.events (14.2 GiB reclaimable)
[MEDIUM] Wall forecast (W2): public.events reaches 32 TiB single-table limit in ~112 days (p50)
[MEDIUM] Cliff armed (C6): LWLock:SInvalWrite queue pressure from temp tables + 840 idle sessions

Next step: open in Console Issues, run in your coding agent via MCP, or escalate to an expert.`}</pre>
          </div>

          <div className={styles.inlineLinks}>
            <Link to={CLIFFS_BLOG_URL}>Read the full 25-check Cliffs &amp; Walls catalog</Link>
          </div>
        </section>

        {/* 4. Built for your AI coding agent + Ephemeral Cluster Comparisons */}
        <section id="ai-agents" className={styles.section}>
          <div className={styles.sectionHeader}>
            <span className={styles.eyebrow}>Agent-Native Workflow &amp; DuckDB SQL</span>
            <h2 className={styles.sectionTitle}>
              Built for Antigravity, OpenCode, Claude Code, Codex, and Cursor
            </h2>
            <p className={styles.sectionLede}>
              Give your coding agent real ClickHouse Managed Postgres telemetry instead of guesses.
              Install Apache 2.0 PostgreSQL 17-19 skills, connect the read-only-first MCP
              server, and query live or torn-down ephemeral test clusters in S3 Parquet with DuckDB
              SQL.
            </p>
          </div>

          <div className={styles.terminalPanel}>
            <div className={styles.terminalHeader}>
              <span className={styles.terminalTitle}>Terminal · Skills, MCP &amp; DuckDB SQL</span>
              <CopyCommandButton text={AGENT_COMMANDS} label="Copy commands" />
            </div>
            <pre className={styles.codeBlock}>{AGENT_COMMANDS}</pre>
          </div>

          <div className={styles.cardGrid2}>
            {AGENT_TOOLS.map((tool) => (
              <div key={tool.title} className={styles.card}>
                <span className={styles.cardTag}>{tool.badge}</span>
                <h3 className={styles.cardTitle}>
                  <code>{tool.title}</code>
                </h3>
                <p className={styles.cardBody}>{tool.description}</p>
              </div>
            ))}
          </div>

          <div className={styles.inlineLinks}>
            <Link to={SQL_REF_URL}>Read the pgai mon sql reference</Link>
            <span>·</span>
            <Link to={SKILLS_BLOG_URL}>Explore PG 17-19 agent skills</Link>
          </div>
        </section>

        {/* 5. ClickHouse Cloud Setup, IP Allowlist & Metadata-Only Privacy */}
        <section className={styles.section}>
          <div className={styles.sectionHeader}>
            <span className={styles.eyebrow}>ClickHouse Cloud Setup &amp; Privacy</span>
            <h2 className={styles.sectionTitle}>
              Static /32 IP allowlist, auto-detected hostnames, and metadata-only access
            </h2>
            <p className={styles.sectionLede}>
              Deploy from CLI or MCP in two clean steps. PostgresAI detects{' '}
              <code>.pg.clickhouse.cloud</code>, provisions a static <code>/32</code> IP for your
              allowlist, wires up ClickHouse Cloud host metrics, and never reads application rows.
            </p>
          </div>

          <div className={styles.terminalPanel}>
            <div className={styles.terminalHeader}>
              <span className={styles.terminalTitle}>
                Terminal · IP Allowlist &amp; ClickHouse Cloud Host Metrics
              </span>
              <CopyCommandButton text={DEPLOY_COMMANDS} label="Copy commands" />
            </div>
            <pre className={styles.codeBlock}>{DEPLOY_COMMANDS}</pre>
          </div>

          <div className={styles.cardGrid2}>
            {CLICKHOUSE_SETUP_FACTS.map((fact) => (
              <div key={fact.title} className={styles.card}>
                <h3 className={styles.cardTitle}>{fact.title}</h3>
                <p className={styles.cardBody}>{fact.description}</p>
              </div>
            ))}
          </div>

          <div className={styles.inlineLinks}>
            <Link to={PRIVACY_URL}>Data privacy &amp; metadata-only docs</Link>
            <span>·</span>
            <a
              href="https://gitlab.com/postgres-ai/postgresai/-/tree/main/cli/sql"
              target="_blank"
              rel="noopener noreferrer"
            >
              Inspect open-source setup SQL (cli/sql)
            </a>
          </div>
        </section>

        {/* 6. Transparent pricing aligned with monitoringPlans.json */}
        <section id="pricing" className={styles.section}>
          <div className={styles.sectionHeader}>
            <span className={styles.eyebrow}>Transparent Pricing</span>
            <h2 className={styles.sectionTitle}>
              One monitoring engine. Scale retention, replicas, and expert access.
            </h2>
            <p className={styles.sectionLede}>
              Every plan includes full Postgres metrics coverage, unified ClickHouse Cloud host
              telemetry, deep automated health analysis with prioritized Issues (evidence and
              concrete SQL fixes), and the full agentic workflow (<code>npx pgai</code> CLI,
              MCP server, and PG 17-19 skills) built for your own AI coding agents. Cliffs &amp;
              Walls forecasting (25 version-aware checks) is included on Growth and Scale, where 14+
              days of history unlock trend projections.
            </p>
          </div>

          <div className={styles.pricingGrid}>
            {PLANS.map((plan) => (
              <div
                key={plan.name}
                className={`${styles.planCard} ${plan.recommended ? styles.planCardFeatured : ''}`}
              >
                <div className={styles.planTop}>
                  <h3 className={styles.planName}>{plan.name}</h3>
                  {plan.recommended && <span className={styles.planBadge}>Recommended</span>}
                </div>

                <div className={styles.planPriceRow}>
                  <span className={styles.planPrice}>{plan.price}</span>
                  <span className={styles.planPeriod}>{plan.period}</span>
                </div>

                <p className={styles.planTrial}>{plan.trial}</p>

                <div className={styles.planSpecs}>
                  <span>{plan.retention}</span>
                  <span>{plan.nodes}</span>
                  <span className={styles.planNonProd}>{plan.nonProd}</span>
                </div>

                <ul className={styles.planList}>
                  {plan.highlights.map((hl) => (
                    <li key={hl}>{hl}</li>
                  ))}
                </ul>

                <a
                  href={CLICKHOUSE_ONBOARDING_URL}
                  className={plan.recommended ? styles.primaryCtaFull : styles.secondaryCtaFull}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Start {plan.name} with ClickHouse
                </a>
              </div>
            ))}
          </div>

          <p className={styles.pricingFooter}>
            Need custom retention, SSO, or multi-region clusters?{' '}
            <Link to="/pricing">Compare all plans and Enterprise options</Link>.
          </p>
        </section>

        {/* 7. FAQ */}
        <section className={styles.section}>
          <div className={styles.sectionHeader}>
            <span className={styles.eyebrow}>FAQ</span>
            <h2 className={styles.sectionTitle}>
              Common questions from ClickHouse Managed Postgres teams
            </h2>
          </div>

          <div className={styles.faqList}>
            {FAQ_ITEMS.map((item) => (
              <FAQRow key={item.question} question={item.question} answer={item.answer} />
            ))}
          </div>
        </section>

        {/* 8. Final CTA */}
        <section className={styles.finalCta}>
          <h2 className={styles.finalCtaTitle}>
            Monitor ClickHouse Managed Postgres in minutes
          </h2>
          <p className={styles.finalCtaBody}>
            Live ASH, AAS, and ClickHouse Cloud host metrics in 10 minutes. First health analysis
            and prioritized issues in 30 minutes. 14-day free trial with no credit card on Starter,
            Growth, and Scale.
          </p>
          <div className={styles.finalCtaActions}>
            <a
              href={CLICKHOUSE_ONBOARDING_URL}
              className={styles.primaryCta}
              target="_blank"
              rel="noopener noreferrer"
            >
              Connect ClickHouse Postgres
            </a>
            <a
              href={CLICKHOUSE_BLOG_URL}
              className={styles.secondaryCta}
              target="_blank"
              rel="noopener noreferrer"
            >
              Read the ClickHouse Blog walkthrough
            </a>
          </div>
          <p className={styles.finalCtaBlogNote}>
            Official ClickHouse Blog:{' '}
            <a href={CLICKHOUSE_BLOG_URL} target="_blank" rel="noopener noreferrer">
              Catching Postgres cliffs early with PostgresAI on ClickHouse Managed Postgres
            </a>
          </p>
        </section>
      </main>
    </Layout>
  )
}
