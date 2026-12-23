// How good a weapon, a gun or food is, from 0, the plainest, up: its colour, how much more a thing of it
// does, and how often one comes. The page and the server go by the same.

import { effectOf, type EffectKind } from './effectKinds'
import type { Gear } from './gear'

export const QUALITIES = [0, 1, 2, 3, 4] as const
export type Quality = (typeof QUALITIES)[number]
export const isQuality = (q: unknown): q is Quality => QUALITIES.includes(q as Quality)

/** Each one's colour over the world and on what is dark; the plainest has none. */
export const QUALITY_COLORS = [null, '#60a5fa', '#c084fc', '#fb923c', '#f87171'] as const

/** So many times the damage; so many times as long it lasts (the best of them is never worn); so many times what food gives; so many times the price. */
const DAMAGE = [1, 1.15, 1.3, 1.5, 1.8] as const
const LASTS = [1, 1.25, 1.6, 2.2, Infinity] as const
const NOURISHES = [1, 1.2, 1.45, 1.8, 2.3] as const
export const PRICE_TIMES = [1, 1.5, 2.5, 5, 10] as const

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
const SHARES = [1, 0.26, 0.09, 0.022, 0.005] as const
export function rollQuality(luck: number, rnd: () => number): Quality {
  const shares = QUALITIES.map((q) => SHARES[q] * luck ** q)
  let at = rnd() * shares.reduce((sum, n) => sum + n, 0)
  for (const q of QUALITIES) if ((at -= shares[q]) < 0) return q
  return 0
}
