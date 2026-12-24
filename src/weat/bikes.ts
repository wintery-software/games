// What goes on two wheels: how large each is, how it goes, on what ground, and what it takes of whoever rides it. Each is a
// car to the rest of the game (cars.ts: a look of its own), left standing about the streets (bikeStands.ts) and ridden as
// a car is driven (driving.ts); but nothing is round its rider, who is struck as anyone on foot is, and is thrown off it.
//
// (It reads nothing of cars.ts, which reads this.)

import { numbers } from './numbers'

/** `w`, `l`, `h`: across, long, and as high as its bars (m). `axle`: from its middle to either wheel. `r`: its wheels'. `goesBy`: legs alone; a battery, and legs once that is empty; or fuel. */
type Bike = { w: number; l: number; h: number; axle: number; r: number; goesBy: 'legs' | 'battery' | 'fuel' }
/** By the measures of the real ones: a racing bicycle of size 54, a trail bicycle of 29 inches, a rented scooter, and a plain motorcycle of 650 cc. */
export const BIKES = {
  roadBike: { w: 0.42, l: 1.66, h: 0.98, axle: 0.495, r: 0.336, goesBy: 'legs' },
  mountainBike: { w: 0.76, l: 1.93, h: 1.08, axle: 0.595, r: 0.37, goesBy: 'legs' },
  electricBike: { w: 0.78, l: 1.96, h: 1.1, axle: 0.615, r: 0.37, goesBy: 'battery' },
  scooter: { w: 0.5, l: 1.16, h: 1.17, axle: 0.44, r: 0.125, goesBy: 'battery' },
  motorcycle: { w: 0.78, l: 2.08, h: 1.12, axle: 0.705, r: 0.312, goesBy: 'fuel' },
} as const satisfies Record<string, Bike>
export type BikeKind = keyof typeof BIKES
export const BIKE_KINDS = Object.keys(BIKES) as readonly BikeKind[]

/** Their looks: well after those of the cars, each kind in so many colours. */
export const BIKES_FROM = 100
export const PAINTS = 4
export const bikeLook = (kind: BikeKind, paint = 0) => BIKES_FROM + (paint % PAINTS) * BIKE_KINDS.length + BIKE_KINDS.indexOf(kind)
export const BIKE_LOOKS: readonly number[] = Array.from({ length: PAINTS }, (_, paint) => BIKE_KINDS.map((kind) => bikeLook(kind, paint))).flat()
export const paintOf = (look: number) => Math.floor((look - BIKES_FROM) / BIKE_KINDS.length)
/** Which of them one is, by its look; undefined: it is a car. */
export const bikeOf = (look: number): BikeKind | undefined => (look < BIKES_FROM ? undefined : BIKE_KINDS[(look - BIKES_FROM) % BIKE_KINDS.length])
export const isBike = (look: number) => bikeOf(look) !== undefined
export const goesByLegs = (look: number) => isBike(look) && BIKES[bikeOf(look)!].goesBy === 'legs'
/** The others are stood on, or sat on with one's feet up. */
export const hasPedals = (kind: BikeKind) => kind !== 'scooter' && kind !== 'motorcycle'

/**
 * How each goes: `v`, `backV`, `pull`, `fades`, `brake`, `roll`: as a car's (driving.ts). `most`, `halfV`: how far it
 * steers (rad), and at what speed (m/s) half of that. `soft`: how much of its speed it has on grass, earth and sand;
 * `climb`: how much of it a slope takes, for each metre up in one along. `effort`: the stamina it takes in a second, going
 * as fast as it can on the level; `helped`: how much of that while its battery lasts; `empty`: how much of its speed is
 * left without one. `m`, `s`: how far a full battery or tank goes (m), and how long standing (s); 0: it has none.
 * `health`: what it stands. `noiseR`, `noiseV`: it is heard by robots so far off (m), and so much farther for each m/s.
 */
const rideOf = (kind: BikeKind) =>
  numbers(`ride-${kind}`, {
    v: [1, 45], backV: [0.2, 10], pull: [0.3, 30], fades: [0, 0.95], brake: [1, 40], roll: [0.05, 15], most: [0.1, 1.2], halfV: [1, 60],
    soft: [0.1, 1], climb: [0, 10], effort: [0, 5], helped: [0, 1], empty: [0, 1], m: [0, 500_000], s: [0, 100_000],
    health: [20, 5000], noiseR: [0, 100], noiseV: [0, 10],
  })
export const RIDES = Object.fromEntries(BIKE_KINDS.map((kind) => [kind, rideOf(kind)])) as Record<BikeKind, ReturnType<typeof rideOf>>

/**
 * Of all of them. `tired`: out of stamina, legs have so much of their speed. `downhill`: down a slope it goes no more than so many times as fast. `throwV`:
 * running into something faster than this (m/s), its rider is thrown off; `fallV`: got off faster than this, it falls over.
 */
export const RIDING = numbers('riding', { tired: [0.05, 1], downhill: [1, 3], throwV: [0.5, 45], fallV: [0.1, 45] })

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v))
/** How much of its speed the ground leaves it: `isSoft`, and so far down before it (rad; under 0: up). */
export const groundShare = (kind: BikeKind, isSoft: boolean, tilt: number) => (isSoft ? RIDES[kind].soft : 1) * clamp(1 + Math.sin(tilt) * RIDES[kind].climb, 0.25, RIDING.downhill)
/** How much of its speed whoever rides it gets out of it: `legs`: how fast they are now, of what one is with nothing the matter (stats.ts `pace`); `left`: in its battery or its tank. */
export function rideShare(kind: BikeKind, legs: number, left: number, isTired: boolean) {
  const { goesBy } = BIKES[kind]
  const own = clamp(legs, 0.2, 1.5) * (isTired ? RIDING.tired : 1)
  if (goesBy === 'legs') return own
  if (left <= 0) return RIDES[kind].empty * own
  // (One with pedals still goes the better the better they are trodden.)
  return RIDES[kind].effort && RIDES[kind].helped ? 1 - (1 - Math.min(1, own)) * 0.3 : 1
}
/** The stamina it takes in a second, going so fast (m/s), so far down before it (rad). */
export function rideEffort(kind: BikeKind, v: number, tilt: number, left: number) {
  const { v: most, effort, helped, climb } = RIDES[kind]
  const isHelped = BIKES[kind].goesBy !== 'legs' && left > 0
  return effort * (isHelped ? helped : 1) * clamp(Math.abs(v) / most, 0, 1.2) ** 1.5 * clamp(1 - Math.sin(tilt) * climb * 2, 0.1, 4)
}
/** What `dt` s at `v` take of a full battery or tank. */
export const rideBurnt = (kind: BikeKind, v: number, dt: number) => (RIDES[kind].m ? (Math.abs(v) * dt) / RIDES[kind].m + (RIDES[kind].s ? dt / RIDES[kind].s : 0) : 0)
/** How far off robots hear it (m); 0: not at all. */
export const rideNoise = (kind: BikeKind, v: number) => (Math.abs(v) < 0.5 && BIKES[kind].goesBy !== 'fuel' ? 0 : RIDES[kind].noiseR + RIDES[kind].noiseV * Math.abs(v))
/** No rider leans one farther over (rad): the wide tyres of a motorcycle hold on farther down. */
const LEANS_MOST = { legs: 0.46, battery: 0.46, fuel: 0.62 }
/** How far it leans over in a bend (rad; to its left over 0), so fast, its front wheel turned so far. */
export function leanOf(kind: BikeKind, v: number, steer: number) {
  const most = LEANS_MOST[BIKES[kind].goesBy]
  return clamp(Math.atan((v * v * Math.tan(steer)) / (BIKES[kind].axle * 2 * 9.81)), -most, most)
}
