import { commandPrefix } from '@site/src/clientModules/umamiCtaTracking'
import React, { useCallback, useEffect, useRef, useState } from 'react'
import Head from '@docusaurus/Head'
import Layout from '@theme/Layout'
import Link from '@docusaurus/Link'
import useDocusaurusContext from '@docusaurus/useDocusaurusContext'
import { HtmlClassNameProvider } from '@docusaurus/theme-common'
import CopyPageMenu from '@site/src/components/CopyPageMenu'
import {
  buildLaunchDayPromptText,
  buildMarkdownOrPageUrl,
  resolveRawBlogUrlFromPath,
} from '@site/src/components/CopyPageMenu/utils'
import { launchWeekData, launchWeek1Data, type LaunchWeekDay } from '@site/src/data/launchWeek'
import styles from './launch-week.module.css'

// Launch Week 2 window: Dec 7–11, 2026 (no exact daily drop hour promised)
const LAUNCH_DAY_DATES = [
  Date.UTC(2026, 11, 7, 8, 0, 0),
  Date.UTC(2026, 11, 8, 8, 0, 0),
  Date.UTC(2026, 11, 9, 8, 0, 0),
  Date.UTC(2026, 11, 10, 8, 0, 0),
  Date.UTC(2026, 11, 11, 8, 0, 0),
]
const LAUNCH_START_UTC = LAUNCH_DAY_DATES[0]
const LAUNCH_END_UTC = Date.UTC(2026, 11, 12, 8, 0, 0)
const DAY_MS = 86400000
const WEEK_SPAN_MS = 5 * DAY_MS

// Unscoped html class applied via HtmlClassNameProvider (SSR-rendered, removed on route change).
// Used by :global() rules in the module to darken the site chrome on this page only.
const CHROME_CLASS = 'lw2-chrome'

function formatDayEta(nowMs: number, dayIndex: number): string {
  const diffDays = Math.ceil((LAUNCH_DAY_DATES[dayIndex] - nowMs) / DAY_MS)
  if (diffDays <= 0) return 'unlocking today'
  if (diffDays === 1) return 'tomorrow'
  return `in ${diffDays} days`
}

// A WAL-style LSN that advances with real time: "2/" is timeline 2 (Launch Week 2).
function lsnAt(nowMs: number): string {
  const offset = Math.max(0, Math.floor((nowMs - Date.UTC(2026, 11, 1)) / 1000)) * 4096
  return `2/${offset.toString(16).toUpperCase().padStart(8, '0').slice(-8)}`
}

// WAL segment filename: timeline + log + segment, 8 hex chars each.
function segmentName(timeline: number, index: number): string {
  const hex = (n: number) => n.toString(16).toUpperCase().padStart(8, '0')
  return `${hex(timeline)}${hex(0)}${hex(index + 1)}`
}

// Deterministic pseudo-random bytes (mulberry32) so SSR and client markup match.
// The bytes are noise only: they encode nothing about the release.
function seededBytes(seed: number, count: number): string[] {
  let a = seed >>> 0
  const out: string[] = []
  for (let i = 0; i < count; i++) {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    const v = ((t ^ (t >>> 14)) >>> 0) & 0xff
    out.push(v.toString(16).padStart(2, '0'))
  }
  return out
}

const HEX_ROWS = 8
const HEX_COLS = 6

function hexLines(seed: number): string[] {
  const bytes = seededBytes(seed, HEX_ROWS * HEX_COLS)
  return Array.from({ length: HEX_ROWS }, (_, r) => {
    const offset = (r * HEX_COLS).toString(16).padStart(4, '0')
    return `${offset}  ${bytes.slice(r * HEX_COLS, (r + 1) * HEX_COLS).join(' ')}`
  })
}

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

const HEX_CHARS = '0123456789abcdef'

// Locked payload: a redacted hex dump that scrambles when you try to read it.
function SealedPayload({ seed }: { seed: number }) {
  const lines = useRef(hexLines(seed)).current
  const preRef = useRef<HTMLPreElement>(null)
  const frame = useRef<number | null>(null)

  const scramble = useCallback(() => {
    const el = preRef.current
    if (!el || prefersReducedMotion() || frame.current !== null) return
    const original = lines.join('\n')
    const startedAt = performance.now()
    const duration = 520
    const step = (t: number) => {
      const p = Math.min(1, (t - startedAt) / duration)
      // Bytes settle left to right, like a page being replayed; offsets never change.
      const settledCol = 6 + Math.floor(p * (HEX_COLS * 3))
      const next = lines
        .map((line) =>
          Array.from(line)
            .map((c, col) => (col < settledCol || c === ' ' ? c : HEX_CHARS[(Math.random() * 16) | 0]))
            .join(''),
        )
        .join('\n')
      el.textContent = next
      if (p < 1) {
        frame.current = requestAnimationFrame(step)
      } else {
        el.textContent = original
        frame.current = null
      }
    }
    frame.current = requestAnimationFrame(step)
  }, [lines])

  useEffect(
    () => () => {
      if (frame.current !== null) cancelAnimationFrame(frame.current)
    },
    [],
  )

  return (
    <div className={styles.payload} onPointerEnter={scramble} aria-hidden="true">
      <pre ref={preRef} className={styles.hex}>
        {lines.join('\n')}
      </pre>
      <div className={styles.redaction} />
    </div>
  )
}

function LockIcon() {
  return (
    <svg width="12" height="12" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <rect x="3" y="7.25" width="10" height="6.75" rx="1.5" stroke="currentColor" strokeWidth="1.4" />
      <path
        d="M5.25 7.25V5.25C5.25 3.73 6.48 2.5 8 2.5C9.52 2.5 10.75 3.73 10.75 5.25V7.25"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
    </svg>
  )
}

function CopyIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <rect x="5.5" y="5.5" width="8" height="8" rx="1.5" stroke="currentColor" strokeWidth="1.3" />
      <path
        d="M10.5 5.5V3.75C10.5 3.06 9.94 2.5 9.25 2.5H3.75C3.06 2.5 2.5 3.06 2.5 3.75V9.25C2.5 9.94 3.06 10.5 3.75 10.5H5.5"
        stroke="currentColor"
        strokeWidth="1.3"
      />
    </svg>
  )
}

function CheckIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path d="M3.25 8.5L6.5 11.75L12.75 4.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

// Interactive 60fps WAL-packet & page-grid particle field reacting to pointer motion.
function WalParticleField() {
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas || prefersReducedMotion()) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    let width = 0
    let height = 0
    let dpr = 1
    let rafId = 0
    let paused = false
    const pointer = { x: -9999, y: -9999, active: false }
    const ripples: Array<{ x: number; y: number; r: number; alpha: number }> = []

    interface Particle {
      x: number
      y: number
      vx: number
      vy: number
      size: number
      baseAlpha: number
      ember: boolean
    }

    let particles: Particle[] = []

    const init = () => {
      const rect = canvas.getBoundingClientRect()
      width = rect.width
      height = rect.height
      dpr = Math.min(window.devicePixelRatio || 1, 2)
      canvas.width = Math.max(1, Math.floor(width * dpr))
      canvas.height = Math.max(1, Math.floor(height * dpr))
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)

      const count = Math.min(88, Math.max(36, Math.floor((width * height) / 22000)))
      particles = Array.from({ length: count }, (_, i) => ({
        x: Math.random() * width,
        y: Math.random() * height,
        vx: 0.14 + Math.random() * 0.28,
        vy: (Math.random() - 0.5) * 0.16,
        size: i % 5 === 0 ? 2.1 : 1.35,
        baseAlpha: 0.14 + Math.random() * 0.28,
        ember: i % 4 === 0,
      }))
    }

    const onPointerMove = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect()
      pointer.x = e.clientX - rect.left
      pointer.y = e.clientY - rect.top
      pointer.active = pointer.x >= 0 && pointer.x <= width && pointer.y >= 0 && pointer.y <= height
    }

    const onPointerLeave = () => {
      pointer.active = false
    }

    const onClick = (e: MouseEvent) => {
      const rect = canvas.getBoundingClientRect()
      const x = e.clientX - rect.left
      const y = e.clientY - rect.top
      if (x >= 0 && x <= width && y >= 0 && y <= height) {
        ripples.push({ x, y, r: 6, alpha: 0.38 })
        if (ripples.length > 4) ripples.shift()
      }
    }

    const onVisibility = () => {
      paused = document.hidden
    }

    const draw = () => {
      if (!paused) {
        ctx.clearRect(0, 0, width, height)

        // Subtle ember pointer aura
        if (pointer.active) {
          const grad = ctx.createRadialGradient(pointer.x, pointer.y, 0, pointer.x, pointer.y, 210)
          grad.addColorStop(0, 'rgba(255, 97, 18, 0.085)')
          grad.addColorStop(0.55, 'rgba(255, 97, 18, 0.02)')
          grad.addColorStop(1, 'rgba(255, 97, 18, 0)')
          ctx.fillStyle = grad
          ctx.fillRect(0, 0, width, height)
        }

        // Click ripples
        for (let i = ripples.length - 1; i >= 0; i--) {
          const rp = ripples[i]
          rp.r += 3.2
          rp.alpha *= 0.955
          if (rp.alpha < 0.01) {
            ripples.splice(i, 1)
            continue
          }
          ctx.beginPath()
          ctx.arc(rp.x, rp.y, rp.r, 0, Math.PI * 2)
          ctx.strokeStyle = `rgba(255, 97, 18, ${rp.alpha.toFixed(3)})`
          ctx.lineWidth = 1
          ctx.stroke()
        }

        // Update & draw particles
        for (let i = 0; i < particles.length; i++) {
          const p = particles[i]
          let boost = 0

          if (pointer.active) {
            const dx = p.x - pointer.x
            const dy = p.y - pointer.y
            const dist = Math.hypot(dx, dy)
            if (dist < 170 && dist > 1) {
              const force = (170 - dist) / 170
              boost = force
              // Gentle orbital swirl + soft repulsion
              p.vx += ((dx / dist) * 0.09 - (dy / dist) * 0.035) * force
              p.vy += ((dy / dist) * 0.09 + (dx / dist) * 0.035) * force
            }
          }

          // Gentle drift back to calm WAL-stream velocity
          p.vx += (0.22 - p.vx) * 0.02
          p.vy *= 0.985
          p.x += p.vx
          p.y += p.vy

          if (p.x > width + 12) p.x = -12
          if (p.x < -12) p.x = width + 12
          if (p.y > height + 12) p.y = -12
          if (p.y < -12) p.y = height + 12

          // Connect nearby particles near pointer or ember hubs
          for (let j = i + 1; j < particles.length; j++) {
            const q = particles[j]
            const d = Math.hypot(p.x - q.x, p.y - q.y)
            if (d < 115) {
              const nearPtr =
                pointer.active &&
                (Math.hypot(p.x - pointer.x, p.y - pointer.y) < 190 ||
                  Math.hypot(q.x - pointer.x, q.y - pointer.y) < 190)
              const alpha = (1 - d / 115) * (nearPtr ? 0.28 : 0.065)
              ctx.beginPath()
              ctx.moveTo(p.x, p.y)
              ctx.lineTo(q.x, q.y)
              ctx.strokeStyle = nearPtr
                ? `rgba(255, 97, 18, ${alpha.toFixed(3)})`
                : `rgba(255, 255, 255, ${alpha.toFixed(3)})`
              ctx.lineWidth = nearPtr ? 0.9 : 0.6
              ctx.stroke()
            }
          }

          const alpha = Math.min(0.95, p.baseAlpha + boost * 0.65)
          ctx.beginPath()
          ctx.arc(p.x, p.y, p.size + boost * 1.1, 0, Math.PI * 2)
          ctx.fillStyle =
            p.ember || boost > 0.25
              ? `rgba(255, 97, 18, ${alpha.toFixed(3)})`
              : `rgba(241, 245, 249, ${alpha.toFixed(3)})`
          ctx.fill()
        }
      }

      rafId = window.requestAnimationFrame(draw)
    }

    init()
    rafId = window.requestAnimationFrame(draw)
    window.addEventListener('resize', init)
    window.addEventListener('pointermove', onPointerMove, { passive: true })
    window.addEventListener('pointerleave', onPointerLeave)
    window.addEventListener('click', onClick)
    document.addEventListener('visibilitychange', onVisibility)

    return () => {
      window.cancelAnimationFrame(rafId)
      window.removeEventListener('resize', init)
      window.removeEventListener('pointermove', onPointerMove)
      window.removeEventListener('pointerleave', onPointerLeave)
      window.removeEventListener('click', onClick)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [])

  return <canvas ref={canvasRef} className={styles.particleCanvas} aria-hidden="true" />
}

const PRE_LAUNCH_TABS = [
  {
    id: 'skills',
    label: 'Agent skill',
    command: 'npx pgai skills',
    note: 'Installs the PostgresAI skill offline for Claude Code, Codex, Cursor, OpenCode, Google Antigravity, and other .agents/skills agents.',
  },
  {
    id: 'cli',
    label: 'CLI',
    command: 'npx pgai --help',
    note: 'Run the pgai CLI directly (no global install) for PostgresAI monitoring, diagnostics, and SQL telemetry from your terminal.',
  },
  {
    id: 'mcp',
    label: 'MCP',
    command: 'npx pgai mcp install',
    note: 'Connect PostgresAI 19-tool MCP server directly to Claude Code, Antigravity, Codex, Cursor, or OpenCode.',
  },
  {
    id: 'console',
    label: 'Web UI',
    command: 'https://console.postgres.ai',
    note: 'Connect a Postgres cluster in your browser and explore live monitoring dashboards in PostgresAI Console.',
  },
] as const

type TabId = (typeof PRE_LAUNCH_TABS)[number]['id']

const HEADLINE = ['Launch', 'Week 2']

function LaunchWeekPage() {
  const { siteConfig } = useDocusaurusContext()
  // null until mounted: the server and the first client render produce identical markup.
  const [now, setNow] = useState<number | null>(null)
  const [showArchive, setShowArchive] = useState(false)
  const [activeTab, setActiveTab] = useState<TabId>('skills')
  const [copiedId, setCopiedId] = useState<string | null>(null)
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([])

  useEffect(() => {
    const tick = () => setNow(Date.now())
    tick()
    const timer = window.setInterval(tick, 1000)
    return () => window.clearInterval(timer)
  }, [])

  const status: 'pending' | 'upcoming' | 'live' | 'ended' =
    now === null ? 'pending' : now < LAUNCH_START_UTC ? 'upcoming' : now <= LAUNCH_END_UTC ? 'live' : 'ended'
  const liveDay = now === null ? 0 : Math.min(5, Math.max(1, Math.floor((now - LAUNCH_START_UTC) / DAY_MS) + 1))
  const progress = now === null ? 0 : Math.min(1, Math.max(0, (now - LAUNCH_START_UTC) / WEEK_SPAN_MS))
  const unlockedCount = launchWeekData.filter((d) => !d.isLocked).length
  const nextSealedIndex = launchWeekData.findIndex((d) => d.isLocked)
  const currentTab = PRE_LAUNCH_TABS.find((t) => t.id === activeTab) ?? PRE_LAUNCH_TABS[0]

  const handleCopy = (id: string, text: string) => {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(text).then(() => {
        setCopiedId(id)
        window.setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1800)
      })
    }
  }

  const handleTabKey = (e: React.KeyboardEvent<HTMLButtonElement>, index: number) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return
    e.preventDefault()
    const dir = e.key === 'ArrowRight' ? 1 : -1
    const next = (index + dir + PRE_LAUNCH_TABS.length) % PRE_LAUNCH_TABS.length
    setActiveTab(PRE_LAUNCH_TABS[next].id)
    tabRefs.current[next]?.focus()
  }

  const handlePointerMove = (e: React.PointerEvent<HTMLElement>) => {
    const rect = e.currentTarget.getBoundingClientRect()
    e.currentTarget.style.setProperty('--mx', `${e.clientX - rect.left}px`)
    e.currentTarget.style.setProperty('--my', `${e.clientY - rect.top}px`)
  }

  const renderSegment = (day: LaunchWeekDay, index: number) => {
    const isToday = status === 'live' && liveDay === index + 1
    const className = [
      styles.segment,
      day.isLocked ? styles.segmentLocked : styles.segmentOpen,
      index === nextSealedIndex ? styles.segmentNext : '',
      isToday ? styles.segmentToday : '',
    ].join(' ')

    return (
      <li key={`lw2-${index}`} className={className} onPointerMove={handlePointerMove}>
        <div className={styles.segHead}>
          <span className={styles.segDay}>Day {index + 1}</span>
          <span className={styles.segDate}>
            {day.day.slice(0, 3)} {day.date}
          </span>
        </div>
        <div className={styles.segFile} title="WAL segment name: timeline 2, segment for this day">
          {segmentName(2, index)}
        </div>

        {day.isLocked ? (
          <>
            <SealedPayload seed={0x2a0 + index * 7919} />
            <div className={styles.segFoot}>
              <span className={styles.sealed}>
                <LockIcon />
                Sealed
              </span>
              <span className={styles.segEta}>
                {now === null ? day.date : formatDayEta(now, index)}
              </span>
            </div>
          </>
        ) : (
          <div className={styles.release}>
            <h3 className={styles.releaseTitle}>{day.mainRelease}</h3>
            {day.description && <p className={styles.releaseDesc}>{day.description}</p>}
            {day.blogPost.url && (() => {
              const rawBlogUrl = resolveRawBlogUrlFromPath(day.blogPost.url)
              const targetUrl = buildMarkdownOrPageUrl({
                rawUrl: rawBlogUrl,
                pagePath: day.blogPost.url,
                siteUrl: siteConfig?.url,
              })
              return (
                <div className={styles.releaseActions}>
                  <Link to={day.blogPost.url} className={styles.readLink}>
                    Read the announcement
                  </Link>
                  <CopyPageMenu
                    mode="prompt"
                    compact
                    surface="dark"
                    rawUrl={rawBlogUrl}
                    pagePath={day.blogPost.url}
                    promptText={buildLaunchDayPromptText(targetUrl)}
                    align={index >= 3 ? 'right' : 'left'}
                  />
                </div>
              )
            })()}
            {day.minorReleases.length > 0 && (
              <div className={styles.minorBlock}>
                <span className={styles.minorLabel}>Also launched</span>
                <ul className={styles.minorList}>
                  {day.minorReleases.map((release, rIdx) => (
                    <li key={rIdx}>
                      {typeof release === 'string' ? (
                        release
                      ) : release.blogPost?.url ? (
                        <Link to={release.blogPost.url} className={styles.minorLink}>
                          {release.name}
                        </Link>
                      ) : (
                        release.name
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </li>
    )
  }

  return (
    <HtmlClassNameProvider className={CHROME_CLASS}>
      <Layout
        title="Launch Week 2 (Dec 7–11, 2026)"
        description="PostgresAI Launch Week 2 runs December 7–11, 2026. Five days of cutting-edge Postgres launches for teams moving fast with AI."
      >
        <Head>
          <meta property="og:image" content="https://postgres.ai/img/og-launch-week-2.png" />
          <meta property="og:image:width" content="1200" />
          <meta property="og:image:height" content="630" />
          <meta
            property="og:image:alt"
            content="PostgresAI Launch Week 2 — December 7–11, 2026. Five days of cutting-edge Postgres launches for teams moving fast with AI."
          />
          <meta name="twitter:title" content="PostgresAI Launch Week 2 (Dec 7–11, 2026)" />
          <meta name="twitter:description" content="Five days of cutting-edge Postgres launches for teams moving fast with AI." />
          <meta name="twitter:image" content="https://postgres.ai/img/og-launch-week-2.png" />
          <meta name="twitter:image:alt" content="PostgresAI Launch Week 2 — December 7–11, 2026." />
        </Head>

        <main className={styles.page}>
          <WalParticleField />
          <div className={styles.inner}>
            {/* Hero */}
            <section className={styles.hero}>
              <p className={styles.dateline}>
                <span className={styles.tl}>PostgresAI</span>
                <span>December 7–11, 2026</span>
                <span>Unlocks daily</span>
              </p>

              <h1 className={styles.headline} aria-label="Launch Week 2">
                {HEADLINE.map((line, li) => (
                  <span key={line} className={styles.headlineLine} aria-hidden="true">
                    {Array.from(line).map((ch, ci) => (
                      <span
                        key={ci}
                        className={styles.glyph}
                        style={{ '--i': li * 7 + ci } as React.CSSProperties}
                      >
                        {ch === ' ' ? ' ' : ch}
                      </span>
                    ))}
                  </span>
                ))}
              </h1>

              <div className={styles.heroBase}>
                <p className={styles.lede}>
                  Five days of cutting-edge Postgres launches for engineers and teams moving fast
                  with AI. Every day unlocks a flagship release plus 1–3 extra drops.
                </p>

                <div className={styles.clock} aria-live="polite">
                  {status === 'live' ? (
                    <>
                      <span className={styles.clockLabel}>Live now</span>
                      <span className={styles.clockValue}>Day {liveDay} of 5</span>
                    </>
                  ) : status === 'ended' ? (
                    <>
                      <span className={styles.clockLabel}>Launch Week 2 is complete</span>
                      <span className={styles.clockValue}>
                        {unlockedCount}/{launchWeekData.length}
                      </span>
                    </>
                  ) : (
                    <>
                      <span className={styles.clockLabel}>Timeline 2 starts</span>
                      <span className={styles.clockValue}>Dec 7</span>
                    </>
                  )}
                </div>
              </div>

              <div className={styles.actions}>
                <a
                  href="https://x.com/postgres_ai"
                  target="_blank"
                  rel="noopener noreferrer"
                  className={styles.primaryBtn}
                >
                  Follow @postgres_ai on X
                </a>
                <a
                  href="https://www.linkedin.com/company/postgres-ai"
                  target="_blank"
                  rel="noopener noreferrer"
                  className={styles.ghostBtn}
                >
                  Follow on LinkedIn
                </a>
              </div>
            </section>

            {/* The stage: five WAL segments on timeline 2 */}
            <section className={styles.stage} aria-labelledby="lw2-schedule-heading">
              <div className={styles.stageHead}>
                <h2 id="lw2-schedule-heading" className={styles.stageTitle}>
                  Five days of launches
                </h2>
                <span className={styles.stageMeta}>
                  {unlockedCount} of {launchWeekData.length} days unsealed
                </span>
              </div>

              <div className={styles.timeline}>
                <ol className={styles.segments}>{launchWeekData.map(renderSegment)}</ol>
                <div
                  className={`${styles.head} ${now === null ? '' : styles.headReady}`}
                  style={{ '--p': progress } as React.CSSProperties}
                  aria-hidden="true"
                >
                  <span className={styles.headTag}>
                    {now === null ? 'lsn 2/--------' : `lsn ${lsnAt(now)}`}
                  </span>
                </div>
              </div>
            </section>

            {/* Try today */}
            <section className={styles.console} aria-labelledby="lw2-dock-heading">
              <div className={styles.consoleIntro}>
                <h2 id="lw2-dock-heading" className={styles.consoleTitle}>
                  {status === 'pre' ? 'Try PostgresAI before Day 1' : 'Try PostgresAI today'}
                </h2>
                <p className={styles.consoleNote}>{currentTab.note}</p>
              </div>

              <div className={styles.terminal}>
                <div className={styles.tabs} role="tablist" aria-label="Ways to start">
                  {PRE_LAUNCH_TABS.map((tab, i) => (
                    <button
                      key={tab.id}
                      ref={(el) => {
                        tabRefs.current[i] = el
                      }}
                      type="button"
                      role="tab"
                      id={`lw2-tab-${tab.id}`}
                      aria-selected={activeTab === tab.id}
                      aria-controls="lw2-tabpanel"
                      tabIndex={activeTab === tab.id ? 0 : -1}
                      className={`${styles.tab} ${activeTab === tab.id ? styles.tabActive : ''}`}
                      onClick={() => setActiveTab(tab.id)}
                      onKeyDown={(e) => handleTabKey(e, i)}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                <div
                  id="lw2-tabpanel"
                  role="tabpanel"
                  aria-labelledby={`lw2-tab-${activeTab}`}
                  className={styles.prompt}
                  key={activeTab}
                >
                  <span className={styles.promptSigil} aria-hidden="true">
                    {activeTab === 'console' ? 'open' : '$'}
                  </span>
                  <code className={styles.promptCmd}>{currentTab.command}</code>
                  {activeTab === 'console' ? (
                    <a
                      href={currentTab.command}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={styles.promptAction}
                    >
                      Open Console
                    </a>
                  ) : (
                    <button
                      type="button"
                      className={styles.promptAction}
                      data-pgai-cta={commandPrefix(currentTab.command) ? "npx_copy" : undefined}
                      data-pgai-target={commandPrefix(currentTab.command) || undefined}
                      onClick={() => handleCopy(currentTab.id, currentTab.command)}
                      aria-label={`Copy ${currentTab.command}`}
                    >
                      {copiedId === currentTab.id ? <CheckIcon /> : <CopyIcon />}
                      <span>{copiedId === currentTab.id ? 'Copied' : 'Copy'}</span>
                    </button>
                  )}
                </div>
              </div>
            </section>

            {/* Archive: timeline 1 */}
            <section className={styles.archive} aria-labelledby="lw1-archive-heading">
              <button
                type="button"
                className={styles.archiveToggle}
                onClick={() => setShowArchive((prev) => !prev)}
                aria-expanded={showArchive}
                aria-controls="lw1-archive-body"
              >
                <span id="lw1-archive-heading" className={styles.archiveTitle}>
                  Launch Week 1, July 21–25, 2025
                </span>
                <span className={styles.archiveHint}>{showArchive ? 'Hide releases' : 'Show 5 releases'}</span>
                <span className={styles.archiveIcon} aria-hidden="true" />
              </button>

              <div
                id="lw1-archive-body"
                className={`${styles.archiveBody} ${showArchive ? styles.archiveOpen : ''}`}
              >
                <div className={styles.archiveClip}>
                  <ol className={styles.ledger}>
                    {launchWeek1Data.map((day, index) => (
                      <li key={`lw1-${index}`} className={styles.ledgerRow}>
                        <span className={styles.ledgerWhen}>
                          <span>Day {index + 1}</span>
                          <span className={styles.ledgerDate}>
                            {day.day.slice(0, 3)} {day.date}
                          </span>
                        </span>
                        <span className={styles.ledgerMain}>
                          {day.blogPost.url ? (
                            <Link to={day.blogPost.url} className={styles.ledgerTitle}>
                              {day.mainRelease}
                            </Link>
                          ) : (
                            <span className={styles.ledgerTitle}>{day.mainRelease}</span>
                          )}
                          {day.description && <span className={styles.ledgerDesc}>{day.description}</span>}
                        </span>
                        <span className={styles.ledgerExtra}>
                          {day.minorReleases.map((release, rIdx) =>
                            typeof release === 'string' ? (
                              <span key={rIdx}>{release}</span>
                            ) : release.blogPost?.url ? (
                              <Link key={rIdx} to={release.blogPost.url} className={styles.minorLink}>
                                {release.name}
                              </Link>
                            ) : (
                              <span key={rIdx}>{release.name}</span>
                            ),
                          )}
                        </span>
                      </li>
                    ))}
                  </ol>
                </div>
              </div>
            </section>
          </div>
        </main>
      </Layout>
    </HtmlClassNameProvider>
  )
}

export default LaunchWeekPage
