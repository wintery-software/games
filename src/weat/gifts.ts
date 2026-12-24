// Things given to a player with no one there to hand them over (worker/weatGifts.ts): all of them, or none.

import { addTo, gearIn, isGear, isGraded, newStack, stackOf, type GearKind, type Pack } from './gear'
import { newStore, type HomeKept } from './home'
import { isQuality, type Quality } from './quality'
import { loadMost, loadOf } from './stats'

/** So many of a thing, and how good. */
export type Gift = { kind: GearKind; n: number; q?: Quality }
const GIFTS_MOST = 40
const N_MOST = 1000

const giftOf = (v: unknown): Gift | null => {
  const { kind, n, q = 0 } = (v ?? {}) as Record<string, unknown>
  if (!isGear(kind) || !Number.isInteger(n) || (n as number) < 1 || (n as number) > N_MOST || !isQuality(q) || (q && !isGraded(kind))) return null
  return { kind, n: n as number, ...(q && { q }) }
}
/** What is asked for, or null if it is no list of gifts. */
export function giftsOf(v: unknown): Gift[] | null {
  if (!Array.isArray(v) || !v.length || v.length > GIFTS_MOST) return null
  const gifts = v.map(giftOf)
  return gifts.every((g) => g !== null) ? gifts : null
}
/** In words. */
export const giftsTold = (gifts: readonly Gift[]) => gifts.map((g) => `${gearIn(g).name} × ${g.n}`).join('、')

/** Puts them all in, whatever else is known of the player: each into the pack while what is carried stays light, else into the cupboard at home, else into the pack all the same. A gun comes full. False, and nothing given: there is no room for all. */
export function giveTo(p: Partial<Parameters<typeof loadMost>[0]> & { pack: Pack; store?: HomeKept }, gifts: readonly Gift[], now: number): boolean {
  const store = p.store ?? newStore()
  const most = loadMost({ ...p, worn: p.worn ?? {}, effects: p.effects ?? {} }).value
  let { pack } = p
  let { cupboard } = store
  for (const { kind, n, q } of gifts)
    for (let left = n; left > 0; ) {
      const stack = newStack(kind, now, Math.min(left, stackOf(kind)), q)
      const gear = gearIn(stack)
      if (gear.is === 'gun') stack.loaded = gear.holds
      left -= stack.n
      const [inPack, inCupboard] = [structuredClone(pack), structuredClone(cupboard)]
      const goesIn = addTo(inPack, stack, now) === 0
      if (goesIn && loadOf({ pack: inPack }) <= most) pack = inPack
      else if (addTo(inCupboard, stack, now, true) === 0) cupboard = inCupboard
      else if (goesIn) pack = inPack
      else return false
    }
  p.pack = pack
  p.store = { ...store, cupboard }
  return true
}
