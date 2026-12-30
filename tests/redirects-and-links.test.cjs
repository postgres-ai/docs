const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { test } = require('node:test')

const REPO_ROOT = path.resolve(__dirname, '..')
const config = require('../docusaurus.config.js')

function getClientRedirects() {
  const entry = config.plugins.find(
    (p) => Array.isArray(p) && p[0] === '@docusaurus/plugin-client-redirects',
  )
  assert.ok(entry, 'Expected @docusaurus/plugin-client-redirects plugin in docusaurus.config.js')
  return entry[1].redirects
}

test('doorway duplicate /supabase-check page is removed and redirected to /supabase', () => {
  assert.equal(
    fs.existsSync(path.join(REPO_ROOT, 'src/pages/supabase-check')),
    false,
    'src/pages/supabase-check should be retired in favor of /supabase',
  )
  const redirects = getClientRedirects()
  const match = redirects.find((r) => r.from === '/supabase-check')
  assert.ok(match, 'Missing /supabase-check redirect')
  assert.equal(match.to, '/supabase')
})

test('high-value GSC 404 redirects point to closest live equivalents (no homepage, no #fragments)', () => {
  const redirects = getClientRedirects()
  const byFrom = new Map(redirects.map((r) => [r.from, r.to]))

  const expected = {
    '/products/dblab': '/products/dblab_engine',
    '/products/database-lab-engine': '/products/dblab_engine',
    '/pricing/table': '/pricing',
    '/products/checkup': '/docs/monitoring',
    '/docs/monitoring/checkup': '/docs/monitoring',
    '/docs/monitoring/quick-start': '/docs/monitoring/getting-started',
    '/docs/dblab-howtos/joe-bot/sql-optimization-history': '/blog/20261211-sql-optimization-history-pgprism',
    '/docs/how-to-guides/joe-bot/sql-optimization-history': '/blog/20261211-sql-optimization-history-pgprism',
    '/docs/database-lab/6_cli_reference': '/docs/reference-guides/dblab-client-cli-reference',
    '/docs/dblab-howtos/administration/ci-observer-postgres-log-masking':
      '/docs/reference-guides/database-lab-engine-configuration-reference',
    '/docs/how-to-guides/administration/ci-observer-postgres-log-masking':
      '/docs/reference-guides/database-lab-engine-configuration-reference',
  }

  for (const [from, to] of Object.entries(expected)) {
    assert.equal(byFrom.get(from), to, `Unexpected redirect target for ${from}`)
  }

  for (const r of redirects) {
    assert.equal(
      String(r.to).includes('#'),
      false,
      `Redirect target must not contain a #fragment (breaks canonical URL): ${r.from} -> ${r.to}`,
    )
  }
})

test('footer DBLab Engine links to /products/dblab_engine and partner money pages are linked', () => {
  const productsCol = config.themeConfig.footer.links.find((col) => col.title === 'PRODUCTS')
  assert.ok(productsCol, 'Expected PRODUCTS footer column')

  const dblab = productsCol.items.find((item) => item.label === 'DBLab Engine')
  assert.ok(dblab, 'Expected DBLab Engine footer item')
  assert.equal(dblab.to, '/products/dblab_engine')

  const tos = new Set(productsCol.items.map((item) => item.to).filter(Boolean))
  assert.ok(tos.has('/supabase'), 'Expected /supabase in PRODUCTS footer column')
  assert.ok(tos.has('/clickhouse'), 'Expected /clickhouse in PRODUCTS footer column')
})
