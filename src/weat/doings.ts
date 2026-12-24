// What there is to do with the things in the rooms (rooms.ts: a fixture's `does`), and with the doors in and out of them, as the page offers it at the thing
// itself: with one thing to do it is done at once, several are picked from (components/WeatRoom.tsx, ThingMenu). What
// each of them then does is the thing's act on the server (roomActs.ts).

import type { Pack } from './gear'
import { isKeptIn, type StoreKind } from './home'
import { SURGERY_COINS } from './medical'
import type { Fixture, RoomPlan } from './rooms'

/** `ask`: what is asked of the thing's act; nothing: what it does by itself. `isOff`: there is nothing to do it with now. `coins`: what it costs: never done at once, its price is seen first. */
export type Doing = { name: string; ask?: Record<string, unknown>; isOff?: boolean; coins?: number }

/** By a fixture's `does`, the first what it is there for. */
const DOINGS: Record<string, readonly Doing[]> = {
  enter: [{ name: '进入' }],
  leave: [{ name: '离开' }],
  cupboard: [{ name: '打开' }, { name: '存入全部食物', ask: { putAll: true } }],
  fridge: [{ name: '打开' }, { name: '存入全部食物', ask: { putAll: true } }],
  dress: [{ name: '打开' }, { name: '存入全部衣物', ask: { putAll: true } }],
  cook: [{ name: '烹饪' }],
  forge: [{ name: '强化' }],
  sleep: [{ name: '睡觉' }],
  sit: [{ name: '坐下' }],
  // (Only to be seen: the page does it by itself, bathing.ts.)
  bathe: [{ name: '洗澡' }],
  shop: [{ name: '购物' }],
  search: [{ name: '搜索' }],
  treat: [{ name: '治疗' }],
  surgery: [{ name: '性别重置手术', coins: SURGERY_COINS }],
  drive: [{ name: '驾驶' }],
}
/** (A shop's changing room keeps nothing.) */
const CHANGE: readonly Doing[] = [{ name: '更衣' }]

/** `plan`: the room the thing is in; none: out on the land, where the doors are. `pack` and `coins`: what the player has with them. */
export function doingsOf({ does }: Fixture, plan?: RoomPlan, pack?: Pack, coins = Infinity): readonly Doing[] {
  if (does === 'dress' && !plan?.isPrivate) return CHANGE
  const doings = (does && DOINGS[does]) || []
  if (!pack) return doings
  return doings.map((doing) => (coins < (doing.coins ?? 0) || (doing.ask?.putAll && !pack.some((s) => s && isKeptIn(does as StoreKind, s.kind))) ? { ...doing, isOff: true } : doing))
}
