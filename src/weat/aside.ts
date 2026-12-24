// The camera moved aside, to look at another part of what the player is in than where they stand.

import { isLand, PART_STEP } from './grid'
import { originOf, type RoomPlan } from './rooms'

type Spot = { x: number; z: number }

/** No farther than this from the player (units), but along a gun (farLook.ts). */
const ASIDE_MAX = 90

/** How far aside the camera goes that is moved to `aside` from `from`: not over the edge of the land, nor, in a room (they lie past that edge), out of the room. */
export function keptAside(aside: Spot, from: Spot, room: { plan: RoomPlan; slot: number } | null, most = ASIDE_MAX): Spot {
  const k = Math.min(1, most / (Math.hypot(aside.x, aside.z) || 1))
  const to = { x: from.x + aside.x * k, z: from.z + aside.z * k }
  if (!room) {
    const x = landTo(from.x, to.x, (x) => isLand(x, from.z))
    return { x: x - from.x, z: landTo(from.z, to.z, (z) => isLand(x === from.x ? x : x - Math.sign(x - from.x) * 1e-6, z)) - from.z }
  }
  const low = originOf(room.slot)
  const size = { x: room.plan.w, z: room.plan.d }
  const keep = (axis: 'x' | 'z') => Math.max(low[axis], Math.min(low[axis] + size[axis], to[axis])) - from[axis]
  return { x: keep('x'), z: keep('z') }
}
/** `to`, or the edge between two parts of the land on the way there from `from` with no land past it. */
function landTo(from: number, to: number, isThere: (at: number) => boolean) {
  const way = Math.sign(to - from)
  for (let edge = (way > 0 ? Math.floor(from / PART_STEP) + 1 : Math.ceil(from / PART_STEP) - 1) * PART_STEP; way && (to - edge) * way > 0; edge += way * PART_STEP) if (!isThere(edge + way * 0.5)) return edge
  return to
}
