const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {test} = require('node:test');
const groups = require('../src/data/monitoringPlans.json');

// The pricing page reads row.values.startup, .growth, .scale and .enterprise with no guard.
const PLANS = ['startup', 'growth', 'scale', 'enterprise'];
const rows = groups.flatMap((group) => group.rows);

test('plan matrix has 4 groups and 17 rows', () => {
  assert.equal(groups.length, 4);
  assert.equal(rows.length, 17);
});

test('every row has a value for each plan and no other key', () => {
  for (const row of rows) {
    assert.deepEqual(Object.keys(row.values).sort(), [...PLANS].sort(), row.feature);
    for (const plan of PLANS) {
      const value = row.values[plan];
      const ok = typeof value === 'boolean' || (typeof value === 'string' && value.trim() !== '');
      assert.ok(ok, `${row.feature} / ${plan}: ${JSON.stringify(value)}`);
    }
  }
});

test('feature names are unique', () => {
  const names = rows.map((row) => row.feature);
  assert.equal(new Set(names).size, names.length);
});

test('Cliffs and Walls trend analysis is gated to Growth, Scale, and Enterprise (not Starter)', () => {
  const row = rows.find((r) => r.feature === 'Trend analysis (Performance Cliffs and Walls)');
  assert.ok(row, 'Trend analysis row missing');
  assert.equal(row.values.startup, false);
  assert.equal(row.values.growth, true);
  assert.equal(row.values.scale, true);
  assert.equal(row.values.enterprise, true);
});

// The getting-started plan bullets mirror the trend analysis row of the JSON.
test('getting-started plan bullets match the trend analysis row', () => {
  const row = rows.find((r) => r.feature === 'Trend analysis (Performance Cliffs and Walls)');
  assert.ok(row);
  const labels = {startup: 'Starter', growth: 'Growth', scale: 'Scale'};
  for (const file of ['index.md', 'quickstart-supabase.md']) {
    const lines = fs
      .readFileSync(path.join(__dirname, '../docs/monitoring/getting-started', file), 'utf8')
      .split('\n');
    for (const [plan, label] of Object.entries(labels)) {
      const bullet = lines.find((line) => line.startsWith(`- **${label} (`));
      assert.ok(bullet, `${file}: no ${label} bullet`);
      assert.equal(bullet.includes('Trend analysis'), row.values[plan] !== false, `${file} / ${label}`);
    }
  }
});
