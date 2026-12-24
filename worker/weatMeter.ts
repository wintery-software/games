// Measures how the server does as it runs Weat's world (weat.ts), and keeps it: src/weat/performance.ts says what.
//
// Every tick adds to a sample of five seconds in memory; those of the last minutes stay there, for the page to look on.
// Each minute the world goes on they are written as one row to a table of the world's own storage, each hour's rows as one
// more; the minutes are kept for two days, the hours for ninety.
//
// On Cloudflare the clock stands still while code runs (https://developers.cloudflare.com/workers/runtime-apis/performance/),
// so what a tick took is only known once a timer set at its end goes off. Neither can the memory be read there:
// `process.memoryUsage()` is all zeros in the runtime. Cloudflare tells it by its analytics (cloudflareUsage.ts), a local
// server by its inspector.

import { framesOf } from '../src/shared/errors'
import { DAY_MS, stretchOf, type TimeRange } from '../src/shared/timeRange'
import { type Counts, emptySample, everyStep, EVENTS_MOST, merged, type PerformanceEvent, HOUR_MS, HOURS_KEPT_DAYS, LIVE, MINUTE_MS, MINUTES_KEPT_DAYS, pointOf, type Sample, stepOf, STALL_MS, type Took, type WorldPerformance } from '../src/weat/performance'

const SAMPLE_MS = LIVE.stepMs
const RECENT_MOST = LIVE.spanMs / SAMPLE_MS
const KEPT_MS = { [MINUTE_MS]: MINUTES_KEPT_DAYS * DAY_MS, [HOUR_MS]: HOURS_KEPT_DAYS * DAY_MS }
/** The most events kept of a sample, whatever goes wrong in it, and of what an error says. */
const NOTED_MOST = 10
const TEXT_MOST = 300
const HEAP_WAIT_MS = 2000

type Sql = Pick<SqlStorage, 'exec' | 'databaseSize'>
/** Rows changed since the database was opened. (Reads none.) */
const CHANGED = 'SELECT total_changes() AS n'

const nothing = (): Required<Took> => ({ world: 0, save: 0, send: 0, hear: 0, land: 0 })

export type Watched = {
  sql: Sql
  counts: () => Counts
  /** The parts of the land with players on them. */
  parts: () => number[]
  /** On a local server: the clock goes on, and these can be asked for. */
  local: { db: D1Database; /** The address of its inspector, if it is known (DEV_INSPECTOR). */ inspector?: string } | null
}

export class Meter {
  readonly startedAt = Date.now()
  private open = emptySample(this.startedAt)
  private recent: Sample[] = []
  private minute: Sample[] = []
  /** When the last tick began; null: the world stands still. */
  private lastAt: number | null = null
  private began = 0
  private marked = 0
  private took = nothing()
  private rowsWas = 0
  private start: PerformanceEvent & { kind: 'start' } = { at: this.startedAt, kind: 'start' }
  private d1Was: number | null = null

  constructor(private watched: Watched) {
    watched.sql.exec('CREATE TABLE IF NOT EXISTS performance (step INTEGER, at INTEGER, sample TEXT NOT NULL, PRIMARY KEY (step, at)) WITHOUT ROWID')
    this.rowsWas = this.rows()
    this.note(this.start)
  }

  // ── What the world tells of itself ──

  /** A tick begins. */
  begin(now = Date.now()) {
    if (this.lastAt === null) {
      this.open.at = now
      void this.d1Rows()
    } else {
      if (now - this.open.at >= SAMPLE_MS) this.close(now)
      const gap = now - this.lastAt
      this.open.s += gap / 1000
      this.open.gapMs = Math.max(this.open.gapMs, gap)
      if (gap >= STALL_MS) {
        this.open.stalls++
        this.note({ at: now, kind: 'stall', ms: gap, took: this.watched.local && this.took })
      }
    }
    const { open } = this
    const counts = this.watched.counts()
    for (const [k, n] of Object.entries(counts) as [keyof Counts, number][]) open[k] = Math.max(open[k], n)
    this.lastAt = now
    this.began = this.marked = performance.now()
    this.took = nothing()
  }
  /** What has been done since the last word was this. */
  did(what: 'world' | 'save' | 'send') {
    const now = performance.now()
    this.took[what] += now - this.marked
    this.marked = now
  }
  /** It is over. */
  end() {
    const { began } = this
    const told = () => {
      const ms = Math.round(performance.now() - began)
      this.open.ticks[ms] = (this.open.ticks[ms] ?? 0) + 1
    }
    if (this.watched.local) told()
    else setTimeout(told, 0)
  }
  /** Between two ticks, so long went to this (ms). (Known where the clock goes on as code runs: on a local server.) */
  spent(what: 'hear' | 'land', ms: number) {
    this.took[what] += ms
  }
  /** The code that runs the world is of this commit. */
  runs(commit: string) {
    this.start.commit = commit
  }
  /** The world stands still from now on. */
  stop() {
    if (this.lastAt === null) return
    this.close(Date.now(), true)
    this.lastAt = null
  }
  heard(bytes: number) {
    this.open.heard++
    this.open.heardBytes += bytes
  }
  sent(bytes: number) {
    this.open.sent++
    this.open.sentBytes += bytes
  }
  saved(ms: number) {
    this.open.saveMs = Math.max(this.open.saveMs, ms)
  }
  failed(where: string, e: unknown) {
    this.open.errors++
    const stack = framesOf((e as Error | null)?.stack).join('\n')
    this.note({ at: Date.now(), kind: 'error', where, text: String(e).slice(0, TEXT_MOST), ...(stack && { stack }) })
  }
  private note(event: PerformanceEvent) {
    if (this.open.events.length >= NOTED_MOST) return
    // (The world is only being made as it begins.)
    const parts = event.kind === 'start' ? [] : this.watched.parts()
    this.open.events.push(parts.length ? { ...event, parts } : event)
  }

  // ── Keeping it ──

  private rows = () => this.watched.sql.exec<{ n: number }>(CHANGED).one().n
  private close(now: number, isLast = false) {
    const s = this.open
    this.open = emptySample(now)
    const rows = this.rows()
    s.rows = rows - this.rowsWas
    this.rowsWas = rows
    this.recent.push(s)
    if (this.recent.length > RECENT_MOST) this.recent.shift()
    this.minute.push(s)
    const looked = this.look(s)
    if (isLast || now - this.minute[0].at >= MINUTE_MS) {
      const minute = this.minute.splice(0)
      void looked.then(() => this.keep(minute, now)).catch((e) => console.warn('performance:', e))
    }
  }
  private keep(minute: readonly Sample[], now: number) {
    this.write(MINUTE_MS, merged(minute))
    const { sql } = this.watched
    // Each hour that is over, once: from the last there is on.
    const hour = Math.floor(now / HOUR_MS) * HOUR_MS
    const last = this.lastHour()
    if (last >= hour - HOUR_MS) return
    const over = everyStep(this.read(MINUTE_MS, last + HOUR_MS).filter((s) => s.at < hour), HOUR_MS)
    if (!over.length) return
    for (const s of over) this.write(HOUR_MS, s)
    for (const [step, ms] of Object.entries(KEPT_MS)) sql.exec('DELETE FROM performance WHERE step = ? AND at < ?', +step, now - ms)
  }
  private write = (step: number, s: Sample) => this.watched.sql.exec('INSERT OR REPLACE INTO performance (step, at, sample) VALUES (?, ?, ?)', step, s.at, JSON.stringify(s))
  private read = (step: number, from: number) =>
    this.watched.sql.exec<{ sample: string }>('SELECT sample FROM performance WHERE step = ? AND at >= ? ORDER BY at', step, from).toArray().map((r) => JSON.parse(r.sample) as Sample)
  /** The last hour told as one; long ago, if none is. */
  private lastHour = () => this.watched.sql.exec<{ at: number | null }>('SELECT MAX(at) AS at FROM performance WHERE step = ?', HOUR_MS).one().at ?? -HOUR_MS

  // ── What only a local server can be asked ──

  private async look(s: Sample) {
    const [heap, d1Rows] = await Promise.all([this.heap(), this.d1Rows()])
    Object.assign(s, { heap, d1Rows })
  }
  private async heap() {
    const inspector = this.watched.local?.inspector
    return inspector ? heapOf(inspector).catch(() => null) : null
  }
  /** Rows written to the database since this was last asked. */
  private async d1Rows() {
    const is = (await this.watched.local?.db.prepare(CHANGED).first<{ n: number }>().catch(() => null))?.n ?? null
    const was = this.d1Was
    this.d1Was = is
    // (Fewer than there were: it was opened again.)
    return is === null || was === null ? null : is < was ? is : is - was
  }

  // ── Telling it ──

  /** All that was noted since, in order. (The minutes go back MINUTES_KEPT_DAYS.) */
  events(from: number): PerformanceEvent[] {
    return [...this.read(MINUTE_MS, from - MINUTE_MS), ...this.minute, this.open].flatMap((s) => s.events).filter((e) => e.at >= from)
  }
  /** `range`: null: the last minutes, as finely as is known. */
  async tell(range: TimeRange | null): Promise<Omit<WorldPerformance, 'parts' | 'rises'>> {
    const now = Date.now()
    const { from, to } = range ? stretchOf(range, now) : { from: now - LIVE.spanMs, to: now }
    const stepMs = range ? stepOf({ from, to }, now) : LIVE.stepMs
    const isThen = (s: Sample) => s.at >= from && s.at < to
    let samples = this.recent.filter((s) => s.at >= from)
    if (range) {
      const hours = stepMs >= HOUR_MS ? this.read(HOUR_MS, from) : []
      samples = [...hours, ...this.read(MINUTE_MS, hours.length ? this.lastHour() + HOUR_MS : from), ...this.minute].filter(isThen)
    }
    const all = merged(samples)
    const isRunning = this.lastAt !== null
    return {
      now,
      from,
      to,
      stepMs,
      startedAt: this.startedAt,
      isRunning,
      counts: this.watched.counts(),
      heap: isRunning ? (this.recent.findLast((s) => s.heap !== null)?.heap ?? null) : await this.heap(),
      size: this.watched.sql.databaseSize,
      points: (range ? everyStep(samples, stepMs) : samples).map(pointOf),
      all: pointOf(all),
      // (Those of now too, that no sample is closed with yet.)
      events: [...all.events, ...this.open.events].filter((e) => e.at >= from && e.at <= to).slice(-EVENTS_MOST),
    }
  }
}

/** The memory a local server's code has in use, as its inspector has it (bytes): its objects, those of the runtime they stand for, and its buffers. */
async function heapOf(inspector: string): Promise<number | null> {
  const ws = (await fetch(inspector, { headers: { Upgrade: 'websocket' }, signal: AbortSignal.timeout(HEAP_WAIT_MS) })).webSocket
  if (!ws) return null
  ws.accept()
  try {
    return await new Promise<number | null>((done) => {
      setTimeout(() => done(null), HEAP_WAIT_MS)
      ws.addEventListener('close', () => done(null))
      ws.addEventListener('message', ({ data }) => {
        const { id, result } = JSON.parse(data as string) as { id?: number; result?: { usedSize: number; embedderHeapUsedSize: number; backingStorageSize: number } }
        if (id === 1) done(result ? result.usedSize + result.embedderHeapUsedSize + result.backingStorageSize : null)
      })
      ws.send(JSON.stringify({ id: 1, method: 'Runtime.getHeapUsage' }))
    })
  } finally {
    ws.close(1000)
  }
}
