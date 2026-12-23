// What there is to do with the things in the rooms (rooms.ts: a fixture's `does`), and with the doors in and out of them, as the page offers it at the thing
// itself: with one thing to do it is done at once, several are picked from (components/WeatRoom.tsx, ThingMenu). What
// each of them then does is the thing's act on the server (roomActs.ts).

import type { Key } from '../i18n/keys'
import type { Pack } from './gear'
import { isKeptIn, type StoreKind } from './home'
import type { Fixture, RoomPlan } from './rooms'

/** `ask`: what is asked of the thing's act; nothing: what it does by itself. `isOff`: there is nothing to do it with now. */
export type Doing = { name: Key; ask?: Record<string, unknown>; isOff?: boolean }

/** By a fixture's `does`, the first what it is there for. */
const DOINGS: Record<string, readonly Doing[]> = {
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
  search: [{ name: 'weat.do.search' }],
  treat: [{ name: 'weat.do.treat' }],
  drive: [{ name: 'weat.do.drive' }],
}
/** (A shop's changing room keeps nothing.) */
const CHANGE: readonly Doing[] = [{ name: 'weat.do.change' }]

/** `plan`: the room the thing is in; none: out on the land, where the doors are. `pack`: what the player has with them. */
export function doingsOf({ does }: Fixture, plan?: RoomPlan, pack?: Pack): readonly Doing[] {
  if (does === 'dress' && !plan?.isPrivate) return CHANGE
  const doings = (does && DOINGS[does]) || []
  if (!pack) return doings
  return doings.map((doing) => (doing.ask?.putAll && !pack.some((s) => s && isKeptIn(does as StoreKind, s.kind)) ? { ...doing, isOff: true } : doing))
}
