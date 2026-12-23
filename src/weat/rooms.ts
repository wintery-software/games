// The rooms behind the doors of the map: a scene of their own each, walked into at a building's way in and out of again
// where one came in. A room is laid out as data alone (RoomPlan: how large, its walls, what stands in it, where its door
// is), for the server and the page alike; how it looks is another file's (roomModel.ts), the page's alone.
//
// Rooms lie in the same coordinates as the land, past its east edge, each in a place of its own (`slot`): so walking,
// blows, zombies and things on the ground go on in them as they do outside.

import { CHUNK, CHUNK_CELLS, cornerOf, HEIGHT, inChunk, ROOMS_X, SIZE } from './grid'
import { cellOf } from './kinds'
import type { ZombieKind } from './zombies'

/** From one room to the next, and how far in from its place's corner a room begins (cells). */
const PITCH = 128
const IN = 8
/** The largest a room is, each way (cells). */
export const ROOM_MAX = 96
/** Where the floor of every room is. */
export const FLOOR_Y = 10
/** How high what stands in a room is to who walks there: too high to climb. */
const TALL = 3
/** So far in from its door one stands, come in (cells). */
const COME_IN = 1.5
/** How near a thing in a room one comes to use it (cells, from its edge). */
export const USE_R = 1.3
/** A thing one stands beside counts as so much farther than one whose face one stands before (cells). */
const BESIDE = 0.7

export type Side = 'north' | 'east' | 'south' | 'west'
/** The way each side of a room faces: into it. */
const INWARD: Record<Side, [x: number, z: number]> = { north: [0, 1], east: [-1, 0], south: [0, -1], west: [1, 0] }

/**
 * Something that stands in a room, over whole cells: from its north-west corner, `w` along x and `d` along z.
 * `faces`: the side of the room its front is toward. `isFlat`: walked over (a rug). `does`: what one near it may do with it: the
 * name of an act (roomActs.ts) and of its panel (components/WeatRoom.tsx); `name`: as the button and the panel call it.
 */
export type Fixture = { id: string; kind: string; x: number; z: number; w: number; d: number; faces: Side; name?: string; does?: string; isFlat?: boolean }

export type RoomPlan = {
  /** How it looks: a set of models (roomModel.ts). */
  look: string
  /** The cells inside its walls, along x and along z; and how high the walls are drawn (m). */
  w: number
  d: number
  h: number
  /** The way out: in which wall, from which cell of it (along x or z), and how wide. */
  door: { side: Side; at: number; w: number }
  /** Walls inside, over whole cells. */
  walls: { x: number; z: number; w: number; d: number }[]
  fixtures: Fixture[]
  /** No zombie comes after who is in it. */
  isSafe: boolean
  /** Each player has one of their own, alone in it. (Else whoever is in it is in the same one.) */
  isPrivate: boolean
  /** So much health comes back to who is in it, in a second. */
  heals?: number
  /** Stamina comes back so many times as fast to who stands in it. */
  rests?: number
  /** Its lamps: bright, warm, or hardly any. */
  light: 'bright' | 'warm' | 'dim'
}

/**
 * A building with a room behind its doors. Its ways in are the ones the land is drawn with (fine.ts), within the area
 * of that name on the map (places.json); or, where it is drawn with none, the ones told here: where, and the way it faces.
 */
export type Place = {
  id: string
  /** The room: one of ROOMS (rooms/all.ts). */
  room: string
  name: string
  area?: string
  /** Of which kinds the ways in are: a door, unless told. */
  by?: ('door' | 'gate' | 'garage' | 'dock')[]
  /** `faces`: a side, or how far along x and along z of 1 m that way. */
  doors?: { x: number; z: number; faces: Side | readonly [x: number, z: number]; w: number }[]
  /** The zombies in it, once someone comes in: so many, somewhere from the least to the most, and what share of them is of each kind. */
  haunt?: { n: readonly [least: number, most: number]; kinds: Partial<Record<ZombieKind, number>> }
}

/** The room someone is in: which building's, and where it lies. */
export type RoomAt = { place: string; slot: number }

type Point = { x: number; y: number; z: number }

// ── Where a room lies ──

/** The north-west corner of a room, inside its walls. */
export const originOf = (slot: number) => ({ x: ROOMS_X + Math.floor(slot / (SIZE / PITCH)) * PITCH + IN, z: (slot % (SIZE / PITCH)) * PITCH + IN })
export const slotAt = (x: number, z: number) => Math.floor((x - ROOMS_X) / PITCH) * (SIZE / PITCH) + Math.floor(z / PITCH)

/** The door's cells, one deep in the wall: from the room's corner. */
function doorway({ w, d, door }: RoomPlan) {
  if (door.side === 'north' || door.side === 'south') return { x: door.at, z: door.side === 'north' ? -1 : d, w: door.w, d: 1 }
  return { x: door.side === 'west' ? -1 : w, z: door.at, w: 1, d: door.w }
}
type Area = { x: number; z: number; w: number; d: number }
/** How far (x, z) is from an area of cells: 0 in it. */
const farFrom = (a: Area, x: number, z: number) => Math.hypot(Math.max(a.x - x, 0, x - a.x - a.w), Math.max(a.z - z, 0, z - a.z - a.d))

/** Where one stands, come in, and the way they face. */
export function entryOf(plan: RoomPlan, slot: number): Point & { facing: number } {
  const { x, z } = originOf(slot)
  const way = doorway(plan)
  const [ix, iz] = INWARD[plan.door.side]
  return { x: x + way.x + way.w / 2 + ix * COME_IN, y: FLOOR_Y, z: z + way.z + way.d / 2 + iz * COME_IN, facing: Math.atan2(ix, iz) }
}
const FACING: Record<Side, Side> = { north: 'south', east: 'west', south: 'north', west: 'east' }
/** The way out, as one more of the things in a room there is something to do with (doings.ts): for the page. */
export const exitOf = (plan: RoomPlan): Fixture => ({ id: 'exit', kind: 'exit', ...doorway(plan), faces: FACING[plan.door.side], name: '出口', does: 'leave' })
/** Whether the way out is at hand to someone in a room. */
export function isLeaving(plan: RoomPlan, slot: number, at: { x: number; z: number }, slack = 0) {
  const { x, z } = originOf(slot)
  return farFrom(doorway(plan), at.x - x, at.z - z) < USE_R + slack
}
/** Whether someone stands before a thing's face, not at its side. */
const isBefore = (f: Fixture, x: number, z: number) => {
  const isAcross = f.faces === 'north' || f.faces === 'south'
  if (isAcross ? x < f.x || x > f.x + f.w : z < f.z || z > f.z + f.d) return false
  return { north: z <= f.z, south: z >= f.z + f.d, west: x <= f.x, east: x >= f.x + f.w }[f.faces]
}
/** The nearest thing within reach there is something to do with; before one thing and beside another, the one. */
export function fixtureNear(plan: RoomPlan, slot: number, at: { x: number; z: number }, slack = 0): Fixture | null {
  const { x, z } = originOf(slot)
  let [best, least]: [Fixture | null, number] = [null, Infinity]
  for (const f of plan.fixtures) {
    if (!f.does) continue
    const far = farFrom(f, at.x - x, at.z - z)
    if (far >= USE_R + slack) continue
    const rank = far + (isBefore(f, at.x - x, at.z - z) ? 0 : BESIDE)
    if (rank < least) [best, least] = [f, rank]
  }
  return best
}

/** Whether one may stand on a cell of a room: from its corner. */
export const isFreeIn = (plan: RoomPlan, x: number, z: number) => x >= 0 && z >= 0 && x < plan.w && z < plan.d && !plan.walls.some((a) => isOver(a, x, z)) && !plan.fixtures.some((f) => !f.isFlat && isOver(f, x, z))
const isOver = (a: Area, x: number, z: number) => x >= a.x && x < a.x + a.w && z >= a.z && z < a.z + a.d
/** The free cells at least so far from the door. */
export function cellsFarIn(plan: RoomPlan, far: number): [x: number, z: number][] {
  const way = doorway(plan)
  const cells: [number, number][] = []
  for (let x = 0; x < plan.w; x++) for (let z = 0; z < plan.d; z++) if (isFreeIn(plan, x, z) && farFrom(way, x + 0.5, z + 0.5) >= far) cells.push([x, z])
  return cells
}

/** How far from the middle of who walks a straight way, to either side, is free (cells). */
const WAY_R = 0.34
const WAY_STEP = 0.2
/**
 * The way to a thing in a room, from where one stands: the points to walk to, one after another, round what stands
 * between, to the nearest cell before its face where it is at hand (or, there being none, beside it). Null: none leads there.
 */
export function wayToThing(plan: RoomPlan, slot: number, at: { x: number; z: number }, f: Fixture): { x: number; z: number }[] | null {
  const o = originOf(slot)
  const middle = (c: readonly number[]) => ({ x: o.x + c[0] + 0.5, z: o.z + c[1] + 0.5 })
  const clamp = (v: number, n: number) => Math.max(0, Math.min(n - 1, Math.floor(v)))
  const from = [clamp(at.x - o.x, plan.w), clamp(at.z - o.z, plan.d)]
  const cells: number[][] = [from]
  const cameFrom = new Map<string, number[] | null>([[from.join(), null]])
  const isThere = (c: number[]) => fixtureNear(plan, slot, middle(c))?.id === f.id
  let end: number[] | null = null
  let beside: number[] | null = null
  for (const c of cells) {
    if (isFreeIn(plan, c[0], c[1]) && isThere(c)) {
      if (isBefore(f, c[0] + 0.5, c[1] + 0.5)) {
        end = c
        break
      }
      beside ??= c
    }
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const n = [c[0] + dx, c[1] + dz]
      if (cameFrom.has(n.join()) || !isFreeIn(plan, n[0], n[1])) continue
      cameFrom.set(n.join(), c)
      cells.push(n)
    }
  }
  end ??= beside
  if (!end) return null
  const way: { x: number; z: number }[] = []
  for (let c: number[] | null = end; c; c = cameFrom.get(c.join())!) way.unshift(middle(c))
  // Straight on, as far as nothing stands in the way.
  const isOpen = (a: { x: number; z: number }, b: { x: number; z: number }) => {
    const n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / WAY_STEP)
    for (let i = 1; i <= n; i++) for (const dx of [-WAY_R, WAY_R]) for (const dz of [-WAY_R, WAY_R]) if (!isFreeIn(plan, Math.floor(a.x + ((b.x - a.x) * i) / n - o.x + dx), Math.floor(a.z + ((b.z - a.z) * i) / n - o.z + dz))) return false
    return true
  }
  const straight: typeof way = []
  for (let a: { x: number; z: number } = at, i = 0; i < way.length; ) {
    let far = way.length - 1
    while (far > i && !isOpen(a, way[far])) far--
    straight.push((a = way[far]))
    i = far + 1
  }
  return straight
}

const SOLID = cellOf('stone')
/** A square of a room's as cells: only what is stood on and walked into, never drawn. `floor`: what it is of, for how a foot sounds on it. */
export function roomChunk(plan: RoomPlan, slot: number, c: number, floor = SOLID): Uint16Array {
  const cells = new Uint16Array(CHUNK_CELLS)
  const [x0, z0] = cornerOf(c)
  const o = originOf(slot)
  for (let dx = 0; dx < CHUNK; dx++)
    for (let dz = 0; dz < CHUNK; dz++) {
      const [x, z] = [x0 + dx - o.x, z0 + dz - o.z]
      // (Its door is shut: one goes out by it, not through it.)
      const isOpen = isFreeIn(plan, x, z)
      const column = inChunk(dx, 0, dz)
      cells.fill(floor, column, column + (isOpen ? FLOOR_Y : Math.min(HEIGHT, FLOOR_Y + TALL)))
    }
  return cells
}
