// What went wrong on the server and on the pages, repaired by the site itself every night (worker/weatRepairs.ts,
// scripts/weat-repair.mjs, components/WeatAdminRepairs.tsx). What was noted of a day is put together here as issues, each
// one kind of trouble, the ones that cost the players the most first. Of each, Claude is told what is told here and no more,
// and looks for its cause in the code; what it changes waits for an admin before it goes on the test server.

import { framesOf, type Problem, redacted, TAKEN_OUT } from '../shared/errors'
import type { Paged } from '../shared/paging'
import DEFAULTS from './repairs.json'
import { minutesAt } from './sun'
import { type PerformanceEvent, TICK_MS, type Took } from './performance'

/** What it goes by unless an admin says otherwise: whether it runs, at what hour (of the clocks there), and the most it may cost a day, and for one issue (USD), and look into at once. */
export const REPAIR_DEFAULTS = DEFAULTS
export const USD_A_DAY = [5, 10, 20, 50] as const

// ── What went wrong ──

/** What a stall was lost to: the first ticks after the world is loaded; one part of a tick, or of what is done between two; or what cannot be told. */
export type StallOf = 'start' | keyof Took | 'unknown'
export type IssueKind = 'stall' | 'error'
export type Issue = {
  /** By what it is known again. */
  id: string
  kind: IssueKind
  side: Problem['side']
  /** Of a stall StallOf; of an error where it was. */
  place: string
  text: string
  stack: string
  n: number
  /** Of stalls: the time the world lost by them all, and by the longest (ms). */
  lostMs: number
  mostMs: number
  /** What the last few took (ms). */
  took: { ms: number; took: Took | null }[]
  firstAt: number
  lastAt: number
}
/** A kind of error met (worker/errors.ts). */
export type Met = Problem & { id: string; n: number; firstAt: number; lastAt: number }

/** So long after the world was loaded, a stall is of its loading. */
export const START_MS = 3000
/** What takes so much of the time that was lost is what it was lost to. */
const MOST_OF_IT = 0.5
const TOOK_TOLD = 5
/** An error is as bad as so much time lost (ms), each time. */
const ERROR_MS = 500

export function stallOf({ ms, took }: { ms: number; took: Took | null }): StallOf {
  if (!took) return 'unknown'
  const [what, most] = (Object.entries(took) as [keyof Took, number][]).reduce((a, b) => (b[1] > a[1] ? b : a))
  return most >= (ms - TICK_MS) * MOST_OF_IT ? what : 'unknown'
}
/** Which of the events are stalls of the world's loading: those soon after a start. */
export function duringStart(events: readonly PerformanceEvent[]): Set<PerformanceEvent> {
  const during = new Set<PerformanceEvent>()
  let began = -Infinity
  for (const e of events) {
    if (e.kind === 'start') began = e.at
    // (One is noted as it is over.)
    else if (e.kind === 'stall' && e.at - e.ms - began < START_MS) during.add(e)
  }
  return during
}

const added = (all: Map<string, Issue>, one: Issue) => {
  const was = all.get(one.id)
  if (!was) return void all.set(one.id, one)
  Object.assign(was, { n: was.n + one.n, lostMs: was.lostMs + one.lostMs, mostMs: Math.max(was.mostMs, one.mostMs), took: [...was.took, ...one.took].slice(-TOOK_TOLD), firstAt: Math.min(was.firstAt, one.firstAt), lastAt: Math.max(was.lastAt, one.lastAt), stack: was.stack || one.stack })
}
/** What a stall counts for at the most (ms): one much longer is the whole machine's standing still, not the code's. */
const STALL_COUNTS_MS = 2000
/** What it cost the players, about (ms). */
export const badness = ({ kind, n, lostMs }: Issue) => (kind === 'stall' ? Math.min(lostMs, n * STALL_COUNTS_MS) : n * ERROR_MS)

/** (A message's name is whatever the page said it was.) */
const placeSaid = (where: string) => where.split(' ').slice(0, 2).map((w) => (/^[a-zA-Z]{1,20}$/.test(w) ? w : TAKEN_OUT)).join(' ')

/** What the world noted and the errors met, as issues, the worst first. `names`: what the players are called, to be taken out. */
export function issuesOf(events: readonly PerformanceEvent[], met: readonly Met[], names: readonly string[] = []): Issue[] {
  const all = new Map<string, Issue>()
  const during = duringStart(events)
  for (const e of events) {
    const at = { firstAt: e.at, lastAt: e.at }
    if (e.kind === 'stall') {
      const place = during.has(e) ? 'start' : stallOf(e)
      added(all, { id: `stall-${place}`, kind: 'stall', side: 'server', place, text: '', stack: '', n: 1, lostMs: e.ms - TICK_MS, mostMs: e.ms, took: [{ ms: e.ms, took: e.took }], ...at })
    } else if (e.kind === 'error') {
      const [text, place] = [redacted(e.text, names), placeSaid(e.where)]
      added(all, { id: `world-${place}-${text}`.slice(0, 200), kind: 'error', side: 'server', place, text, stack: framesOf(e.stack).join('\n'), n: 1, lostMs: 0, mostMs: 0, took: [], ...at })
    }
  }
  for (const { id, side, place, text, stack, n, firstAt, lastAt } of met) added(all, { id, kind: 'error', side, place, text: redacted(text, names), stack, n, lostMs: 0, mostMs: 0, took: [], firstAt, lastAt })
  return [...all.values()].toSorted((a, b) => badness(b) - badness(a))
}
/** What the server says of another's service that did not answer (the weather's), which no code of ours can mend. */
const NOT_ANSWERED = /Network connection (failed|lost)|failed to lookup address|no answer to use/
/** Whether the code to blame can be looked for at all; else why not, in words. */
export function cannotRepair({ kind, side, place, text }: Issue) {
  if (kind === 'stall') return place === 'unknown' ? '耗时不在已测量的环节内，无法定位代码' : null
  return side === 'server' && NOT_ANSWERED.test(text) ? '外部服务或网络未应答，并非代码错误' : null
}

export const STALL_NAMES: Record<StallOf, string> = { start: '世界启动', world: '世界运算', save: '存档', send: '发送', hear: '消息处理', land: '地图载入', unknown: '未归因' }
/** What an issue is called, on the page and in the audit log. */
export const issueName = ({ kind, place, text }: Pick<Issue, 'kind' | 'place' | 'text'>) => (kind === 'stall' ? `停顿：${STALL_NAMES[place as StallOf] ?? place}` : `${place}：${text}`.slice(0, 160))

// ── Its repair ──

/** `waiting`: found, and not looked into yet. `ready`: changed, checked, and for an admin to say. `approved`: goes on the server. */
export const REPAIR_STATES = { ready: '待确认', approved: '更新中', making: '修复中', waiting: '待处理', unfixed: '未修复', live: '已更新', dropped: '已放弃' } as const
export type RepairState = keyof typeof REPAIR_STATES
/** What an admin may do with one, in which states, and what it is then. */
export const REPAIR_ACTS = {
  approve: { from: ['ready'], to: 'approved' },
  drop: { from: ['ready', 'waiting', 'unfixed'], to: 'dropped' },
  again: { from: ['ready', 'unfixed', 'dropped'], to: 'waiting' },
} as const satisfies Record<string, { from: readonly RepairState[]; to: RepairState }>
export type RepairAct = keyof typeof REPAIR_ACTS
export const isRepairAct = (v: unknown): v is RepairAct => typeof v === 'string' && Object.hasOwn(REPAIR_ACTS, v)
export const mayRepairAct = (act: RepairAct, state: RepairState) => (REPAIR_ACTS[act].from as readonly RepairState[]).includes(state)

/** What was checked of a change: whether the types hold, how many tests passed and failed, and which failed that did not before. */
export type Checks = { isTyped: boolean; passed: number; failed: number; broken: string[] }
export const checksText = ({ isTyped, passed, broken }: Checks) => [`类型检查${isTyped ? '通过' : '未通过'}`, passed + broken.length > 0 && `测试通过 ${passed} 项`, broken.length > 0 && `新增失败 ${broken.length} 项`].filter(Boolean).join('，')
export type Repair = {
  id: number
  issue: Issue
  state: RepairState
  /** Why it went wrong; what was changed; and why it was not, or did not get on the server. */
  cause: string | null
  change: string | null
  told: string | null
  files: string[]
  hasDiff: boolean
  checks: Checks | null
  rev: string | null
  usd: number
  addedAt: number
  changedAt: number
}
/** `found`: how many kinds of trouble there were. `told`: what went wrong with the run itself. */
export type RepairRun = { begunAt: number; endedAt: number | null; isAsked: boolean; found: number; usd: number; told: string | null }
export type RepairsNow = Paged<Repair> & { now: number; isOn: boolean; usdADay: number; usdToday: number; nextAt: number | null; isAsked: boolean; /** The script last asked. */ seenAt: number | null; last: RepairRun | null }
export const REPAIRS_PAGE = 5
/** How far back a run looks (ms): what the world keeps by the minute goes back two days. */
export const REPAIRS_LOOK_MS = 24 * 3_600_000

// ── When it runs ──

const MINUTE_MS = 60_000
const DAY_MIN = 24 * 60
/** The next time the clocks there say `hour`, after `now`. (By the clocks, the day they are changed too.) */
export function nightAfter(now: number, hour: number = DEFAULTS.hour): number {
  const minute = Math.floor(now / MINUTE_MS) * MINUTE_MS
  let at = minute + ((hour * 60 - minutesAt(minute) + DAY_MIN) % DAY_MIN) * MINUTE_MS
  // (An hour more or less in between.)
  const off = ((minutesAt(at) - hour * 60 + DAY_MIN + DAY_MIN / 2) % DAY_MIN) - DAY_MIN / 2
  at -= off * MINUTE_MS
  return at > now ? at : nightAfter(at + 2 * 60 * MINUTE_MS, hour)
}
/** The last time they did, up to `now`. */
export function nightBefore(now: number, hour: number = DEFAULTS.hour): number {
  let at = nightAfter(now - 2 * DAY_MIN * MINUTE_MS, hour)
  for (let next = nightAfter(at, hour); next <= now; next = nightAfter(at, hour)) at = next
  return at
}
