const {test, expect} = require('bun:test');
const gucs = require('../static/data/pg-reference/pg-14-19-guc-diff.json');
const ref = require('../static/data/pg-reference/pg-14-19-reference-catalog.json');

test('wait-event union preserves the requested release coverage', () => {
  expect(ref.wait_events.length).toBe(289);
  expect(new Set(ref.wait_events.map(x => x.key)).size).toBe(289);
  expect(ref.wait_events.filter(x => x.versions_with_table[0] === '18').length).toBe(9);
  expect(ref.wait_events.filter(x => x.versions_with_table[0] === '19').length).toBe(16);
});
test('SQLSTATE 53200 retains its general condition, not a lock-only alias', () => {
  expect(ref.errcodes.length).toBe(264);
  expect(new Set(ref.errcodes.map(x => x.sqlstate)).size).toBe(264);
  expect(ref.errcodes.find(x => x.sqlstate === '53200').condition).toBe('out_of_memory');
});
test('PG 19 parser correction keeps settings that remain in source', () => {
  for (const name of ['statement_timeout', 'stats_fetch_consistency', 'ssl_min_protocol_version', 'superuser_reserved_connections']) {
    expect(gucs.parameters.find(x => x.name === name).versions).toContain('19');
    expect(gucs.step_diffs['18->19'].removed).not.toContain(name);
  }
});
test('semantic changes exclude macro, case, platform and empty-string noise', () => {
  const names = gucs.step_diffs['14->19'].default_changed.map(x => x.name);
  for (const name of ['debug_assertions', 'update_process_title', 'log_min_messages', 'log_connections']) expect(names).not.toContain(name);
  expect(gucs.step_diffs['18->19'].default_changed.map(x => x.name)).not.toContain('wal_summary_keep_time');
  expect(gucs.step_diffs['15->16'].default_changed.map(x => x.name)).not.toContain('effective_io_concurrency');
  expect(gucs.step_diffs['17->18'].default_changed.map(x => x.name)).toContain('effective_io_concurrency');
});
test('all stored counts agree with catalog contents', () => {
  for (const d of Object.values(gucs.step_diffs)) {
    for (const key of ['added', 'removed', 'default_changed']) expect(d[key].length).toBe(d[key + '_count']);
  }
});
