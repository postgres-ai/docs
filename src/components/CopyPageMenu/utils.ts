export const DEFAULT_SITE_URL = 'https://postgres.ai';

export function normalizeSiteUrl(siteUrl?: string): string {
  const trimmed = (siteUrl || '').trim().replace(/\/+$/, '');
  if (!trimmed) {
    return DEFAULT_SITE_URL;
  }
  return trimmed;
}

export function resolveRawDocUrl(editUrl?: string | null): string | null {
  if (!editUrl) {
    return null;
  }
  const match = editUrl.match(/\/master\/docs\/(.+\.mdx?)$/);
  if (!match) {
    return null;
  }
  return `/raw/docs/${match[1].replace(/\.mdx$/, '.md')}`;
}

export function resolveRawBlogUrl(editUrl?: string | null): string | null {
  if (!editUrl) {
    return null;
  }
  const match = editUrl.match(/\/master\/blog\/(.+\.mdx?)$/);
  if (!match) {
    return null;
  }
  return `/raw/blog/${match[1].replace(/\.mdx$/, '.md')}`;
}

export function resolveRawBlogUrlFromPath(blogPath?: string | null): string | null {
  if (!blogPath) {
    return null;
  }
  const match = blogPath.match(/^\/blog\/([^/?#]+)\/?$/);
  if (!match) {
    return null;
  }
  return `/raw/blog/${match[1]}.md`;
}

export function buildAbsoluteUrl(pathOrUrl: string, siteUrl?: string): string {
  const value = (pathOrUrl || '').trim();
  if (/^https?:\/\//i.test(value)) {
    return value;
  }
  const base = normalizeSiteUrl(siteUrl);
  const normalizedPath = value.startsWith('/') ? value : `/${value}`;
  return `${base}${normalizedPath}`;
}

export function buildMarkdownOrPageUrl(options: {
  rawUrl?: string | null;
  pagePath?: string | null;
  siteUrl?: string;
}): string {
  const target = options.rawUrl || options.pagePath || '/';
  return buildAbsoluteUrl(target, options.siteUrl);
}

export function buildCopyPromptText(targetUrl: string): string {
  return `Read ${targetUrl} and help me apply this to my Postgres database.`;
}

export function buildLaunchDayPromptText(targetUrl: string): string {
  return `Read ${targetUrl} and help me set this up with npx pgai for my Postgres database.`;
}

export function buildChatGptUrl(targetUrl: string): string {
  const prompt = `Read from ${targetUrl} so I can ask questions about it.`;
  return `https://chatgpt.com/?q=${encodeURIComponent(prompt)}`;
}

export function buildClaudeUrl(targetUrl: string): string {
  const prompt = `Read from ${targetUrl} so I can ask questions about it.`;
  return `https://claude.ai/new?q=${encodeURIComponent(prompt)}`;
}

const SKIP_TAGS = new Set(['NAV', 'SCRIPT', 'STYLE', 'SVG', 'BUTTON', 'NOSCRIPT', 'IFRAME']);

function isSkippedElement(el: Element): boolean {
  if (SKIP_TAGS.has(el.tagName)) {
    return true;
  }
  if (el.getAttribute('aria-hidden') === 'true') {
    return true;
  }
  if (el.hasAttribute('data-copy-page-ignore')) {
    return true;
  }
  return false;
}

function inlineText(node: Node): string {
  if (node.nodeType === 3) {
    return (node.textContent || '').replace(/\s+/g, ' ');
  }
  if (node.nodeType !== 1) {
    return '';
  }
  const el = node as Element;
  if (isSkippedElement(el)) {
    return '';
  }
  const tag = el.tagName;
  if (tag === 'CODE') {
    const code = (el.textContent || '').trim();
    return code ? `\`${code}\`` : '';
  }
  if (tag === 'A') {
    const label = Array.from(el.childNodes).map(inlineText).join('').trim();
    const href = el.getAttribute('href');
    if (!label) {
      return '';
    }
    if (href && !href.startsWith('#')) {
      return `[${label}](${href})`;
    }
    return label;
  }
  if (tag === 'STRONG' || tag === 'B') {
    const inner = Array.from(el.childNodes).map(inlineText).join('').trim();
    return inner ? `**${inner}**` : '';
  }
  if (tag === 'EM' || tag === 'I') {
    const inner = Array.from(el.childNodes).map(inlineText).join('').trim();
    return inner ? `*${inner}*` : '';
  }
  if (tag === 'BR') {
    return '\n';
  }
  return Array.from(el.childNodes).map(inlineText).join('');
}

function blockMarkdown(node: Node): string {
  if (node.nodeType === 3) {
    return (node.textContent || '').trim();
  }
  if (node.nodeType !== 1) {
    return '';
  }
  const el = node as Element;
  if (isSkippedElement(el)) {
    return '';
  }
  const tag = el.tagName;

  if (/^H[1-6]$/.test(tag)) {
    const level = Number(tag[1]);
    const text = inlineText(el).trim();
    return text ? `${'#'.repeat(level)} ${text}` : '';
  }

  if (tag === 'PRE') {
    const codeEl = el.querySelector('code');
    const className = codeEl?.className || el.className || '';
    const langMatch = className.match(/language-([a-z0-9_-]+)/i);
    const lang = langMatch ? langMatch[1] : '';
    const code = (codeEl?.textContent ?? el.textContent ?? '').replace(/\n+$/, '');
    return `\`\`\`${lang}\n${code}\n\`\`\``;
  }

  if (tag === 'P') {
    return inlineText(el).trim();
  }

  if (tag === 'BLOCKQUOTE') {
    const inner = Array.from(el.childNodes)
      .map(blockMarkdown)
      .filter(Boolean)
      .join('\n\n');
    if (!inner) {
      return '';
    }
    return inner
      .split('\n')
      .map((line) => `> ${line}`)
      .join('\n');
  }

  if (tag === 'UL' || tag === 'OL') {
    const items = Array.from(el.children)
      .filter((child) => child.tagName === 'LI')
      .map((li, index) => {
        const text = inlineText(li).trim();
        if (!text) {
          return '';
        }
        const prefix = tag === 'OL' ? `${index + 1}. ` : '- ';
        return `${prefix}${text}`;
      })
      .filter(Boolean);
    return items.join('\n');
  }

  if (tag === 'TABLE') {
    const rows = Array.from(el.querySelectorAll('tr')).map((tr) =>
      Array.from(tr.querySelectorAll('th, td')).map((cell) =>
        inlineText(cell).replace(/\|/g, '\\|').trim(),
      ),
    );
    if (!rows.length) {
      return '';
    }
    const header = rows[0];
    const separator = header.map(() => '---');
    const lines = [
      `| ${header.join(' | ')} |`,
      `| ${separator.join(' | ')} |`,
      ...rows.slice(1).map((row) => `| ${row.join(' | ')} |`),
    ];
    return lines.join('\n');
  }

  return Array.from(el.childNodes)
    .map(blockMarkdown)
    .filter(Boolean)
    .join('\n\n');
}

export function extractDomMarkdown(root?: Element | null): string {
  const target =
    root ||
    (typeof document !== 'undefined'
      ? document.querySelector('article') || document.querySelector('main')
      : null);
  if (!target) {
    return '';
  }
  return blockMarkdown(target)
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}
