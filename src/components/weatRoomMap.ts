import { SmallMap, SQUARE_PX } from '@/components/weatSmallMap'
import { RIM_T } from '@/weat/compass'
import { headingOnMap, toMap } from '@/weat/map'
import type { RoomNow } from '@/weat/play'
import { exitOn, viewOfRoom } from '@/weat/roomMap'
import { exitOf, originOf } from '@/weat/rooms'

// The small map of the room the player is in: its floor, its walls and what stands in it, out of the plan it is laid out by
// (weat/rooms.ts), with the way out, the zombies in it and the player.

const OUTSIDE = '#171717'
const WALL = '#d4d4d4'
const FLOOR = '#404040'
/** What only stands there, and what there is something to do with. */
const THING = '#6b6b6b'
const USED = '#a3a3a3'
/** How thick the walls round it are drawn (m), and the least a thin one within it is (px). */
const WALL_T = 0.5
const THIN_PX = SQUARE_PX
/** Between one thing and the next (px). */
const GAP_PX = 1
/** The way out's sign, from its middle (px). */
const EXIT_R_PX = 11

/** On a round map of `size` px across, turned so. */
export function drawRoom(g: CanvasRenderingContext2D, { plan, slot, me, zombies }: RoomNow, turn: number, size: number) {
  const view = viewOfRoom(plan, slot, me, size / 2 - RIM_T * SQUARE_PX)
  const o = originOf(slot)
  const at = (x: number, z: number) => toMap((x - view.x) * view.scale, (z - view.z) * view.scale, turn)
  const map = new SmallMap(g, size)
  map.begin()
  g.fillStyle = OUTSIDE
  g.fillRect(-size / 2, -size / 2, size, size)
  g.save()
  g.rotate(turn)
  g.scale(view.scale, view.scale)
  g.translate(o.x - view.x, o.z - view.z)
  const fill = (color: string, { x, z, w, d }: { x: number; z: number; w: number; d: number }, less = 0) => {
    g.fillStyle = color
    g.fillRect(x + less, z + less, w - 2 * less, d - 2 * less)
  }
  fill(WALL, { x: -WALL_T, z: -WALL_T, w: plan.w + 2 * WALL_T, d: plan.d + 2 * WALL_T })
  fill(FLOOR, { x: 0, z: 0, w: plan.w, d: plan.d })
  fill(FLOOR, exitOf(plan))
  for (const f of plan.fixtures) if (!f.isFlat && f.kind !== 'exit') fill(f.does ? USED : THING, f, GAP_PX / 2 / view.scale)
  for (const wall of plan.walls) fill(WALL, wall)
  for (const { x, z, w, d } of plan.thinWalls ?? []) {
    const [wide, deep] = [w, d].map((v) => Math.max(v, THIN_PX / view.scale))
    fill(WALL, { x: x + (w - wide) / 2, z: z + (d - deep) / 2, w: wide, d: deep })
  }
  g.restore()

  // The way out, or, out of sight, the way it lies.
  const exit = exitOn(plan, slot)
  map.sign('exit', map.inSight(at(exit.x, exit.z), EXIT_R_PX))
  map.zombies(zombies.map((z) => at(z.x, z.z)))
  map.end(at(me.x, me.z), headingOnMap(me.facing, turn))
}
