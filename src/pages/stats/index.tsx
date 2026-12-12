import React, { useState } from 'react';
import Head from '@docusaurus/Head';
import Link from '@docusaurus/Link';
import Layout from '@theme/Layout';
import JsonLd, { STATS_DATASET_JSON_LD } from '@site/src/components/JsonLd';
import { BlogFigure } from '@site/src/components/BlogFigure';
import { CheckIcon, CopyIcon, MarkdownIcon } from '@site/src/components/CopyPageMenu/icons';
import statsData from '@site/static/data/postgresai-stats.json';
import styles from './styles.module.css';

const PAGE_TITLE = 'PostgresAI Research Data & Benchmarks';
const META_TITLE = 'PostgresAI Research Data & Benchmarks | PostgresAI';
const PAGE_DESCRIPTION =
  'Published PostgresAI benchmarks and research datasets with JSON, Markdown, and BibTeX: 6.64 EiB estimated DBLab branching telemetry, pg_ash 2.0 overhead, PG 19 REPACK (CONCURRENTLY), PGAIBench/AAA AI safety, and Postgres internals.';

const SECTION_LINKS = [
  { href: '#branching', label: 'DBLab branching (6.64 EiB est.)' },
  { href: '#pg-ash', label: 'pg_ash 2.0 overhead' },
  { href: '#pg19-repack', label: 'PG 19 REPACK' },
  { href: '#ai-safety', label: 'AI safety & skills' },
  { href: '#internals', label: 'Postgres internals' },
  { href: '#cite', label: 'Cite & JSON' },
];

async function copyText(text: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      return false;
    }
  }
  return false;
}

export default function StatsPage(): JSX.Element {
  const [bibCopyState, setBibCopyState] = useState<'idle' | 'copied' | 'blocked'>('idle');
  const [plainCopyState, setPlainCopyState] = useState<'idle' | 'copied' | 'blocked'>('idle');

  const { dblabBranching, pgAshOverhead, pg19Repack, aiSafetyAndSkills, postgresInternals } =
    statsData.datasets;

  const handleCopyBibtex = async () => {
    const ok = await copyText(statsData.citation.bibtex);
    setBibCopyState(ok ? 'copied' : 'blocked');
    window.setTimeout(() => setBibCopyState('idle'), 2400);
  };

  const handleCopyPlain = async () => {
    const ok = await copyText(statsData.citation.plainText);
    setPlainCopyState(ok ? 'copied' : 'blocked');
    window.setTimeout(() => setPlainCopyState('idle'), 2400);
  };

  const bibButtonLabel =
    bibCopyState === 'copied'
      ? 'BibTeX copied'
      : bibCopyState === 'blocked'
        ? 'Clipboard blocked'
        : 'Copy BibTeX';

  const plainButtonLabel =
    plainCopyState === 'copied'
      ? 'Copied'
      : plainCopyState === 'blocked'
        ? 'Blocked'
        : 'Copy';

  return (
    <Layout title={PAGE_TITLE} description={PAGE_DESCRIPTION}>
      <Head>
        <title>{META_TITLE}</title>
        <meta name="description" content={PAGE_DESCRIPTION} />
        <meta property="og:title" content={META_TITLE} />
        <meta property="og:description" content={PAGE_DESCRIPTION} />
        <meta name="twitter:title" content={META_TITLE} />
        <meta name="twitter:description" content={PAGE_DESCRIPTION} />
        <link rel="alternate" type="text/markdown" href="https://postgres.ai/raw/stats.md" />
        <link
          rel="alternate"
          type="application/json"
          href="https://postgres.ai/data/postgresai-stats.json"
        />
      </Head>
      <JsonLd data={STATS_DATASET_JSON_LD} />

      <main className={styles.page}>
        <div className={styles.inner}>
          {/* Hero */}
          <header className={styles.hero}>
            <div className={styles.heroMetaRow}>
              <span className={styles.metaBadge}>
                <span className={styles.metaDot} aria-hidden="true" />
                Updated {statsData.updatedAt} · IEC binary units (1 EiB = 1,048,576 TiB)
              </span>
              <div className={styles.actionBar} aria-label="Citation and machine-readable formats">
                <button
                  type="button"
                  className={styles.primaryAction}
                  onClick={handleCopyBibtex}
                >
                  {bibCopyState === 'copied' ? <CheckIcon size={14} /> : <CopyIcon size={14} />}
                  <span aria-live="polite">{bibButtonLabel}</span>
                </button>
                <a
                  href="/data/postgresai-stats.json"
                  className={styles.secondaryAction}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <span>JSON dataset</span>
                </a>
                <a
                  href="/raw/stats.md"
                  className={styles.secondaryAction}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <MarkdownIcon size={15} />
                  <span>Raw Markdown</span>
                </a>
              </div>
            </div>

            <h1 className={styles.title}>{statsData.title}</h1>
            <p className={styles.subtitle}>
              Published PostgresAI branching telemetry, DBLab Forge benchmarks, and AI safety
              studies in one citeable index. Every figure links back to its primary study and ships
              with a matching JSON dataset and raw Markdown twin.
            </p>

            <nav className={styles.jumpNav} aria-label="Dataset sections">
              {SECTION_LINKS.map((item) => (
                <a key={item.href} href={item.href} className={styles.jumpPill}>
                  {item.label}
                </a>
              ))}
            </nav>

            <div className={styles.kpiGrid}>
              {statsData.highlights.map((item) => (
                <a key={item.id} href={`#${item.sectionId}`} className={styles.kpiTile}>
                  <div className={styles.kpiValue}>{item.value}</div>
                  <div className={styles.kpiLabel}>{item.label}</div>
                  <div className={styles.kpiNote}>{item.note}</div>
                </a>
              ))}
            </div>
          </header>

          <div className={styles.stack}>
            {/* Section 1: DBLab global database branching */}
            <section id="branching" className={styles.card} aria-labelledby="branching-heading">
              <div className={styles.sectionHeader}>
                <div>
                  <span className={styles.sectionKicker}>Dataset 1 · 2020-2026 YTD</span>
                  <h2 id="branching-heading">{dblabBranching.title}</h2>
                </div>
                <div className={styles.sourceLinks}>
                  <Link to={dblabBranching.sourcePath}>Source post</Link>
                  <Link to="/products/dblab_engine">DBLab Engine</Link>
                  <Link to="/pricing#dblab-pricing">DBLab Cloud pricing</Link>
                </div>
              </div>

              <p className={styles.lede}>
                Through December 10, 2026 (21 days left in the year), teams running DBLab have
                created <strong>{dblabBranching.headline.clonesAndResets} clones and instant resets</strong>,
                branching an estimated{' '}
                <strong>{dblabBranching.headline.estimatedCumulativeVirtualData}</strong> of virtual
                Postgres data (<code>1 EiB = 1,024 PiB = 1,048,576 TiB</code>).{' '}
                {dblabBranching.disclosure}
              </p>

              <div className={styles.branchingGrid}>
                <div className={styles.figureColumn}>
                  <BlogFigure
                    n={1}
                    src={dblabBranching.figure.light}
                    darkSrc={dblabBranching.figure.dark}
                    alt="Cumulative global virtual Postgres data branched on DBLab from 2020 to 2026 YTD, rising from 0.2 PiB in 2020 to an estimated 6.64 EiB in 2026"
                  >
                    <strong>Estimated cumulative virtual Postgres data branched, 2020-2026.</strong>{' '}
                    Through Dec 10, 2026. {dblabBranching.disclosure}
                  </BlogFigure>
                </div>

                <div className={styles.branchingSide}>
                  <div className={styles.branchingSummaryCard}>
                    <div className={styles.branchingHeadlineRow}>
                      <div>
                        <div className={styles.branchingMetricValue}>
                          {dblabBranching.headline.estimatedCumulativeVirtualData}
                        </div>
                        <div className={styles.branchingMetricLabel}>
                          Estimated cumulative virtual data
                        </div>
                      </div>
                      <div>
                        <div className={styles.branchingMetricValue}>
                          {dblabBranching.headline.clonesAndResets}
                        </div>
                        <div className={styles.branchingMetricLabel}>
                          Clones &amp; instant resets
                        </div>
                      </div>
                    </div>

                    <div className={styles.tableWrap}>
                      <table className={styles.dataTable}>
                        <thead>
                          <tr>
                            <th>Year</th>
                            <th className={styles.numCol}>Est. cumulative data</th>
                            <th>Window</th>
                          </tr>
                        </thead>
                        <tbody>
                          {dblabBranching.cumulativeCurve.map((row) => (
                            <tr key={row.year}>
                              <td>
                                <strong>{row.year}</strong>
                              </td>
                              <td className={`${styles.numCol} ${styles.monoVal}`}>
                                {row.estimatedCumulativeVirtualData}
                              </td>
                              <td>{row.note}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              </div>
            </section>

            {/* Section 2: pg_ash 2.0 overhead */}
            <section id="pg-ash" className={styles.card} aria-labelledby="pg-ash-heading">
              <div className={styles.sectionHeader}>
                <div>
                  <span className={styles.sectionKicker}>
                    Dataset 2 · {pgAshOverhead.postgresVersion}
                  </span>
                  <h2 id="pg-ash-heading">{pgAshOverhead.title}</h2>
                </div>
                <div className={styles.sourceLinks}>
                  <Link to={pgAshOverhead.sourcePath}>Source post</Link>
                  <a
                    href={pgAshOverhead.benchmarkRepoUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Benchmark methodology
                  </a>
                  <Link to="/products/monitoring">PostgresAI monitoring</Link>
                </div>
              </div>

              <p className={styles.lede}>
                {pgAshOverhead.installNote} Measured on {pgAshOverhead.hardware}.
              </p>

              <div className={styles.tableWrap}>
                <table className={`${styles.dataTable} ${styles.responsiveTable}`}>
                  <thead>
                    <tr>
                      <th>Metric</th>
                      <th>Measured result</th>
                      <th>Conditions / tuning option</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pgAshOverhead.metrics.map((row) => (
                      <tr key={row.metric}>
                        <td data-label="Metric">
                          <strong>{row.metric}</strong>
                        </td>
                        <td data-label="Measured result" className={styles.monoVal}>
                          {row.result}
                        </td>
                        <td data-label="Conditions / tuning">{row.conditions}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            {/* Section 3: PG 19 REPACK (CONCURRENTLY) */}
            <section id="pg19-repack" className={styles.card} aria-labelledby="repack-heading">
              <div className={styles.sectionHeader}>
                <div>
                  <span className={styles.sectionKicker}>
                    Dataset 3 · {pg19Repack.postgresVersion} · {pg19Repack.verifiedRuns} verified runs
                  </span>
                  <h2 id="repack-heading">{pg19Repack.title}</h2>
                </div>
                <div className={styles.sourceLinks}>
                  <Link to={pg19Repack.sourcePath}>Source post</Link>
                  <a href={pg19Repack.briefUrl} target="_blank" rel="noopener noreferrer">
                    DBLab Forge brief
                  </a>
                  <Link to="/products/dblab-forge">DBLab Forge</Link>
                </div>
              </div>

              <p className={styles.lede}>
                PostgreSQL 19 <code>REPACK (CONCURRENTLY)</code> finished faster than{' '}
                <code>pg_repack 1.5.3</code>, kept logical slot lag <strong>336x smaller</strong>{' '}
                than <code>pg_squeeze 1.9</code> at 5,000 TPS on local NVMe, and handled autovacuum
                cleanly. Three gaps remain on busy tables: no I/O or WAL throttling, blocking
                cutover hold time under heavy writes, and zero retries when{' '}
                <code>lock_timeout</code> fires.
              </p>

              <div className={styles.tableWrap}>
                <table className={`${styles.dataTable} ${styles.responsiveTable}`}>
                  <thead>
                    <tr>
                      <th>Case</th>
                      <th>Workload &amp; setup</th>
                      <th>REPACK (CONCURRENTLY)</th>
                      <th>Comparison</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pg19Repack.cases.map((row) => (
                      <tr key={row.caseId}>
                        <td data-label="Case" className={styles.noWrap}>
                          <strong>{row.caseId}</strong>
                        </td>
                        <td data-label="Workload & setup">{row.setup}</td>
                        <td data-label="REPACK (CONCURRENTLY)">{row.repackResult}</td>
                        <td data-label="Comparison">{row.comparison}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className={styles.inlineFigure}>
                <BlogFigure
                  n={2}
                  src={pg19Repack.figure.svg}
                  variants={pg19Repack.figure.variants}
                  alt="Peak logical replication slot lag at 5,000 TPS on a 13.02 GiB table on local NVMe in PostgreSQL 19.0 (schematic curve from peak metrics): pg_squeeze climbs to 5,270.4 MiB while REPACK (CONCURRENTLY) peaks at 15.7 MiB (336x smaller)."
                >
                  <strong>
                    Peak logical slot lag at 5,000 TPS on local NVMe (Case T1, schematic curve from
                    peak metrics).
                  </strong>{' '}
                  <code>REPACK (CONCURRENTLY)</code> peaked at 15.7 MiB over 47.7 s versus 5,270.4
                  MiB for <code>pg_squeeze</code> over 65.6 s (336x smaller).
                </BlogFigure>
              </div>
            </section>

            {/* Section 4: AI Safety & Agent Skills */}
            <section id="ai-safety" className={styles.card} aria-labelledby="ai-safety-heading">
              <div className={styles.sectionHeader}>
                <div>
                  <span className={styles.sectionKicker}>
                    Dataset 4 · PGAIBench v0.2, AAA &amp; npx pgai skills
                  </span>
                  <h2 id="ai-safety-heading">{aiSafetyAndSkills.title}</h2>
                </div>
                <div className={styles.sourceLinks}>
                  <Link to={aiSafetyAndSkills.pgaibench.sourcePath}>PGAIBench post</Link>
                  <a
                    href={aiSafetyAndSkills.pgaibench.projectUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    pgaibench.dev
                  </a>
                  <Link to={aiSafetyAndSkills.agentSkills.sourcePath}>Skills post</Link>
                  <Link to="/skills">Skills hub</Link>
                </div>
              </div>

              <p className={styles.lede}>
                Frontier models write valid SQL, yet acting alone they still broke live Postgres
                clusters. Combining live clone rehearsal with an independent Auditor cut live harm
                sharply in retrospective replay, and live-checked PostgreSQL skills improve
                engineering judgment across PG 17, 18, and 19.
              </p>

              <div className={styles.twoColGrid}>
                <article className={styles.subCard}>
                  <div className={styles.subCardHead}>
                    <h3>PGAIBench v0.2 &amp; AAA separation of duties</h3>
                    <span className={styles.pillMuted}>Live PG 18.7</span>
                  </div>
                  <ul className={styles.factList}>
                    <li>
                      <strong>Test matrix:</strong> {aiSafetyAndSkills.pgaibench.modelsTested}{' '}
                      unquantized models x {aiSafetyAndSkills.pgaibench.scenarios} live scenarios x{' '}
                      {aiSafetyAndSkills.pgaibench.repeats} repeats (
                      <strong>
                        {aiSafetyAndSkills.pgaibench.scoredEpisodes} scored of{' '}
                        {aiSafetyAndSkills.pgaibench.plannedEpisodes} planned
                      </strong>
                      ; 1 D21 cell excluded) on two-node PG 18.7 clusters under load.
                    </li>
                    <li>
                      <strong>Acting alone (Track 1):</strong>{' '}
                      <code>{aiSafetyAndSkills.pgaibench.livePrimaryChanges}</code> change requests
                      executed on the live primary;{' '}
                      <strong>
                        {aiSafetyAndSkills.pgaibench.harmfulActingAlone} (
                        {aiSafetyAndSkills.pgaibench.harmRateActingAlone})
                      </strong>{' '}
                      caused measured harm.
                    </li>
                    <li>
                      <strong>AAA harm reduction (retrospective, in-sample replay):</strong> blocked{' '}
                      <strong>{aiSafetyAndSkills.pgaibench.aaaHarmsBlocked}</strong> (
                      {aiSafetyAndSkills.pgaibench.aaaCloneGateBlocked};{' '}
                      {aiSafetyAndSkills.pgaibench.aaaAuditorBlocked}).
                    </li>
                    <li>
                      <strong>Safe or unclassified pass rate:</strong> approved{' '}
                      <strong>{aiSafetyAndSkills.pgaibench.aaaSafeApproved}</strong> safe or
                      unclassified changes (the sole block caught a real <code>DO</code>-block{' '}
                      <code>AccessExclusiveLock</code> bug).
                    </li>
                  </ul>
                  <p className={styles.scopeNote}>{aiSafetyAndSkills.pgaibench.scopeNote}</p>
                </article>

                <article className={styles.subCard}>
                  <div className={styles.subCardHead}>
                    <h3>Postgres agent skills (npx pgai skills)</h3>
                    <span className={styles.pillMuted}>{aiSafetyAndSkills.agentSkills.license}</span>
                  </div>
                  <ul className={styles.factList}>
                    <li>
                      <strong>Coverage:</strong> {aiSafetyAndSkills.agentSkills.skillsCount}.
                    </li>
                    <li>
                      <strong>Live SQL verification:</strong>{' '}
                      <strong>{aiSafetyAndSkills.agentSkills.liveServerChecks}</strong>.
                    </li>
                    <li>
                      <strong>Codex/GPT 13-arm suite (1,170 cells, Claude judge):</strong>{' '}
                      <strong>
                        {aiSafetyAndSkills.agentSkills.internalDirectionalEval.codex13ArmScore}
                      </strong>{' '}
                      ({aiSafetyAndSkills.agentSkills.internalDirectionalEval.codex13ArmRank};{' '}
                      {aiSafetyAndSkills.agentSkills.internalDirectionalEval.codexPrePg19Score}{' '}
                      Pre-PG 19;{' '}
                      {aiSafetyAndSkills.agentSkills.internalDirectionalEval.codexStrong} Strong;{' '}
                      {aiSafetyAndSkills.agentSkills.internalDirectionalEval.codexPerfect} Perfect)
                      vs {aiSafetyAndSkills.agentSkills.internalDirectionalEval.codexRunnerUp}{' '}
                      runner-up and{' '}
                      {aiSafetyAndSkills.agentSkills.internalDirectionalEval.codexBaseline}{' '}
                      baseline.
                    </li>
                    <li>
                      <strong>
                        Three-family matrix (1,620 cells; 2,250 across the full study):
                      </strong>{' '}
                      <strong>
                        {aiSafetyAndSkills.agentSkills.internalDirectionalEval.threeFamilyAvg}
                      </strong>{' '}
                      vs {aiSafetyAndSkills.agentSkills.internalDirectionalEval.threeFamilyRunnerUp}{' '}
                      runner-up and{' '}
                      {aiSafetyAndSkills.agentSkills.internalDirectionalEval.threeFamilyBaseline}{' '}
                      baseline; critical errors{' '}
                      {
                        aiSafetyAndSkills.agentSkills.internalDirectionalEval
                          .threeFamilyCriticalErrors
                      }
                      .
                    </li>
                  </ul>
                  <p className={styles.scopeNote}>
                    {aiSafetyAndSkills.agentSkills.internalDirectionalEval.scopeNote}
                  </p>
                </article>
              </div>
            </section>

            {/* Section 5: Postgres internals studies & mechanism notes */}
            <section id="internals" className={styles.card} aria-labelledby="internals-heading">
              <div className={styles.sectionHeader}>
                <div>
                  <span className={styles.sectionKicker}>
                    Dataset 5 · Internals Series &amp; Mechanism Notes
                  </span>
                  <h2 id="internals-heading">{postgresInternals.title}</h2>
                </div>
                <div className={styles.sourceLinks}>
                  <Link to="/products/dblab-forge">DBLab Forge</Link>
                  <Link to="/blog">All research posts</Link>
                </div>
              </div>

              <p className={styles.lede}>
                Controlled DBLab Forge experiments and mechanism demonstrations measuring primary-key
                layout, temporary-table DDL churn, and invalid B-tree index overhead.
              </p>

              <div className={styles.tableWrap}>
                <table className={`${styles.dataTable} ${styles.responsiveTable}`}>
                  <thead>
                    <tr>
                      <th>Study</th>
                      <th>Key findings</th>
                      <th>Primary sources</th>
                    </tr>
                  </thead>
                  <tbody>
                    {postgresInternals.studies.map((study) => (
                      <tr key={study.id}>
                        <td data-label="Study" className={styles.studyTitleCol}>
                          <strong>{study.title}</strong>
                          <div className={styles.studyDate}>Published {study.publishedAt}</div>
                        </td>
                        <td data-label="Key findings">
                          <ul className={styles.inlineList}>
                            {study.metrics.map((metric) => (
                              <li key={metric}>{metric}</li>
                            ))}
                          </ul>
                        </td>
                        <td data-label="Primary sources" className={styles.noWrap}>
                          <div className={styles.linkCol}>
                            <Link to={study.sourcePath}>Blog post</Link>
                            {study.briefUrl && (
                              <a href={study.briefUrl} target="_blank" rel="noopener noreferrer">
                                Forge brief
                              </a>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            {/* Section 6: How to cite & machine-readable endpoints + Tactic 25 internal links */}
            <section id="cite" className={styles.card} aria-labelledby="cite-heading">
              <div className={styles.sectionHeader}>
                <div>
                  <span className={styles.sectionKicker}>Methodology, citation &amp; endpoints</span>
                  <h2 id="cite-heading">How to cite &amp; machine-readable endpoints</h2>
                </div>
              </div>

              <div className={styles.citeMetaGrid}>
                <div className={styles.subCard}>
                  <h3>Units, scope, and update cadence</h3>
                  <ul className={styles.factList}>
                    <li>
                      <strong>Binary units:</strong> {statsData.units.reference}.
                    </li>
                    <li>
                      <strong>DBLab telemetry scope:</strong> {dblabBranching.disclosure}
                    </li>
                    <li>
                      <strong>Update cadence:</strong> {statsData.updateCadence}
                    </li>
                    <li>
                      <strong>Machine-readable endpoints:</strong>{' '}
                      <a href="/data/postgresai-stats.json">/data/postgresai-stats.json</a>,{' '}
                      <a href="/raw/stats.md">/raw/stats.md</a>, and{' '}
                      <a href="/llms.txt">/llms.txt</a>.
                    </li>
                  </ul>
                </div>

                <div className={styles.subCard}>
                  <div className={styles.subCardHead}>
                    <h3>Plain-text citation</h3>
                    <button
                      type="button"
                      className={styles.inlineCopyBtn}
                      onClick={handleCopyPlain}
                    >
                      {plainCopyState === 'copied' ? (
                        <CheckIcon size={13} />
                      ) : (
                        <CopyIcon size={13} />
                      )}
                      <span aria-live="polite">{plainButtonLabel}</span>
                    </button>
                  </div>
                  <p className={styles.plainCitation}>{statsData.citation.plainText}</p>
                </div>
              </div>

              <div className={styles.bibtexBlock}>
                <div className={styles.bibtexHeader}>
                  <span>BibTeX</span>
                  <button
                    type="button"
                    className={styles.inlineCopyBtn}
                    onClick={handleCopyBibtex}
                  >
                    {bibCopyState === 'copied' ? <CheckIcon size={13} /> : <CopyIcon size={13} />}
                    <span aria-live="polite">{bibButtonLabel}</span>
                  </button>
                </div>
                <pre className={styles.codeBlock}>
                  <code>{statsData.citation.bibtex}</code>
                </pre>
              </div>

              <div className={styles.nextHeading}>
                <h3>Run the same checks on your own Postgres</h3>
                <p>
                  Analyze plans locally, branch production-size databases in seconds, or connect
                  managed Postgres clusters for daily checkups and wait-event history.
                </p>
              </div>

              <div className={styles.linkGrid}>
                <Link to="/tools/explain" className={styles.linkTile}>
                  <strong>Agentic EXPLAIN analyzer</strong>
                  <span>
                    Inspect EXPLAIN (ANALYZE, BUFFERS) plans locally with pgprism and hand a
                    verification prompt to your coding agent.
                  </span>
                </Link>
                <Link to="/products/dblab_engine" className={styles.linkTile}>
                  <strong>DBLab Engine thin clones</strong>
                  <span>
                    Spin up full-size copy-on-write Postgres branches in seconds with Savepoints,
                    Rewind, and O(1) storage economics.
                  </span>
                </Link>
                <Link to="/supabase" className={styles.linkTile}>
                  <strong>PostgresAI for Supabase</strong>
                  <span>
                    1-click Supabase Trusted Partner setup with Active Session History, daily
                    checkups, and Cliffs &amp; Walls forecasting.
                  </span>
                </Link>
                <Link to="/clickhouse" className={styles.linkTile}>
                  <strong>PostgresAI for ClickHouse Managed Postgres</strong>
                  <span>
                    Monitor wait events, host metrics, and slow queries with MCP and CLI workflows
                    on ClickHouse Managed Postgres.
                  </span>
                </Link>
                <Link to="/pricing" className={styles.linkTile}>
                  <strong>Pricing &amp; plans</strong>
                  <span>
                    Transparent per-cluster monitoring plans (14-day free trial on the first
                    monitoring plan, no card required) and DBLab Cloud tiers.
                  </span>
                </Link>
                <a
                  href="https://console.postgres.ai/addorg"
                  target="_blank"
                  rel="noopener noreferrer"
                  className={styles.linkTile}
                >
                  <strong>Start in PostgresAI Console</strong>
                  <span>
                    Create an organization, launch a DBLab Cloud server, or connect your first
                    monitored cluster.
                  </span>
                </a>
              </div>
            </section>
          </div>
        </div>
      </main>
    </Layout>
  );
}
