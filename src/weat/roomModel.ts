// How the rooms behind the map's doors look (rooms.ts), for the page alone. The floor, the walls and the way out are
// drawn here, from the room's plan; what stands in it, by its look: each kind of room has its own, in a file beside
// its plan.

import type { BathPlace } from './bathModel'
import type { MirrorPlan } from './mirror'
import { Builder } from './model'
import type { Frame } from './gateModel'
import { roomGate } from './passage'
import { FLOOR_Y, type Fixture, originOf, partsOf, type RoomPlan, type Side } from './rooms'
import { TURN } from './spots'
import { HOME_LOOK } from './rooms/homeModel'
import { SHOP_LOOKS } from './rooms/shopsModel'
import { SITE_LOOKS } from './rooms/siteModel'

/** `floor` and `wall`: their colours, `trim`: of what runs along the walls' feet. */
export type RoomLook = {
  floor: string
  wall: string
  trim: string
  /** The tops of the walls inside it, where they are not of `trim`. */
  cap?: string
  /** How the floor is laid: in boards, in squares so large (m), or all of a piece; or drawn by itself, at 0 high from the room's corner. */
  laid: 'boards' | 'plain' | number | ((b: Builder, plan: RoomPlan) => void)
  /** Drawn standing on the floor about its middle, its front toward +z: `w` across its front, `d` deep. */
  fixture: (b: Builder, f: Fixture, w: number, d: number) => void
  /** Anything more that lies or hangs in it, from the room's corner. */
  more?: (b: Builder, plan: RoomPlan) => void
  /** What of it is clear glass, from the room's corner: all behind it is seen. */
  clear?: (b: Builder, plan: RoomPlan) => void
  /** Bars about a fixture (`of`) and over it, so high, drawn from the room's corner: seen through where they stand before the player. */
  cage?: { of: string; h: number; model: (b: Builder, plan: RoomPlan) => void }
  /** What hangs on its outer walls, and is seen only with them: `at`, its middle along the wall (x or z, from the room's corner); drawn there from the floor up, into the room toward +z. `of`: the fixture it is a part of, to who points at it. */
  hung?: readonly { side: Side; at: number; of?: string; model: (b: Builder) => void }[]
  /** Where its lamps are, from the room's corner (at most LAMPS of stage.ts give their light). */
  lamps?: readonly [x: number, y: number, z: number][]
  /** Its mirrors, that show what is before them (mirror.ts). */
  mirrors?: readonly MirrorPlan[]
}

export const LOOKS: Record<string, RoomLook> = {
  home: HOME_LOOK,
  ...SHOP_LOOKS,
  ...SITE_LOOKS,
}

const SIDES: Side[] = ['north', 'east', 'south', 'west']
/** The turn that brings +z to face each side. */
const WALL_T = 0.16
/** The walls inside a room are drawn so low, to see over. */
const INNER_H = 1.15
export const DOOR_H = 2.1
const BOARD_W = 0.25
export const DOOR = '#7a5638'
/** How far behind the wall's face its door hangs; and how deep what is seen beyond it is (m). */
const DOOR_BACK = 0.06
const HALL_D = 1.1
const MAT = '#4b5563'

/** A room's parts: what is always seen, and each outer wall, seen only from inside. */
export type RoomParts = { inside: Builder; /** Its clear glass. */ clear: Builder; /** Its bars, and the box they stand about, in the world. */ cage: { bars: Builder; from: [number, number, number]; to: [number, number, number] } | null; walls: Record<Side, Builder>; lamps: [number, number, number][]; mirrors: MirrorPlan[]; baths: BathPlace[]; /** What its door hangs in. */ door: Frame; /** Of what there is something to do with, by its id: which points of `inside` are its own, from one to before another; and of a wall, where a part of it hangs there. */ things: Map<string, { own: Points; /** And of each of its pieces. */ parts: readonly Points[]; hung?: { side: Side; own: Points } }> }
type Points = readonly [from: number, to: number]

export function buildRoom(plan: RoomPlan, slot: number): RoomParts {
  const look = LOOKS[plan.look]
  const { x: ox, z: oz } = originOf(slot)
  const { w: W, d: D, h: H, door } = plan
  const [inside, clear] = [new Builder(slot + 5), new Builder(slot + 7)]
  const things: RoomParts['things'] = new Map()
  const baths: BathPlace[] = []
  const walls = Object.fromEntries(SIDES.map((s) => [s, new Builder(slot + 6)])) as Record<Side, Builder>
  const from = (b: Builder, f: () => void) => b.in(ox, FLOOR_Y, oz, 0, f)

  from(inside, () => {
    inside.box(W + WALL_T * 2, 0.3, D + WALL_T * 2, look.trim, W / 2, -0.32, D / 2, 0, 0)
    // (Under the boards, of their colour: nothing shows between two.)
    inside.part('flat', look.floor, W / 2, -0.01, D / 2, W, 1, D, 0, 0, 0, 0, 0)
    if (typeof look.laid === 'function') look.laid(inside, plan)
    else if (look.laid === 'plain') inside.part('flat', look.floor, W / 2, 0, D / 2, W, 1, D, 0, 0, 0, 0, 0)
    else if (look.laid === 'boards')
      for (let z = 0; z < D; z += BOARD_W)
        for (let x = -inside.rnd() * 1.6; x < W; x += 1.6) {
          const [a, b] = [Math.max(0, x), Math.min(W, x + 1.6)]
          if (b > a) inside.part('flat', look.floor, (a + b) / 2, 0, z + BOARD_W / 2, b - a, 1, BOARD_W, 0, 0, 0, 0, 0.07)
        }
    else for (let x = 0; x < W; x += look.laid) for (let z = 0; z < D; z += look.laid) inside.part('flat', look.floor, x + look.laid / 2, 0, z + look.laid / 2, look.laid, 1, look.laid, 0, 0, 0, 0, 0.035)
    for (const a of plan.walls) {
      inside.box(a.w, INNER_H, a.d, look.wall, a.x + a.w / 2, 0, a.z + a.d / 2, 0, 0)
      inside.box(a.w + 0.04, 0.06, a.d + 0.04, look.cap ?? look.trim, a.x + a.w / 2, INNER_H, a.z + a.d / 2, 0, 0)
    }
    for (const f of plan.fixtures) {
      if (f.does === 'leave') continue
      const isAcross = f.faces === 'east' || f.faces === 'west'
      const parts = partsOf(f).map((p): Points => {
        const from = inside.count
        const isTurned = p.faces === 'east' || p.faces === 'west'
        inside.in(p.x + p.w / 2, 0, p.z + p.d / 2, TURN[p.faces], () => look.fixture(inside, p, isTurned ? p.d : p.w, isTurned ? p.w : p.d))
        return [from, inside.count]
      })
      if (f.does) things.set(f.id, { own: [parts[0][0], inside.count], parts })
      if (f.does === 'bathe') baths.push({ id: f.id, x: ox + f.x + f.w / 2, y: FLOOR_Y, z: oz + f.z + f.d / 2, turn: TURN[f.faces], w: isAcross ? f.d : f.w, d: isAcross ? f.w : f.d })
    }
    look.more?.(inside, plan)
  })
  from(clear, () => look.clear?.(clear, plan))
  let cage: RoomParts['cage'] = null
  if (look.cage) {
    const { of, h, model } = look.cage
    const { x, z, w, d } = plan.fixtures.find((f) => f.id === of)!
    const bars = new Builder(slot + 8)
    from(bars, () => model(bars, plan))
    cage = { bars, from: [ox + x, FLOOR_Y, oz + z], to: [ox + x + w, FLOOR_Y + h, oz + z + d] }
  }
  for (const side of SIDES) {
    const b = walls[side]
    const isAcross = side === 'north' || side === 'south'
    const long = isAcross ? W : D
    from(b, () => {
      // (Along the wall from its middle, facing into the room.)
      const [cx, cz] = [isAcross ? W / 2 : side === 'west' ? 0 : W, isAcross ? (side === 'north' ? 0 : D) : D / 2]
      b.in(cx, 0, cz, TURN[({ north: 'south', south: 'north', east: 'west', west: 'east' } as const)[side]], () => {
        // (Turned so, its own x runs against the room's along the south and the west walls.)
        const flip = side === 'south' || side === 'west' ? -1 : 1
        // (The north and the south walls go on round the corners.)
        const over = isAcross ? WALL_T : 0
        const run = (a: number, z: number, y: number, h: number) => {
          if (z <= a) return
          const [p, q] = [a ? a : -over, z < long ? z : long + over]
          b.box(q - p, h, WALL_T, look.wall, flip * ((p + q) / 2 - long / 2), y, -WALL_T / 2, 0, 0)
          if (!y) b.box(z - a, 0.1, 0.03, look.trim, flip * ((a + z) / 2 - long / 2), 0, 0.015, 0, 0)
        }
        for (const { at, of, model } of look.hung?.filter((h) => h.side === side) ?? []) {
          const first = b.count
          b.in(flip * (at - long / 2), 0, 0, 0, () => model(b))
          const thing = of && things.get(of)
          if (thing) thing.hung = { side, own: [first, b.count] }
        }
        if (side !== door.side) return run(0, long, 0, H)
        run(0, door.at, 0, H)
        run(door.at + door.w, long, 0, H)
        run(door.at, door.at + door.w, DOOR_H, H - DOOR_H)
        const at = flip * (door.at + door.w / 2 - long / 2)
        // (What is beyond its door: the end of a hall.)
        b.box(door.w + 0.3, DOOR_H + 0.15, 0.05, look.wall, at, 0, -WALL_T - HALL_D, 0, 0)
        for (const s of [-1, 1]) b.box(0.05, DOOR_H + 0.15, HALL_D, look.wall, at + s * (door.w / 2 + 0.12), 0, -WALL_T - HALL_D / 2, 0, 0)
        for (const s of [-1, 1]) b.box(0.07, DOOR_H + 0.07, WALL_T + 0.04, look.trim, at + s * (door.w / 2 + 0.035), 0, -WALL_T / 2, 0, 0)
        b.box(door.w + 0.14, 0.07, WALL_T + 0.04, look.trim, at, DOOR_H, -WALL_T / 2, 0, 0)
      })
    })
  }
  // The mat before the way out, and the floor beyond it: seen when its wall is not.
  from(inside, () => {
    const isAcross = door.side === 'north' || door.side === 'south'
    const mid = door.at + door.w / 2
    const [x, z] = isAcross ? [mid, door.side === 'north' ? 0.4 : D - 0.4] : [door.side === 'west' ? 0.4 : W - 0.4, mid]
    inside.box(isAcross ? door.w * 0.85 : 0.55, 0.025, isAcross ? 0.55 : door.w * 0.85, MAT, x, 0, z, 0, 0)
    const beyond = (long: number) => (door.side === 'north' || door.side === 'west' ? -1 : 1) * (WALL_T + HALL_D / 2) + (door.side === 'south' || door.side === 'east' ? long : 0)
    inside.box(isAcross ? door.w + 0.2 : HALL_D, 0.06, isAcross ? HALL_D : door.w + 0.2, look.trim, isAcross ? mid : beyond(W), -0.065, isAcross ? beyond(D) : mid, 0, 0)
  })
  const { x: gx, z: gz, nx, nz } = roomGate(plan, slot)
  const frame: Frame = { x: gx + nx * DOOR_BACK, y: FLOOR_Y, z: gz + nz * DOOR_BACK, turn: Math.atan2(-nx, -nz), w: door.w, h: DOOR_H, rise: 0, kind: 'pull' }
  return { inside, clear, cage, walls, things, baths, door: frame, lamps: (look.lamps ?? []).map(([x, y, z]) => [ox + x, FLOOR_Y + y, oz + z]), mirrors: (look.mirrors ?? []).map((m) => ({ ...m, x: ox + m.x, y: FLOOR_Y + m.y, z: oz + m.z, by: { ...m.by, x: ox + m.by.x, z: oz + m.by.z } })) }
}

/** The way each outer wall looks: into the room. */
export const WALL_WAYS: Record<Side, [x: number, z: number]> = { north: [0, 1], east: [-1, 0], south: [0, -1], west: [1, 0] }
