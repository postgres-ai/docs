import { commandPrefix } from '@site/src/clientModules/umamiCtaTracking'
import React, { useEffect, useState } from 'react'
import Layout from '@theme/Layout'
import { PageMetadata } from '@docusaurus/theme-common'
import Link from '@docusaurus/Link'
import useBaseUrl from '@docusaurus/useBaseUrl'
import JsonLd, { SUPABASE_JSON_LD } from '@site/src/components/JsonLd'

import {
  SupabaseMark,
  SupabaseLogo,
} from '../pricing'
import styles from './styles.module.css'

const SUPABASE_ONBOARDING_URL = 'https://console.postgres.ai/?partner=supabase&org='
const TRUSTED_PARTNER_BLOG_URL =
  'https://supabase.com/blog/secure-database-access-for-trusted-partners'
const QUICKSTART_URL = '/docs/monitoring/getting-started/quickstart-supabase'
const SQL_REF_URL = '/docs/monitoring/sql-reference'
const PRIVACY_URL = '/docs/monitoring#data-privacy-metadata-only'
const CONSOLE_SCREENSHOT_URL = '/assets/blog/20261208-monitoring-v4-fig1-console.png'
const SOCIAL_CARD_IMAGE = '/assets/supabase-social-card.png'

// Supabase-tailored 53s product walkthrough video rendered in the hero showcase.
const DEMO_VIDEO_URL = '/assets/video/postgresai-supabase-v4-demo.mp4'
const DEMO_VIDEO_POSTER_URL = '/assets/video/postgresai-supabase-v4-demo-poster.jpg'

const PAGE_TITLE = 'PostgresAI for Supabase: Health Analysis, Cliffs & Walls, and AI-Assisted RCA'
const PAGE_DESCRIPTION =
  '1-click passwordless Supabase Trusted Partner integration for continuous Postgres health analysis, ASH and AAS (p95/p99), Cliffs & Walls problem forecasting, and AI-assisted RCA.'

const AGENT_COMMANDS = `# Authenticate (one-time)
npx pgai auth login

# Install Apache 2.0 Postgres 17-19 + PostgresAI agent skills
npx pgai skills

# Register the MCP server
npx pgai mcp install

# Query live and archived S3 Parquet telemetry with DuckDB SQL
npx pgai mon sql "select concat_ws(':', nullif(labels['wait_event_type'], 'CPU*'), labels['wait_event']) as wait_event, sum(value)::int as samples from pgai_samples('pgwatch_wait_events_total', [['datname', '!=', 'server_process']], epoch_ms(now() - interval 1 hour), epoch_ms(now())) where not stale and isfinite(value) group by 1 having sum(value) > 0 order by 2 desc limit 10" --project <project-alias>`

const ASH_PILLARS = [
  {
    label: 'AAS vs vCPUs',
    title: 'Instant headroom and saturation signal',
    description:
      'Compare Average Active Sessions against host vCPUs to spot CPU saturation, I/O stalls, and lock queues in seconds, even on small Supabase compute sizes.',
  },
  {
    label: 'Honest CPU* labels',
    title: 'No hidden wait-gap blind spots',
    description:
      'When pg_stat_activity reports a running session with no wait event, PostgresAI labels it CPU* so you know whether sessions are burning CPU or waiting on the OS.',
  },
  {
    label: 'p95 / p99 SLOs',
    title: 'Percentile clarity without PromQL',
    description:
      'Native Console v4 dashboards compute Mean, p95, p99, and Max per wait event out of the box. You get enterprise observability without running Grafana or writing PromQL.',
  },
  {
    label: 'Query + Lock attribution',
    title: 'From wait spike to exact blocker SQL',
    description:
      'Pair ASH spikes with pg_stat_statements workload rates (dM/dt, dM/dc) and lock blocker trees to identify the exact query_id holding up production traffic.',
  },
]

const HEALTH_CHECKS = [
  {
    title: 'Cliffs & Walls forecasting',
    description:
      'Track growth and saturation trajectories across connections, storage, autovacuum debt, and transaction ID age so you fix cliffs weeks before production hits them.',
  },
  {
    title: 'Unused, redundant, and invalid indexes',
    description:
      'Find indexes wasting RAM, disk, and write amplification, plus failed CONCURRENTLY builds left behind in pg_index.',
  },
  {
    title: 'Table and index bloat',
    description:
      'Quantify dead space on high-churn tables and indexes before sequential scans and cache misses push latency up.',
  },
  {
    title: 'Autovacuum lag and xmin horizon',
    description:
      'Catch long transactions, idle-in-transaction sessions, and stale replication slots that pin the xmin horizon and block cleanup.',
  },
  {
    title: 'Prioritized Issues in ~30 minutes',
    description:
      'Monitoring is ready about 10 minutes after deploy, and the first health check issues arrive within 30 minutes with evidence and concrete SQL fixes.',
  },
  {
    title: 'Configuration and wraparound checks',
    description:
      'Surface Postgres setting bottlenecks, connection pressure, and XID or MultiXact wraparound risks before emergency maintenance triggers.',
  },
]

const AGENT_TOOLS = [
  {
    badge: 'Apache 2.0',
    title: 'npx pgai skills',
    description:
      'Install six Apache 2.0 PostgreSQL 17-19 engineering skills (five default production skills and the opt-in postgres-hacking core development skill) plus the scoped postgresai skill for Antigravity, Claude Code, Codex, Cursor, and OpenCode. Free guardrails for migrations, query tuning, schema design, and operations.',
  },
  {
    badge: 'MCP server',
    title: 'Read-only-first incident context',
    description:
      'Register the MCP server with npx pgai mcp install. Your agent reads live ASH wait events, checkup issues, and top queries directly from PostgresAI instead of guessing from code alone.',
  },
  {
    badge: 'DuckDB SQL',
    title: 'npx pgai mon sql',
    description:
      'Query live and historical S3 Parquet telemetry with standard SQL. Even torn-down preview and experiment clusters stay queryable for post-incident comparisons.',
  },
  {
    badge: 'Human backup',
    title: 'ESCALATE TO POSTGRESAI EXPERT',
    description:
      'When your coding agent hits a wall on a complex lock storm, migration, or wraparound risk, escalate straight from Console to a human PostgresAI engineer.',
  },
]

const SECURITY_FACTS = [
  {
    title: 'No static database passwords',
    description:
      'Authorize through Supabase Trusted Partner OAuth. PostgresAI creates the dedicated postgres_ai_mon role through the Supabase Management API and connects with short-lived OAuth database tokens.',
  },
  {
    title: 'Metadata-only, zero row access',
    description:
      'The postgres_ai_mon role uses built-in pg_monitor privileges. It reads system catalogs, wait events, and normalized pg_stat_statements queries, never your application table rows.',
  },
  {
    title: 'Scoped OAuth permissions',
    description:
      'Read-only setup requests Organizations, Projects, Database management, and Direct database access (all read only), plus Analytics:read for host metrics on every plan, including Starter and Growth trials. Full-access setup requests Projects:read, Database:write (to create the postgres_ai_mon role), and Secrets:read (host-metrics fallback only, read on demand, never stored).',
  },
  {
    title: 'Low observer overhead and open-source SQL',
    description:
      'Collection queries run with strict statement_timeout and lock_timeout = 100ms guardrails. Inspect every SQL statement before anything runs with npx pgai@latest prepare-db --print-sql.',
  },
]

interface SupabasePlan {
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

const PLANS: SupabasePlan[] = [
  {
    name: 'Starter',
    price: '$16',
    period: '/cluster/mo',
    trial: '14-day free trial on first plan · no card required',
    nonProd: '+2 free non-prod clusters',
    retention: '14-day retention',
    nodes: 'Primary node',
    highlights: [
      'Native Console v4 ASH & AAS dashboards',
      'Automated health checks and prioritized Issues',
      'CLI, DuckDB SQL, and MCP server',
      'Email and Slack issue notifications',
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
      'Cliffs & Walls trend forecasting',
      'Compare regressions across weekly and monthly releases',
      'CLI, DuckDB SQL, and MCP server',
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
      'Dedicated monitoring host + Grafana dashboards',
      'Cliffs & Walls trend forecasting',
      '2 human PostgresAI expert escalations/mo (24-business-hour response)',
    ],
  },
]

const FAQ_ITEMS = [
  {
    question: 'Can PostgresAI read my application table data?',
    answer:
      'No. Monitoring connects as the least-privilege postgres_ai_mon role with pg_monitor. It reads system catalogs, statistics views, wait events, and normalized query texts from pg_stat_statements, never your table rows. By default, checkups capture up to 500 characters of a query pinning the xmin horizon; set postgresai.capture_query_preview=off to disable that exception.',
  },
  {
    question: 'Why does Supabase OAuth ask for Analytics:read, Database:write, or Secrets:read?',
    answer:
      'PostgresAI uses two Supabase OAuth apps. The read-only app asks for Analytics:read. It lets PostgresAI fetch host metrics (CPU, memory, disk) from the Supabase Management API on every plan, including Starter and Growth trials. SQL monitoring cannot see these metrics. The full-access app asks for Database:write and Secrets:read. Database:write is used once through the Supabase Management API to create the dedicated postgres_ai_mon monitoring role, so you do not have to copy or rotate static DB passwords. Secrets:read is a host-metrics fallback. PostgresAI reads the secret key only when the Analytics:read path returns no host metrics, for example with no Analytics:read grant, a Supabase API error, or a timeout. Each token fetch is audit-logged.',
  },
  {
    question: 'How do free non-prod clusters work on Supabase?',
    answer:
      'Each paid production plan includes concurrent non-production clusters (+2 on Starter, +5 on Growth, +20 on Scale) for staging, preview branches, or load-test experiments with zero alert noise and full S3 Parquet history.',
  },
  {
    question: 'How fast do I get my first health analysis?',
    answer:
      'After you authorize Supabase OAuth and install monitoring, live ASH and AAS monitoring is ready in about 10 minutes. The first automated health check issues and action plans arrive within about 30 minutes.',
  },
  {
    question: 'What happens if my AI coding agent gets stuck on a hard Postgres issue?',
    answer:
      'Click ESCALATE TO POSTGRESAI EXPERT inside Console Issues. Scale includes two human expert escalations per month with a 24-business-hour response. Starter and Growth teams can add a one-off pack of two expert requests for $500.',
  },
]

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
        <span className={`${styles.faqChevron} ${open ? styles.faqChevronOpen : ''}`} aria-hidden="true">
          +
        </span>
      </button>
      {open && <p className={styles.faqAnswer}>{answer}</p>}
    </div>
  )
}

export default function SupabaseLandingPage(): JSX.Element {
  const outtakeLogoUrl = useBaseUrl('/img/customers/outtake.svg')
  const [lightboxOpen, setLightboxOpen] = useState(false)

  useEffect(() => {
    if (!lightboxOpen) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightboxOpen(false)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [lightboxOpen])

  return (
    <Layout title={PAGE_TITLE} description={PAGE_DESCRIPTION}>
      <PageMetadata image={SOCIAL_CARD_IMAGE}>
        <meta property="og:image:width" content="1200" />
        <meta property="og:image:height" content="630" />
        <meta name="twitter:card" content="summary_large_image" />
      </PageMetadata>
      <JsonLd data={SUPABASE_JSON_LD} />

      <main className={styles.page}>
        {/* 1. Hero */}
        <section className={styles.hero}>
          <div className={styles.heroGrid}>
            <div className={styles.heroCopy}>
              <a
                href={TRUSTED_PARTNER_BLOG_URL}
                className={styles.partnerBadge}
                target="_blank"
                rel="noopener noreferrer"
              >
                <SupabaseMark className={styles.partnerMark} aria-hidden="true" />
                <span>Supabase Launch Week 16 Trusted Partner</span>
                <span className={styles.partnerArrow} aria-hidden="true">
                  &#8599;
                </span>
              </a>

              <h1 className={styles.heroTitle}>
                Catch and mitigate Postgres cliffs on Supabase before production hits them
              </h1>

              <p className={styles.heroLede}>
                1-click passwordless Supabase OAuth for continuous Postgres health analysis, Cliffs
                &amp; Walls problem forecasting, and AI-assisted root cause analysis. Get
                prioritized fixes in 30 minutes without running Grafana or managing static DB
                passwords.
              </p>

              <div className={styles.heroActions}>
                <a
                  href={SUPABASE_ONBOARDING_URL}
                  className={styles.primaryCta}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Connect Supabase (1-click OAuth)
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
                no credit card required. <Link to={QUICKSTART_URL}>Read the Supabase quick start</Link>.
              </p>
            </div>

            {/* Hero Media Showcase: 53s Supabase v4 demo video */}
            <div className={styles.heroMedia}>
              <div
                className={styles.videoSlot}
                data-video-slot="supabase-v4-demo"
                hidden={!DEMO_VIDEO_URL}
              >
                {DEMO_VIDEO_URL ? (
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
                    aria-label="53-second PostgresAI for Supabase product demo"
                  />
                ) : null}
              </div>
            </div>
          </div>

          <div className={styles.proofStrip} aria-label="Supabase integration highlights">
            <div className={styles.proofItem}>
              <span className={styles.proofValue}>1-click OAuth</span>
              <span className={styles.proofLabel}>Zero static database passwords</span>
            </div>
            <div className={styles.proofItem}>
              <span className={styles.proofValue}>~10 min</span>
              <span className={styles.proofLabel}>To live ASH &amp; AAS dashboards</span>
            </div>
            <div className={styles.proofItem}>
              <span className={styles.proofValue}>~30 min</span>
              <span className={styles.proofLabel}>To first prioritized Health Check</span>
            </div>
            <div className={styles.proofItem}>
              <span className={styles.proofValue}>+2 to +20</span>
              <span className={styles.proofLabel}>Free non-prod clusters included</span>
            </div>
          </div>

          <figure className={styles.partnerQuoteCard}>
            <blockquote className={styles.partnerQuoteText}>
              &ldquo;PostgresAI was instrumental in driving us toward zero-downtime upgrades and
              improving our disaster recovery process, achieving 7&nbsp;TiB/hour restore speeds.
              Their commitment to putting developers first aligns perfectly with our open-source
              philosophy.&rdquo;
            </blockquote>
            <figcaption className={styles.partnerQuoteFooter}>
              <div className={styles.partnerQuoteAuthor}>
                <a
                  href="https://www.linkedin.com/in/oliver-r-9a16b943/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className={styles.partnerQuoteName}
                >
                  Oliver Rice, Ph.D.
                </a>
                <span className={styles.partnerQuoteRole}>Head of Engineering at Supabase</span>
              </div>
              <SupabaseLogo className={styles.partnerQuoteLogo} aria-label="Supabase" />
            </figcaption>
          </figure>

          <figure className={styles.partnerQuoteCard}>
            <blockquote className={styles.partnerQuoteText}>
              &ldquo;PostgresAI gave our team immediate visibility into lock contention, index
              waste, and autovacuum issues on Supabase before they turned into outages. Instead of
              guessing what will break as we grow, we get concrete SQL fixes and clear capacity
              forecasts.&rdquo;
            </blockquote>
            <figcaption className={styles.partnerQuoteFooter}>
              <div className={styles.partnerQuoteAuthor}>
                <span className={styles.partnerQuoteName}>Jiahui J.</span>
                <span className={styles.partnerQuoteRole}>Head of Platform Engineering at Outtake</span>
              </div>
              <span
                role="img"
                aria-label="Outtake"
                className={styles.partnerQuoteLogoMask}
                style={{
                  width: `${Math.round(22 * (137 / 25))}px`,
                  WebkitMaskImage: `url(${outtakeLogoUrl})`,
                  maskImage: `url(${outtakeLogoUrl})`,
                }}
              />
            </figcaption>
          </figure>
        </section>

        {/* 2. Enterprise ASH & AAS */}
        <section className={styles.section}>
          <div className={styles.sectionHeader}>
            <span className={styles.eyebrow}>Active Session History &amp; AAS</span>
            <h2 className={styles.sectionTitle}>
              Enterprise ASH and AAS (p95/p99) on any Supabase cluster
            </h2>
            <p className={styles.sectionLede}>
              CPU charts hide lock storms and I/O waits until users feel timeouts. PostgresAI samples{' '}
              <code>pg_stat_activity</code> continuously and turns wait events into Average Active
              Sessions (AAS) with <code>Mean</code>, <code>p95</code>, <code>p99</code>, and honest{' '}
              <code>CPU*</code> wait-gap labels on every Supabase cluster size.
            </p>
          </div>

          <div className={styles.mediaShowcase} style={{ marginTop: 0, marginBottom: '2.5rem' }}>
            <figure className={styles.screenshotFigure}>
              <div className={styles.windowChrome}>
                <div className={styles.windowDots} aria-hidden="true">
                  <span />
                  <span />
                  <span />
                </div>
                <span className={styles.windowTitle}>
                  PostgresAI Console v4 · Live ASH on 8-vCPU Supabase Postgres
                </span>
                <button
                  type="button"
                  className={styles.zoomButton}
                  onClick={() => setLightboxOpen(true)}
                >
                  Expand
                </button>
              </div>
              <button
                type="button"
                className={styles.screenshotButton}
                onClick={() => setLightboxOpen(true)}
                aria-label="Expand live PostgresAI Console v4 screenshot"
              >
                <img
                  src={CONSOLE_SCREENSHOT_URL}
                  alt="PostgresAI Console v4 live Active Session History dashboard on an 8-vCPU Supabase Postgres instance showing a Lock storm peaking at Total AAS 51 (Lock 45, CPU* 6), Window p95 28.5 and p99 46.5, per-wait-event percentiles, and the Work with AI handoff button"
                  className={styles.screenshotImg}
                />
              </button>
              <figcaption className={styles.screenshotCaption}>
                Live Active Session History (ASH) on an 8-vCPU Supabase Postgres instance: a{' '}
                <code>Lock</code> storm peaking at <code>Total AAS 51</code> (<code>Lock 45</code>,{' '}
                <code>CPU* 6</code>) with <code>Window p95 28.5 · p99 46.5</code>, per-wait-event
                percentiles, and one-click <code>&gt;_ Work with AI</code> handoff.
              </figcaption>
            </figure>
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
        </section>

        {/* 3. Health Analysis + Cliffs & Walls + Prioritized Issues */}
        <section className={styles.section}>
          <div className={styles.sectionHeader}>
            <span className={styles.eyebrow}>Health Analysis &amp; Problem Forecasting</span>
            <h2 className={styles.sectionTitle}>
              Find silent Postgres decay and forecast cliffs before an outage
            </h2>
            <p className={styles.sectionLede}>
              Continuous health checks run automatically after deploy and open prioritized Issues
              with evidence, severity, and SQL action plans ready for your team or coding agent.
            </p>
          </div>

          <div className={styles.cardGrid3}>
            {HEALTH_CHECKS.map((item) => (
              <div key={item.title} className={styles.card}>
                <h3 className={styles.cardTitle}>{item.title}</h3>
                <p className={styles.cardBody}>{item.description}</p>
              </div>
            ))}
          </div>

          <div className={styles.issuePreview}>
            <div className={styles.issuePreviewHeader}>
              <span className={styles.issuePreviewTitle}>
                Example Console Issue output (first reports arrive within ~30 minutes)
              </span>
              <span className={styles.issuePreviewBadge}>Actionable SQL + Agent Handoff</span>
            </div>
            <pre className={styles.codeBlock}>{`[HIGH]   Unused & redundant indexes on public.events (14.2 GB reclaimable)
[HIGH]   Autovacuum falling behind on public.sessions (xmin pinned 47m by idle tx)
[MEDIUM] Wall forecast: connections trend reaches max_connections limit in ~19 days
[MEDIUM] Invalid index idx_orders_created_at_new left by failed CONCURRENTLY build

Next step: open in Console Issues, run in your coding agent via MCP, or escalate to an expert.`}</pre>
          </div>
        </section>

        {/* 4. Built for your AI coding agent */}
        <section id="ai-agents" className={styles.section}>
          <div className={styles.sectionHeader}>
            <span className={styles.eyebrow}>Agent-Native Workflow</span>
            <h2 className={styles.sectionTitle}>
              Built for Antigravity, Claude Code, Codex, Cursor, and OpenCode
            </h2>
            <p className={styles.sectionLede}>
              Give your coding agent real Supabase telemetry instead of guesses. Install Apache 2.0
              PostgreSQL 17-19 skills, connect the read-only-first MCP server, query Parquet
              history with DuckDB SQL, and escalate to a human PostgresAI expert when the agent hits
              a wall.
            </p>
          </div>

          <div className={styles.terminalPanel}>
            <div className={styles.terminalHeader}>
              <span className={styles.terminalTitle}>Terminal · CLI &amp; MCP</span>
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
            <Link to="/blog/20261207-postgres-agent-skills">Explore PG 17-19 agent skills</Link>
          </div>
        </section>

        {/* 5. Zero static DB passwords (Supabase Trusted Partner OAuth) */}
        <section className={styles.section}>
          <div className={styles.sectionHeader}>
            <span className={styles.eyebrow}>Security &amp; Data Privacy</span>
            <h2 className={styles.sectionTitle}>
              Zero static DB passwords with Supabase Trusted Partner OAuth
            </h2>
            <p className={styles.sectionLede}>
              Connect your Supabase projects in three clicks. No shared superuser credentials, no
              manual network rules, and no access to your application data.
            </p>
          </div>

          <div className={styles.cardGrid2}>
            {SECURITY_FACTS.map((fact) => (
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
              Every plan includes full ASH &amp; AAS monitoring, automated health checks, CLI,
              MCP server, and concurrent non-production clusters. Start with a 14-day free trial on
              your first plan.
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
                  href={SUPABASE_ONBOARDING_URL}
                  className={plan.recommended ? styles.primaryCtaFull : styles.secondaryCtaFull}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Start {plan.name} with Supabase
                </a>
              </div>
            ))}
          </div>

          <p className={styles.pricingFooter}>
            Need custom retention, SSO, or multi-region clusters?{' '}
            <Link to="/pricing">Compare all plans and Enterprise options</Link>. Partner-sponsored
            organizations use Scale billed to the partner.
          </p>
        </section>

        {/* 7. FAQ */}
        <section className={styles.section}>
          <div className={styles.sectionHeader}>
            <span className={styles.eyebrow}>FAQ</span>
            <h2 className={styles.sectionTitle}>Common questions from Supabase teams</h2>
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
            Connect your Supabase project in 1 click
          </h2>
          <p className={styles.finalCtaBody}>
            Live ASH dashboards in 10 minutes. First health analysis and prioritized issues in 30
            minutes. 14-day free trial with no credit card on Starter, Growth, and Scale.
          </p>
          <div className={styles.finalCtaActions}>
            <a
              href={SUPABASE_ONBOARDING_URL}
              className={styles.primaryCta}
              target="_blank"
              rel="noopener noreferrer"
            >
              Connect Supabase with OAuth
            </a>
            <Link to={QUICKSTART_URL} className={styles.secondaryCta}>
              Read Supabase quick start
            </Link>
          </div>
        </section>
      </main>

      {lightboxOpen && (
        <div
          className={styles.lightbox}
          role="dialog"
          aria-modal="true"
          aria-label="Expanded PostgresAI Console v4 screenshot"
          onClick={() => setLightboxOpen(false)}
        >
          <button
            type="button"
            className={styles.lightboxClose}
            onClick={() => setLightboxOpen(false)}
            aria-label="Close expanded screenshot"
          >
            &times;
          </button>
          <img
            src={CONSOLE_SCREENSHOT_URL}
            alt="PostgresAI Console v4 live Active Session History dashboard on Supabase Postgres"
            className={styles.lightboxImg}
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}
    </Layout>
  )
}
