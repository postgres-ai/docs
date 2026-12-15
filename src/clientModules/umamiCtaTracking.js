/** Delegated, best-effort CTA telemetry. Never send command arguments or URL queries. */
const PLANS = new Set(['starter', 'growth', 'scale', 'enterprise', 'dblab-2vcpu-8gib', 'dblab-4vcpu-16gib', 'dblab-8vcpu-32gib', 'dblab-enterprise'])
const COMMANDS = ['npx pgai@latest plan analyze', 'npx pgai@latest mcp install', 'npx pgai mcp install', 'npx pgai mon sql', 'npx pgai mon deploy', 'npx pgai skills', 'npx skills add', 'npx pgai']
const CONSOLE_PATHS = new Set(['/', '/addorg', '/get-started', '/login', '/signup'])

export function commandPrefix(value = '') {
  if (typeof value !== 'string') return null
  const text = value.split('\n').map(line => line.trim()).find(line => line.startsWith('npx ')) || ''
  return COMMANDS.find(prefix => text === prefix || text.startsWith(prefix + ' ') || text.startsWith(prefix + '\n')) || null
}

export function sanitizePath(value = '/') {
  const path = value.split(/[?#]/)[0].replace(/\/+$/, '') || '/'
  // Public content slugs only; redact encoded data, email addresses and opaque IDs.
  if (!/^\/[a-zA-Z0-9/_-]*$/.test(path) || /[a-f0-9]{24,}|[a-f0-9]{8}-[a-f0-9]{4}-|[A-Za-z0-9_-]{65,}/i.test(path)) return '/'
  return path.slice(0, 160)
}

/** Pure resolver: the caller supplies only the clicked control's attributes. */
export function resolveCtaEvent({ href = '', action, target, command, isButton = false, pathname = '/', origin = 'https://postgres.ai' } = {}) {
  const event = (eventName, value) => ({ eventName, data: { path: sanitizePath(pathname), target: value } })
  if (isButton && (action === 'npx_copy' || command)) {
    const prefix = commandPrefix(action === 'npx_copy' ? target : command)
    if (prefix) return event('cta_npx_copy', prefix)
  }
  let url
  try { url = new URL(href, origin) } catch { /* Invalid links are not tracked. */ }
  const web = url && ['https:', 'http:'].includes(url.protocol)
  const consoleLink = web && url.hostname === 'console.postgres.ai'
  // Public study briefs never count as a conversion, even with explicit attributes.
  if (consoleLink && url.pathname.startsWith('/shared/')) return null
  if (href && action === 'pricing_plan' && PLANS.has(target)) return event('cta_pricing_plan_click', target)
  const plan = consoleLink && url.pathname === '/get-started' && url.searchParams.get('plan')
  if (['starter', 'growth', 'scale'].includes(plan)) return event('cta_pricing_plan_click', plan)
  const internal = web && url.origin === origin
  if (internal && url.pathname.replace(/\/$/, '') === '/supabase') return event('cta_supabase_click', 'supabase_page')
  if (consoleLink && url.pathname === '/' && (url.searchParams.get('partner') || '').startsWith('supabase')) return event('cta_supabase_click', 'supabase_oauth')
  if (action === 'explain') return event('cta_explain_click', ['copy_agent_prompt', 'analyze'].includes(target) ? target : '/tools/explain')
  if (internal && url.pathname.startsWith('/tools/explain')) return event('cta_explain_click', '/tools/explain')
  if (consoleLink) {
    const path = url.pathname.replace(/\/+$/, '') || '/'
    return event('cta_console_click', CONSOLE_PATHS.has(path) ? path : '/')
  }
  return null
}

export function trackCtaClick(click, win = window) {
  try {
    const node = click.target?.closest ? click.target : click.target?.parentElement
    const control = node?.closest('button, a[href], [data-pgai-cta]')
    if (!control) return
    const isButton = control.tagName === 'BUTTON'
    // Only a direct sibling code node is a copy-row fallback, not arbitrary page text.
    const code = isButton && Array.from(control.parentElement?.children || []).find(el => el.tagName === 'CODE')
    const result = resolveCtaEvent({
      href: control.getAttribute('href') || '',
      action: control.getAttribute('data-pgai-cta'),
      target: control.getAttribute('data-pgai-target'),
      command: code?.textContent?.trim().startsWith('npx ') ? code.textContent.trim() : undefined, isButton,
      pathname: win.location.pathname, origin: win.location.origin,
    })
    if (result) win.umami?.track?.(result.eventName, result.data)
  } catch { /* Analytics must never break navigation or copy actions. */ }
}

if (typeof window !== 'undefined' && typeof document !== 'undefined') {
  document.addEventListener('click', trackCtaClick, true)
}
