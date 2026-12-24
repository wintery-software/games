// What becomes of a car that is shot at, struck or blown up: its health, its tyres and its windows, and whoever drives
// it. Where a shot goes into it is found here, on the car as it is drawn (cars.ts): a tyre, a window and who sits behind
// it, or its body. The server goes by it (traffic.ts), and the page draws what is told of it.

import { AXLE, sizeOf, taxiOf, TWO_SEATER } from './cars'
import type { As } from './look'
import { eyeIn, eyesOf, meantHigh, TAXIS_HAVE } from './taxiEyes'

/** Much more than anyone has: it takes a gun or an explosive. */
export const CAR_HEALTH = 800
/** That of a car by its look: a taxi of the machines stands far more. */
export const healthOf = (look: number) => {
  const kind = taxiOf(look)
  return kind ? TAXIS_HAVE[kind] : CAR_HEALTH
}
export const DRIVER_HEALTH = 100
export const PANES = ['front', 'back', 'left', 'right'] as const
/** In fours: the front left, the front right, the back left, the back right. */
export const TYRES = 4
/** At the wheel; dead at it; gone from it; a player is at it; or no one is, and it drives itself (driverless.ts). */
export type Driver = 'in' | 'dead' | 'out' | 'player' | 'machine'
/** Whether it is driven by someone of the city, or by itself. */
export const isDriven = ({ driver }: { driver: Driver }) => driver === 'in' || driver === 'machine'
/** `flat`, `glass` and `cracked`: which tyres are, and which windows are broken, or cracked and soon to break, a bit each (as TYRES and PANES go); `burnS`: alight, it blows up in so long (s; 0: it is not); `isWreck`: it has. */
export type CarHarm = { health: number; flat: number; glass: number; cracked?: number; driver: Driver; burnS: number; isWreck: boolean; /** Of a taxi of the machines: which of what it sees with are shot off, a bit each (taxiEyes.ts). */ eyes?: number; /** The player at its wheel, and how they look. */ who?: string } & As
export const unharmed = (look = 0): CarHarm => ({ health: healthOf(look), flat: 0, glass: 0, driver: 'in', burnS: 0, isWreck: false })

/** How a window is. */
export type PaneState = 'whole' | 'cracked' | 'broken'
export const paneOf = ({ glass, cracked = 0 }: Pick<CarHarm, 'glass' | 'cracked'>, i: number): PaneState => (glass & (1 << i) ? 'broken' : cracked & (1 << i) ? 'cracked' : 'whole')
/** A window takes so much of what beats on it before it breaks: a lone walker some 20 s. With this share of it left, it is cracked. */
export const PANE_HEALTH = 120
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
/** One at the wheel is struck by what passes so near (m); through a window that was whole, so much of the harm is left. */
const DRIVER_R = 0.34
export const THROUGH_GLASS = 0.6
/** A tyre: how far from the axle's end it reaches, and how high. */
const TYRE_R = 0.38
const TYRE_H = 0.68
/** The windows are so far in from its sides (m). */
const PANE_IN = 0.1

type Spot = { along: number; across: number; high: number }
/** How far along the line it is struck; what: its body, one of its tyres, one of what it sees with (taxiEyes.ts), or one of its windows, and then whether whoever drives sits right behind that. */
export type Struck = { far: number } & ({ part: 'body' } | { part: 'tyre'; at: number } | { part: 'eye'; at: number } | { part: 'pane'; at: number; isAtDriver: boolean })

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
  const body = through(from, way, -l / 2, l / 2, w / 2)
  if (!body || body.into > range) return null
  const highAt = (far: number) => from.high + way.high * far
  const high = highAt(body.into)
  if (high < 0) return null
  if (high < hood) {
    const [along, across] = [from.along + way.along * body.into, from.across + way.across * body.into]
    const isBeside = body.edge === 'left' || body.edge === 'right'
    if (isBeside && high < TYRE_H && Math.abs(Math.abs(along) - AXLE) < TYRE_R) return { far: body.into, part: 'tyre', at: (along > 0 ? 0 : 2) + (across > 0 ? 0 : 1) }
    return { far: body.into, part: 'body' }
  }
  const cabin = through(from, way, back, front, w / 2 - PANE_IN)
  // (Over its hood or its trunk, and down into that before it comes to a window.)
  const down = way.high < 0 ? (hood - from.high) / way.high : Infinity
  if (down < Math.min(cabin?.into ?? Infinity, body.out)) return { far: down, part: 'body' }
  if (!cabin || cabin.into > range || highAt(cabin.into) > h) return null
  // (That one has no window behind.)
  if (look === TWO_SEATER && cabin.edge === 'back') return { far: cabin.into, part: 'body' }
  const near = (SEAT.along - from.along) * way.along + (SEAT.across - from.across) * way.across
  const off = Math.abs((SEAT.along - from.along) * way.across - (SEAT.across - from.across) * way.along)
  return { far: cabin.into, part: 'pane', at: PANES.indexOf(cabin.edge), isAtDriver: off < DRIVER_R && near > cabin.into - DRIVER_R && highAt(Math.max(cabin.into, near)) > hood - 0.35 }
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
  const cabin = into(through(from, way, back, front, w / 2 - PANE_IN), hood, h)
  const body = into(through(from, way, -l / 2, l / 2, w / 2), 0, hood)
  const far = Math.min(cabin ?? Infinity, body ?? Infinity)
  if (far === Infinity) return null
  const at = { along: from.along + way.along * far, across: from.across + way.across * far, high: from.high + way.high * far, far }
  if (far === cabin) return Math.abs(at.along - SEAT.along - 0.1) < DRIVER_MEANT ? { ...SEAT, high: HEAD_Y, far } : { ...at, high: Math.min(at.high, h - 0.15) }
  const wheel = Math.abs(Math.abs(at.along) - AXLE)
  if (Math.abs(at.across) > w / 2 - 0.02 && Math.hypot(wheel, at.high - WHEEL_Y) < WHEEL_MEANT_R) return { along: Math.sign(at.along) * AXLE, across: at.across, high: WHEEL_Y, far }
  return at
}
