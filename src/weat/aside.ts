// The camera moved aside, to look at another part of what the player is in than where they stand.

import { SIZE } from './grid'
import { originOf, type RoomPlan } from './rooms'

type Spot = { x: number; z: number }

/** No farther than this from the player (units). */
const ASIDE_MAX = 90

/** How far aside the camera goes that is moved to `aside` from `from`: not over the edge of the land, nor, in a room (they lie past that edge), out of the room. */
export function keptAside(aside: Spot, from: Spot, room: { plan: RoomPlan; slot: number } | null): Spot {
  const k = Math.min(1, ASIDE_MAX / (Math.hypot(aside.x, aside.z) || 1))
  const low = room ? originOf(room.slot) : { x: 0, z: 0 }
  const size = room ? { x: room.plan.w, z: room.plan.d } : { x: SIZE, z: SIZE }
  const keep = (axis: 'x' | 'z') => Math.max(low[axis], Math.min(low[axis] + size[axis], from[axis] + aside[axis] * k)) - from[axis]
  return { x: keep('x'), z: keep('z') }
}
