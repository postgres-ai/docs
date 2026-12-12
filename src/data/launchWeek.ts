export interface LaunchWeekMinorRelease {
  name: string
  blogPost?: {
    title: string
    url: string
  }
}

export interface LaunchWeekDay {
  day: string
  date: string
  isLocked: boolean
  mainRelease: string
  description: string
  minorReleases: Array<string | LaunchWeekMinorRelease>
  blogPost: {
    title: string
    url: string
  }
}

// Launch Week 2 — December 7–11, 2026 (locked placeholders; unlocked daily)
export const launchWeekData: LaunchWeekDay[] = [
  {
    day: 'Monday',
    date: 'Dec 7',
    isLocked: false,
    mainRelease: 'Postgres agent skills',
    description:
      'Five core Postgres 17-19 skills plus opt-in --include-hacking and scoped postgresai (Apache 2.0). Install via npx pgai skills.',
    minorReleases: [
      {
        name: 'pg_ash 2.0: pure-SQL Active Session History',
        blogPost: {
          title: 'pg_ash 2.0: Active Session History in pure SQL, built for humans and AI agents',
          url: '/blog/20261207-pg-ash-2-0',
        },
      },
    ],
    blogPost: {
      title: 'Postgres agent skills: free guardrails for coding agents',
      url: '/blog/20261207-postgres-agent-skills',
    },
  },
  {
    day: 'Tuesday',
    date: 'Dec 8',
    isLocked: false,
    mainRelease: 'PostgresAI Monitoring v4',
    description:
      'One Rust binary (pgai-mon), Parquet in S3, embedded DuckDB SQL, native Console v4 dashboards, and a 19-tool MCP.',
    minorReleases: [
      {
        name: 'pgai mon sql reference & cookbook',
        blogPost: {
          title: 'pgai mon sql reference (monitoring v4)',
          url: '/docs/monitoring/sql-reference',
        },
      },
    ],
    blogPost: {
      title: 'PostgresAI Monitoring v4: Parquet, DuckDB SQL, and agent-native Postgres observability',
      url: '/blog/20261208-monitoring-v4',
    },
  },
  {
    day: 'Wednesday',
    date: 'Dec 9',
    isLocked: false,
    mainRelease: 'Cliffs & Walls',
    description:
      'Continuous forecasting and precursor detection across 25 PostgreSQL 14-19 hard limits and performance cliffs, with forecast cones, Buy runway, and a PG 18/19 upgrade simulator.',
    minorReleases: [
      {
        name: 'PostgresAI for Supabase: 1-click, passwordless Trusted Partner',
        blogPost: {
          title: 'PostgresAI joins Supabase Trusted Partners: 1-click Postgres health analysis',
          url: '/blog/20261209-supabase-trusted-partner',
        },
      },
      {
        name: 'PostgresAI for Supabase overview',
        blogPost: {
          title: 'PostgresAI for Supabase',
          url: '/supabase',
        },
      },
    ],
    blogPost: {
      title: 'Cliffs & Walls: see Postgres hard limits and performance cliffs before production hits them',
      url: '/blog/20261209-cliffs-and-walls',
    },
  },
  {
    day: 'Thursday',
    date: 'Dec 10',
    isLocked: false,
    mainRelease: 'Continuous Health Control',
    description:
      'Automated Issues from day one, Monday Weekly Health Reports (W001), Deep Checkups (beta), human Postgres expert escalation, and full MCP & CLI parity.',
    minorReleases: [
      {
        name: 'PostgresAI on ClickHouse Managed Postgres (ClickHouse blog)',
        blogPost: {
          title: 'Running PostgresAI on ClickHouse Managed Postgres',
          url: 'https://clickhouse.com/blog/postgresai-clickhouse-managed-postgres',
        },
      },
      {
        name: 'PostgresAI for ClickHouse Managed Postgres overview',
        blogPost: {
          title: 'PostgresAI for ClickHouse Managed Postgres',
          url: '/clickhouse',
        },
      },
    ],
    blogPost: {
      title: 'Continuous Health Control: AI + human Postgres experts',
      url: '/blog/20261210-continuous-health-control',
    },
  },
  {
    day: 'Friday',
    date: 'Dec 11',
    isLocked: false,
    mainRelease: 'DBLab 5 (beta) & DBLab Cloud',
    description:
      'Postgres database branching (git worktree for Postgres): modernized 104-endpoint REST API, native MCP tools, CLI, Embedded UI, and managed DBLab Cloud from $49/mo + $0.15/GiB/mo.',
    minorReleases: [
      {
        name: 'SQL Optimization History: local pgprism plan viewer & AI handoff',
        blogPost: {
          title: 'SQL Optimization History: local pgprism plan viewer, automatic diagnostics, and AI handoff',
          url: '/blog/20261211-sql-optimization-history-pgprism',
        },
      },
    ],
    blogPost: {
      title: 'DBLab 5 beta and DBLab Cloud: git worktree for Postgres',
      url: '/blog/20261211-dblab-5-and-dblab-cloud',
    },
  },
]

// Archive: Launch Week 1 — July 21–25, 2025
export const launchWeek1Data: LaunchWeekDay[] = [
  {
    day: 'Monday',
    date: 'Jul 21',
    isLocked: false,
    mainRelease: 'DBLab Engine 4.0',
    description: 'Instant database branching with O(1) economics.',
    minorReleases: [],
    blogPost: {
      title: 'DBLab 4.0: instant database branching with O(1) economics',
      url: '/blog/20250721-dblab-engine-4-0-released',
    },
  },
  {
    day: 'Tuesday',
    date: 'Jul 22',
    isLocked: false,
    mainRelease: 'postgres_ai monitoring',
    description: 'Expert-level PostgreSQL monitoring for humans and AI systems.',
    minorReleases: [
      {
        name: 'SQL query toolkit',
        blogPost: {
          title: 'SQL query toolkit – analyze, explore, and share custom queries with AI-powered insights',
          url: '/blog/20250722-query-analysis-toolkit',
        },
      },
    ],
    blogPost: {
      title: 'postgres_ai monitoring – expert-level Postgres monitoring tool for humans and AI',
      url: '/blog/20250722-postgres-ai-v0-7-expert-level-postgresql-monitoring',
    },
  },
  {
    day: 'Wednesday',
    date: 'Jul 23',
    isLocked: false,
    mainRelease: 'PostgresAI Checkup service',
    description: 'Expert-led, AI-assisted comprehensive database health assessment.',
    minorReleases: [
      {
        name: 'AI rules for copilots',
        blogPost: {
          title: 'AI rules – vibe coding for Postgres',
          url: '/rules',
        },
      },
    ],
    blogPost: {
      title: 'PostgresAI Checkup service: expert-led, AI-assisted comprehensive database health assessment',
      url: '/blog/20250723-postgres-ai-checkup-service',
    },
  },
  {
    day: 'Thursday',
    date: 'Jul 24',
    isLocked: false,
    mainRelease: 'Postgres how-tos',
    description: 'Dozens of practical guides for real-world PostgreSQL challenges.',
    minorReleases: [
      {
        name: 'Full-stack preview environments with DBLab 4.0',
        blogPost: {
          title: 'Full-stack preview environments with DBLab 4.0',
          url: '/blog/20250724-full-stack-preview-environments-with-dblab',
        },
      },
    ],
    blogPost: {
      title: 'Introducing Postgres how-tos: practical guides for real-world database challenges',
      url: '/blog/20250724-postgres-howtos-launch',
    },
  },
  {
    day: 'Friday',
    date: 'Jul 25',
    isLocked: false,
    mainRelease: 'Postgres automation: July 2025 vision',
    description:
      'Historical announcement from July 2025. Our positioning has since changed: Postgres trouble fixed, with evidence and owner approval.',
    minorReleases: [],
    blogPost: {
      title: 'Postgres automation: July 2025 announcement',
      url: '/blog/20250725-self-driving-postgres',
    },
  },
]
