// What becomes of a car that is shot at, struck or blown up: its health, its tyres and its windows, and whoever drives
// it. Where a shot goes into it is found here, on the car as it is drawn (cars.ts): a tyre, a window and who sits behind
// it, or its body. The server goes by it (traffic.ts), and the page draws what is told of it.

import { bikeOf, BIKES, isBike, RIDES } from './bikes'
import { AXLE, isElectric, sizeOf, taxiOf, TWO_SEATER } from './cars'
import { pierced } from './guns'
import type { As } from './look'
import { numbers } from './numbers'
import { eyeIn, eyesOf, meantHigh, TAXIS_HAVE } from './taxiEyes'

/**
 * What a car stands: its `health`, much more than anyone has, so that it takes a gun or an explosive; a window's (`pane`: a
 * lone walker beats on it some 20 s); its `driver`'s. `ram`: each one it runs into costs it so much of the harm done to
 * them. A blow breaks a window beside it so often (`smash`), and a blade cuts a tyre so often (`slash`). Out of health it
 * burns for so long (`burnS`), then blows up, so far round (`blastR`, m) and so hard of a bomb's (`blastForce`).
 */
export const CAR_STANDS = numbers('carStands', { health: [1, 20000], pane: [1, 5000], driver: [1, 5000], ram: [0, 5], smash: [0, 1], slash: [0, 1], burnS: [0.5, 60], blastR: [0.5, 20], blastForce: [0, 3] })
/** That of a car by its look: a taxi of the machines stands far more, and what goes on two wheels less. */
export const healthOf = (look: number) => {
  const [kind, bike] = [taxiOf(look), bikeOf(look)]
  if (bike) return RIDES[bike].health
  return kind ? TAXIS_HAVE[kind] : CAR_STANDS.health
}
export const PANES = ['front', 'back', 'left', 'right'] as const
/** In fours: the front left, the front right, the back left, the back right. */
export const TYRES = 4
/** At the wheel; dead at it; gone from it; a player is at it; or no one is, and it drives itself (driverless.ts). */
export type Driver = 'in' | 'dead' | 'out' | 'player' | 'machine'
/** Whether it is driven by someone of the city, or by itself. */
export const isDriven = ({ driver }: { driver: Driver }) => driver === 'in' || driver === 'machine'
/** `flat`, `glass` and `cracked`: which tyres are, and which windows are broken, or cracked and soon to break, a bit each (as TYRES and PANES go); `burnS`: alight, it blows up in so long (s; 0: it is not); `isWreck`: it has. */
export type CarHarm = { health: number; flat: number; glass: number; cracked?: number; driver: Driver; burnS: number; isWreck: boolean; /** How much of its health went by what struck each side of it, a share of all it had (as PANES go). */ dents?: readonly number[]; /** Of a taxi of the machines: which of what it sees with are shot off, a bit each (taxiEyes.ts). */ eyes?: number; /** (On two wheels.) It lies on its side. */ isFallen?: boolean; /** The player at its wheel, and how they look. */ who?: string } & As
export const unharmed = (look = 0): CarHarm => ({ health: healthOf(look), flat: 0, glass: 0, driver: 'in', burnS: 0, isWreck: false })

/** How a window is. */
export type PaneState = 'whole' | 'cracked' | 'broken'
export const paneOf = ({ glass, cracked = 0 }: Pick<CarHarm, 'glass' | 'cracked'>, i: number): PaneState => (glass & (1 << i) ? 'broken' : cracked & (1 << i) ? 'cracked' : 'whole')
/** With this share of what a window stands left, it is cracked. */
export const CRACKED_AT = 0.6
/** The window on the side of it that a place is at, as the car has that. */
export function paneTo(look: number, { along, across }: { along: number; across: number }) {
  const { l, w } = sizeOf(look)
  const isAtEnd = Math.abs(along) - l / 2 > Math.abs(across) - w / 2
  return PANES.indexOf(isAtEnd ? (along > 0 ? 'front' : 'back') : across > 0 ? 'left' : 'right')
}

/** Where the driver sits, from a car's middle: to its front, and to its left (m). */
export const SEAT = { along: 0.1, across: 0.38 }
/** How high their head is, and the middle of a wheel (m). */
const HEAD_Y = 1.13
const WHEEL_Y = 0.33
/** One at the wheel is struck by what passes so near (m), no lower than their seat. */
const DRIVER_R = 0.34
const SEAT_Y = 0.4
/**
 * What a car takes of a shot's harm: of a round that pierces nothing `body`, of one that pierces all `pierced`; on a tyre
 * only `tyre` of that, through a window `pane`, and the more the better it pierces (guns.ts): it goes on into the body.
 * Whoever sits behind a whole window takes `glass` of it, and more of what pierces; behind a door they are safe but from
 * what pierces at least so well (`door`), and take as much of that as it pierces.
 */
export const CAR_SHOT = numbers('carShot', { body: [0, 3], pierced: [0, 3], pane: [0, 1], tyre: [0, 1], glass: [0, 1], door: [0, 1] })
/** What it takes of a shot on that part, before its side is counted. */
export const shotShare = (part: Struck['part'], pierce: number) => (CAR_SHOT.body + (CAR_SHOT.pierced - CAR_SHOT.body) * pierce) * (part === 'tyre' ? CAR_SHOT.tyre : part === 'pane' ? pierced(CAR_SHOT.pane, pierce) : 1)
/** What gets to whoever sits right behind it. */
export const throughGlass = (isWhole: boolean, pierce: number) => (isWhole ? pierced(CAR_SHOT.glass, pierce) : 1)
export const throughDoor = (pierce: number) => (pierce >= CAR_SHOT.door ? pierce : 0)

/**
 * No side of a car is as the others: it takes so many times the harm of a blow, a crash or a shot there. One with an engine
 * has that before it, and its tank at the back; one that goes by electricity has its motor at the back, and its battery
 * under the floor, open to either side. `drive`: where its engine or motor is, harm costs so many times as much of its
 * speed; `store`: where its tank or battery is, so much of what is in that. `people`: whoever is in it is hurt so many times
 * as much by a crash into a door.
 */
const CAR_SIDES = numbers('carSides', { engineFront: [0, 5], engineBack: [0, 5], engineSide: [0, 5], electricFront: [0, 5], electricBack: [0, 5], electricSide: [0, 5], drive: [0, 5], store: [0, 5], people: [0, 5] })
const [FRONT, BACK] = [PANES.indexOf('front'), PANES.indexOf('back')]
export const isBeside = (side: number) => side !== FRONT && side !== BACK
export function sideShare(look: number, side: number) {
  // (On two wheels all of it is open to every side.)
  if (isBike(look)) return 1
  const [front, back, beside] = isElectric(look) ? [CAR_SIDES.electricFront, CAR_SIDES.electricBack, CAR_SIDES.electricSide] : [CAR_SIDES.engineFront, CAR_SIDES.engineBack, CAR_SIDES.engineSide]
  return side === FRONT ? front : side === BACK ? back : beside
}
/** The side its engine or its motor is at: nothing goes through an engine to whoever drives. */
const driveSide = (look: number) => (isElectric(look) ? BACK : FRONT)
export const isEngineAt = (look: number, side: number) => !isBike(look) && !isElectric(look) && side === FRONT
/** Of its health, what its speed goes by: no more than its engine or its motor has left. */
export const driveHealth = (look: number, { health, dents }: Pick<CarHarm, 'health' | 'dents'>) => isBike(look) ? health : Math.min(health, healthOf(look) * Math.max(0, 1 - CAR_SIDES.drive * (dents?.[driveSide(look)] ?? 0)))
/** What is lost of its fuel, or its charge, by so much of its health gone on that side (a share of all). */
export const leaks = (look: number, side: number, lost: number) => (!isBike(look) && (isElectric(look) ? isBeside(side) : side === BACK) ? lost * CAR_SIDES.store : 0)
export const crashShare = (side: number) => (isBeside(side) ? CAR_SIDES.people : 1)

/** A tyre: how far from the axle's end it reaches, and how high. */
const TYRE_R = 0.38
const TYRE_H = 0.68
/** The windows are so far in from its sides (m). */
const PANE_IN = 0.1

/** What of one on two wheels a shot strikes: so far to either side of its middle (m), and up to so much of its height: past its bars it goes by. */
const BIKE_HALF_W = 0.12
const BIKE_SOLID = 0.8

type Spot = { along: number; across: number; high: number }
/** How far along the line it is struck; what: its body, and on which side (as PANES go), one of its tyres, one of what it sees with (taxiEyes.ts), or one of its windows; and whether whoever drives sits right behind that. */
export type Struck = { far: number } & ({ part: 'body'; side: number; isAtDriver: boolean } | { part: 'tyre'; at: number } | { part: 'eye'; at: number } | { part: 'pane'; at: number; isAtDriver: boolean })

/** Into and out of a box, `x` and `z` from its edges, along a line: how far, and by which edge in. */
function through(from: Spot, way: Spot, back: number, front: number, half: number) {
  let [into, out] = [-Infinity, Infinity]
  let edge: (typeof PANES)[number] = 'front'
  for (const [at, v, least, most, low, high] of [
    [from.along, way.along, back, front, 'back', 'front'],
    [from.across, way.across, -half, half, 'right', 'left'],
  ] as const) {
    if (Math.abs(v) < 1e-9) {
      if (at < least || at > most) return null
      continue
    }
    const [a, b] = v > 0 ? [(least - at) / v, (most - at) / v] : [(most - at) / v, (least - at) / v]
    if (a > into) (into = a), (edge = v > 0 ? low : high)
    out = Math.min(out, b)
  }
  return into < out && out > 0 ? { into: Math.max(0, into), out, edge } : null
}

/** What a line strikes of a car, `from` a spot and on by `way` for each metre over the ground, both as the car has them; null: it goes by, or over it. `gone`: what a taxi no longer sees with. */
export function strikeOf(look: number, from: Spot, way: Spot, range: number, gone = 0): Struck | null {
  const eye = eyeIn(look, gone, from, way)
  const hull = hullOf(look, from, way, range)
  return eye && eye.far <= range && eye.far <= (hull?.far ?? Infinity) ? { ...eye, part: 'eye' } : hull
}
/** The same of the car itself. */
function hullOf(look: number, from: Spot, way: Spot, range: number): Struck | null {
  const { w, l, h, hood, from: back, to: front } = sizeOf(look)
  const bike = bikeOf(look)
  const body = through(from, way, -l / 2, l / 2, bike ? BIKE_HALF_W : w / 2)
  if (!body || body.into > range) return null
  const highAt = (far: number) => from.high + way.high * far
  // (Whoever is on it is struck by themselves.)
  if (bike) {
    const [high, along] = [highAt(body.into), from.along + way.along * body.into]
    if (high < 0 || high > h * BIKE_SOLID) return null
    const { axle, r } = BIKES[bike]
    return Math.hypot(Math.abs(along) - axle, high - r) < r * 1.05 ? { far: body.into, part: 'tyre', at: along > 0 ? 0 : 1 } : { far: body.into, part: 'body', side: PANES.indexOf(body.edge), isAtDriver: false }
  }
  const near = (SEAT.along - from.along) * way.along + (SEAT.across - from.across) * way.across
  const isByDriver = Math.abs((SEAT.along - from.along) * way.across - (SEAT.across - from.across) * way.along) < DRIVER_R
  const onBody = (far: number, edge: (typeof PANES)[number]) => ({ far, part: 'body', side: PANES.indexOf(edge), isAtDriver: isByDriver && near > far && highAt(near) > SEAT_Y && highAt(near) < h }) as const
  const high = highAt(body.into)
  if (high < 0) return null
  if (high < hood) {
    const [along, across] = [from.along + way.along * body.into, from.across + way.across * body.into]
    if (isBeside(PANES.indexOf(body.edge)) && high < TYRE_H && Math.abs(Math.abs(along) - AXLE) < TYRE_R) return { far: body.into, part: 'tyre', at: (along > 0 ? 0 : 2) + (across > 0 ? 0 : 1) }
    return onBody(body.into, body.edge)
  }
  const cabin = through(from, way, back, front, w / 2 - PANE_IN)
  // (Over its hood or its trunk, and down into that before it comes to a window.)
  const down = way.high < 0 ? (hood - from.high) / way.high : Infinity
  if (down < Math.min(cabin?.into ?? Infinity, body.out)) {
    const at = from.along + way.along * down
    return onBody(down, at > front ? 'front' : at < back ? 'back' : body.edge)
  }
  if (!cabin || cabin.into > range || highAt(cabin.into) > h) return null
  // (That one has no window behind.)
  if (look === TWO_SEATER && cabin.edge === 'back') return onBody(cabin.into, 'back')
  return { far: cabin.into, part: 'pane', at: PANES.indexOf(cabin.edge), isAtDriver: isByDriver && near > cabin.into - DRIVER_R && highAt(Math.max(cabin.into, near)) > hood - 0.35 }
}

/** Someone who points at a wheel this near its middle means it (m); and at the front of the cabin, whoever drives. */
const WHEEL_MEANT_R = 0.55
const DRIVER_MEANT = 0.5
/** What it sees with is meant so near it (m): by a mouse, and by a finger. */
export const EYE_MEANT = { mouse: 0.1, finger: 0.25 }
/** The place of a car a line of sight comes to first, from a spot and on by `way`, as the car has them: a tyre, the driver's head, or what a taxi sees with, where one is meant. */
export function spotOf(look: number, from: Spot, way: Spot, gone = 0, eyeMeant = EYE_MEANT.mouse): (Spot & { far: number }) | null {
  const eye = eyeIn(look, gone, from, way, eyeMeant)
  const hull = hullSpot(look, from, way)
  if (!eye || eye.far > (hull?.far ?? Infinity)) return hull
  const e = eyesOf(look)[eye.at]
  return { along: e.along, across: e.across, high: meantHigh(e), far: eye.far }
}
function hullSpot(look: number, from: Spot, way: Spot): (Spot & { far: number }) | null {
  const { w, l, h, hood, from: back, to: front } = sizeOf(look)
  /** Into a part of it, between two heights. */
  const into = (r: ReturnType<typeof through>, low: number, high: number) => {
    if (!r) return null
    const [a, b] = Math.abs(way.high) < 1e-9 ? [-Infinity, Infinity] : [(low - from.high) / way.high, (high - from.high) / way.high].sort((p, q) => p - q)
    const far = Math.max(r.into, a)
    return far < Math.min(r.out, b) ? far : null
  }
  const cabin = bikeOf(look) ? null : into(through(from, way, back, front, w / 2 - PANE_IN), hood, h)
  const body = into(through(from, way, -l / 2, l / 2, w / 2), 0, hood)
  const far = Math.min(cabin ?? Infinity, body ?? Infinity)
  if (far === Infinity) return null
  const at = { along: from.along + way.along * far, across: from.across + way.across * far, high: from.high + way.high * far, far }
  if (far === cabin) return Math.abs(at.along - SEAT.along - 0.1) < DRIVER_MEANT ? { ...SEAT, high: HEAD_Y, far } : { ...at, high: Math.min(at.high, h - 0.15) }
  if (bikeOf(look)) return { ...at, high: Math.min(at.high, h * BIKE_SOLID - 0.1) }
  const wheel = Math.abs(Math.abs(at.along) - AXLE)
  if (Math.abs(at.across) > w / 2 - 0.02 && Math.hypot(wheel, at.high - WHEEL_Y) < WHEEL_MEANT_R) return { along: Math.sign(at.along) * AXLE, across: at.across, high: WHEEL_Y, far }
  return at
}
