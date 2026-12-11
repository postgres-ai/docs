const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {mock, test} = require('bun:test');
const React = require('react');
const {renderToStaticMarkup} = require('react-dom/server');

mock.module('@docusaurus/useBaseUrl', () => ({default: (p) => p}));
mock.module(path.join(__dirname, '../src/components/DblabApiExplorer/styles.module.css'), () => ({default: {}}));
mock.module(path.join(__dirname, '../src/components/CliNavigator/styles.module.css'), () => ({default: {}}));
mock.module(path.join(__dirname, '../src/components/McpReference/styles.module.css'), () => ({default: {}}));

const {
  default: DblabApiExplorer,
  HTTP_METHODS,
  OperationCard,
  buildSnippet,
  extractOperations,
  isBinaryStreamOperation,
} = require('../src/components/DblabApiExplorer/index.tsx');
const {
  default: CliNavigator,
  COMMANDS: CLI_COMMANDS,
  V5_CLI_PACKAGE,
  formatSnippet,
} = require('../src/components/CliNavigator/index.tsx');
const {
  default: McpReference,
  TOOLS: MCP_TOOLS,
  generateClientConfig,
} = require('../src/components/McpReference/index.tsx');

const ROOT = path.join(__dirname, '..');

test('OpenAPI JSON and YAML specs stay in sync and match PullSyncRequest.require_masked', () => {
  const jsonSpec = JSON.parse(fs.readFileSync(path.join(ROOT, 'static/api/dblab-openapi-v5.json'), 'utf8'));
  const yamlSpec = Bun.YAML.parse(fs.readFileSync(path.join(ROOT, 'static/api/dblab-openapi-v5.yaml'), 'utf8'));
  assert.deepStrictEqual(jsonSpec, yamlSpec);

  const pullSyncProps = jsonSpec.components.schemas.PullSyncRequest.properties;
  assert.ok('require_masked' in pullSyncProps, 'PullSyncRequest must define require_masked');
  assert.ok(!('requireMasked' in pullSyncProps), 'PullSyncRequest must not use requireMasked');

  const extracted = extractOperations(jsonSpec);
  assert.equal(extracted.pathCount, Object.keys(jsonSpec.paths).length);
  assert.equal(extracted.operations.length, 104);
  assert.ok(HTTP_METHODS.includes('put'));
  assert.ok(HTTP_METHODS.includes('head'));
});

test('DblabApiExplorer renders SSR operations, PUT/HEAD filters, and never prints raw tokens in snippets', () => {
  const html = renderToStaticMarkup(React.createElement(DblabApiExplorer));
  assert.ok(!html.includes('Loading DBLab 5 OpenAPI'), 'SSR must render operations directly for crawlers');
  assert.ok(html.includes('<strong>104</strong> operations'));
  assert.ok(html.includes('<strong>84</strong> paths'));
  assert.ok(html.includes('>PUT</button>'));
  assert.ok(html.includes('>HEAD</button>'));
  assert.ok(html.includes('/capabilities'));

  const sampleOp = {
    key: 'POST /clone',
    method: 'POST',
    path: '/clone',
    operationId: 'createClone',
    summary: 'Create clone',
    description: '',
    tags: ['clones'],
    noAuth: false,
    parameters: [],
    responses: [],
  };
  const curl = buildSnippet('curl', sampleOp, 'http://localhost:2345/api/v5', {}, {}, '{"id":"c1"}');
  const jsFetch = buildSnippet('fetch', sampleOp, 'http://localhost:2345/api/v5', {}, {}, '{"id":"c1"}');
  const py = buildSnippet('python', sampleOp, 'http://localhost:2345/api/v5', {}, {}, '{"id":"c1"}');

  assert.ok(curl.includes('$DBLAB_TOKEN'));
  assert.ok(jsFetch.includes('process.env.DBLAB_TOKEN'));
  assert.ok(py.includes('os.environ["DBLAB_TOKEN"]'));

  // An empty path param stays a readable placeholder; python keeps JSON string values intact.
  const getClone = {...sampleOp, method: 'PATCH', path: '/clone/{id}'};
  assert.ok(buildSnippet('curl', getClone, 'http://h', {}, {}, '').includes('"http://h/clone/{id}"'));
  const body = '{"note": "it\'s true\\\\n", "keep": null}';
  const pyBody = buildSnippet('python', getClone, 'http://h', {id: 'a/b'}, {}, body);
  assert.ok(pyBody.includes('"http://h/clone/a%2Fb"'));
  assert.ok(pyBody.includes(`json=json.loads('''{"note": "it\\'s true\\\\\\\\n", "keep": null}'''),`));
});

test('DblabApiExplorer disables inline Send for GET /pull/stream and shows curl --output snapshot.zfs', () => {
  const jsonSpec = JSON.parse(fs.readFileSync(path.join(ROOT, 'static/api/dblab-openapi-v5.json'), 'utf8'));
  const {operations} = extractOperations(jsonSpec);
  const pullStream = operations.find((op) => op.method === 'GET' && op.path === '/pull/stream');
  assert.ok(pullStream, 'GET /pull/stream must exist in OpenAPI spec');
  assert.equal(isBinaryStreamOperation(pullStream), true);

  const curl = buildSnippet('curl', pullStream, 'http://localhost:2345/api/v5', {}, {branch: 'main'}, '');
  assert.ok(curl.includes('/pull/stream?branch=main'));
  assert.ok(curl.includes('--output snapshot.zfs'));

  const jsFetch = buildSnippet('fetch', pullStream, 'http://localhost:2345/api/v5', {}, {}, '');
  assert.ok(jsFetch.includes('res.arrayBuffer()'));
  assert.ok(!jsFetch.includes('res.json()'));

  const py = buildSnippet('python', pullStream, 'http://localhost:2345/api/v5', {}, {}, '');
  assert.ok(py.includes('stream=True'));
  assert.ok(py.includes('"snapshot.zfs"'));
  assert.ok(!py.includes('resp.json()'));

  const html = renderToStaticMarkup(
    React.createElement(OperationCard, {
      spec: jsonSpec,
      op: pullStream,
      baseUrl: 'http://localhost:2345/api/v5',
      token: '',
      defaultOpen: true,
    })
  );
  assert.match(html, /<button[^>]*disabled=""[^>]*>Send GET<\/button>/);
  assert.ok(html.includes('raw binary ZFS bytes'));
  assert.ok(html.includes('--output snapshot.zfs'));
});

test('DblabApiExplorer fetch and Python snippets handle 204 No Content on DELETE /joe/sessions/{id}', async () => {
  const jsonSpec = JSON.parse(fs.readFileSync(path.join(ROOT, 'static/api/dblab-openapi-v5.json'), 'utf8'));
  const {operations} = extractOperations(jsonSpec);
  const deleteJoe = operations.find((op) => op.method === 'DELETE' && op.path === '/joe/sessions/{id}');
  assert.ok(deleteJoe, 'DELETE /joe/sessions/{id} must exist in OpenAPI spec');
  assert.equal(isBinaryStreamOperation(deleteJoe), false);

  const jsFetch = buildSnippet('fetch', deleteJoe, 'http://localhost:2345/api/v5', {id: 'sess-1'}, {}, '');
  assert.ok(jsFetch.includes('res.status === 204'));
  assert.ok(jsFetch.indexOf('res.status === 204') < jsFetch.indexOf('res.json()'));

  // Execute the generated fetch snippet against a mock 204 response whose .json() throws.
  const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
  const logs = [];
  const runFetch = new AsyncFunction('fetch', 'process', 'console', jsFetch);
  await runFetch(
    async () => ({
      status: 204,
      ok: true,
      json: async () => {
        throw new SyntaxError('Unexpected end of JSON input');
      },
    }),
    {env: {DBLAB_TOKEN: 'tok'}},
    {log: (...args) => logs.push(args.join(' '))}
  );
  assert.ok(logs.some((line) => line.includes('204')));

  const py = buildSnippet('python', deleteJoe, 'http://localhost:2345/api/v5', {id: 'sess-1'}, {}, '');
  assert.ok(py.includes('if resp.status_code == 204:'));
  assert.ok(py.indexOf('if resp.status_code == 204:') < py.indexOf('resp.json()'));
});

test('CliNavigator renders beta commands and matches verified CLI flags', () => {
  const html = renderToStaticMarkup(React.createElement(CliNavigator));
  assert.ok(!html.includes('postgresai@latest'));

  const byId = new Map(CLI_COMMANDS.map((c) => [c.id, c]));

  const probe = byId.get('dblab-probe');
  assert.ok(probe);
  const [npxLead, probeArgs] = formatSnippet(probe, 'npx', 'engine', false).split(' \\\n  ');
  assert.equal(npxLead, `npx ${V5_CLI_PACKAGE}`);
  assert.ok(probeArgs.startsWith('dblab probe '));
  assert.equal(formatSnippet(probe, 'bunx', 'engine', false).split(' \\\n  ')[0], `bunx ${V5_CLI_PACKAGE}`);
  const providerFlag = probe.flags.find((f) => f.flag.includes('--provider'));
  for (const p of ['supabase', 'rds', 'aurora', 'cloudsql', 'self-managed']) {
    assert.ok(providerFlag.desc.includes(p), `probe --provider missing ${p}`);
  }

  const skills = byId.get('pgai-skills-install');
  assert.ok(skills);
  assert.ok(skills.exampleArgs.includes('skills install dblab-daily-agent --project'));
  assert.ok(!skills.flags.some((f) => f.flag.includes('--skill')), 'skills uses positional [skill], not --skill');
  // pgai@beta has no `skills` command; only bare `npx pgai` installs `postgresai`.
  assert.ok(skills.summary.includes('`npx pgai skills`'), 'skills card names the working runner');
  assert.ok(!skills.summary.includes('in v5 beta'), 'skills card must not claim postgresai ships in v5 beta');

  const clone = byId.get('dblab-clone-ops');
  assert.ok(clone);
  assert.equal(clone.cloudOnly, true);
  assert.ok(clone.exampleArgs.includes('--db-user'));
  assert.ok((clone.examplePrefix || '').includes('PGAI_CLONE_DB_PASSWORD'));
  assert.ok(!clone.exampleArgs.includes('--username'));
  assert.ok(!clone.exampleArgs.includes('--password'));

  const branch = byId.get('dblab-branch-ops');
  assert.ok(branch);
  const createFlag = branch.flags.find((f) => f.flag.includes('branch create'));
  assert.ok(createFlag.desc.includes('--base-branch'));
  assert.ok(createFlag.desc.includes('--snapshot'));

  const snapshotFlags = byId.get('dblab-snapshot-ops').flags.map((f) => f.flag).join(' ');
  assert.ok(snapshotFlags.includes('--clone <id>'));
  assert.ok(snapshotFlags.includes('--project'));
  assert.ok(!snapshotFlags.includes('--clone-id'), 'snapshot create takes --clone, not --clone-id');
});

test('McpReference renders all 35 MCP tools individually with accurate parameters and annotations', () => {
  const html = renderToStaticMarkup(React.createElement(McpReference));
  const stdio = generateClientConfig('claude-code', 'dblab', 'stdio');
  assert.equal(stdio.installCmd, `npx ${V5_CLI_PACKAGE} mcp install claude-code --surface dblab`);
  // pgai cli/lib/mcp-install.ts writes bare `pgai`: ["-y", "pgai", "mcp", "start", "--surface", <surface>].
  assert.equal(stdio.configJson, 'claude mcp add -s user postgresai -- npx -y pgai mcp start --surface dblab');
  // No npm build of pgai or postgresai has --surface yet (checked every dist-tag 2026-12-10).
  assert.equal(stdio.note, 'No `pgai` build on npm has the `--surface` option yet. Until one is published, `mcp install --surface` and the entry it adds both fail.');
  assert.deepStrictEqual(JSON.parse(generateClientConfig('cursor', 'all', 'stdio').configJson).mcpServers.postgresai,
    {command: 'npx', args: ['-y', 'pgai', 'mcp', 'start', '--surface', 'all']});
  assert.equal(generateClientConfig('codex', 'monitoring', 'stdio').note, undefined);
  assert.ok(generateClientConfig('cursor', 'all', 'http').installCmd.startsWith(`npx ${V5_CLI_PACKAGE} mcp serve `));
  assert.ok(!html.includes('OAuth Bearer token'));

  assert.equal(MCP_TOOLS.length, 35);
  const dblabTools = MCP_TOOLS.filter((t) => t.surface === 'dblab');
  const monTools = MCP_TOOLS.filter((t) => t.surface === 'monitoring');
  assert.equal(dblabTools.length, 18);
  assert.equal(monTools.length, 17);

  const expectedNames = [
    // 18 DBLab + Joe
    'dblab_probe', 'dblab_status', 'dblab_branch', 'dblab_clone', 'dblab_snapshot', 'dblab_subclone',
    'dblab_checkpoint', 'dblab_verify_migration', 'dblab_diff', 'dblab_cdc', 'dblab_masking', 'dblab_pull',
    'dblab_governance', 'dblab_supabase', 'joe_sessions', 'joe_explain', 'joe_exec', 'joe_optimize',
    // 17 Monitoring + Console
    'mon_sql', 'deploy_monitoring', 'list_issues', 'view_issue', 'create_issue', 'update_issue',
    'post_issue_comment', 'update_issue_comment', 'list_action_items', 'view_action_item',
    'create_action_item', 'update_action_item', 'list_reports', 'list_report_files', 'get_report_data',
    'upload_file', 'download_file',
  ];
  const actualNames = MCP_TOOLS.map((t) => t.name);
  assert.deepStrictEqual([...actualNames].sort(), [...expectedNames].sort());

  const byName = new Map(MCP_TOOLS.map((t) => [t.name, t]));

  // MCP schema enum (pgai cli/lib/dblab-mcp.ts), not the CLI --provider list.
  const provider = byName.get('dblab_probe').params.find((p) => p.name === 'provider');
  assert.equal(provider.type, 'generic | rds | aurora | supabase');

  const monSql = byName.get('mon_sql');
  assert.ok(monSql.params.some((p) => p.name === 'query' && p.required));
  assert.ok(monSql.params.some((p) => p.name === 'project' && !p.required));
  assert.ok(monSql.params.some((p) => p.name === 'instance_id' && !p.required));
  assert.ok(!monSql.params.some((p) => p.name === 'sql'));

  const dl = byName.get('download_file');
  assert.equal(dl.destructive, true);
  assert.ok(dl.params.some((p) => p.name === 'url' && p.required));
  assert.ok(dl.params.some((p) => p.name === 'output_path' && !p.required));
  assert.ok(dl.params.some((p) => p.name === 'overwrite' && !p.required));
  assert.ok(!dl.params.some((p) => p.name === 'file_url'));

  const masking = byName.get('dblab_masking');
  assert.ok(masking.sampleCall.includes('salt_env'));
  assert.ok(masking.sampleCall.includes('new_column_policy'));
  assert.ok(masking.sampleCall.includes('format_preserving_email'));

  const cdc = byName.get('dblab_cdc');
  for (const param of ['source_dsn', 'target_dsn', 'source_password_env', 'target_password_env', 'source_sslpassword_env', 'target_sslpassword_env', 'ddl_capture_mode', 'run_initial_copy']) {
    assert.ok(cdc.params.some((p) => p.name === param), `dblab_cdc missing param ${param}`);
  }

  const destructiveNames = MCP_TOOLS.filter((t) => t.destructive).map((t) => t.name).sort();
  assert.deepStrictEqual(destructiveNames, [
    'dblab_branch', 'dblab_cdc', 'dblab_checkpoint', 'dblab_clone', 'dblab_pull',
    'dblab_snapshot', 'dblab_subclone', 'dblab_supabase', 'dblab_verify_migration',
    'download_file', 'joe_exec', 'joe_optimize', 'joe_sessions',
  ]);
});

test('DBLab 5 pages name no CLI ref other than V5_CLI_PACKAGE', () => {
  const v5Pages = ['architecture', 'dblab-5-overview', 'how-to-logical-cdc-and-masking', 'how-to-supabase-pii-isolated',
    'how-to-use-embedded-joe', 'how-to-verify-migrations', 'how-to-zfs-pull-push-macos', 'index', 'masking', 'user-interface']
    .map((p) => `docs/database-lab/${p}.md`);
  const mcpInstallPages = ['docs/postgresai-howtos/how-to-install-mcp.md', 'docs/reference-guides/postgresai-cli-reference.md'];
  const mixedPages = [...mcpInstallPages, 'docs/reference-guides/database-lab-engine-api-reference.md', 'docs/reference-guides/postgresai-mcp-reference.md'];
  for (const rel of [...v5Pages, ...mixedPages]) {
    const lines = fs.readFileSync(path.join(ROOT, rel), 'utf8').split('\n');
    lines.forEach((line, i) => {
      for (const [ref] of line.matchAll(/\b(?:pgai|postgresai)@[\w-]+(?:\.[\w-]+)*/g)) {
        // Mixed pages keep the 4.x installer ref `pgai@rc`, never with a DBLab 5 option.
        const ok = ref === V5_CLI_PACKAGE
          || (mixedPages.includes(rel) && ref === 'pgai@rc' && !/--surface|mcp serve/.test(line));
        assert.ok(ok, `${rel}:${i + 1} names ${ref}; DBLab 5 commands use ${V5_CLI_PACKAGE}`);
      }
    });
  }
  const note = generateClientConfig('cursor', 'all', 'stdio').note;
  for (const rel of mcpInstallPages) {
    assert.ok(fs.readFileSync(path.join(ROOT, rel), 'utf8').includes(note), `${rel} lacks the --surface note`);
  }
});

test('v5 component stylesheets contain no thick one-sided accent borders', () => {
  const cssFiles = [
    'src/components/DblabApiExplorer/styles.module.css',
    'src/components/CliNavigator/styles.module.css',
    'src/components/McpReference/styles.module.css',
  ];
  for (const rel of cssFiles) {
    const css = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    assert.ok(!/border-(left|right|top|bottom):\s*[2-9]px\s+solid/i.test(css), `Thick one-sided border found in ${rel}`);
  }
});

function stripCodeBlocks(html) {
  return html
    .replace(/<pre\b[^>]*>[\s\S]*?<\/pre>/gi, '')
    .replace(/<code\b[^>]*>[\s\S]*?<\/code>/gi, '')
    .replace(/<textarea\b[^>]*>[\s\S]*?<\/textarea>/gi, '');
}

test('v5 reference components render zero raw backticks outside <pre>/<code>', () => {
  const jsonSpec = JSON.parse(fs.readFileSync(path.join(ROOT, 'static/api/dblab-openapi-v5.json'), 'utf8'));
  const {operations} = extractOperations(jsonSpec);

  const explorerHtml = stripCodeBlocks(renderToStaticMarkup(React.createElement(DblabApiExplorer)));
  assert.ok(!explorerHtml.includes('`'), 'DblabApiExplorer overview leaked a literal backtick');

  for (const op of operations) {
    const cardHtml = stripCodeBlocks(
      renderToStaticMarkup(
        React.createElement(OperationCard, {
          spec: jsonSpec,
          op,
          baseUrl: 'http://localhost:2345/api/v5',
          token: '',
          defaultOpen: true,
        })
      )
    );
    assert.ok(!cardHtml.includes('`'), `OperationCard ${op.key} leaked a literal backtick`);
  }

  const cliHtml = stripCodeBlocks(renderToStaticMarkup(React.createElement(CliNavigator)));
  assert.ok(!cliHtml.includes('`'), 'CliNavigator leaked a literal backtick');

  const mcpHtml = stripCodeBlocks(renderToStaticMarkup(React.createElement(McpReference)));
  assert.ok(!mcpHtml.includes('`'), 'McpReference leaked a literal backtick');
});
