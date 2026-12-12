const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { test } = require('node:test')

const REPO_ROOT = path.resolve(__dirname, '..')

function readRel(rel) {
  return fs.readFileSync(path.join(REPO_ROOT, rel), 'utf8')
}

test('/supabase and /clickhouse wire up structured SoftwareApplication + WebPage JsonLd', () => {
  const jsonLd = readRel('src/components/JsonLd/index.tsx')
  const supabasePage = readRel('src/pages/supabase/index.tsx')
  const clickhousePage = readRel('src/pages/clickhouse/index.tsx')

  assert.match(supabasePage, /import JsonLd,\s*\{\s*SUPABASE_JSON_LD\s*\}\s*from '@site\/src\/components\/JsonLd'/)
  assert.match(supabasePage, /<JsonLd data=\{SUPABASE_JSON_LD\} \/>/)
  assert.match(clickhousePage, /import JsonLd,\s*\{\s*CLICKHOUSE_JSON_LD\s*\}\s*from '@site\/src\/components\/JsonLd'/)
  assert.match(clickhousePage, /<JsonLd data=\{CLICKHOUSE_JSON_LD\} \/>/)

  const supaStart = jsonLd.indexOf('export const SUPABASE_JSON_LD')
  const chStart = jsonLd.indexOf('export const CLICKHOUSE_JSON_LD')
  const propsStart = jsonLd.indexOf('type Props')
  assert.ok(supaStart > 0 && chStart > supaStart && propsStart > chStart)

  const supaBlock = jsonLd.slice(supaStart, chStart)
  const chBlock = jsonLd.slice(chStart, propsStart)

  for (const [label, block, url] of [
    ['SUPABASE_JSON_LD', supaBlock, 'https://postgres.ai/supabase'],
    ['CLICKHOUSE_JSON_LD', chBlock, 'https://postgres.ai/clickhouse'],
  ]) {
    assert.ok(block.includes("'@type': 'WebPage'"), `${label} missing WebPage`)
    assert.ok(block.includes("'@type': 'SoftwareApplication'"), `${label} missing SoftwareApplication`)
    assert.ok(block.includes(url), `${label} missing canonical URL ${url}`)
    assert.equal(block.includes('\u2014'), false, `${label} must not contain em-dashes`)
    for (const price of ["price: '16'", "price: '128'", "price: '512'"]) {
      assert.ok(block.includes(price), `${label} missing ${price}`)
    }
    const trialMatches = block.match(/14-day free trial on first plan, no card required/g) || []
    assert.equal(trialMatches.length, 3, `${label} must note 14-day free trial on all 3 tiers`)
  }

  assert.equal(/supabase/i.test(chBlock), false, 'CLICKHOUSE_JSON_LD must not mention Supabase')
})

test('Launch Week 2 and top 6 evergreen/#PostgresMarathon posts route internal link equity', () => {
  const expectedLinks = [
    ['blog/20261211-sql-optimization-history-pgprism.md', '/tools/explain'],
    ['blog/20261211-dblab-5-and-dblab-cloud.md', '/stats'],
    ['blog/20220106-explain-analyze-needs-buffers-to-improve-the-postgres-query-optimization-process.md', '/tools/explain'],
    ['blog/20210831-postgresql-subtransactions-considered-harmful.md', '/pricing'],
    ['blog/20210831-postgresql-subtransactions-considered-harmful.md', '/supabase'],
    ['blog/20251105-postgres-marathon-2-012.md', '/products/dblab_engine'],
    ['blog/20251008-postgres-marathon-2-004.md', '/pricing'],
    ['blog/20251010-postgres-marathon-2-006.md', '/stats'],
    ['blog/20251029-postgres-marathon-2-010.md', '/tools/explain'],
  ]

  for (const [rel, href] of expectedLinks) {
    const content = readRel(rel)
    assert.ok(content.includes(`(${href})`), `${rel} should link to ${href}`)
  }
})
