const http = require('node:http')
const path = require('node:path')
const { parseArgs } = require('node:util')
const serveHandler = require('serve-handler')
const config = require('../docusaurus.config.js')

const normalizePath = (pathname) => pathname.replace(/\/$/, '') || '/'

function getRedirects(siteConfig = config) {
  const plugin = siteConfig.plugins.find(
    (entry) => Array.isArray(entry) && entry[0] === '@docusaurus/plugin-client-redirects',
  )
  return new Map(plugin[1].redirects.flatMap(({ from, to }) =>
    (Array.isArray(from) ? from : [from]).map((source) => [normalizePath(source), to]),
  ))
}

function createServer({ buildDir = path.resolve(__dirname, '../build'), siteConfig = config } = {}) {
  const redirects = getRedirects(siteConfig)
  const baseUrl = siteConfig.baseUrl || '/'
  return http.createServer(async (req, res) => {
    // Split rather than re-encode so query strings survive byte-for-byte.
    const queryAt = req.url.indexOf('?')
    const pathname = queryAt === -1 ? req.url : req.url.slice(0, queryAt)
    const query = queryAt === -1 ? '' : req.url.slice(queryAt)
    if (!pathname.startsWith(baseUrl)) {
      res.writeHead(302, { Location: baseUrl + query })
      res.end()
      return
    }
    const localPath = '/' + pathname.slice(baseUrl.length)
    let decodedPath
    try {
      decodedPath = decodeURI(localPath)
    } catch {
      res.writeHead(400)
      res.end('Bad request')
      return
    }
    const target = redirects.get(normalizePath(decodedPath))
    if (target) {
      res.writeHead(301, { Location: baseUrl + target.slice(1) + query })
      res.end()
      return
    }
    req.url = localPath + query
    try {
      await serveHandler(req, res, {
        public: buildDir,
        cleanUrls: true,
        trailingSlash: siteConfig.trailingSlash,
        directoryListing: false,
      })
    } catch (error) {
      console.error(error)
      if (!res.headersSent) res.writeHead(500)
      res.end()
    }
  })
}

function getListenOptions(args = process.argv.slice(2), env = process.env) {
  const { values } = parseArgs({ args, options: {
    port: { type: 'string' },
    host: { type: 'string' },
  } })
  const port = Number(values.port ?? env.PORT ?? 3000)
  if (!Number.isInteger(port) || port < 0 || port > 65535) throw new Error('Invalid port')
  return { port, host: values.host ?? env.HOST ?? '0.0.0.0' }
}

if (require.main === module) {
  const options = getListenOptions()
  createServer().listen(options, () => {
    console.log(`Serving build/ at http://${options.host}:${options.port}`)
  })
}

module.exports = { createServer, getRedirects, getListenOptions }
