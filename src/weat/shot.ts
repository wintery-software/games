// The way a shot goes: whom it strikes, what it comes to, and where it ends. The world fires by it (horde.ts), and the
// page draws by the same where a shot would go (aimLine.ts), so that what is shown is what is struck.

import { CAR_L, inCar, ofCar } from './cars'
import { strikeOf, type Struck } from './carHarm'
import type { Gun } from './guns'
import { heightOf } from './kinds'
import type { CarAim } from './net'
import type { Sight } from './sight'

type Point = { x: number; y: number; z: number }
type CarThere = Point & { facing: number; look: number }
/** One a shot may strike, and how tall they are. */
export type Target = { at: Point; h: number }

/** How high a gun is held; so far out from whoever holds it is its muzzle, a long one's and a short one's (m). */
export const MUZZLE_H = 1.2
export const MUZZLE_OUT = { long: 1.15, short: 0.8 }
/** How wide a body is to a shot, from its middle, and how far beside that one still strikes it; and how far over or under who fires (m). */
const BODY_R = 0.24
const AIM_HELP = 0.14
export const STRUCK_R = BODY_R + AIM_HELP
const SHOT_RISE = 5

export function isSolid(grid: Sight, x: number, y: number, z: number) {
  const h = heightOf(grid.get(Math.floor(x), Math.floor(y), Math.floor(z)))
  return !!h && y < Math.floor(y) + h
}
/** Whether there is nothing solid between two points. */
export function isOpen(grid: Sight, a: Point, b: Point) {
  const n = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z) / 0.4)
  for (let i = 1; i < n; i++) if (isSolid(grid, a.x + ((b.x - a.x) * i) / n, a.y + ((b.y - a.y) * i) / n, a.z + ((b.z - a.z) * i) / n)) return false
  return true
}

/** How far a shot from there, going (x, z) and up by `rise` for each metre, comes to the first thing solid, cell by cell; none: as far as `most`. */
function wallIn(grid: Sight, from: Point, x: number, z: number, rise: number, most: number) {
  let [cx, cz] = [Math.floor(from.x), Math.floor(from.z)]
  const [sx, sz] = [Math.sign(x), Math.sign(z)]
  const [dx, dz] = [Math.abs(1 / x), Math.abs(1 / z)]
  let toX = x ? ((x > 0 ? cx + 1 - from.x : from.x - cx) * dx) : Infinity
  let toZ = z ? ((z > 0 ? cz + 1 - from.z : from.z - cz) * dz) : Infinity
  for (let far = 0; far < most; ) {
    if (toX < toZ) (far = toX), (toX += dx), (cx += sx)
    else (far = toZ), (toZ += dz), (cz += sz)
    if (far < most && isSolid(grid, cx + 0.5, from.y + rise * far, cz + 0.5)) return far
  }
  return most
}

/** The first of these cars a shot from there comes to, going (x, z) and up by `rise` for each metre, and where on it. */
export function carInWay<C extends CarThere>(cars: Iterable<C>, from: Point, x: number, z: number, rise: number, range: number): { car: C; at: Struck } | null {
  let best: { car: C; at: Struck } | null = null
  for (const car of cars) {
    if (Math.hypot(car.x - from.x, car.z - from.z) > range + CAR_L) continue
    const to = ofCar({ x: 0, z: 0, facing: car.facing }, { x, z })
    const at = strikeOf(car.look, { ...ofCar(car, from), high: from.y - car.y }, { ...to, high: rise }, range)
    if (at && at.far < (best?.at.far ?? Infinity)) best = { car, at }
  }
  return best
}

/** The way from someone at `p` to a place of a car, wherever that is by now, and how much it goes up for each metre. */
export function wayToCar(p: Point, car: CarThere, { along, across, high }: Omit<CarAim, 'car'>) {
  const at = inCar(car, Math.max(-3, Math.min(3, along)), Math.max(-1, Math.min(1, across)))
  return { facing: Math.atan2(at.x - p.x, at.z - p.z), rise: (car.y + Math.max(0.1, Math.min(2, high)) - p.y - MUZZLE_H) / Math.max(1, Math.hypot(at.x - p.x, at.z - p.z)) }
}

/**
 * One shot, or one pellet of it, from someone at `p` toward `facing`, and up by `rise` for each metre: those it strikes,
 * one after another, and how far off; the car it ends at, if it does; and where it ends.
 */
export function wayOfShot<T extends Target, C extends { far: number }>(grid: Sight, p: Point, facing: number, rise: number, g: Pick<Gun, 'range' | 'through'>, targets: readonly T[], carIn: (from: Point, x: number, z: number, rise: number, range: number) => C | null): { struck: { target: T; far: number }[]; car: C | null; end: Point } {
  const from = { x: p.x, y: p.y + MUZZLE_H, z: p.z }
  const [fx, fz] = [Math.sin(facing), Math.cos(facing)]
  const car = carIn(from, fx, fz, rise, g.range)
  const inWay = targets
    .map((target) => ({ target, far: (target.at.x - p.x) * fx + (target.at.z - p.z) * fz, off: Math.abs((target.at.x - p.x) * fz - (target.at.z - p.z) * fx) }))
    .filter(({ target, far, off }) => far > -BODY_R && far < Math.min(g.range, car?.far ?? Infinity) && off < STRUCK_R && Math.abs(target.at.y - p.y - rise * Math.max(0, far)) < SHOT_RISE)
    .sort((a, b) => a.far - b.far)
  const struck: { target: T; far: number }[] = []
  for (const { target, far } of inWay) {
    const at = { x: target.at.x, y: target.at.y + target.h * 0.65, z: target.at.z }
    if (!isOpen(grid, from, at)) break
    struck.push({ target, far })
    if (struck.length === g.through) return { struck, car: null, end: at }
  }
  const at = (far: number) => ({ x: p.x + fx * far, y: from.y + rise * far, z: p.z + fz * far })
  if (car && isOpen(grid, from, at(car.far))) return { struck, car, end: at(car.far) }
  // (Fired downward, it comes to the ground; and where that falls away, to wherever it is met.)
  const level = rise < 0 ? at(Math.min(g.range, MUZZLE_H / -rise)) : null
  const most = level && isSolid(grid, level.x, p.y - 0.1, level.z) ? Math.min(g.range, MUZZLE_H / -rise) : g.range
  return { struck, car: null, end: at(wallIn(grid, from, fx, fz, rise, most)) }
}
