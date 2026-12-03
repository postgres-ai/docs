// Validate the built artifact without assuming every route has a known source.
const fs = require('node:fs')
const path = require('node:path')
const assert = require('node:assert/strict')
const { validDate } = require('../plugins/sitemap-lastmod')
const root = path.resolve(__dirname, '..')
const xml = fs.readFileSync(path.join(root, 'build/sitemap.xml'), 'utf8')
const rows = [...xml.matchAll(/<url>([\s\S]*?)<\/url>/g)].map(([, row]) => ({
  route: decodeURIComponent(new URL(row.match(/<loc>([^<]+)<\/loc>/)[1]).pathname).replace(/\/$/, '') || '/',
  date: row.match(/<lastmod>([^<]+)<\/lastmod>/)?.[1],
}))
const paths = new Set(rows.map(row => row.route))
assert.ok(!paths.has('/chats/:chatId'), 'placeholder chat route must be excluded')
assert.ok(!paths.has('/console'), 'console redirect must be excluded')
assert.ok(!paths.has('/signin'), 'signin redirect must be excluded')
assert.ok(!paths.has('/bot/signupForm/signupForm'), 'signup form component must be excluded')
assert.ok(
  !paths.has('/docs/postgres-howtos/advanced-topics/misc/how-to-compile-postgres-on-ubuntu-22.04') &&
    paths.has('/docs/postgres-howtos/advanced-topics/misc/how-to-compile-postgres-on-ubuntu-22-04'),
  'Ubuntu how-to must use its canonical URL, not the redirect',
)
assert.ok(paths.has('/docs/monitoring') && paths.has('/blog') && paths.has('/compare'), 'canonical sections must be retained')
for (const file of fs.readdirSync(path.join(root, 'src/data/compare/pages')).filter(f => f.endsWith('.json'))) {
  const { slug } = JSON.parse(fs.readFileSync(path.join(root, 'src/data/compare/pages', file), 'utf8'))
  assert.ok(paths.has('/compare/' + slug), 'missing comparison: ' + slug)
}
assert.ok(validDate(rows.find(row => row.route === '/docs/monitoring')?.date), 'monitoring docs must have a git date')
assert.ok(rows.some(row => row.route.startsWith('/blog/') && validDate(row.date)), 'blog posts must have git dates')
const dated = rows.filter(row => row.date)
assert.ok(dated.every(row => validDate(row.date)), 'lastmod must be a real YYYY-MM-DD')
assert.ok(new Set(dated.map(row => row.date)).size > 1, 'dates must not all equal build time')
// Optional baseline proves no canonical URL disappeared besides the placeholder.
if (process.argv[2]) {
  const baseline = [...fs.readFileSync(process.argv[2], 'utf8').matchAll(/<loc>([^<]+)<\/loc>/g)]
    .map(([, url]) => decodeURIComponent(new URL(url).pathname).replace(/\/$/, '') || '/')
  assert.deepEqual([...paths].sort(), baseline.filter(route => route !== '/chats/:chatId').sort())
}
console.log(`Sitemap OK: ${rows.length} URLs, ${dated.length} real dates, ${new Set(dated.map(row => row.date)).size} distinct dates`)
