// What there is to do with the things in the rooms (rooms.ts: a fixture's `does`), and with the doors in and out of them, as the page offers it at the thing
// itself: with one thing to do it is done at once, several are picked from (components/WeatRoom.tsx, ThingMenu). What
// each of them then does is the thing's act on the server (roomActs.ts).

import type { Key, Said } from '../i18n/keys'
import { type Fee, feeOf } from './economy'
import { doneOf, errandSaid, type Errand, type ErrandsTaken, isDue, nextRoundAt, type Offer, openOffers, roundOf } from './errands'
import type { Pack } from './gear'
import { isKeptIn, type StoreKind } from './home'
import { FARS_M } from './range'
import type { Fixture, RoomPlan } from './rooms'
import { cratePay, CRATES_MOST, isWorkLeft, movedNow, type Work } from './work'

/** `name`, `values`: what it is called. `ask`: what is asked of the thing's act; nothing: what it does by itself. `isOff`: there is nothing to do it with now. `coins`: what it brings in. `price`: what it costs. */
export type Doing = { name: Key; values?: Said[1]; ask?: Record<string, unknown>; isOff?: boolean; coins?: number; price?: number }
type Listed = Omit<Doing, 'price'> & { price?: Fee }

/** By a fixture's `does`, the first what it is there for. */
const DOINGS: Record<string, readonly Listed[]> = {
  enter: [{ name: 'weat.do.enter' }],
  leave: [{ name: 'weat.do.leave' }],
  cupboard: [{ name: 'weat.do.open' }, { name: 'weat.do.putFood', ask: { putAll: true } }],
  fridge: [{ name: 'weat.do.open' }, { name: 'weat.do.putFood', ask: { putAll: true } }],
  dress: [{ name: 'weat.do.open' }, { name: 'weat.do.putClothes', ask: { putAll: true } }],
  cook: [{ name: 'weat.do.cook' }],
  forge: [{ name: 'weat.do.forge' }],
  sleep: [{ name: 'weat.do.sleep' }],
  sit: [{ name: 'weat.do.sit' }],
  // (Only to be seen: the page does it by itself, bathing.ts.)
  bathe: [{ name: 'weat.do.bathe' }],
  shop: [{ name: 'weat.do.shop' }],
  // (What there is on it is each player's own: `errandDoings`.)
  errand: [{ name: 'weat.do.view' }],
  // (And these are as much of it as they have done: `workDoings`.)
  haul: [{ name: 'weat.do.haul' }],
  stow: [{ name: 'weat.do.stow' }],
  search: [{ name: 'weat.do.search' }],
  treat: [{ name: 'weat.do.treat' }],
  surgery: [{ name: 'weat.do.surgery', price: 'fee/surgery' }],
  drive: [{ name: 'weat.do.drive' }],
  lane: [{ name: 'weat.do.newPaper' }, ...FARS_M.map((far) => ({ name: 'weat.unit.metres' as const, values: { n: far }, ask: { far } }))],
}
/** (A shop's changing room keeps nothing.) */
const CHANGE: readonly Doing[] = [{ name: 'weat.do.change' }]

/** `plan`: the room the thing is in; none: out on the land, where the doors are. `pack` and `coins`: what the player has with them. */
export function doingsOf({ does }: Fixture, plan?: RoomPlan, pack?: Pack, coins = Infinity): readonly Doing[] {
  if (does === 'dress' && !plan?.isPrivate) return CHANGE
  const doings = ((does && DOINGS[does]) || []).map(({ price, ...doing }): Doing => (price ? { ...doing, price: feeOf(price) } : doing))
  if (!pack) return doings
  return doings.map((doing) => (coins < (doing.price ?? 0) || (doing.ask?.putAll && !pack.some((s) => s && isKeptIn(does as StoreKind, s.kind))) ? { ...doing, isOff: true } : doing))
}

const MINUTE_MS = 60_000
const named = (offer: Offer) => {
  const [name, values] = errandSaid(offer)
  return { name, values }
}
const renewed = (now: number): Doing => ({ name: 'weat.errand.renewed', values: { n: Math.ceil((nextRoundAt(now) - now) / MINUTE_MS) }, isOff: true })
/** At a board of errands (errands.ts), by its place's id: those to be taken, or what may be done about the one `player` is on. */
export function errandDoings(board: string, player: string, { errand, errandsTaken, pack }: { errand: Errand | null; errandsTaken?: ErrandsTaken; pack: Pack }, now: number): readonly Doing[] {
  if (errand) {
    const first: Doing = isDue(errand, board, pack, now)
      ? { name: 'weat.errand.handIn', ask: { isDone: true }, coins: errand.pay }
      : { ...(errand.n > 1 ? { name: 'weat.errand.soFar' as const, values: { errand: errandSaid(errand), done: doneOf(errand, pack, now), n: errand.n } } : named(errand)), isOff: true, coins: errand.pay }
    return [first, { name: 'weat.errand.quit', ask: { quits: true } }]
  }
  const offers = openOffers(board, player, errandsTaken, roundOf(now))
  if (offers.length) return offers.map((o) => ({ ...named(o), ask: { take: o.id }, coins: o.pay }))
  return [renewed(now)]
}
/** At the crates to be moved (work.ts), and where they are wanted. */
export function workDoings(does: 'haul' | 'stow', { work, isLoaded }: { work?: Work; isLoaded: boolean }, now: number): readonly Doing[] {
  if (does === 'haul' && isLoaded) return [{ name: 'weat.do.putBack' }]
  if (!isLoaded && !isWorkLeft(work, now)) return [renewed(now)]
  if (does === 'haul') return [{ name: 'weat.errand.soFar', values: { errand: ['weat.do.haul'], done: movedNow(work, now), n: CRATES_MOST }, coins: cratePay() }]
  return [{ name: 'weat.do.stow', coins: cratePay(), isOff: !isLoaded }]
}
