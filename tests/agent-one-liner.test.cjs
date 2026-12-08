const assert = require('node:assert/strict');
const path = require('node:path');
const {mock, test} = require('bun:test');
const React = require('react');
const {renderToStaticMarkup} = require('react-dom/server');

mock.module(path.join(__dirname, '../src/components/AgentOneLiner/styles.module.css'), () => ({default: {}}));
const {default: AgentOneLiner} = require('../src/components/AgentOneLiner/index.tsx');

test('idle card renders the exact command, the Copy button, Console CTA, and no local-install demo', () => {
  const html = renderToStaticMarkup(React.createElement(AgentOneLiner));
  const command = html.match(/<code[^>]*>(.*?)<\/code>/)[1].replace(/<[^>]+>/g, '');
  assert.equal(command, 'npx pgai skills');
  assert.match(html, /<button[^>]*>Copy<\/button>/);
  assert(!html.includes('Could not copy'));
  assert(!html.includes('local-install'));
  assert(html.includes('href="https://console.postgres.ai/addorg"'));
  assert(html.includes('href="/pricing"'));
});

test('hideLocalDemo prop remains supported and keeps Console CTA', () => {
  const html = renderToStaticMarkup(React.createElement(AgentOneLiner, {hideLocalDemo: true}));
  assert(!html.includes('local-install'));
  assert(html.includes('href="https://console.postgres.ai/addorg"'));
});
