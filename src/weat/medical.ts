// The aid station: what its doctors treat, and for how much. What goes away by itself, or with a bandage, they treat too;
// some of it only they can (effectKinds.ts `isMedical`).

import type { Points } from './attributes'
import { EFFECT_KINDS, effectOf, type EffectKind, type Effects } from './effectKinds'
import { healthMost } from './stats'

/** Coins for each. */
const FEES: Partial<Record<EffectKind, number>> = { bleeding: 8, poison: 10, infection: 35, fracture: 40, trauma: 60, virus: 90 }
/** So much health for a coin. */
const HEALTH_A_COIN = 2

export type Treatment = EffectKind | 'wounds'
export type Bill = { what: Treatment; name: string; coins: number }

type Patient = { effects: Effects; health: number; points?: Points }
/** What someone may be treated for now, the worst first. */
export function billsOf({ effects, health, points }: Patient): Bill[] {
  const bills: Bill[] = EFFECT_KINDS.filter((k) => k in effects && !effectOf(k).isGood).map((k) => ({ what: k, name: effectOf(k).name, coins: FEES[k] ?? 0 }))
  bills.sort((a, b) => b.coins - a.coins)
  const lost = healthMost({ points }).value - Math.ceil(health)
  if (lost > 0) bills.push({ what: 'wounds', name: '外伤', coins: Math.ceil(lost / HEALTH_A_COIN) })
  return bills
}

/** Treats someone for one thing; whether it was done (they have it, and the coins). */
export function treat(p: Patient & { coins: number }, what: unknown): boolean {
  const bill = billsOf(p).find((b) => b.what === what)
  if (!bill || p.coins < bill.coins) return false
  p.coins -= bill.coins
  if (bill.what === 'wounds') p.health = healthMost(p).value
  else delete p.effects[bill.what]
  return true
}
