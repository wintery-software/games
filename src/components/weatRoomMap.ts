import { SmallMap, SQUARE_PX } from '@/components/weatSmallMap'
import { RIM_T } from '@/weat/compass'
import { fromMap, headingOnMap, toMap } from '@/weat/map'
import { inkOf } from '@/weat/pixels'
import type { RoomNow } from '@/weat/play'
import { exitOn, viewOfRoom } from '@/weat/roomMap'
import { exitOf, originOf } from '@/weat/rooms'

// The small map of the room the player is in: its floor, its walls and what stands in it, out of the plan it is laid out by
// (weat/rooms.ts), with the way out, the zombies in it and the player.

const OUTSIDE = '#171717'
const WALL = inkOf('w')!
const FLOOR = inkOf('h')!
/** What only stands there, and what there is something to do with. */
const THING = '#5d5468'
const USED = '#978ba2'
/** How thick the walls round it are drawn (m), and the least a thin one within it is (px). */
const WALL_T = 0.5
const THIN_PX = SQUARE_PX
/** The way out's sign, from its middle (px). */
const EXIT_R_PX = 11

type Box = { x: number; z: number; w: number; d: number }

/** What of a room is drawn, each over the ones before it, within the room (m). `thin`: the least anything is across. */
function boxesOf(plan: RoomNow['plan'], thin: number): (Box & { color: string })[] {
  const thick = ({ x, z, w, d }: Box): Box => {
    const [wide, deep] = [Math.max(w, thin), Math.max(d, thin)]
    return { x: x + (w - wide) / 2, z: z + (d - deep) / 2, w: wide, d: deep }
  }
  return [
    { x: -WALL_T, z: -WALL_T, w: plan.w + 2 * WALL_T, d: plan.d + 2 * WALL_T, color: WALL },
    { x: 0, z: 0, w: plan.w, d: plan.d, color: FLOOR },
    { ...pick(exitOf(plan)), color: FLOOR },
    ...plan.fixtures.filter((f) => !f.isFlat && f.kind !== 'exit').map((f) => ({ ...pick(f), color: f.does ? USED : THING })),
    ...plan.walls.map((w) => ({ ...pick(w), color: WALL })),
    ...(plan.thinWalls ?? []).map((w) => ({ ...thick(pick(w)), color: WALL })),
  ]
}
const pick = ({ x, z, w, d }: Box): Box => ({ x, z, w, d })

/** On a round map of `size` px across, turned so: each square the colour of what is at its middle, none between two. */
export function drawRoom(g: CanvasRenderingContext2D, { plan, slot, me, zombies }: RoomNow, turn: number, size: number) {
  const view = viewOfRoom(plan, slot, me, size / 2 - RIM_T * SQUARE_PX)
  const o = originOf(slot)
  const at = (x: number, z: number) => toMap((x - view.x) * view.scale, (z - view.z) * view.scale, turn)
  const map = new SmallMap(g, size)
  map.begin()
  const boxes = boxesOf(plan, THIN_PX / view.scale).reverse()
  map.fill((right, down) => {
    const [x, z] = fromMap(right / view.scale, down / view.scale, turn)
    const [px, pz] = [x + view.x - o.x, z + view.z - o.z]
    return boxes.find((b) => px >= b.x && px < b.x + b.w && pz >= b.z && pz < b.z + b.d)?.color ?? OUTSIDE
  })

  // The way out, or, out of sight, the way it lies.
  const exit = exitOn(plan, slot)
  map.sign('exit', map.inSight(at(exit.x, exit.z), EXIT_R_PX))
  map.zombies(zombies.map((z) => at(z.x, z.z)))
  map.end(at(me.x, me.z), headingOnMap(me.facing, turn))
}
