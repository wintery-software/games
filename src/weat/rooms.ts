// The rooms behind the doors of the map: a scene of their own each, walked into at a building's way in and out of again
// where one came in. A room is laid out as data alone (RoomPlan: how large, its walls, what stands in it, where its door
// is), for the server and the page alike; how it looks is another file's (roomModel.ts), the page's alone.
//
// Rooms lie in the same coordinates as the land, past its east edge, each in a place of its own (`slot`): so walking,
// blows, robots and things on the ground go on in them as they do outside.

import type { GoalId } from './alliance'
import type { Key } from '../i18n/keys'
import { CHUNK, CHUNK_CELLS, cornerOf, HEIGHT, inChunk, isAmongRooms, ROOMS_D, ROOMS_X } from './grid'
import { cellOf } from './kinds'
import type { GateKind } from './passage'
import type { RobotKind } from './robots'
import type { Rest } from './spots'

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
/** Of several within reach: one behind or at the side of who stands there counts as so much farther than one they face, and one whose own face they stand before as so much nearer (cells). */
const UNFACED = 1.2
const BEFORE = 0.3

export type Side = 'north' | 'east' | 'south' | 'west'
/** The way each side of a room faces: into it. */
const INWARD: Record<Side, [x: number, z: number]> = { north: [0, 1], east: [-1, 0], south: [0, -1], west: [1, 0] }

/**
 * Something that stands in a room, over whole cells: from its north-west corner, `w` along x and `d` along z.
 * `faces`: the side of the room its front is toward. `isFlat`: walked over (a rug). `does`: what one near it may do with it: the
 * name of an act (roomActs.ts) and of its panel (components/WeatRoom.tsx); `name`: what the button and the panel call it, `place`: or the place whose door it is (say.ts `thingName`).
 * `giver`: whoever is there, by what they are called, may be talked to: they give out errands and work (errands.ts, work.ts).
 * `isLow`: a shot, and a look, goes over it (sight.ts).
 * `isAround`: it is shut round others, which stand in its own cells.
 * `parts`: what it is made of, where it is several pieces used as one (`wholeOf`); it stands where they do, not between them.
 */
export type Fixture = { id: string; kind: string; x: number; z: number; w: number; d: number; faces: Side; name?: Key; place?: string; does?: string; giver?: Key; engineer?: GoalId; isFlat?: boolean; isLow?: boolean; isAround?: boolean; parts?: readonly Fixture[] }

/** `joins`: the zones to the north or west of it, and to the south or east; `signs`: what is over it, on its face to each. */
export type Swing = Area & { id: string; joins: readonly [RoomZoneId, RoomZoneId]; signs?: readonly [string, string] }
export type RoomZoneId = 'shop' | 'lock' | 'range'
/** `echoes`: hard walls all round, so that what is loud in it is louder, and rings on. */
export type RoomZone = { id: RoomZoneId; at: Area; echoes?: boolean }

/** Where someone who works in a room stands (m, from its corner), and the side of the room they face. */
export type Post = { x: number; z: number; faces: Side; isAtCounter?: boolean }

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
  walls: Area[]
  /** Thin ones, that share their cells with what stands against them: they stop no one by themselves, but nothing is reached through them. */
  thinWalls?: readonly Area[]
  fixtures: Fixture[]
  /** Doors within it that swing open to whoever walks against them, and shut by themselves (swing.ts); each over the cells of its gap in a wall. */
  swings?: readonly Swing[]
  /** The parts such doors keep apart, each heard in the others as the doors between let it be (acoustics.ts). */
  zones?: readonly RoomZone[]
  /** Those who work there, armed (staff.ts): so many, from the least to the most; where each may stand, and what they face there; and in which of its zones they have no one hold a gun. */
  staff?: { n: readonly [least: number, most: number]; posts: readonly Post[]; zone: RoomZoneId }
  /** No robot comes into it or after who is in it, and no player strikes another there. */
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
/** Where a room heals, it heals who sits so many times as fast. */
const SEAT_HEALS = 2
/** So much health comes back in a second to who is in a room, by how they rest there. */
export const healsIn = (plan: RoomPlan | null | undefined, how?: Rest) => (plan?.heals ?? 0) * (how === 'sit' ? SEAT_HEALS : 1)

/**
 * A building with a room behind its doors. Its ways in are the ones the land is drawn with (fine.ts), within the area
 * of that name on the map (places.json); or, where it is drawn with none, the ones told here: where, and the way it faces.
 */
export type Place = {
  id: string
  /** The room: one of ROOMS (rooms/all.ts); none behind the doors of a place that is shut. */
  room: string | null
  /** What it is called everywhere, on the map, on its sign, at its door and in its panels: a business by its name in brands.ts, a public place by its own; none: it is called by a message of its own (`weat.place`, say.ts `placeName`). */
  name?: string
  area?: string
  /** A name anyone knows, a chain's: it is on the player's map. (What is of use in the game always is: landmarks.ts.) */
  isKnown?: boolean
  /** Of which kinds the ways in are: a door, unless told. */
  by?: ('door' | 'gate' | 'garage' | 'dock')[]
  /** `faces`: a side, or how far along x and along z of 1 m that way. */
  doors?: { x: number; z: number; faces: Side | readonly [x: number, z: number]; w: number; /** What opens in it: leaves, unless told. */ kind?: GateKind }[]
  /** What is left of a store the war has shut (SHUT_SIGNS in signs.ts, ruinPlaces.ts), or of a place that is no more: no way in leads anywhere. */
  isShut?: boolean
  /** The robots in it, once someone comes in: so many, somewhere from the least to the most, and what share of them is of each kind. */
  haunt?: { n: readonly [least: number, most: number]; kinds: Partial<Record<RobotKind, number>> }
}

/** The room someone is in: which building's, and where it lies. */
export type RoomAt = { place: string; slot: number }

type Point = { x: number; y: number; z: number }

// ── Where a room lies ──

/** The north-west corner of a room, inside its walls. */
export const originOf = (slot: number) => ({ x: ROOMS_X + Math.floor(slot / (ROOMS_D / PITCH)) * PITCH + IN, z: (slot % (ROOMS_D / PITCH)) * PITCH + IN })
export const slotAt = (x: number, z: number) => Math.floor((x - ROOMS_X) / PITCH) * (ROOMS_D / PITCH) + Math.floor(z / PITCH)

/** The door's cells, one deep in the wall: from the room's corner. */
function doorway({ w, d, door }: RoomPlan) {
  if (door.side === 'north' || door.side === 'south') return { x: door.at, z: door.side === 'north' ? -1 : d, w: door.w, d: 1 }
  return { x: door.side === 'west' ? -1 : w, z: door.at, w: 1, d: door.w }
}
export type Area = { x: number; z: number; w: number; d: number }
/** In which of a room's zones (x, z) is, in the world; null: the room has none. In a door between two it is in the one it is nearer to. */
export function roomZoneAt(plan: RoomPlan, slot: number, at: { x: number; z: number }): RoomZoneId | null {
  if (!plan.zones) return null
  const o = originOf(slot)
  return plan.zones.reduce((a, b) => (farFrom(b.at, at.x - o.x, at.z - o.z) < farFrom(a.at, at.x - o.x, at.z - o.z) ? b : a)).id
}
/** How far (x, z) is from an area of cells: 0 in it. */
const farFrom = (a: Area, x: number, z: number) => Math.hypot(Math.max(a.x - x, 0, x - a.x - a.w), Math.max(a.z - z, 0, z - a.z - a.d))

/** Several pieces that do the same, as one thing: outlined, named and used together, each drawn as it is. */
export function wholeOf(id: string, name: Key, parts: readonly Fixture[]): Fixture {
  const [x, z] = [Math.min(...parts.map((p) => p.x)), Math.min(...parts.map((p) => p.z))]
  const [w, d] = [Math.max(...parts.map((p) => p.x + p.w)) - x, Math.max(...parts.map((p) => p.z + p.d)) - z]
  return { ...parts[0], id, name, x, z, w, d, parts }
}
/** The pieces a thing stands there as: itself, if it is one. */
export const partsOf = (f: Fixture): readonly Fixture[] => f.parts ?? [f]
const farFromParts = (f: Fixture, x: number, z: number) => Math.min(...partsOf(f).map((p) => farFrom(p, x, z)))
/** Of its pieces, the one nearest to (x, z). */
const nearestPart = (f: Fixture, x: number, z: number) => partsOf(f).reduce((a, b) => (farFrom(b, x, z) < farFrom(a, x, z) ? b : a))

/** Where one stands, come in, and the way they face. */
export function entryOf(plan: RoomPlan, slot: number): Point & { facing: number } {
  const { x, z } = originOf(slot)
  const way = doorway(plan)
  const [ix, iz] = INWARD[plan.door.side]
  return { x: x + way.x + way.w / 2 + ix * COME_IN, y: FLOOR_Y, z: z + way.z + way.d / 2 + iz * COME_IN, facing: Math.atan2(ix, iz) }
}
const FACING: Record<Side, Side> = { north: 'south', east: 'west', south: 'north', west: 'east' }
/** The way out, as one more of the things in a room there is something to do with (doings.ts): for the page. */
export const exitOf = (plan: RoomPlan): Fixture => ({ id: 'exit', kind: 'exit', ...doorway(plan), faces: FACING[plan.door.side], name: 'weat.thing.exit', does: 'leave' })
/** Whether the way out is at hand to someone in a room. */
export function isLeaving(plan: RoomPlan, slot: number, at: { x: number; z: number }, slack = 0) {
  const { x, z } = originOf(slot)
  return farFrom(doorway(plan), at.x - x, at.z - z) < USE_R + slack
}
/** Whether someone stands before a thing's face, not at its side. */
const isBefore = (f: Fixture, x: number, z: number): boolean => {
  if (f.parts) return isBefore(nearestPart(f, x, z), x, z)
  const isAcross = f.faces === 'north' || f.faces === 'south'
  if (isAcross ? x < f.x || x > f.x + f.w : z < f.z || z > f.z + f.d) return false
  return { north: z <= f.z, south: z >= f.z + f.d, west: x <= f.x, east: x >= f.x + f.w }[f.faces]
}
const between = (v: number, low: number, high: number) => Math.max(low, Math.min(high, v))
/** The point of an area nearest to (x, z). */
const nearestOf = (a: Area, x: number, z: number) => ({ x: between(x, a.x, a.x + a.w), z: between(z, a.z, a.z + a.d) })
/** Whether a straight line from one point to another meets an area, its edge too. */
function isCrossed(a: Area, from: { x: number; z: number }, to: { x: number; z: number }) {
  let [first, last] = [0, 1]
  for (const [p, q, low, high] of [[from.x, to.x, a.x, a.x + a.w], [from.z, to.z, a.z, a.z + a.d]]) {
    if (p === q) {
      if (p < low || p > high) return false
      continue
    }
    const [s, t] = [(low - p) / (q - p), (high - p) / (q - p)]
    first = Math.max(first, Math.min(s, t))
    last = Math.min(last, Math.max(s, t))
  }
  return first <= last
}
/** Whether a thing in a room is within reach of who stands there, from whichever side of it, and through no wall. */
export function isInReach(plan: RoomPlan, slot: number, at: { x: number; z: number }, f: Fixture, slack = 0) {
  const o = originOf(slot)
  const from = { x: at.x - o.x, z: at.z - o.z }
  return partsOf(f).some((part) => {
    if (farFrom(part, from.x, from.z) >= USE_R + slack) return false
    const to = nearestOf(part, from.x, from.z)
    return ![...plan.walls, ...(plan.thinWalls ?? [])].some((wall) => isCrossed(wall, from, to))
  })
}
/** What opens a window (components/WeatRoom.tsx) and is used in it from a little farther off than it is opened: by so much (m). */
/** What someone serves at, if anyone does there. */
export const isServed = (does?: string) => ['shop', 'treat', 'surgery', 'talk'].includes(does ?? '')
const WINDOWED: readonly (string | undefined)[] = ['cupboard', 'fridge', 'dress', 'cook', 'forge', 'treat', 'talk']
const STAY_M = 1.7
/** Whether (x, z) is in the part of the room a thing is in: all of a room that has no parts. */
function isInItsPart(plan: RoomPlan, slot: number, at: { x: number; z: number }, f: Fixture, slack: number) {
  if (!isAmongRooms(at.x, at.z) || slotAt(at.x, at.z) !== slot) return false
  const o = originOf(slot)
  const its = roomZoneAt(plan, slot, { x: o.x + f.x + f.w / 2, z: o.z + f.z + f.d / 2 })
  return roomZoneAt(plan, slot, at) === its || !!plan.zones?.some((zone) => zone.id === its && farFrom(zone.at, at.x - o.x, at.z - o.z) < slack)
}
/** Whether a thing in a room is still used by who stands there, its window open: what a shop sells, all over the shop; else near it, and through no wall. The page shuts the window by it, and the server hears by it what is asked there. */
export const isInUse = (plan: RoomPlan, slot: number, at: { x: number; z: number }, f: Fixture, slack = 0) =>
  f.does === 'shop' ? isInItsPart(plan, slot, at, f, slack) : isInReach(plan, slot, at, f, slack + (WINDOWED.includes(f.does) ? STAY_M : 0))
/** How far a thing in a room is from who stands there (m). */
export function farFromThing(f: Fixture, slot: number, at: { x: number; z: number }) {
  const o = originOf(slot)
  return farFromParts(f, at.x - o.x, at.z - o.z)
}
/** The way to face from (x, z) to look at a thing: at what of it is nearest. */
export function facingTo(f: Fixture, slot: number, at: { x: number; z: number }) {
  const o = originOf(slot)
  const [x, z] = [at.x - o.x, at.z - o.z]
  const part = nearestPart(f, x, z)
  const to = farFrom(part, x, z) ? nearestOf(part, x, z) : { x: part.x + part.w / 2, z: part.z + part.d / 2 }
  return Math.atan2(to.x - x, to.z - z)
}
/** How far who faces `facing` is turned from an area, 0 to 1 (a quarter turn, or more): from what of it is nearest and from what is most before them, half each. */
function turnedFrom(a: Area, x: number, z: number, facing: number) {
  if (!farFrom(a, x, z)) return 0
  const angleTo = (px: number, pz: number) => Math.abs(Math.atan2(Math.sin(Math.atan2(px - x, pz - z) - facing), Math.cos(Math.atan2(px - x, pz - z) - facing)))
  const ahead = { x: x + Math.sin(facing) * USE_R * 2, z: z + Math.cos(facing) * USE_R * 2 }
  const least = isCrossed(a, { x, z }, ahead) ? 0 : Math.min(...[a.x, a.x + a.w].flatMap((px) => [a.z, a.z + a.d].map((pz) => angleTo(px, pz))))
  const near = nearestOf(a, x, z)
  return Math.min(1, (least + angleTo(near.x, near.z)) / Math.PI)
}
/** The thing within reach there is something to do with, but for those `isIdle` tells of; of several, the one who stands there faces (`facing`, where it is known), or the nearest. */
export function fixtureNear(plan: RoomPlan, slot: number, at: { x: number; z: number; facing?: number }, isIdle?: (f: Fixture) => boolean): Fixture | null {
  const o = originOf(slot)
  const [x, z] = [at.x - o.x, at.z - o.z]
  let [best, least]: [Fixture | null, number] = [null, Infinity]
  for (const f of plan.fixtures) {
    if (!f.does || isIdle?.(f) || !isInReach(plan, slot, at, f)) continue
    const { facing } = at
    const rank = farFromParts(f, x, z) - (isBefore(f, x, z) ? BEFORE : 0) + (facing === undefined ? 0 : UNFACED * Math.min(...partsOf(f).filter((p) => farFrom(p, x, z) < USE_R).map((p) => turnedFrom(p, x, z, facing))))
    if (rank < least) [best, least] = [f, rank]
  }
  return best
}

/** Whether one may stand on a cell of a room: from its corner. */
export const isFreeIn = (plan: RoomPlan, x: number, z: number) => x >= 0 && z >= 0 && x < plan.w && z < plan.d && !plan.walls.some((a) => isOver(a, x, z)) && !plan.fixtures.some((f) => !f.isFlat && partsOf(f).some((p) => isOver(p, x, z)))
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
  return wayIn(plan, slot, at, (c) => (!isInReach(plan, slot, c, f) ? null : isBefore(f, c.x - o.x, c.z - o.z) ? 'there' : 'nearly'))
}
/** The way in a room to a point of it, in the world. */
export const wayToPoint = (plan: RoomPlan, slot: number, at: { x: number; z: number }, to: { x: number; z: number }) => {
  const way = wayIn(plan, slot, at, (c) => (Math.abs(c.x - to.x) <= 0.5 && Math.abs(c.z - to.z) <= 0.5 ? 'there' : null))
  return way && [...way.slice(0, -1), { x: to.x, z: to.z }]
}
/** The way to the nearest cell that is there, or, with none, the first that nearly is: told of each by its middle. */
function wayIn(plan: RoomPlan, slot: number, at: { x: number; z: number }, isThere: (cell: { x: number; z: number }) => 'there' | 'nearly' | null): { x: number; z: number }[] | null {
  const o = originOf(slot)
  const middle = (c: readonly number[]) => ({ x: o.x + c[0] + 0.5, z: o.z + c[1] + 0.5 })
  const clamp = (v: number, n: number) => Math.max(0, Math.min(n - 1, Math.floor(v)))
  const from = [clamp(at.x - o.x, plan.w), clamp(at.z - o.z, plan.d)]
  const cells: number[][] = [from]
  const cameFrom = new Map<string, number[] | null>([[from.join(), null]])
  let end: number[] | null = null
  let beside: number[] | null = null
  for (const c of cells) {
    const is = isFreeIn(plan, c[0], c[1]) ? isThere(middle(c)) : null
    if (is === 'there') {
      end = c
      break
    }
    if (is) beside ??= c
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
