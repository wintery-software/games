// What a survivor's numbers come to, each put together in one place from all it comes of: what they wear, carry, have in
// hand and are under, and the points they have on their attributes. The world goes by these, and their own screen
// (components/WeatPlayer.tsx) tells them, with what each is made of.
//
// What makes a number more is added up and applied once; what makes it less is applied one after another.

import type { Key } from '../i18n/keys'
import { ATTRIBUTE_KINDS, gainOf, type Gains, grownBy, levelOf, type Points, type Vigour } from './attributes'
import { carryOf, CLOTHES, coverOf, guardOf, paceOf, WEAR_PLACES, type Clothing, type Worn } from './clothes'
import { HEALTH_MAX } from './day'
import { lossOf } from './economy'
import { EFFECT_KINDS, effectOf, type EffectKind, isNumb, isProof, powerOf, type Effects, type Powers } from './effectKinds'
import { kgOf, LOAD, type Pack, SWING } from './gear'
import { SHOT } from './guns'
import { numbers } from './numbers'
import { canRun, type Stamina, STAMINA_MAX } from './stamina'
import { WALK } from './walk'

export type Self = { pack: Pack; /** All that is carried (kg), where the whole pack is not told: a mate's (net.ts). */ kg?: number; /** The dev panel's: none of it weighs on them. */ hasEndlessLoad?: boolean; health: number; worn: Worn; effects: Effects; /** How strong some of the effects are. */ powers?: Powers; points?: Points; /** Of all they have learned, which is their level (attributes.ts); none: at the first. */ xp: number }
type Under = Pick<Self, 'effects' | 'powers'>
/** One thing a number is made of, and what it does to it: kilograms, or a share more or less. */
export type Part = readonly [name: Key, by: number]
/** A number, and what makes it other than it is of itself. */
export type Stat = { value: number; parts: Part[] }

const partsOf = (worn: Worn, what: 'guard' | 'cover' | 'pace' | 'carryKg'): Part[] =>
  WEAR_PLACES.flatMap((place) => {
    const kind = worn[place]
    const c: Clothing | undefined = kind && CLOTHES[kind]
    return c?.[what] ? [[`weat.gear.${kind!}`, c[what]] as const] : []
  })
const pointsOn = (points: Points | undefined, what: keyof Gains): Part[] =>
  ATTRIBUTE_KINDS.flatMap((k) => {
    const by = gainOf({ [k]: points?.[k] ?? 0 }, what)
    return by ? [[`weat.attribute.${k}`, by] as const] : []
  })
type Pointed = Pick<Self, 'points'>
const TIRED = 'weat.fact.tired' as const
/** So many times as much as of itself, for the points alone. */
const times = (points: Points | undefined, what: keyof Gains): Stat => ({ value: 1 + gainOf(points, what), parts: pointsOn(points, what) })

/** What their level brings, as a part of a number. */
const grownPart = (xp: number, what: Vigour): Part[] => {
  const by = grownBy(what, levelOf(xp).level)
  return by ? [['weat.fact.level', by]] : []
}
type Grown = Pick<Self, 'xp' | 'points'>
/** The most health there can be, with nothing that ails one. */
const healthWhole = ({ xp, points }: Grown) => HEALTH_MAX + grownBy('health', levelOf(xp).level) + gainOf(points, 'health')
/**
 * How many times as much health as at first one can have. What is done to a body by a fall, a car, an explosion, or by
 * what it is under takes so many times as much of it: that is as deadly to everyone. Blows and shots take what they
 * take, and there it is that one stands more of them than before.
 */
export const bodyTimes = (self: Grown) => healthWhole(self) / HEALTH_MAX
/** All the stamina there can be, rested. */
export const staminaMost = ({ xp }: Pick<Self, 'xp'>): Stat => ({ value: STAMINA_MAX + grownBy('stamina', levelOf(xp).level), parts: grownPart(xp, 'stamina') })

type Hurt = Grown & Pick<Self, 'effects'>
/** So much of the most health there can be is not to be had until what one is under is treated; each part of it is less than none. */
export function healthLost(self: Hurt): Stat {
  const { effects } = self
  const full = healthWhole(self)
  const parts = EFFECT_KINDS.flatMap((k): Part[] => (k in effects && lossOf(k) ? [[`weat.effect.${k}`, -Math.round(full * lossOf(k))]] : []))
  return { value: Math.min(Math.round(full * lossOf('most')), parts.reduce((sum, [, by]) => sum - by, 0)), parts }
}
/** The most health there can be, as one is now. */
export function healthMost(self: Hurt): Stat {
  const lost = healthLost(self).value
  return { value: healthWhole(self) - lost, parts: [...grownPart(self.xp, 'health'), ...pointsOn(self.points, 'health'), ...(lost ? [['weat.effect.weakened', -lost] as const] : [])] }
}

/** An effect that is more or less strong, as a part of a number: so many times it as it is told. */
const powerPart = (self: Under, k: EffectKind, sign = 1): Part[] => (powerOf(self, k) ? [[`weat.effect.${k}`, powerOf(self, k) * sign]] : [])

/** So much is carried (kg). */
export const loadOf = ({ pack, kg }: Pick<Self, 'pack' | 'kg'>) => kg ?? kgOf(pack)
type Laden = Pick<Self, 'pack' | 'kg' | 'hasEndlessLoad'>
/** So much of it weighs on them (kg). */
const burdenOf = (self: Laden) => (self.hasEndlessLoad ? 0 : loadOf(self))
type Eased = Under & Pick<Self, 'worn' | 'points'>
const easeOf = (self: Eased) => carryOf(self.worn) + gainOf(self.points, 'load') + powerOf(self, 'hearty')
/** So much is carried with ease (kg): the more of it is, the slower one goes. */
export const loadMost = (self: Eased): Stat => ({ value: LOAD.lightKg + easeOf(self), parts: [...pointsOn(self.points, 'load'), ...partsOf(self.worn, 'carryKg'), ...powerPart(self, 'hearty')] })
/** How far what one carries is past what goes with ease: 0, not at all (to the 0.1 kg it is told in); 1, so far that it is `LOAD.heavyTimes` as much: under that, the quickest robots are as fast as one runs. */
export const overload = (self: Eased & Laden) => {
  const most = loadMost(self).value
  const over = +burdenOf(self).toFixed(1) - most
  return over < 0.05 ? 0 : Math.min(1, over / (most * (LOAD.heavyTimes - 1)))
}

// What one carries, one's health and one's stamina each slow one, from the first of it on and with no step anywhere.
// (Soldiers with 21.6 kg on them sprint at 0.76 of their speed: Treloar & Billing 2011.)
/** The most that wounds and weariness take of one's pace, and wounds of how fast stamina comes back: little at first, the more the less is left. */
const HURT = numbers('hurt', { slows: [0, 0.9], wearySlows: [0, 0.9], rests: [0, 0.95] })
const lack = (left: number, most: number) => (1 - Math.min(1, Math.max(0, left / most))) ** 2
/** One's own weight (kg): with nothing carried a step takes as it is told in stamina.ts, and the more the more is moved besides. */
const STEP = numbers('step', { bodyKg: [20, 200] })
/** (So little that it would be told as nothing is not told.) */
const partOf = (name: Key, times: number): Part[] => (Math.abs(times - 1) < 0.0005 ? [] : [[name, times - 1]])
/** How many times as fast as of oneself one goes; `stamina`: so much of it is left; `now`: what else slows one for the moment, by what one does and where one is. Numbed, one feels no wounds. */
export function pace(self: Eased & Laden & Pick<Self, 'health' | 'xp'>, stamina = staminaMost(self).value, now: readonly Part[] = []): Stat {
  const laden = 1 / (1 + LOAD.slows * (burdenOf(self) / loadMost(self).value) ** LOAD.power)
  const hurt = isNumb(self.effects) ? 1 : 1 - HURT.slows * lack(self.health, healthMost(self).value)
  const weary = 1 - HURT.wearySlows * lack(stamina, staminaMost(self).value)
  const slowed = EFFECT_KINDS.flatMap((k): Part[] => (k in self.effects && effectOf(k).pace ? [[`weat.effect.${k}`, effectOf(k).pace! - 1]] : [])).concat(now)
  return {
    value: slowed.reduce((v, [, by]) => v * (1 + by), laden * hurt * weary) * (paceOf(self.worn) + gainOf(self.points, 'pace')),
    parts: [...partOf('weat.fact.load', laden), ...partOf('weat.fact.health', hurt), ...partOf('weat.fact.stamina', weary), ...pointsOn(self.points, 'pace'), ...partsOf(self.worn, 'pace'), ...slowed],
  }
}
/** What one is under that keeps one from running, and stamina run out. */
export const runStops = (effects: Effects, stamina?: Stamina): Key[] => [
  ...EFFECT_KINDS.filter((k) => k in effects && (effectOf(k).isCaught || (effectOf(k).isLame && !isNumb(effects)))).map((k): Key => `weat.effect.${k}`),
  ...(stamina && !canRun(stamina) ? [TIRED] : []),
]
/** The share of a blow, and of the wounds one would leave, that what is worn, and what one is under, keeps off. */
export const guard = (self: Under & Pick<Self, 'worn'>): Stat => ({ value: 1 - (1 - guardOf(self.worn)) * (1 - powerOf(self, 'tough')), parts: [...partsOf(self.worn, 'guard'), ...powerPart(self, 'tough')] })
export const cover = ({ worn }: Pick<Self, 'worn'>): Stat => ({ value: coverOf(worn), parts: partsOf(worn, 'cover') })
type Mending = Under & Grown & Pick<Self, 'worn' | 'health'>
/** What an effect takes of their health in a second, and the least it leaves: by how much of it they can have. What it gives is the same for all, as food's is. */
export function drainOf(self: Grown, k: EffectKind): { health: number; least: number } {
  const { health = 0, least = 0 } = effectOf(k)
  const body = bodyTimes(self)
  return { health: health < 0 ? health * body : health, least: least * body }
}
/** So much health one thing one is under gives in a second, or takes: nothing more once one is down to its least; what comes as blows, as much as what is worn lets through. */
export function healthRate(self: Mending, k: EffectKind): number {
  const { everyS } = effectOf(k)
  const { health, least } = drainOf(self, k)
  if (health < 0 && self.health <= least) return 0
  return everyS ? (isProof(self.effects) ? 0 : health * (1 - guard(self).value)) : health
}
/** What a room that heals so much in a second gives them: all of it is back in the same time, however much there can be. */
export const healsHere = (self: Grown, heals: number) => heals * bodyTimes(self)
/** So much health comes back in a second, or goes; `heals`: what the room one is in heals. None of it comes back of itself. */
export function healing(self: Mending, heals = 0): Stat {
  const here = healsHere(self, heals)
  const parts: Part[] = here ? [['weat.fact.indoors', here]] : []
  for (const k of EFFECT_KINDS) if (k in self.effects && healthRate(self, k)) parts.push([`weat.effect.${k}`, healthRate(self, k)])
  return { value: parts.reduce((v, [, by]) => v + by, 0), parts }
}
/** How many times as hard as of oneself one strikes and shoots, for what one is under; and how many times as much stamina it all takes. */
export const might = (self: Under): Stat => ({ value: 1 + powerOf(self, 'strong'), parts: powerPart(self, 'strong') })
export const effort = (self: Under): Stat => ({ value: 1 - powerOf(self, 'tireless'), parts: powerPart(self, 'tireless', -1) })
/** The same of a step, which takes the more the more one carries. */
export function stepEffort(self: Under & Laden): Stat {
  const { value, parts } = effort(self)
  const laden = 1 + burdenOf(self) / STEP.bodyKg
  return { value: value * laden, parts: [...partOf('weat.fact.load', laden), ...parts] }
}
/** How many times as fast as of itself stamina comes back; `here`: in the room one is in. */
export function rest(self: Hurt & Pick<Self, 'health'>, here = 1): Stat {
  const { health, effects, points } = self
  const under = EFFECT_KINDS.flatMap((k): Part[] => (k in effects && effectOf(k).rest ? [[`weat.effect.${k}`, effectOf(k).rest! - 1]] : []))
  const hurt = 1 - HURT.rests * lack(health, healthMost(self).value)
  const more = under.reduce((v, [, by]) => v + Math.max(0, by), 1 + gainOf(points, 'rest'))
  return {
    value: under.reduce((v, [, by]) => v * (1 + Math.min(0, by)), more) * hurt * here,
    parts: [...partOf('weat.fact.health', hurt), ...pointsOn(points, 'rest'), ...under, ...(here === 1 ? [] : [['weat.fact.indoors', here - 1] as const])],
  }
}

/** So many times a weapon's harm a blow does, and so many times as often one strikes; `isTired`: run out of stamina. */
export function melee(self: Under & Pointed, isTired: boolean): Stat {
  const value = might(self).value + gainOf(self.points, 'melee')
  const parts = [...pointsOn(self.points, 'melee'), ...might(self).parts]
  return isTired ? { value: value * SWING.tiredForce, parts: [...parts, [TIRED, SWING.tiredForce - 1]] } : { value, parts }
}
export function swinging({ points }: Pointed, isTired: boolean): Stat {
  const { value, parts } = times(points, 'swing')
  return isTired ? { value: value / SWING.tiredTimes, parts: [...parts, [TIRED, 1 / SWING.tiredTimes - 1]] } : { value, parts }
}
/** So many times as far as a gun's own a shot strays, and as long it takes to fill. */
export const straying = ({ points }: Pointed) => times(points, 'stray')
export const reloading = ({ points }: Pointed) => times(points, 'reload')
/** So many times as far as from one who stands a shot strays from one who goes at `v` over the ground (m/s): the faster, the farther (the user's rule, 2026-12-24), evenly from standing to a walk, and from there to a run. */
export function strayAt(v: number) {
  const run = WALK.v * WALK.runTimes
  if (v <= WALK.v) return 1 + (SHOT.strayWalk - 1) * (Math.max(0, v) / WALK.v)
  return SHOT.strayWalk + (SHOT.strayRun - SHOT.strayWalk) * (run > WALK.v ? Math.min(1, (v - WALK.v) / (run - WALK.v)) : 1)
}
/** So many times as far as a gun's own a shot strays from one who goes so fast. */
export const strayNow = (self: Pointed, v: number) => strayAt(v) * straying(self).value
