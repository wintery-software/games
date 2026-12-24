// The aid station: what its doctors treat, and for how much. What goes away by itself, or with a bandage, they treat too;
// some of it only they can (effectKinds.ts `isMedical`). Most of it takes them a moment; the rest is surgery, which takes
// hours: it is paid for as it begins, nothing breaks it off, and it goes on while the patient is away.

import type { Points } from './attributes'
import { type Fee, FEES, feeOf } from './economy'
import { EFFECT_KINDS, effectOf, type EffectKind, type Effects } from './effectKinds'
import type { Gender } from './gender'
import { numbers } from './numbers'
import { healthMost } from './stats'

export type Treatment = EffectKind | 'wounds'
export type Bill = { what: Treatment; coins: number }

type Patient = { effects: Effects; health: number; points?: Points; xp?: number }
/** What a doctor asks for that. (What they have no fee for, they treat for nothing.) */
const feeFor = (k: EffectKind) => (FEES.includes(`fee/${k}` as Fee) ? feeOf(`fee/${k}` as Fee) : 0)

/** What someone may be treated for now, the worst first. */
export function billsOf({ effects, health, points, xp = 0 }: Patient): Bill[] {
  const bills: Bill[] = EFFECT_KINDS.filter((k) => k in effects && !effectOf(k).isGood && !effectOf(k).isThere).map((k) => ({ what: k, coins: feeFor(k) }))
  bills.sort((a, b) => b.coins - a.coins)
  const lost = healthMost({ effects, points, xp }).value - Math.ceil(health)
  if (lost > 0) bills.push({ what: 'wounds', coins: lost * feeOf('fee/health') })
  return bills
}

/** What is surgery, by what it is for, a gender being the one it gives. */
export const SURGERIES = ['fracture', 'trauma', 'hemorrhage', 'nerveDamage', 'female', 'male'] as const satisfies readonly (EffectKind | Gender)[]
export type Surgery = (typeof SURGERIES)[number]
export const isSurgery = (what: unknown): what is Surgery => SURGERIES.includes(what as Surgery)
const HOURS = [0.5, 24] as const
/** How long anything but surgery takes (s); how long each hour of surgery is waited for (min); and how many of them each takes in a hospital. */
export const TREATMENT = numbers('treatment', { treatS: [1, 60], hourMin: [0.1, 60], fracture: HOURS, trauma: HOURS, hemorrhage: HOURS, nerveDamage: HOURS, female: HOURS, male: HOURS })
export const hoursOf = (what: Surgery) => TREATMENT[what]
/** How long it is waited for (min). */
export const waitFor = (what: Surgery) => hoursOf(what) * TREATMENT.hourMin
const isGiven = (what: Surgery): what is Gender => what === 'female' || what === 'male'
/** What someone is under the knife for, and from when until when, whether they are here or not (the earth's ms). */
export type Operation = { what: Surgery; from: number; until: number }

type Payer = Patient & { coins: number; gender?: Gender; surgery?: Operation | null }
/** Begins it, paid for; how many coins that was, or null: they have not so many, or no need of it. */
export function beginSurgery(p: Payer, what: Surgery, now: number): number | null {
  const coins = isGiven(what) ? (p.gender === what ? undefined : feeOf('fee/surgery')) : billsOf(p).find((b) => b.what === what)?.coins
  if (coins === undefined || p.coins < coins) return null
  p.coins -= coins
  p.surgery = { what, from: now, until: now + waitFor(what) * 60_000 }
  return coins
}
/** It is over, and they are as it was to make them. */
export function endSurgery(p: Payer) {
  const { what } = p.surgery!
  p.surgery = null
  if (isGiven(what)) p.gender = what
  else delete p.effects[what]
}

/** Treats someone for one thing; whether it was done (they have it, and the coins). */
export function treat(p: Payer, what: unknown): boolean {
  const bill = billsOf(p).find((b) => b.what === what)
  if (!bill || isSurgery(bill.what) || p.coins < bill.coins) return false
  p.coins -= bill.coins
  if (bill.what === 'wounds') p.health = healthMost({ ...p, xp: p.xp ?? 0 }).value
  else delete p.effects[bill.what]
  return true
}
