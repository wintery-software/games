// How good a weapon, a gun or food is, from 0, the plainest, up: its colour, how much more a thing of it
// does, and how often one comes. The page and the server go by the same.

import { effectOf, type EffectKind } from './effectKinds'
import type { Gear } from './gear'
import { numbersAt, presetsOf } from './numbers'

export const QUALITIES = [0, 1, 2, 3, 4] as const
export type Quality = (typeof QUALITIES)[number]
export const isQuality = (q: unknown): q is Quality => QUALITIES.includes(q as Quality)

/** Each one's colour over the world and on what is dark; the plainest has none. */
export const QUALITY_COLORS = [null, '#60a5fa', '#c084fc', '#fb923c', '#f87171'] as const

/** So many times the damage; so many times as long it lasts (the best of them is never worn); so many times what food gives; so many times the price. */
const DAMAGE = [1, ...presetsOf('grades', 'damage')]
const LASTS = [1, ...presetsOf('grades', 'lasts'), Infinity]
const NOURISHES = [1, ...presetsOf('grades', 'nourishes')]
export const PRICE_TIMES = [1, ...presetsOf('grades', 'price')]
const better = <K extends string>(what: K, of: number[], most: number, upTo = 4) => Object.fromEntries(Array.from({ length: upTo }, (_, i) => [`${what}${i + 1}`, [of, i + 1, 0.1, most] as const]))
numbersAt('grades', { ...better('damage', DAMAGE, 20), ...better('lasts', LASTS, 20, 3), ...better('nourishes', NOURISHES, 20), ...better('price', PRICE_TIMES, 100) })

/** A thing as it is at that quality. */
export function graded(gear: Gear, q: Quality): Gear {
  if (!q) return gear
  if (gear.is === 'weapon' || gear.is === 'gun') return { ...gear, damage: Math.round(gear.damage * DAMAGE[q]), hits: Math.round(gear.hits * LASTS[q]) }
  if (gear.is !== 'food') return gear
  const more = (v: number) => Math.round(v * NOURISHES[q])
  const gives = gear.gives && Object.fromEntries((Object.entries(gear.gives) as [EffectKind, number][]).map(([k, s]) => [k, effectOf(k).isGood ? more(s) : s]))
  return { ...gear, health: more(gear.health), stamina: more(gear.stamina), ...(gives && { gives }) }
}

/** How many there are of each quality among the plainest, where luck is 1; with more luck, so many times as many at each step up. */
const SHARES = [1, ...presetsOf('quality', 'share')]
numbersAt('quality', { share1: [SHARES, 1, 0, 5], share2: [SHARES, 2, 0, 5], share3: [SHARES, 3, 0, 5], share4: [SHARES, 4, 0, 5] })
export const qualityShares = (luck: number) => QUALITIES.map((q) => SHARES[q] * luck ** q)
export function rollQuality(luck: number, rnd: () => number): Quality {
  const shares = qualityShares(luck)
  let at = rnd() * shares.reduce((sum, n) => sum + n, 0)
  for (const q of QUALITIES) if ((at -= shares[q]) < 0) return q
  return 0
}
