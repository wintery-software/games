import { colourOf } from '@/components/colours'
import { SmallMap } from '@/components/weatSmallMap'
import { SQUARE_PX } from '@/shared/squares'
import { RIM_T } from '@/weat/compass'
import { fromMap, headingOnMap, toMap } from '@/weat/map'
import type { RoomNow } from '@/weat/play'
import { exitOn, viewOfRoom } from '@/weat/roomMap'
import { exitOf, originOf, partsOf } from '@/weat/rooms'

// The small map of the room the player is in: its floor, its walls and what stands in it, out of the plan it is laid out by
// (weat/rooms.ts), with the way out, the robots in it and the player.

/** How thick the walls round it are drawn (m), and the least a thin one within it is (px). */
const WALL_T = 0.5
const THIN_PX = SQUARE_PX
/** The way out's sign, from its middle (px). */
const EXIT_R_PX = 11

type Box = { x: number; z: number; w: number; d: number }

/** What of a room is drawn, each over the ones before it, within the room (m). `thin`: the least anything is across. */
function boxesOf({ plan, isIdle }: RoomNow, thin: number): (Box & { color: string })[] {
  const thick = ({ x, z, w, d }: Box): Box => {
    const [wide, deep] = [Math.max(w, thin), Math.max(d, thin)]
    return { x: x + (w - wide) / 2, z: z + (d - deep) / 2, w: wide, d: deep }
  }
  // (`thing` only stands there; with what is `used` there is something to do.)
  const [wall, floor, thing, used] = ['map-wall', 'map-floor', 'map-thing', 'map-used'].map(colourOf)
  return [
    { x: -WALL_T, z: -WALL_T, w: plan.w + 2 * WALL_T, d: plan.d + 2 * WALL_T, color: wall },
    { x: 0, z: 0, w: plan.w, d: plan.d, color: floor },
    { ...pick(exitOf(plan)), color: floor },
    ...plan.fixtures.filter((f) => !f.isFlat && f.kind !== 'exit').flatMap((f) => partsOf(f).map((part) => ({ ...pick(part), color: f.does && !isIdle(f) ? used : thing }))),
    ...plan.walls.map((w) => ({ ...pick(w), color: wall })),
    ...(plan.thinWalls ?? []).map((w) => ({ ...thick(pick(w)), color: wall })),
  ]
}
const pick = ({ x, z, w, d }: Box): Box => ({ x, z, w, d })

/** On a round map of `size` px across, turned and zoomed so: each square the colour of what is at its middle, none between two. */
export function drawRoom(g: CanvasRenderingContext2D, room: RoomNow, turn: number, size: number, zoom?: number) {
  const { plan, slot, me, robots, to } = room
  const view = viewOfRoom(plan, slot, me, size / 2 - RIM_T * SQUARE_PX, zoom)
  const o = originOf(slot)
  const at = (x: number, z: number) => toMap((x - view.x) * view.scale, (z - view.z) * view.scale, turn)
  const map = new SmallMap(g, size)
  map.begin()
  const outside = colourOf('popover')
  const boxes = boxesOf(room, THIN_PX / view.scale).reverse()
  map.fill((right, down) => {
    const [x, z] = fromMap(right / view.scale, down / view.scale, turn)
    const [px, pz] = [x + view.x - o.x, z + view.z - o.z]
    return boxes.find((b) => px >= b.x && px < b.x + b.w && pz >= b.z && pz < b.z + b.d)?.color ?? outside
  })

  // The way out, or, out of sight, the way it lies.
  const exit = exitOn(plan, slot)
  map.sign('exit', map.inSight(at(exit.x, exit.z), EXIT_R_PX))
  map.robots(robots.map((z) => at(z.x, z.z)))
  if (to) map.pin(at(o.x + to.x + to.w / 2, o.z + to.z + to.d / 2))
  map.end(at(me.x, me.z), headingOnMap(me.facing, turn))
}
