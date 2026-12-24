// The aid station: what its doctors treat, and for how much. What goes away by itself, or with a bandage, they treat too;
// some of it only they can (effectKinds.ts `isMedical`).

import type { Points } from './attributes'
import { type Fee, FEES, feeOf } from './economy'
import { EFFECT_KINDS, effectOf, type EffectKind, type Effects } from './effectKinds'
import { healthMost } from './stats'

export type Treatment = EffectKind | 'wounds'
export type Bill = { what: Treatment; coins: number }

type Patient = { effects: Effects; health: number; points?: Points }
/** What a doctor asks for that. (What they have no fee for, they treat for nothing.) */
const feeFor = (k: EffectKind) => (FEES.includes(`fee/${k}` as Fee) ? feeOf(`fee/${k}` as Fee) : 0)

/** What someone may be treated for now, the worst first. */
export function billsOf({ effects, health, points }: Patient): Bill[] {
  const bills: Bill[] = EFFECT_KINDS.filter((k) => k in effects && !effectOf(k).isGood && !effectOf(k).isThere).map((k) => ({ what: k, coins: feeFor(k) }))
  bills.sort((a, b) => b.coins - a.coins)
  const lost = healthMost({ effects, points }).value - Math.ceil(health)
  if (lost > 0) bills.push({ what: 'wounds', coins: lost * feeOf('fee/health') })
  return bills
}

/** How long one lies on the table for the surgery (`fee/surgery`). */
export const SURGERY_S = 20

/** Treats someone for one thing; whether it was done (they have it, and the coins). */
export function treat(p: Patient & { coins: number }, what: unknown): boolean {
  const bill = billsOf(p).find((b) => b.what === what)
  if (!bill || p.coins < bill.coins) return false
  p.coins -= bill.coins
  if (bill.what === 'wounds') p.health = healthMost(p).value
  else delete p.effects[bill.what]
  return true
}
