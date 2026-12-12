import React, { useEffect, useRef, useState } from 'react'
import styles from './DblabEibCounter.module.css'

/*
 * DBLab live counters: hero proof point for /products/dblab_engine.
 *
 * Two values, each a pure function of the UTC clock:
 *
 *   branches(t) = floor(RATE_CLONES_PER_SECOND * (t - EPOCH_UTC_MS) / 1000)
 *   GiB(t)      = RATE_GIB_PER_SECOND * (t - EPOCH_UTC_MS) / 1000
 *
 * There is no stored state and no network call. Two page loads at the same
 * moment show the same values, and a reload can never show a smaller value.
 *
 * All units are binary (1 EiB = 1,024 PiB = 1,048,576 TiB). Never use
 * decimal units.
 *
 * Layout: 2 metrics (branches first, then data), 1 footer row, and
 * 1 collapsed panel. Do not add more visible numbers; details go into the
 * panel. Show aggregate values only.
 */

/** The counters are 0 at this moment: 2026-01-01 00:00:00 UTC. */
export const EPOCH_UTC_MS = Date.UTC(2026, 0, 1, 0, 0, 0)

/**
 * Branch (thin clone) creation rate from 2026 PostgresAI stats:
 * 132,169 clones in the first 335 days of 2026 (~0.00456637 per second).
 */
export const RATE_CLONES_PER_SECOND = 132169 / (335 * 86400)

/** Constant growth rate (~4 EiB per 365-day year, binary units). */
export const RATE_GIB_PER_SECOND = 138.24

/** Value shown in server-rendered HTML, before the browser clock takes over. */
const SNAPSHOT_UTC_MS = Date.UTC(2026, 11, 2, 0, 0, 0)

const GIB_PER_TIB = 1024
const GIB_PER_EIB = 1024 ** 3

const RATE_LABEL = `~${Math.round(RATE_GIB_PER_SECOND)} GiB/s`
const PANEL_ID = 'dblab-eib-counter-method'
const BRANCHES_LABEL_ID = 'dblab-eib-counter-branches'
const DATA_LABEL_ID = 'dblab-eib-counter-data'

function elapsedSecondsAt(nowMs: number): number {
  return Math.max(0, nowMs - EPOCH_UTC_MS) / 1000
}

/** Estimated number of branches created between the epoch and `nowMs`. */
export function estimateClonesAt(nowMs: number): number {
  // The small offset keeps exact multiples (for example, day 335) stable
  // against floating-point error.
  return Math.floor(elapsedSecondsAt(nowMs) * RATE_CLONES_PER_SECOND + 1e-6)
}

/** Estimated logical size cloned between the epoch and `nowMs`, in GiB. */
export function estimateGibAt(nowMs: number): number {
  return elapsedSecondsAt(nowMs) * RATE_GIB_PER_SECOND
}

function group(digits: string): string {
  return digits.replace(/\B(?=(\d{3})+(?!\d))/g, ',')
}

type CounterText = {
  /** Integer number of branches, for example "132,830". */
  clones: string
  /** Integer part and 2 decimals, for example "3.73". */
  eibHead: string
  /** The next 6 decimals. These are the digits that move. */
  eibTail: string
  /** Integer TiB, for example "3,918,100". */
  tib: string
}

function formatCounter(nowMs: number): CounterText {
  const gib = estimateGibAt(nowMs)
  const eib = (gib / GIB_PER_EIB).toFixed(8)
  const dot = eib.indexOf('.')
  return {
    clones: group(estimateClonesAt(nowMs).toFixed(0)),
    eibHead: eib.slice(0, dot + 3),
    eibTail: eib.slice(dot + 3),
    tib: group(Math.floor(gib / GIB_PER_TIB).toFixed(0)),
  }
}

const SNAPSHOT = formatCounter(SNAPSHOT_UTC_MS)

type Mode = 'server' | 'live' | 'static'

const Chevron = () => (
  <svg
    className={styles.chevron}
    width="10"
    height="10"
    viewBox="0 0 10 10"
    aria-hidden="true"
    focusable="false"
  >
    <path
      d="M1.5 3.25 5 6.75l3.5-3.5"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
)

export type DblabEibCounterProps = {
  className?: string
}

export const DblabEibCounter = ({ className }: DblabEibCounterProps) => {
  const rootRef = useRef<HTMLElement>(null)
  const clonesRef = useRef<HTMLSpanElement>(null)
  const eibHeadRef = useRef<HTMLSpanElement>(null)
  const eibTailRef = useRef<HTMLSpanElement>(null)
  const tibRef = useRef<HTMLSpanElement>(null)

  const [mode, setMode] = useState<Mode>('server')
  const [open, setOpen] = useState(false)
  // Text for screen readers. Set one time on mount; it does not tick.
  const [spoken, setSpoken] = useState<CounterText>(SNAPSHOT)

  useEffect(() => {
    let lastMs = Date.now()
    let frame = 0
    let visible = true
    let reduced = false

    // Write text nodes directly. A React render on each frame is not necessary.
    const paint = () => {
      // The values must never decrease, also if the system clock steps back.
      lastMs = Math.max(lastMs, Date.now())
      const text = formatCounter(lastMs)
      const set = (node: HTMLSpanElement | null, next: string) => {
        if (node && node.textContent !== next) node.textContent = next
      }
      set(clonesRef.current, text.clones)
      set(eibHeadRef.current, text.eibHead)
      set(eibTailRef.current, text.eibTail)
      set(tibRef.current, text.tib)
    }

    const tick = () => {
      paint()
      frame = window.requestAnimationFrame(tick)
    }

    const sync = () => {
      window.cancelAnimationFrame(frame)
      frame = 0
      if (reduced) {
        setMode('static')
        return
      }
      setMode('live')
      if (visible) frame = window.requestAnimationFrame(tick)
    }

    setSpoken(formatCounter(lastMs))
    paint()

    const query = window.matchMedia('(prefers-reduced-motion: reduce)')
    reduced = query.matches
    const onQueryChange = (event: MediaQueryListEvent) => {
      reduced = event.matches
      if (!reduced) paint()
      sync()
    }
    query.addEventListener('change', onQueryChange)

    // Do not run the loop while the counters are off screen.
    let observer: IntersectionObserver | undefined
    if (rootRef.current && 'IntersectionObserver' in window) {
      observer = new IntersectionObserver(([entry]) => {
        visible = entry.isIntersecting
        sync()
      })
      observer.observe(rootRef.current)
    }

    sync()

    return () => {
      window.cancelAnimationFrame(frame)
      query.removeEventListener('change', onQueryChange)
      observer?.disconnect()
    }
  }, [])

  return (
    <section
      ref={rootRef}
      className={[styles.root, className].filter(Boolean).join(' ')}
      data-mode={mode}
      aria-label="DBLab usage in 2026"
    >
      <div className={styles.card}>
        <div
          className={`${styles.metric} ${styles.lead}`}
          role="group"
          aria-labelledby={BRANCHES_LABEL_ID}
        >
          <div className={styles.label}>
            <span className={styles.dot} aria-hidden="true" />
            <span id={BRANCHES_LABEL_ID}>Branches created in 2026</span>
          </div>
          <div className={styles.counter} aria-hidden="true">
            <div className={styles.clones}>
              <span ref={clonesRef}>{SNAPSHOT.clones}</span>
            </div>
          </div>
          <span className={styles.srOnly}>
            About {spoken.clones} at page load. This is an estimate.
          </span>
          <div className={styles.note}>Based on PostgresAI stats</div>
        </div>

        <div
          className={styles.metric}
          role="group"
          aria-labelledby={DATA_LABEL_ID}
        >
          <div className={styles.label}>
            <span id={DATA_LABEL_ID}>Data cloned in 2026</span>
          </div>
          <div className={styles.counter} aria-hidden="true">
            <div className={styles.eib}>
              <span ref={eibHeadRef} className={styles.eibHead}>
                {SNAPSHOT.eibHead}
              </span>
              <span ref={eibTailRef} className={styles.eibTail}>
                {SNAPSHOT.eibTail}
              </span>
              <span className={styles.eibUnit}>EiB</span>
            </div>
            <div className={styles.tib}>
              (<span ref={tibRef}>{SNAPSHOT.tib}</span> TiB)
            </div>
          </div>
          <span className={styles.srOnly}>
            About {spoken.eibHead} EiB ({spoken.tib} TiB) at page load. This is
            an estimate.
          </span>
          <div className={styles.note}>
            {RATE_LABEL} · zero duplicated storage
          </div>
        </div>

        <div className={styles.footer}>
          <button
            type="button"
            className={styles.trigger}
            aria-expanded={open}
            aria-controls={PANEL_ID}
            onClick={() => setOpen((value) => !value)}
          >
            How it’s calculated
            <Chevron />
          </button>
        </div>

        <div id={PANEL_ID} className={styles.panel} hidden={!open}>
          <ul className={styles.list}>
            <li className={styles.item}>
              <strong className={styles.term}>Branches</strong>
              <span className={styles.desc}>
                Based on PostgresAI 2026 stats.
              </span>
            </li>
            <li className={styles.item}>
              <strong className={styles.term}>Data cloned</strong>
              <span className={styles.desc}>
                <span className={styles.num}>~4 EiB/year</span> (
                <span className={styles.num}>{RATE_LABEL}</span>), based on
                PostgresAI stats.{' '}
                <span className={styles.num}>
                  1 EiB = 1,024 PiB = 1,048,576 TiB
                </span>{' '}
                (logical clone size; copy-on-write shares unchanged blocks).
              </span>
            </li>
            <li className={styles.item}>
              <strong className={styles.term}>Clock</strong>
              <span className={styles.desc}>
                Both counters advance smoothly from{' '}
                <span className={styles.num}>2026-01-01 00:00 UTC</span> using
                2026 run-rates; they are estimates, not live streams.
              </span>
            </li>
          </ul>
        </div>
      </div>
    </section>
  )
}

export default DblabEibCounter
