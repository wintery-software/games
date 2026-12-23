// What a survivor may be under for a while, good or bad: how it is named, what it does each second, and whether it
// goes by itself. (What gives and ends each is with the thing that does: gear.ts, zombies.ts.)

/** `health`: what it gives or takes in a second, and `least`, under which it takes no more; `rest`: how many times as fast stamina comes back; `isLame`: no running; `isNumb`: one runs all the same; `isLasting`: it does not go by itself; `isMedical`: only a doctor ends it (medical.ts), or its own time; `isProof`: nothing hurts one, until one attacks. */
export type Effect = { name: string; isGood: boolean; health?: number; least?: number; rest?: number; isLame?: boolean; isNumb?: boolean; isLasting?: boolean; isMedical?: boolean; isProof?: boolean }

export const EFFECTS = {
  bleeding: { name: '流血', isGood: false, health: -0.6 },
  poison: { name: '中毒', isGood: false, health: -0.8 },
  fracture: { name: '骨折', isGood: false, isLame: true },
  infection: { name: '感染', isGood: false, health: -0.2, least: 25, rest: 0.5, isLasting: true },
  trauma: { name: '内伤', isGood: false, rest: 0.6, isMedical: true },
  virus: { name: '尸毒', isGood: false, health: -0.12, least: 40, rest: 0.7, isLasting: true, isMedical: true },
  energized: { name: '精力充沛', isGood: true, rest: 2 },
  numb: { name: '镇痛', isGood: true, isNumb: true },
  proof: { name: '无敌', isGood: true, isProof: true },
  fed: { name: '饱足', isGood: true, health: 0.2 },
} satisfies Record<string, Effect>

export type EffectKind = keyof typeof EFFECTS
export const EFFECT_KINDS = Object.keys(EFFECTS) as EffectKind[]
export const effectOf = (k: EffectKind): Effect => EFFECTS[k]

/** Those one is under, each with how long it has left (s); null: until it is cured. */
export type Effects = Partial<Record<EffectKind, number | null>>

const isUnder = (e: Effects, what: 'isLame' | 'isNumb' | 'isProof') => EFFECT_KINDS.some((k) => k in e && effectOf(k)[what])
export const isLame = (e: Effects) => isUnder(e, 'isLame') && !isUnder(e, 'isNumb')
export const isProof = (e: Effects) => isUnder(e, 'isProof')
/** How many times as fast stamina comes back. */
export const restOf = (e: Effects) => EFFECT_KINDS.reduce((v, k) => (k in e ? v * (effectOf(k).rest ?? 1) : v), 1)
/** How long each was given for (s), last: what is left is shown as a share of it. (What is over may still stand here.) */
export type Spans = Partial<Record<EffectKind, number>>

/** Comes under one, for `s` seconds more or as long as it was already, whichever is longer. */
export function give(e: Effects, k: EffectKind, s: number, spans: Spans = {}) {
  if (e[k] === null) return
  if (effectOf(k).isLasting) e[k] = null
  else if (s > (e[k] ?? 0)) e[k] = spans[k] = s
}
/** What share of its time an effect with `left` seconds has left; null: it does not go by itself. */
export const shareLeft = (left: number | null, span = 0) => (left === null ? null : left <= 0 ? 0 : left / Math.max(left, span))
