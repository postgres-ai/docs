const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('bun:test');

const ROOT = path.resolve(__dirname, '..');

function readRel(rel) {
  return fs.readFileSync(path.join(ROOT, rel), 'utf8');
}

const STATS_FILES = [
  'static/data/postgresai-stats.json',
  'static/raw/stats.md',
  'src/pages/stats/index.tsx',
  'src/pages/stats/styles.module.css',
];

test('postgresai-stats.json has all 5 published datasets and enforces P0 precision invariants', () => {
  const data = JSON.parse(readRel('static/data/postgresai-stats.json'));

  assert.equal(data.canonicalUrl, 'https://postgres.ai/stats');
  assert.equal(data.jsonUrl, 'https://postgres.ai/data/postgresai-stats.json');
  assert.equal(data.markdownUrl, 'https://postgres.ai/raw/stats.md');
  assert.equal(data.highlights.length, 4);
  assert.ok(data.citation.bibtex.includes('@misc{postgresai_stats_2026'));

  // Highlight 1 must clearly say Estimated on 6.64 EiB; Highlight 4 must qualify AAA replay scope
  assert.match(data.highlights[0].label, /Estimated/i);
  assert.match(data.highlights[3].note, /retrospective, in-sample replay/i);
  assert.match(data.highlights[3].note, /safe or unclassified/i);

  const ds = data.datasets;
  assert.equal(ds.dblabBranching.headline.estimatedCumulativeVirtualData, '6.64 EiB');
  assert.equal(ds.dblabBranching.headline.clonesAndResets, '>496k');
  assert.equal(ds.dblabBranching.headline.runRate2026, undefined);
  assert.equal(
    ds.dblabBranching.disclosure,
    'Based on PostgresAI Console and DBLab telemetry; air-gapped deployments are excluded.',
  );
  assert.deepEqual(
    ds.dblabBranching.cumulativeCurve.map((r) => [r.year, r.estimatedCumulativeVirtualData]),
    [
      ['2020', '0.2 PiB'],
      ['2021', '50 PiB'],
      ['2022', '0.38 EiB'],
      ['2023', '1.18 EiB'],
      ['2024', '2.60 EiB'],
      ['2025', '4.21 EiB'],
      ['2026*', '6.64 EiB'],
    ],
  );

  // pg_ash restart caveat
  assert.equal(ds.pgAshOverhead.metrics.length, 6);
  assert.match(ds.pgAshOverhead.installNote, /cron\.log_run = off.*restart/i);

  // REPACK toolsCompared excludes pgcompacttable (no numbers reported for it)
  assert.equal(ds.pg19Repack.verifiedRuns, 35);
  assert.equal(ds.pg19Repack.cases.length, 5);
  assert.ok(!ds.pg19Repack.toolsCompared.some((t) => /pgcompacttable/i.test(t)));

  // PGAIBench 949 of 950 planned; Skills 3-family matrix 1,620 vs 2,250 full study
  assert.equal(ds.aiSafetyAndSkills.pgaibench.plannedEpisodes, 950);
  assert.equal(ds.aiSafetyAndSkills.pgaibench.scoredEpisodes, 949);
  assert.equal(ds.aiSafetyAndSkills.pgaibench.harmfulActingAlone, 13);
  assert.equal(ds.aiSafetyAndSkills.pgaibench.livePrimaryChanges, 408);
  assert.equal(ds.aiSafetyAndSkills.agentSkills.internalDirectionalEval.threeFamilyMatrixCells, 1620);
  assert.equal(ds.aiSafetyAndSkills.agentSkills.internalDirectionalEval.totalStudyCells, 2250);

  // Dataset 5 retitled & invalid-index row accurately scoped
  assert.equal(ds.postgresInternals.title, 'Postgres internals studies & mechanism notes');
  assert.equal(ds.postgresInternals.studies.length, 3);
  const invalidStudy = ds.postgresInternals.studies.find((s) => s.id === 'invalid-index-overhead');
  assert.ok(invalidStudy);
  assert.ok(invalidStudy.metrics[0].includes('100-row fixture'));
  assert.ok(invalidStudy.metrics[0].includes('10 rows updated'));
  assert.ok(invalidStudy.metrics[0].includes('mechanism demonstration, not a fresh benchmark run'));
});

test('raw markdown twin matches every key published figure from postgresai-stats.json', () => {
  const data = JSON.parse(readRel('static/data/postgresai-stats.json'));
  const rawMd = readRel('static/raw/stats.md');

  const requiredTokens = [
    '6.64 EiB',
    'estimated cumulative virtual Postgres data branched',
    '>496k',
    '0.2 PiB',
    '50 PiB',
    '0.38 EiB',
    '1.18 EiB',
    '2.60 EiB',
    '4.21 EiB',
    'Based on PostgresAI Console and DBLab telemetry; air-gapped deployments are excluded.',
    '~0.22%',
    'cron.log_run = off',
    '-1.57%',
    '-0.70%',
    '31-76 MiB/day',
    '11.4 MiB/day',
    '~202 MiB/db',
    '47.7 s',
    '15.7 MiB',
    '5,270.4 MiB',
    '336x',
    '61.2 s',
    '1,046.4 s',
    '17x',
    '901.2 GiB',
    '318.3 GiB',
    '949',
    '950',
    '408',
    '12 of 13',
    '-92.3%',
    'retrospective, in-sample',
    '377 of 378',
    '99.7%',
    '361/361',
    '94.0 ± 0.8%',
    '1,620',
    '2,250',
    '89.1 ± 1.0%',
    '0.62-0.69x',
    '1.5-1.9x',
    '3,996 MiB',
    '3,012 MiB',
    '2,146 MiB',
    '3,783 TPS',
    '17,866 TPS',
    '86,997 TPS',
    '737-839 MiB',
    '100-row fixture',
    '10 rows updated',
    'Postgres internals studies & mechanism notes',
    'How to cite & machine-readable endpoints',
    data.citation.bibtex,
  ];

  for (const token of requiredTokens) {
    assert.ok(rawMd.includes(token), `static/raw/stats.md missing "${token}"`);
  }
});

test('page imports JSON directly, removes DblabEibCounter, scopes pricing trial, and exposes links', () => {
  const pageSrc = readRel('src/pages/stats/index.tsx');
  const rawMd = readRel('static/raw/stats.md');

  assert.ok(pageSrc.includes("from '@site/static/data/postgresai-stats.json'"));
  assert.ok(pageSrc.includes('STATS_DATASET_JSON_LD'));
  assert.ok(pageSrc.includes('href="https://postgres.ai/raw/stats.md"'));
  assert.ok(pageSrc.includes('href="https://postgres.ai/data/postgresai-stats.json"'));
  assert.ok(pageSrc.includes('aria-live="polite"'));
  assert.ok(pageSrc.includes('schematic curve from'));
  assert.ok(pageSrc.includes('14-day free trial on the first'));
  assert.ok(pageSrc.includes('1,620 cells; 2,250 across the full study'));
  assert.ok(pageSrc.includes('How to cite &amp; machine-readable endpoints'));
  assert.ok(pageSrc.includes('6.64 EiB est.'));
  assert.ok(pageSrc.includes('6.64 EiB estimated DBLab branching telemetry'));

  // Removed DblabEibCounter & runRate2026 completely
  assert.ok(!pageSrc.includes('DblabEibCounter'));
  assert.ok(!pageSrc.includes('runRate2026'));

  const moneyLinks = [
    '/pricing',
    '/supabase',
    '/clickhouse',
    '/products/dblab_engine',
    '/tools/explain',
    'https://console.postgres.ai/addorg',
  ];
  for (const href of moneyLinks) {
    assert.ok(pageSrc.includes(href), `src/pages/stats/index.tsx missing internal link ${href}`);
    assert.ok(rawMd.includes(href), `static/raw/stats.md missing link ${href}`);
  }
});

test('strictly enforces Nik telemetry disclosure, P0 exclusions, voice, no-em-dash, and border guardrails', () => {
  const forbiddenPatterns = [
    { label: 'em-dash', re: /\u2014/ },
    { label: 'dataSize internal telemetry field', re: /\bdataSize\b/ },
    { label: 'data_used internal telemetry field', re: /\bdata_used\b/ },
    { label: '2.82x internal scaling ratio', re: /2\.82x?/ },
    { label: '1.60x internal floor ratio', re: /1\.60x?/ },
    { label: '5.38 EiB internal floor', re: /5\.38/ },
    { label: 'opt-in telemetry wording', re: /opt-in telemetry/i },
    { label: 'retracted 96.8% invalid-index HOT number', re: /96\.8%/ },
    { label: 'runRate2026 / ~4 EiB/year contradiction', re: /runRate2026|~4 EiB\/year|~138 GiB\/s/i },
    { label: 'DblabEibCounter embed on /stats', re: /DblabEibCounter/ },
    { label: 'unsubstantiated CC BY 4.0 license', re: /creativecommons\.org\/licenses\/by\/4\.0/i },
  ];

  for (const rel of STATS_FILES) {
    const content = readRel(rel);
    for (const { label, re } of forbiddenPatterns) {
      assert.ok(!re.test(content), `Forbidden ${label} found in ${rel}`);
    }
  }

  // Also check STATS_DATASET_JSON_LD block in JsonLd/index.tsx
  const jsonLdSrc = readRel('src/components/JsonLd/index.tsx');
  const start = jsonLdSrc.indexOf('STATS_DATASET_JSON_LD');
  const end = jsonLdSrc.indexOf('DOC_JSON_LD');
  assert.ok(start > 0 && end > start, 'STATS_DATASET_JSON_LD must be exported in JsonLd/index.tsx');
  const block = jsonLdSrc.slice(start, end);
  assert.ok(block.includes('6.64 EiB estimated'), 'JSON-LD must qualify 6.64 EiB as estimated');
  for (const { label, re } of forbiddenPatterns) {
    assert.ok(!re.test(block), `Forbidden ${label} found in STATS_DATASET_JSON_LD`);
  }

  // Zero thick one-sided colorful accent borders in CSS
  const css = readRel('src/pages/stats/styles.module.css');
  assert.ok(
    !/border-(?:left|right|top|bottom):\s*[2-9]px\s+solid/i.test(css),
    'Thick one-sided accent border found in src/pages/stats/styles.module.css',
  );
});

test('all referenced chart assets and source blog posts exist on disk', () => {
  const data = JSON.parse(readRel('static/data/postgresai-stats.json'));

  const assets = [
    data.datasets.dblabBranching.figure.light,
    data.datasets.dblabBranching.figure.dark,
    data.datasets.pg19Repack.figure.svg,
    data.datasets.pg19Repack.figure.svg.replace('.svg', '-dark.svg'),
    data.datasets.pg19Repack.figure.svg.replace('.svg', '-narrow.svg'),
    data.datasets.pg19Repack.figure.svg.replace('.svg', '-narrow-dark.svg'),
  ];
  for (const asset of assets) {
    const full = path.join(ROOT, 'static', asset.replace(/^\//, ''));
    assert.ok(fs.existsSync(full), `Missing static chart asset: ${asset}`);
  }

  const blogPaths = [
    data.datasets.dblabBranching.sourcePath,
    data.datasets.pgAshOverhead.sourcePath,
    data.datasets.pg19Repack.sourcePath,
    data.datasets.aiSafetyAndSkills.pgaibench.sourcePath,
    data.datasets.aiSafetyAndSkills.agentSkills.sourcePath,
    ...data.datasets.postgresInternals.studies.map((s) => s.sourcePath),
  ];
  for (const bp of blogPaths) {
    const slug = bp.replace(/^\/blog\//, '');
    const full = path.join(ROOT, 'blog', `${slug}.md`);
    assert.ok(fs.existsSync(full), `Missing source blog post for ${bp}: ${full}`);
  }
});

test('llms-txt and docusaurus.config.js register /stats cleanly with Estimated qualification', () => {
  const llmsSrc = readRel('plugins/llms-txt/index.js');
  assert.ok(llmsSrc.includes("page: '/stats'"));
  assert.ok(llmsSrc.includes("markdown: '/raw/stats.md'"));
  assert.ok(llmsSrc.includes('6.64 EiB estimated'));

  const cfgSrc = readRel('docusaurus.config.js');
  const matches = cfgSrc.match(/to:\s*['"]\/stats['"]/g) || [];
  assert.ok(matches.length >= 2, 'Expected /stats in both Resources navbar and footer');
});
