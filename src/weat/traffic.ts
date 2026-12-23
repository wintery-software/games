// The people fleeing by car: along the real lanes of the streets (lanes.json, by scripts/weat_lanes.py), from out of
// sight of everyone to out of sight again. They steer round zombies, and round someone in the road, as well as a
// frightened driver can: seen late, and turned from no quicker than a car turns; whoever is still in the way is run
// into: knocked off their feet, run over where they lie, now and then dragged along under it. They stop for no one,
// but that some do with a player under them. The world (game.ts) moves them on and tells the
// pages; none are kept.

import { AXLE, BODIES, CAR_L, CAR_W, DRAG_AT, DRAG_K, inCar, LOADS, ofCar, outOfCar, type CarInfo } from './cars'
import { HEIGHT, isInside, type Grid } from './grid'
import type { Zombie } from './horde'
import LANES from './lanes.json'
import type { News } from './net'
import { zombieOf } from './zombies'

/** `at`: x and z, one place after another; `to`: the lanes it leads into (none: out of the area); `v`: as fast as it is driven (m/s). */
export type Lane = { at: number[]; to: number[]; v: number; isTurn?: number }
/** `isLying`: knocked off their feet; `isUnder`: under a car. */
export type Walking = { id: string; x: number; y: number; z: number; isSpared: boolean; isLying: boolean; isUnder: boolean }
/** A place on its way: how far along it is, and as fast as it is driven there. */
type Dot = { x: number; z: number; at: number; v: number }
export type Car = CarInfo & {
  way: Dot[]
  /** The lane its way ends in, and how far along its way it is. */
  lane: number
  s: number
  /** How far to the right of its lane it is, on its way to, and how fast it goes there. */
  side: number
  sideTo: number
  sideV: number
  /** Whom its driver has before them, and since when; how long they take to act on it (s). */
  seen: Map<string | number, number>
  reactS: number
  /** As fast as it means to go. */
  vTo: number
  thinkAt: number
  temper: Temper
  /** When it last had anything before it to sound its horn at; so many times it will sound its horn yet, and when next. */
  mindedAt: number
  honksLeft: number
  honkAt: number
  /** How long it has stood. */
  stuckS: number
  /** Whom it struck last, and when. */
  struck: Map<string | number, number>
  /** Whom it drags along under it: where in it they are, and when it hurts them again. */
  under: { who: Zombie | Walking; along: number; across: number; hurtAt: number } | null
  /** Its driver stands on the brake until then. */
  haltUntil: number
}
/** How a driver is with the horn. */
type Temper = keyof typeof TEMPERS
type Host = {
  grid: () => Grid
  rnd: () => number
  people: () => Walking[]
  zombies: () => Iterable<Zombie>
  /** One struck, so hard, thrown so fast; one only pushed aside. */
  knock: (z: Zombie, damage: number, push: { x: number; z: number }, downS: number) => void
  shove: (z: Zombie, x: number, z2: number) => void
  /** Someone run into: so hard, thrown so fast, and knocked off their feet for so long (s; 0: they are not). */
  ram: (id: string, damage: number, push: { x: number; z: number }, downS: number) => void
  /** One of either dragged under a car from now on, or let go of (null) and down for `s` more; whether they are. */
  pin: (who: Zombie | Walking, car: number | null, s: number) => boolean
  /** Dragged there, and hurt so much by it; whether there is anyone left to drag. */
  drag: (who: Zombie | Walking, to: { x: number; y: number; z: number }, facing: number, damage: number) => boolean
  tell: (news: News) => void
}

/** They come from so far off to whoever is nearest, and are gone past this (m). */
const COME_R = [72, 118] as const
const GO_R = 138
/** So many round one, by day and by night; the most there are; one more so often (s); and none nearer to another (m). */
const ROUND = [8, 6] as const
export const CARS_MAX = 40
const COME_EVERY_S = 0.9
const APART = 13
/** One comes only where it has so far to go (m). */
const GO_ON = 20
/** A place every so far along a lane (m), and how far ahead its way is known. */
const DOT = 1
const AHEAD = 62
const BEHIND = 6
const THINK_EVERY_S = 0.2
/** How they pull away, brake, and brake for a bend (m/s²). */
const PULL = 3.6
const BRAKE = 8.5
const BEND_BRAKE = 4.5
/** The sides they may take, right of their lane (m), and how much room they leave. */
/** They see someone on the road so far off (m), by day and by night, and take so long to act on it (s). */
const SEE_R = [26, 17] as const
const REACT_S = [0.6, 1.2] as const
/** How quickly it moves over: so fast at the most (m/s), and for each m/s it goes; and how soon it is that fast (m/s²). */
const OVER_V = 2.1
const OVER_K = 0.17
const OVER_PULL = 4.2
/** With no way round them it slows for zombies to so much of what it drives there, and goes through. */
const THROUGH_K = 0.6
const SIDES = [0, 0.8, -0.8, 1.6, -1.6, 2.4, -2.4, 3.2, -3.2]
const ROOM = 0.45
const GAP = 1.3
const BODY_R = 0.3
/** Up a kerb, no higher (m). */
const KERB = 0.55
/** Slowed down to this among zombies, it pushes on through them. */
const PUSH_V = 2.2
/** Stood behind another for so long, it is let through, if no one is near; or gone. */
const JAM_S = 7
const GONE_S = 25
/**
 * The tempers of drivers, `share` of them each. Someone in the way so near (`r`, m) is honked at, so often (`chance`), so
 * many times (`n`), each one held so often (`long`). `isWild`: at zombies and at a car before them too, and all over
 * again after so long (`restS`).
 */
const TEMPERS = {
  calm: { share: 0.35, r: 0, chance: 0, n: [0, 0], long: 0, isWild: false, restS: 0 },
  plain: { share: 0.42, r: 20, chance: 0.45, n: [1, 1], long: 0.1, isWild: false, restS: 0 },
  angry: { share: 0.23, r: 42, chance: 1, n: [2, 5], long: 0.5, isWild: true, restS: 7 },
} as const
/** From one press of the horn to the next (s), after a short one and a long one. */
const PRESS_S = [0.7, 1.9] as const
/** Nothing in its way for so long, and what comes next is something new (s). */
const MIND_S = 4
/** A driver minds a car before them that goes no faster than this (m/s), so near (m). */
const CRAWL_V = 1.5
const CRAWL_R = 8
/** From this speed on, what it runs into is hurt; and again only after so long (s). */
const HURT_V = 2.6
const STRUCK_S = 0.8
/** One who is well lives through it, however fast. */
const HARM_MAX = 85
/** Run into this fast for each man's weight (m/s), one goes down: for so long, and so much longer for each m/s, and that much more at random (s). */
const DOWN_V = 3.5
const DOWN_S = 1.4
const DOWN_V_S = 0.07
const DOWN_MORE_S = 0.6
/** Someone lying is so high (m); what a car does to them as it goes over them, of what it does to one standing. */
const LYING_H = 0.35
const OVER_HARM = 0.55
/** One run over, or run into head on (no farther than this from its middle, m), is caught under it so often: from this speed on. */
const CATCH_V = 4.5
const CATCH_OVER = 0.35
const CATCH_HEAD_ON = 0.12
const HEAD_ON = 0.6
/** Dragged along, one is hurt so much for each m/s, so often (s), until dead or the car stands; let go of, one lies there so long. With someone under it a car goes only so fast. */
const DRAG_HARM = 0.9
const DRAG_EVERY_S = 0.4
const DRAG_END_V = 0.8
const LET_GO_S = 2.2
const DRAG_PACE = 0.75
/** Drivers who stop with a player under them, and for how long (s). */
const HALTS: ReadonlySet<Temper> = new Set(['calm'])
const HALT_S = 3.5

const round = (v: number) => Math.round(v * 100) / 100
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v))
/** The harm done by a car so fast. */
export const ramHarm = (v: number) => (v < HURT_V ? 0 : 0.3 * v * v + 3)

/** A lane's places, evenly. */
function dotsOf({ at, v }: Lane) {
  const dots: Omit<Dot, 'at'>[] = [{ x: at[0], z: at[1], v }]
  for (let i = 2; i < at.length; i += 2) {
    const [x0, z0, x1, z1] = [at[i - 2], at[i - 1], at[i], at[i + 1]]
    const n = Math.max(1, Math.round(Math.hypot(x1 - x0, z1 - z0) / DOT))
    for (let k = 1; k <= n; k++) dots.push({ x: x0 + ((x1 - x0) * k) / n, z: z0 + ((z1 - z0) * k) / n, v })
  }
  return dots
}

/** How far (x, z) is from the middle of the nearest lane there is (m). */
export function farOfLane(x: number, z: number, lanes: readonly Lane[] = LANES) {
  let least = Infinity
  for (const { at } of lanes)
    for (let i = 2; i < at.length; i += 2) {
      const [ax, az] = [at[i - 2], at[i - 1]]
      const [dx, dz] = [at[i] - ax, at[i + 1] - az]
      const k = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1), 0, 1)
      least = Math.min(least, (ax + dx * k - x) ** 2 + (az + dz * k - z) ** 2)
    }
  return Math.sqrt(least)
}

export class Traffic {
  all = new Map<number, Car>()
  private time = 0
  private comeAt = 0
  private ids = 1
  private dots: Omit<Dot, 'at'>[][]

  constructor(
    private host: Host,
    private lanes: readonly Lane[] = LANES,
  ) {
    this.dots = lanes.map(dotsOf)
  }

  infoOf = (c: Car): CarInfo => ({ id: c.id, look: c.look, x: round(c.x), y: round(c.y), z: round(c.z), facing: round(c.facing), tilt: round(c.tilt), v: round(c.v) })

  tick(dt: number, night: boolean) {
    this.time += dt
    const people = this.host.people()
    const farOf = (p: { x: number; z: number }) => Math.min(...people.map((q) => Math.hypot(q.x - p.x, q.z - p.z)))
    for (const c of [...this.all.values()]) if (farOf(c) > GO_R || (c.stuckS > GONE_S && farOf(c) > COME_R[0])) this.drop(c)
    this.come(people, farOf, night)
    const zombies = [...this.host.zombies()]
    for (const c of [...this.all.values()]) {
      if (this.time >= c.thinkAt) (c.thinkAt = this.time + THINK_EVERY_S), this.think(c, people, zombies, night)
      if (!this.move(c, dt)) this.drop(c)
      else this.drag(c, dt), this.meet(c, people, zombies)
    }
  }
  private drop(c: Car) {
    this.letGo(c)
    this.all.delete(c.id)
    this.host.tell({ t: 'carGone', id: c.id })
  }

  // ── Coming ──

  private come(people: Walking[], farOf: (p: { x: number; z: number }) => number, night: boolean) {
    const { rnd } = this.host
    if (this.time < this.comeAt || this.all.size >= CARS_MAX) return
    this.comeAt = this.time + COME_EVERY_S * (0.5 + rnd())
    for (const p of people) {
      let n = 0
      for (const c of this.all.values()) if (Math.hypot(c.x - p.x, c.z - p.z) < GO_R) n++
      if (n >= ROUND[night ? 1 : 0]) continue
      // Any place on a lane out of sight; of a few, the one that leads nearest to them.
      let best: { lane: number; i: number; near: number } | null = null
      for (let tries = 0, found = 0; tries < 400 && found < 4; tries++) {
        const lane = Math.floor(rnd() * this.lanes.length)
        const i = Math.floor(rnd() * this.dots[lane].length)
        const at = this.dots[lane][i]
        // (Nor where it would leave the area at once.)
        if (!this.lanes[lane].to.length && this.dots[lane].length - i < GO_ON) continue
        if (this.lanes[lane].isTurn || Math.hypot(at.x - p.x, at.z - p.z) > COME_R[1] || farOf(at) < COME_R[0]) continue
        found++
        if ([...this.all.values()].some((c) => Math.hypot(c.x - at.x, c.z - at.z) < APART)) continue
        const to = this.dots[lane][Math.min(this.dots[lane].length - 1, i + 1)]
        const from = this.dots[lane][Math.max(0, i - 1)]
        const near = ((to.x - from.x) * (p.x - at.x) + (to.z - from.z) * (p.z - at.z)) / Math.hypot(p.x - at.x, p.z - at.z)
        if (!best || near > best.near) best = { lane, i, near }
      }
      if (best) this.add(best.lane, best.i)
    }
  }
  /** One on a lane, at the i-th of its places, going as fast as it is driven there. */
  add(lane: number, i = 0): Car {
    const { rnd } = this.host
    const way = this.dots[lane].slice(i).map((d, k) => ({ ...d, at: k * DOT }))
    const { x, z, v } = way[0]
    const c: Car = { id: this.ids++, look: Math.floor(rnd() * BODIES) + BODIES * (rnd() < 0.55 ? 0 : Math.floor(rnd() * LOADS)), x, z, y: this.host.grid().floorUnder(x, z, HEIGHT), facing: 0, tilt: 0, v, way, lane, s: 0, side: 0, sideTo: 0, sideV: 0, vTo: v, thinkAt: 0, temper: this.temper(), mindedAt: -Infinity, honksLeft: 0, honkAt: 0, stuckS: 0, seen: new Map(), reactS: REACT_S[0] + (REACT_S[1] - REACT_S[0]) * rnd(), struck: new Map(), under: null, haltUntil: 0 }
    this.measure(c.way, 0)
    this.goOn(c)
    this.place(c)
    this.all.set(c.id, c)
    this.host.tell({ t: 'car', car: this.infoOf(c) })
    return c
  }
  private temper(): Temper {
    let k = this.host.rnd()
    return (Object.keys(TEMPERS) as Temper[]).find((t) => (k -= TEMPERS[t].share) < 0) ?? 'plain'
  }
  /** How far along each place of a way is, from the i-th on. */
  private measure(way: Dot[], i: number) {
    for (let k = Math.max(1, i); k < way.length; k++) way[k].at = way[k - 1].at + Math.hypot(way[k].x - way[k - 1].x, way[k].z - way[k - 1].z)
  }
  /** Its way made longer, into one lane after another. */
  private goOn(c: Car) {
    while (c.way.at(-1)!.at < c.s + AHEAD) {
      const { to } = this.lanes[c.lane]
      if (!to.length) return
      // (Straight on rather than round a corner.)
      const weights = to.map((j) => this.lanes[j].v ** 1.5)
      let k = this.host.rnd() * weights.reduce((a, b) => a + b)
      c.lane = to[weights.findIndex((w) => (k -= w) < 0)] ?? to[0]
      const n = c.way.length
      for (const d of this.dots[c.lane].slice(1)) c.way.push({ ...d, at: 0 })
      this.measure(c.way, n)
    }
  }

  // ── Which way, and how fast ──

  private think(c: Car, people: Walking[], zombies: Zombie[], night: boolean) {
    const grid = this.host.grid()
    const sight = clamp((c.v * c.v) / (2 * BRAKE) + c.v * 1.3 + 7, 14, 42)
    const from = c.way.findIndex((d) => d.at >= c.s)
    if (from < 0) return
    const dots: Dot[] = []
    for (let i = from; i < c.way.length && c.way[i].at < c.s + sight; i++) dots.push(c.way[i])
    if (dots.length < 2) return void (c.vTo = c.way.at(-1)!.v)
    const wayAt = (i: number) => {
      const [a, b] = [dots[Math.max(0, i - 1)], dots[Math.min(dots.length - 1, i + 1)]]
      const l = Math.hypot(b.x - a.x, b.z - a.z) || 1
      return { x: (b.x - a.x) / l, z: (b.z - a.z) / l }
    }
    /** Where something is along its way: how far ahead of its middle, how far to the right of its lane, and which way it leads there. */
    const placed = (p: { x: number; y: number; z: number }) => {
      if (Math.hypot(p.x - c.x, p.z - c.z) > sight + 4 || Math.abs(p.y - c.y) > 3.5) return null
      let best = 0
      let near = Infinity
      dots.forEach((d, i) => {
        const far = (d.x - p.x) ** 2 + (d.z - p.z) ** 2
        if (far < near) (near = far), (best = i)
      })
      const w = wayAt(best)
      const [dx, dz] = [p.x - dots[best].x, p.z - dots[best].z]
      return { ahead: dots[best].at - c.s + dx * w.x + dz * w.z, off: dz * w.x - dx * w.z, way: w }
    }
    const found = <X extends { x: number; y: number; z: number }>(all: Iterable<X>) => {
      const near: { it: X; ahead: number; off: number; way: { x: number; z: number } }[] = []
      for (const it of all) {
        const p = placed(it)
        if (p && p.ahead > -CAR_L / 2 && p.ahead < sight + 2 && Math.abs(p.off) < 6) near.push({ it, ...p })
      }
      return near
    }
    // (Only those its driver has had before them for a moment.)
    const before = new Map<string | number, number>()
    const noticed = <X extends { it: { id: string | number }; ahead: number }>(all: X[]) =>
      all.filter(({ it: { id }, ahead }) => {
        if (ahead > SEE_R[night ? 1 : 0]) return false
        const since = c.seen.get(id) ?? this.time
        before.set(id, since)
        return this.time - since >= c.reactS
      })
    const [allMob, allWalking] = [found(zombies), found(people)]
    const [mob, walking] = [noticed(allMob), noticed(allWalking)]
    c.seen = before
    const isLetThrough = c.stuckS > JAM_S
    const cars = found([...this.all.values()].filter((o) => o !== c)).flatMap(({ it, ahead, off, way }) => {
      if (ahead < 0.5) return []
      const along = Math.sin(it.facing) * way.x + Math.cos(it.facing) * way.z
      // (Of two whose ways cross, the one that came first goes first; and the one long stood is let go.)
      if (Math.abs(along) < 0.75 && (isLetThrough || (it.id > c.id && it.v > 1))) return []
      if (isLetThrough && along < -0.5) return []
      const wide = CAR_W / 2 + Math.abs(along) * (CAR_W / 2) + (1 - Math.abs(along)) * (CAR_L / 2)
      const long = CAR_L / 2 + (1 - Math.abs(along)) * (CAR_W / 2) + Math.abs(along) * (CAR_L / 2)
      return [{ off, wide, free: ahead - long, v: along > 0.5 ? it.v * along : 0, isOncoming: along < -0.5 }]
    })
    /** How far it may go `side` of its lane: before it meets a zombie, or another car (going so fast), or whoever walks there. */
    const freeOf = (side: number) => {
      let zombie = Infinity
      let person = Infinity
      let car = { free: Infinity, v: 0 }
      const reach = CAR_W / 2 + BODY_R
      for (const m of mob) if (Math.abs(m.off - side) < reach + ROOM) zombie = Math.min(zombie, m.ahead - CAR_L / 2 - BODY_R)
      for (const w of walking) if (Math.abs(w.off - side) < reach + ROOM) person = Math.min(person, w.ahead - CAR_L / 2 - BODY_R)
      for (const o of cars) {
        if (Math.abs(o.off - side) > o.wide + 0.25) continue
        // (One that comes the other way: each has half of what is between.)
        const free = o.isOncoming ? o.free / 2 - 2 : o.free
        if (free + o.v < car.free + car.v) car = { free, v: o.v }
      }
      return { zombie, person, car }
    }
    /** How far there is room for it there: nothing stands in the way, and it is no more than a kerb up or down. */
    const roomOf = (side: number, most: number) => {
      let y = c.y
      for (let i = 0; i < dots.length && dots[i].at - c.s < most; i += 2) {
        const w = wayAt(i)
        const [x, z] = [dots[i].x - w.z * side, dots[i].z + w.x * side]
        if (!isInside(Math.floor(x), 0, Math.floor(z))) return dots[i].at - c.s
        const floor = grid.floorUnder(x, z, y + KERB)
        if (y - floor > KERB || grid.isBlocked(x - CAR_W / 2, floor + KERB, z - CAR_W / 2, x + CAR_W / 2, floor + 1.4, z + CAR_W / 2)) return dots[i].at - c.s - CAR_L / 2
        y = floor
      }
      return Infinity
    }
    let best = { side: c.sideTo, score: -Infinity, free: freeOf(0) }
    for (const side of SIDES) {
      const free = freeOf(side)
      let far = Math.min(sight, free.zombie, free.person, free.car.free + free.car.v * 2)
      const cost = Math.abs(side) * 1.6 + Math.abs(side - c.sideTo) * 1.6
      if (far - cost <= best.score) continue
      far = Math.min(far, roomOf(side, far + CAR_L))
      if (far - cost > best.score) best = { side, score: far - cost, free }
      if (!side && !c.sideTo && far >= sight) break
    }
    c.sideTo = best.side
    // (As it moves over it still has before it what is where it is now.)
    const now = Math.abs(best.side - c.side) > 0.5 ? freeOf(c.side) : best.free
    const { free } = best
    const stop = (far: number) => Math.sqrt(2 * BRAKE * 0.7 * Math.max(0, far - GAP))
    const through = Math.max(PUSH_V, dots[0].v * THROUGH_K)
    let v = Math.min(Math.max(through, stop(free.zombie)), free.car.v + stop(free.car.free), now.car.v + stop(now.car.free))
    for (const d of dots) v = Math.min(v, Math.sqrt(d.v * d.v + 2 * BEND_BRAKE * Math.max(0, d.at - c.s)))
    c.vTo = this.time < c.haltUntil ? 0 : v * (c.under ? DRAG_PACE : 1)
    // (An angry one sounds the horn as soon as anyone can be seen at all.)
    const inWay = (all: { ahead: number; off: number }[]) => Math.min(...all.filter((p) => p.ahead > 0 && Math.abs(p.off - c.side) < CAR_W / 2 + BODY_R + ROOM).map((p) => p.ahead - CAR_L / 2))
    const { isWild } = TEMPERS[c.temper]
    const { car } = freeOf(c.side)
    this.honk(c, Math.min(inWay(allWalking), isWild ? inWay(allMob) : Infinity, isWild && car.v < CRAWL_V && car.free < CRAWL_R ? car.free : Infinity))
  }
  /** Sounds its horn, or not, as its driver is, at what is before it so far off. */
  private honk(c: Car, far: number) {
    const { rnd } = this.host
    const { r, chance, n, long, restS, isWild } = TEMPERS[c.temper]
    if (far > r) {
      c.honksLeft = 0
      return
    }
    // (Its mind is made up once about what it goes round, though that is out of its way for a moment.)
    const isNew = this.time - c.mindedAt > MIND_S
    c.mindedAt = this.time
    if (!c.honksLeft && (isNew || (isWild && this.time >= c.honkAt + restS))) {
      if (rnd() < chance) c.honksLeft = n[0] + Math.floor(rnd() * (n[1] - n[0] + 1))
    }
    if (!c.honksLeft || this.time < c.honkAt) return
    const isLong = rnd() < long
    c.honksLeft--
    c.honkAt = this.time + PRESS_S[isLong ? 1 : 0] * (0.8 + rnd() * 0.5)
    this.host.tell({ t: 'honk', id: c.id, isLong })
  }

  // ── On its way ──

  /** Where it is by its way; whether it still has one. */
  private place(c: Car) {
    const at = (s: number) => {
      const next = c.way.findIndex((d) => d.at >= s)
      const i = next < 0 ? c.way.length - 1 : Math.max(1, next)
      const [a, b] = [c.way[i - 1], c.way[i]]
      const k = clamp((s - a.at) / (b.at - a.at || 1), 0, 1)
      return { x: a.x + (b.x - a.x) * k, z: a.z + (b.z - a.z) * k }
    }
    const [p, front, back] = [at(c.s), at(Math.min(c.s + AXLE, c.way.at(-1)!.at)), at(Math.max(c.s - AXLE, c.way[0].at))]
    const l = Math.hypot(front.x - back.x, front.z - back.z)
    const [wx, wz] = l > 0.01 ? [(front.x - back.x) / l, (front.z - back.z) / l] : [Math.sin(c.facing), Math.cos(c.facing)]
    c.x = p.x - wz * c.side
    c.z = p.z + wx * c.side
    // (Its nose goes with it as it moves over.)
    const lean = clamp(c.sideV / Math.max(3, c.v), -0.35, 0.35)
    c.facing = Math.atan2(wx - wz * lean, wz + wx * lean)
  }
  private move(c: Car, dt: number) {
    c.v += clamp(c.vTo - c.v, -BRAKE * dt, PULL * dt)
    // (It moves over only as it goes, and slows into its new place.)
    const most = Math.min(OVER_V, c.v * OVER_K)
    c.sideV += clamp(clamp((c.sideTo - c.side) * 1.6, -most, most) - c.sideV, -OVER_PULL * dt, OVER_PULL * dt)
    c.side += c.sideV * dt
    c.s += c.v * dt
    c.stuckS = c.v < 0.6 ? c.stuckS + dt : 0
    this.goOn(c)
    if (c.s >= c.way.at(-1)!.at) return false
    while (c.way.length > 3 && c.way[1].at < c.s - BEHIND) c.way.shift()
    this.place(c)
    const grid = this.host.grid()
    const [sin, cos] = [Math.sin(c.facing) * AXLE, Math.cos(c.facing) * AXLE]
    const [front, back] = [grid.floorUnder(c.x + sin, c.z + cos, c.y + 1.1), grid.floorUnder(c.x - sin, c.z - cos, c.y + 1.1)]
    // (Its springs take up the steps of the ground.)
    const k = 1 - Math.exp(-dt * 9)
    c.y += ((front + back) / 2 - c.y) * k
    c.tilt += (Math.atan2(back - front, AXLE * 2) - c.tilt) * k
    return true
  }

  /** What it has run into. */
  private meet(c: Car, people: Walking[], zombies: Zombie[]) {
    const [sin, cos] = [Math.sin(c.facing), Math.cos(c.facing)]
    const canStrike = (id: string | number) => (c.struck.get(id) ?? -Infinity) < this.time - STRUCK_S
    // (Only what is before it, or was a moment ago, is run into: the rest walks into its side.)
    const isBefore = (p: { x: number; z: number }) => (p.x - c.x) * sin + (p.z - c.z) * cos > CAR_L / 2 - 1.2 - c.v * 0.1
    for (const z of zombies) {
      if (z.health <= 0 || z.under !== null || Math.abs(z.x - c.x) > 4 || Math.abs(z.z - c.z) > 4) continue
      const { h, mass } = zombieOf(z.kind)
      const isLying = z.downS > 0 || h < 1
      const out = outOfCar(z, BODY_R, isLying ? LYING_H : h, c)
      if (!out) continue
      if (isLying) {
        if (c.v > HURT_V && isBefore(z) && canStrike(z.id) && this.runOver(c, z)) this.host.knock(z, ramHarm(c.v) * 1.7 * OVER_HARM, { x: 0, z: 0 }, this.downFor(c.v))
        continue
      }
      if (c.v > HURT_V && isBefore(z) && canStrike(z.id)) {
        c.struck.set(z.id, this.time)
        const side = (z.x - c.x) * cos - (z.z - c.z) * sin < 0 ? -1 : 1
        this.host.tell({ t: 'ram', x: round(z.x), y: round(z.y), z: round(z.z), v: round(c.v) })
        const isDown = c.v / mass >= DOWN_V
        this.host.knock(z, ramHarm(c.v) * 1.7, { x: sin * c.v * 0.9 + cos * side * 3.6, z: cos * c.v * 0.9 - sin * side * 3.6 }, isDown ? this.downFor(c.v) : 0)
        if (isDown) this.headOn(c, z)
        c.v *= 0.82
      } else this.host.shove(z, out.x, out.z)
    }
    for (const p of people) {
      if (p.isSpared || p.isUnder || c.v < HURT_V || !isBefore(p) || !canStrike(p.id) || !outOfCar(p, BODY_R, p.isLying ? LYING_H : 1.7, c, 0.92)) continue
      if (p.isLying) {
        if (this.runOver(c, p)) this.host.ram(p.id, Math.min(HARM_MAX, ramHarm(c.v) * OVER_HARM), { x: 0, z: 0 }, this.downFor(c.v))
        continue
      }
      c.struck.set(p.id, this.time)
      const side = (p.x - c.x) * cos - (p.z - c.z) * sin < 0 ? -1 : 1
      this.host.tell({ t: 'ram', x: round(p.x), y: round(p.y), z: round(p.z), v: round(c.v) })
      this.host.ram(p.id, Math.min(HARM_MAX, ramHarm(c.v)), { x: sin * c.v * 0.55 + cos * side * 4, z: cos * c.v * 0.55 - sin * side * 4 }, c.v >= DOWN_V ? this.downFor(c.v) : 0)
      if (c.v >= DOWN_V) this.headOn(c, p)
      c.v *= 0.85
    }
    if (c.struck.size > 20) for (const [id, at] of c.struck) if (at < this.time - STRUCK_S) c.struck.delete(id)
  }

  // ── Whom it has under it ──

  private downFor = (v: number) => DOWN_S + v * DOWN_V_S + this.host.rnd() * DOWN_MORE_S
  /** It goes over one who lies before it; whether they are hurt by that alone, and not caught under it. */
  private runOver(c: Car, who: Zombie | Walking) {
    c.struck.set(who.id, this.time)
    this.host.tell({ t: 'ram', x: round(who.x), y: round(who.y), z: round(who.z), v: round(c.v * 0.6) })
    c.v *= 0.9
    return !this.catches(c, who, CATCH_OVER)
  }
  private headOn(c: Car, who: Zombie | Walking) {
    if (Math.abs(ofCar(c, who).across) < HEAD_ON) this.catches(c, who, CATCH_HEAD_ON)
  }
  private catches(c: Car, who: Zombie | Walking, chance: number) {
    if (c.under || c.v < CATCH_V || this.host.rnd() >= chance || !this.host.pin(who, c.id, 0)) return false
    c.under = { who, ...ofCar(c, who), hurtAt: this.time + DRAG_EVERY_S }
    if (typeof who.id === 'string' && HALTS.has(c.temper)) c.haltUntil = this.time + HALT_S
    return true
  }
  private letGo(c: Car) {
    if (c.under) this.host.pin(c.under.who, null, LET_GO_S)
    c.under = null
  }
  private drag(c: Car, dt: number) {
    const u = c.under
    if (!u) return
    if (c.v < DRAG_END_V) return this.letGo(c)
    u.along += (DRAG_AT - u.along) * (1 - Math.exp(-dt * DRAG_K))
    const at = inCar(c, u.along, u.across)
    const isHurt = this.time >= u.hurtAt
    if (isHurt) u.hurtAt = this.time + DRAG_EVERY_S
    if (!this.host.drag(u.who, { ...at, y: this.host.grid().floorUnder(at.x, at.z, c.y + 1.1) }, c.facing, isHurt ? c.v * DRAG_HARM : 0)) c.under = null
  }
}
