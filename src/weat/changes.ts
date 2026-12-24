// What an admin changes of a player (worker/weatUsers.ts), or a script (worker/weatGifts.ts), there or not: things and coins
// given or taken back, and where they are. All of a change is made, or none of it.

import { ATTRIBUTE_KINDS, levelOf, type Points } from './attributes'
import { WEAR_PLACES, type WearPlace, type Worn } from './clothes'
import { giverAt, GIVER_IDS } from './errands'
import { isGear, PACK_SLOTS, type GearKind, type Pack } from './gear'
import { type Gift, giftsOf, giveTo } from './gifts'
import { type HomeKept, STORES, type StoreKind } from './home'
import { isQuality, type Quality } from './quality'
import { isSteady, zoneAt } from './zones'

export type Where = 'pack' | 'worn' | StoreKind
/** `take`: so many out of that place, if it is still that which is there. `move`: before the door of one of SAFE_PLACES; null: the nearest place they can walk away from. `full`: everything of theirs at its most (whole.ts): a script's alone, never an admin's. */
export type Change =
  | { do: 'give'; gifts: Gift[] }
  | { do: 'take'; from: Where; slot: number | WearPlace; kind: GearKind; q: Quality; n: number }
  | { do: 'coins'; n: number }
  | { do: 'move'; to: string | null }
  | { do: 'full' }
/** Why it was not made (RESULTS, src/shared/audit.ts). */
export type Result = 'ok' | 'room' | 'down' | 'stranger' | 'gone' | 'coins' | 'away'

/** What names one change, asked for again until it is known to be made. */
export const isRun = (run: unknown): run is string => typeof run === 'string' && /^[\w:.-]{1,80}$/.test(run)

export const COINS_MOST = 1_000_000
/** Where no robots grow strong, and someone is always there. */
export const SAFE_PLACES = GIVER_IDS.filter((id) => {
  const zone = zoneAt(giverAt(id).x, giverAt(id).z)
  return !!zone && isSteady(zone)
})

/** What an admin asks for, or null if it is none. */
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
export function changeHeld(p: Owner & Parameters<typeof giveTo>[0], change: Exclude<Change, { do: 'move' | 'full' }>, now: number): Result {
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

/** What a change is of, as the audit log has it (worker/audit.ts): how many coins, how many of each thing in each place (`pack/beans`, `worn/vest`; `@2`: of that quality), where they are, and how far they have come. */
export function heldOf({ coins = 0, pack, worn = {}, store, inRoom, x, z, xp = 0, points, bench = 1, codex = [] }: Owner & { inRoom?: { place: string } | null; x: number; z: number; xp?: number; points?: Points; bench?: number; codex?: readonly unknown[] }): Record<string, string | number> {
  const held: Record<string, string | number> = { coins, position: inRoom?.place ?? `${Math.round(x)}, ${Math.round(z)}`, level: levelOf(xp).level, bench, codex: codex.length }
  for (const k of ATTRIBUTE_KINDS) held[`attribute/${k}`] = points?.[k] ?? 0
  const has = (where: Where, kind: GearKind, n: number, q: Quality = 0) => {
    const key = `${where}/${kind}${q ? `@${q}` : ''}`
    held[key] = ((held[key] as number | undefined) ?? 0) + n
  }
  for (const [where, places] of Object.entries({ pack, ...store }) as [Where, Pack][]) for (const s of places) if (s) has(where, s.kind, s.n, s.q)
  for (const kind of Object.values(worn)) if (kind) has('worn', kind, 1)
  return held
}
