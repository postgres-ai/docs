// Run in the checkout before docker build: .git stays outside the image.
const { execFileSync } = require('node:child_process')
const fs = require('node:fs')
const path = require('node:path')

function sourceDates(root) {
  const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 })
  // A shallow boundary makes untouched files look modified at the boundary.
  if (git('rev-parse', '--is-shallow-repository').trim() !== 'false') {
    throw new Error('Sitemap dates require full git history (GIT_DEPTH: 0)')
  }
  const tracked = new Set(git('ls-files', '-z').split('\0'))
  const dates = {}
  let date
  for (const line of git('log', '--format=DATE:%cI', '--name-only', '--diff-filter=AM', '--no-renames', '--', 'docs', 'blog', 'src', 'plugins').split('\n')) {
    if (line.startsWith('DATE:')) date = new Date(line.slice(5)).toISOString().slice(0, 10)
    else if (line && date && tracked.has(line) && !dates[line]) dates[line] = date
  }
  return dates
}
if (require.main === module) {
  const root = path.resolve(__dirname, '..')
  fs.writeFileSync(path.join(root, '.sitemap-source-dates.json'), JSON.stringify(sourceDates(root), null, 2) + '\n')
}
module.exports = { sourceDates }
