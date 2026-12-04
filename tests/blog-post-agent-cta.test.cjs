const assert = require('node:assert/strict');
const {mock, test} = require('bun:test');
const React = require('react');
const {renderToStaticMarkup} = require('react-dom/server');

// Replace the webpack-only Docusaurus aliases. The card renders as a marker.
let frontMatter = {};
const Pass = ({children}) => React.createElement(React.Fragment, null, children);
const Empty = () => null;
mock.module('@docusaurus/theme-common', () => ({HtmlClassNameProvider: Pass, ThemeClassNames: {wrapper: {}, page: {}}}));
mock.module('@docusaurus/plugin-content-blog/client', () => ({
  BlogPostProvider: Pass,
  useBlogPost: () => ({metadata: {frontMatter}, toc: []}),
}));
mock.module('@theme/BlogLayout', () => ({default: Pass}));
mock.module('@theme/BlogPostItem', () => ({default: Pass}));
for (const name of ['@theme/BlogPostPaginator', '@theme/BlogPostPage/Metadata', '@theme/BlogPostPage/StructuredData', '@theme/ContentVisibility', '@site/src/components/BlogReadingNavigation']) {
  mock.module(name, () => ({default: Empty}));
}
mock.module('@site/src/components/AgentOneLiner', () => ({default: () => React.createElement('aside', null, 'agent-cta')}));
const {default: BlogPostPage} = require('../src/theme/BlogPostPage/index.tsx');

for (const [value, shown] of [[undefined, true], [false, true], [true, false], ['true', false]]) {
  test(`hide_agent_cta ${JSON.stringify(value)}: card ${shown ? 'shown' : 'hidden'}`, () => {
    frontMatter = {hide_agent_cta: value};
    const html = renderToStaticMarkup(React.createElement(BlogPostPage, {content: Empty}));
    assert.equal(html.includes('agent-cta'), shown);
  });
}
