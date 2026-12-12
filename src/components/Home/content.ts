// Homepage content. Every figure here is either sourced (comment says where) or shown on the
// page as an example.

// 2026 O(1) vs O(N) comparison (1 TiB example):
// Full copy: AWS RDS db.r7i.2xlarge ($730/month) + 1 TiB gp2 ($117.76/month) = $847.76/month per copy.
// DBLab Cloud (8 vCPU / 32 GiB): $199/month + 1 TiB (1,024 GiB × $0.15/GiB/month = $153.60) = $352.60/month shared.
export const COPY_PER_MONTH = 730 + 117.76
export const DBLAB_PER_MONTH = 199 + 1024 * 0.15

// Platforms named by the monitoring product page and the DBLab docs
// (src/pages/products/monitoring/index.tsx, docs/database-lab/index.md), plus ClickHouse
// Postgres, ClickHouse's managed Postgres (the strategy brief, 2026-10-01; `pgai connect`
// detects *.clickhouse.cloud).
export const WORKS_WITH = [
  { name: 'Amazon RDS', logo: 'amazonrds.png' },
  { name: 'Aurora', logo: 'amazonaurora.png' },
  { name: 'Google Cloud SQL', logo: 'googlecloudsql.png' },
  { name: 'Azure Database', logo: 'azure.png' },
  { name: 'Supabase', logo: 'supabase.png' },
  { name: 'ClickHouse Postgres', logo: 'clickhouse.png', dark: true },
  { name: 'Kubernetes', logo: 'kubernetes.svg' },
  { name: 'Self-managed', logo: 'postgresql.svg' },
]

export const LINKS = {
  checkupDocs: '/docs/checkup',
  dblabPost: '/blog/20261211-dblab-5-and-dblab-cloud',
  dblabPricing: '/pricing#dblab-pricing',
}
