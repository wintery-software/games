// What the world does harm by, whatever it is done to: how much one blow or shot differs from the next, and what is left of
// an explosion so far from it.

import type { EffectKind } from './effectKinds'
import type { Cause } from './net'
import { numbers, numbersAt, presetOf } from './numbers'

/** No blow and no shot is quite as hard as another: so many times what it is told to do, from `least`, up to `more` more. */
const VARIED = numbers('varied', { least: [0, 3], more: [0, 3] })
export const varied = (rnd: () => number) => VARIED.least + rnd() * VARIED.more

/** What an explosion does at its middle: to a person, to a robot, and to a car. It reaches so much farther (`over`, m) than it breaks the land. */
export const BLAST = numbers('blast', { people: [0, 2000], robots: [0, 5000], cars: [0, 10_000], over: [0, 10] })
/** How hard it is so far from its middle, 1 there; `force`: of a bomb's. (Under 0: it does not come so far.) */
export const blastAt = (far: number, r: number, force = 1) => force * (1 - far / (r + BLAST.over))

const GRAVES = presetOf('grave')
/** What a hard blow leaves, of so much harm on, by what it came of: so often, for each point of it. (What robots leave: robots.ts.) */
const GRAVE = { least: GRAVES.least }
const BLASTED = { hemorrhage: GRAVES.blastHemorrhage, fracture: GRAVES.blastFracture }
const LEAVES = {
  fall: { fracture: GRAVES.fallFracture },
  car: { fracture: GRAVES.carFracture, hemorrhage: GRAVES.carHemorrhage, trauma: GRAVES.carTrauma },
  bomb: BLASTED,
  powder: BLASTED,
  cannon: BLASTED,
  carBlast: BLASTED,
  gun: { hemorrhage: GRAVES.gunHemorrhage },
  player: { fracture: GRAVES.playerFracture },
} satisfies Partial<Record<Cause['what'] | 'gun', Partial<Record<EffectKind, number>>>>
numbersAt('grave', {
  least: [GRAVE, 'least', 0, 1000],
  fallFracture: [LEAVES.fall, 'fracture', 0, 1],
  carFracture: [LEAVES.car, 'fracture', 0, 1],
  carHemorrhage: [LEAVES.car, 'hemorrhage', 0, 1],
  carTrauma: [LEAVES.car, 'trauma', 0, 1],
  blastFracture: [BLASTED, 'fracture', 0, 1],
  blastHemorrhage: [BLASTED, 'hemorrhage', 0, 1],
  gunHemorrhage: [LEAVES.gun, 'hemorrhage', 0, 1],
  playerFracture: [LEAVES.player, 'fracture', 0, 1],
})
/** What so hard a blow may leave one with, and how likely, but for what clothes keep off. */
export const gravesOf = (by: Cause['what'] | 'gun', damage: number): [EffectKind, number][] =>
  damage < GRAVE.least ? [] : (Object.entries((LEAVES as Partial<Record<Cause['what'] | 'gun', object>>)[by] ?? {}) as [EffectKind, number][]).map(([k, each]) => [k, Math.min(1, damage * each)])
