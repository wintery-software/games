// What an admin changes of a player (worker/weatUsers.ts), there or not: things and coins given or taken back, and where
// they are. All of a change is made, or none of it.

import { WEAR_PLACES, type WearPlace, type Worn } from './clothes'
import { giverAt, GIVER_IDS } from './errands'
import { isGear, PACK_SLOTS, type GearKind, type Pack } from './gear'
import { type Gift, giftsOf, giveTo } from './gifts'
import { type HomeKept, STORES, type StoreKind } from './home'
import { isQuality, type Quality } from './quality'
import { isSteady, zoneAt } from './zones'

export type Where = 'pack' | 'worn' | StoreKind
/** `take`: so many out of that place, if it is still that which is there. `move`: before the door of one of SAFE_PLACES; null: the nearest place they can walk away from. */
export type Change =
  | { do: 'give'; gifts: Gift[] }
  | { do: 'take'; from: Where; slot: number | WearPlace; kind: GearKind; q: Quality; n: number }
  | { do: 'coins'; n: number }
  | { do: 'move'; to: string | null }
/** Why it was not made (RESULTS, src/shared/adminLog.ts). */
export type Result = 'ok' | 'room' | 'down' | 'stranger' | 'gone' | 'coins' | 'away'

export const COINS_MOST = 1_000_000
/** Where no robots grow strong, and someone is always there. */
export const SAFE_PLACES = GIVER_IDS.filter((id) => {
  const zone = zoneAt(giverAt(id).x, giverAt(id).z)
  return !!zone && isSteady(zone)
})

/** What is asked for, or null if it is none. */
export function changeOf(v: unknown): Change | null {
  const { do: what, gifts, from, slot, kind, q = 0, n, to } = (v ?? {}) as Record<string, unknown>
  const isMany = Number.isSafeInteger(n) && n !== 0 && Math.abs(n as number) <= COINS_MOST
  if (what === 'give') {
    const all = giftsOf(gifts)
    return all && { do: what, gifts: all }
  }
  if (what === 'coins') return isMany ? { do: what, n: n as number } : null
  if (what === 'move') return to === null || SAFE_PLACES.includes(to as string) ? { do: what, to: to as string | null } : null
  if (what !== 'take' || !isMany || (n as number) < 0 || !isGear(kind) || !isQuality(q)) return null
  const places = from === 'worn' ? WEAR_PLACES.length : from === 'pack' ? PACK_SLOTS : Object.hasOwn(STORES, String(from)) ? STORES[from as StoreKind] : 0
  const isThere = from === 'worn' ? WEAR_PLACES.includes(slot as WearPlace) : Number.isInteger(slot) && (slot as number) >= 0 && (slot as number) < places
  return isThere ? { do: what, from: from as Where, slot: slot as number, kind, q, n: n as number } : null
}

type Owner = { pack: Pack; worn?: Worn; store?: HomeKept; coins?: number }
/** Changes what they have. */
export function changeHeld(p: Owner & Parameters<typeof giveTo>[0], change: Exclude<Change, { do: 'move' }>, now: number): Result {
  if (change.do === 'give') return giveTo(p, change.gifts, now) ? 'ok' : 'room'
  if (change.do === 'coins') {
    const coins = (p.coins ?? 0) + change.n
    if (coins < 0) return 'coins'
    p.coins = coins
    return 'ok'
  }
  const { from, slot, kind, q, n } = change
  if (from === 'worn') {
    if (p.worn?.[slot as WearPlace] !== kind) return 'gone'
    const { [slot as WearPlace]: _, ...worn } = p.worn
    p.worn = worn
    return 'ok'
  }
  const places = from === 'pack' ? p.pack : p.store?.[from]
  const s = places?.[slot as number]
  if (!places || s?.kind !== kind || (s.q ?? 0) !== q || s.n < n) return 'gone'
  places[slot as number] = n < s.n ? { ...s, n: s.n - n } : null
  return 'ok'
}
