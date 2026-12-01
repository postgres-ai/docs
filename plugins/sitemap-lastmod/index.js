// Supplies createSitemapItems with verified per-source dates; never use build time.
const fs = require('node:fs')
const path = require('node:path')
const { sourceDates } = require('../../scripts/sitemap-source-dates')
const root = path.resolve(__dirname, '../..')
const cleanPath = (value) => decodeURIComponent(value).replace(/\/+$/, '') || '/'
const validDate = (value) => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value
const latest = (values) => values.filter(validDate).sort().at(-1)

function routeDates(routes, dates, comparePages) {
  const result = new Map()
  function walk(items) {
    for (const route of items) {
      const source = route.metadata?.sourceFilePath?.replace(/^@site\//, '').replace(/^\.\//, '')
      if (source && dates[source]) result.set(cleanPath(route.path), dates[source])
      if (route.routes) walk(route.routes)
    }
  }
  walk(routes)
  const shared = Object.keys(dates).filter(file => file.startsWith('src/components/Compare/') || ['plugins/compare-pages/view.js', 'plugins/compare-pages/index.js'].includes(file) || file === 'src/data/compare/postgresai.json')
  for (const page of comparePages) {
    result.set('/compare/' + page.slug, latest([page.checkedOn, dates[page.source], ...shared.map(file => dates[file])]))
  }
  result.set('/compare', latest(comparePages.map(page => result.get('/compare/' + page.slug))))
  return result
}

async function createSitemapItems({ routes, siteConfig, defaultCreateSitemapItems }, options = {}) {
  const siteRoot = options.root || root
  const readGitDates = options.readGitDates || sourceDates
  const file = path.join(siteRoot, '.sitemap-source-dates.json')
  let dates = {}
  if (fs.existsSync(file)) dates = JSON.parse(fs.readFileSync(file, 'utf8'))
  else {
    try { dates = readGitDates(siteRoot) }
    catch (error) { console.warn('Sitemap: git dates unavailable; omitting unknown lastmod:', error.message) }
  }
  const directory = path.join(siteRoot, 'src/data/compare/pages')
  const pages = fs.readdirSync(directory).filter(name => name.endsWith('.json')).map(name => ({
    ...JSON.parse(fs.readFileSync(path.join(directory, name), 'utf8')),
    source: 'src/data/compare/pages/' + name,
  }))
  const byRoute = routeDates(routes, dates, pages)
  // Suppress the plugin's git/development-date fallback: only our verified sources count.
  function withoutFallback(items) {
    return items.map(route => ({ ...route, metadata: { ...route.metadata, lastUpdatedAt: null },
      ...(route.routes ? { routes: withoutFallback(route.routes) } : {}) }))
  }
  const items = await defaultCreateSitemapItems({ routes: withoutFallback(routes), siteConfig })
  const base = siteConfig.baseUrl.replace(/\/$/, '')
  return items.filter(item => cleanPath(new URL(item.url).pathname) !== base + '/chats/:chatId').map(item => {
    const route = cleanPath(new URL(item.url).pathname)
    const lastmod = byRoute.get(route) || byRoute.get(cleanPath(route.slice(base.length)))
    return { ...item, lastmod: validDate(lastmod) ? lastmod : null }
  })
}
module.exports = { createSitemapItems, routeDates, validDate }
