// The cars, parked (kinds.ts `car`) and those people flee in, as the server moves them (traffic.ts) and the page shows
// them: how large each is, the same as it is drawn (model.ts), and what is in its way.

import { BIKES, BIKE_KINDS, bikeOf, BIKES_FROM, isBike } from './bikes'
import { SEAT, type CarHarm } from './carHarm'

/** A car's body: across, long and high (m); up to `hood` all along it, and higher from `from` to `to`, its cabin (from its middle, its front to +). */
export type CarSize = { w: number; l: number; h: number; hood: number; from: number; to: number }
const LOW: CarSize = { w: 1.8, l: 4.6, h: 1.44, hood: 0.88, from: -1.65, to: 0.95 }
const TALL: CarSize = { w: 1.86, l: 4.7, h: 1.72, hood: 0.88, from: -2.2, to: 0.95 }
const DRIVERLESS: CarSize = { w: 1.86, l: 4.5, h: 1.58, hood: 1, from: -2.05, to: 1.2 }
const SMALL: CarSize = { w: 1.78, l: 4.2, h: 1.34, hood: 0.9, from: -1.7, to: 0.9 }
/** (One on two wheels has no cabin: it is as high all along it.) */
const BIKE_SIZES: CarSize[] = BIKE_KINDS.map((kind) => ({ w: BIKES[kind].w, l: BIKES[kind].l, h: BIKES[kind].h, hood: BIKES[kind].h, from: 0, to: 0 }))
export const isTallCar = (look: number) => look < TAXI && look % BODIES >= 12
export const sizeOf = (look: number): CarSize => (isBike(look) ? BIKE_SIZES[(look - BIKES_FROM) % BIKE_KINDS.length] : look === TWO_SEATER ? SMALL : isTaxi(look) ? DRIVERLESS : isTallCar(look) ? TALL : LOW)
/** Those of the largest. */
export const CAR_W = TALL.w
export const CAR_L = TALL.l
/** From its middle to either pair of wheels. */
export const AXLE = 1.4
/** The same of one on two wheels, by its look. */
export const axleOf = (look: number) => (isBike(look) ? BIKES[bikeOf(look)!].axle : AXLE)
/** The bodies there are (model.ts `car`), and what is tied to a roof (0: nothing). */
export const BODIES = 16
export const LOADS = 4
/** The taxis that drove themselves, and now are machines (driverless.ts): looks of their own, after all of those. The tall one has on its roof what it sees with; the golden one is for two, without a wheel to steer it by. */
export const TAXI = BODIES * LOADS
export const TWO_SEATER = TAXI + 1
const TAXI_LOOKS = { driverless: TAXI, twoSeater: TWO_SEATER } as const
export type TaxiKind = keyof typeof TAXI_LOOKS
export const TAXI_KINDS = Object.keys(TAXI_LOOKS) as readonly TaxiKind[]
export const taxiLook = (kind: TaxiKind): number => TAXI_LOOKS[kind]
export const TAXIS: readonly number[] = TAXI_KINDS.map(taxiLook)
/** Which of them one is, by its look; undefined: a car of another kind. */
export const taxiOf = (look: number) => TAXI_KINDS.find((kind) => taxiLook(kind) === look)
export const isTaxi = (look: number) => look === TAXI || look === TWO_SEATER
/** The kinds of car there are, but for the taxis, which are no one's to get in: each drawn after a real one (carDesigns.ts), with a name of its own (carNames.json). */
export const CAR_KINDS = ['saloon', 'muscle', 'sporting', 'wedge', 'electric', 'stately', 'fastback', 'plain', 'utility', 'crossover', 'wagon'] as const
export type CarKind = (typeof CAR_KINDS)[number]
/** Which each body is of. */
export const KIND_OF: readonly CarKind[] = ['saloon', 'muscle', 'saloon', 'sporting', 'wedge', 'saloon', 'electric', 'stately', 'saloon', 'fastback', 'saloon', 'plain', 'utility', 'crossover', 'utility', 'wagon']
/** Of a car, by its look; null: a taxi, or what goes on two wheels (bikes.ts). */
export const carKindOf = (look: number): CarKind | null => (isTaxi(look) || isBike(look) ? null : KIND_OF[look % BODIES])
/** Where a car was made, each with a horn of its own (sound.ts): by its body, so that one that looks the same sounds the same. As many of each as on the streets here. */
export const MAKES = ['japanese', 'american', 'german', 'korean'] as const
export type Make = (typeof MAKES)[number]
const MAKE_OF: Make[] = ['japanese', 'american', 'japanese', 'german', 'korean', 'japanese', 'american', 'german', 'japanese', 'korean', 'japanese', 'german', 'american', 'japanese', 'american', 'japanese']
export const makeOf = (look: number): Make => (isTaxi(look) ? 'american' : MAKE_OF[look % BODIES])
/** Those that go by electricity: no engine is heard of them. */
export const isElectric = (look: number) => isTaxi(look) || (isBike(look) ? BIKES[bikeOf(look)!].goesBy === 'battery' : look % BODIES === 6)

/** Those with an engine, that is started, runs and burns fuel. */
export const hasEngine = (look: number) => (isBike(look) ? BIKES[bikeOf(look)!].goesBy === 'fuel' : !isElectric(look))

/** Someone under a car lies so far behind its middle, once dragged there, and that soon (1/s). */
export const DRAG_AT = -1.85
export const DRAG_K = 4
/** Where in the world a place in a car is: so far to its front, so far to its side. */
export const inCar = (c: { x: number; z: number; facing: number }, along: number, across: number) => {
  const [sin, cos] = [Math.sin(c.facing), Math.cos(c.facing)]
  return { x: c.x + sin * along + cos * across, z: c.z + cos * along - sin * across }
}
/** Where in a car a place in the world is. */
export const ofCar = (c: { x: number; z: number; facing: number }, p: { x: number; z: number }) => {
  const [sin, cos, dx, dz] = [Math.sin(c.facing), Math.cos(c.facing), p.x - c.x, p.z - c.z]
  return { along: dx * sin + dz * cos, across: dx * cos - dz * sin }
}

/** `y`: the ground under its middle; `tilt`: how far its nose is down (rad); `v`: how fast it goes (m/s). */
export type CarInfo = { id: number; look: number; x: number; y: number; z: number; facing: number; tilt: number; v: number; harm: CarHarm }
type Point = { x: number; y: number; z: number }

/** Whoever drives this one sits in it, and is kept from much; on two wheels they are not. */
export const isRidden = (c: { look: number } | undefined) => !!c && isBike(c.look)

/** The way out of a car for something round that is in it, `r` wide and `h` high: the shorter one, along it or to a side; null: it is not in it. `k`: how much of the car's own size counts. */
export function outOfCar(p: Point, r: number, h: number, car: Point & { facing: number; look: number; harm?: Pick<CarHarm, 'isFallen'> }, k = 1): { x: number; z: number } | null {
  // (What lies on its side is stepped over.)
  if (car.harm?.isFallen) return null
  const size = sizeOf(car.look)
  if (p.y > car.y + size.h || p.y + h < car.y) return null
  const [sin, cos] = [Math.sin(car.facing), Math.cos(car.facing)]
  const [dx, dz] = [p.x - car.x, p.z - car.z]
  const [along, across] = [dx * sin + dz * cos, dx * cos - dz * sin]
  const [inL, inW] = [(size.l / 2) * k + r - Math.abs(along), (size.w / 2) * k + r - Math.abs(across)]
  if (inL <= 0 || inW <= 0) return null
  if (inL < inW) return { x: sin * Math.sign(along) * inL, z: cos * Math.sign(along) * inL }
  const side = across < 0 ? -1 : 1
  return { x: cos * side * inW, z: -sin * side * inW }
}

type Placed = Point & { facing: number; look: number }
/** How deep two cars are in each other (m; 0: they are not), and which way that is shortest, from the one to the other. */
export function deepIn(a: Placed, b: Placed): { deep: number; x: number; z: number } {
  const none = { deep: 0, x: 0, z: 0 }
  const [dx, dz] = [b.x - a.x, b.z - a.z]
  if (Math.abs(b.y - a.y) > 1.5 || Math.hypot(dx, dz) > CAR_L * 1.2) return none
  const boxes = [a, b].map(({ facing, look }) => ({ sin: Math.sin(facing), cos: Math.cos(facing), l: sizeOf(look).l / 2, w: sizeOf(look).w / 2 }))
  let least = { deep: Infinity, x: 0, z: 0 }
  for (const { sin, cos } of boxes)
    for (const [x, z] of [[sin, cos], [cos, -sin]]) {
      const off = dx * x + dz * z
      const deep = boxes.reduce((sum, o) => sum + o.l * Math.abs(o.sin * x + o.cos * z) + o.w * Math.abs(o.cos * x - o.sin * z), 0) - Math.abs(off)
      if (deep <= 0) return none
      if (deep < least.deep) least = { deep, x: off < 0 ? -x : x, z: off < 0 ? -z : z }
    }
  return least
}

/** A parked car: where its middle is, on the ground. */
export type ParkedCar = Point & { sin: number; cos: number; size: CarSize; look: number }
/** How high a parked car is over a place, from the ground it stands on (0: it is not there); under the roof it is all car. */
export function highOver(car: ParkedCar, x: number, z: number) {
  const [dx, dz] = [x - car.x, z - car.z]
  const along = dx * car.sin + dz * car.cos
  const { w, l, h, hood, from, to } = car.size
  if (Math.abs(along) > l / 2 || Math.abs(dx * car.cos - dz * car.sin) > w / 2) return 0
  return along > from && along < to ? h : hood
}
/** A car no one is in is used from so near its door, or its back (m), once it goes no faster than this (m/s). */
const DOOR_R = 1.1
const TRUNK_R = 1.25
const USED_V = 0.8
/** A part of a car that goes, as the things in the rooms are named: which, and of which car. (A wreck's trunk is named by its place: trunks.ts.) */
export const CAR_PART = /^(seat|trunk) (\d+)$/
/** What of a car someone is at: a door in the front, to drive it; or its trunk. */
export function partAt(c: CarInfo, p: Point): 'seat' | 'trunk' | null {
  const { harm } = c
  if (harm.isWreck || harm.burnS || (harm.driver !== 'out' && harm.driver !== 'dead') || Math.abs(c.v) > USED_V || Math.abs(p.y - c.y) > 1.2) return null
  const { along, across } = ofCar(c, p)
  const { l, w } = sizeOf(c.look)
  // (Got on from either side, or from either end.)
  if (isBike(c.look)) return Math.hypot(Math.max(0, Math.abs(along) - l / 4), across) < DOOR_R ? 'seat' : null
  if (Math.hypot(along + l / 2, Math.max(0, Math.abs(across) - w / 3)) < TRUNK_R && along < 0.15 - l / 2) return 'trunk'
  return Math.abs(across) - w / 2 < DOOR_R && Math.abs(along - SEAT.along) < DOOR_R ? 'seat' : null
}
/** Where that is, for its name and what there is to do with it (`y`: over the ground). */
export function partPlace(c: CarInfo, part: 'seat' | 'trunk') {
  const { l, h, hood } = sizeOf(c.look)
  if (isBike(c.look)) return { x: c.x, z: c.z, y: c.y, high: c.harm.isFallen ? 0.45 : h }
  return { ...inCar(c, part === 'seat' ? SEAT.along : -l / 2 + 0.35, 0), y: c.y, high: part === 'seat' ? h : hood }
}
/** A gun held on whoever drives a car is seen by them so far off (m). */
export const HOLD_UP_R = 13
