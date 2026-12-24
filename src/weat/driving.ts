// A car a player drives: how it pulls, brakes and turns, what stops it, and what it burns. The page moves its own with
// this, frame by frame; the server checks where it says it is, and does the rest (game.ts).

import { bikeOf, groundShare, RIDES, rideShare } from './bikes'
import { CAR_HEALTH, driveHealth, healthOf, type CarHarm } from './carHarm'
import { axleOf, deepIn, sizeOf, type CarInfo } from './cars'
import { HEIGHT, isInside, type Grid } from './grid'
import { isGrass, kindOf } from './kinds'
import { numbers } from './numbers'

/** `v`: how fast it goes, backwards under 0 (m/s); `steer`: how far its front wheels are turned, to its left (rad). */
export type Driven = { x: number; y: number; z: number; facing: number; tilt: number; v: number; steer: number; floors?: Floors }
/** The ground under its front wheels and its back ones, as it is: `y` and `tilt` only follow it, sprung. */
type Floors = [front: number, back: number]
/** Each from -1 to 1: forward, and to its left. */
export type Wheel = { gas: number; steer: number; isBraking: boolean }

/** The world is seen from so much farther off by one who drives. */
export const DRIVE_ZOOM = 0.7
/** Slower on two wheels, one needs to see less far. */
export const RIDE_ZOOM = 0.85
/** As fast as it goes, forward and back (m/s); how it pulls, brakes, and rolls to a stop (m/s²); and how much less it pulls as it comes to its fastest. */
export const DRIVE = numbers('drive', { v: [2, 45], backV: [1, 20], pull: [0.5, 30], fades: [0, 0.95], brake: [1, 40], roll: [0.1, 15] })
/** Its wheels turn so far (rad), less the faster it goes (at so many m/s, half), and so soon (1/s). */
const STEER = numbers('steer', { most: [0.1, 1.2], halfV: [1, 60], soon: [0.5, 30] })
/** Up a kerb, no higher, and through what is no higher over that (m). */
const KERB = 0.55
const BODY_H = 1.3
/** Whoever rides one on two wheels is so high (m). */
export const RIDER_H = 1.75
/** What is before its wheels, or behind them, is so much lower to it: a step it comes to is not climbed yet. */
const NOSE_UP = 0.3
/** What it runs into throws it back at so much of its speed. */
const BOUNCE = 0.22
const SPRING_K = 9
/** With so little of its health left, or a flat tyre, it only goes so fast, of what it could. */
const WEAK = numbers('carWeak', { badly: [0, 1], badlyV: [0.05, 1], hurt: [0, 1], hurtV: [0.05, 1], flat: [0.05, 1] })

/** A full tank takes it so far (m), and lasts so long, standing (s). */
const FUEL = numbers('fuel', { m: [100, 500_000], s: [60, 100_000], fillS: [0.5, 600] })
/** What `dt` s at `v` burn of a tank. */
export const burnt = (v: number, dt: number) => (Math.abs(v) * dt) / FUEL.m + dt / FUEL.s
/** Standing by the pumps it fills up by itself: there, no faster than this (m/s), and so long from empty (`FUEL.fillS`). */
const PUMPS = { x0: 182, z0: 653, x1: 201, z1: 693 }
export const FILL_V = 0.6
/** What `dt` s at them put in, of a tank. */
export const filled = (dt: number) => dt / FUEL.fillS
export const isAtPumps = ({ x, z }: { x: number; z: number }) => x > PUMPS.x0 && x < PUMPS.x1 && z > PUMPS.z0 && z < PUMPS.z1

/** How much of its speed so much health leaves it, of so much when nothing ails it. */
export const weakness = (health: number, full = CAR_HEALTH) => (health < full * WEAK.badly ? WEAK.badlyV : health < full * WEAK.hurt ? WEAK.hurtV : 1)
/** How much of its speed it still has in it. */
export function powerOf(harm: CarHarm, fuel: number, look: number) {
  if (fuel <= 0 || harm.burnS || harm.isWreck || !harm.health) return 0
  return weakness(driveHealth(look, harm), healthOf(look)) * (harm.flat ? WEAK.flat : 1)
}
/** The same of one on two wheels: that, and how much whoever rides it gets out of it (bikes.ts `rideShare`). */
export function ridePowerOf(look: number, harm: CarHarm, left: number, legs: number, isTired: boolean) {
  const bike = bikeOf(look)
  return bike ? powerOf(harm, 1, look) * rideShare(bike, legs, left, isTired) : powerOf(harm, left, look)
}
/** Slower than `from` nothing comes of running into something (m/s); faster, it costs a car `each` for the square of all past `off`. Faster than `shatterV`, its window there breaks, and whoever is in it is hurt, `harm` for each m/s past `harmOff`. */
const CRASH = numbers('crash', { from: [0, 30], off: [0, 30], each: [0, 30], shatterV: [0, 45], harmOff: [0, 45], harm: [0, 50] })
export const isShattering = (v: number) => v > CRASH.shatterV
/** What running into something at `v` costs it; and whoever is in it, once it is hard enough to break the window. */
export const crashCost = (v: number) => (v < CRASH.from ? 0 : CRASH.each * Math.max(0, v - CRASH.off) ** 2)
export const crashHarm = (v: number) => (isShattering(v) ? Math.max(0, v - CRASH.harmOff) * CRASH.harm : 0)

/** Out of one that goes faster than this (m/s), they are thrown down; and hurt so much for each m/s more. */
export const LEAP = numbers('leap', { from: [0, 45], each: [0, 50] })
/** What leaving one that goes so fast takes. */
export const leapHarm = (v: number) => Math.max(0, v - LEAP.from) * LEAP.each

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v))
/** The places of its body that are tried (m), and how large each is. */
const TRY_R = 0.32
const BIKE_TRY_R = 0.24
function floorsAt({ x, z, facing }: Driven, from: Floors, axle: number, grid: Grid): Floors {
  const [sin, cos] = [Math.sin(facing) * axle, Math.cos(facing) * axle]
  return [grid.floorUnder(x + sin, z + cos, Math.min(HEIGHT, from[0] + KERB)), grid.floorUnder(x - sin, z - cos, Math.min(HEIGHT, from[1] + KERB))]
}
/** How many of them have no room there. */
function blockedAt(c: Driven, [front, back]: Floors, look: number, grid: Grid) {
  const { l, w } = sizeOf(look)
  const [sin, cos] = [Math.sin(c.facing), Math.cos(c.facing)]
  const axle = axleOf(look)
  // (One on two wheels is narrower than what is tried: it goes where someone on foot does.)
  const bike = bikeOf(look)
  const r = bike ? BIKE_TRY_R : TRY_R
  const [halfL, halfW] = [l / 2 - r, bike ? 0 : w / 2 - r]
  const high = bike ? RIDER_H : BODY_H
  let n = 0
  for (let i = 0; i <= 6; i++) {
    const along = -halfL + (halfL * i) / 3
    const y = (front + back) / 2 + ((front - back) / (axle * 2)) * along + KERB + (i % 6 ? 0 : NOSE_UP)
    for (const across of bike ? [0] : i % 6 ? [-halfW, halfW] : [-halfW, 0, halfW]) {
      const [x, z] = [c.x + sin * along + cos * across, c.z + cos * along - sin * across]
      if (!isInside(Math.floor(x), 0, Math.floor(z)) || grid.isBlocked(x - r, y, z - r, x + r, y + high - KERB - (i % 6 ? 0 : NOSE_UP), z + r)) n++
    }
  }
  return n
}
/** The first of the other cars it would be deeper in there than where it is. */
const carIn = (next: Driven, now: Driven, look: number, others: Iterable<CarInfo>) => {
  for (const o of others) {
    // (What goes on two wheels is no wall to anything: a car knocks it over, traffic.ts.)
    if (bikeOf(o.look)) continue
    const { deep } = deepIn({ ...next, look }, o)
    if (deep && deep > deepIn({ ...now, look }, o).deep) return o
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

/** How one of that look goes, and steers. */
export type Going = Record<'v' | 'backV' | 'pull' | 'fades' | 'brake' | 'roll', number>
export const goingOf = (look: number): Going => { const bike = bikeOf(look); return bike ? RIDES[bike] : DRIVE }
/** Whether it is on grass, earth or sand. */
export function isSoftAt(grid: Grid, { x, y, z }: { x: number; y: number; z: number }) {
  const cell = grid.get(Math.floor(x), Math.max(0, Math.floor(y - 0.12)), Math.floor(z))
  const kind = kindOf(cell)
  return isGrass(cell) || kind === 'dirt' || kind === 'sand' || kind === 'gravel'
}

/** How fast it goes `dt` s on. */
export function paceOn(v: number, { gas, isBraking }: Pick<Wheel, 'gas' | 'isBraking'>, power: number, dt: number, by: Going = DRIVE) {
  // (Against the way it goes, the pedal is its brake.)
  const isAgainst = gas * v < 0 && Math.abs(v) > 0.5
  if (isBraking || isAgainst) return v - Math.sign(v) * Math.min(Math.abs(v), by.brake * (isBraking ? 1 : Math.abs(gas)) * dt)
  const most = (gas < 0 ? by.backV : by.v) * power
  if (gas && power && Math.abs(v) < most) return clamp(v + gas * by.pull * (1 - (Math.abs(v) / most) ** 2 * by.fades) * dt, -most, most)
  return v - Math.sign(v) * Math.min(Math.abs(v), by.roll * (Math.abs(v) > most ? 2 : 1) * dt)
}
/** How far its wheels turn at the most, so fast (rad). */
export const steerMost = (v: number, { most, halfV }: Record<'most' | 'halfV', number> = STEER) => most / (1 + Math.abs(v) / halfV)

/** Drives it on: how hard it ran into something (m/s; 0: it did not), and into which car, if one. */
export function drive(c: Driven, look: number, wheel: Wheel, power: number, dt: number, grid: Grid, others: Iterable<CarInfo>): { v: number; car: number | null } {
  const [bike, axle] = [bikeOf(look), axleOf(look)]
  c.v = paceOn(c.v, wheel, bike ? power * groundShare(bike, isSoftAt(grid, c), c.tilt) : power, dt, goingOf(look))
  c.steer += (wheel.steer * steerMost(c.v, bike && RIDES[bike]) - c.steer) * (1 - Math.exp(-dt * STEER.soon))
  let hit = { v: 0, car: null as number | null }
  c.floors ??= floorsAt(c, [c.y, c.y], axle, grid)
  const isStuck = blockedAt(c, c.floors, look, grid) > 0
  const steps = Math.max(1, Math.ceil((Math.abs(c.v) * dt) / 0.25))
  for (let i = 0; i < steps; i++) {
    const s = (c.v * dt) / steps
    const was = isStuck ? blockedAt(c, c.floors!, look, grid) : 0
    const next = { ...c, facing: c.facing + (s * Math.tan(c.steer)) / (axle * 2) }
    next.x += Math.sin(next.facing) * s
    next.z += Math.cos(next.facing) * s
    const o = carIn(next, c, look, others)
    next.floors = floorsAt(next, c.floors!, axle, grid)
    const n = blockedAt(next, next.floors, look, grid)
    // (Out of what it is in already, it may go; no farther into it.)
    const isShut = o || n > was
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
  c.tilt += (Math.atan2(back - front, axle * 2) - c.tilt) * k
  return hit
}

/**
 * From `from` on (m/s), whatever a car runs into is hurt: `least`, and `each` for the square of how fast it goes; a person no more than
 * `most`: one who is well lives through it, however fast. `robots`: so many times that a robot. `lying`: what it does to
 * one it goes over, of what it does to one standing. `drag`: dragged along, one is hurt so much for each m/s, again and again (traffic.ts).
 */
export const RAM = numbers('ram', { from: [0.5, 30], least: [0, 100], each: [0, 10], most: [0, 1000], robots: [0, 20], lying: [0, 5], drag: [0, 20] })
/** The harm done by a car so fast. */
export const ramHarm = (v: number) => (v < RAM.from ? 0 : RAM.each * v * v + RAM.least)
/** The same to a person, standing or lying; and to a robot. */
export const ramHarmTo = (v: number, isLying = false) => Math.min(RAM.most, ramHarm(v) * (isLying ? RAM.lying : 1))
export const ramHarmToRobot = (v: number, isLying = false) => ramHarm(v) * RAM.robots * (isLying ? RAM.lying : 1)
