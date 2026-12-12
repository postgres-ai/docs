import React from 'react';
import BrowserOnly from '@docusaurus/BrowserOnly';
import Head from '@docusaurus/Head';
import Link from '@docusaurus/Link';
import Layout from '@theme/Layout';
import JsonLd, { EXPLAIN_TOOL_JSON_LD } from '@site/src/components/JsonLd';
import styles from './explain.module.css';

const PAGE_TITLE = 'Agentic Postgres EXPLAIN (ANALYZE, BUFFERS) Analyzer (pgprism)';
const META_TITLE = 'Agentic Postgres EXPLAIN (ANALYZE, BUFFERS) Analyzer (pgprism) | PostgresAI';
const PAGE_DESCRIPTION =
  'Free, browser-local agentic PostgreSQL EXPLAIN (ANALYZE, BUFFERS) visualizer powered by pgprism. 5 views, 12 automatic checks, 1-click Copy Agent Prompt for Claude Code/Cursor/Codex, and matching local CLI/MCP tools. Zero login.';

const DIAGNOSTICS_TABLE = [
  {
    code: 'row-misestimate',
    trigger: 'Estimated vs actual rows off by 10x or more',
    action: 'Run ANALYZE, add CREATE STATISTICS for correlated columns, or simplify predicates.',
  },
  {
    code: 'disk-spill',
    trigger: 'Sort, Hash, HashAggregate, Tuplestore, or temp buffers hit disk',
    action: 'Reduce input rows earlier in the plan or test higher session work_mem.',
  },
  {
    code: 'lossy-bitmap',
    trigger: 'Bitmap Heap Scan reports lossy pages',
    action: 'Increase work_mem or narrow the index condition so the bitmap stays exact.',
  },
  {
    code: 'filter-discard',
    trigger: 'Filter, join filter, or recheck removes 80%+ of read rows (1,000+ rows)',
    action: 'Add a composite or partial index that moves the predicate into Index Cond.',
  },
  {
    code: 'heap-fetches',
    trigger: 'Index Only Scan fetches heap tuples (100+ fetches or 25%+ of rows)',
    action: 'Run VACUUM and tune autovacuum so the visibility map stays all-visible.',
  },
  {
    code: 'shared-reads',
    trigger: 'Node reads 128+ shared blocks or spends 5+ ms on I/O',
    action: 'Cut pages scanned first; check index coverage before blaming disk latency.',
  },
  {
    code: 'worker-shortfall',
    trigger: 'Workers Launched is lower than Workers Planned',
    action: 'Inspect max_parallel_workers and max_worker_processes under concurrency.',
  },
  {
    code: 'memoize-pressure',
    trigger: 'Memoize hit rate below 50%, or cache evictions/overflows recorded',
    action: 'Check join key skew and hash_mem_multiplier * work_mem.',
  },
  {
    code: 'high-loops',
    trigger: '1,000+ loops consuming 15%+ of self time',
    action: 'Check outer row misestimates or replace Nested Loop with an index or Hash Join.',
  },
  {
    code: 'no-buffers',
    trigger: 'EXPLAIN ANALYZE plan has no BUFFERS counters',
    action: 'Re-run with EXPLAIN (ANALYZE, BUFFERS) to measure actual page work.',
  },
  {
    code: 'jit-overhead',
    trigger: 'JIT compilation takes 20%+ of execution time (at least 5 ms)',
    action: 'Test higher jit_above_cost or disable JIT for short OLTP queries.',
  },
  {
    code: 'disabled-node',
    trigger: 'PG 18+ node executed with Disabled = true',
    action: 'Check session enable_* settings or why no enabled plan path existed.',
  },
];

const WORKFLOW_ROWS = [
  {
    surface: 'Browser analyzer (/tools/explain)',
    execution: '100% browser-local (no login, no plan upload)',
    bestFor:
      'Interactive Table, Tree, Flame, Text, and JSON inspection with 12 automatic checks and 1-click Copy Agent Prompt.',
  },
  {
    surface: 'Local CLI (npx pgai@latest plan analyze)',
    execution: 'Local parser on file or stdin (no plan upload)',
    bestFor:
      'Piping directly from psql or CI jobs and generating compact --llm Markdown summaries for coding agents.',
  },
  {
    surface: 'MCP server (npx pgai@latest mcp install)',
    execution: 'Local analyze_explain_plan + authenticated joe_explain',
    bestFor:
      'Letting Claude Code, Cursor, Codex, OpenCode, or Antigravity parse plans locally and run EXPLAIN on DBLab clones.',
  },
  {
    surface: 'DBLab Engine & PostgresAI Console',
    execution: 'Full-size copy-on-write Postgres thin clones',
    bestFor:
      'Rehearsing CREATE INDEX, extended statistics, and write queries on production-like data without touching production.',
  },
];

function ToolFallback(): JSX.Element {
  return (
    <div className={styles.fallbackBox}>
      <p>
        Loading the browser-local <code>pgprism</code> EXPLAIN analyzer...
      </p>
      <p>
        Running in a terminal or coding agent? Use the same local parser directly:{' '}
        <code>npx pgai@latest plan analyze plan.json --llm</code> or read{' '}
        <a href="/raw/tools/explain.md">/raw/tools/explain.md</a>.
      </p>
    </div>
  );
}

export default function ExplainAnalyzerPage(): JSX.Element {
  return (
    <Layout title={PAGE_TITLE} description={PAGE_DESCRIPTION}>
      <Head>
        <title>{META_TITLE}</title>
        <meta name="description" content={PAGE_DESCRIPTION} />
        <meta property="og:title" content={META_TITLE} />
        <meta property="og:description" content={PAGE_DESCRIPTION} />
        <meta name="twitter:title" content={META_TITLE} />
        <meta name="twitter:description" content={PAGE_DESCRIPTION} />
        <link
          rel="alternate"
          type="text/markdown"
          href="https://postgres.ai/raw/tools/explain.md"
        />
      </Head>
      <JsonLd data={EXPLAIN_TOOL_JSON_LD} />

      <main className={styles.page}>
        <div className={styles.inner}>
          <header className={styles.header}>
            <div className={styles.headerTop}>
              <h1 className={styles.title}>Agentic Postgres EXPLAIN (ANALYZE, BUFFERS) Analyzer</h1>
              <div className={styles.privacyBadge}>
                <span className={styles.privacyDot} aria-hidden="true" />
                <span>
                  Runs 100% locally in your browser · zero login · nothing leaves this page unless
                  you click Open in Claude/ChatGPT
                </span>
              </div>
            </div>
            <p className={styles.subtitle}>
              Inspect PostgreSQL query plans locally with Apache-2.0{' '}
              <a
                href="https://github.com/NikolayS/pgprism"
                target="_blank"
                rel="noopener noreferrer"
              >
                pgprism
              </a>
              , run 12 automatic checks, and hand a verification-ready prompt straight to your
              coding agent.
            </p>
          </header>

          <section className={styles.toolSection} aria-label="Interactive EXPLAIN analyzer">
            <BrowserOnly fallback={<ToolFallback />}>
              {() => {
                const PgPrismExplainTool =
                  require('@site/src/components/PgPrismExplainTool').default;
                return <PgPrismExplainTool />;
              }}
            </BrowserOnly>
          </section>

          {/* SSR Technical Reference & GEO content */}
          <div className={styles.referenceStack}>
            <section className={styles.refCard} aria-labelledby="capture-heading">
              <h2 id="capture-heading">How to capture a complete EXPLAIN (ANALYZE, BUFFERS) plan</h2>
              <p>
                Always include <code>BUFFERS</code>. Timing alone shifts with OS page cache warmth
                and concurrent load, while buffer counts show how many 8 KiB pages Postgres touched
                (shared reads can still be served from OS cache rather than physical disk). JSON
                format preserves modern fields across versions, including <code>WAL</code> (PG 13+),{' '}
                <code>Serialization</code> (PG 17+), and <code>Index Searches</code>, fractional{' '}
                <code>Actual Rows</code>, and <code>Disabled</code> (PG 18+).
              </p>
              <pre className={styles.codeBlock}>
                <code>{`-- Read-only query (JSON format preserves full PG 13-19 details)
explain (analyze, buffers, settings, format json)
select o.id, o.total_cents
from public.orders o
where o.status = 'paid'
  and o.channel = 'api'
order by o.created_at desc
limit 50;

-- Write queries (INSERT, UPDATE, DELETE): run on a DBLab thin clone or isolated staging database.
-- Do NOT assume BEGIN ... ROLLBACK is side-effect-free on production: it still acquires locks,
-- writes WAL, advances sequences, creates dead tuples, and can fire triggers.`}</code>
              </pre>
              <p className={styles.refNote}>
                Paste raw <code>psql</code> output directly. The input box strips{' '}
                <code>QUERY PLAN</code> headers, dashes, <code>(N rows)</code> footers, and{' '}
                <code>+</code> line continuation markers automatically. Read{' '}
                <Link to="/blog/20220106-explain-analyze-needs-buffers-to-improve-the-postgres-query-optimization-process">
                  why EXPLAIN (ANALYZE, BUFFERS) matters
                </Link>{' '}
                and our{' '}
                <Link to="/docs/postgres-howtos/performance-optimization/query-tuning/explain-analyze-buffers">
                  EXPLAIN (ANALYZE, BUFFERS) how-to
                </Link>
                .
              </p>
            </section>

            <section className={styles.refCard} aria-labelledby="diagnostics-heading">
              <h2 id="diagnostics-heading">12 automatic pgprism diagnostics</h2>
              <p>
                Every plan pasted into this page or passed to <code>npx pgai plan analyze</code>{' '}
                runs through the same 12 checks with jump-to-node links and LLM-ready summaries.
              </p>
              <div className={styles.tableWrap}>
                <table className={styles.refTable}>
                  <thead>
                    <tr>
                      <th>Code</th>
                      <th>What triggers it</th>
                      <th>Where to start fixing</th>
                    </tr>
                  </thead>
                  <tbody>
                    {DIAGNOSTICS_TABLE.map((row) => (
                      <tr key={row.code}>
                        <td>
                          <code>{row.code}</code>
                        </td>
                        <td>{row.trigger}</td>
                        <td>{row.action}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            <section className={styles.refCard} aria-labelledby="workflow-heading">
              <h2 id="workflow-heading">One pgprism engine from browser to coding agent to clone</h2>
              <p>
                Static plan visualizers stop at rendering a tree. Use the same open-source{' '}
                <code>pgprism</code> parser locally in your browser, in CI, inside MCP coding
                agents, and alongside DBLab thin clones to prove every fix with before/after{' '}
                <code>EXPLAIN (ANALYZE, BUFFERS)</code> evidence.
              </p>
              <div className={styles.tableWrap}>
                <table className={styles.refTable}>
                  <thead>
                    <tr>
                      <th>Surface</th>
                      <th>Where it runs</th>
                      <th>What it gives you</th>
                    </tr>
                  </thead>
                  <tbody>
                    {WORKFLOW_ROWS.map((row) => (
                      <tr key={row.surface}>
                        <td>
                          <strong>{row.surface}</strong>
                        </td>
                        <td>{row.execution}</td>
                        <td>{row.bestFor}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            <section className={styles.refCard} aria-labelledby="next-steps-heading">
              <h2 id="next-steps-heading">Verify fixes on real data before production</h2>
              <p>
                A plan tells you where work happens; a clone proves whether a new index or rewrite
                cuts shared buffers without locking production writes.
              </p>
              <div className={styles.linkGrid}>
                <Link to="/products/dblab_engine" className={styles.linkTile}>
                  <strong>DBLab Engine thin clones</strong>
                  <span>
                    Spin up full-size copy-on-write Postgres clones in seconds and test CREATE INDEX
                    before/after plans safely.
                  </span>
                </Link>
                <a
                  href="https://console.postgres.ai/addorg"
                  target="_blank"
                  rel="noopener noreferrer"
                  className={styles.linkTile}
                >
                  <strong>PostgresAI Console</strong>
                  <span>
                    Save SQL optimization history, link production pg_stat_statements query IDs, and
                    run daily automated checkups.
                  </span>
                </a>
                <Link to="/skills" className={styles.linkTile}>
                  <strong>Postgres 17-19 agent skills</strong>
                  <span>
                    Install Apache-2.0 postgres-query-tuning and postgres-testing skills via npx
                    pgai skills.
                  </span>
                </Link>
                <Link to="/supabase" className={styles.linkTile}>
                  <strong>Supabase &amp; managed Postgres monitoring</strong>
                  <span>
                    Track slow queries, buffer pressure, and bloat on Supabase, RDS, Aurora, and
                    self-hosted clusters.
                  </span>
                </Link>
                <Link to="/pricing" className={styles.linkTile}>
                  <strong>Pricing &amp; 14-day free trial</strong>
                  <span>
                    Transparent per-cluster plans for monitoring, checkups, and DBLab Cloud.
                  </span>
                </Link>
                <a href="/raw/tools/explain.md" className={styles.linkTile}>
                  <strong>Raw Markdown for AI agents</strong>
                  <span>
                    Machine-readable CLI, MCP, and diagnostic reference at /raw/tools/explain.md.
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
