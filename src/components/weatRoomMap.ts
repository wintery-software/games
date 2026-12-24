import { colourOf } from '@/components/colours'
import { drawBadge, drawPlayer, drawZombies } from '@/components/mapMarks'
import { headingOnMap, toMap } from '@/weat/map'
import { SMALL_BADGE_PX } from '@/weat/mapNames'
import type { RoomNow } from '@/weat/play'
import { exitOn, viewOfRoom } from '@/weat/roomMap'
import { exitOf, originOf, partsOf } from '@/weat/rooms'

// The small map of the room the player is in: its floor, its walls and what stands in it, out of the plan it is laid out by
// (weat/rooms.ts), with the way out, the zombies in it and the player.

/** How thick the walls round it are drawn (m), and the least a thin one within it is (px). */
const WALL_T = 0.5
const THIN_PX = 1.5
/** Between one thing and the next (px). */
const GAP_PX = 1

/** On a round map of `size` px across, turned so. */
export function drawRoom(g: CanvasRenderingContext2D, { plan, slot, me, zombies }: RoomNow, turn: number, size: number, dpr: number, arrowPx: number) {
  const view = viewOfRoom(plan, slot, me, size / 2)
  const o = originOf(slot)
  const at = (x: number, z: number) => toMap((x - view.x) * view.scale, (z - view.z) * view.scale, turn)
  g.setTransform(dpr, 0, 0, dpr, 0, 0)
  g.clearRect(0, 0, size, size)
  g.translate(size / 2, size / 2)
  g.save()
  g.rotate(turn)
  g.scale(view.scale, view.scale)
  g.translate(o.x - view.x, o.z - view.z)
  // (`thing` only stands there; with what is `used` there is something to do.)
  const [wallColour, floor, thing, used] = ['map-wall', 'map-floor', 'map-thing', 'map-used'].map(colourOf)
  const fill = (color: string, { x, z, w, d }: { x: number; z: number; w: number; d: number }, less = 0) => {
    g.fillStyle = color
    g.fillRect(x + less, z + less, w - 2 * less, d - 2 * less)
  }
  fill(wallColour, { x: -WALL_T, z: -WALL_T, w: plan.w + 2 * WALL_T, d: plan.d + 2 * WALL_T })
  fill(floor, { x: 0, z: 0, w: plan.w, d: plan.d })
  fill(floor, exitOf(plan))
  for (const f of plan.fixtures) if (!f.isFlat && f.kind !== 'exit') for (const part of partsOf(f)) fill(f.does ? used : thing, part, GAP_PX / 2 / view.scale)
  for (const wall of plan.walls) fill(wallColour, wall)
  for (const { x, z, w, d } of plan.thinWalls ?? []) {
    const [wide, deep] = [w, d].map((v) => Math.max(v, THIN_PX / view.scale))
    fill(wallColour, { x: x + (w - wide) / 2, z: z + (d - deep) / 2, w: wide, d: deep })
  }
  g.restore()

  // The way out, or, out of sight, the way it lies.
  const exit = exitOn(plan, slot)
  const [x, y] = at(exit.x, exit.z)
  const over = Math.max(1, Math.hypot(x, y) / (size / 2 - SMALL_BADGE_PX / 2 - 2))
  drawBadge(g, 'exit', [x / over, y / over], SMALL_BADGE_PX)
  drawZombies(g, zombies.map((z) => at(z.x, z.z)))
  drawPlayer(g, at(me.x, me.z), headingOnMap(me.facing, turn), arrowPx)
}
