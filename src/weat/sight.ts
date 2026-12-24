// What stops a look or a shot in a room (rooms.ts): its walls and what is tall there. What `isLow` it goes over, though
// no one walks through it; and through a door that swings, as soon as that is some way open (swing.ts).

import type { Grid } from './grid'
import { cellOf } from './kinds'
import { FLOOR_Y, originOf, partsOf, type RoomPlan } from './rooms'

/** What a look goes through: its cells, and, out on the land, what stands there as it is drawn (shot.ts). */
export type Sight = Pick<Grid, 'get'> & Partial<Pick<Grid, 'metIn' | 'wallBefore' | 'carsNear' | 'planesNear'>>

/** A low thing is no higher than this (cells, from the floor). */
const LOW_H = 1
/** A door open so far is no wall to it. */
const OPEN_FROM = 0.15
const SOLID = cellOf('stone')

/** By the cells of a room: what is low, and which door is in it. */
const cellsOf = new WeakMap<RoomPlan, { low: Set<number>; doors: Map<number, string> }>()
const cellIn = (plan: RoomPlan, x: number, z: number) => z * plan.w + x
function lookAt(plan: RoomPlan) {
  let at = cellsOf.get(plan)
  if (at) return at
  at = { low: new Set(), doors: new Map() }
  for (const f of plan.fixtures.flatMap(partsOf)) if (f.isLow) for (let x = f.x; x < f.x + f.w; x++) for (let z = f.z; z < f.z + f.d; z++) at.low.add(cellIn(plan, x, z))
  for (const s of plan.swings ?? []) for (let x = s.x; x < s.x + s.w; x++) for (let z = s.z; z < s.z + s.d; z++) at.doors.set(cellIn(plan, x, z), s.id)
  cellsOf.set(plan, at)
  return at
}

/** `open`: how far each of its doors is, 0 to 1, by its id. */
export function sightIn(grid: Sight, plan: RoomPlan, slot: number, open: ReadonlyMap<string, number> = new Map()): Sight {
  const { x: ox, z: oz } = originOf(slot)
  const { low, doors } = lookAt(plan)
  return {
    get(x, y, z) {
      const [rx, rz] = [x - ox, z - oz]
      if (rx < 0 || rz < 0 || rx >= plan.w || rz >= plan.d) return grid.get(x, y, z)
      const cell = cellIn(plan, rx, rz)
      if (y >= FLOOR_Y + LOW_H && low.has(cell)) return 0
      const door = doors.get(cell)
      return door !== undefined && (open.get(door) ?? 0) < OPEN_FROM ? SOLID : grid.get(x, y, z)
    },
  }
}
