// What a shop has traded, day by day, kept with its room (indoors.ts) beside its stock: for its page among the shops
// (components/WeatAdminShops.tsx). Only what players bought there and sold to it.

import type { GearKind } from './gear'
import type { Stock } from './shops'
import { dateAt } from './sun'

/** `earned` and `paid`: coins, by what players bought and by what was bought of them; and how many of each thing. */
export type Day = { earned: number; paid: number; sold: Partial<Record<GearKind, number>>; bought: Partial<Record<GearKind, number>> }
/** By the date there. */
export type Books = Record<string, Day>
export const BOOKS_KEPT_DAYS = 30

export const noTrade = (): Day => ({ earned: 0, paid: 0, sold: {}, bought: {} })

/** One trade written down (`coins`: over 0 they paid it, under 0 it paid them); the oldest days go. */
export function booked(books: Books | undefined, now: number, kind: GearKind, n: number, coins: number): Books {
  const date = dateAt(now)
  const day = structuredClone(books?.[date]) ?? noTrade()
  const things = coins < 0 ? day.bought : day.sold
  things[kind] = (things[kind] ?? 0) + n
  if (coins < 0) day.paid -= coins
  else day.earned += coins
  const all = { ...books, [date]: day }
  const kept = Object.keys(all).sort().slice(-BOOKS_KEPT_DAYS)
  return Object.fromEntries(kept.map((d) => [d, all[d]]))
}

/** A shop as it is now, for an admin: what it has, what it has traded, and how many players are in it. */
export type ShopNow = { id: string; stock: Stock; books: Books; within: number }
