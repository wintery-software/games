// The small map of a room, while the player is in one: how much of it is seen, and from where. It is drawn from the room's
// own plan (rooms.ts; components/useWeatMap.ts draws it), so a room laid out anew has its map anew.

import { FACES } from './doors'
import { exitOf, originOf, type RoomPlan } from './rooms'

/** The most and the least that is seen, from the middle to the rim (m); and how much of that a room wholly in sight takes up. */
const SEEN_MOST_R = 13
const SEEN_LEAST_R = 7
const FILLED = 0.86
/** In a room larger than that the player is no farther from the middle, along either side of the room (of what is seen). */
const OFF_MIDDLE = 0.6
/** The way out is told so far out from the wall (m): beside the opening, not on it. */
const EXIT_OUT = 1.2

/** What of a room is seen by one at (x, z), on a round map of `radius` px: its middle, and px to a metre. All of a small room; of a large one what is round them, as little beside the room as may be. */
export function viewOfRoom(plan: RoomPlan, slot: number, at: { x: number; z: number }, radius: number) {
  const seen = Math.max(SEEN_LEAST_R, Math.min(SEEN_MOST_R, Math.hypot(plan.w, plan.d) / 2 / FILLED))
  const isWhole = Math.hypot(plan.w, plan.d) / 2 <= seen * FILLED
  const o = originOf(slot)
  const middle = (corner: number, length: number, v: number) => {
    const slack = isWhole ? 0 : Math.max(0, length / 2 - seen * OFF_MIDDLE)
    return corner + length / 2 + Math.max(-slack, Math.min(slack, v - corner - length / 2))
  }
  return { x: middle(o.x, plan.w, at.x), z: middle(o.z, plan.d, at.z), scale: radius / seen }
}

/** Where the way out of a room is told, on the land's coordinates as all of the room is. */
export function exitOn(plan: RoomPlan, slot: number) {
  const o = originOf(slot)
  const { x, z, w, d } = exitOf(plan)
  const [nx, nz] = FACES[plan.door.side]
  return { x: o.x + x + w / 2 + nx * EXIT_OUT, z: o.z + z + d / 2 + nz * EXIT_OUT }
}
