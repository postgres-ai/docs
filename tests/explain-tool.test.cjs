const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('bun:test');

const {
  stripPsqlWrapper,
  detectPlan,
  formatDetectionLabel,
} = require('../src/components/PgPrismExplainTool/planDetect.ts');
const {
  parseTableContext,
  formatCompactTableSummary,
  normalizeTableKey,
} = require('../src/components/PgPrismExplainTool/tableContextParser.ts');
const {
  buildAgenticPlanPrompt,
  buildExternalLlmLaunch,
  resolveCopyOutcome,
  MAX_URL_PROMPT_LENGTH,
} = require('../src/components/PgPrismExplainTool/agentPrompt.ts');
const {
  EXPLAIN_SAMPLES,
  findSampleById,
} = require('../src/components/PgPrismExplainTool/samples.ts');
const {
  applyCustomPlanChange,
} = require('../src/components/PgPrismExplainTool/stateHelpers.ts');

test('stripPsqlWrapper removes BOM, QUERY PLAN framing, row footer, and + continuations', () => {
  const wrappedText = [
    '\uFEFF',
    '                                QUERY PLAN',
    '--------------------------------------------------------------------------',
    ' Seq Scan on orders  (cost=0.00..10.00 rows=100 width=8) (actual time=0.01..0.05 rows=100 loops=1)',
    '   Buffers: shared hit=4',
    ' Planning Time: 0.120 ms',
    ' Execution Time: 0.080 ms',
    '(4 rows)',
    '',
  ].join('\n');

  const stripped = stripPsqlWrapper(wrappedText);
  assert.ok(stripped.startsWith('Seq Scan on orders'));
  assert.ok(!stripped.includes('QUERY PLAN'));
  assert.ok(!stripped.includes('(4 rows)'));

  const wrappedJson = [
    '        QUERY PLAN',
    '--------------------------',
    ' [                       +',
    '   {                     +',
    '     "Plan": {           +',
    '       "Node Type": "Result",+',
    '       "Actual Total Time": 0.01',
    '     }                   +',
    '   }                     +',
    ' ]',
    '(1 row)',
  ].join('\n');

  const det = detectPlan(wrappedJson);
  assert.equal(det.kind, 'analyze_json');
  assert.equal(formatDetectionLabel(det), 'ANALYZE JSON');
});

test('detectPlan classifies JSON, text, estimate, empty, and invalid JSON with line number', () => {
  assert.equal(detectPlan('   ').kind, 'empty');
  assert.equal(detectPlan('[{"Plan":{"Node Type":"Seq Scan"}}]').kind, 'estimate_json');
  assert.equal(
    detectPlan('[{"Plan":{"Node Type":"Seq Scan","Actual Rows":10}}]').kind,
    'analyze_json',
  );
  assert.equal(
    detectPlan('Seq Scan on t (cost=0.00..1.00 rows=1 width=4) (actual time=0.01..0.02 rows=1 loops=1)').kind,
    'analyze_text',
  );
  assert.equal(detectPlan('Seq Scan on t (cost=0.00..1.00 rows=1 width=4)').kind, 'estimate_text');

  const missingPlan = detectPlan('{"hello": "world"}');
  assert.equal(missingPlan.kind, 'invalid_json');
  assert.match(missingPlan.error, /missing "Plan" key/);

  const badSyntax = detectPlan('[\n  {\n    "Plan": {\n      bad\n    }\n  }\n]');
  assert.equal(badSyntax.kind, 'invalid_json');
  assert.match(badSyntax.error, /Invalid JSON/);
});

test('applyCustomPlanChange clears sample SQL, PG version, and table schema when pasting a custom plan', () => {
  const sample = EXPLAIN_SAMPLES[0];
  const initial = {
    activeSampleId: sample.id,
    rawPlan: sample.plan,
    sqlText: sample.sql,
    pgVersion: sample.pgVersion,
    tableContextRaw: sample.tableContext,
  };

  const customPlan = 'Seq Scan on my_custom_tbl  (cost=0.00..1.00 rows=1 width=4) (actual time=0.01..0.02 rows=1 loops=1)';
  const replaced = applyCustomPlanChange(initial, customPlan);
  assert.equal(replaced.activeSampleId, null);
  assert.equal(replaced.rawPlan, customPlan);
  assert.equal(replaced.sqlText, '');
  assert.equal(replaced.pgVersion, '');
  assert.equal(replaced.tableContextRaw, '');

  // Subsequent edits to custom plan preserve user-supplied custom SQL and schema.
  const withUserContext = {
    ...replaced,
    sqlText: 'select * from my_custom_tbl;',
    pgVersion: '17.4',
    tableContextRaw: 'relname | reltuples\nmy_custom_tbl | 42',
  };
  const edited = applyCustomPlanChange(withUserContext, customPlan + '\nExecution Time: 0.05 ms');
  assert.equal(edited.sqlText, 'select * from my_custom_tbl;');
  assert.equal(edited.pgVersion, '17.4');
  assert.equal(edited.tableContextRaw, 'relname | reltuples\nmy_custom_tbl | 42');
});

test('parseTableContext merges \\d+ + pg_class, ignores Referenced by FK lines, preserves quoted case, and strips terminal noise', () => {
  const raw = `Table "public.tenants"
 Column | Type | Nullable
--------+------+----------
 id     | bigint | not null
Referenced by:
    TABLE "events" CONSTRAINT "events_tenant_id_fkey" FOREIGN KEY (tenant_id) REFERENCES tenants(id)
Access method: heap
postgres=#
Time: 1.245 ms

Table "public.UserEvents"
 Column | Type | Nullable
--------+------+----------
 id     | bigint | not null

Table "public.userevents"
 Column | Type | Nullable
--------+------+----------
 id     | bigint | not null

relname | reltuples | relpages | pg_size_pretty
--------+-----------+----------+---------------
public.tenants | 20000 | 149 | 1192 kB`;

  const tables = parseTableContext(raw);
  const names = tables.map((t) => t.name);
  assert.ok(names.includes('public.tenants'));
  assert.ok(!names.includes('events'), 'Referenced by TABLE line must not spawn a bogus table entry');
  assert.ok(names.includes('public."UserEvents"'), 'Mixed-case identifier preserves quotes');
  assert.ok(names.includes('public.userevents'), 'Lowercase identifier stays distinct from mixed-case');
  assert.notEqual(normalizeTableKey('public."UserEvents"'), normalizeTableKey('public.userevents'));

  const tenants = tables.find((t) => t.name === 'public.tenants');
  assert.equal(tenants.reltuples, 20000);
  assert.equal(tenants.relpages, 149);
  assert.equal(tenants.size, '1192 kB');
  assert.ok(!tenants.definition.includes('postgres=#'));
  assert.ok(!tenants.definition.includes('Time: 1.245 ms'));
  assert.match(formatCompactTableSummary(tenants), /20K rows/);
});

test('all 3 genuine PG 18.7 samples parse through vendored pgprism and trigger expected diagnostics', async () => {
  const pgprism = await import('../src/vendor/pgprism/pgprism.mjs');
  assert.equal(EXPLAIN_SAMPLES.length, 3);

  for (const sample of EXPLAIN_SAMPLES) {
    assert.equal(findSampleById(sample.id)?.id, sample.id);
    const detection = detectPlan(sample.plan);
    assert.ok(
      detection.kind === 'analyze_json' || detection.kind === 'analyze_text',
      `${sample.id} should be an ANALYZE plan`,
    );

    const analysis = pgprism.analyzePlan(detection.cleaned);
    const codes = new Set(analysis.diagnostics.map((d) => d.code));
    for (const expectedCode of sample.expectedDiagnostics) {
      assert.ok(
        codes.has(expectedCode),
        `Sample "${sample.id}" expected diagnostic "${expectedCode}", got [${[...codes].join(', ')}]`,
      );
    }

    const tables = parseTableContext(sample.tableContext);
    assert.equal(tables.length, 2, `Sample "${sample.id}" should parse exactly 2 tables`);
    assert.ok(tables.every((t) => t.name.startsWith('public.')), `Sample "${sample.id}" tables should keep public. prefix`);

    const prompt = buildAgenticPlanPrompt({
      query: sample.sql,
      pgVersion: sample.pgVersion,
      tables,
      plan: detection.cleaned,
      formatPlan: pgprism.formatForLLM,
    });
    assert.ok(prompt.includes('## SQL query'));
    assert.ok(prompt.includes('## Tables & scale'));
    assert.ok(prompt.includes('## Instructions for coding agent'));
    assert.ok(prompt.includes('EXPLAIN (ANALYZE, BUFFERS)'));
    assert.ok(prompt.includes('npx pgai skills'));
    assert.ok(prompt.includes('npx pgai dblab clone create'));
    assert.ok(prompt.includes('npx pgai joe explain'));
    assert.ok(prompt.includes('CREATE INDEX CONCURRENTLY'));
  }
});

test('buildExternalLlmLaunch and resolveCopyOutcome handle URL fallback and denied clipboard honestly', () => {
  const shortPrompt = 'Analyze this small PostgreSQL EXPLAIN plan.';
  const claudeShort = buildExternalLlmLaunch('claude', shortPrompt);
  assert.equal(claudeShort.usedClipboardFallback, false);
  assert.ok(claudeShort.url.startsWith('https://claude.ai/new?q='));

  const gptShort = buildExternalLlmLaunch('chatgpt', shortPrompt);
  assert.equal(gptShort.usedClipboardFallback, false);
  assert.ok(gptShort.url.startsWith('https://chatgpt.com/?q='));

  const hugePrompt = 'x'.repeat(MAX_URL_PROMPT_LENGTH + 500);
  const claudeHuge = buildExternalLlmLaunch('claude', hugePrompt);
  assert.equal(claudeHuge.usedClipboardFallback, true);
  assert.equal(claudeHuge.url, 'https://claude.ai/new');

  const gptHuge = buildExternalLlmLaunch('chatgpt', hugePrompt);
  assert.equal(gptHuge.usedClipboardFallback, true);
  assert.equal(gptHuge.url, 'https://chatgpt.com/');

  const okOutcome = resolveCopyOutcome(true, 'Full prompt copied.', 'Clipboard blocked.');
  assert.equal(okOutcome.copied, true);
  assert.equal(okOutcome.needsManualCopy, false);
  assert.equal(okOutcome.message, 'Full prompt copied.');

  const deniedOutcome = resolveCopyOutcome(false, 'Full prompt copied.', 'Clipboard blocked.');
  assert.equal(deniedOutcome.copied, false);
  assert.equal(deniedOutcome.needsManualCopy, true);
  assert.equal(deniedOutcome.message, 'Clipboard blocked.');
  assert.ok(!deniedOutcome.message.includes('Full prompt copied'));
});

test('raw markdown twin and UI copy follow accuracy, safety, voice, and border guardrails', () => {
  const root = path.resolve(__dirname, '..');
  const rawMd = fs.readFileSync(path.join(root, 'static/raw/tools/explain.md'), 'utf8');
  assert.ok(rawMd.includes('npx pgai@latest plan analyze plan.json --llm'));
  assert.ok(rawMd.includes('npx pgai@latest mcp install'));
  assert.ok(rawMd.includes('analyze_explain_plan'));
  assert.ok(rawMd.includes('npx pgai skills'));
  assert.ok(rawMd.includes('side-effect-free'));
  assert.ok(rawMd.includes('Sample `--llm` output'));

  const all12Codes = [
    'row-misestimate',
    'disk-spill',
    'lossy-bitmap',
    'filter-discard',
    'heap-fetches',
    'shared-reads',
    'worker-shortfall',
    'memoize-pressure',
    'high-loops',
    'no-buffers',
    'jit-overhead',
    'disabled-node',
  ];
  for (const code of all12Codes) {
    assert.ok(rawMd.includes(`\`${code}\``), `static/raw/tools/explain.md missing ${code}`);
  }

  // Zero em-dashes across raw markdown and new page/component files
  const filesToCheckForEmDash = [
    'static/raw/tools/explain.md',
    'src/pages/tools/explain.tsx',
    'src/components/PgPrismExplainTool/index.tsx',
    'src/components/PgPrismExplainTool/AgentHandoffBar.tsx',
    'src/components/PgPrismExplainTool/CliMcpPanel.tsx',
    'src/components/PgPrismExplainTool/samples.ts',
    'src/components/PgPrismExplainTool/agentPrompt.ts',
  ];
  for (const rel of filesToCheckForEmDash) {
    const content = fs.readFileSync(path.join(root, rel), 'utf8');
    assert.ok(!content.includes('\u2014'), `Em-dash found in ${rel}`);
  }

  // No ASCII "--" surrogates in AgentHandoffBar toast copy
  const handoffSrc = fs.readFileSync(
    path.join(root, 'src/components/PgPrismExplainTool/AgentHandoffBar.tsx'),
    'utf8',
  );
  assert.ok(!handoffSrc.includes(' -- '), 'No ASCII -- dash surrogates in AgentHandoffBar toasts');

  // Zero thick one-sided colorful accent borders in our CSS
  const cssFiles = [
    'src/pages/tools/explain.module.css',
    'src/components/PgPrismExplainTool/styles.module.css',
  ];
  for (const rel of cssFiles) {
    const css = fs.readFileSync(path.join(root, rel), 'utf8');
    assert.ok(
      !/border-(?:left|right|top|bottom):\s*[2-9]px\s+solid/i.test(css),
      `Thick one-sided accent border found in ${rel}`,
    );
  }
});
