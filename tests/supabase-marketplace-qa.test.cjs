const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {test} = require('node:test');

const SUPABASE_TSX = fs.readFileSync(
  path.join(__dirname, '../src/pages/supabase/index.tsx'),
  'utf8',
);
const CLICKHOUSE_TSX = fs.readFileSync(
  path.join(__dirname, '../src/pages/clickhouse/index.tsx'),
  'utf8',
);
const QUICKSTART_MD = fs.readFileSync(
  path.join(__dirname, '../docs/monitoring/getting-started/quickstart-supabase.md'),
  'utf8',
);

const CONSOLE_INSTALL_MD = fs.readFileSync(
  path.join(
    __dirname,
    '../docs/postgresai-howtos/install-postgres-ai-monitoring-from-postgresai-console.md',
  ),
  'utf8',
);

const TRIPLE = String.raw`\[\s*'[a-z_]+',\s*'(?:=|!=|=~|!~)',\s*'[^'\n]*'\s*\]`;
const EPOCH_MS = String.raw`epoch_ms\((?:[^()]|\([^()]*\))+\)`;
const VALID_SAMPLES_CALL = new RegExp(
  String.raw`pgai_samples\(\s*'pgwatch_wait_events_total'\s*,\s*\[\s*${TRIPLE}(?:\s*,\s*${TRIPLE})*\s*\]\s*,\s*${EPOCH_MS}\s*,\s*${EPOCH_MS}\s*\)`,
);

test('/supabase mon sql example uses valid 4-arg pgai_samples, labels map, sum(value), and --project flag', () => {
  assert.match(SUPABASE_TSX, /npx pgai auth login/);
  assert.match(SUPABASE_TSX, VALID_SAMPLES_CALL);
  assert.match(SUPABASE_TSX, /\['datname', '!=', 'server_process'\]/);
  assert.match(SUPABASE_TSX, /labels\['wait_event_type'\]/);
  assert.match(SUPABASE_TSX, /labels\['wait_event'\]/);
  assert.match(SUPABASE_TSX, /sum\(value\)::int as samples/);
  assert.match(SUPABASE_TSX, /where not stale and isfinite\(value\)/i);
  assert.match(SUPABASE_TSX, /group by 1 having sum\(value\) > 0/i);
  assert.match(SUPABASE_TSX, /npx pgai mon sql "[^"]+"\s+--project\s+<[^>]+>/);
  assert.match(SUPABASE_TSX, /Wall forecast: connections trend reaches max_connections limit/);
  assert.doesNotMatch(SUPABASE_TSX, /click Deploy/i);
  assert.doesNotMatch(SUPABASE_TSX, /Private RDS|PrivateLink/i);
});

test('/clickhouse shows the same mon sql command as /supabase', () => {
  const command = (tsx) => tsx.match(/^npx pgai mon sql .*$/m)?.[0];
  assert.ok(command(SUPABASE_TSX));
  assert.equal(command(CLICKHOUSE_TSX), command(SUPABASE_TSX));
  assert.match(CLICKHOUSE_TSX, /npx pgai auth login/);
});

test('/supabase and /clickhouse promise a 24-business-hour response, not 24h', () => {
  for (const tsx of [SUPABASE_TSX, CLICKHOUSE_TSX]) {
    assert.doesNotMatch(tsx, /24[- ]?h(?:our)?s? response/i);
    assert.match(tsx, /escalations\/mo \(24-business-hour response\)/);
  }
});

test('install guides do not send customers to a Grafana password the Console never shows', () => {
  for (const md of [QUICKSTART_MD, CONSOLE_INSTALL_MD]) {
    assert.doesNotMatch(md, /Grafana credentials|\*\*Username\*\*|\*\*Password\*\*|username (?:and|\/) password|password manager/i);
    assert.match(md, /\*\*Monitoring dashboards\*\*/);
    assert.match(md, /There is no separate Grafana password to save\./);
  }
});

test('/supabase and /clickhouse do not hardcode stale MCP tool counts', () => {
  for (const tsx of [SUPABASE_TSX, CLICKHOUSE_TSX]) {
    assert.doesNotMatch(tsx, /\b\d+[- ]tools?\b/i);
  }
});

test('quickstart-supabase uses current CLI commands, live Console UI labels, and v4 metrics.yml link', () => {
  assert.equal(/pgai@rc/.test(QUICKSTART_MD), false, 'Found stale npx pgai@rc in quickstart-supabase.md');
  assert.equal(/blob\/0\.18\.0\//.test(QUICKSTART_MD), false, 'Found outdated 0.18.0 metrics.yml link');
  assert.equal(/DB health — Getting started/.test(QUICKSTART_MD), false, 'Found nonexistent sidebar label');
  assert.equal(/Projects to provision/.test(QUICKSTART_MD), false, 'Found stale Projects to provision label');
  assert.doesNotMatch(QUICKSTART_MD, /After clicking \*\*Deploy\*\*|after Deploy|click Deploy/i);
  assert.doesNotMatch(QUICKSTART_MD, /Private RDS|PrivateLink/i);
  assert.match(QUICKSTART_MD, /npx pgai mcp install/);
  assert.match(QUICKSTART_MD, /npx pgai skills/);
  assert.match(QUICKSTART_MD, /Projects to monitor/);
  assert.match(QUICKSTART_MD, /Click \*\*Start 14-day free trial & install\*\*/);
  assert.match(QUICKSTART_MD, /The free trial covers one project\./);
  assert.match(QUICKSTART_MD, /https:\/\/gitlab\.com\/postgres-ai\/postgresai\/-\/blob\/main\/mon\/metrics\.yml/);
  const vmIdx = QUICKSTART_MD.indexOf('Provisioning VM');
  const sshIdx = QUICKSTART_MD.indexOf('Waiting for SSH');
  assert.ok(vmIdx > 0 && sshIdx > 0 && vmIdx < sshIdx, 'Provisioning VM must precede Waiting for SSH');
});
