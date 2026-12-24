// Leading a player at the wheel to the place they have marked: the way there is worked out (roads.ts), a little with
// each picture; it is told turn by turn, on the page (components/WeatNavigation.tsx) and aloud (voice.ts); and once they
// have left it, or turned round before what blocks it, another is worked out from where they are.

import type { CarInfo } from './cars'
import type { Grid } from './grid'
import { Roads, type Route, type RouteDot, type Step, type Turn } from './roads'

type Point = { x: number; z: number }
export type Driving = Point & { y: number; facing: number; v: number }
/** What they drive over: `wrecks`, the cars that stand about; `isAsMade`, whether nothing there has changed since the land was made. */
export type Ground = { grid: Grid; wrecks: () => CarInfo[]; isAsMade?: (x: number, z: number) => boolean }
/** What is told now. `then`: what comes right after the next turn. */
export type Leading = { is: 'planning' | 'none' } | { is: 'going'; turn: Turn; name: string | null; then: Turn | null } | { is: 'arrive' | 'walk' }
/** What is said, one after another: each a recording (voice.ts), or a street's name. */
export type Word = 'planning' | 'start' | 'ahead300' | 'ahead200' | 'ahead100' | 'then' | 'there' | `turn-${Turn}` | { onto: string }
type Hears = { shown: (is: Leading | null) => void; /** (None: what has not been said yet is not.) */ say: (words: Word[]) => void }

/** So much of each picture's time is for working out the way (ms), while they wait for it and while they are led along another; where pictures are slow, that share of it. And so long it is told of at the least, to be read (ms). */
const WORK_MS = { planning: 8, going: 3 }
const WORK_SHARE = { planning: 0.4, going: 0.1 }
const PLANNING_MS = 1600
/** That they are there is told for so long (ms). */
const THERE_MS = 4000
/** Off the way from so far on (m), for so long (s); and turned back once they have gone so far back along it (m). */
const OFF_R = 18
const OFF_S = 1.2
const BACK_M = 25
/** They are looked for on the way so far back and ahead of where they were (m); facing against it counts as so much farther off (m). */
const LOOK_BACK = 45
const LOOK_AHEAD = 45
const AGAINST_M = 8
/** What they turned back from is kept clear of for so long (ms), and lies so far on from there (m). */
const SHUN_MS = 120_000
const SHUN_AHEAD = 8
/** They are there so near its end, or the place itself (m); and it begins anew once they are so far off again (m). */
const THERE_R = 12
const GONE_R = 80
/** The mark, moved no farther than this (to a door: rising.ts), is the same one (m). */
const SAME_R = 60
/** A turn is told until so far into it (m); and, with no more than this between them (m), the one after with it. */
const TURNED_M = 6
const THEN_M = 45
/** Told ahead of it at one of these (m), and again so long before it (s), no nearer than, and no farther off than (m). */
const AHEADS = [300, 200, 100] as const
const SOON_S = 3
const SOON = [18, 60] as const
/** Between the two there is so long at the least (s). */
const BETWEEN_S = 3

const far = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z)
/** So long before a turn it is said again, going so fast (m). */
export const soonAt = (v: number) => Math.min(SOON[1], Math.max(SOON[0], 8 + Math.abs(v) * SOON_S))

/** Where on a way something is: how far along, and how far off it. Looked for only from `from` to `to` along it. */
export function placeOn(dots: readonly RouteDot[], p: Point & { facing: number }, from: number, to: number) {
  const [fx, fz] = [Math.sin(p.facing), Math.cos(p.facing)]
  let [at, off, least] = [from, Infinity, Infinity]
  for (let i = 1; i < dots.length; i++) {
    const [a, b] = [dots[i - 1], dots[i]]
    if (b.at < from || a.at > to) continue
    const [dx, dz, l] = [b.x - a.x, b.z - a.z, b.at - a.at || 1]
    const k = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / (l * l)))
    const d = Math.hypot(a.x + dx * k - p.x, a.z + dz * k - p.z)
    const counted = d + (dx * fx + dz * fz < 0 ? AGAINST_M : 0)
    if (counted < least) [at, off, least] = [a.at + l * k, d, counted]
  }
  return { at, off }
}

export class Navigation {
  private mark: Point | null = null
  private route: Route | null = null
  private work: Generator<void, Route | null> | null = null
  /** The way worked out, not shown yet; since when it has been told that it is (ms). */
  private made: Route | null | undefined = undefined
  private plansAt: number | null = null
  private isFirst = true
  private at = 0
  private most = 0
  private offS = 0
  private isOn = false
  private from: Point = { x: 0, z: 0 }
  private shunned: { x: number; z: number; until: number }[] = []
  private thereAt: number | null = null
  /** The step that is told of now; and, of the distances it is told at ahead, the one still to come; whether it is still to be said at the turn. */
  private step = -1
  private ahead: (typeof AHEADS)[number] | null = null
  private isSoonDue = true
  private told = ''
  /** How far it is to the next step (m). */
  left = 0
  /** Goes up with each other way. */
  version = 0

  constructor(
    private hears: Hears,
    private own?: Roads,
    private workMs = WORK_MS,
  ) {}
  /** The streets: a whole city's, made out as the first way is asked for. */
  private get roads() {
    return (this.own ??= new Roads())
  }
  /** What lies on the streets has changed. */
  forget = () => this.own?.forget()

  /** The way that is left, from where they are; null: none is led along. */
  get line(): Point[] | null {
    const { route, at } = this
    if (!route || this.thereAt !== null) return null
    const i = route.dots.findIndex((d) => d.at > at)
    if (i < 1) return i ? null : route.dots
    const [a, b] = [route.dots[i - 1], route.dots[i]]
    const k = (at - a.at) / (b.at - a.at)
    return [{ x: a.x + (b.x - a.x) * k, z: a.z + (b.z - a.z) * k }, ...route.dots.slice(i)]
  }
  /** They are led there now, or are about to be. */
  get isOnTheWay() {
    return this.plansAt !== null || !!this.route
  }

  /** With every picture; `car`: the one they drive, if any. */
  turn(now: number, dt: number, car: Driving | null, mark: Point | null, ground: Ground) {
    if (!car) return this.stop()
    if (!mark) {
      // (The world takes the mark away as they come to it.)
      if (this.mark && this.route && this.thereAt === null && (far(car, this.mark) < THERE_R * 2 || this.route.length - this.at < THERE_R * 2)) this.isThere(now)
      if (this.thereAt === null) return this.stop()
    } else if (!this.mark || far(mark, this.mark) > 0.5) {
      const isSame = !!this.mark && far(mark, this.mark) < SAME_R
      this.mark = { x: mark.x, z: mark.z }
      this.plan(now, car, ground, isSame && this.plansAt === null && !!this.route)
      if (!isSame) this.isFirst = true
    }
    if (this.thereAt !== null) {
      if (now - this.thereAt > THERE_MS) this.show(null)
      if (!mark) return now - this.thereAt > THERE_MS ? this.stop() : undefined
      if (far(car, this.from) < GONE_R) return
      this.isFirst = true
      this.plan(now, car, ground)
    }
    this.goOn(now, dt)
    if (this.plansAt !== null) return this.show({ is: 'planning' })
    if (this.route) this.follow(now, dt, car, ground)
  }
  /** No longer led: they have got out, or the mark is gone. */
  stop() {
    if (!this.mark) return
    this.mark = this.route = this.work = this.plansAt = this.thereAt = null
    this.made = undefined
    this.isFirst = true
    this.shunned = []
    this.version++
    this.hears.say([])
    this.show(null)
  }

  // ── Working it out ──

  /** `isQuiet`: the way there was stays until the other is there. */
  private plan(now: number, car: Driving, ground: Ground, isQuiet = false) {
    this.shunned = this.shunned.filter((s) => s.until > now)
    this.work = this.roads.route(ground.grid, car, this.mark!, { shunned: this.shunned, wrecks: ground.wrecks(), isAsMade: ground.isAsMade })
    this.made = undefined
    this.thereAt = null
    this.from = { x: car.x, z: car.z }
    if (isQuiet) return
    if (this.plansAt === null) this.hears.say(['planning'])
    this.plansAt ??= now
    this.route = null
    this.version++
  }
  private goOn(now: number, dt: number) {
    if (this.work) {
      const how = this.plansAt !== null ? 'planning' : 'going'
      const until = performance.now() + Math.max(this.workMs[how], Math.min(0.1, dt) * 1000 * WORK_SHARE[how])
      do {
        const { done, value } = this.work.next()
        if (done) (this.work = null), (this.made = value ?? null)
      } while (this.work && performance.now() < until)
    }
    if (this.made === undefined || (this.plansAt !== null && now - this.plansAt < PLANNING_MS)) return
    this.route = this.made
    const isTold = this.plansAt !== null
    this.made = undefined
    this.plansAt = null
    this.version++
    this.at = this.most = this.offS = 0
    this.isOn = false
    this.step = -1
    if (!this.route) return this.show({ is: 'none' })
    if (isTold && this.isFirst) this.hears.say(['start'])
    this.isFirst = false
  }

  // ── Along it ──

  private follow(now: number, dt: number, car: Driving, ground: Ground) {
    const { dots, steps, length } = this.route!
    const { at, off } = placeOn(dots, car, this.at - LOOK_BACK, this.at + LOOK_AHEAD)
    this.at = at
    this.most = Math.max(this.most, at)
    if (off < OFF_R / 2) this.isOn = true
    this.offS = off > OFF_R && (this.isOn || far(car, this.from) > OFF_R * 2) ? this.offS + dt : 0
    if (length - at < THERE_R || far(car, this.mark!) < THERE_R) return this.isThere(now)
    const isBack = at < this.most - BACK_M
    if (isBack) {
      const shut = dots.find((d) => d.at >= this.most + SHUN_AHEAD) ?? dots[dots.length - 1]
      this.shunned.push({ x: shut.x, z: shut.z, until: now + SHUN_MS })
    }
    if ((isBack || this.offS > OFF_S) && !this.work) return this.plan(now, car, ground)

    let i = steps.findIndex((s) => s.at + TURNED_M > at)
    // (What has been done is not to be done again, though they roll back a little.)
    i = i < 0 ? steps.length - 1 : Math.max(i, this.step)
    const step = steps[i]
    this.left = Math.max(0, step.at - at)
    const soon = soonAt(car.v)
    if (i !== this.step) {
      this.step = i
      this.ahead = step.turn === 'straight' || step.turn === 'walk' ? null : (AHEADS.find((a) => a < this.left) ?? null)
      this.isSoonDue = step.turn !== 'arrive' && step.turn !== 'walk'
    }
    const next = steps[i + 1]
    const then = next && next.turn !== 'arrive' && next.turn !== 'walk' && next.turn !== 'straight' && next.at - step.at < THEN_M ? next.turn : null
    if (this.ahead && this.left <= this.ahead) {
      if (this.left > soon + Math.abs(car.v) * BETWEEN_S) this.hears.say([`ahead${this.ahead}`, ...wordsOf(step)])
      this.ahead = null
    }
    if (this.isSoonDue && this.left <= soon) {
      this.isSoonDue = false
      this.hears.say([...wordsOf(step), ...(then ? (['then', `turn-${then}`] as const) : [])])
    }
    this.show({ is: 'going', turn: step.turn, name: step.name, then })
  }
  private isThere(now: number) {
    const last = this.route!.steps[this.route!.steps.length - 1].turn === 'walk' ? 'walk' : 'arrive'
    const end = this.route!.dots[this.route!.dots.length - 1]
    this.from = { x: end.x, z: end.z }
    this.thereAt = now
    this.version++
    this.hears.say([last === 'walk' ? 'turn-walk' : 'there'])
    this.show({ is: last })
  }
  private show(is: Leading | null) {
    const told = JSON.stringify(is)
    if (told === this.told || (!is && !this.told)) return
    this.told = is ? told : ''
    this.hears.shown(is)
  }
}

const wordsOf = ({ turn, name }: Step): Word[] => [`turn-${turn}`, ...(name ? [{ onto: name }] : [])]
