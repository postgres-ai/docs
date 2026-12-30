import React, { useRef, useState } from 'react'
import Layout from '@theme/Layout'
import Head from '@docusaurus/Head'
import Link from '@docusaurus/Link'
import styles from './styles.module.css'

const PAGE_TITLE = 'PostgresAI Auditor (AAA)'
const DESCRIPTION =
  'Independent Postgres review for PRs, MRs, and CRs, in closed beta by invitation. Grounded in accumulated Postgres failure knowledge and live isolated experiments, verified on PGAIBench.'
const OG_IMAGE = 'https://postgres.ai/assets/blog/20261123-pgaibench-og.png'
const OG_ALT =
  'PostgresAI Auditor (AAA): grounded Postgres change review backed by real experiments and PGAIBench.'

const EARLY_ACCESS_MAILTO =
  'mailto:contact@postgres.ai?subject=PostgresAI%20Auditor%20closed%20beta%20invitation&body=Repo%20platform%20(GitHub%2FGitLab)%3A%0APostgres%20version%3A%0AWhat%20we%20want%20to%20audit%3A%0A'
const PGAIBENCH_POST_URL = '/blog/20261123-pgaibench'
const PGAIBENCH_SITE_URL = 'https://pgaibench.dev/'
const SKILLS_URL = '/skills'
const MONITORING_URL = '/products/monitoring'
const DBLAB_URL = '/docs/database-lab'

type TraceTabId = 'diff' | 'experiment' | 'verdict'

const TRACE_TABS: { id: TraceTabId; label: string }[] = [
  { id: 'diff', label: 'Change diff' },
  { id: 'experiment', label: 'Live experiment' },
  { id: 'verdict', label: 'Audit verdict' },
]

const DIFF_LINES = [
  'alter table orders',
  '  add constraint orders_total_chk',
  '  check (total_cents >= 0);',
]

function CheckIcon(): JSX.Element {
  return (
    <svg
      className={styles.checkIcon}
      viewBox="0 0 16 16"
      width="14"
      height="14"
      aria-hidden="true"
      focusable="false"
    >
      <path
        d="M3.5 8.6l3 3 6-7"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

function DiffPanel(): JSX.Element {
  return (
    <>
      <p className={styles.panelTitle}>Enforce non-negative order totals</p>
      <div className={styles.file}>
        <p className={styles.fileHead}>
          <span className={styles.filePath}>
            db/migrations/
            <wbr />
            20261230_orders_total_chk.sql
          </span>
          <span className={styles.fileStat}>+3</span>
        </p>
        <pre className={styles.code}>
          <code>
            <span className={styles.hunk}>{'@@ -0,0 +1,3 @@\n'}</span>
            {DIFF_LINES.map((line, i) => (
              <span key={line} className={styles.lineAdd}>
                <span className={styles.gutter}>{i + 1}</span>
                <span className={styles.sign}>+</span>
                {`${line}\n`}
              </span>
            ))}
          </code>
        </pre>
      </div>
      <ul className={styles.checks}>
        <li>
          <CheckIcon />
          Unit tests pass
        </li>
        <li>
          <CheckIcon />
          Static syntax checks pass
        </li>
        <li>
          <CheckIcon />
          Migration applies on the empty CI database
        </li>
      </ul>
    </>
  )
}

function ExperimentPanel(): JSX.Element {
  return (
    <>
      <div className={styles.runHead}>
        <p className={styles.panelTitle}>One ALTER TABLE stalls app reads and writes</p>
        <p className={styles.panelMeta}>Isolated Postgres 18.7 under app traffic</p>
        <ul className={styles.legend} aria-hidden="true">
          <li>
            <span className={`${styles.swatch} ${styles.swatchHold}`} />
            holds lock
          </li>
          <li>
            <span className={`${styles.swatch} ${styles.swatchWait}`} />
            waits for lock
          </li>
        </ul>
      </div>
      <div className={styles.timeline}>
        <div className={styles.axis} aria-hidden="true">
          <span className={styles.axisStart}>0 s</span>
          <span className={styles.axisMark}>14 s</span>
        </div>
        <ul className={styles.lanes}>
          <li className={styles.lane}>
            <span className={styles.laneName}>session 1</span>
            <span className={styles.track} aria-hidden="true">
              <span className={`${styles.bar} ${styles.barHold} ${styles.spanReport}`} />
            </span>
            <span className={styles.laneNote}>
              Report query runs 14 s and holds <code>AccessShareLock</code>.
            </span>
          </li>
          <li className={styles.lane}>
            <span className={styles.laneName}>session 2</span>
            <span className={styles.track} aria-hidden="true">
              <span className={`${styles.bar} ${styles.barWait} ${styles.spanDdlWait}`} />
              <span className={`${styles.bar} ${styles.barExclusive} ${styles.spanDdlScan}`} />
            </span>
            <span className={styles.laneNote}>
              <code>ALTER TABLE</code> waits for <code>AccessExclusiveLock</code>, then scans the table.
            </span>
          </li>
          <li className={styles.lane}>
            <span className={styles.laneName}>app</span>
            <span className={styles.track} aria-hidden="true">
              <span className={`${styles.bar} ${styles.barBlocked} ${styles.spanApp}`} />
            </span>
            <span className={styles.laneNote}>
              42 reads and writes wait on <code>Lock:relation</code> behind the DDL.
            </span>
          </li>
        </ul>
      </div>
    </>
  )
}

function VerdictPanel(): JSX.Element {
  return (
    <>
      <p className={styles.finding}>
        <span className={styles.severity}>High risk</span>
        <span className={styles.findingTitle}>
          Lock queue on <code>orders</code>
        </span>
      </p>
      <p className={styles.findingText}>
        This <code>ALTER TABLE ... ADD CHECK</code> takes an <code>AccessExclusiveLock</code> for the full table scan and queues behind slow readers.
      </p>
      <pre className={styles.code}>
        <code>
          <span className={styles.line}>
            {'set '}
            <span className={styles.fix}>lock_timeout</span>
            {" = '2s';\n"}
          </span>
          <span className={styles.line}>{'alter table orders\n'}</span>
          <span className={styles.line}>{'  add constraint orders_total_chk\n'}</span>
          <span className={styles.line}>
            {'  check (total_cents >= 0) '}
            <span className={styles.fix}>not valid</span>
            {';\n'}
          </span>
          <span className={styles.line}>{'alter table orders\n'}</span>
          <span className={styles.line}>
            {'  '}
            <span className={styles.fix}>validate constraint</span>
            {' orders_total_chk;\n'}
          </span>
        </code>
      </pre>
      <p className={styles.findingNote}>
        The table scan now runs without blocking reads or writes.
      </p>
    </>
  )
}

const TRACE_PANELS: Record<TraceTabId, () => JSX.Element> = {
  diff: DiffPanel,
  experiment: ExperimentPanel,
  verdict: VerdictPanel,
}

const REVIEW_BASIS = [
  {
    title: 'Accumulated Postgres failure knowledge',
    body: 'Every review checks your change against a continuously growing knowledge base of real production Postgres outages, lock queues, planner cliffs, and replication traps.',
  },
  {
    title: 'Live experiments on isolated Postgres',
    body: 'Standalone LLMs guess from text. Auditor spins up isolated Postgres 17, 18, and 19 instances to reproduce locks, plans, and edge cases before posting a finding.',
  },
  {
    title: 'Works across PRs, MRs, and CRs',
    body: 'Reviews schema migrations, query changes, config updates, and Postgres core or extension patches. Reports real production risks and skips style noise.',
  },
]

const CONTEXT_LEVELS: { title: string; tag: string; body: string; href?: string }[] = [
  {
    title: 'Code only',
    tag: 'Default',
    body: 'Catches structural lock traps, schema mistakes, and SQL regressions right inside your PR or MR with zero database credentials.',
  },
  {
    title: 'PostgresAI Monitoring',
    tag: 'Optional add-on',
    href: MONITORING_URL,
    body: 'Adds real production wait events, table sizes, and query plans.',
  },
  {
    title: 'DBLab thin clones',
    tag: 'Optional add-on',
    href: DBLAB_URL,
    body: 'Adds a full-size production-like rehearsal in seconds without touching primary traffic.',
  },
]

/* Both charts are 292px wide so they render at 1:1 in every layout, and the
   last cell is the exception: the harm that got through, the change held back. */
const HARMS_BLOCKED = Array.from({ length: 12 }, (_, i) => i * 23)

function HarmsChart(): JSX.Element {
  return (
    <svg
      className={styles.unitChart}
      viewBox="0 0 292 61"
      width="292"
      height="61"
      aria-hidden="true"
      focusable="false"
    >
      {HARMS_BLOCKED.map((x) => (
        <rect key={x} x={x} width="16" height="61" rx="2" fill="currentColor" />
      ))}
      <rect className={styles.unitException} x="276" width="16" height="61" rx="2" />
    </svg>
  )
}

/* 378 cells as 42 x 9: 5px dashes with 2px gaps, one stroked line per row. */
const SAFE_ROWS = Array.from({ length: 9 }, (_, i) => `M0 ${i * 7 + 2.5}h${i < 8 ? 292 : 285}`).join('')

function SafeChangesChart(): JSX.Element {
  return (
    <svg
      className={styles.unitChart}
      viewBox="0 0 292 61"
      width="292"
      height="61"
      aria-hidden="true"
      focusable="false"
    >
      <path d={SAFE_ROWS} fill="none" stroke="currentColor" strokeWidth="5" strokeDasharray="5 2" />
      <rect className={styles.unitException} x="287" y="56" width="5" height="5" />
    </svg>
  )
}

export default function AuditorPage(): JSX.Element {
  const [activeTab, setActiveTab] = useState<TraceTabId>('experiment')
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([])

  const onTabKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>, index: number) => {
    const last = TRACE_TABS.length - 1
    let next = -1
    if (event.key === 'ArrowRight') next = index === last ? 0 : index + 1
    else if (event.key === 'ArrowLeft') next = index === 0 ? last : index - 1
    else if (event.key === 'Home') next = 0
    else if (event.key === 'End') next = last
    if (next < 0) return
    event.preventDefault()
    setActiveTab(TRACE_TABS[next].id)
    tabRefs.current[next]?.focus()
  }

  return (
    <Layout title={PAGE_TITLE} description={DESCRIPTION}>
      <Head>
        <meta property="og:title" content={PAGE_TITLE} />
        <meta property="og:description" content={DESCRIPTION} />
        <meta property="og:image" content={OG_IMAGE} />
        <meta property="og:image:alt" content={OG_ALT} />
        <meta name="twitter:card" content="summary_large_image" />
        <meta name="twitter:title" content={PAGE_TITLE} />
        <meta name="twitter:description" content={DESCRIPTION} />
        <meta name="twitter:image" content={OG_IMAGE} />
        <meta name="twitter:image:alt" content={OG_ALT} />
        <link rel="canonical" href="https://postgres.ai/auditor" />
      </Head>

      <main className={styles.page}>
        <div className={styles.container}>
          <section className={styles.hero} aria-labelledby="auditor-title">
            <div className={styles.heroCopy}>
              <p className={styles.status}>Closed beta, available by invitation</p>
              <h1 id="auditor-title" className={styles.title}>
                <span className={styles.titleLine}>PostgresAI</span>{' '}
                <span className={styles.titleLine}>Auditor</span>
              </h1>
              <p className={styles.subtitle}>
                Deep, experiment-backed review for every change that touches Postgres.
              </p>
              <p className={styles.lead}>
                Models know Postgres syntax, yet valid SQL still breaks live databases. Auditor pairs our growing knowledge of real Postgres failures with live isolated experiments to catch lock queues, plan cliffs, and edge cases before merge.
              </p>
              <div className={styles.actions}>
                <a className={styles.primaryBtn} href={EARLY_ACCESS_MAILTO}>
                  Request an invitation
                </a>
                <Link className={styles.secondaryBtn} to={PGAIBENCH_POST_URL}>
                  Read PGAIBench results
                </Link>
              </div>
              <p className={styles.heroNote}>
                Starts code-only on GitHub or GitLab with zero production DB access. Part of PostgresAI AAA (Analyst, Auditor, Actor).
              </p>
            </div>

            <div className={styles.trace} role="group" aria-label="Example PostgresAI Auditor run">
              <div className={styles.tabList} role="tablist" aria-label="Audit stages">
                {TRACE_TABS.map((tab, index) => {
                  const selected = tab.id === activeTab
                  return (
                    <button
                      key={tab.id}
                      ref={(node) => {
                        tabRefs.current[index] = node
                      }}
                      type="button"
                      role="tab"
                      id={`trace-tab-${tab.id}`}
                      aria-selected={selected}
                      aria-controls={`trace-panel-${tab.id}`}
                      tabIndex={selected ? 0 : -1}
                      className={styles.tab}
                      onClick={() => setActiveTab(tab.id)}
                      onKeyDown={(event) => onTabKeyDown(event, index)}
                    >
                      <span className={styles.tabStep} aria-hidden="true">
                        {index + 1}
                      </span>
                      <span className={styles.tabLabel}>{tab.label}</span>
                    </button>
                  )
                })}
              </div>
              <div className={styles.panels}>
                {TRACE_TABS.map((tab) => {
                  const selected = tab.id === activeTab
                  const Panel = TRACE_PANELS[tab.id]
                  return (
                    <div
                      key={tab.id}
                      id={`trace-panel-${tab.id}`}
                      role="tabpanel"
                      aria-labelledby={`trace-tab-${tab.id}`}
                      aria-hidden={!selected}
                      tabIndex={selected ? 0 : -1}
                      className={selected ? styles.panel : `${styles.panel} ${styles.panelHidden}`}
                    >
                      <Panel />
                    </div>
                  )
                })}
              </div>
              <div className={styles.traceFooter}>
                <span>Example run, verified before commenting</span>
                <span className={styles.signature}>Assisted by PostgresAI Auditor</span>
              </div>
            </div>
          </section>

          <section className={styles.band} aria-labelledby="how-heading">
            <h2 id="how-heading" className={styles.bandTitle}>
              How Auditor reviews a change
            </h2>
            <div className={styles.specList}>
              {REVIEW_BASIS.map((item) => (
                <article key={item.title} className={styles.specRow}>
                  <h3 className={styles.specTerm}>{item.title}</h3>
                  <p className={styles.specBody}>{item.body}</p>
                </article>
              ))}
            </div>
          </section>

          <section className={styles.band} aria-labelledby="aaa-heading">
            <h2 id="aaa-heading" className={styles.bandTitle}>
              Grounded in AAA and PGAIBench
            </h2>
            <div className={styles.bandBody}>
              <p className={styles.prose}>
                In{' '}
                <a href={PGAIBENCH_SITE_URL} target="_blank" rel="noopener noreferrer">
                  PGAIBench
                </a>
                , frontier models acting alone broke live two-node Postgres 18.7 clusters 13 times across 949 scored episodes under concurrent load.
              </p>
              <p className={styles.prose}>
                Replaying those changes through AAA (clone gate plus independent Auditor) gave these results:
              </p>
              <div className={styles.results}>
                <div className={styles.result}>
                  <p className={styles.resultValue}>12 of 13</p>
                  <p className={styles.resultLabel}>live harms blocked (-92.3%)</p>
                  <HarmsChart />
                </div>
                <div className={styles.result}>
                  <p className={styles.resultValue}>377 of 378</p>
                  <p className={styles.resultLabel}>safe or unclassified changes approved (99.7%)</p>
                  <SafeChangesChart />
                </div>
              </div>
              <p className={styles.linkRow}>
                <Link to={PGAIBENCH_POST_URL}>Read the PGAIBench study</Link>
                <a href={PGAIBENCH_SITE_URL} target="_blank" rel="noopener noreferrer">
                  Explore pgaibench.dev
                </a>
              </p>
            </div>
          </section>

          <section className={styles.band} aria-labelledby="context-heading">
            <div className={styles.bandIntro}>
              <h2 id="context-heading" className={styles.bandTitle}>
                Start with code, add production context later
              </h2>
              <p className={styles.bandNote}>
                Connect optional PostgresAI add-ons when you want deeper proof before merge.
              </p>
            </div>
            <div className={styles.specList}>
              {CONTEXT_LEVELS.map((item) => (
                <article key={item.title} className={styles.specRow}>
                  <div className={styles.specHead}>
                    <h3 className={styles.specTerm}>
                      {item.href ? <Link to={item.href}>{item.title}</Link> : item.title}
                    </h3>
                    <p className={styles.specTag}>{item.tag}</p>
                  </div>
                  <p className={styles.specBody}>{item.body}</p>
                </article>
              ))}
            </div>
          </section>

          <section className={styles.cta} aria-labelledby="cta-heading">
            <div className={styles.ctaCopy}>
              <h2 id="cta-heading" className={styles.ctaTitle}>
                Bring PostgresAI Auditor to your repos
              </h2>
              <p className={styles.ctaText}>
                PostgresAI Auditor is in closed beta and available by invitation for <span className={styles.nowrap}>open-source</span> projects and design-partner teams on GitHub and GitLab. Our Apache-2.0 Postgres agent skills are free to install now.
              </p>
            </div>
            <div className={styles.ctaActions}>
              <a className={styles.primaryBtn} href={EARLY_ACCESS_MAILTO}>
                Request an invitation
              </a>
              <Link className={styles.secondaryBtn} to={SKILLS_URL}>
                Install free PG skills
              </Link>
            </div>
          </section>
        </div>
      </main>
    </Layout>
  )
}
