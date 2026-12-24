// What a survivor may be under for a while, good or bad: what it does each second, and whether it
// goes by itself. (What gives and ends each is with the thing that does: gear.ts, robots.ts.)

import type { Key } from '../i18n/keys'
import { lossOf } from './economy'
import { numbersAt, presetOf } from './numbers'

/** `health`: what it gives or takes in a second, and `least`, under which it takes no more; `rest`: how many times as fast stamina comes back; `isLame`: no running; `isNumb`: one runs all the same; `isLasting`: it does not go by itself; `isMedical`: only a doctor ends it (medical.ts), or its own time; `isProof`: nothing hurts one, until one attacks; `keepsOff`: those one does not come under meanwhile; `everyS`: what it takes is taken as blows, one so often (s), which clothes soften; `pace`: so many times as fast one goes; `isCaught`: no running, numb or not; `isThere`: it is of the place one is in, or of the others one is under, and goes with that; `power`: what it does more or less of, by as much as it was given with (`Powers`): a share, or kilograms. */
export type Effect = { isGood: boolean; health?: number; least?: number; rest?: number; isLame?: boolean; isNumb?: boolean; isLasting?: boolean; isMedical?: boolean; isProof?: boolean; isCaught?: boolean; isThere?: boolean; everyS?: number; pace?: number; keepsOff?: readonly string[]; power?: { of: Key; sign: '+' | '-'; unit: '%' | ' kg' } }

const PRESET = presetOf('effects')
export const EFFECTS = {
  bleeding: { isGood: false, health: PRESET.bleeding },
  hemorrhage: { isGood: false, health: PRESET.hemorrhage, least: PRESET.hemorrhageLeast, isLasting: true },
  poison: { isGood: false, health: PRESET.poison, least: PRESET.poisonLeast, isLasting: true },
  fracture: { isGood: false, isLame: true, isLasting: true },
  infection: { isGood: false, health: PRESET.infection, least: PRESET.infectionLeast, rest: PRESET.infectionRest, isLasting: true },
  trauma: { isGood: false, rest: PRESET.trauma, isLasting: true, isMedical: true },
  nerveDamage: { isGood: false, health: PRESET.nerveDamage, least: PRESET.nerveDamageLeast, rest: PRESET.nerveDamageRest, isLasting: true, isMedical: true },
  /** In razor wire (ruinModel.ts `isWire`): through a roll of it in about two seconds. */
  wire: { isGood: false, health: PRESET.wire, everyS: 0.75, pace: PRESET.wirePace, isCaught: true, isThere: true, isLasting: true },
  /** Some of the others take of the most health one can have (stats.ts `healthLost`): this tells it, one for them all (`withWeakness`). */
  weakened: { isGood: false, isThere: true, isLasting: true },
  energized: { isGood: true, rest: PRESET.energized },
  numb: { isGood: true, isNumb: true },
  proof: { isGood: true, isProof: true },
  fed: { isGood: true, health: PRESET.fed },
  strong: { isGood: true, power: { of: 'weat.fact.damage', sign: '+', unit: '%' } },
  tough: { isGood: true, power: { of: 'weat.fact.guard', sign: '+', unit: '%' } },
  tireless: { isGood: true, power: { of: 'weat.fact.staminaCost', sign: '-', unit: '%' } },
  refreshed: { isGood: true, keepsOff: ['poison'] },
  hearty: { isGood: true, power: { of: 'weat.fact.loadMost', sign: '+', unit: ' kg' } },
} satisfies Record<string, Effect>

export type EffectKind = keyof typeof EFFECTS
{
  const { bleeding, hemorrhage, poison, infection, trauma, nerveDamage, wire, energized, fed } = EFFECTS
  numbersAt('effects', {
    bleeding: [bleeding, 'health', -20, 0],
    hemorrhage: [hemorrhage, 'health', -20, 0],
    hemorrhageLeast: [hemorrhage, 'least', 0, 100],
    poison: [poison, 'health', -20, 0],
    poisonLeast: [poison, 'least', 0, 100],
    infection: [infection, 'health', -20, 0],
    infectionLeast: [infection, 'least', 0, 100],
    infectionRest: [infection, 'rest', 0, 1],
    trauma: [trauma, 'rest', 0, 1],
    nerveDamage: [nerveDamage, 'health', -20, 0],
    nerveDamageLeast: [nerveDamage, 'least', 0, 100],
    nerveDamageRest: [nerveDamage, 'rest', 0, 1],
    wire: [wire, 'health', -100, 0],
    wirePace: [wire, 'pace', 0.05, 1],
    energized: [energized, 'rest', 1, 20],
    fed: [fed, 'health', 0, 20],
  })
}
export const EFFECT_KINDS = Object.keys(EFFECTS) as EffectKind[]
export const effectOf = (k: EffectKind): Effect => EFFECTS[k]

/** Those one is under, each with how long it has left (s); null: until it is cured. */
export type Effects = Partial<Record<EffectKind, number | null>>

const isUnder = (e: Effects, what: 'isLame' | 'isNumb' | 'isProof' | 'isCaught') => EFFECT_KINDS.some((k) => k in e && effectOf(k)[what])
export const isNumb = (e: Effects) => isUnder(e, 'isNumb')
export const isLame = (e: Effects) => isUnder(e, 'isCaught') || (isUnder(e, 'isLame') && !isNumb(e))
export const isProof = (e: Effects) => isUnder(e, 'isProof')
/** What one is under, in wire or out of it as they are now: a page knows that before the world has told it. */
export const withWire = ({ wire: _, ...effects }: Effects, isIn: boolean): Effects => (isIn ? { ...effects, wire: null } : effects)
/** What one is under, as it is told: weakened too, while any of it takes of the most health one can have. */
export const withWeakness = (e: Effects): Effects => (EFFECT_KINDS.some((k) => k in e && lossOf(k)) ? { ...e, weakened: null } : e)
/** What one bite of what bites takes, at each of its times (s); whether one falls between two moments of a clock. */
export const biteOf = ({ health = 0, everyS = 0 }: Effect) => -health * everyS
export const isBiteDue = ({ everyS = 1 }: Effect, time: number, dt: number) => Math.floor(time / everyS) !== Math.floor((time - dt) / everyS)
/** How many times as fast stamina comes back. */
export const restOf = (e: Effects) => EFFECT_KINDS.reduce((v, k) => (k in e ? v * (effectOf(k).rest ?? 1) : v), 1)
/** How long each was given for (s), last: what is left is shown as a share of it. (What is over may still stand here.) */
export type Spans = Partial<Record<EffectKind, number>>

/** How strong each was given, last, of those that may be more or less so. (What is over may still stand here.) */
export type Powers = Partial<Record<EffectKind, number>>
export const powerOf = ({ effects, powers }: { effects: Effects; powers?: Powers }, k: EffectKind) => (k in effects ? (powers?.[k] ?? 0) : 0)

/** Comes under one, for `s` seconds more or as long as it was already, whichever is longer. Of what may be stronger or weaker, the stronger holds, for its own time, and a weaker one changes nothing. */
export function give(e: Effects, k: EffectKind, s: number, spans: Spans = {}, power?: number, powers: Powers = {}) {
  if (e[k] === null || EFFECT_KINDS.some((o) => o in e && effectOf(o).keepsOff?.includes(k))) return
  if (power !== undefined) {
    const was = powerOf({ effects: e, powers }, k)
    if (power < was) return
    if (power > was) delete e[k]
    powers[k] = power
  }
  if (effectOf(k).isLasting) e[k] = null
  else if (s > (e[k] ?? 0)) e[k] = spans[k] = s
}
/** What share of its time an effect with `left` seconds has left; null: it does not go by itself. */
export const shareLeft = (left: number | null, span = 0) => (left === null ? null : left <= 0 ? 0 : left / Math.max(left, span))
