const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { execFileSync } = require('node:child_process')
const { sourceDates } = require('../scripts/sitemap-source-dates')
const { routeDates, createSitemapItems, validDate } = require('../plugins/sitemap-lastmod')

test('git dates remain per-file through unrelated commits and renames; shallow clones are rejected', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'sitemap-history-'))
  const clone = root + '-shallow'
  const git = (...args) => execFileSync('git', args, { cwd: root, stdio: 'pipe' })
  const commit = (date, authorDate = date) => execFileSync('git', ['commit', '-m', 'fixture'], { cwd: root, stdio: 'pipe', env: { ...process.env, GIT_AUTHOR_DATE: authorDate, GIT_COMMITTER_DATE: date } })
  try {
    git('init'); git('config', 'user.name', 'Test'); git('config', 'user.email', 'test@example.invalid')
    fs.mkdirSync(path.join(root, 'docs'))
    fs.writeFileSync(path.join(root, 'docs/a.md'), 'A'); git('add', '.'); commit('2024-01-02T01:00:00Z')
    fs.writeFileSync(path.join(root, 'docs/b.md'), 'B'); git('add', '.'); commit('2024-02-03T01:00:00Z')
    assert.deepEqual(sourceDates(root), { 'docs/b.md': '2024-02-03', 'docs/a.md': '2024-01-02' })
    fs.writeFileSync(path.join(root, 'docs/a.md'), 'A updated'); git('add', '.'); commit('2024-02-20T01:00:00Z', '2023-12-01T00:00:00Z')
    assert.deepEqual(sourceDates(root), { 'docs/a.md': '2024-02-20', 'docs/b.md': '2024-02-03' })
    git('mv', 'docs/b.md', 'docs/c.md'); commit('2024-03-04T01:00:00Z')
    assert.deepEqual(sourceDates(root), { 'docs/c.md': '2024-03-04', 'docs/a.md': '2024-02-20' })
    git('clone', '--depth=1', 'file://' + root, clone)
    assert.throws(() => sourceDates(clone), /full git history/)
  } finally { fs.rmSync(root, { recursive: true, force: true }); fs.rmSync(clone, { recursive: true, force: true }) }
})

test('route metadata preserves slugs and checked/git dates account for shared comparison content', () => {
  const dates = { 'docs/a.md': '2024-01-02', 'blog/b.md': '2024-02-03', 'src/data/compare/pages/a.json': '2024-03-04', 'src/data/compare/postgresai.json': '2024-04-05' }
  const routes = [{ path: '/docs', routes: [{ path: '/docs/custom-slug/', metadata: { sourceFilePath: '@site/docs/a.md' } }] }, { path: '/blog/a-slug', metadata: { sourceFilePath: 'blog/b.md' } }]
  const pages = [{ slug: 'a', checkedOn: '2024-03-01', source: 'src/data/compare/pages/a.json' }, { slug: 'b', checkedOn: '2024-05-06', source: 'src/data/compare/pages/b.json' }]
  const map = routeDates(routes, dates, pages)
  assert.equal(map.get('/docs/custom-slug'), '2024-01-02')
  assert.equal(map.get('/blog/a-slug'), '2024-02-03')
  assert.equal(map.get('/compare/a'), '2024-04-05')
  assert.equal(map.get('/compare/b'), '2024-05-06')
  assert.equal(map.get('/compare'), '2024-05-06')
  assert.equal(map.get('/unknown'), undefined)
  assert.equal(validDate('2024-02-31'), false)
})

test('sitemap uses JSON map and git fallback exactly; unknown dates are omitted without git', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'sitemap-input-'))
  const directory = path.join(root, 'src/data/compare/pages')
  fs.mkdirSync(directory, { recursive: true })
  fs.writeFileSync(path.join(directory, 'example.json'), JSON.stringify({ slug: 'example', checkedOn: '2024-01-01' }))
  const dates = { 'docs/a.md': '2024-02-03', 'blog/b.md': '2024-03-04' }
  const mapFile = path.join(root, '.sitemap-source-dates.json')
  const urls = ['/unknown', '/chats/:chatId', '/chats/%3AchatId', '/chats/%3achatId', '/chats/550e8400-e29b-41d4-a716-446655440000', '/docs/custom-slug', '/blog/example', '/compare/example']
  const args = {
    siteConfig: { baseUrl: '/', url: 'https://postgres.ai' },
    routes: urls.map(route => ({ path: route, metadata: {
      lastUpdatedAt: Date.now(),
      sourceFilePath: route === '/docs/custom-slug' ? 'docs/a.md' : route === '/blog/example' ? 'blog/b.md' : undefined,
    } })),
    defaultCreateSitemapItems: async ({ routes }) => {
      assert.ok(routes.every(route => route.metadata.lastUpdatedAt === null))
      return urls.map(url => ({ url: 'https://postgres.ai' + url, lastmod: '2099-01-01' }))
    },
  }
  const expected = [null, null, '2024-02-03', '2024-03-04', '2024-01-01']
  try {
    fs.writeFileSync(mapFile, JSON.stringify(dates))
    const jsonItems = await createSitemapItems(args, { root, readGitDates: () => { throw new Error('JSON must avoid git') } })
    assert.deepEqual(jsonItems.map(item => new URL(item.url).pathname), urls.filter(url => !decodeURIComponent(url).endsWith('/:chatId')))
    assert.deepEqual(jsonItems.map(item => item.lastmod), expected)
    fs.unlinkSync(mapFile)
    let gitCalls = 0
    const gitItems = await createSitemapItems(args, { root, readGitDates: () => { gitCalls++; return dates } })
    assert.equal(gitCalls, 1)
    assert.deepEqual(gitItems.map(item => item.lastmod), expected)
    const noGit = await createSitemapItems(args, { root, readGitDates: () => { throw new Error('git unavailable') } })
    assert.deepEqual(noGit.map(item => item.lastmod), [null, null, null, null, '2024-01-01'])
  } finally { fs.rmSync(root, { recursive: true, force: true }) }
})
