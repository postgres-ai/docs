const assert = require('node:assert/strict')
const fs = require('node:fs')
const { test } = require('node:test')

const pricing = fs.readFileSync('src/pages/pricing/index.tsx', 'utf8')
const supabase = fs.readFileSync('src/pages/supabase/index.tsx', 'utf8')
const css = fs.readFileSync('src/pages/pricing/styles.module.css', 'utf8')

test('pricing uses the approved Outtake quote verbatim between logos and FAQ', () => {
  const quote = (source) => source.match(/&ldquo;PostgresAI gave[\s\S]*?forecasts\.&rdquo;/)[0].replace(/\s+/g, ' ')
  assert.equal(quote(pricing), quote(supabase))
  for (const text of ['Jiahui J.', 'Head of Platform Engineering at Outtake', "useBaseUrl('/img/customers/outtake.svg')", 'WebkitMaskImage', 'maskImage']) {
    assert.ok(pricing.includes(text), text)
  }
  const start = pricing.indexOf('<figure className={styles.partnerQuoteCard}>')
  assert.ok(start > pricing.indexOf('Trusted by thousands of engineers'))
  assert.ok(start < pricing.indexOf('{/* FAQ Section */}'))
  assert.ok(!pricing.slice(start, pricing.indexOf('</figure>', start)).includes('—'))
})

test('quote has uniform neutral border, theme-aware ink and wrapping attribution', () => {
  const card = css.match(/\.partnerQuoteCard \{([^}]+)\}/)[1]
  assert.match(card, /border: 1px solid var\(--ifm-color-emphasis-200\)/)
  const quoteStyles = css.slice(css.indexOf('/* Supabase engineering quote'), css.indexOf('/* FAQ Section */'))
  assert.doesNotMatch(quoteStyles, /border-(left|right|top|bottom):/)
  assert.match(quoteStyles, /color: var\(--ifm-font-color-base\)/)
  assert.match(quoteStyles, /background: var\(--ifm-font-color-base\)/)
  assert.match(quoteStyles, /flex-wrap: wrap/)
  assert.match(quoteStyles, /border: 0;/)
})
