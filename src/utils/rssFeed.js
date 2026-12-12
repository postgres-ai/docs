'use strict';

const DEFAULT_MAX_TEXT_CHARS = 1400;
const DEFAULT_MAX_BLOCKS = 5;
const PLANET_SINGLE_AUTHOR = {
  name: 'Nikolay Samokhvalov',
  email: 'nik@postgres.ai',
  link: 'https://postgres.ai',
};

function escapeHtmlAttr(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function toAbsoluteUrl(rawUrl, siteUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return '';
  const trimmed = rawUrl.trim();
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  const base = String(siteUrl || 'https://postgres.ai').replace(/\/+$/, '');
  if (trimmed.startsWith('/')) return `${base}${trimmed}`;
  return `${base}/${trimmed}`;
}

function absolutizeLinks(html, siteUrl) {
  const base = String(siteUrl || 'https://postgres.ai').replace(/\/+$/, '');
  return html.replace(
    /\b(href|src)=("|')(\/(?!\/)[^"']*)\2/gi,
    (_, attr, quote, path) => `${attr}=${quote}${base}${path}${quote}`,
  );
}

function stripNonFeedTags(html) {
  return String(html || '')
    // Drop scripts, styles, SVGs, videos, print-only footnote refs, and dark-mode duplicate images
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, '')
    .replace(/<svg\b[^>]*>[\s\S]*?<\/svg>/gi, '')
    .replace(/<video\b[^>]*>[\s\S]*?<\/video>/gi, '')
    .replace(/<button\b[^>]*>[\s\S]*?<\/button>/gi, '')
    .replace(/<sup\b[^>]*class="[^"]*\bpgai-print-ref\b[^"]*"[^>]*>[\s\S]*?<\/sup>/gi, '')
    .replace(/<img\b[^>]*class="[^"]*\bimg-dark\b[^"]*"[^>]*>/gi, '')
    .replace(/<img\b[^>]*src="[^"]*-dark\.(?:png|jpe?g|webp)"[^>]*>/gi, '');
}

function plainTextLength(html) {
  return html
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim().length;
}

/**
 * Extract the first N meaningful HTML blocks (paragraphs, lists, blockquotes,
 * figures) up to a character budget so RSS readers and Planet PostgreSQL get a
 * rich, readable preview without shipping a multi-megabyte full-article feed.
 */
function extractPreviewHtml(rawHtml, { siteUrl, maxTextChars = DEFAULT_MAX_TEXT_CHARS, maxBlocks = DEFAULT_MAX_BLOCKS } = {}) {
  const cleaned = absolutizeLinks(stripNonFeedTags(rawHtml), siteUrl);
  const blockRegex = /<(p|ul|ol|blockquote|figure)\b[^>]*>[\s\S]*?<\/\1>/gi;
  const kept = [];
  let textChars = 0;
  let match;

  while ((match = blockRegex.exec(cleaned)) !== null) {
    const block = match[0].trim();
    const tag = match[1].toLowerCase();
    const len = plainTextLength(block);
    const hasImg = /<img\b/i.test(block);
    // Skip empty wrapper blocks and video-only figure captions (no <img>)
    if (len === 0 && !hasImg) continue;
    if (tag === 'figure' && !hasImg) continue;
    // Always keep at least 2 blocks; stop once budget or block cap is reached
    if (kept.length >= maxBlocks) break;
    if (kept.length >= 2 && textChars + len > maxTextChars && !hasImg) break;
    kept.push(block);
    textChars += len;
  }

  return kept.join('\n');
}

function buildFeedItemPreview({ item, blogPost, siteUrl }) {
  const fmImage = blogPost?.metadata?.frontMatter?.image || item.image || '';
  const absCoverImage = toAbsoluteUrl(fmImage, siteUrl);
  const rawHtml = item.content || '';
  let previewHtml = extractPreviewHtml(rawHtml, { siteUrl });

  // Fall back to description if content extraction produced too little text
  if (plainTextLength(previewHtml) < 80 && item.description) {
    const safeDesc = escapeHtmlAttr(item.description);
    previewHtml = `<p>${safeDesc}</p>${previewHtml ? `\n${previewHtml}` : ''}`;
  }

  // Ensure a clean hero image is present for Planet PostgreSQL and RSS readers
  if (absCoverImage && !/<img\b/i.test(previewHtml)) {
    const alt = escapeHtmlAttr(item.title || 'PostgresAI Blog');
    previewHtml = `<p><img src="${escapeHtmlAttr(absCoverImage)}" alt="${alt}" /></p>\n${previewHtml}`;
  }

  const link = item.link ? escapeHtmlAttr(item.link) : '';
  const readMore = link
    ? `\n<p><a href="${link}">Read the full post on PostgresAI &rarr;</a></p>`
    : '';

  const firstAuthor = Array.isArray(blogPost?.metadata?.authors)
    ? blogPost.metadata.authors.find((a) => a && a.name)
    : null;
  const feedAuthor = firstAuthor
    ? {
        name: firstAuthor.name,
        email: firstAuthor.email || PLANET_SINGLE_AUTHOR.email,
        link:
          toAbsoluteUrl(firstAuthor.url || firstAuthor.page?.permalink, siteUrl) ||
          PLANET_SINGLE_AUTHOR.link,
      }
    : PLANET_SINGLE_AUTHOR;

  return {
    ...item,
    // RSS 2.0 allows at most one <author> per <item>; attribute each item to its
    // primary post author and fall back to PLANET_SINGLE_AUTHOR when unset.
    author: [feedAuthor],
    image: absCoverImage || item.image,
    content: `${previewHtml}${readMore}`.trim(),
  };
}

module.exports = {
  buildFeedItemPreview,
  extractPreviewHtml,
  toAbsoluteUrl,
};
