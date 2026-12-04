const assert = require('node:assert/strict');
const path = require('node:path');
const {mock, test} = require('bun:test');
const React = require('react');
const {renderToStaticMarkup} = require('react-dom/server');

mock.module(path.join(__dirname, '../src/components/AgentOneLiner/styles.module.css'), () => ({default: {}}));
const {default: AgentOneLiner} = require('../src/components/AgentOneLiner/index.tsx');

test('idle card renders the exact command, the Copy button and no error', () => {
  const html = renderToStaticMarkup(React.createElement(AgentOneLiner));
  const command = html.match(/<code[^>]*>(.*?)<\/code>/)[1].replace(/<[^>]+>/g, '');
  assert.equal(command, 'npx skills add postgres-ai/postgresai --skill postgresai');
  assert.match(html, /<button[^>]*>Copy<\/button>/);
  assert(!html.includes('Could not copy'));
  assert(html.includes('local-install'));
});

test('hideLocalDemo removes the Docker demo line and keeps Open Console', () => {
  const html = renderToStaticMarkup(React.createElement(AgentOneLiner, {hideLocalDemo: true}));
  assert(!html.includes('local-install'));
  assert(html.includes('href="https://console.postgres.ai/addorg"'));
});
