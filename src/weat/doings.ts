// What there is to do with the things in the rooms (rooms.ts: a fixture's `does`), and with the doors in and out of them, as the page offers it at the thing
// itself: with one thing to do it is done at once, several are picked from (components/WeatRoom.tsx, ThingMenu). What
// each of them then does is the thing's act on the server (roomActs.ts).

import { doneOf, errandName, type Errand, type ErrandsTaken, isDue, nextRoundAt, openOffers, roundOf } from './errands'
import type { Pack } from './gear'
import { isKeptIn, type StoreKind } from './home'
import { SURGERY_COINS } from './medical'
import { FARS_M } from './range'
import type { Fixture, RoomPlan } from './rooms'
import { CRATES_MOST, isWorkLeft, movedNow, PAY_CRATE, type Work } from './work'

/** `ask`: what is asked of the thing's act; nothing: what it does by itself. `isOff`: there is nothing to do it with now. `coins`: what it brings in. `price`: what it costs. */
export type Doing = { name: string; ask?: Record<string, unknown>; isOff?: boolean; coins?: number; price?: number }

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
  // (What there is on it is each player's own: `errandDoings`.)
  errand: [{ name: '查看' }],
  // (And these are as much of it as they have done: `workDoings`.)
  haul: [{ name: '搬起' }],
  stow: [{ name: '放置' }],
  search: [{ name: '搜索' }],
  treat: [{ name: '治疗' }],
  surgery: [{ name: '性别重置手术', price: SURGERY_COINS }],
  drive: [{ name: '驾驶' }],
  lane: [{ name: '更换靶纸' }, ...FARS_M.map((far) => ({ name: `${far} 米`, ask: { far } }))],
}
/** (A shop's changing room keeps nothing.) */
const CHANGE: readonly Doing[] = [{ name: '更衣' }]

/** `plan`: the room the thing is in; none: out on the land, where the doors are. `pack` and `coins`: what the player has with them. */
export function doingsOf({ does }: Fixture, plan?: RoomPlan, pack?: Pack, coins = Infinity): readonly Doing[] {
  if (does === 'dress' && !plan?.isPrivate) return CHANGE
  const doings = (does && DOINGS[does]) || []
  if (!pack) return doings
  return doings.map((doing) => (coins < (doing.price ?? 0) || (doing.ask?.putAll && !pack.some((s) => s && isKeptIn(does as StoreKind, s.kind))) ? { ...doing, isOff: true } : doing))
}

const MINUTE_MS = 60_000
const renewed = (now: number): Doing => ({ name: `${Math.ceil((nextRoundAt(now) - now) / MINUTE_MS)} 分钟后更新`, isOff: true })
/** At a board of errands (errands.ts), by its place's id: those to be taken, or what may be done about the one `player` is on. */
export function errandDoings(board: string, player: string, { errand, errandsTaken, pack }: { errand: Errand | null; errandsTaken?: ErrandsTaken; pack: Pack }, now: number): readonly Doing[] {
  if (errand) {
    const first = isDue(errand, board, pack, now)
      ? { name: '交付', ask: { isDone: true }, coins: errand.pay }
      : { name: `${errandName(errand)}${errand.n > 1 ? ` · ${doneOf(errand, pack, now)} / ${errand.n}` : ''}`, isOff: true, coins: errand.pay }
    return [first, { name: '放弃', ask: { quits: true } }]
  }
  const offers = openOffers(board, player, errandsTaken, roundOf(now))
  if (offers.length) return offers.map((o) => ({ name: errandName(o), ask: { take: o.id }, coins: o.pay }))
  return [renewed(now)]
}
/** At the crates to be moved (work.ts), and where they are wanted. */
export function workDoings(does: 'haul' | 'stow', { work, isLoaded }: { work?: Work; isLoaded: boolean }, now: number): readonly Doing[] {
  if (does === 'haul' && isLoaded) return [{ name: '放回' }]
  if (!isLoaded && !isWorkLeft(work, now)) return [renewed(now)]
  if (does === 'haul') return [{ name: `搬起 · ${movedNow(work, now)} / ${CRATES_MOST}`, coins: PAY_CRATE }]
  return [{ name: '放置', coins: PAY_CRATE, isOff: !isLoaded }]
}
