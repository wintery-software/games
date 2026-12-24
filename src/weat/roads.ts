// The way by car from one place to another (navigation.ts leads along it): over the streets (roads.json, by
// scripts/weat_roads.py: all of them, however far the land reaches), and off them by whatever ground a car gets over, to
// the street and from it; and where no street leads, as near as one does, the rest on foot.
//
// What is looked through is the streets, not the places on them: a stretch of a street in one direction, all its lanes
// together, is a node, and a turn into another an edge; so a turn that may not be made is simply not there, and each
// costs what it takes. A* over them, by time: as fast as each is driven, more for a turn, and much more for a stretch
// where what lies on it leaves no room for a car. What lies there is looked at only as a stretch comes up.

import { outOfCar, type CarInfo } from './cars'
import { HEIGHT, isJoined, type Grid } from './grid'
import { LANDMARKS } from './landmarks'
import { linesOf, type Lines } from './lines'
import ROADS from './roads.json'
import { streetAt } from './street'

/** The last is `arrive`, or `walk`: a car gets no nearer. */
export type Turn = 'left' | 'right' | 'keepLeft' | 'keepRight' | 'back' | 'straight' | 'arrive' | 'walk'
/** What is to be done, so far along the way (m), and into which street (null: it has no name). */
export type Step = { turn: Turn; at: number; name: string | null }
/** `x`, `z`, and how far along the way it is. */
export type RouteDot = { x: number; z: number; at: number }
/** The way, its steps in order; how long it takes (s). */
export type Route = { dots: RouteDot[]; steps: Step[]; length: number; s: number }
type Point = { x: number; z: number }

/** A street from one crossing to the next, one way, as roads.json has it: `at`, x and z by turns, along the middle of its lanes; `w`, how far they reach to each side of that (m); `v`, as fast as it is driven (m/s); `to`, those it leads into. */
export type Road = { at: number[]; to: number[]; v: number; w: number; name?: string }
/** The same, with a place on it every DOT m, and the way it goes there. */
type Stretch = { name: string | null; dots: (Point & { ux: number; uz: number })[]; length: number; v: number; w: number; to: Way[] }
/** From one stretch into another: `line`, the turn itself; how far it turns (rad, to the right over 0); whether it is back along the same street. */
type Way = { to: number; line: Point[]; turn: number; isBack: boolean }

const DOT = 2
/** Less than this is straight on, and more than this is back (rad). */
const STRAIGHT = 0.6
const BACK = 2.6
/** Two turns with no more than this between them (m) are one. */
const ONE_TURN = 26

/** A slip road is no longer than this (m). */
const SLIP = 90

/** What a turn costs besides the way it is (s). */
const TURN_S = { left: 4, right: 2, back: 12 }
/** The room a car needs across: so far to each side of its middle, tried in boxes so large (half, m); how high it climbs, and how high it is over that (m). */
const ACROSS = [0, -0.62, 0.62]
const HALF = 0.32
const KERB = 0.55
const CAR_H = 1.4
/** Where something lies in a lane, a car goes so far to a side of it (m): so much longer it takes; with no way by, so much (s). */
const SIDES = [0, 0.8, -0.8, 1.6, -1.6, 2.4, -2.4, 3.2, -3.2]
const ASIDE_S = 0.3
const SHUT_S = 45
/** Off the streets: places so far apart (m), driven so fast (m/s), so many of them looked at, at most; and none farther than so much more (s) than the first way to a street found. */
const STEP = 2
const OFF_V = 5
const PLACES_MAX = 40000
const MORE_S = 7
const DROP = 1.2
/** The places looked at between one of a street's and the next: so much of the way is left. */
const BETWEEN = [0.75, 0.5, 0.25]
/** The place gone to is reached on foot from so near (m), and, with no room for a car there (it lies in the middle of a house), from farther off; so fast (m/s). */
const WALK_R = [14, 30, 46] as const
const WALK_V = 1.4
/** The nearest streets as the crow flies: so much farther off than the first of them, too (m). */
const STREET_R = 16
/** Setting out against the way of the street costs so much, right by it and from farther off (s). */
const AGAINST_S = 9
const ACROSS_S = 2
/** A way off the street no longer than this (m) is not driven: one stops at the side. And one that is, is told of from so much on. */
const STOP_R = 30
const JOIN_R = 12
/** With no way for a car all the way, so near is there all the same (m). */
const BY_R = 45
/** On foot it is so much farther than as the crow flies; and with a railway between, by one of the ways under it. */
const WALK_K = 1.3
const UNDERPASS = LANDMARKS.filter((l) => l.kind === 'underpass').map(({ x, z }) => ({ x, z }))
/** Where a driver has turned round is as good as shut, so far about (m). */
const SHUNNED_R = 14

const far = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z)
const turnOf = (ax: number, az: number, bx: number, bz: number) => Math.atan2(ax * bz - az * bx, ax * bx + az * bz)
const pointsOf = ({ at }: Road): Point[] => Array.from({ length: at.length / 2 }, (_, i) => ({ x: at[i * 2], z: at[i * 2 + 1] }))

/** A place every DOT m or so along a line, with the way it goes there. */
function dotsAlong(line: readonly Point[], every = DOT) {
  const ends = [0]
  for (let i = 1; i < line.length; i++) ends.push(ends[i - 1] + far(line[i - 1], line[i]))
  const length = ends[ends.length - 1]
  const n = Math.max(1, Math.round(length / every))
  const dots: Stretch['dots'] = []
  for (let k = 0, i = 1; k <= n; k++) {
    const s = (length * k) / n
    while (i < line.length - 1 && ends[i] < s) i++
    const [a, b] = [line[i - 1], line[i]]
    const l = ends[i] - ends[i - 1] || 1
    const t = Math.min(1, (s - ends[i - 1]) / l)
    dots.push({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, ux: (b.x - a.x) / l, uz: (b.z - a.z) / l })
  }
  return { dots, length }
}

/** From one line's end into another, as a car turns. */
function curve(a: Stretch['dots'][number], b: Stretch['dots'][number]) {
  const k = far(a, b) * 0.4
  const [c, d] = [{ x: a.x + a.ux * k, z: a.z + a.uz * k }, { x: b.x - b.ux * k, z: b.z - b.uz * k }]
  const n = Math.max(1, Math.round(far(a, b) / DOT))
  return Array.from({ length: n + 1 }, (_, i): Point => {
    const t = i / n
    const q = [(1 - t) ** 3, 3 * t * (1 - t) ** 2, 3 * t * t * (1 - t), t ** 3]
    const of = [a, c, d, b]
    return { x: of.reduce((s, p, j) => s + p.x * q[j], 0), z: of.reduce((s, p, j) => s + p.z * q[j], 0) }
  })
}

/** The least of what is put in comes out first. */
class Heap<T> {
  private all: { k: number; it: T }[] = []
  get least() {
    return this.all[0]?.k ?? Infinity
  }
  put(k: number, it: T) {
    const { all } = this
    let i = all.push({ k, it }) - 1
    for (let up = (i - 1) >> 1; i && all[up].k > all[i].k; i = up, up = (i - 1) >> 1) [all[i], all[up]] = [all[up], all[i]]
  }
  take(): T | undefined {
    const { all } = this
    const top = all[0]
    const last = all.pop()
    if (!top || !last) return undefined
    if (all.length) {
      all[0] = last
      for (let i = 0; ; ) {
        const [a, b] = [i * 2 + 1, i * 2 + 2]
        const least = b < all.length && all[b].k < all[a].k ? b : a
        if (least >= all.length || all[least].k >= all[i].k) break
        ;[all[i], all[least]] = [all[least], all[i]]
        i = least
      }
    }
    return top.it
  }
}

/** Where a way off the streets comes to one: on which stretch, how far along it, what it cost (s), and by where. */
type Entry = { on: number; at: number; s: number; path: Point[] }

/** Of so many streets their places are kept, and of so many squares, so large (m), those in them: a whole city has more of both than there is room for. */
const STRETCHES_KEPT = 2000
const SQUARES_KEPT = 4000
const SQUARE = 16
const SQUARES_ROW = 65536
/** What is made once and asked for often, so many of them kept: those not asked for since go first. */
function kept<V>(most: number, make: (k: number) => V) {
  let [now, was] = [new Map<number, V>(), new Map<number, V>()]
  return (k: number): V => {
    const known = now.get(k)
    if (known !== undefined) return known
    const v = was.get(k) ?? make(k)
    if (now.size >= most / 2) [now, was] = [new Map(), now]
    now.set(k, v)
    return v
  }
}

type Near = Point & { on: number; at: number }

export class Roads {
  private lines: Lines
  private fastest: number
  private widest: number
  /** What it takes to each place of a stretch from its beginning (s), as what lies on it was last seen. */
  private times = new Map<number, number[]>()

  constructor(private roads: readonly Road[] = ROADS) {
    this.lines = linesOf(roads)
    this.fastest = roads.reduce((most, r) => Math.max(most, r.v), 0)
    this.widest = roads.reduce((most, r) => Math.max(most, r.w), 0)
  }

  /** A stretch, its places and the turns out of it made as it is first come to. */
  private stretch = kept(STRETCHES_KEPT, (n): Stretch => {
    const { name = null, v, w, to } = this.roads[n]
    const [, end] = this.endsOf(n)
    const ways = to.map((to): Way => {
      const [begin] = this.endsOf(to)
      const turn = turnOf(end.ux, end.uz, begin.ux, begin.uz)
      return { to, line: curve(end, begin), turn, isBack: Math.abs(turn) > BACK }
    })
    return { ...dotsAlong(pointsOf(this.roads[n])), name, v, w, to: ways }
  })
  /** Where it begins and where it ends. */
  private endsOf = (n: number) => dotsAlong(pointsOf(this.roads[n]), Infinity).dots
  /** The places of all streets in one square. */
  private placesIn = kept(SQUARES_KEPT, (square): Near[] => {
    const [i, k] = [Math.floor(square / SQUARES_ROW), square % SQUARES_ROW].map((v) => v - SQUARES_ROW / 2)
    const isIn = (p: Point) => Math.floor(p.x / SQUARE) === i && Math.floor(p.z / SQUARE) === k
    return this.lines.near((i + 0.5) * SQUARE, (k + 0.5) * SQUARE, SQUARE).flatMap((on) => {
      const { dots, length } = this.stretch(on)
      return dots.flatMap((d, j) => (isIn(d) ? [{ on, at: (length * j) / (dots.length - 1), x: d.x, z: d.z }] : []))
    })
  })

  /** What lies on the streets has changed. */
  forget() {
    this.times.clear()
  }

  /** The way from a car to a place, a little at a time (each step short); null: there is none. `shunned`: where not to go again; `wrecks`: cars that stand about; `isAsMade`: whether nothing has changed there since the land was made, when all of its streets are clear, and are not looked at. */
  *route(grid: Grid, from: Point & { y: number; facing: number }, to: Point, { shunned = [], wrecks = [], isAsMade = () => false }: { shunned?: readonly Point[]; wrecks?: readonly CarInfo[]; isAsMade?: (x: number, z: number) => boolean } = {}): Generator<void, Route | null> {
    if (!isJoined(from, to)) return null
    const [ux, uz] = [Math.sin(from.facing), Math.cos(from.facing)]
    const out = yield* this.offRoad(grid, [{ ...from, s: 0 }], wrecks, to)
    const outs = (out.entries.length ? out.entries : this.straightTo(from, STREET_R)).map((e) => {
      const d = this.dotAt(e)
      const along = d.ux * ux + d.uz * uz
      const isBy = !e.path.length || far(e.path[e.path.length - 1], from) < JOIN_R
      return { ...e, s: e.s + (along < -0.3 ? (isBy ? AGAINST_S : ACROSS_S) : along < 0.4 ? ACROSS_S : 0) }
    })
    const ins = yield* this.waysIn(grid, to, wrecks)

    // ── Over the streets ──
    type Found = { s: number; out: Entry; in: Entry; by: number[] }
    let best = null as Found | null
    const [came, done] = [new Map<number, { s: number; from: number | null; out: Entry }>(), new Set<number>()]
    const open = new Heap<number>()
    const least = (n: number) => Math.hypot(this.roads[n].at[0] - to.x, this.roads[n].at[1] - to.z) / this.fastest
    /** Where it is nearest on foot, of all come to: with no other way there. */
    let near = null as Found | null
    const walk = (n: number, times: number[], s: number, o: Entry, by: number[], from = 0) =>
      this.stretch(n).dots.forEach((d, k, dots) => {
        const at = (this.stretch(n).length * k) / (dots.length - 1)
        const all = s + times[k] + onFoot(d, to) / WALK_V
        if (at >= from && all < (near?.s ?? Infinity)) near = { s: all, out: o, in: { on: n, at, s: 0, path: [] }, by }
      })
    const go = (n: number, s: number, from: number | null, out: Entry) => {
      if (done.has(n) || (came.get(n)?.s ?? Infinity) <= s) return
      came.set(n, { s, from, out })
      open.put(s + least(n), n)
    }
    const goOn = (n: number, s: number, from: number | null, out: Entry) => {
      for (const w of this.stretch(n).to) go(w.to, s + this.turnS(w), from, out)
    }
    const end = (s: number, out: Entry, last: Entry, by: number[]) => {
      if (s < (best?.s ?? Infinity)) best = { s, out, in: last, by }
    }
    const pathTo = (n: number) => {
      const by = [n]
      for (let c = came.get(n); c && c.from !== null; c = came.get(c.from)) by.unshift(c.from)
      return by
    }
    for (const o of outs) {
      const times = yield* this.timesOf(o.on, grid, shunned, wrecks, isAsMade)
      const [at, all] = [this.timeAt(times, o), times[times.length - 1]]
      for (const i of ins) if (i.on === o.on && i.at >= o.at) end(o.s + this.timeAt(times, i) - at + i.s, o, i, [])
      if (!ins.length) walk(o.on, times, o.s - at, o, [], o.at)
      goOn(o.on, o.s + all - at, null, o)
    }
    while (open.least < (best?.s ?? Infinity)) {
      const n = open.take()!
      if (done.has(n)) continue
      done.add(n)
      const { s, out } = came.get(n)!
      const times = yield* this.timesOf(n, grid, shunned, wrecks, isAsMade)
      for (const i of ins) if (i.on === n) end(s + this.timeAt(times, i) + i.s, out, i, pathTo(n))
      if (!ins.length) walk(n, times, s, out, pathTo(n))
      goOn(n, s + times[times.length - 1], n, out)
    }
    // (There are streets by it, but none of them led to from here.)
    if (!best && ins.length) for (const [n, c] of came) if (done.has(n)) walk(n, yield* this.timesOf(n, grid, shunned, wrecks, isAsMade), c.s, c.out, pathTo(n))
    if (!best && ins.length)
      for (const o of outs) {
        const times = yield* this.timesOf(o.on, grid, shunned, wrecks, isAsMade)
        walk(o.on, times, o.s - this.timeAt(times, o), o, [], o.at)
      }
    if (out.straight && out.straight.s <= (best?.s ?? Infinity)) return this.told([{ line: [from, ...out.straight.path, to], name: null, way: null, isOff: true }], out.straight.s, 'arrive')
    const found = best ?? near
    return found && this.laid(from, to, found, best || far(this.dotAt(found.in), to) < BY_R ? 'arrive' : 'walk')
  }

  private dotAt = ({ on, at }: Entry) => {
    const { dots, length } = this.stretch(on)
    return dots[Math.min(dots.length - 1, Math.round((at / (length || 1)) * (dots.length - 1)))]
  }
  private timeAt = (times: number[], { on, at }: Entry) => times[Math.min(times.length - 1, Math.round((at / (this.stretch(on).length || 1)) * (times.length - 1)))]
  private turnS({ turn, line, isBack }: Way) {
    if (isBack) return TURN_S.back
    return lengthOf(line) / 7 + (turn > STRAIGHT ? TURN_S.right : turn < -STRAIGHT ? TURN_S.left : 0)
  }

  /** Whether a car going that way has room at (x, z), the ground there being no higher than it climbs from `y`: how high that is; null: it has not. (Where nothing is known yet, it has.) */
  private roomAt(grid: Grid, x: number, z: number, ux: number, uz: number, y: number, wrecks: readonly CarInfo[]) {
    if (!grid.isOpen(x, z)) return null
    if (!grid.isKnown(x, z)) return y
    const floor = grid.floorUnder(x, z, Math.min(HEIGHT, y + KERB))
    if (floor < y - DROP || floor < grid.waterY - 0.6) return null
    for (const q of ACROSS) {
      const [bx, bz] = [x - uz * q, z + ux * q]
      if (grid.isKnown(bx - HALF, bz - HALF) && grid.isKnown(bx + HALF, bz + HALF) && grid.isBlocked(bx - HALF, floor + KERB, bz - HALF, bx + HALF, floor + CAR_H, bz + HALF)) return null
    }
    return wrecks.some((c) => Math.abs(c.x - x) < 5 && Math.abs(c.z - z) < 5 && outOfCar({ x, y: floor, z }, 0.9, 1, c)) ? null : floor
  }

  /** How high the street is there, with a bridge over it too. */
  private streetAt(grid: Grid, n: number, i: number) {
    const { dots, to } = this.stretch(n)
    return streetAt(grid, [...dots.slice(i), ...(to[0] ? this.stretch(to[0].to).dots : [])], dots.slice(0, i + 1).reverse())
  }

  /** What it takes along a stretch, to each of its places (s). */
  private *timesOf(n: number, grid: Grid, shunned: readonly Point[], wrecks: readonly CarInfo[], isAsMade: (x: number, z: number) => boolean): Generator<void, number[]> {
    const { dots, v, length } = this.stretch(n)
    let times = this.times.get(n)
    if (!times) {
      times = [0]
      const each = length / (dots.length - 1) / v
      let y: number | null = null
      let wasShut = false
      for (let i = 1; i < dots.length; i++) {
        const { x, z, ux, uz } = dots[i]
        // (No car gets past the wall round the land, whatever is known of the ground there.)
        if (!grid.isOpen(x, z)) {
          times.push(times[i - 1] + each + (wasShut ? 0 : SHUT_S))
          y = null
          wasShut = true
          continue
        }
        if (isAsMade(x, z)) {
          times.push(times[i - 1] + each)
          y = null
          wasShut = false
          continue
        }
        y ??= grid.isKnown(x, z) ? this.streetAt(grid, n, i) : null
        let more = 0
        if (y !== null) {
          // (The ground between the two places is gone over too: a slope that goes up by half a cell at a time goes up by more than a kerb from one of them to the next.)
          let at: number = y
          for (const k of BETWEEN) {
            const floor = grid.floorUnder(x + (dots[i - 1].x - x) * k, z + (dots[i - 1].z - z) * k, Math.min(HEIGHT, at + KERB))
            if (Math.abs(floor - at) < DROP) at = floor
          }
          const side = SIDES.findIndex((q) => this.roomAt(grid, x - uz * q, z + ux * q, ux, uz, at, []) !== null)
          if (side < 0) more = wasShut ? 0 : SHUT_S
          else if (side) more = ASIDE_S
          wasShut = side < 0
          const floor = grid.floorUnder(x, z, Math.min(HEIGHT, at + KERB))
          if (Math.abs(floor - at) < DROP) y = floor
        }
        times.push(times[i - 1] + each + more)
        if (i % 8 === 0) yield
      }
      this.times.set(n, times)
    }
    // (What stands there for now, or was turned back from, is not kept.)
    const shut = [...shunned.map((p) => ({ ...p, r: SHUNNED_R })), ...wrecks.map((c) => ({ x: c.x, z: c.z, r: 1.2 }))].filter((p) => dots.some((d) => far(d, p) < p.r))
    if (!shut.length) return times
    const with_ = [...times]
    for (const p of shut) for (let i = Math.max(1, dots.findIndex((d) => far(d, p) < p.r)); i < with_.length; i++) with_[i] += p.r === SHUNNED_R ? SHUT_S * 2 : ASIDE_S
    return with_
  }

  /** Where no car gets by on any of the streets, on the ground as it is; not looked at where it is `isAsMade`. */
  shutOn(grid: Grid, isAsMade: (x: number, z: number) => boolean = () => false): Point[] {
    this.forget()
    return this.roads.flatMap((_, n) => {
      const { dots, length, v } = this.stretch(n)
      const work = this.timesOf(n, grid, [], [], isAsMade)
      let is = work.next()
      while (!is.done) is = work.next()
      const times = is.value
      return dots.filter((_, i) => i && times[i] - times[i - 1] > length / (dots.length - 1) / v + SHUT_S / 2).map(({ x, z }) => ({ x, z }))
    })
  }

  /** From some places, over the ground, to the streets near by (and to `to`, if that is nearer than they are). */
  private *offRoad(grid: Grid, seeds: (Point & { y: number; s: number })[], wrecks: readonly CarInfo[], to: Point | null) {
    type Here = Point & { y: number; s: number; from: Here | null }
    const entries = new Map<number, Entry>()
    let straight: { s: number; path: Point[] } | null = null
    const open = new Heap<Here>()
    const seen = new Map<string, number>()
    const [x0, z0] = [seeds[0]?.x ?? 0, seeds[0]?.z ?? 0]
    const keyOf = (p: Point) => `${Math.round((p.x - x0) / STEP)},${Math.round((p.z - z0) / STEP)}`
    for (const p of seeds) seen.set(keyOf(p), p.s), open.put(p.s, { ...p, from: null })
    const pathOf = (p: Here) => {
      const path: Point[] = []
      for (let q: Here | null = p; q; q = q.from) path.unshift({ x: q.x, z: q.z })
      return path
    }
    let until = Infinity
    for (let n = 0; n < PLACES_MAX && open.least < until; n++) {
      const p = open.take()!
      if (p.s > (seen.get(keyOf(p)) ?? Infinity)) continue
      if (n % 8 === 7) yield
      if (to && !straight && far(p, to) < WALK_R[0] / 2) straight = { s: p.s, path: pathOf(p) }
      for (const d of this.lanesBy(p)) {
        const was = entries.get(d.on)
        if (was) continue
        entries.set(d.on, { on: d.on, at: d.at, s: p.s, path: pathOf(p) })
        until = Math.min(until, p.s + MORE_S)
      }
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
        const l = Math.hypot(dx, dz)
        const [x, z, s] = [p.x + dx * STEP, p.z + dz * STEP, p.s + (l * STEP) / OFF_V]
        const key = keyOf({ x, z })
        if (s >= (seen.get(key) ?? Infinity)) continue
        const y = this.roomAt(grid, x, z, dx / l, dz / l, p.y, wrecks)
        if (y === null) continue
        seen.set(key, s)
        open.put(s, { x, y, z, s, from: p })
      }
    }
    return { entries: [...entries.values()], straight }
  }
  /** The streets one is on there, both ways of each. */
  private lanesBy(p: Point) {
    const near: (Near & { far: number })[] = []
    const r = this.widest + 0.5
    const [i0, i1, k0, k1] = [p.x - r, p.x + r, p.z - r, p.z + r].map((v) => Math.floor(v / SQUARE))
    for (let i = i0; i <= i1; i++)
      for (let k = k0; k <= k1; k++)
        for (const d of this.placesIn((i + SQUARES_ROW / 2) * SQUARES_ROW + k + SQUARES_ROW / 2)) {
          const by = far(d, p)
          if (by < this.roads[d.on].w + 0.5) near.push({ ...d, far: by })
        }
    return near.sort((a, b) => a.far - b.far)
  }
  /** No way over the ground found: the nearest streets, as the crow flies, and those no farther off than so much more. */
  private straightTo(p: Point, more: number): Entry[] {
    const nearest = kept(this.roads.length * 2, (on) => {
      const { dots } = this.stretch(on)
      const k = dots.reduce((best, d, i) => (far(d, p) < far(dots[best], p) ? i : best), 0)
      return { k, r: far(dots[k], p) }
    })
    const least = this.lines.least(p.x, p.z, (on) => nearest(on).r)
    if (least === Infinity) return []
    return this.lines.near(p.x, p.z, least + more).flatMap((on): Entry[] => {
      const { k, r } = nearest(on)
      const { dots, length } = this.stretch(on)
      return r < least + more ? [{ on, at: (length * k) / (dots.length - 1), s: r / WALK_V, path: [] }] : []
    })
  }
  /** From the streets to a place: the last of it on foot. */
  private *waysIn(grid: Grid, to: Point, wrecks: readonly CarInfo[]) {
    for (const r of WALK_R) {
      const entries = yield* this.waysInFrom(grid, to, wrecks, r)
      if (entries.length) return entries
    }
    return []
  }
  private *waysInFrom(grid: Grid, to: Point, wrecks: readonly CarInfo[], r: number) {
    const all: Point[] = []
    for (let dx = -r; dx <= r; dx += STEP) for (let dz = -r; dz <= r; dz += STEP) if (Math.hypot(dx, dz) <= r && grid.isOpen(to.x + dx, to.z + dz)) all.push({ x: to.x + dx, z: to.z + dz })
    // (The ground is the lowest there is about it: a roof is over it.)
    const ground = Math.min(HEIGHT, ...all.filter((p) => grid.isKnown(p.x, p.z)).map((p) => grid.floorUnder(p.x, p.z, HEIGHT)))
    const seeds: (Point & { y: number; s: number })[] = []
    for (const [i, p] of all.entries()) {
      if (i % 12 === 11) yield
      const y = this.roomAt(grid, p.x, p.z, 1, 0, ground, wrecks) !== null ? this.roomAt(grid, p.x, p.z, 0, 1, ground, wrecks) : null
      if (y !== null) seeds.push({ ...p, y, s: far(p, to) / WALK_V })
    }
    const { entries } = yield* this.offRoad(grid, seeds, wrecks, null)
    return entries
  }

  // ── As it is told ──

  /** The way found, laid out: the line it goes by, and what is to be done on it. */
  private laid(from: Point, to: Point, best: { s: number; out: Entry; in: Entry; by: number[] }, last: Turn): Route {
    const by = [best.out.on, ...best.by]
    const legs: Leg[] = []
    const off = [from, ...best.out.path]
    if (lengthOf(off) > JOIN_R) legs.push({ line: off, name: null, way: null, isOff: true })
    by.forEach((n, i) => {
      const { dots: line, length, name, to: ways } = this.stretch(n)
      const way = i + 1 < by.length ? ways.find((w) => w.to === by[i + 1])! : null
      const cut = (at: number) => Math.round((at / (length || 1)) * (line.length - 1))
      const begin = i ? 0 : Math.min(cut(best.out.at) + 1, line.length - 1)
      const end = i === by.length - 1 ? Math.max(cut(best.in.at), begin) : line.length - 1
      legs.push({ line: [...line.slice(begin, end + 1), ...(way?.line ?? [])], name, way, isOff: false, isFork: way ? this.forkOf(n, way) : undefined })
    })
    const off_ = [...best.in.path].reverse()
    if (lengthOf(off_) > STOP_R) legs.push({ line: off_, name: null, way: null, isOff: true })
    return this.told(legs, best.s, last)
  }
  /** Straight on, but there is another way straight on beside it: which of them it is. */
  private forkOf(n: number, way: Way): Turn | undefined {
    if (way.isBack || Math.abs(way.turn) >= STRAIGHT) return undefined
    const other = this.stretch(n).to.find((w) => w !== way && !w.isBack && Math.abs(w.turn) < STRAIGHT)
    return other && (way.turn < other.turn ? 'keepLeft' : 'keepRight')
  }
  private told(legs: Leg[], s: number, last: Turn): Route {
    const dots: RouteDot[] = []
    const steps: (Step & { angle: number; isBack: boolean; isFork: boolean })[] = []
    let at = 0
    const add = (p: Point) => {
      const was = dots[dots.length - 1]
      if (was && far(was, p) < 0.05) return
      at += was ? far(was, p) : 0
      dots.push({ x: p.x, z: p.z, at })
    }
    legs.forEach(({ line, name, way, isOff, isFork }, i) => {
      const next = legs[i + 1]
      const turnLength = way ? lengthOf(way.line) : 0
      line.forEach(add)
      if (!next) return
      const angle = way ? way.turn : bendOf(line, next.line)
      const step = { at: at - turnLength, name: nameAfter(legs, i + 1), angle, isBack: !!way?.isBack, isFork: !!isFork }
      const turn: Turn | null = way?.isBack || Math.abs(angle) > BACK ? 'back' : angle > STRAIGHT ? 'right' : angle < -STRAIGHT ? 'left' : (isFork ?? (name && next.name && name !== next.name ? 'straight' : null))
      // Turns so near one another are one: left over both halves of a wide street, or back by two of them.
      const was = steps[steps.length - 1]
      if (was && !isOff && !next.isOff && step.at - was.at < ONE_TURN && !was.isFork && !isFork && (turn || next.name)) {
        was.angle += angle
        was.name = step.name ?? was.name
        was.turn = was.isBack || step.isBack || Math.abs(was.angle) > BACK ? 'back' : was.angle > STRAIGHT ? 'right' : was.angle < -STRAIGHT ? 'left' : 'straight'
        return
      }
      if (turn) steps.push({ ...step, turn })
    })
    steps.push({ turn: last, at, name: null, angle: 0, isBack: false, isFork: false })
    return { dots, steps: steps.map(({ turn, at, name }) => ({ turn, at, name })), length: at, s }
  }
}
type Leg = { line: Point[]; name: string | null; way: Way | null; isOff: boolean; isFork?: Turn }

const lengthOf = (line: readonly Point[]) => line.reduce((l, p, i) => l + (i ? far(line[i - 1], p) : 0), 0)
/** The street one comes into: of a slip road with no name, that it leads to. */
function nameAfter(legs: readonly Leg[], i: number) {
  for (let l = 0; i < legs.length && !legs[i].isOff && l < SLIP; i++) {
    if (legs[i].name) return legs[i].name
    l += lengthOf(legs[i].line)
  }
  return null
}
/** How far one turns from the end of one line into the beginning of another, each as it goes over some metres. */
function bendOf(a: readonly Point[], b: readonly Point[]) {
  const end = a[a.length - 1]
  const begin = [...a].reverse().find((p) => far(p, end) > 9) ?? a[0]
  const on = b.find((p) => far(p, b[0]) > 9) ?? b[b.length - 1]
  return turnOf(end.x - begin.x, end.z - begin.z, on.x - b[0].x, on.z - b[0].z)
}
/** How far it is on foot (m). */
const onFoot = (a: Point, b: Point) => Math.min(far(a, b) * WALK_K * 2, ...UNDERPASS.map((u) => Math.min(...UNDERPASS.map((v) => (u === v ? Infinity : (far(a, u) + far(u, v) + far(v, b)) * WALK_K)))))
