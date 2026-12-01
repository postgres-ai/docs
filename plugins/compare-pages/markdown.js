// Markdown twins of the comparison pages, served under /raw/compare/, so an
// agent can read a page as plain text. Built from the same view as the HTML.

const { VERDICT_TEXT } = require('./view')

// A table cell: one line, pipes escaped.
function cell(text) {
  return String(text ?? '').replace(/\s+/g, ' ').replace(/\|/g, '\\|').trim()
}

const refs = (nums) => (nums && nums.length ? ' ' + nums.map((n) => `[${n}]`).join('') : '')

function absolute(siteUrl, url) {
  return url.startsWith('/') ? siteUrl + url : url
}

function renderPage(view, siteUrl) {
  const abs = (url) => absolute(siteUrl, url)
  const { competitor: c, product } = view
  const out = []

  out.push(`# ${view.title}`, '')
  out.push(`> ${view.description}`, '')
  out.push(`Checked on ${view.checkedOn}. Page: ${abs(view.path)}. All comparisons: ${abs(view.indexPath)}.`, '')
  if (c.status !== 'active') out.push(`Status of ${c.name}: ${c.statusNote}${refs(c.statusSources)}`, '')
  if (view.disclosure) out.push(`Disclosure: ${view.disclosure}`, '')

  out.push('## Short answer', '', view.summary, '')

  // The same headings and section order as the HTML page.
  const gone = c.status === 'discontinued'
  const proofsTitle = view.complement
    ? `What ${product} adds to ${c.name}`
    : gone
      ? `What ${product} offers in its place`
      : `Where ${product} differs from ${c.name}`
  const fairTitle = view.complement
    ? `What ${c.name} does that ${product} does not`
    : gone
      ? `What ${c.name} was chosen for`
      : `When ${c.name} is the better choice`

  out.push(`## ${fairTitle}`, '', ...view.chooseThem.map((t) => `- ${t}`), '')

  const ourLinks = (sources) => sources.map((s) => `[${s.title}](${abs(s.url)})`).join(', ')
  out.push(`## ${proofsTitle}`, '')
  view.proofs.forEach((p, i) => {
    out.push(`${i + 1}. **${p.title}.**`)
    out.push(`   - ${product}: ${p.us} (${ourLinks(p.usSources)})`)
    out.push(`   - ${c.name}: ${p.them}${refs(p.sources)}`)
  })
  out.push('')

  if (view.figure) {
    const howLink = view.figure.href ? ` ([How it works](${abs(view.figure.href)}))` : ''
    out.push('## What you get', '', `${view.figure.caption}${howLink}`, '')
  }

  if (view.tryIt) {
    out.push(`## ${view.tryIt.title}`, '')
    const commands = (view.tryIt.terminal || []).filter((line) => line.kind === 'cmd')
    if (commands.length) out.push('```', ...commands.map((line) => line.text), '```', '')
    out.push(view.tryIt.text, '')
    for (const l of view.tryIt.links || []) out.push(`- [${l.label}](${abs(l.href)})`)
    if ((view.tryIt.links || []).length) out.push('')
  }

  out.push('## Side by side', '')
  out.push(`| | ${product} | ${cell(c.name)} |`, '|---|---|---|')
  for (const row of view.rows) {
    // "Self-hosted option: yes." when the answer is narrower than the question, else "Yes."
    const say = (v) =>
      !v ? '' : row.verdictAbout ? `${row.verdictAbout}: ${VERDICT_TEXT[v].toLowerCase()}. ` : `${VERDICT_TEXT[v]}. `
    // Avoid repeating the verdict label when the cell already states it.
    const said = (v, text) =>
      (v === 'nd' && (/^not documented/i.test(text) || /^the sources we reviewed do not/i.test(text))) ||
      (v === 'na' && /^does not apply/i.test(text))
        ? ''
        : say(v)
    const ours = say(row.usV) + row.us
    const theirs = said(row.v, row.them) + row.them + refs(row.sources)
    out.push(`| ${cell(row.label)} | ${cell(ours)} | ${cell(theirs)} |`)
  }
  out.push('')

  if (view.limits && view.limits.length) {
    out.push(`## When not to pick ${product} (our limits)`, '', ...view.limits.map((l) => `- ${l}`), '')
  }

  out.push('## Pricing', '')
  out.push('| Product | Plan | List price | Notes |', '|---|---|---|---|')
  for (const p of view.pricing.us) out.push(`| ${product} | ${cell(p.plan)} | ${cell(p.price)} | ${cell(p.notes)} |`)
  for (const p of view.pricing.them) {
    out.push(`| ${cell(c.name)} | ${cell(p.plan)} | ${cell(p.price)} | ${cell((p.notes || '') + refs(p.sources))} |`)
  }
  out.push('')
  out.push(
    `List prices on ${view.checkedOn}. The billing units differ, so this is not a total-cost comparison. ` +
      `${product} prices: ${abs(view.pricing.usUrl)}.${view.pricing.note ? ' ' + view.pricing.note : ''}`,
    ''
  )

  if (view.together) out.push('## Using both', '', view.together, '')

  out.push('## Questions', '')
  for (const f of view.faq) {
    const usRef = f.usSources && f.usSources.length ? ` (${ourLinks(f.usSources)})` : ''
    out.push(`### ${f.q}`, '', f.a + refs(f.sources) + usRef, '')
  }

  if (view.cta && view.cta.length) {
    out.push('## Next steps', '')
    for (const item of view.cta) out.push(`- [${item.label}](${abs(item.href)})`)
    out.push('')
  }

  out.push(`## Sources for ${product}`, '')
  const seen = new Set()
  for (const item of [...view.proofs, ...view.rows]) {
    for (const s of item.usSources) {
      if (seen.has(s.url)) continue
      seen.add(s.url)
      out.push(`- [${s.title}](${abs(s.url)})`)
    }
  }
  out.push('')
  out.push(`## Sources for ${c.name}`, '')
  view.sources.forEach((s, i) => out.push(`${i + 1}. [${s.title}](${s.url})`))
  out.push('')
  out.push('## How we compare', '', `${view.method} Found a mistake? [Tell us](${abs('/contact')}) and we will correct the page.`, '')

  if (view.related && view.related.length) {
    out.push('## More comparisons', '')
    for (const r of view.related) {
      out.push(`- [${r.name}](${abs(r.path)}): ${r.angle || r.description}`)
    }
    out.push(`- [All comparisons](${abs(view.indexPath)})`, '')
  }

  return out.join('\n')
}

function renderIndex(view, siteUrl) {
  const abs = (url) => absolute(siteUrl, url)
  const out = []
  const range = view.checkedOnRange
  const dateText = range && range.min !== range.max ? `${range.min} to ${range.max}` : view.checkedOn

  out.push('# PostgresAI and DBLab compared with other Postgres tools', '')
  out.push(
    `> ${view.total} side-by-side comparisons of PostgresAI and DBLab with Postgres monitoring, AI tuning, database branching and schema change tools. Every row cites the other vendor's documentation.`,
    ''
  )
  out.push(`Checked: ${dateText}. Page: ${abs(view.path)}. PostgreSQL only.`, '')

  for (const kind of view.kinds) {
    out.push(`## ${kind.label} (${kind.count})`, '', kind.intro, '')
    if (kind.matrix && kind.matrix.rows.length) {
      out.push(`### ${kind.product}: at a glance`, '')
      const headers = ['Product', ...kind.matrix.columns.map((c) => cell(c.label))]
      out.push(`| ${headers.join(' | ')} |`, `|${headers.map(() => '---').join('|')}|`)
      const fmt = (v) => cell(view.verdictShort[v] || v || '')
      out.push(`| ${cell(kind.product)} | ${kind.matrix.us.map(fmt).join(' | ')} |`)
      for (const row of kind.matrix.rows) {
        out.push(`| [${cell(row.name)}](${abs(row.path)}) | ${row.cells.map(fmt).join(' | ')} |`)
      }
      out.push('')
    }
    for (const group of kind.groups) {
      out.push(`### ${group.label}`, '')
      for (const p of group.pages) {
        out.push(`- [${p.name}](${abs(p.path)}): ${p.description} ([Markdown](${abs(`/raw${p.path}.md`)}))`)
      }
      out.push('')
    }
  }

  if (view.limits && view.limits.length) {
    out.push('## What PostgresAI and DBLab do not do', '', ...view.limits.map((l) => `- ${l}`), '')
  }

  out.push('## How we compare', '', `${view.method} Found a mistake? [Tell us](${abs('/contact')}).`, '')
  return out.join('\n')
}

module.exports = { renderPage, renderIndex }
