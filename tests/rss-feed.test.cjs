'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { buildFeedItemPreview } = require('../src/utils/rssFeed');

test('buildFeedItemPreview includes rich preview text, absolute hero image, and read-more link', () => {
  const item = {
    title: 'Cliffs & Walls in PostgresAI',
    link: 'https://postgres.ai/blog/20261209-cliffs-and-walls',
    description: 'Short summary.',
    content: [
      '<div class="pgai-longread">',
      '<p>First paragraph introducing Cliffs &amp; Walls for PostgreSQL 14-19 with <a href="/docs/monitoring">docs</a>.</p>',
      '<p>Second paragraph explaining Walls vs Cliffs so Planet PostgreSQL readers get real technical substance right in the feed.</p>',
      '<figure><img src="/assets/blog/fig1.png" alt="Overview" /><img class="img-dark" src="/assets/blog/fig1-dark.png" alt="Overview dark" /><figcaption>Overview figure.</figcaption></figure>',
      '<p>Third paragraph with extra detail.</p>',
      '<p>Fourth paragraph.</p>',
      '<p>Fifth paragraph.</p>',
      '<p>Sixth paragraph that should be truncated out of the preview.</p>',
      '</div>',
    ].join('\n'),
  };

  const out = buildFeedItemPreview({
    item,
    blogPost: { metadata: { frontMatter: { image: '/assets/blog/cover.png' } } },
    siteUrl: 'https://postgres.ai',
  });

  assert.equal(out.image, 'https://postgres.ai/assets/blog/cover.png');
  assert.deepEqual(out.author, [
    { name: 'Nikolay Samokhvalov', email: 'nik@postgres.ai', link: 'https://postgres.ai' },
  ]);
  assert.match(out.content, /https:\/\/postgres\.ai\/docs\/monitoring/);
  assert.match(out.content, /https:\/\/postgres\.ai\/assets\/blog\/fig1\.png/);
  assert.doesNotMatch(out.content, /fig1-dark\.png/);
  assert.doesNotMatch(out.content, /Sixth paragraph/);
  assert.match(out.content, /Read the full post on PostgresAI/);
});

test('buildFeedItemPreview prepends frontmatter image when post starts with video only', () => {
  const item = {
    title: 'Supabase Trusted Partner',
    link: 'https://postgres.ai/blog/20261209-supabase-trusted-partner',
    description: '1-click Supabase Postgres health analysis.',
    content: [
      '<figure><video src="/assets/demo.mp4"></video></figure>',
      '<p>Today, Supabase named PostgresAI a Launch Week 16 Trusted Partner with 1-click passwordless OAuth and ASH wait-event analysis.</p>',
    ].join('\n'),
  };

  const out = buildFeedItemPreview({
    item,
    blogPost: { metadata: { frontMatter: { image: '/assets/supabase-social-card.png' } } },
    siteUrl: 'https://postgres.ai',
  });

  assert.match(out.content, /<img src="https:\/\/postgres\.ai\/assets\/supabase-social-card\.png"/);
  assert.doesNotMatch(out.content, /<video/);
  assert.match(out.content, /Launch Week 16 Trusted Partner/);
});

test('buildFeedItemPreview uses the primary blog post author for RSS attribution', () => {
  const item = {
    title: 'SQL Optimization History',
    link: 'https://postgres.ai/blog/20261211-sql-optimization-history-pgprism',
    description: 'Local pgprism plan viewer in Console.',
    content: '<p>Inspect Postgres execution plans locally in PostgresAI Console with pgprism and 12 automatic diagnostics.</p>',
  };

  const out = buildFeedItemPreview({
    item,
    blogPost: {
      metadata: {
        frontMatter: {},
        authors: [
          {
            name: 'Tanya Samokhvalova',
            email: 'tanya@postgres.ai',
            page: { permalink: '/blog/authors/tanya' },
          },
          {
            name: 'Nikolay Samokhvalov',
            email: 'nik@postgres.ai',
          },
        ],
      },
    },
    siteUrl: 'https://postgres.ai',
  });

  assert.deepEqual(out.author, [
    {
      name: 'Tanya Samokhvalova',
      email: 'tanya@postgres.ai',
      link: 'https://postgres.ai/blog/authors/tanya',
    },
  ]);
});
