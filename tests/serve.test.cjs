const assert = require('node:assert/strict')
const { test } = require('node:test')
const fs = require('node:fs/promises')
const os = require('node:os')
const path = require('node:path')
const { createServer, getRedirects, getListenOptions } = require('../scripts/serve')

const expected = {
  '/tools': '/tools/explain',
  '/blog/joe-0.5': '/blog/joe-0-5',
  '/blog/joe-0.6': '/blog/joe-0-6',
  '/blog/joe-0.7': '/blog/joe-0-7',
  '/blog/dblab-0.2': '/blog/dblab-0-2',
  '/blog/dblab-0.3': '/blog/dblab-0-3',
  '/blog/dblab-2.0': '/blog/dblab-2-0-beta',
  '/blog/dle-2.0-release': '/blog/dle-2-0-release',
}

test('configured recovery redirects and listen options', () => {
  const redirects = getRedirects()
  for (const [from, to] of Object.entries(expected)) assert.equal(redirects.get(from), to)
  assert.deepEqual(getListenOptions([], {}), { port: 3000, host: '0.0.0.0' })
  assert.equal(getListenOptions([], { PORT: '4321' }).port, 4321)
  assert.deepEqual(getListenOptions(['--port', '1234', '--host', '127.0.0.1'], { PORT: '4321' }),
    { port: 1234, host: '127.0.0.1' })
  assert.equal(getListenOptions(['--port=1234'], {}).port, 1234)
  assert.throws(() => getListenOptions(['--port', 'nope'], {}), /Invalid port/)
  assert.equal(getRedirects({ plugins: [['@docusaurus/plugin-client-redirects', {
    redirects: [{ from: ['/a', '/b/'], to: '/target' }],
  }]] }).get('/b'), '/target')
})

test('HTTP redirects precede static lookup; normal pages, raw files and custom 404 still work', async () => {
  const buildDir = await fs.mkdtemp(path.join(os.tmpdir(), 'docs-serve-'))
  const server = createServer({ buildDir })
  try {
    await fs.mkdir(path.join(buildDir, 'pricing'))
    await fs.mkdir(path.join(buildDir, 'raw'))
    const files = {
      'index.html': '<h1>Home</h1>',
      'pricing/index.html': '<h1>Pricing</h1>',
      '404.html': '<h1>Custom missing page</h1>',
      'raw/example.md': '# Raw Markdown',
      'llms.txt': '# LLM index',
      'sitemap.xml': '<urlset></urlset>',
    }
    for (const [file, content] of Object.entries(files)) await fs.writeFile(path.join(buildDir, file), content)
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
    const origin = `http://127.0.0.1:${server.address().port}`
    for (const [from, to] of getRedirects()) {
      for (const slash of ['', '/']) {
        for (const query of ['', '?utm_source=test&value=a%2Fb+z&value=2']) {
          for (const method of ['GET', 'HEAD']) {
            const response = await fetch(origin + from + slash + query, { redirect: 'manual', method })
            assert.equal(response.status, 301, `${method} ${from}${slash}${query}`)
            assert.equal(response.headers.get('location'), to + query)
            await response.text()
          }
        }
      }
    }
    for (const [url, file] of Object.entries({ '/': 'index.html', '/pricing': 'pricing/index.html',
      '/raw/example.md': 'raw/example.md', '/llms.txt': 'llms.txt', '/sitemap.xml': 'sitemap.xml' })) {
      const response = await fetch(origin + url)
      assert.equal(response.status, 200, url)
      assert.equal(await response.text(), files[file])
    }
    for (const url of ['/missing', '/missing.5', '/tools/not-a-redirect']) {
      const response = await fetch(origin + url)
      assert.equal(response.status, 404, url)
      assert.equal(await response.text(), files['404.html'])
    }
  } finally {
    server.closeAllConnections()
    await new Promise((resolve) => server.close(resolve))
    await fs.rm(buildDir, { recursive: true, force: true })
  }
})
