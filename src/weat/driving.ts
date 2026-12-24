// A car a player drives: how it pulls, brakes and turns, what stops it, and what it burns. The page moves its own with
// this, frame by frame; the server checks where it says it is, and does the rest (game.ts).

import { CAR_HEALTH, type CarHarm } from './carHarm'
import { AXLE, outOfCar, sizeOf, type CarInfo } from './cars'
import { HEIGHT, isInside, type Grid } from './grid'

/** `v`: how fast it goes, backwards under 0 (m/s); `steer`: how far its front wheels are turned, to its left (rad). */
export type Driven = { x: number; y: number; z: number; facing: number; tilt: number; v: number; steer: number; floors?: Floors }
/** The ground under its front wheels and its back ones, as it is: `y` and `tilt` only follow it, sprung. */
type Floors = [front: number, back: number]
/** Each from -1 to 1: forward, and to its left. */
export type Wheel = { gas: number; steer: number; isBraking: boolean }

/** The world is seen from so much farther off by one who drives. */
export const DRIVE_ZOOM = 0.7
/** As fast as it goes, forward and back (m/s); how it pulls, brakes, and rolls to a stop (m/s²). */
export const DRIVE_V = 17
const BACK_V = 5
const PULL = 4.6
const BRAKE = 11
const ROLL = 1.4
/** Its wheels turn so far, less the faster it goes (at so many m/s, half), and so soon (1/s). */
const STEER = 0.6
const STEER_HALF_V = 8
const STEER_K = 7
/** Up a kerb, no higher, and through what is no higher over that (m). */
const KERB = 0.55
const BODY_H = 1.3
/** What is before its wheels, or behind them, is so much lower to it: a step it comes to is not climbed yet. */
const NOSE_UP = 0.3
/** What it runs into throws it back at so much of its speed. */
const BOUNCE = 0.22
const SPRING_K = 9
/** With so little of its health left, or a flat tyre, it only goes so fast, of what it could. */
const WEAK = [[0.2, 0.5], [0.45, 0.75]] as const
const FLAT_K = 0.4

/** A full tank takes it so far (m), and lasts so long, standing (s). */
export const TANK_M = 9000
const TANK_S = 2400
/** What `dt` s at `v` burn of a tank. */
export const burnt = (v: number, dt: number) => (Math.abs(v) * dt) / TANK_M + dt / TANK_S
/** Standing by the pumps it fills up by itself: there, no faster than this (m/s), and so long from empty (s). */
const PUMPS = { x0: 182, z0: 653, x1: 201, z1: 693 }
export const FILL_V = 0.6
export const FILL_S = 9
export const isAtPumps = ({ x, z }: { x: number; z: number }) => x > PUMPS.x0 && x < PUMPS.x1 && z > PUMPS.z0 && z < PUMPS.z1

/** How much of its speed it still has in it. */
export function powerOf(harm: CarHarm, fuel: number) {
  if (fuel <= 0 || harm.burnS || harm.isWreck || !harm.health) return 0
  return (WEAK.find(([least]) => harm.health < CAR_HEALTH * least)?.[1] ?? 1) * (harm.flat ? FLAT_K : 1)
}
/** Run into something faster than this (m/s), its window there breaks. */
export const SHATTER_V = 10
/** What running into something at `v` costs it; and whoever is in it, once it is hard enough to break the window. */
export const crashCost = (v: number) => (v < 3.5 ? 0 : 1.1 * (v - 2.5) ** 2)
export const crashHarm = (v: number) => (v <= SHATTER_V ? 0 : (v - 7) * 4)

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v))
/** The places of its body that are tried (m), and how large each is. */
const TRY_R = 0.32
function floorsAt({ x, z, facing }: Driven, from: Floors, grid: Grid): Floors {
  const [sin, cos] = [Math.sin(facing) * AXLE, Math.cos(facing) * AXLE]
  return [grid.floorUnder(x + sin, z + cos, Math.min(HEIGHT, from[0] + KERB)), grid.floorUnder(x - sin, z - cos, Math.min(HEIGHT, from[1] + KERB))]
}
/** How many of them have no room there. */
function blockedAt(c: Driven, [front, back]: Floors, look: number, grid: Grid) {
  const { l, w } = sizeOf(look)
  const [sin, cos] = [Math.sin(c.facing), Math.cos(c.facing)]
  const [halfL, halfW] = [l / 2 - TRY_R, w / 2 - TRY_R]
  let n = 0
  for (let i = 0; i <= 6; i++) {
    const along = -halfL + (halfL * i) / 3
    const y = (front + back) / 2 + ((front - back) / (AXLE * 2)) * along + KERB + (i % 6 ? 0 : NOSE_UP)
    for (const across of i % 6 ? [-halfW, halfW] : [-halfW, 0, halfW]) {
      const [x, z] = [c.x + sin * along + cos * across, c.z + cos * along - sin * across]
      if (!isInside(Math.floor(x), 0, Math.floor(z)) || grid.isBlocked(x - TRY_R, y, z - TRY_R, x + TRY_R, y + BODY_H - KERB - (i % 6 ? 0 : NOSE_UP), z + TRY_R)) n++
    }
  }
  return n
}
/** The first of the other cars it is in, there. */
function carIn(c: Driven, look: number, others: Iterable<CarInfo>) {
  const { l, w } = sizeOf(look)
  const [sin, cos] = [Math.sin(c.facing), Math.cos(c.facing)]
  for (const o of others) {
    if (Math.abs(o.x - c.x) > 6 || Math.abs(o.z - c.z) > 6 || Math.abs(o.y - c.y) > 1.5) continue
    for (const along of [l / 2, 0, -l / 2]) for (const across of [-w / 2, 0, w / 2]) {
      const p = { x: c.x + sin * along + cos * across, y: o.y, z: c.z + cos * along - sin * across }
      if (outOfCar(p, 0, 1, o)) return o
    }
  }
  return null
}

/** A stick pushed so far off the way it goes (rad) backs it up; otherwise its wheels are turned so much for each radian off. */
const STICK_BACK = 2.2
const STICK_STEER = 1.8
/** The same while the camera follows the car: a stick held aside is its wheel held aside, not a way it comes to. */
export const STICK_STEER_HELD = 0.8
/** The same way, by less than half a turn (rad). */
export const turned = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))
/** What a stick asks of it, that says which way to go over the ground, pushed so far (0 to 1). */
export function stickWheel({ facing }: Driven, x: number, z: number, push: number, much = STICK_STEER): Omit<Wheel, 'isBraking'> {
  const off = turned(Math.atan2(x, z) - facing)
  // (Backing up, its back goes that way.)
  const isBack = Math.abs(off) > STICK_BACK
  const steer = isBack ? -turned(off + Math.PI) : off
  return { gas: Math.min(1, push) * (isBack ? -1 : 1), steer: clamp(steer * much, -1, 1) }
}

/** Drives it on: how hard it ran into something (m/s; 0: it did not), and into which car, if one. */
export function drive(c: Driven, look: number, wheel: Wheel, power: number, dt: number, grid: Grid, others: Iterable<CarInfo>): { v: number; car: number | null } {
  // (Against the way it goes, the pedal is its brake.)
  const isAgainst = wheel.gas * c.v < 0 && Math.abs(c.v) > 0.5
  if (wheel.isBraking || isAgainst) c.v -= Math.sign(c.v) * Math.min(Math.abs(c.v), BRAKE * (wheel.isBraking ? 1 : Math.abs(wheel.gas)) * dt)
  else {
    const most = (wheel.gas < 0 ? BACK_V : DRIVE_V) * power
    if (wheel.gas && power && Math.abs(c.v) < most) c.v = clamp(c.v + wheel.gas * PULL * (1 - (Math.abs(c.v) / most) ** 2 * 0.7) * dt, -most, most)
    else c.v -= Math.sign(c.v) * Math.min(Math.abs(c.v), ROLL * (Math.abs(c.v) > most ? 2 : 1) * dt)
  }
  c.steer += (wheel.steer * (STEER / (1 + Math.abs(c.v) / STEER_HALF_V)) - c.steer) * (1 - Math.exp(-dt * STEER_K))
  let hit = { v: 0, car: null as number | null }
  c.floors ??= floorsAt(c, [c.y, c.y], grid)
  const isStuck = blockedAt(c, c.floors, look, grid) > 0
  const steps = Math.max(1, Math.ceil((Math.abs(c.v) * dt) / 0.25))
  for (let i = 0; i < steps; i++) {
    const s = (c.v * dt) / steps
    const was = isStuck ? blockedAt(c, c.floors!, look, grid) : 0
    const next = { ...c, facing: c.facing + (s * Math.tan(c.steer)) / (AXLE * 2) }
    next.x += Math.sin(next.facing) * s
    next.z += Math.cos(next.facing) * s
    const o = carIn(next, look, others)
    next.floors = floorsAt(next, c.floors!, grid)
    const n = blockedAt(next, next.floors, look, grid)
    // (Out of what it is in already, it may go; no farther into it.)
    const isShut = (o && !carIn(c, look, [o])) || n > was
    if (isShut) {
      hit = { v: Math.abs(c.v), car: o?.id ?? null }
      c.v *= -BOUNCE
      break
    }
    Object.assign(c, next)
  }
  const [front, back] = c.floors!
  const k = 1 - Math.exp(-dt * SPRING_K)
  c.y += ((front + back) / 2 - c.y) * k
  c.tilt += (Math.atan2(back - front, AXLE * 2) - c.tilt) * k
  return hit
}
