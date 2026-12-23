// What a survivor may be under for a while, good or bad: how it is named, what it does each second, and whether it
// goes by itself. (What gives and ends each is with the thing that does: gear.ts, zombies.ts.)

/** `health`: what it gives or takes in a second, and `least`, under which it takes no more; `rest`: how many times as fast stamina comes back; `isLame`: no running; `isNumb`: one runs all the same; `isLasting`: it does not go by itself; `isMedical`: only a doctor ends it (medical.ts), or its own time; `isProof`: nothing hurts one, until one attacks; `keepsOff`: those one does not come under meanwhile; `power`: what it does more or less of, by as much as it was given with (`Powers`): a share, or kilograms. */
export type Effect = { name: string; isGood: boolean; health?: number; least?: number; rest?: number; isLame?: boolean; isNumb?: boolean; isLasting?: boolean; isMedical?: boolean; isProof?: boolean; keepsOff?: readonly string[]; power?: { of: string; sign: '+' | '−'; unit: '%' | ' kg' } }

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
  strong: { name: '强壮', isGood: true, power: { of: '伤害', sign: '+', unit: '%' } },
  tough: { name: '硬朗', isGood: true, power: { of: '伤害减免', sign: '+', unit: '%' } },
  tireless: { name: '耐力', isGood: true, power: { of: '体力消耗', sign: '−', unit: '%' } },
  refreshed: { name: '清爽', isGood: true, keepsOff: ['poison'] },
  hearty: { name: '浓郁', isGood: true, power: { of: '负重上限', sign: '+', unit: ' kg' } },
} satisfies Record<string, Effect>

export type EffectKind = keyof typeof EFFECTS
export const EFFECT_KINDS = Object.keys(EFFECTS) as EffectKind[]
export const effectOf = (k: EffectKind): Effect => EFFECTS[k]

/** Those one is under, each with how long it has left (s); null: until it is cured. */
export type Effects = Partial<Record<EffectKind, number | null>>

const isUnder = (e: Effects, what: 'isLame' | 'isNumb' | 'isProof') => EFFECT_KINDS.some((k) => k in e && effectOf(k)[what])
export const isNumb = (e: Effects) => isUnder(e, 'isNumb')
export const isLame = (e: Effects) => isUnder(e, 'isLame') && !isNumb(e)
export const isProof = (e: Effects) => isUnder(e, 'isProof')
/** How many times as fast stamina comes back. */
export const restOf = (e: Effects) => EFFECT_KINDS.reduce((v, k) => (k in e ? v * (effectOf(k).rest ?? 1) : v), 1)
/** How long each was given for (s), last: what is left is shown as a share of it. (What is over may still stand here.) */
export type Spans = Partial<Record<EffectKind, number>>

/** How strong each was given, last, of those that may be more or less so. (What is over may still stand here.) */
export type Powers = Partial<Record<EffectKind, number>>
export const powerOf = ({ effects, powers }: { effects: Effects; powers?: Powers }, k: EffectKind) => (k in effects ? (powers?.[k] ?? 0) : 0)
/** What it does, of so much, or between two bounds: of what, and how much; null: none of that. */
export function powerOn(k: EffectKind, by: number | readonly [number, number]): readonly [of: string, many: string] | null {
  const { power, keepsOff } = effectOf(k)
  if (keepsOff) return ['免疫', keepsOff.map((o) => effectOf(o as EffectKind).name).join('、')]
  if (!power) return null
  const many = (v: number) => (power.unit === '%' ? Math.round(v * 100) : v)
  return [power.of, `${power.sign}${typeof by === 'number' ? many(by) : by.map(many).join('~')}${power.unit}`]
}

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
