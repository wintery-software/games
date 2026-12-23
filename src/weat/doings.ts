// What there is to do with the things in the rooms (rooms.ts: a fixture's `does`), as the page offers it at the thing
// itself: with one thing to do it is done at once, several are picked from (components/WeatRoom.tsx, ThingMenu). What
// each of them then does is the thing's act on the server (roomActs.ts).

import type { Fixture, RoomPlan } from './rooms'

/** `ask`: what is asked of the thing's act; nothing: what it does by itself. */
export type Doing = { name: string; ask?: Record<string, unknown> }

/** By a fixture's `does`, the first what it is there for. */
const DOINGS: Record<string, readonly Doing[]> = {
  cupboard: [{ name: '打开' }, { name: '存入全部食物', ask: { putAll: true } }],
  fridge: [{ name: '打开' }, { name: '存入全部食物', ask: { putAll: true } }],
  dress: [{ name: '打开' }, { name: '存入全部衣物', ask: { putAll: true } }],
  cook: [{ name: '烹饪' }],
  sleep: [{ name: '睡觉' }],
  // (Only to be seen: the page does it by itself, bathing.ts.)
  bathe: [{ name: '洗澡' }],
  shop: [{ name: '购物' }],
  search: [{ name: '搜索' }],
  treat: [{ name: '治疗' }],
  drive: [{ name: '驾驶' }],
}
/** (A shop's changing room keeps nothing.) */
const CHANGE: readonly Doing[] = [{ name: '更衣' }]

/** `plan`: the room it is in; null: it is outdoors. */
export const doingsOf = ({ does }: Fixture, plan: RoomPlan | null): readonly Doing[] => (does === 'dress' && plan && !plan.isPrivate ? CHANGE : ((does && DOINGS[does]) || []))
