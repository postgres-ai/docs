import { commandPrefix } from '@site/src/clientModules/umamiCtaTracking'
import React, { useEffect, useState } from 'react'
import Layout from '@theme/Layout'
import Head from '@docusaurus/Head'
import Link from '@docusaurus/Link'
import styles from './styles.module.css'

const PAGE_TITLE = 'Postgres agent skills (PG 17, 18, and 19)'
const DESCRIPTION =
  'Free Apache-2.0 PostgreSQL 17, 18, and 19 engineering skills for Claude Code, Codex, Cursor, OpenCode, and Antigravity. Verified with 361/361 live Postgres server checks.'
const OG_IMAGE = 'https://postgres.ai/img/blog/20261207-postgres-agent-skills/og-card-v3.png'
const OG_ALT =
  'Postgres agent skills for PG 17, 18, and 19: 94.0% #1 of 13 arms (5x mean), 361/361 live PG checks, 6 Apache-2.0 skills via npx pgai skills.'

const LAUNCH_POST_URL = '/blog/20261207-postgres-agent-skills'
const INSTALL_DOCS_URL = '/docs/postgresai-howtos/how-to-install-skills'
const MCP_DOCS_URL = '/docs/postgresai-howtos/how-to-install-mcp'
const MONITORING_URL = '/products/monitoring'
const PGAIBENCH_URL = '/blog/20261123-pgaibench'
const GITHUB_REPO_URL = 'https://github.com/postgres-ai/postgresai'
const GITHUB_SKILLS_URL = 'https://github.com/postgres-ai/postgresai/tree/main/skills'

type InstallTab = {
  id: string
  label: string
  commands: string[]
  note: React.ReactNode
}

const INSTALL_TABS: InstallTab[] = [
  {
    id: 'pgai',
    label: 'npx pgai',
    commands: ['npx pgai skills'],
    note: (
      <>
        Installs 5 default PG skills plus the optional scoped <code>postgresai</code> skill. Add{' '}
        <code>--include-hacking</code> for PG C core development.
      </>
    ),
  },
  {
    id: 'skills-sh',
    label: 'skills.sh',
    commands: ['npx skills add postgres-ai/postgresai'],
    note: (
      <>
        Pick individual standalone PG skills interactively from <code>skills/</code>.
      </>
    ),
  },
  {
    id: 'claude-plugin',
    label: 'Claude plugin',
    commands: [
      'claude plugin marketplace add postgres-ai/postgresai',
      'claude plugin install postgres-skills@postgresai',
    ],
    note: <>Installs standalone pure PG skills only.</>,
  },
  {
    id: 'uninstall',
    label: 'Uninstall',
    commands: ['npx pgai skills --uninstall'],
    note: (
      <>
        Preserves user-modified and unrelated files. Add <code>--dry-run</code> to preview paths first.
      </>
    ),
  },
]

type SkillCard = {
  name: string
  badge: 'DEFAULT' | 'OPT-IN'
  refs: number
  description: React.ReactNode
}

const SKILLS: SkillCard[] = [
  {
    name: 'postgres-migrations',
    badge: 'DEFAULT',
    refs: 12,
    description: (
      <>
        Zero-downtime DDL, lock queues, <code>lock_timeout</code> retry loops,{' '}
        <code>NOT NULL NOT VALID</code>, <code>ADD COLUMN</code> + <code>ANALYZE</code>, ordinary-table
        PK swaps, and major upgrades.
      </>
    ),
  },
  {
    name: 'postgres-query-tuning',
    badge: 'DEFAULT',
    refs: 11,
    description: (
      <>
        Buffer-first <code>EXPLAIN (ANALYZE, BUFFERS)</code>, <code>pg_stat_statements</code> triage,
        partial, composite, and covering indexes, <code>OR</code> + <code>LIMIT</code>, call-6 generic
        plan cliffs, PG 18 AIO, and <code>ON CONFLICT DO SELECT</code>.
      </>
    ),
  },
  {
    name: 'postgres-schema-design',
    badge: 'DEFAULT',
    refs: 9,
    description: (
      <>
        <code>BIGINT</code> identity vs PG 18 <code>uuidv7()</code>, column alignment, virtual generated
        columns, partitioning lock budgets, 64-subtransaction SLRU limits, and index-friendly RLS.
      </>
    ),
  },
  {
    name: 'postgres-operations',
    badge: 'DEFAULT',
    refs: 10,
    description: (
      <>
        Autovacuum and bloat, <code>pg_repack</code> and PG 19 <code>REPACK (CONCURRENTLY)</code>,{' '}
        <code>xmin</code> and wraparound blockers, PG 19 <code>Buffer:*</code> waits,{' '}
        <code>io_min_workers</code> and <code>io_max_workers</code>, PgBouncer, WAL, and PITR.
      </>
    ),
  },
  {
    name: 'postgres-testing',
    badge: 'DEFAULT',
    refs: 8,
    description: (
      <>
        Three-state migration proofs, lock-queue tests, PG 18+ <code>pg_restore_*_stats()</code>, cold
        vs warm cache runs, <code>pg_stat_statements</code> diffs, <code>pgbench</code>, and
        vendor-neutral thin clones.
      </>
    ),
  },
  {
    name: 'postgres-hacking',
    badge: 'OPT-IN',
    refs: 5,
    description: (
      <>
        Building PostgreSQL from source (Meson and autotools, assertions, ASan/UBSan), regress,
        isolation, and TAP tests, injection points, <code>pgindent</code>, CommitFest, and{' '}
        <code>pgsql-hackers</code> workflow.
      </>
    ),
  },
]

function CopyCommandButton({ text }: { text: string }): JSX.Element {
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    setCopied(false)
  }, [text])

  const handleCopy = () => {
    if (typeof navigator === 'undefined' || !navigator.clipboard) return
    void navigator.clipboard.writeText(text).then(() => {
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2000)
    })
  }

  return (
    <button
      type="button"
      className={copied ? `${styles.copyBtn} ${styles.copyBtnCopied}` : styles.copyBtn}
      data-pgai-cta={commandPrefix(text) ? "npx_copy" : undefined}
      data-pgai-target={commandPrefix(text) || undefined}
      onClick={handleCopy}
      aria-live="polite"
    >
      {copied ? 'Copied!' : 'Copy'}
    </button>
  )
}

export default function SkillsPage(): JSX.Element {
  const [activeTabId, setActiveTabId] = useState<string>(INSTALL_TABS[0].id)
  const activeTab = INSTALL_TABS.find((t) => t.id === activeTabId) ?? INSTALL_TABS[0]
  const copyPayload = activeTab.commands.join('\n')

  return (
    <Layout title={PAGE_TITLE} description={DESCRIPTION}>
      <Head>
        <meta property="og:title" content={`${PAGE_TITLE} | PostgresAI`} />
        <meta property="og:description" content={DESCRIPTION} />
        <meta property="og:image" content={OG_IMAGE} />
        <meta property="og:image:width" content="1200" />
        <meta property="og:image:height" content="630" />
        <meta property="og:image:alt" content={OG_ALT} />
        <meta name="twitter:title" content={`${PAGE_TITLE} | PostgresAI`} />
        <meta name="twitter:description" content={DESCRIPTION} />
        <meta name="twitter:image" content={OG_IMAGE} />
        <meta name="twitter:image:alt" content={OG_ALT} />
      </Head>

      <main className={styles.page}>
        <div className={styles.inner}>
          {/* Hero */}
          <section className={styles.hero}>
            <div className={styles.eyebrowRow}>
              <span className={styles.eyebrowPill}>LAUNCH WEEK 2 · DAY 1 · APACHE 2.0</span>
              <span className={styles.versionPill}>
                <span className={styles.versionDot} aria-hidden="true" />
                PG 17.12 · 18.7 · 19.0
              </span>
            </div>

            <h1 className={styles.title}>Postgres agent skills</h1>

            <p className={styles.lead}>
              Free, vendor-agnostic PostgreSQL 17, 18, and 19 engineering guardrails for Claude Code,
              Codex, Cursor, OpenCode, and Antigravity. Use them standalone with zero PostgresAI
              account, monitoring stack, or extra tools required.
            </p>

            {/* Interactive 4-tab install command box */}
            <div className={styles.installBox} role="region" aria-label="Install commands">
              <div className={styles.installBar}>
                <div className={styles.tabList} role="tablist" aria-label="Installation method">
                  {INSTALL_TABS.map((tab) => {
                    const isActive = tab.id === activeTab.id
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        role="tab"
                        aria-selected={isActive}
                        aria-controls={`panel-${tab.id}`}
                        id={`tab-${tab.id}`}
                        className={isActive ? `${styles.tab} ${styles.tabActive}` : styles.tab}
                        onClick={() => setActiveTabId(tab.id)}
                      >
                        {tab.label}
                      </button>
                    )
                  })}
                </div>
                <CopyCommandButton text={copyPayload} />
              </div>

              <div
                id={`panel-${activeTab.id}`}
                role="tabpanel"
                aria-labelledby={`tab-${activeTab.id}`}
                className={styles.installBody}
              >
                <pre className={styles.commandPre} tabIndex={0}>
                  {activeTab.commands.map((line, idx) => (
                    <span key={line} className={styles.commandLine}>
                      <span className={styles.prompt} aria-hidden="true">
                        $
                      </span>{' '}
                      <span>{line}</span>
                      {idx < activeTab.commands.length - 1 ? '\n' : null}
                    </span>
                  ))}
                </pre>
              </div>

              <div className={styles.installNote}>{activeTab.note}</div>
            </div>

            {/* Secondary CTAs */}
            <div className={styles.ctaRow}>
              <Link className={styles.primaryBtn} to={LAUNCH_POST_URL}>
                Read launch post
              </Link>
              <Link className={styles.secondaryBtn} to={INSTALL_DOCS_URL}>
                Installation docs
              </Link>
              <a
                className={styles.secondaryBtn}
                href={GITHUB_SKILLS_URL}
                target="_blank"
                rel="noopener noreferrer"
              >
                Browse skills on GitHub
              </a>
            </div>
          </section>

          {/* Six modular skills grid */}
          <section className={styles.section} aria-labelledby="architecture-heading">
            <div className={styles.sectionHead}>
              <div>
                <p className={styles.kicker}>SKILL PACKAGES (5 DEFAULT PRODUCTION + 1 OPT-IN CORE DEV)</p>
                <h2 id="architecture-heading" className={styles.sectionTitle}>
                  Six modular skills, loaded on demand
                </h2>
              </div>
              <p className={styles.sectionMeta}>6 SKILL.md routers + 55 deep references</p>
            </div>

            <p className={styles.sectionSub}>
              Each skill opens with a compact <code>SKILL.md</code> router (<code>&lt;= 1,600</code>{' '}
              tokens) and a <code>Never generate</code> blocklist, loading deeper references only when
              your task needs them.
            </p>

            <div className={styles.skillsGrid}>
              {SKILLS.map((skill) => {
                const isOptIn = skill.badge === 'OPT-IN'
                return (
                  <a
                    key={skill.name}
                    href={`${GITHUB_SKILLS_URL}/${skill.name}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={
                      isOptIn ? `${styles.skillCard} ${styles.skillCardOptIn}` : styles.skillCard
                    }
                  >
                    <div className={styles.skillCardTop}>
                      <h3 className={styles.skillName}>{skill.name}</h3>
                      <span
                        className={
                          isOptIn ? `${styles.badge} ${styles.badgeOptIn}` : styles.badge
                        }
                      >
                        {skill.badge}
                      </span>
                    </div>
                    <p className={styles.skillDesc}>{skill.description}</p>
                    <div className={styles.skillFoot}>
                      <span>SKILL.md &lt;=1,600 tok</span>
                      <span className={styles.skillRefs}>
                        {skill.refs} refs &lt;=2,100 tok
                        <span className={styles.skillArrow} aria-hidden="true">
                          ↗
                        </span>
                      </span>
                    </div>
                  </a>
                )
              })}
            </div>

            <div className={styles.separationBanner}>
              <span className={styles.separationPill}>APACHE 2.0</span>
              <p className={styles.separationText}>
                <strong>Clean separation:</strong> Vendor-agnostic PG 17-19 skills under Apache 2.0. The
                optional, scoped <code>postgresai</code> skill activates only when you ask for PostgresAI
                monitoring or checkups.
              </p>
            </div>
          </section>

          {/* Three-gate verification + benchmark */}
          <section className={styles.section} aria-labelledby="verification-heading">
            <div className={styles.sectionHead}>
              <div>
                <p className={styles.kicker}>THREE-GATE VERIFICATION PIPELINE</p>
                <h2 id="verification-heading" className={styles.sectionTitle}>
                  Three-gate verification and benchmark
                </h2>
              </div>
              <p className={styles.sectionMeta}>Tested on live PG 17.12, 18.7, and 19.0</p>
            </div>

            <div className={styles.gatesGrid}>
              <article className={styles.gateCard}>
                <p className={styles.gateKicker}>Gate 1 · Static lint</p>
                <h3 className={styles.gateTitle}>Schema, links, and token budgets</h3>
                <p className={styles.gateDesc}>
                  Strict YAML validation, link checks, <code>Never generate</code> blocklists, and hard
                  token budgets (<code>&lt;= 1,600</code> tok router, <code>&lt;= 2,100</code> tok ref).
                </p>
              </article>

              <article className={`${styles.gateCard} ${styles.gateCardHighlight}`}>
                <p className={styles.gateKicker}>Gate 2 · 361/361 live PG checks</p>
                <h3 className={styles.gateTitle}>361/361 live SQL and plan proofs</h3>
                <p className={styles.gateDesc}>
                  Every version-tagged SQL block and behavioral proof verified on live PostgreSQL 17.12,
                  18.7, and 19.0 servers.
                </p>
              </article>

              <article className={styles.gateCard}>
                <p className={styles.gateKicker}>Gate 3 · 2,250-cell 5x blind eval</p>
                <h3 className={styles.gateTitle}>94.0 ± 0.8% (#1 of 13)</h3>
                <p className={styles.gateDesc}>
                  Internal directional benchmark across 13 skill packs and 3 frontier model families (
                  <code>94.0 ± 0.8%</code> #1 of 13 on Codex/GPT; <code>89.1 ± 1.0%</code> 3-family avg
                  across Codex/GPT, Claude, and Gemini).
                </p>
              </article>
            </div>

            <figure className={styles.benchmarkFigure}>
              <Link to={LAUNCH_POST_URL} className={styles.benchmarkLink}>
                <img
                  src="/img/blog/20261207-postgres-agent-skills/benchmark-13way-light.png"
                  alt="13-arm internal directional PostgreSQL skill benchmark on 18 PG 17, 18, and 19 tasks across 5 runs (1,170 cells): PostgresAI #1 at 94.0 ± 0.8% average, 93.8 ± 1.4% Pre-PG 19, 83/90 Strong, 59/90 Perfect."
                  className={`${styles.benchmarkImg} ${styles.benchmarkImgLight}`}
                  loading="lazy"
                />
                <img
                  src="/img/blog/20261207-postgres-agent-skills/benchmark-13way.png"
                  alt="13-arm internal directional PostgreSQL skill benchmark on 18 PG 17, 18, and 19 tasks across 5 runs (1,170 cells): PostgresAI #1 at 94.0 ± 0.8% average, 93.8 ± 1.4% Pre-PG 19, 83/90 Strong, 59/90 Perfect."
                  className={`${styles.benchmarkImg} ${styles.benchmarkImgDark}`}
                  loading="lazy"
                />
              </Link>
              <figcaption className={styles.benchmarkCaption}>
                <span>
                  13-arm internal directional benchmark (Codex/GPT agent, Claude blind judge, 5 runs per
                  cell = 1,170 cells; 2,250 cells across all 3 families).
                </span>{' '}
                <Link to={LAUNCH_POST_URL} className={styles.inlineLink}>
                  Read methodology and full tables →
                </Link>
              </figcaption>
            </figure>
          </section>

          {/* Safety disclaimer + next steps */}
          <section className={styles.section} aria-labelledby="safety-heading">
            <div className={styles.disclaimerCard}>
              <h2 id="safety-heading" className={styles.srOnly}>
                Safety note
              </h2>
              <p className={styles.disclaimerText}>
                <strong>Skills are guardrails, not a safety guarantee.</strong> Skills drastically
                improve how agents work with PostgreSQL, yet no skill prevents every mistake on live
                databases. Always test on realistic clones and keep human review in the loop. See our{' '}
                <Link to={PGAIBENCH_URL} className={styles.inlineLink}>
                  PGAIBench and AAA research
                </Link>{' '}
                for why execution guardrails and clone verification matter.
              </p>
            </div>

            <div className={styles.footerCta}>
              <div className={styles.footerCtaCopy}>
                <h2 className={styles.footerCtaTitle}>Next steps</h2>
                <p className={styles.footerCtaDesc}>
                  Start with the standalone Apache-2.0 skills, or pair them with PostgresAI MCP and
                  Monitoring v4 for live wait-event history and daily checkups.
                </p>
              </div>
              <div className={styles.footerCtaActions}>
                <a
                  className={styles.primaryBtn}
                  href={GITHUB_REPO_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Star on GitHub
                </a>
                <Link className={styles.secondaryBtn} to={INSTALL_DOCS_URL}>
                  Install docs
                </Link>
                <Link className={styles.secondaryBtn} to={MCP_DOCS_URL}>
                  PostgresAI MCP
                </Link>
                <Link className={styles.secondaryBtn} to={MONITORING_URL}>
                  Monitoring v4
                </Link>
              </div>
            </div>
          </section>
        </div>
      </main>
    </Layout>
  )
}
