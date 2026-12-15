import React, { useEffect, useState } from 'react'
import Layout from '@theme/Layout'
import Head from '@docusaurus/Head'
import Link from '@docusaurus/Link'
import useBrokenLinks from '@docusaurus/useBrokenLinks'
import JsonLd, { MONITORING_JSON_LD } from '@site/src/components/JsonLd'

import {
  type WaitKey,
  BLOCKER,
  BLOCKER_DURATION,
  BLOCKER_SECONDS,
  BLOCKER_TEXT,
  BY_BLOCKER,
  BY_EVENT,
  BY_QUERY,
  BY_TEXT,
  BUCKETS,
  LOCK_QUERIES,
  PEAK,
  PEAK_INDEX,
  PEAK_TOTAL,
  SERIES,
  WAITS,
  Y_MAX,
} from './_example'
import styles from './styles.module.css'

const CONSOLE_URL = 'https://console.postgres.ai/addorg'
const GITHUB_URL = 'https://github.com/postgres-ai/postgresai'
const SKILLS_URL = `${GITHUB_URL}/tree/main/skills`
const SKILL_RAW_URL = 'https://raw.githubusercontent.com/postgres-ai/postgresai/main/skills/postgresai/SKILL.md'
const INSTALL_HOWTO = '/docs/postgresai-howtos/install-postgres-ai-monitoring-from-postgresai-console'
const DOCS = '/docs/monitoring'
const SQL_REFERENCE = `${DOCS}/sql-reference`
const CLIFFS_DOCS = `${DOCS}/cliffs-and-walls`
const CLIFFS_BLOG = '/blog/20261209-cliffs-and-walls'
const HEALTH_CONTROL_BLOG = '/blog/20261210-continuous-health-control'
const PG_ASH_BLOG = '/blog/20261207-pg-ash-2-0'
const MON_V4_BLOG = '/blog/20261208-monitoring-v4'

const DESCRIPTION =
  'PostgresAI Monitoring v4 (public beta): Postgres monitoring that tells you what broke, and what to fix next. Wait-event RCA, Continuous Health Control, Cliffs & Walls, and DuckDB SQL over Parquet for you and your coding agent, from $16/cluster/mo. 14-day free trial on your first plan, no card required.'

// The social card for this page, 1200x630.
const CARD_URL = 'https://postgres.ai/img/og-monitoring-v2.png'
const CARD_ALT = 'PostgresAI Monitoring v4: Postgres monitoring that tells you what broke, and what to fix next.'

// Recommended agent setup prompt using npx pgai skills.
const AGENT_PROMPT = `Run \`npx pgai skills\` to install the PostgresAI skills, then set up PostgresAI Monitoring for my Postgres database.

1. Follow the \`postgresai\` skill to connect my database (or approve Supabase access in the browser).
2. Deploy monitoring and confirm telemetry is flowing.
3. Wait for the first checkup issues, then list them from highest severity to lowest with concrete next steps.`

const CMD_BY_EVENT = `$ npx pgai mon sql --project shop \\
  "select concat_ws(':',
       nullif(labels['wait_event_type'], 'CPU*'),
       labels['wait_event']) as wait_event,
     sum(value)::int as sessions
   from (select * from pgai_samples(
       'pgwatch_wait_events_total',
       [['datname', '!=', 'server_process']],
       epoch_ms(timestamp '2026-11-12 14:35:45'),
       epoch_ms(timestamp '2026-11-12 14:36:15'))
     qualify ts = max(ts)
       over (partition by labels['dbname']))
   where not stale
   group by 1 order by 2 desc"`

const CMD_BY_QUERY = `$ npx pgai mon sql --project shop \\
  "select labels['query_id'] as query_id,
     sum(value)::int as sessions
   from (select * from pgai_samples(
       'pgwatch_wait_events_total',
       [['wait_event', '=', 'transactionid'],
        ['datname', '!=', 'server_process']],
       epoch_ms(timestamp '2026-11-12 14:35:45'),
       epoch_ms(timestamp '2026-11-12 14:36:15'))
     qualify ts = max(ts)
       over (partition by labels['dbname']))
   where not stale
   group by 1 order by 2 desc limit 3"`

const CMD_BY_BLOCKER = `$ npx pgai mon sql --project shop \\
  "select labels['blocker_query_id'] as blocker_query_id,
     max(value)::int as tx_ms
   from pgai_samples('pgwatch_lock_waits_blocker_tx_ms',
     [['blocked_query_id', '=', '${LOCK_QUERIES[0][0]}']],
     epoch_ms(timestamp '2026-11-12 14:35:45'),
     epoch_ms(timestamp '2026-11-12 14:36:15'))
   where not stale group by 1"`

const CMD_BY_TEXT = `$ npx pgai mon sql --project shop \\
  "select query from query_text_names
   where queryid = '${BLOCKER[0]}'"`

const SUPABASE_QUICKSTART = `${DOCS}/getting-started/quickstart-supabase`
const PRIVATELINK_QUICKSTART = `${DOCS}/getting-started/quickstart-rds-privatelink`
const SECURITY = '/security'

const X_LABELS = ['13:00', '13:30', '14:00', '14:30', '15:00', '15:30', '16:00']
const Y_LABELS = [300, 200, 100, 0]

const AREAS: { question: string; data: React.ReactNode }[] = [
  {
    question: 'What do sessions wait for?',
    data: (
      <>
        Hosted Active Session History (ASH) from <code>pg_stat_activity</code>, sampled every 15 seconds with honest{' '}
        <code>CPU*</code> wait-gap labels and stored in Parquet. For 1-second pure-SQL sampling inside Postgres with{' '}
        <code>pg_cron</code> and zero C/Rust extensions, pair it with open-source{' '}
        <Link to={PG_ASH_BLOG}>pg_ash 2.0</Link>.
      </>
    ),
  },
  {
    question: 'Which queries cost the most?',
    data: 'pg_stat_statements across 16 columns (including WAL and planning time), with per-second rates, per-call averages, and workload share.',
  },
  {
    question: 'Who blocks whom?',
    data: 'Lock waits with blocker PID and query ID sampled every 30 seconds, plus long transactions and idle-in-transaction sessions.',
  },
  {
    question: 'Does autovacuum keep up?',
    data: 'Active workers, vacuum queue, dead tuples, xmin horizon holders that block cleanup, and transaction ID wraparound risk.',
  },
  {
    question: 'Which tables and indexes bloat?',
    data: 'Relation sizes, table and index bloat estimates, plus unused, redundant, and invalid indexes.',
  },
  {
    question: 'Are replicas and the WAL archive behind?',
    data: 'Replication lag, replication slots, WAL generation rate, and archive lag.',
  },
  {
    question: 'How close are you to max_connections?',
    data: 'Sessions grouped by state against your configured connection limits.',
  },
  {
    question: 'Which hard limits or cliffs come next?',
    data: (
      <>
        Cliffs &amp; Walls evaluates 25 version-aware checks (11 hard walls, 14 performance cliffs) on Growth and Scale
        with runway forecasts and PG 18/19 upgrade simulation. <Link to={CLIFFS_DOCS}>Cliffs &amp; Walls →</Link>
      </>
    ),
  },
]

// Plain words next to the wait event names in the chart legend.
const GLOSS: Partial<Record<WaitKey, string>> = { lwlock: 'lock manager contention' }

// Shown only after the page hydrates: without JavaScript there is no button
// that does nothing, and the prompt stays selectable text.
function CopyButton({ text }: { text: string }): JSX.Element | null {
  const [ready, setReady] = useState(false)
  const [copied, setCopied] = useState(false)
  useEffect(() => setReady(typeof navigator !== 'undefined' && Boolean(navigator.clipboard)), [])
  if (!ready) return null
  const copy = () => {
    void navigator.clipboard.writeText(text).then(() => {
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2000)
    })
  }
  return (
    <button data-pgai-cta="npx_copy" data-pgai-target="npx pgai skills" type="button" className={styles.copy} onClick={copy} aria-live="polite">
      {copied ? 'Copied' : 'Copy prompt'}
    </button>
  )
}

function Terminal({
  title,
  label,
  wrap = true,
  compact = false,
  action,
  children,
}: {
  title: string
  label: string
  wrap?: boolean
  compact?: boolean
  action?: React.ReactNode
  children: React.ReactNode
}): JSX.Element {
  return (
    <div className={compact ? `${styles.window} ${styles.compact}` : styles.window}>
      <div className={styles.titleBar}>
        <span className={styles.dots} aria-hidden="true">
          <i />
          <i />
          <i />
        </span>
        <span className={styles.windowTitle}>{title}</span>
        <span className={styles.windowAction}>{action}</span>
      </div>
      <pre className={wrap ? `${styles.term} ${styles.wrap}` : styles.term} tabIndex={0} aria-label={label}>
        {children}
      </pre>
    </div>
  )
}

function CtaGroup(): JSX.Element {
  return (
    <div className={styles.cta}>
      <div className={styles.actions}>
        <a className={styles.primary} href={CONSOLE_URL}>
          Start in Console
        </a>
        <a className={styles.secondary} href="#agent">
          Start with your agent
        </a>
      </div>
      <p className={styles.price}>
        14-day free trial on your first plan, no card required across Starter ($16/cluster/mo), Growth
        ($128/cluster/mo), and Scale ($512/cluster/mo). <Link to="/pricing">Pricing →</Link>
      </p>
    </div>
  )
}

function Chart(): JSX.Element {
  return (
    <div
      className={styles.chart}
      role="img"
      aria-label={`Example chart: active sessions over three hours, stacked by wait event. A steady 20 to 30 sessions, then a sharp rise to ${PEAK_TOTAL} at 14:36, most of them waiting for the transactionid lock, and a slower decline over the next 20 minutes.`}
    >
      <div className={styles.yAxis} aria-hidden="true">
        {Y_LABELS.map((y) => (
          <span key={y}>{y}</span>
        ))}
      </div>
      <div className={styles.plot} aria-hidden="true">
        <span className={styles.peakNote} style={{ left: `${((PEAK_INDEX + 0.5) / BUCKETS) * 100}%` }}>
          {PEAK_TOTAL} at 14:36
        </span>
        <div className={styles.bars}>
          {SERIES.map((b, i) => (
            <div key={i} className={styles.bar}>
              {WAITS.map((w) => (
                <i key={w.key} data-w={w.key} style={{ height: `${(b[w.key] / Y_MAX) * 100}%` }} />
              ))}
            </div>
          ))}
        </div>
      </div>
      <div className={styles.xAxis} aria-hidden="true">
        {X_LABELS.map((x) => (
          <span key={x}>{x}</span>
        ))}
      </div>
    </div>
  )
}

export default function MonitoringPage(): JSX.Element {
  const brokenLinks = useBrokenLinks()
  brokenLinks.collectAnchor('investigating-a-spike')
  brokenLinks.collectAnchor('checkups')
  return (
    <Layout title="PostgresAI Monitoring v4" description={DESCRIPTION}>
      <Head>
        <meta property="og:image" content={CARD_URL} />
        <meta property="og:image:width" content="1200" />
        <meta property="og:image:height" content="630" />
        <meta property="og:image:alt" content={CARD_ALT} />
        <meta name="twitter:image" content={CARD_URL} />
        <meta name="twitter:image:alt" content={CARD_ALT} />
      </Head>
      <JsonLd data={MONITORING_JSON_LD} />
      <main className={styles.page}>
        <section className={styles.hero}>
          <p className={styles.product}>PostgresAI Monitoring v4 (public beta)</p>
          <h1 className={styles.title}>Postgres monitoring that tells you what broke, and what to fix next.</h1>
          <p className={styles.lede}>
            Wait-event RCA, Continuous Health Control, Cliffs &amp; Walls, and raw DuckDB SQL over Parquet in S3 for you
            and your coding agent, from $16/cluster/mo.
          </p>
          <CtaGroup />

          <figure id="investigating-a-spike" className={styles.example}>
            <figcaption className={styles.exampleHead}>
              <h2 className={styles.exampleTitle}>Investigating a spike after it ends</h2>
              <p>Active sessions jump from 20-30 to {PEAK_TOTAL} at 14:36, then recover before you open psql. Now what?</p>
            </figcaption>
            <div className={styles.readers}>
              <div className={styles.reader}>
                <p className={styles.who}>
                  <b>You, in Console dashboards</b> <span>active session history, 3 hours</span>
                </p>
                <Chart />
                <ul className={styles.legend}>
                  {[...WAITS].sort((a, b) => PEAK[b.key] - PEAK[a.key]).map((w) => (
                    <li key={w.key}>
                      <i data-w={w.key} aria-hidden="true" />
                      <span>
                        {w.type === w.event ? w.type : `${w.type}: ${w.event}`}
                        {GLOSS[w.key] && <small className={styles.gloss}> ({GLOSS[w.key]})</small>}
                      </span>
                      <b>{PEAK[w.key]}</b>
                    </li>
                  ))}
                </ul>
                <p className={styles.note}>
                  Sessions at 14:36, grouped by wait event. CPU* marks active sessions where Postgres reports no wait
                  event -- either CPU work or an uninstrumented wait (<a href="https://gaps.wait.events/">gaps.wait.events</a>).
                </p>
                <div className={styles.after}>
                  <p className={styles.finding}>
                    <b>The finding:</b> {PEAK.lock} of {PEAK_TOTAL} sessions wait on a row lock, and one query ID holds{' '}
                    {LOCK_QUERIES[0][1]} of them. Its blocker kept a transaction open for {BLOCKER_DURATION} (
                    {BLOCKER_SECONDS} seconds, starting right before lock waits rose at 14:32) while running{' '}
                    <code>{BLOCKER_TEXT}</code>.
                  </p>
                  <p className={styles.finding}>
                    <b>Example Issue (illustrative):</b> <code>Lock:transactionid spike on orders</code> · Owner:
                    app-backend · Next step: check why the transaction running <code>UPDATE orders</code> stayed open
                    for {BLOCKER_DURATION}, keep writes short, and compare wait events in a matching traffic window.{' '}
                    <Link to="/docs/postgresai-howtos/how-to-work-with-issues">How Issues work →</Link>
                  </p>
                  <p className={styles.note}>
                    Illustrative example using real Monitoring v4 views and CLI commands. Your agent can inspect any
                    Console dashboard URL with <code>npx pgai mon dashboard</code>, query raw Parquet telemetry via the{' '}
                    <Link to={SQL_REFERENCE}>DuckDB SQL reference</Link>, or inspect query plans in our free,
                    browser-local <Link to="/tools/explain">Agentic EXPLAIN Analyzer</Link>.{' '}
                    <Link to={DOCS}>Monitoring docs →</Link>
                  </p>
                </div>
              </div>
              <div className={styles.reader}>
                <p className={styles.who}>
                  <b>Your agent, with DuckDB SQL</b> <span>the stored Parquet history of 14:36</span>
                </p>
                <Terminal title="npx pgai mon sql" label="Shell example: wait events at the peak using DuckDB SQL" wrap={false}>
                  <span className={styles.comment}># What did active sessions wait for at 14:36?</span>
                  {'\n'}
                  <span className={styles.cmd}>{CMD_BY_EVENT}</span>
                  {'\n'}
                  {BY_EVENT}
                </Terminal>
                <p className={styles.step}>Next, your agent drills into the lock chain in the same shell (or via MCP):</p>
                <Terminal
                  title="npx pgai mon sql"
                  label="Shell example: waiting query IDs, blocker transaction age, and normalized SQL"
                  wrap={false}
                  compact
                >
                  <span className={styles.comment}># Which queries waited for Lock:transactionid?</span>
                  {'\n'}
                  <span className={styles.cmd}>{CMD_BY_QUERY}</span>
                  {'\n'}
                  {BY_QUERY}
                  {'\n\n'}
                  <span className={styles.comment}># Who blocked them, and how old was its transaction (ms)?</span>
                  {'\n'}
                  <span className={styles.cmd}>{CMD_BY_BLOCKER}</span>
                  {'\n'}
                  {BY_BLOCKER}
                  {'\n\n'}
                  <span className={styles.comment}># What normalized SQL did the blocker run?</span>
                  {'\n'}
                  <span className={styles.cmd}>{CMD_BY_TEXT}</span>
                  {'\n'}
                  {BY_TEXT}
                </Terminal>
              </div>
            </div>
          </figure>
        </section>

        <section className={styles.warn} aria-labelledby="checkups">
          <h2 id="checkups" className={styles.warnTitle}>Continuous Health Control warns you early</h2>
          <ul className={styles.hear}>
            <li>
              <b>Automated Issues:</b> your first checkup inspects indexes, table and index bloat, Postgres version, and
              risky settings right away; after 24 hours, daily query and wait-event checks keep opening prioritized
              Issues with evidence and next steps.
            </li>
            <li>
              <b>Weekly Health Reports (<code>W001</code>):</b> every Monday, a structured review summarizes regressions,
              workload trends, and open risks.
            </li>
            <li>
              <b>Cliffs &amp; Walls (Growth and Scale):</b> 25 version-aware checks (11 hard walls, 14 performance
              cliffs) forecast runway before storage, XID, MultiXact, or lock ceilings hit production.{' '}
              <Link to={CLIFFS_DOCS}>Cliffs &amp; Walls docs →</Link> ·{' '}
              <Link to={CLIFFS_BLOG}>How forecasting works →</Link>
            </li>
            <li>
              <b>Deep Checkups (beta) and human escalation:</b> deeper architectural reviews in beta, plus direct
              escalation to senior Postgres experts on Scale (2 requests/month, 24-business-hour response).
            </li>
            <li>
              <b>Every plan, with agent parity:</b> issue updates by email or Slack, and full CLI (<code>npx pgai</code>
              ) and 19-tool MCP parity. Keep your existing on-call pager.{' '}
              <Link to={HEALTH_CONTROL_BLOG}>Continuous Health Control →</Link>
            </li>
          </ul>
        </section>

        <section className={styles.section} aria-labelledby="what-it-keeps">
          <h2 id="what-it-keeps">What Monitoring v4 keeps</h2>
          <p className={styles.prose}>
            Monitoring v4 is in public beta. A single Rust binary (<code>pgai-mon</code>) collects Postgres system views
            and writes day-partitioned Parquet files to local disk or S3. Console dashboards,{' '}
            <code>npx pgai mon sql</code>, and our 19-tool MCP server query that same Parquet store with embedded
            DuckDB. <Link to={MON_V4_BLOG}>What changed in v4 →</Link>
          </p>
          <div className={styles.areas}>
            {AREAS.map((a) => (
              <div key={a.question} className={styles.area}>
                <h3>{a.question}</h3>
                <p>{a.data}</p>
              </div>
            ))}
          </div>
          <p className={styles.more}>
            Also collects unified <code>host_*</code> CPU, memory, storage, disk IOPS/latency, and network metrics for
            RDS, Aurora, <Link to="/supabase">Supabase</Link>, and{' '}
            <Link to="/clickhouse">ClickHouse Managed Postgres</Link>.{' '}
            <Link to={`${DOCS}/dashboards/`}>See dashboards →</Link> ·{' '}
            <Link to={SQL_REFERENCE}>DuckDB SQL reference →</Link> ·{' '}
            <Link to="/tools/explain">Free EXPLAIN Analyzer →</Link>
          </p>
        </section>

        <section className={styles.section} aria-labelledby="comparison">
          <h2 id="comparison">Compared with CloudWatch, Datadog, and DIY Grafana</h2>
          <p className={styles.prose}>
            CloudWatch and Datadog are solid general monitoring tools. Here is where PostgresAI differs, based on their
            public documentation:
          </p>
          <dl className={`${styles.facts} ${styles.factsWide}`}>
            <div>
              <dt>Postgres depth</dt>
              <dd>
                <span>CloudWatch (RDS for PostgreSQL): instance-wide metrics, no table or index bloat estimates.</span>
                <span>Datadog: bloat collection is off by default, and there is no autovacuum queue metric.</span>
                <span><b>PostgresAI:</b> bloat estimates, autovacuum queue, and xmin horizon holders enabled by default, all queryable with DuckDB SQL.</span>
              </dd>
            </div>
            <div>
              <dt>Price and trials</dt>
              <dd>
                <span>CloudWatch Database Insights: Standard is free (7 days); Advanced adds per-query views and lock trees billed per vCPU-hour.</span>
                <span>Datadog Database Monitoring: $70 per database host per month, billed annually.</span>
                <span>
                  <b>PostgresAI:</b> Starter ($16/cluster/mo, 14-day retention), Growth ($128/cluster/mo, 90-day
                  retention, Cliffs &amp; Walls), and Scale ($512/cluster/mo, 13-month retention, read replicas,
                  dedicated host, PrivateLink, Grafana, and 2 expert requests/month) all include a 14-day free trial on
                  your first plan, with no card required. <Link to="/pricing">Pricing →</Link>
                </span>
              </dd>
            </div>
            <div>
              <dt>postgres_exporter + Grafana (self-hosted)</dt>
              <dd>
                <span>Free and open source, but you maintain it. <code>pg_stat_statements</code> is off by default and bloat is not included.</span>
                <span><b>PostgresAI:</b> both on by default, plus per-query wait-event history, DuckDB SQL, daily checkups, and an Apache-2.0 open-source core.</span>
              </dd>
            </div>
          </dl>
          <details className={styles.sources}>
            <summary>Sources</summary>
            <p>
              <a href="https://docs.aws.amazon.com/AmazonCloudWatch/latest/monitoring/Database-Insights.html">Database Insights</a>,{' '}
              <a href="https://aws.amazon.com/cloudwatch/pricing/">CloudWatch pricing</a>,{' '}
              <a href="https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/rds-metrics.html">RDS metrics</a>,{' '}
              <a href="https://www.datadoghq.com/pricing/list/">Datadog pricing</a>,{' '}
              <a href="https://docs.datadoghq.com/integrations/postgres/">Datadog Postgres integration</a>,{' '}
              <a href="https://github.com/prometheus-community/postgres_exporter">postgres_exporter</a>; checked December 2026.
            </p>
          </details>
        </section>

        <section className={styles.section} aria-labelledby="start">
          <h2 id="start">Set it up with your AI agent</h2>
          <div className={styles.fit}>
            <h3>Which setup fits your database</h3>
            <dl className={styles.facts}>
              <div>
                <dt>Public endpoint: RDS, Aurora, Neon, Cloud SQL, Azure, self-managed</dt>
                <dd>
                  PostgresAI runs the monitoring instance for you. If you use IP allowlists, Console shows the static IP
                  before you deploy.
                  <span className={styles.neonNote}>Neon note: 30-second metric queries keep the compute awake.</span>
                </dd>
              </div>
              <div>
                <dt>RDS in a private subnet</dt>
                <dd>
                  AWS PrivateLink on Scale ($512/cluster/mo, up to 5 replicas included). Supported for single RDS
                  instances; Aurora PrivateLink is not yet supported.{' '}
                  <Link to={PRIVATELINK_QUICKSTART}>Setup guide →</Link>
                </dd>
              </div>
              <div>
                <dt>Supabase</dt>
                <dd>
                  <Link to="/supabase">PostgresAI for Supabase</Link>: 1-click Trusted Partner OAuth with no connection
                  string or password to copy. Works on any plan, with Supabase host metrics included.{' '}
                  <Link to={SUPABASE_QUICKSTART}>Quickstart →</Link>
                </dd>
              </div>
              <div>
                <dt>ClickHouse Managed Postgres</dt>
                <dd>
                  <Link to="/clickhouse">PostgresAI for ClickHouse Managed Postgres</Link>: auto-detected{' '}
                  <code>.pg.clickhouse.cloud</code> preset, static <code>/32</code> egress IP for IP allowlists, and
                  unified ClickHouse Cloud <code>host_*</code> metrics via a Basic Service API Reader key.
                </dd>
              </div>
              <div>
                <dt>Other private networks</dt>
                <dd><Link to="/contact">Contact us →</Link></dd>
              </div>
            </dl>
          </div>
          <div className={styles.ways}>
            <div className={styles.way} id="agent">
              <h3>Paste this prompt into your agent</h3>
              <Terminal title="Prompt" label="Agent prompt" wrap action={<CopyButton text={AGENT_PROMPT} />}>
                {AGENT_PROMPT}
              </Terminal>
              <ul className={styles.steps}>
                <li>Antigravity, Claude Code, Codex, Cursor, OpenCode, or any agent that runs commands.</li>
                <li>Run <code>npx pgai skills</code> to install our Apache-2.0 Postgres 17-19 skills alongside the PostgresAI skill.</li>
                <li>
                  Setup creates a read-only role (<code>postgres_ai_mon</code>), a <code>postgres_ai</code> schema, and{' '}
                  <code>pg_stat_statements</code>. Nothing else changes without your approval:{' '}
                  <a href={SKILL_RAW_URL}>SKILL.md</a>.
                </li>
              </ul>
            </div>
            <div className={`${styles.way} ${styles.waySide}`}>
              <div className={styles.agentStart}>
                <h3>Install Postgres skills + MCP</h3>
                <p><code>npx pgai skills</code> · <a href={SKILLS_URL}>Browse skills on GitHub →</a></p>
                <p>For headless or remote agents, set an API key instead of browser sign-in.</p>
              </div>
              <h3>Prefer to set it up in the browser?</h3>
              <ol className={styles.steps}>
                <li>Sign in to PostgresAI Console and create an organization.</li>
                <li>
                  Open <b>DB health</b> &rarr; <b>Monitoring instances</b> and pick Starter ($16/cluster/mo), Growth
                  ($128/cluster/mo, 90-day retention), or Scale ($512/cluster/mo, replicas and dedicated host). All
                  three include a 14-day free trial on your first plan, with no card required.
                </li>
                <li>
                  Paste your database URL, or for <Link to="/supabase">Supabase</Link>, approve access via 1-click
                  Trusted Partner OAuth with no password required.
                </li>
                <li>
                  Click <b>Test connection</b> &rarr; <b>Deploy</b>.
                </li>
              </ol>
              <div className={styles.actions}>
                <a className={styles.secondary} href={CONSOLE_URL}>
                  Open PostgresAI Console
                </a>
                <Link className={styles.plain} to={INSTALL_HOWTO}>
                  Step by step
                </Link>
              </div>
            </div>
          </div>
        </section>

        <section className={styles.section} aria-labelledby="professional-way">
          <h2 id="professional-way">The people behind it</h2>
          <ul className={styles.points}>
            <li>
              Your agent follows the same order we use in production consulting: golden signals first, wait events
              second, then the exact query and lock chain.
            </li>
            <li>
              When an incident needs a senior Postgres engineer, escalate it directly: Scale includes 2 expert requests
              per month (24-business-hour response), and you can add more anytime. For larger engagements, see{' '}
              <Link to="/consulting">PostgresAI consulting</Link>.
            </li>
          </ul>
        </section>

        <section className={styles.section} aria-labelledby="data-privacy-metadata-only">
          <h2 id="data-privacy-metadata-only"><Link to={`${DOCS}#data-privacy-metadata-only`}>Data privacy →</Link></h2>
          <p className={styles.prose}>
            We collect metadata only: no table rows, no application data, and no query parameter values (with one
            configurable exception below).
          </p>
          <ul className={styles.points}>
            <li>
              Collected: system view counters, wait events, object names, and normalized query texts with{' '}
              <code>$1</code>, <code>$2</code> placeholders.
            </li>
            <li>
              The one exception (on by default): health checks capture the first 500 characters of the query holding the
              xmin horizon as written, which may include literals. Set{' '}
              <code>postgresai.capture_query_preview=off</code> to disable it.
            </li>
            <li>
              Credentials: an admin login runs once to create the read-only role and is never stored, or you can run the
              SQL yourself (<code>npx pgai prepare-db --print-sql</code>). The collector always connects as the
              read-only role.
            </li>
            <li>
              <Link to={SUPABASE_QUICKSTART}>Supabase</Link> host metrics: PostgresAI reads the project's secret key on
              demand, holds it in memory for up to 1 hour, never writes it to disk, and logs each use.
            </li>
            <li>
              Every collector query and Parquet view is open source in{' '}
              <a href={GITHUB_URL}>postgres-ai/postgresai on GitHub</a> (<code>mon/schema/views.sql</code> and
              collector SQL definitions).
            </li>
          </ul>
          <div className={styles.review}>
            <h3>For a security review</h3>
            <ul className={styles.points}>
              <li>
                Where it runs: managed monitoring instances run in PostgresAI cloud (shared host on Starter and Growth;
                dedicated VM in the provider and region you choose on Scale).
              </li>
              <li>
                <Link to={SECURITY}>SOC 2 Type 2</Link>: PostgresAI Platform Security and Availability criteria,
                examined by Sensiba LLP (March 4 to June 4, 2026). Issued to DBLab Inc., an affiliate of Nombox LLC
                d.b.a. PostgresAI, and shared under NDA on request.
              </li>
              <li>
                Sub-processors and regions:{' '}
                <Link to="/docs/platform/service-providers">published sub-processor list</Link>.
              </li>
              <li>
                Open-source CLI &amp; collector: inspect or pin releases on{' '}
                <a href={`${GITHUB_URL}/releases`}>GitHub Releases</a> and npm (<code>pgai</code> /{' '}
                <code>postgresai</code>).
              </li>
            </ul>
          </div>
        </section>

        <section className={styles.section} aria-labelledby="supported-postgres-versions">
          <h2 id="supported-postgres-versions">Supported Postgres versions</h2>
          <dl className={styles.facts}>
            <div>
              <dt>Versions</dt>
              <dd>
                PostgreSQL 14 through 18 (plus 19 tested through RC1; 19.0 GA validation in progress).{' '}
                <Link to={`${DOCS}#supported-postgres-versions`}>Details</Link>.
              </dd>
            </div>
            <div>
              <dt>Source</dt>
              <dd>
                Open-source core, Apache 2.0 (<a href={GITHUB_URL}>github.com/postgres-ai/postgresai</a>). PostgresAI
                Console runs it for you.
              </dd>
            </div>
          </dl>
        </section>

        <section className={styles.closing}>
          <p>Set it up while your database is healthy. Start a 14-day free trial on your first plan, with no card required.</p>
          <CtaGroup />
        </section>
      </main>
    </Layout>
  )
}
