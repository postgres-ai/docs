const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {test} = require('node:test');

const page = fs.readFileSync(path.join(__dirname, '../src/pages/products/monitoring/index.tsx'), 'utf8');
const css = fs.readFileSync(path.join(__dirname, '../src/pages/products/monitoring/styles.module.css'), 'utf8');
const example = fs.readFileSync(path.join(__dirname, '../src/pages/products/monitoring/_example.ts'), 'utf8');

// pgai-mon parse_matchers reads a JSON list of [label, op, value] lists. Any other form makes mon sql exit 1.
const TRIPLE = String.raw`\[\s*'[a-z_]+',\s*'(?:=|!=|=~|!~)',\s*'[^'\n]*'\s*\]`;
const CALL = new RegExp(String.raw`^\s*'([a-z_]+)',\s*\[\s*(?:${TRIPLE}(?:\s*,\s*${TRIPLE})*\s*)?\]\s*,`);

test('every pgai_samples matcher is [] or a list of [label, op, value]', () => {
  const calls = page.split('pgai_samples(').slice(1);
  assert.ok(calls.length > 0);
  const metrics = calls.map((rest) => {
    const m = rest.match(CALL);
    assert.ok(m, rest.slice(0, 160));
    return [m[1], m[0]];
  });
  // The wait_events metric also counts sessions with no database as datname 'server_process' (mon/metrics.yml).
  const waits = metrics.filter(([name]) => name === 'pgwatch_wait_events_total');
  assert.equal(waits.length, 2);
  for (const [, call] of waits) assert.match(call, /\['datname', '!=', 'server_process'\]/, call);
});

// /pricing limits the 14-day trial to the first plan. "14-day retention" is not a trial.
test('every 14-day trial mention says "on your first plan"', () => {
  const text = page.replace(/\s+/g, ' ');
  const trials = text.match(/14-day (free )?trial/g) ?? [];
  const firstPlan = text.match(/14-day (free )?trial on your first plan/g) ?? [];
  assert.ok(trials.length > 0);
  assert.equal(firstPlan.length, trials.length);
});

// Starter ($16), Growth ($128), and Scale ($512) all include a 14-day free trial with no card required.
test('trial copy requires no card across Starter, Growth, and Scale', () => {
  const text = page.replace(/\s+/g, ' ');
  assert.doesNotMatch(text, /\bwith card\b/i);
  assert.doesNotMatch(text, /no card required on Starter[^.]*Growth[^.]*\)/i);
  assert.match(text, /no card required across Starter \(\$16\/cluster\/mo\), Growth \(\$128\/cluster\/mo\), and Scale \(\$512\/cluster\/mo\)/);
  assert.match(text, /Starter \(\$16\/cluster\/mo[^)]*\), Growth \(\$128\/cluster\/mo[^)]*\), and Scale \(\$512\/cluster\/mo[^)]*\) all include a 14-day free trial on your first plan, with no card required/);
});

// House voice rule: zero em-dashes across monitoring page sources.
test('monitoring page sources contain zero em-dashes', () => {
  for (const [name, content] of [
    ['index.tsx', page],
    ['_example.ts', example],
    ['styles.module.css', css],
  ]) {
    assert.ok(!content.includes('\u2014'), `${name} contains an em-dash`);
    assert.ok(!content.includes('&mdash;'), `${name} contains &mdash;`);
  }
});

// JetBrains Mono draws '!=' as one '≠' glyph by default. A reader who types a command from the screen must see '!='.
test('terminal text turns off font ligatures', () => {
  const term = css.match(/^\.page \.term \{[^}]*\}/m);
  assert.ok(term);
  assert.match(term[0], /font-variant-ligatures: none;/);
});

test('CSS uses defined --mon-rule token and removes leftover mobile .warn padding-left', () => {
  assert.ok(!css.includes('--mon-line'), 'styles.module.css references undefined --mon-line');
  assert.match(css, /\.warn\s*\{[^}]*border-top:\s*1px solid var\(--mon-rule\);/);
  const mobileBlock = css.slice(css.indexOf('@media (max-width: 860px)'));
  const mobileWarn = mobileBlock.match(/\.warn\s*\{[^}]*\}/);
  assert.ok(mobileWarn, 'expected mobile .warn rule');
  assert.doesNotMatch(mobileWarn[0], /padding-left/);
});

test('blocker transaction age aligns with the 14:32 -> 14:36 incident ramp', () => {
  const match = example.match(/export const BLOCKER:\s*\[string,\s*number\]\s*=\s*\['[^']+',\s*(\d+)\]/);
  assert.ok(match, 'BLOCKER constant missing in _example.ts');
  const txMs = Number(match[1]);
  assert.ok(txMs >= 240000, `expected blocker tx_ms >= 240000 ms for 14:32->14:36 ramp, got ${txMs}`);
  assert.doesNotMatch(page, /\b94 seconds\b/);
  assert.match(page, /BLOCKER_DURATION/);
});

test('Launch Week 2 links, public beta copy, anchors, and coding agents are present', () => {
  assert.match(page, /public beta/i);
  assert.match(page, /id="checkups"/);
  assert.match(page, /collectAnchor\('checkups'\)/);
  assert.match(page, /collectAnchor\('investigating-a-spike'\)/);
  assert.match(page, /Antigravity, Claude Code, Codex, Cursor, OpenCode, or any agent that runs commands\./);
  assert.match(page, /W001/);
  assert.match(page, /pg_ash 2\.0/);
  assert.match(page, /checked December 2026/);
  assert.doesNotMatch(page, /checked November 2026/);

  for (const route of [
    '/supabase',
    '/clickhouse',
    '/tools/explain',
    '/sql-reference',
    '/cliffs-and-walls',
    '/blog/20261209-cliffs-and-walls',
    '/blog/20261210-continuous-health-control',
    '/blog/20261207-pg-ash-2-0',
    '/blog/20261208-monitoring-v4',
  ]) {
    assert.ok(page.includes(route), `missing expected route reference: ${route}`);
  }
});
