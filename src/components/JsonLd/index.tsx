import React from 'react'
import Head from '@docusaurus/Head'

// Schema.org JSON-LD for search engines and AI answer engines.
// Values must be facts already stated on the page or elsewhere on the site.

export const ORGANIZATION = {
  '@type': 'Organization',
  '@id': 'https://postgres.ai/#organization',
  name: 'PostgresAI',
  url: 'https://postgres.ai/',
  description:
    'Zero drama Postgres. We fix Postgres trouble and keep it fixed. Every change, upgrades included, is rehearsed on a full copy of your data with evidence before it lands.',
  logo: 'https://postgres.ai/web-app-manifest-512x512.png',
  email: 'consulting@postgres.ai',
  sameAs: [
    'https://github.com/postgres-ai',
    'https://gitlab.com/postgres-ai',
    'https://www.linkedin.com/company/postgres-ai',
    'https://twitter.com/postgres_ai',
    'https://www.youtube.com/PostgresTV',
  ],
}

// The monitoring product page (src/pages/products/monitoring.md).
export const MONITORING_JSON_LD: Record<string, unknown> = {
  '@type': 'SoftwareApplication',
  name: 'PostgresAI monitoring',
  url: 'https://postgres.ai/products/monitoring',
  description:
    'AI-native PostgreSQL observability: monitoring, health checks, and root cause analysis, built for humans and AI agents.',
  applicationCategory: 'DeveloperApplication',
  license: 'https://www.apache.org/licenses/LICENSE-2.0',
  sameAs: ['https://gitlab.com/postgres-ai/postgresai'],
  publisher: ORGANIZATION,
}

// The agentic public EXPLAIN analyzer page (src/pages/tools/explain.tsx).
export const EXPLAIN_TOOL_JSON_LD: Record<string, unknown> = {
  '@type': 'WebApplication',
  name: 'PostgresAI Agentic EXPLAIN (ANALYZE, BUFFERS) Analyzer (pgprism)',
  url: 'https://postgres.ai/tools/explain',
  description:
    'Free, 100% browser-local agentic PostgreSQL EXPLAIN (ANALYZE, BUFFERS) visualizer with Table, Tree, Flame, Text, and JSON views, 12 automatic diagnostics, 1-click AI agent handoff, and matching pgai CLI/MCP tools.',
  applicationCategory: 'DeveloperApplication',
  operatingSystem: 'Any',
  browserRequirements: 'Requires JavaScript',
  isAccessibleForFree: true,
  offers: {
    '@type': 'Offer',
    price: '0',
    priceCurrency: 'USD',
  },
  license: 'https://www.apache.org/licenses/LICENSE-2.0',
  sameAs: ['https://github.com/NikolayS/pgprism', 'https://pgprism.dev'],
  publisher: ORGANIZATION,
}

// The original PostgresAI research data & benchmarks page (src/pages/stats/index.tsx).
export const STATS_DATASET_JSON_LD: Record<string, unknown> = {
  '@type': 'Dataset',
  name: 'PostgresAI Research Data & Benchmarks',
  url: 'https://postgres.ai/stats',
  description:
    'Published PostgresAI empirical datasets: DBLab global database branching telemetry (6.64 EiB estimated virtual Postgres data branched, >496k clones and resets through Dec 10, 2026), pg_ash 2.0 overhead, PostgreSQL 19 REPACK (CONCURRENTLY) benchmarks, PGAIBench/AAA AI safety evaluations, and Postgres internals studies.',
  datePublished: '2026-12-12',
  dateModified: '2026-12-12',
  isAccessibleForFree: true,
  creator: ORGANIZATION,
  publisher: ORGANIZATION,
  keywords: [
    'PostgreSQL benchmarks',
    'database branching',
    'DBLab Engine',
    'pg_ash',
    'Active Session History',
    'PostgreSQL 19 REPACK CONCURRENTLY',
    'PGAIBench',
    'UUIDv4 vs UUIDv7',
    'CREATE TEMP TABLE',
  ],
  distribution: [
    {
      '@type': 'DataDownload',
      encodingFormat: 'application/json',
      contentUrl: 'https://postgres.ai/data/postgresai-stats.json',
    },
    {
      '@type': 'DataDownload',
      encodingFormat: 'text/markdown',
      contentUrl: 'https://postgres.ai/raw/stats.md',
    },
  ],
}

// The source-linked PostgreSQL reference hub (src/pages/pg-reference/index.tsx).
export const PG_REFERENCE_JSON_LD: Record<string, unknown> = {
  '@type': 'CollectionPage',
  '@id': 'https://postgres.ai/pg-reference#webpage',
  name: 'PostgreSQL 14-19 reference hub',
  url: 'https://postgres.ai/pg-reference',
  description:
    'Compare PostgreSQL 14-19 configuration defaults, explore PG 17-19 wait events, and decode SQLSTATE errors. Includes source-linked diagnostic guides and downloadable JSON catalogs.',
  isAccessibleForFree: true,
  publisher: ORGANIZATION,
  hasPart: [
    {
      '@type': 'TechArticle',
      name: 'LWLock:LockManager',
      url: 'https://postgres.ai/docs/reference/wait-events/lwlock-lockmanager',
    },
    {
      '@type': 'TechArticle',
      name: 'SQLSTATE 53200: out of shared memory',
      url: 'https://postgres.ai/docs/reference/errors/53200-out-of-shared-memory',
    },
  ],
}

// Product docs pages that get a SoftwareApplication block, keyed by doc id.
// Kept here rather than in the markdown so /raw/docs/ stays clean.
export const DOC_JSON_LD: Record<string, Record<string, unknown>> = {}

// Partner landing page for PostgresAI on Supabase (src/pages/supabase/index.tsx).
export const SUPABASE_JSON_LD: Record<string, unknown> = {
  '@graph': [
    {
      '@type': 'WebPage',
      '@id': 'https://postgres.ai/supabase#webpage',
      name: 'PostgresAI for Supabase: Health Analysis, Cliffs & Walls, and AI-Assisted RCA',
      url: 'https://postgres.ai/supabase',
      description:
        '1-click passwordless Supabase Trusted Partner integration for continuous Postgres health analysis, ASH and AAS (p95/p99), Cliffs & Walls problem forecasting, and AI-assisted RCA.',
      isPartOf: {
        '@type': 'WebSite',
        name: 'PostgresAI',
        url: 'https://postgres.ai/',
      },
      mainEntity: { '@id': 'https://postgres.ai/supabase#software' },
      publisher: ORGANIZATION,
    },
    {
      '@type': 'SoftwareApplication',
      '@id': 'https://postgres.ai/supabase#software',
      name: 'PostgresAI for Supabase',
      url: 'https://postgres.ai/supabase',
      description:
        'Continuous PostgreSQL observability, ASH and AAS (p95/p99) monitoring, Cliffs & Walls problem forecasting, and AI-assisted RCA for Supabase via 1-click passwordless Trusted Partner OAuth.',
      applicationCategory: 'DeveloperApplication',
      license: 'https://www.apache.org/licenses/LICENSE-2.0',
      sameAs: ['https://gitlab.com/postgres-ai/postgresai'],
      publisher: ORGANIZATION,
      offers: [
        {
          '@type': 'Offer',
          name: 'Starter',
          price: '16',
          priceCurrency: 'USD',
          description:
            '$16/cluster/mo. 14-day free trial on first plan, no card required. Primary node, 14-day retention, +2 free non-prod clusters.',
          url: 'https://postgres.ai/supabase#pricing',
        },
        {
          '@type': 'Offer',
          name: 'Growth',
          price: '128',
          priceCurrency: 'USD',
          description:
            '$128/cluster/mo. 14-day free trial on first plan, no card required. Primary node, 90-day retention, Cliffs & Walls trend forecasting, +5 free non-prod clusters.',
          url: 'https://postgres.ai/supabase#pricing',
        },
        {
          '@type': 'Offer',
          name: 'Scale',
          price: '512',
          priceCurrency: 'USD',
          description:
            '$512/cluster/mo. 14-day free trial on first plan, no card required. Primary + up to 5 replicas, 13-month retention, Cliffs & Walls trend forecasting, 2 human expert escalations/mo, +20 free non-prod clusters.',
          url: 'https://postgres.ai/supabase#pricing',
        },
      ],
    },
  ],
}

// Partner landing page for PostgresAI on ClickHouse Managed Postgres (src/pages/clickhouse/index.tsx).
export const CLICKHOUSE_JSON_LD: Record<string, unknown> = {
  '@graph': [
    {
      '@type': 'WebPage',
      '@id': 'https://postgres.ai/clickhouse#webpage',
      name: 'PostgresAI for ClickHouse Managed Postgres: ASH, Host Metrics, and Cliffs & Walls',
      url: 'https://postgres.ai/clickhouse',
      description:
        'Continuous Postgres health analysis for ClickHouse Managed Postgres: unified ClickHouse Cloud host metrics, ASH and AAS (p95/p99), 25 Cliffs & Walls checks, and DuckDB Parquet SQL.',
      isPartOf: {
        '@type': 'WebSite',
        name: 'PostgresAI',
        url: 'https://postgres.ai/',
      },
      mainEntity: { '@id': 'https://postgres.ai/clickhouse#software' },
      publisher: ORGANIZATION,
    },
    {
      '@type': 'SoftwareApplication',
      '@id': 'https://postgres.ai/clickhouse#software',
      name: 'PostgresAI for ClickHouse Managed Postgres',
      url: 'https://postgres.ai/clickhouse',
      description:
        'Continuous PostgreSQL observability, unified ClickHouse Cloud host metrics, ASH and AAS (p95/p99), 25 Cliffs & Walls checks, and DuckDB Parquet SQL for ClickHouse Managed Postgres.',
      applicationCategory: 'DeveloperApplication',
      license: 'https://www.apache.org/licenses/LICENSE-2.0',
      sameAs: ['https://gitlab.com/postgres-ai/postgresai'],
      publisher: ORGANIZATION,
      offers: [
        {
          '@type': 'Offer',
          name: 'Starter',
          price: '16',
          priceCurrency: 'USD',
          description:
            '$16/cluster/mo. 14-day free trial on first plan, no card required. Primary node, 14-day retention, unified ClickHouse Cloud host metrics, +2 free non-prod clusters.',
          url: 'https://postgres.ai/clickhouse#pricing',
        },
        {
          '@type': 'Offer',
          name: 'Growth',
          price: '128',
          priceCurrency: 'USD',
          description:
            '$128/cluster/mo. 14-day free trial on first plan, no card required. Primary node, 90-day retention, 25 Cliffs & Walls forecasting checks, +5 free non-prod clusters.',
          url: 'https://postgres.ai/clickhouse#pricing',
        },
        {
          '@type': 'Offer',
          name: 'Scale',
          price: '512',
          priceCurrency: 'USD',
          description:
            '$512/cluster/mo. 14-day free trial on first plan, no card required. Primary + up to 5 replicas, 13-month retention, 25 Cliffs & Walls forecasting checks, 2 human expert escalations/mo, +20 free non-prod clusters.',
          url: 'https://postgres.ai/clickhouse#pricing',
        },
      ],
    },
  ],
}

type Props = { data: Record<string, unknown> }

export default function JsonLd({ data }: Props): JSX.Element {
  return (
    <Head>
      <script type="application/ld+json">
        {JSON.stringify({ '@context': 'https://schema.org', ...data })}
      </script>
    </Head>
  )
}
