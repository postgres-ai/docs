const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {test} = require('node:test');

const page = fs.readFileSync(path.join(__dirname, '../src/pages/auditor/index.tsx'), 'utf8');
const css = fs.readFileSync(path.join(__dirname, '../src/pages/auditor/styles.module.css'), 'utf8');
const config = require('../docusaurus.config.js');

test('auditor page sources contain zero em-dashes or en-dashes', () => {
  for (const [name, content] of [
    ['index.tsx', page],
    ['styles.module.css', css],
  ]) {
    assert.ok(!content.includes('\u2014'), `${name} contains an em-dash`);
    assert.ok(!content.includes('\u2013'), `${name} contains an en-dash`);
    assert.ok(!content.includes('&mdash;'), `${name} contains &mdash;`);
  }
});

test('auditor CSS uses uniform 4-sided borders and never thick one-sided accent stripes', () => {
  assert.doesNotMatch(css, /border-(left|right|top|bottom):\s*[2-9]px\s+solid/i);
  assert.match(css, /font-variant-ligatures:\s*none;/);
});

test('auditor page uses dedicated /img/og-auditor.png social card and omits partial harm figures', () => {
  const ogPath = path.join(__dirname, '../static/img/og-auditor.png');
  assert.ok(fs.existsSync(ogPath), 'static/img/og-auditor.png must exist');
  const png = fs.readFileSync(ogPath);
  assert.equal(png.readUInt32BE(16), 1200, 'og-auditor.png width');
  assert.equal(png.readUInt32BE(20), 630, 'og-auditor.png height');
  assert.match(page, /^const OG_IMAGE = 'https:\/\/postgres\.ai\/img\/og-auditor\.png'$/m);
  assert.match(page, /^\s*<meta property="og:image" content=\{OG_IMAGE\} \/>$/m);
  assert.match(page, /^\s*<meta property="og:image:width" content="1200" \/>$/m);
  assert.match(page, /^\s*<meta property="og:image:height" content="630" \/>$/m);
  assert.match(page, /^\s*<meta name="twitter:image" content=\{OG_IMAGE\} \/>$/m);
  assert.doesNotMatch(page, /20261123-pgaibench-og\.png/);
  const partialHarmFigures = /\b(?:12 of 13|377 of 378|1 harm)\b|92\.3\s*%/i;
  assert.match('live harms blocked (-92.3%)', partialHarmFigures);
  assert.doesNotMatch(page, partialHarmFigures);
});

test('auditor page links canonical /auditor URL, PGAIBench, closed beta status, contact@postgres.ai, and avoids dead or internal links', () => {
  assert.match(page, /https:\/\/postgres\.ai\/auditor/);
  assert.match(page, /^const PGAIBENCH_POST_URL = '\/blog\/20261123-pgaibench'$/m);
  assert.match(page, /^const PGAIBENCH_SITE_URL = 'https:\/\/pgaibench\.dev\/'$/m);
  assert.equal(page.match(/<Link [^>]*\bto=\{PGAIBENCH_POST_URL\}/g)?.length, 2, 'hero and link row must link the study');
  assert.equal(page.match(/<a [^>]*\bhref=\{PGAIBENCH_SITE_URL\}/g)?.length, 2, 'intro and link row must link pgaibench.dev');
  assert.match(page, /closed beta/i);
  assert.match(page, /invitation/i);
  assert.match(page, /mailto:contact@postgres\.ai/);
  assert.doesNotMatch(page, /sales@postgres\.ai/i);
  assert.doesNotMatch(page, /slack\.postgres\.ai/i);
  assert.doesNotMatch(page, /\b(match_failure_library|P_prod|S_impact|Track A)\b/);
});

test('Products top navbar includes PostgresAI Auditor and omits Joe', () => {
  const productsMenu = config.themeConfig.navbar.items.find((item) => item.label === 'Products');
  assert.ok(productsMenu && Array.isArray(productsMenu.items), 'Products navbar menu must exist');
  assert.ok(
    productsMenu.items.some((item) => item.to === '/auditor' && /Auditor/.test(item.label)),
    'Products navbar menu must include PostgresAI Auditor (/auditor)'
  );
  assert.ok(
    !productsMenu.items.some((item) => item.to === '/products/joe' || /\bJoe\b/i.test(item.label)),
    'Products navbar menu must not include Assistant (Joe)'
  );
});
