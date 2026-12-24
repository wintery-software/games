// The taxis that drove themselves, now that the machines have them: no one is in one. It goes along the lanes as any
// car, until it has a player before it with nothing between: it sounds its horn, leaves its lane and drives at them,
// turns round for another go, and gives up once it has struck them, lost them or tried for long enough; then it finds
// its way back to a lane. It turns no quicker than a car a player drives (driving.ts), so that one gets out of its
// way by stepping aside late, or by going where no car can. The traffic (traffic.ts) moves it, and strikes with it.
// What it sees with may be shot off (taxiEyes.ts): it has no one on a side it no longer sees to; and without what it
// finds its way by it is after no one, and goes wherever its wheels take it until it stands.

import { CAR_W, ofCar, outOfCar, type CarInfo } from './cars'
import { drive, DRIVE, type Driven } from './driving'
import { isInside, type Grid } from './grid'
import { numbers } from './numbers'
import { isOpen } from './shot'
import { type Loss, lossOf, seesTo, TAXIS_HAVE } from './taxiEyes'

type Point = { x: number; y: number; z: number }
/** One it may be after. `isDriving`: at the wheel of a car. */
export type Quarry = Point & { id: string; isSpared: boolean; isFolk: boolean; isDriving: boolean }
/** What one is about. */
export type Hunt = {
  /** Whom it is after; since when it has them; when it goes for them; and when and where it saw them last. */
  who: string | null
  since: number
  goAt: number
  seenAt: number
  last: Point
  /** It is after no one until then. */
  restUntil: number
  /** It backs up for so long yet; it has not come on for so long, though it would (s). */
  backS: number
  stuckS: number
  /** So many times it has run into something since it last went freely: each time it backs up farther. */
  bumps: number
  /** So far aside of where it means to go it turns, for what is in its way (rad); and when it looks again. */
  aside: number
  lookAt: number
  /** Its wheels, and the ground under them (driving.ts). */
  steer: number
  floors?: Driven['floors']
  /** What was told last of what it does. */
  told: TaxiDoes | null
  /** What each of the things it sees with has taken (as taxiEyes.ts has them); who shot off what it found its way by, and when; and what it does since, for how long. */
  taken: number[]
  lostBy: string | null
  lostAt: number
  whim: { v: number; steer: number; until: number } | null
}
/** It has found someone; goes for them; stops and backs, to come round; is done with them; or finds its way no more. */
export type TaxiDoes = 'locks' | 'charges' | 'backs' | 'rests' | 'lost'
export const calm = (): Hunt => ({ who: null, since: 0, goAt: 0, seenAt: 0, last: { x: 0, y: 0, z: 0 }, restUntil: 0, backS: 0, stuckS: 0, bumps: 0, aside: 0, lookAt: 0, steer: 0, told: null, taken: [], lostBy: null, lostAt: 0, whim: null })

/**
 * Of the cars that come, so many are one (`share`), and none where one was lately: gone (`goneS`), or destroyed
 * (`destroyedS`). It sees so far, by day and by night (`sees`, m); one it is after, a little farther (`keeps`). From its
 * horn it is `warnS` until it goes for them, as fast as `v` (m/s). It gives up on one it has been after for `mostS`, and
 * rests: `restS`, or `restStruckS` once it has struck them. Whoever destroys one has `xp` for it.
 */
export const TAXI_HUNT = numbers('taxiHunt', { share: [0, 1], sees: [1, 100], keeps: [1, 150], warnS: [0, 10], v: [2, 30], mostS: [1, 300], restS: [0, 300], restStruckS: [0, 300], goneS: [0, 3600], destroyedS: [0, 3600], xp: [0, 10_000, 'whole'] })
/** None comes within so far of another (m). */
export const TAXI_APART = 280
/** It gives up on one it has not seen for so long (s). */
const LOST_S = 4
/** As fast as it goes back to its lane (m/s); so far off its way it slows, to so much, to come round (rad, m/s). */
const HOME_V = 6
const TURN_AT = 0.6
const TURN_V = 5.5
/** With them so far off its way (rad), and no farther than this (m), it cannot come round to them: it stops and backs round. */
const BEHIND = 1.35
const BEHIND_R = 13
const BACK_S = 1.7
/** Not come on for so long, it backs off (s). */
const STUCK_S = 0.7
/** Faster than this it goes freely (m/s). */
const FREE_V = 6
const LOOK_EVERY_S = 0.2
/** The ways past what is in its way, the least first (rad); how high a step it takes (m); its eyes are so high (m). */
const ASIDE = [0, 0.3, -0.3, 0.6, -0.6, 0.95, -0.95, 1.4, -1.4]
const KERB = 0.55
const EYE_H = 1.75
const BODY_H = 1.1

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v))
const turned = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))

/**
 * What it does with nothing to find its way by, one after another by chance (`share`): as fast as it means to go (m/s;
 * backwards under 0), its wheel held so far to one side (0 to 1), for so long (s). The tall one, which does not know where
 * it is, swerves, goes round and round, and stands on its brakes. The golden one, blind to what is before it, takes all
 * for something in its way: it brakes, creeps on a little, and brakes again. The first of each is what it does at once.
 */
const WHIMS: Record<Loss, readonly { share: number; v: number; steer: readonly [number, number]; s: readonly [number, number] }[]> = {
  strays: [
    { share: 4, v: 10, steer: [0.45, 1], s: [0.6, 1.5] },
    { share: 3, v: 6.5, steer: [1, 1], s: [1.8, 3.4] },
    { share: 2, v: 0, steer: [0, 0.6], s: [0.5, 1.3] },
    { share: 1.5, v: -4, steer: [0.4, 1], s: [0.7, 1.4] },
  ],
  falters: [
    { share: 1, v: 0, steer: [0, 0.1], s: [0.7, 1.5] },
    { share: 1, v: 3, steer: [0, 0.2], s: [0.5, 1.1] },
  ],
}

/** No faster than this (m/s) for so long (s), it stands against something. */
const ASTRAY = { stuckV: 0.5, stuckS: 0.4 }

type Taxi = CarInfo & { hunt: Hunt }
export const lossOfTaxi = (c: CarInfo) => lossOf(c.look, c.harm.eyes)
export const isSeenBy = (c: CarInfo, p: { x: number; z: number }) => {
  const { along, across } = ofCar(c, p)
  return seesTo(c.look, c.harm.eyes ?? 0, along, across)
}
const canSee = (c: CarInfo, p: Point, grid: Grid, r = TAXI_HUNT.sees) => Math.hypot(p.x - c.x, p.z - c.z) < r && Math.abs(p.y - c.y) < 4 && isSeenBy(c, p) && isOpen(grid, { x: c.x, y: c.y + EYE_H, z: c.z }, { x: p.x, y: p.y + BODY_H, z: p.z })
const mayHunt = (p: Quarry) => !p.isFolk && !p.isSpared

/** Whom it is after now, for all it sees: whether it has just found someone. */
export function watch(c: Taxi, people: readonly Quarry[], time: number, grid: Grid): boolean {
  const { hunt } = c
  if (time < hunt.lookAt) return false
  hunt.lookAt = time + LOOK_EVERY_S
  if (hunt.who !== null) {
    const p = people.find((q) => q.id === hunt.who)
    if (p && mayHunt(p) && canSee(c, p, grid, TAXI_HUNT.keeps)) (hunt.seenAt = time), (hunt.last = { x: p.x, y: p.y, z: p.z })
    if (!p || !mayHunt(p) || time - hunt.seenAt > LOST_S || time - hunt.since > TAXI_HUNT.mostS) giveUp(c, time, TAXI_HUNT.restS)
    return false
  }
  if (time < hunt.restUntil) return false
  const farOf = (p: Point) => Math.hypot(p.x - c.x, p.z - c.z)
  const near = people.filter((p) => mayHunt(p) && canSee(c, p, grid)).sort((a, b) => farOf(a) - farOf(b))
  // (Only one there is a way to: not one behind a fence, on a wall or in a garden.)
  const p = near.find((q) => freeAhead(c, Math.atan2(q.x - c.x, q.z - c.z), farOf(q) - 1.5, grid, []) >= farOf(q) - 1.5)
  if (!p) return false
  goFor(c, p, time)
  return true
}
/** It has found them, or been struck by them. */
export function goFor({ hunt }: Taxi, p: Point & { id: string }, time: number) {
  Object.assign(hunt, { who: p.id, since: time, goAt: time + TAXI_HUNT.warnS, seenAt: time, last: { x: p.x, y: p.y, z: p.z }, backS: 0, stuckS: 0 })
}
export function giveUp({ hunt }: Taxi, time: number, restS: number = TAXI_HUNT.restStruckS) {
  Object.assign(hunt, { who: null, restUntil: time + restS, backS: 0, stuckS: 0 })
}
/** What it does now, if that is another thing than was told last; it is told by that. */
export function newsOf(c: Taxi, time: number): TaxiDoes | null {
  const { hunt } = c
  const does = lossOfTaxi(c) ? 'lost' : hunt.who === null ? (hunt.told && 'rests') : time < hunt.goAt ? 'locks' : hunt.backS > 0 ? 'backs' : 'charges'
  if (does === hunt.told) return null
  return (hunt.told = does)
}
export const isHunting = ({ hunt }: Taxi, time: number) => hunt.who !== null && time >= hunt.goAt

/** How far it can go on that way, no farther than `most` (m): over no step, and into nothing, nor any other car. */
function freeAhead(c: Taxi, facing: number, most: number, grid: Grid, others: readonly CarInfo[]) {
  const [sin, cos] = [Math.sin(facing), Math.cos(facing)]
  const half = CAR_W / 2
  let y = c.y
  for (let far = 1.5; far < most; far++) {
    const [x, z] = [c.x + sin * far, c.z + cos * far]
    if (!isInside(Math.floor(x), 0, Math.floor(z))) return far
    const floor = grid.floorUnder(x, z, y + KERB)
    if (y - floor > KERB || grid.isBlocked(x - half, floor + KERB, z - half, x + half, floor + 1.4, z + half)) return far
    if (others.some((o) => Math.abs(o.y - floor) < 1.5 && Math.hypot(o.x - x, o.z - z) < 5 && outOfCar({ x, y: o.y, z }, half, 1, o))) return far
    y = floor
  }
  return Infinity
}

/** Drives it on, off its lane, to a place, at so many m/s; what it ran into, as `drive` tells it. `into`: a car it means to strike. */
function steerTo(c: Taxi, to: { x: number; z: number }, v: number, power: number, dt: number, time: number, grid: Grid, others: readonly CarInfo[], into: number | null) {
  const { hunt } = c
  const far = Math.hypot(to.x - c.x, to.z - c.z)
  const way = Math.atan2(to.x - c.x, to.z - c.z)
  // (Looked at as often as for them, a moment apart.)
  if (Math.floor(time / LOOK_EVERY_S) !== Math.floor((time - dt) / LOOK_EVERY_S)) {
    const most = Math.min(far, 6 + Math.abs(c.v) * 0.8)
    const inWay = others.filter((o) => o.id !== into && Math.hypot(o.x - c.x, o.z - c.z) < most + 6)
    const tried = ASIDE.map((aside) => ({ aside, free: freeAhead(c, way + aside, most, grid, inWay) }))
    hunt.aside = (tried.find(({ free }) => free === Infinity) ?? tried.reduce((a, b) => (b.free > a.free ? b : a))).aside
  }
  const off = turned(way + hunt.aside - c.facing)
  if (hunt.backS <= 0 && ((Math.abs(off) > BEHIND && far < BEHIND_R) || hunt.stuckS > STUCK_S)) (hunt.backS = BACK_S), (hunt.stuckS = 0)
  const isBacking = hunt.backS > 0
  // (Its brakes first: it backs only once it stands.)
  if (isBacking && c.v < 0.5) hunt.backS -= dt
  if (isBacking && Math.abs(off) < 0.4 && c.v < -0.5) hunt.backS = Math.min(hunt.backS, 0.3)
  const most = Math.abs(off) > TURN_AT ? Math.min(v, TURN_V) : v
  const wheel = isBacking
    ? { gas: -1, steer: clamp(-off * 2, -1, 1), isBraking: false }
    : { gas: 1, steer: clamp(off * 1.8, -1, 1), isBraking: c.v > most + 1.5 }
  const d: Driven = { x: c.x, y: c.y, z: c.z, facing: c.facing, tilt: c.tilt, v: c.v, steer: hunt.steer, floors: hunt.floors }
  const hit = drive(d, c.look, wheel, (most / DRIVE.v) * power, dt, grid, others)
  Object.assign(c, { x: d.x, y: d.y, z: d.z, facing: turned(d.facing), tilt: d.tilt, v: d.v })
  Object.assign(hunt, { steer: d.steer, floors: d.floors })
  hunt.stuckS = !isBacking && Math.abs(c.v) < 0.6 ? hunt.stuckS + dt : 0
  // (What is behind it stops it too: on, then.)
  if (hit.v) hunt.backS = isBacking ? 0 : BACK_S * (0.7 + 0.4 * Math.min(3, hunt.bumps++))
  if (c.v > FREE_V) hunt.bumps = 0
  return hit
}
/** It finds its way no more, by whose doing. */
export function lose({ hunt }: Taxi, by: string | null, time: number) {
  Object.assign(hunt, { who: null, lostBy: by, lostAt: time, whim: null, backS: 0, stuckS: 0 })
}
/** On, with nothing to find its way by; after long enough it stands, for good. */
export function goAstray(c: Taxi, loss: Loss, power: number, dt: number, time: number, grid: Grid, others: readonly CarInfo[], rnd: () => number) {
  const { hunt } = c
  const isDone = time - hunt.lostAt > (loss === 'strays' ? TAXIS_HAVE.straysS : TAXIS_HAVE.faltersS)
  if (!isDone && (!hunt.whim || time >= hunt.whim.until)) {
    const all = WHIMS[loss]
    let at = rnd() * all.reduce((sum, w) => sum + w.share, 0)
    const { v, steer, s } = hunt.whim ? (all.find((w) => (at -= w.share) < 0) ?? all[0]) : all[0]
    const between = ([a, b]: readonly [number, number]) => a + (b - a) * rnd()
    hunt.whim = { v, steer: between(steer) * (rnd() < 0.5 ? -1 : 1), until: time + between(s) }
  }
  const { v, steer } = isDone ? { v: 0, steer: 0 } : hunt.whim!
  const most = Math.abs(v)
  const wheel = { gas: Math.sign(v), steer, isBraking: !v || (c.v * v > 0 && Math.abs(c.v) > most + 1.5) }
  const d: Driven = { x: c.x, y: c.y, z: c.z, facing: c.facing, tilt: c.tilt, v: c.v, steer: hunt.steer, floors: hunt.floors }
  const hit = drive(d, c.look, wheel, (most / (v < 0 ? DRIVE.backV : DRIVE.v)) * power, dt, grid, others)
  Object.assign(c, { x: d.x, y: d.y, z: d.z, facing: turned(d.facing), tilt: d.tilt, v: d.v })
  Object.assign(hunt, { steer: d.steer, floors: d.floors })
  // (Off again from what it ran into, or stands against, the other way.)
  hunt.stuckS = v && Math.abs(c.v) < ASTRAY.stuckV ? hunt.stuckS + dt : 0
  if (loss === 'strays' && v && !isDone && hunt.stuckS > ASTRAY.stuckS) {
    hunt.stuckS = 0
    hunt.whim = { v: v > 0 ? -4 : 6.5, steer: (0.3 + 0.7 * rnd()) * (rnd() < 0.5 ? -1 : 1), until: time + 0.7 + 0.8 * rnd() }
  }
  return hit
}
/** At whoever it is after, or where it saw them last. */
export function chase(c: Taxi, people: readonly Quarry[], power: number, dt: number, time: number, grid: Grid, others: readonly CarInfo[]) {
  const p = people.find((q) => q.id === c.hunt.who)
  const isSeen = p && time - c.hunt.seenAt < LOOK_EVERY_S * 2
  const theirs = p?.isDriving ? others.find((o) => o.harm.who === p.id) : undefined
  return steerTo(c, isSeen ? p : c.hunt.last, TAXI_HUNT.v, power, dt, time, grid, others, theirs?.id ?? null)
}
/** Back to a place on a lane. */
export const goHome = (c: Taxi, to: { x: number; z: number }, power: number, dt: number, time: number, grid: Grid, others: readonly CarInfo[]) => steerTo(c, to, HOME_V, power, dt, time, grid, others, null)
