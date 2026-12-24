// How the server that runs Weat's world does: what is measured there (worker/weatMeter.ts), how several stretches of time
// are told as one, and from when on a figure is trouble. It is read on the admin page (components/WeatAdminPerformance.tsx),
// beside what Cloudflare itself tells of the account (worker/cloudflareUsage.ts).

import { DAY_MS, type Stretch } from '../shared/timeRange'
import type { Rises } from './zones'

/** What a tick's time went to: the world, writing it down, and telling the players; and, until the next one, hearing them, and reading parts of the land. (ms) (Those two were not measured before 2026-12-24.) */
export type Took = { world: number; save: number; send: number; hear?: number; land?: number }
/** `stall`: `ms` between the beginnings of two ticks, and what it went to, where that can be known. `error`: with where in the code. `start`: the world was loaded, by the code of which commit. */
export type PerformanceEvent = { at: number; /** The parts of the land (by their place among LAND_PARTS) with players on them then; none told: there were none, or it was not known. */ parts?: number[] } & ({ kind: 'stall'; ms: number; took: Took | null } | { kind: 'error'; where: string; text: string; stack?: string } | { kind: 'start'; commit?: string })

/** What there is, the most of it at once. */
export type Counts = { players: number; robots: number; cars: number; lying: number; squares: number }
type Told = Counts & {
  /** When it began (ms), and for how long the world went on in it (s): with nobody there it stands still. */
  at: number
  s: number
  /** The longest there was between the beginnings of two ticks, and that writing the world down took (ms). */
  gapMs: number
  saveMs: number
  /** How often that was so long that the world lost time (STALL_MS). */
  stalls: number
  /** Rows written to the world's own storage, and to the database (of all the site); null: not known. */
  rows: number
  d1Rows: number | null
  heard: number
  heardBytes: number
  sent: number
  sentBytes: number
  errors: number
  /** The memory in use (bytes); null: not known. */
  heap: number | null
}
/** What was measured in a stretch of time. `ticks`: how many took so many ms (the clock knows whole ones only). */
export type Sample = Told & { ticks: Record<number, number>; events: PerformanceEvent[] }
/** The same, as it is read: ms that half of the ticks, and 95 in 100, took at the most; the longest; and the share of them that took too long. */
export type Point = Told & { p50: number; p95: number; maxMs: number; over: number }

/** The world goes on every so often (ms): a tick that takes longer is late. */
export const TICK_MS = 100
/** So long between two ticks, and the world has lost time: it makes up for no more (ms). */
export const STALL_MS = 300
/** What Cloudflare gives a Worker, whatever its plan: https://developers.cloudflare.com/workers/platform/limits/#memory */
export const HEAP_MOST = 128 * 1024 * 1024

export const emptySample = (at: number): Sample => ({ at, s: 0, ticks: {}, gapMs: 0, saveMs: 0, stalls: 0, rows: 0, d1Rows: null, heard: 0, heardBytes: 0, sent: 0, sentBytes: 0, errors: 0, heap: null, players: 0, robots: 0, cars: 0, lying: 0, squares: 0, events: [] })

const SUMS = ['s', 'stalls', 'rows', 'heard', 'heardBytes', 'sent', 'sentBytes', 'errors'] as const
const MOSTS = ['gapMs', 'saveMs', 'players', 'robots', 'cars', 'lying', 'squares'] as const
/** The most events kept of a stretch: the last ones. */
export const EVENTS_MOST = 100

/** Several stretches as one. */
export function merged(samples: readonly Sample[]): Sample {
  const all = emptySample(samples[0]?.at ?? 0)
  for (const s of samples) {
    for (const k of SUMS) all[k] += s[k]
    for (const k of MOSTS) all[k] = Math.max(all[k], s[k])
    if (s.d1Rows !== null) all.d1Rows = (all.d1Rows ?? 0) + s.d1Rows
    if (s.heap !== null) all.heap = Math.max(all.heap ?? 0, s.heap)
    for (const [ms, n] of Object.entries(s.ticks)) all.ticks[+ms] = (all.ticks[+ms] ?? 0) + n
  }
  all.events = samples.flatMap((s) => s.events).slice(-EVENTS_MOST)
  return all
}
/** Stretches one after another, as one for every `stepMs`. */
export function everyStep(samples: readonly Sample[], stepMs: number): Sample[] {
  const steps = Map.groupBy(samples, (s) => Math.floor(s.at / stepMs) * stepMs)
  return [...steps].map(([at, some]) => ({ ...merged(some), at }))
}

export function pointOf({ ticks, events: _, ...told }: Sample): Point {
  const took = Object.entries(ticks).map(([ms, n]) => [+ms, n] as const).sort(([a], [b]) => a - b)
  const all = took.reduce((sum, [, n]) => sum + n, 0)
  const within = (share: number) => {
    let so = 0
    return took.find(([, n]) => (so += n) >= share * all)?.[0] ?? 0
  }
  const late = took.reduce((sum, [ms, n]) => sum + (ms > TICK_MS ? n : 0), 0)
  return { ...told, p50: within(0.5), p95: within(0.95), maxMs: took.at(-1)?.[0] ?? 0, over: all ? late / all : 0 }
}

export const [MINUTE_MS, HOUR_MS] = [60_000, 3_600_000]
/** What is looked at while no other time is chosen: how far back, and how much each point tells of (ms). */
export const LIVE = { spanMs: 10 * MINUTE_MS, stepMs: 5000 }
/** For how long what was measured is kept by the minute, and by the hour (days). */
export const MINUTES_KEPT_DAYS = 2
export const HOURS_KEPT_DAYS = 90
const STEPS_MS = [MINUTE_MS, 5 * MINUTE_MS, 10 * MINUTE_MS, 30 * MINUTE_MS, HOUR_MS, 3 * HOUR_MS, 6 * HOUR_MS, 12 * HOUR_MS]
const POINTS_MOST = 300
/** How much each point tells of (ms) of a stretch of time: as little as there are not too many of, and as is still kept. */
export function stepOf({ from, to }: Stretch, now: number) {
  const least = from < now - MINUTES_KEPT_DAYS * DAY_MS ? HOUR_MS : MINUTE_MS
  return STEPS_MS.find((ms) => ms >= least && (to - from) / ms <= POINTS_MOST) ?? STEPS_MS.at(-1)!
}

/** The parts of the land, as LAND_PARTS (grid.ts) has them: which are loaded, and what there is on each. (What is in a room is on none, but its players are where its door is.) */
export type PartNow = Counts & { x: number; z: number; isHere: boolean }
/** The answer of the world: of what time it tells, and of how much of it each point does (ms). `all`: the whole of what is looked at. `size`: of its storage (bytes). */
export type WorldPerformance = Stretch & { now: number; stepMs: number; startedAt: number; isRunning: boolean; counts: Counts; heap: number | null; size: number; parts: PartNow[]; /** How far each zone of the land is up (zones.ts). */ rises: Rises; points: Point[]; all: Point; events: PerformanceEvent[] }
export type Platform = 'cloudflare' | 'local'
export type Performance = WorldPerformance & { platform: Platform; /** When the server's code was put there, on Cloudflare (ISO). */ deployedAt: string | null }

// ── Of Cloudflare's account ──

/** What the Workers Free plan has of each, for the account as a whole, by the day (UTC) or in all: https://developers.cloudflare.com/durable-objects/platform/pricing/, …/d1/platform/pricing/, …/workers/platform/limits/#daily-requests */
export const QUOTAS = {
  requests: { most: 100_000, isDaily: true },
  objectRequests: { most: 100_000, isDaily: true },
  /** GB-s. */
  objectDuration: { most: 13_000, isDaily: true },
  objectRowsRead: { most: 5_000_000, isDaily: true },
  objectRowsWritten: { most: 100_000, isDaily: true },
  d1RowsRead: { most: 5_000_000, isDaily: true },
  d1RowsWritten: { most: 100_000, isDaily: true },
  /** Bytes. */
  objectStorage: { most: 5e9, isDaily: false },
  d1Storage: { most: 5e9, isDaily: false },
} as const
export type Quota = keyof typeof QUOTAS
export const QUOTA_IDS = Object.keys(QUOTAS) as Quota[]
/** `used`: today, or in all. `lately`: of it, in the hour that goes on and the one before. */
export type Usage = { used: number; lately: number }
/** What Cloudflare tells of the world's own object over the last 24 hours. */
export type CloudWorld = { memory: { at: number; p50: number; max: number }[]; /** Bytes. */ memoryMost: number; cpuMs: number; overMemory: number; overCpu: number; failed: number }
/** `trouble`: no token is set; it is refused; or there was no answer. What there was no answer to alone is null. */
export type CloudflareUsage = { at: number; trouble: 'token' | 'refused' | 'failed' | null; usage: Record<Quota, Usage | null>; world: CloudWorld | null }

/** When the quotas of a day begin anew. */
export const resetsAt = (now: number) => (Math.floor(now / DAY_MS) + 1) * DAY_MS
/** When a day's quota is used up if it goes on as lately; null: not before it begins anew. */
export function usedUpAt(quota: Quota, { used, lately }: Usage, now: number): number | null {
  const { most, isDaily } = QUOTAS[quota]
  if (used >= most) return now
  if (!isDaily || lately <= 0) return null
  const at = now + ((most - used) / lately) * (HOUR_MS + (now % HOUR_MS))
  return at < resetsAt(now) ? at : null
}

// ── What is trouble ──

export type Level = 'good' | 'warning' | 'danger'
const above = (n: number, [warning, danger]: readonly [number, number]): Level => (n >= danger ? 'danger' : n >= warning ? 'warning' : 'good')
export const levelOf = {
  tick: (ms: number) => above(ms, [TICK_MS / 2, TICK_MS]),
  over: (share: number) => above(share, [0.01, 0.05]),
  gap: (ms: number) => above(ms, [STALL_MS, 1000]),
  heap: (bytes: number, most: number = HEAP_MOST) => above(bytes / most, [0.75, 0.9]),
  errors: (n: number) => above(n, [1, 10]),
  usage: (quota: Quota, usage: Usage, now: number): Level => {
    const level = above(usage.used / QUOTAS[quota].most, [0.7, 0.9])
    return level === 'good' && usedUpAt(quota, usage, now) !== null ? 'warning' : level
  },
}
