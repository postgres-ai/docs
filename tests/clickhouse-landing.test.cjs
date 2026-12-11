const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { test } = require('node:test')

const REPO_ROOT = path.resolve(__dirname, '..')
const CLICKHOUSE_TSX = fs.readFileSync(
  path.join(REPO_ROOT, 'src/pages/clickhouse/index.tsx'),
  'utf8',
)
const CLICKHOUSE_CSS = fs.readFileSync(
  path.join(REPO_ROOT, 'src/pages/clickhouse/styles.module.css'),
  'utf8',
)
const SUPABASE_TSX = fs.readFileSync(
  path.join(REPO_ROOT, 'src/pages/supabase/index.tsx'),
  'utf8',
)
const DOCUSAURUS_CONFIG = fs.readFileSync(
  path.join(REPO_ROOT, 'docusaurus.config.js'),
  'utf8',
)

test('/clickhouse has zero Supabase copy, zero PromQL mentions, and zero em-dashes', () => {
  assert.equal(/supabase/i.test(CLICKHOUSE_TSX), false, 'Found Supabase text in /clickhouse index.tsx')
  assert.equal(/supabase/i.test(CLICKHOUSE_CSS), false, 'Found Supabase text in /clickhouse CSS')
  assert.equal(/promql/i.test(CLICKHOUSE_TSX), false, 'Found PromQL mention in /clickhouse index.tsx')
  assert.equal(/19-tool/i.test(CLICKHOUSE_TSX), false, 'Found hardcoded 19-tool count in /clickhouse index.tsx')
  assert.equal(CLICKHOUSE_TSX.includes('\u2014'), false, 'Found em-dash in /clickhouse index.tsx')
  assert.equal(CLICKHOUSE_CSS.includes('\u2014'), false, 'Found em-dash in /clickhouse CSS')
})

test('/clickhouse uses IEC binary units (GiB/TiB), 32 TiB table wall, and no 64 TiB EBS ceiling', () => {
  assert.match(CLICKHOUSE_TSX, /\b32 TiB\b/)
  assert.match(CLICKHOUSE_TSX, /\bGiB\b/)
  assert.equal(/\b64 TiB\b/.test(CLICKHOUSE_TSX), false, 'Found AWS/EBS 64 TiB ceiling in /clickhouse')
  assert.equal(/\b\d+(?:\.\d+)?\s*(?:GB|TB)\b/.test(CLICKHOUSE_TSX), false, 'Found decimal GB/TB unit')
})

test('/clickhouse metadata, eyebrow blog badge, and partner CTA links', () => {
  assert.match(CLICKHOUSE_TSX, /const SOCIAL_CARD_IMAGE = '\/assets\/clickhouse-social-card\.png'/)
  assert.match(CLICKHOUSE_TSX, /<PageMetadata image=\{SOCIAL_CARD_IMAGE\}>/)
  assert.match(
    CLICKHOUSE_TSX,
    /https:\/\/clickhouse\.com\/blog\/postgresai-clickhouse-managed-postgres/,
  )
  assert.match(CLICKHOUSE_TSX, /Featured on the ClickHouse Blog/)
  assert.match(CLICKHOUSE_TSX, /https:\/\/console\.postgres\.ai\/\?partner=clickhouse&org=/)
})

test('/clickhouse covers ClickHouse Managed Postgres specifics and AI coding agents', () => {
  for (const needle of [
    '.pg.clickhouse.cloud',
    'npx pgai mon deploy',
    'deploy_monitoring',
    'CLICKHOUSE_KEY_ID',
    'CLICKHOUSE_KEY_SECRET',
    '--ip-first',
    '--ip-allowed',
    'LWLock:SubtransSLRU',
    'LWLock:SInvalWrite',
    'npx pgai skills',
    'npx pgai mcp install',
    'npx pgai mon sql',
    'Antigravity',
    'OpenCode',
    'Claude Code',
    'Codex',
    'Cursor',
  ]) {
    assert.ok(CLICKHOUSE_TSX.includes(needle), `Missing required detail in /clickhouse: ${needle}`)
  }
})

test('/clickhouse hero video autostarting without click-to-play overlay', () => {
  assert.match(
    CLICKHOUSE_TSX,
    /const DEMO_VIDEO_URL = '\/assets\/clickhouse\/postgresai-clickhouse-demo\.mp4'/,
  )
  assert.match(
    CLICKHOUSE_TSX,
    /const DEMO_VIDEO_POSTER_URL = '\/assets\/clickhouse\/postgresai-clickhouse-demo-poster\.png'/,
  )
  const videoMatch = CLICKHOUSE_TSX.match(/<video[\s\S]*?\/>/)
  assert.ok(videoMatch, 'Expected <video ... /> in /clickhouse')
  for (const attr of ['autoPlay', 'muted', 'loop', 'playsInline', 'controls', 'preload="auto"']) {
    assert.ok(videoMatch[0].includes(attr), `/clickhouse <video> missing ${attr}`)
  }
  assert.equal(/videoPlayOverlay/.test(CLICKHOUSE_TSX), false)
})

test('/clickhouse CSS uses uniform borders and fixed-width non-wrapping copy buttons', () => {
  assert.equal(/border-(?:left|right):\s*[2-9]px/.test(CLICKHOUSE_CSS), false)
  assert.match(CLICKHOUSE_CSS, /\.skillCopyBtn[\s\S]*?white-space:\s*nowrap;/)
  assert.match(CLICKHOUSE_CSS, /\.skillCopyBtn\s*\{\s*min-width:\s*\d+px;/)
  assert.match(CLICKHOUSE_CSS, /\.copyButton\s*\{\s*min-width:\s*\d+px;/)
})

test('/clickhouse and /supabase CSS prevent narrow-viewport video and trial-line overflow', () => {
  const supabaseCss = fs.readFileSync(
    path.join(REPO_ROOT, 'src/pages/supabase/styles.module.css'),
    'utf8',
  )
  for (const [name, css] of [
    ['/clickhouse', CLICKHOUSE_CSS],
    ['/supabase', supabaseCss],
  ]) {
    assert.match(css, /\.demoVideo\s*\{[\s\S]*?aspect-ratio:\s*16\s*\/\s*9;/, `${name} missing 16/9 aspect-ratio`)
    assert.match(css, /\.demoVideo\s*\{[\s\S]*?object-fit:\s*contain;/, `${name} missing object-fit: contain`)
    assert.match(css, /\.demoVideo\s*\{[\s\S]*?max-width:\s*100%;/, `${name} missing video max-width: 100%`)
    assert.match(css, /\.heroMeta\s*\{[\s\S]*?overflow-wrap:\s*anywhere;/, `${name} missing heroMeta overflow-wrap`)
    assert.match(css, /@media \(max-width: 995px\)[\s\S]*?grid-template-columns:\s*minmax\(0,\s*1fr\);/, `${name} missing minmax(0, 1fr) on mobile heroGrid`)
  }
})

test('/supabase hero video autostarting without click-to-play overlay', () => {
  const videoMatch = SUPABASE_TSX.match(/<video[\s\S]*?\/>/)
  assert.ok(videoMatch, 'Expected <video ... /> in /supabase')
  for (const attr of ['autoPlay', 'muted', 'loop', 'playsInline', 'controls', 'preload="auto"']) {
    assert.ok(videoMatch[0].includes(attr), `/supabase <video> missing ${attr}`)
  }
  assert.equal(/videoPlayOverlay/.test(SUPABASE_TSX), false)
  assert.equal(/videoStarted/.test(SUPABASE_TSX), false)
})

test('docusaurus.config.js includes /partner/supabase and /partner/clickhouse redirects', () => {
  assert.match(
    DOCUSAURUS_CONFIG,
    /\{\s*from:\s*'\/partner\/supabase',\s*to:\s*'\/supabase'\s*\}/,
  )
  assert.match(
    DOCUSAURUS_CONFIG,
    /\{\s*from:\s*'\/partner\/clickhouse',\s*to:\s*'\/clickhouse'\s*\}/,
  )
})

test('/clickhouse static video, poster, and social card assets exist', () => {
  for (const rel of [
    'static/assets/clickhouse/postgresai-clickhouse-demo.mp4',
    'static/assets/clickhouse/postgresai-clickhouse-demo-poster.png',
    'static/assets/clickhouse-social-card.png',
  ]) {
    const full = path.join(REPO_ROOT, rel)
    assert.ok(fs.existsSync(full), `Missing static asset: ${rel}`)
    assert.ok(fs.statSync(full).size > 0, `Empty static asset: ${rel}`)
  }
})
