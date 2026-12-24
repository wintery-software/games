// What the tyres of a car near are heard to do: roll, on a road or on softer ground, and skid as it brakes hard or goes
// too fast round a corner. How loud each is, 0 to 1; sound.ts plays it, and hear.ts says what they are on.

import { bikeOf, BIKES, hasPedals } from './bikes'
import { axleOf } from './cars'
import type { Ground } from './hear'
import { nearness } from './mixer'

/** `freewheel`: the ticking of a bicycle's hub as it rolls and no one treads. */
export type Tyres = { roll: number; rollRough: number; skid: number; skidRough: number; freewheel: number }
export const STILL: Tyres = { roll: 0, rollRough: 0, skid: 0, skidRough: 0, freewheel: 0 }
/** A car that goes: how fast (m/s), how far off (m), what it is on, whether it brakes, and, for the player's own, how far its wheels are turned (rad). */
export type Rolling = { v: number; far: number; on: Ground; isBraking: boolean; steer: number; /** Which it is: of two wheels less is heard. */ look?: number; /** Its rider treads its pedals. */ isPulling?: boolean }

/** Cars farther off than these are not heard to roll, or to skid (m). */
const ROLL_FAR = 26
export const TYRES_FAR = 45
/** Slower than the first no tyre is heard to roll; at the second as loud as it gets (m/s). */
export const ROLL_V = [2, 17] as const
/** Braking, tyres skid from the first of these on, and at the second as loud as they do (m/s); and round a corner, so (m/s²). */
const BRAKE_V = [6, 13] as const
const CORNER = [8.5, 18] as const
/** In the wet they slide with less noise. */
const WET_SKID_K = 0.45

/** Thin tyres, with one person's weight on them; and a motorcycle's. */
const LIGHT_K = 0.35
const MOTORCYCLE_K = 0.8
/** A hub is heard to tick so far off (m), and from the first of these on, as loud as it gets at the second (m/s). */
const TICKS_FAR = 14
const TICKS_V = [0.4, 2.5] as const
const HARD: ReadonlySet<Ground> = new Set(['asphalt', 'stone', 'wet', 'metal', 'wood', 'glass'])
const share = (v: number, [from, to]: readonly [number, number]) => Math.min(1, Math.max(0, (v - from) / (to - from)))

/** How hard one skids, 0 (not at all) to 1. */
export function skidOf({ v, isBraking, steer, on, look = 0 }: Omit<Rolling, 'far'>) {
  const corner = (v * v * Math.abs(Math.tan(steer))) / (axleOf(look) * 2)
  return Math.max(isBraking ? share(Math.abs(v), BRAKE_V) : 0, share(corner, CORNER) * 0.8) * (on === 'wet' ? WET_SKID_K : 1)
}

/** What is heard of one car's. */
export function tyresOf(c: Rolling): Tyres {
  // (None is heard on water, nor on snow, which is soft and deadens all.)
  if (c.on === 'water' || c.on === 'snow') return STILL
  const bike = c.look === undefined ? undefined : bikeOf(c.look)
  const k = bike ? (BIKES[bike].goesBy === 'fuel' ? MOTORCYCLE_K : LIGHT_K) : 1
  const [roll, skid] = HARD.has(c.on) ? (['roll', 'skid'] as const) : (['rollRough', 'skidRough'] as const)
  const freewheel = bike && hasPedals(bike) && !c.isPulling ? share(Math.abs(c.v), TICKS_V) * nearness(c.far, TICKS_FAR) : 0
  return { ...STILL, freewheel, [roll]: share(Math.abs(c.v), ROLL_V) * nearness(c.far, ROLL_FAR) * k, [skid]: skidOf(c) * k * nearness(c.far, TYRES_FAR) }
}
