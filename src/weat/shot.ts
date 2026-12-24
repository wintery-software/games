// The way a shot goes: whom it strikes, what it comes to, and where it ends. The world fires by it (horde.ts), and the
// page draws by the same where a shot would go (aimLine.ts), so that what is shown is what is struck.

import { CAR_L, inCar, ofCar } from './cars'
import { strikeOf, type Struck } from './carHarm'
import type { Gun } from './guns'
import { isShaped, spansAt } from './grid'
import { heightOf, isTree, kindOf } from './kinds'
import type { CarAim } from './net'
import { PLANES } from './planes'
import type { Sight } from './sight'
import type { Line } from './solids'

export type Point = { x: number; y: number; z: number }
type CarThere = Point & { facing: number; look: number; harm?: { eyes?: number } }
/** One a shot may strike, and how tall they are. */
export type Target = { at: Point; h: number }

/** How high a gun is held (m): the way of each shot goes from there, over the middle of whoever fires it, and the gun is held along it (gunHold.ts). */
export const MUZZLE_H = 1.2
/** It is aimed up or down by this at the most for each metre, by whoever sees what they aim at near them. */
export const RISE_MOST = 0.35
/** How wide a body is to a shot, from its middle, and how far beside that one still strikes it; and how far over or under who fires (m). */
const BODY_R = 0.24
const AIM_HELP = 0.14
export const STRUCK_R = BODY_R + AIM_HELP
const SHOT_RISE = 5

/** What is so near whoever is looked at, or shot at, hides none of them (m): the step they stand behind. */
const BEHIND = 0.4
/** Cars and planes are looked for along a line so much of it at a time, and a plane so often (m). */
const PIECE = 16
const PLANE_EVERY = 0.25

/** How far a line comes to the cells it goes through, and to what stands over them, `most` at the most. `isWall`: what it comes to is a cell's side. (The cell it begins in is no wall to it.) */
function cellIn(grid: Sight, line: Line, most: number): { far: number; isWall: boolean } {
  const { x, y, z, dx, dz, rise } = line
  let [cx, cz] = [Math.floor(x), Math.floor(z)]
  const [sx, sz] = [Math.sign(dx), Math.sign(dz)]
  const [stepX, stepZ] = [Math.abs(1 / dx), Math.abs(1 / dz)]
  let toX = dx ? (dx > 0 ? cx + 1 - x : x - cx) * stepX : Infinity
  let toZ = dz ? (dz > 0 ? cz + 1 - z : z - cz) * stepZ : Infinity
  for (let far = 0; far < most; ) {
    const next = Math.min(toX, toZ, most)
    const [from, to] = [y + rise * far, y + rise * next]
    // (Into its side; or, going down or up, onto the top or the underside of what is in it.)
    let met = Infinity
    for (let cy = Math.floor(from), n = Math.abs(Math.floor(to) - cy); n >= 0 && met === Infinity; n--, cy += Math.sign(rise)) {
      const cell = grid.get(cx, cy, cz)
      const h = isShaped(cell) || isTree(kindOf(cell)) ? 0 : heightOf(cell)
      if (!h) continue
      if (from >= cy && from < cy + h) met = far || Infinity
      else if (from >= cy + h ? to < cy + h : to > cy) met = ((from < cy ? cy : cy + h) - y) / rise
    }
    const stood = grid.metIn?.(cx, cz, line, Math.min(from, to), Math.max(from, to)) ?? Infinity
    if (Math.min(met, stood) < next) return stood < met ? { far: stood, isWall: false } : { far: met, isWall: met === far }
    far = next
    if (toX < toZ) (toX += stepX), (cx += sx)
    else (toZ += stepZ), (cz += sz)
  }
  return { far: most, isWall: false }
}
/** The same of the cars and the planes that are parked there. */
function parkedIn(grid: Sight, line: Line, most: number) {
  const { x, y, z, dx, dz, rise } = line
  const box = (a: number, b: number) => [Math.min(x + dx * a, x + dx * b), Math.min(z + dz * a, z + dz * b), Math.max(x + dx * a, x + dx * b), Math.max(z + dz * a, z + dz * b)] as const
  let best = most
  for (let a = 0; a < best; a += PIECE)
    for (const car of grid.carsNear?.(...box(a, Math.min(a + PIECE, best))) ?? []) {
      const at = strikeOf(car.look, { along: (x - car.x) * car.sin + (z - car.z) * car.cos, across: (x - car.x) * car.cos - (z - car.z) * car.sin, high: y - car.y }, { along: dx * car.sin + dz * car.cos, across: dx * car.cos - dz * car.sin, high: rise }, best)
      if (at) best = Math.min(best, at.far)
    }
  for (const plane of grid.planesNear?.(...box(0, best)) ?? []) {
    const [middle, r] = [(plane.x - x) * dx + (plane.z - z) * dz, Math.hypot(PLANES[plane.kind].l, PLANES[plane.kind].span) / 2]
    if (Math.abs((plane.x - x) * dz - (plane.z - z) * dx) > r) continue
    for (let far = Math.max(0, middle - r); far < Math.min(best, middle + r); far += PLANE_EVERY) {
      const high = y + rise * far - plane.y
      if (spansAt(plane, x + dx * far, z + dz * far).some(([from, to]) => high > from && high < to)) best = far
    }
  }
  return best
}
/** How far a line comes to the first thing in its way, as that is drawn; none: as far as `most`. */
function metIn(grid: Sight, line: Line, most: number) {
  const { far, isWall } = cellIn(grid, line, most)
  const parked = parkedIn(grid, line, far)
  return { far: parked, isWall: isWall && parked === far }
}
/** The line from one point to another, and how far it is over the ground. */
function lineTo(a: Point, b: Point): { line: Line; far: number } {
  const far = Math.hypot(b.x - a.x, b.z - a.z) || 1e-6
  return { line: { ...a, dx: (b.x - a.x) / far, dz: (b.z - a.z) / far, rise: (b.y - a.y) / far }, far }
}
/** Whether there is nothing in the way between two points. */
export function isOpen(grid: Sight, a: Point, b: Point) {
  const { line, far } = lineTo(a, b)
  return far <= BEHIND || metIn(grid, line, far - BEHIND).far >= far - BEHIND
}
/** Where the muzzle is of a gun held up by someone at `p` toward `way`, and up by `rise` for each metre: `out` along it, and no farther over the ground than `most`. */
export function muzzleAt(p: Point, way: number, rise: number, out: number, most = Infinity): Point {
  const far = Math.min(most, out / Math.hypot(1, rise))
  return { x: p.x + Math.sin(way) * far, y: p.y + MUZZLE_H + rise * far, z: p.z + Math.cos(way) * far }
}
/** How much up or down it is for each metre from a gun held by someone at `p` to a point. */
export const riseTo = (p: Point, to: Point) => Math.max(-RISE_MOST, Math.min(RISE_MOST, (to.y - p.y - MUZZLE_H) / Math.max(0.5, Math.hypot(to.x - p.x, to.z - p.z))))

/** Where a line ends: at the first thing in its way, or as far as `most`. */
function endOf(grid: Sight, line: Line, most: number) {
  const { far, isWall } = metIn(grid, line, most)
  const at = isWall ? (grid.wallBefore?.(line, far) ?? far) : far
  return { far: at, end: { x: line.x + line.dx * at, y: line.y + line.rise * at, z: line.z + line.dz * at } }
}

/** The first of these cars a shot from there comes to, going (x, z) and up by `rise` for each metre, and where on it. */
export function carInWay<C extends CarThere>(cars: Iterable<C>, from: Point, x: number, z: number, rise: number, range: number): { car: C; at: Struck } | null {
  let best: { car: C; at: Struck } | null = null
  for (const car of cars) {
    if (Math.hypot(car.x - from.x, car.z - from.z) > range + CAR_L) continue
    const to = ofCar({ x: 0, z: 0, facing: car.facing }, { x, z })
    const at = strikeOf(car.look, { ...ofCar(car, from), high: from.y - car.y }, { ...to, high: rise }, range, car.harm?.eyes)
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
  /** Where the way to one of them is shut: it comes no farther than that. */
  let shut: ReturnType<typeof endOf> | null = null
  for (const { target, far } of inWay) {
    const at = { x: target.at.x, y: target.at.y + target.h * 0.65, z: target.at.z }
    if (!isOpen(grid, from, at)) {
      const way = lineTo(from, at)
      shut = endOf(grid, way.line, way.far)
      break
    }
    struck.push({ target, far })
    if (struck.length === g.through) return { struck, car: null, end: at }
  }
  if (car) {
    const at = { x: p.x + fx * car.far, y: from.y + rise * car.far, z: p.z + fz * car.far }
    if (isOpen(grid, from, at)) return { struck, car, end: at }
  }
  const straight = endOf(grid, { ...from, dx: fx, dz: fz, rise }, g.range)
  return { struck, car: null, end: shut && shut.far < straight.far ? shut.end : straight.end }
}
