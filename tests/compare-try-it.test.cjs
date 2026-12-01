const assert = require('node:assert/strict');
const path = require('node:path');
const {mock, test} = require('bun:test');
const React = require('react');
const {renderToStaticMarkup} = require('react-dom/server');

mock.module('@docusaurus/Link', () => ({default: ({to, children}) => React.createElement('a', {href: to}, children)}));
mock.module(path.join(__dirname, '../src/components/Compare/styles.module.css'), () => ({default: {}}));
const {TryIt} = require('../src/components/Compare/parts.tsx');

function terminal(text) {
  const html = renderToStaticMarkup(React.createElement(TryIt, {tryIt: {
    title: 'Try the command', text: 'Run it against your own PostgreSQL database.',
    terminal: [{kind: 'cmd', text}],
  }}));
  return html.match(/<pre[^>]*>([\s\S]*?)<\/pre>/)[1];
}

test('pinned npm commands survive email obfuscation without changing copied text', () => {
  const command = 'npx postgresai@0.18.0 checkup --help';
  const html = terminal(command);
  assert.ok(!html.includes('postgresai@0.18.0'), 'the proxy must not see an email-like token in one text node');
  assert.ok(html.includes('postgresai<span>@</span>0.18.0'));
  assert.equal(html.replace(/<[^>]*>/g, ''), command + '\n');
});

test('plain commands and multiple at-signs retain their exact terminal text', () => {
  for (const command of ['dblab clone list', 'npx postgresai@0.18.0 checkup postgresql://user@db.example/test']) {
    assert.equal(terminal(command).replace(/<[^>]*>/g, ''), command + '\n');
  }
});

test('terminal text remains escaped', () => {
  const html = terminal('echo <script>@example.org');
  assert.ok(html.includes('&lt;script&gt;'));
  assert.ok(!html.includes('<script>'));
});
