// What there is to do with the things in the rooms (rooms.ts: a fixture's `does`), and with the doors in and out of them, as the page offers it at the thing
// itself: with one thing to do it is done at once, several are picked from (components/WeatRoom.tsx, ThingMenu). What
// each of them then does is the thing's act on the server (roomActs.ts).

import type { Key, Said } from '../i18n/keys'
import { type Fee, feeOf } from './economy'
import type { Pack } from './gear'
import { type Gender, otherGender } from './gender'
import { isKeptIn, type StoreKind } from './home'
import { waitFor } from './medical'
import { FARS_M } from './range'
import type { Fixture, RoomPlan } from './rooms'
import type { Working } from './work'

/** `name`, `values`: what it is called. `ask`: what is asked of the thing's act; nothing: what it does by itself. `isOff`: there is nothing to do it with now. `price`: what it costs. `waitMin`: how long they wait for it, with no way out of it. */
export type Doing = { name: Key; values?: Said[1]; ask?: Record<string, unknown>; isOff?: boolean; price?: number; waitMin?: number }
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
  haul: [{ name: 'weat.do.haul' }],
  stow: [{ name: 'weat.do.stow' }],
  search: [{ name: 'weat.do.search' }],
  treat: [{ name: 'weat.do.treat' }],
  surgery: [{ name: 'weat.do.surgery', price: 'fee/surgery' }],
  drive: [{ name: 'weat.do.drive' }],
  ride: [{ name: 'weat.do.ride' }],
  lane: [{ name: 'weat.do.newPaper' }, ...FARS_M.map((far) => ({ name: 'weat.unit.metres' as const, values: { n: far }, ask: { far } }))],
}
/** Where someone gives out errands and work, after what else there is to do: their panel (components/WeatTasks.tsx). */
const TALK: Doing = { name: 'weat.do.talk', ask: { talks: true } }
const PUT_BACK: readonly Doing[] = [{ name: 'weat.do.putBack' }]
/** (A shop's changing room keeps nothing.) */
const CHANGE: readonly Doing[] = [{ name: 'weat.do.change' }]
const EMPTIED: readonly Doing[] = [{ name: 'weat.do.emptied', isOff: true }]

/** What of what a player has tells what they may do. */
type Has = { pack: Pack; coins: number; gender?: Gender | null } & Pick<Working, 'isLoaded'>
/** `plan`: the room the thing is in; none: out on the land, where the doors are. `own`: what the player has with them. `isShut`: nothing is to be had of it now: a box found empty, a shop that is shut. */
export function doingsOf({ does, giver }: Pick<Fixture, 'does' | 'giver'>, plan?: RoomPlan, own?: Has, isShut = false): readonly Doing[] {
  if (does === 'search' && isShut) return EMPTIED
  if (does === 'dress' && !plan?.isPrivate) return CHANGE
  if (does === 'haul' && own?.isLoaded) return PUT_BACK
  const doings = [...((does && DOINGS[does]) || []).map(({ price, ...doing }): Doing => (price ? { ...doing, price: feeOf(price) } : doing)), ...(giver ? [TALK] : [])]
  if (does === 'surgery' && own?.gender) doings[0].waitMin = waitFor(otherGender(own.gender))
  const isOff = ({ price, ask }: Doing) => isShut || (!!own && (own.coins < (price ?? 0) || (!!ask?.putAll && !own.pack.some((s) => s && isKeptIn(does as StoreKind, s.kind)))))
  return doings.map((doing) => (isOff(doing) ? { ...doing, isOff: true } : doing))
}
/** What of it a thing's name tells beside it, and F does: what can be done now; there being nothing, the first of it, which cannot. */
export function offeredOf(doings: readonly Doing[]): readonly Doing[] {
  const can = doings.filter((d) => !d.isOff)
  return can.length ? can : doings.slice(0, 1)
}
