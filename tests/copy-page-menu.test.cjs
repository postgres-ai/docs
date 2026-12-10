const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { mock, test } = require('bun:test');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');

mock.module('@docusaurus/useDocusaurusContext', () => ({
  default: () => ({ siteConfig: { url: 'https://postgres.ai' } }),
}));
mock.module(path.join(__dirname, '../src/components/CopyPageMenu/styles.module.css'), () => ({
  default: {
    wrapper: 'wrapper',
    splitButton: 'splitButton',
    primaryButton: 'primaryButton',
    primaryButtonSuccess: 'primaryButtonSuccess',
    chevronButton: 'chevronButton',
    labelSlot: 'labelSlot',
    labelSizer: 'labelSizer',
    labelText: 'labelText',
    chevronIcon: 'chevronIcon',
    chevronOpen: 'chevronOpen',
    menu: 'menu',
    menuLeft: 'menuLeft',
    menuRight: 'menuRight',
    menuItem: 'menuItem',
    menuIconBox: 'menuIconBox',
    menuText: 'menuText',
    menuTitleRow: 'menuTitleRow',
    menuDescription: 'menuDescription',
    externalIcon: 'externalIcon',
  },
}));

const {
  DEFAULT_SITE_URL,
  normalizeSiteUrl,
  resolveRawDocUrl,
  resolveRawBlogUrl,
  resolveRawBlogUrlFromPath,
  buildAbsoluteUrl,
  buildMarkdownOrPageUrl,
  buildCopyPromptText,
  buildLaunchDayPromptText,
  buildChatGptUrl,
  buildClaudeUrl,
} = require('../src/components/CopyPageMenu/utils.ts');
const { default: CopyPageMenu } = require('../src/components/CopyPageMenu/index.tsx');

test('resolveRawDocUrl maps docs .md and .mdx edit URLs to /raw/docs/*.md', () => {
  assert.equal(
    resolveRawDocUrl('https://gitlab.com/postgres-ai/docs/-/edit/master/docs/monitoring/getting-started.md'),
    '/raw/docs/monitoring/getting-started.md',
  );
  assert.equal(
    resolveRawDocUrl('https://gitlab.com/postgres-ai/docs/-/edit/master/docs/tutorials/intro.mdx'),
    '/raw/docs/tutorials/intro.md',
  );
  assert.equal(resolveRawDocUrl('https://gitlab.com/postgres-ai/docs/-/edit/master/blog/post.md'), null);
  assert.equal(resolveRawDocUrl(undefined), null);
});

test('resolveRawBlogUrl maps blog .md and .mdx edit URLs to /raw/blog/*.md', () => {
  assert.equal(
    resolveRawBlogUrl('https://gitlab.com/postgres-ai/docs/-/edit/master/blog/20261209-cliffs-and-walls.md'),
    '/raw/blog/20261209-cliffs-and-walls.md',
  );
  assert.equal(
    resolveRawBlogUrl('https://gitlab.com/postgres-ai/docs/-/edit/master/blog/20261103-what-postgres-is-waiting-for.mdx'),
    '/raw/blog/20261103-what-postgres-is-waiting-for.md',
  );
  assert.equal(resolveRawBlogUrl('https://gitlab.com/postgres-ai/docs/-/edit/master/docs/index.md'), null);
  assert.equal(resolveRawBlogUrl(null), null);
});

test('buildMarkdownOrPageUrl prefers rawUrl and falls back to canonical pagePath', () => {
  assert.equal(normalizeSiteUrl('https://postgres.ai/'), 'https://postgres.ai');
  assert.equal(normalizeSiteUrl(''), DEFAULT_SITE_URL);
  assert.equal(
    buildAbsoluteUrl('/raw/docs/monitoring/index.md', 'https://postgres.ai/'),
    'https://postgres.ai/raw/docs/monitoring/index.md',
  );
  assert.equal(
    buildMarkdownOrPageUrl({
      rawUrl: '/raw/docs/monitoring/index.md',
      pagePath: '/docs/monitoring',
      siteUrl: 'https://postgres.ai',
    }),
    'https://postgres.ai/raw/docs/monitoring/index.md',
  );
  assert.equal(
    buildMarkdownOrPageUrl({
      rawUrl: null,
      pagePath: '/blog/20261209-cliffs-and-walls',
      siteUrl: 'https://postgres.ai/',
    }),
    'https://postgres.ai/blog/20261209-cliffs-and-walls',
  );
});

test('ChatGPT, Claude, and Copy prompt helpers build exact URLs and text', () => {
  const mdUrl = 'https://postgres.ai/raw/docs/monitoring/getting-started.md';
  assert.equal(
    buildCopyPromptText(mdUrl),
    `Read ${mdUrl} and help me apply this to my Postgres database.`,
  );
  assert.equal(
    buildChatGptUrl(mdUrl),
    `https://chatgpt.com/?q=${encodeURIComponent(`Read from ${mdUrl} so I can ask questions about it.`)}`,
  );
  assert.equal(
    buildClaudeUrl(mdUrl),
    `https://claude.ai/new?q=${encodeURIComponent(`Read from ${mdUrl} so I can ask questions about it.`)}`,
  );
});

test('CopyPageMenu renders split button with accessible menu attributes and no v0', () => {
  const html = renderToStaticMarkup(
    React.createElement(CopyPageMenu, {
      rawUrl: '/raw/docs/monitoring/getting-started.md',
      pagePath: '/docs/monitoring/getting-started',
    }),
  );
  assert.ok(html.includes('Copy page'));
  assert.ok(html.includes('aria-haspopup="menu"'));
  assert.ok(html.includes('aria-expanded="false"'));
  assert.ok(html.includes('aria-label="More page actions"'));
  assert.ok(!html.includes('v0.app'));
  assert.ok(!html.includes('v0.dev'));
});

test('CopyPageMenu source files contain zero em-dashes and no v0 references', () => {
  const files = [
    '../src/components/CopyPageMenu/index.tsx',
    '../src/components/CopyPageMenu/utils.ts',
    '../src/components/CopyPageMenu/icons.tsx',
    '../src/components/CopyPageMenu/styles.module.css',
    '../src/components/ContentActions/index.tsx',
    '../src/components/DocsActions/index.tsx',
    '../src/theme/BlogPostItem/index.tsx',
  ];
  for (const rel of files) {
    const content = fs.readFileSync(path.join(__dirname, rel), 'utf8');
    assert.ok(!content.includes('\u2014'), `em-dash found in ${rel}`);
    assert.ok(!/\bv0\b/i.test(content), `v0 reference found in ${rel}`);
  }
});

test('CopyPageMenu stylesheet uses uniform 4-sided 1px borders with no thick accent stripes', () => {
  const css = fs.readFileSync(
    path.join(__dirname, '../src/components/CopyPageMenu/styles.module.css'),
    'utf8',
  );
  assert.ok(css.includes('border: 1px solid var(--pgai-copy-border)'));
  assert.ok(!/border-(left|right|top|bottom):\s*[2-9]px/i.test(css));
});

test('DocsActions and BlogPostItem wire CopyPageMenu cleanly (and blog index stays clean)', () => {
  const docsActionsSrc = fs.readFileSync(
    path.join(__dirname, '../src/components/DocsActions/index.tsx'),
    'utf8',
  );
  assert.ok(docsActionsSrc.includes('resolveRawDocUrl'));
  assert.ok(docsActionsSrc.includes('ContentActions'));

  const blogItemSrc = fs.readFileSync(
    path.join(__dirname, '../src/theme/BlogPostItem/index.tsx'),
    'utf8',
  );
  assert.ok(blogItemSrc.includes('if (!isBlogPostPage)'));
  assert.ok(blogItemSrc.includes('resolveRawBlogUrl'));
  assert.ok(blogItemSrc.includes('<CopyPageMenu'));
  assert.ok(blogItemSrc.includes('align="right"'));
  assert.ok(blogItemSrc.includes('<header>'));

  const blogLayoutCss = fs.readFileSync(
    path.join(__dirname, '../src/css/blog-layout.css'),
    'utf8',
  );
  assert.ok(blogLayoutCss.includes("'authors actions'"));
  assert.ok(blogLayoutCss.includes('grid-area: actions;'));

  const copyMdSrc = fs.readFileSync(
    path.join(__dirname, '../scripts/copy-md-files.js'),
    'utf8',
  );
  assert.ok(copyMdSrc.includes("static/raw/docs"));
  assert.ok(copyMdSrc.includes("static/raw/blog"));
  assert.ok(copyMdSrc.includes('.mdx'));
});

test('CopyPageMenu prompt mode renders compact Copy prompt split button for Launch Week cards', () => {
  const rawBlogUrl = resolveRawBlogUrlFromPath('/blog/20261209-cliffs-and-walls');
  assert.equal(rawBlogUrl, '/raw/blog/20261209-cliffs-and-walls.md');
  assert.equal(resolveRawBlogUrlFromPath('/docs/monitoring'), null);

  const targetUrl = buildMarkdownOrPageUrl({
    rawUrl: rawBlogUrl,
    pagePath: '/blog/20261209-cliffs-and-walls',
    siteUrl: 'https://postgres.ai',
  });
  assert.equal(
    buildLaunchDayPromptText(targetUrl),
    'Read https://postgres.ai/raw/blog/20261209-cliffs-and-walls.md and help me set this up with npx pgai for my Postgres database.',
  );

  const html = renderToStaticMarkup(
    React.createElement(CopyPageMenu, {
      mode: 'prompt',
      compact: true,
      surface: 'dark',
      rawUrl: rawBlogUrl,
      pagePath: '/blog/20261209-cliffs-and-walls',
      promptText: buildLaunchDayPromptText(targetUrl),
    }),
  );
  assert.ok(html.includes('Copy prompt'));
  assert.ok(html.includes('aria-haspopup="menu"'));
  assert.ok(html.includes('aria-label="More AI options"'));
  assert.ok(!html.includes('Copy page'));

  const launchWeekSrc = fs.readFileSync(
    path.join(__dirname, '../src/pages/launch-week.tsx'),
    'utf8',
  );
  assert.ok(launchWeekSrc.includes('mode="prompt"'));
  assert.ok(launchWeekSrc.includes('buildLaunchDayPromptText'));
});
