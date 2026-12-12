// Example data for the "investigating a spike" block. It is not measured
// data: a steady 20-30 active sessions, then an incident that peaks at 262
// at 14:36. The chart and the shell pane read the same numbers, so they
// cannot disagree.

export type WaitKey = 'cpu' | 'io' | 'client' | 'lwlock' | 'lock'

export const WAITS: { key: WaitKey; type: string; event: string }[] = [
  { key: 'cpu', type: 'CPU*', event: 'CPU*' },
  { key: 'io', type: 'IO', event: 'DataFileRead' },
  { key: 'client', type: 'Client', event: 'ClientRead' },
  { key: 'lwlock', type: 'LWLock', event: 'LockManager' },
  { key: 'lock', type: 'Lock', event: 'transactionid' },
]

export type Bucket = Record<WaitKey, number>

export const PEAK: Bucket = { cpu: 31, io: 14, client: 8, lwlock: 38, lock: 171 }
export const PEAK_TOTAL = 262
export const PEAK_INDEX = 48 // 13:00 + 48 x 2 min = 14:36
export const BUCKETS = 90 // 3 hours, one bar per 2 minutes
export const Y_MAX = 300

// The incident, bar by bar: [cpu, io, client, lwlock, lock]. The rise takes
// 4 minutes, and the lock waits come first. Then the blocker is gone, the
// waiters wake up together, and LWLock and CPU carry the load down, with a
// second, smaller wave at 14:50. The bar at PEAK_INDEX is PEAK.
const INCIDENT: Record<number, [number, number, number, number, number]> = {
  46: [15, 5, 3, 3, 38],
  47: [19, 7, 5, 12, 125],
  48: [PEAK.cpu, PEAK.io, PEAK.client, PEAK.lwlock, PEAK.lock],
  49: [38, 15, 8, 54, 128],
  50: [44, 17, 7, 61, 82],
  51: [47, 18, 6, 58, 57],
  52: [41, 14, 5, 37, 32],
  53: [36, 11, 4, 24, 22],
  54: [39, 12, 4, 29, 34],
  55: [42, 13, 5, 33, 41],
  56: [35, 10, 4, 21, 22],
  57: [28, 8, 3, 12, 10],
  58: [22, 7, 3, 7, 5],
  59: [19, 6, 3, 4, 5],
}

// Small fixed generator, so the server and the browser draw the same bars.
// The baseline stays between 20 and 30 sessions.
function series(): Bucket[] {
  let seed = 20261112
  const rnd = (n: number) => {
    seed = (seed * 1103515245 + 12345) % 2147483648
    return seed % n
  }
  const out: Bucket[] = []
  for (let i = 0; i < BUCKETS; i++) {
    const base: Bucket = { cpu: 13 + rnd(5), io: 4 + rnd(3), client: 2 + rnd(2), lwlock: 1 + rnd(2), lock: rnd(3) }
    const row = INCIDENT[i]
    out.push(row ? { cpu: row[0], io: row[1], client: row[2], lwlock: row[3], lock: row[4] } : base)
  }
  return out
}

export const SERIES = series()

// The sessions that wait for Lock:transactionid at the peak, per query ID.
// The three largest hold 171 sessions, which is the Lock row above.
export const LOCK_QUERIES: [string, number][] = [
  ['-7514152763537218973', 148],
  ['-2835399305386018931', 19],
  ['-370359998942231564', 4],
]

// Plain tabular output in the form of `npx pgai mon sql` (renderSql in the
// postgresai CLI): header, rows, 2-space gaps, then a blank line and the row count.
export function sqlTable(columns: string[], rows: (string | number)[][]): string {
  const cells = rows.map((r) => r.map(String))
  const widths = columns.map((c, i) => Math.max(c.length, ...cells.map((r) => r[i].length)))
  const line = (r: string[]) => r.map((v, i) => v.padEnd(widths[i])).join('  ').trimEnd()
  return [line(columns), ...cells.map(line), '', `${rows.length} ${rows.length === 1 ? 'row' : 'rows'}`].join('\n')
}

export const BY_EVENT = sqlTable(
  ['wait_event', 'sessions'],
  [...WAITS]
    .sort((a, b) => PEAK[b.key] - PEAK[a.key])
    .map((w) => [w.type === w.event ? w.event : `${w.type}:${w.event}`, PEAK[w.key]]),
)

export const BY_QUERY = sqlTable(['query_id', 'sessions'], LOCK_QUERIES)

// Who blocks them: pgwatch_lock_waits_blocker_tx_ms labels each blocked session
// with the blocker's query ID; the value is the blocker's transaction age in ms.
// At 14:36, lock waits have been building since 14:32 (bucket 46), so the
// blocker transaction opened at 14:31:46 (~4m 14s = 254120 ms before 14:36).
export const BLOCKER: [string, number] = ['3018945720344115117', 254120]

export const BLOCKER_SECONDS = Math.round(BLOCKER[1] / 1000)
export const BLOCKER_DURATION = `${Math.floor(BLOCKER_SECONDS / 60)}m ${BLOCKER_SECONDS % 60}s`

export const BY_BLOCKER = sqlTable(['blocker_query_id', 'tx_ms'], [BLOCKER])

// Normalized blocker query text from the `query_text_names` DuckDB view.
export const BLOCKER_TEXT = 'update orders set status = $1 where id = $2'

export const BY_TEXT = sqlTable(['query'], [[BLOCKER_TEXT]])
