// The town as a war and what came after it have left it, laid over the land as it was made, by the page and the server
// alike: most of its parked cars gone or wrecked, others left where they were run into or given up; lines held across
// the streets, and what fell and was dropped there; shell pits; walls burnt, shot at and boarded up; fires still going.
//
// Nothing of it is in the land's file. A square of it is made as it is first asked for, from its own place alone, so
// that everyone has the same, and it lies over any later make of the land. Where the war went is told in ruinPlaces.ts:
// near there it is thick, and the lanes behind are nearly quiet.

import { isInBase } from './allianceBase'
import { BODIES, sizeOf } from './cars'
import type { Door } from './doors'
import type { FenceKind, Stretch } from './fenceModel'
import { windowOf, type FineSquare } from './fine'
import { CHUNK, chunkOf, cornerOf, HEIGHT, inChunk, isInside, isLand, squaresIn, squaresRound } from './grid'
import { CAR_R, GROWTHS, heightOf, kindOf, lookOf, middleOf, toneOf } from './kinds'
import { hash, noise, type Land } from './land'
import LANES from './lanes.json'
import PLACES from './places.json'
import { BURNT, COLUMNS, LEAST, LEFT_ALONE, LINES, PUT, SHELLS, STREET_K, STREET_R, STRUCK, WALLS_ALONE, WALLS_TOLD, WIDE_STREETS } from './ruinPlaces'
import { isSpill, lookOfStand, type SpillKind, type StandKind } from './ruinModel'
import { groundIn, groundReader, mark, newScar, pitOf, squaresOf, type Scar } from './scar'
import { armOf, SIGNALS, SIGNALS_BEFORE } from './signals'
import { harmFrom, type Harm } from './wreckModel'

/** This make of it: another has another number, and what players' explosions have done is carried over to it (carry.ts). */
export const RUIN = 2

/** Something that stands or lies there: where its middle is, on the ground at `y`, and the cell it is there with. */
type Stood = { x: number; y: number; z: number; turn: number; seed: number; under: readonly [x: number, y: number, z: number]; /** A traffic light: which of them (signals.ts). */ signal?: number }
export type LeftStand = Stood & { kind: StandKind | SpillKind; stretch?: undefined }
/** That, or a stretch of a fence (fences.ts). */
export type Stand = LeftStand | (Stood & { kind: FenceKind; stretch: Stretch })
/** What burns: the foot of its fire, how large it is (1: a fire as high as a man), and whether its smoke is seen from far. */
export type Fire = {
  x: number; y: number; z: number; size: number; isColumn: boolean
  /** How much of it is flame: the rest is smoke. */
  flame: number
  /** Out at a window: the way the wall faces, and how wide the fire is there (m). */
  wall?: { nx: number; nz: number; w: number }
  /** Within a car, whose sides hide the foot of it. */
  isInCar?: boolean
}
/** What has become of a piece of a wall. */
export type WallHarm = { /** How sooty it is (0 to 1). */ soot: number; glass: 'whole' | 'broken' | 'boarded' | 'burnt'; /** No light behind it. */ isDark: boolean; /** Shot at: so many holes. */ holes: number; /** Sprayed on it. */ text?: string; seed: number }

type Rect = { x: number; z: number; w: number; d: number; turn: number }
type Way = { ax: number; az: number; bx: number; bz: number; isTurn: boolean }
type Ground = { cells: Uint16Array; fine: FineSquare | null; /** How many cells of each column are the ground (0: it is not open there), and how high that is. */ n: Uint8Array; top: Float32Array }
/** A car put in a street: the cell its middle is in. */
type Wreck = { x: number; y: number; z: number; look: number; heading: number }

/** How dirty the ground of a square is and how much of it is burnt black (0 to 1 each, by turns), at each corner of its cells, x by x. */
export type Grime = Float32Array

const TAU = Math.PI * 2
const CAR = GROWTHS.car.id
const CAR_BODY = GROWTHS.carBody.id
const HEADINGS = 32
/** Nothing in the way stands nearer to the middle of a lane than this (m): half a car, and room to steer. */
const LANE_FREE = 1.65
/** Nothing else stands nearer a traffic light's pole than this (m). */
const BY_SIGNAL = 0.7
/** Something right in a lane leaves another way by it, no farther to a side than this (m), as traffic.ts drives. */
const SIDES = [0, 0.8, -0.8, 1.6, -1.6, 2.4, -2.4, 3.2, -3.2]
const PASS_BY = 13
/** The middles of two that meet are no nearer than this (m). */
const APART = 2.25
/** All of a square's with what is about it. */
const PASS_SQUARE = 20
const TURN_FREE = 7
/** Before a door that leads somewhere so much is left open (m). */
const DOOR_FREE = 5
/** And no fire so near a way in that is shut (m). */
const SHUT_FREE = 4
/** Round where someone may come into the world (m). */
const COME_IN_FREE = 2.2
const STEP = 0.4
/** So high stands what is put along the streets, and no higher than this over the land's lowest. */
const LAMP_H = 7
const LAMPS_TOP = 24
/** Squares kept as they were made: no more than this many. */
const KEPT = 160
/** The roads' tones are the land's darkest greys: no redder than blue by more than this, and no lighter than that. */
const ROAD_LIGHT = 0.07

const rndOf = (seed: number) => {
  let s = (Math.floor(seed * 2654435761) ^ 0x5bd1e995) >>> 0
  return () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 2 ** 32
}
/** What has become of the car whose middle is in the cell at (x, z). */
export const harmAt = (x: number, z: number): Harm => harmFrom(rndOf(hash(x * 7 + 3, z * 11 + 5) + 0.001))
export const isBurntAt = (x: number, z: number) => (harmAt(x, z).burnt ?? 0) > 0.5

function kept<K, V>(make: (k: K) => V, most = KEPT) {
  const all = new Map<K, V>()
  return (k: K) => {
    const was = all.get(k)
    if (was !== undefined) return was
    if (all.size >= most) all.delete(all.keys().next().value!)
    const v = make(k)
    all.set(k, v)
    return v
  }
}
const farFromLine = (x: number, z: number, { ax, az, bx, bz }: Way) => {
  const [dx, dz] = [bx - ax, bz - az]
  const k = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)))
  return Math.hypot(ax + dx * k - x, az + dz * k - z)
}
/** How far a place is from a rectangle on the ground (0: in it), `d` being along its turn. */
const farFromRect = (x: number, z: number, r: Rect) => {
  const [dx, dz, sin, cos] = [x - r.x, z - r.z, Math.sin(r.turn), Math.cos(r.turn)]
  return Math.hypot(Math.max(0, Math.abs(dx * cos - dz * sin) - r.w / 2), Math.max(0, Math.abs(dx * sin + dz * cos) - r.d / 2))
}
/** The places in a rectangle, close enough together that nothing of a cell's size is missed; its edges with them. */
function* placesIn(r: Rect, every = 0.8) {
  const [sin, cos] = [Math.sin(r.turn), Math.cos(r.turn)]
  const [n, m] = [Math.max(1, Math.ceil(r.w / every)), Math.max(1, Math.ceil(r.d / every))]
  for (let i = 0; i <= n; i++)
    for (let k = 0; k <= m; k++) {
      const [u, v] = [(i / n - 0.5) * r.w, (k / m - 0.5) * r.d]
      yield [r.x + u * cos + v * sin, r.z - u * sin + v * cos] as const
    }
}
const isIn = (boxes: readonly (readonly number[])[], x: number, z: number) => boxes.some(([x0, z0, x1, z1]) => x > x0 && x < x1 && z > z0 && z < z1)

/** How badly a place was struck (0 to 1). */
export const struckAt = (() => {
  const streets = PLACES.streets.filter((s) => (WIDE_STREETS as readonly string[]).includes(s.name)).flatMap((s) => Array.from({ length: s.at.length / 2 - 1 }, (_, i): Way => ({ ax: s.at[i * 2], az: s.at[i * 2 + 1], bx: s.at[i * 2 + 2], bz: s.at[i * 2 + 3], isTurn: false })))
  // (Of each piece of ground so wide (m), what can reach it.)
  const WIDE = 64
  const near = new Map<string, [struck: (typeof STRUCK)[number][], streets: Way[]]>()
  const nearOf = (x: number, z: number) => {
    const [i, j] = [Math.floor(x / WIDE), Math.floor(z / WIDE)]
    const at = `${i},${j}`
    let all = near.get(at)
    if (!all) {
      const [mx, mz, r] = [(i + 0.5) * WIDE, (j + 0.5) * WIDE, WIDE * Math.SQRT1_2]
      near.set(at, (all = [STRUCK.filter((s) => Math.hypot(mx - s.x, mz - s.z) < s.r + r), streets.filter((s) => farFromLine(mx, mz, s) < STREET_R + r)]))
    }
    return all
  }
  return (x: number, z: number) => {
    // (The alliance has put it right.)
    if (isInBase(x, z)) return 0
    let k = 0
    const [struck, streets] = nearOf(x, z)
    for (const s of struck) k = Math.max(k, s.k * Math.min(1, 1.35 * (1 - Math.hypot(x - s.x, z - s.z) / s.r)))
    for (const s of streets) if (k < STREET_K) k = Math.max(k, STREET_K * Math.min(1, 1.6 * (1 - farFromLine(x, z, s) / STREET_R)))
    // (Nowhere the same for long.)
    return Math.max(LEAST * (0.4 + 1.2 * noise(x * 0.03 + 50, z * 0.03)), k * (0.65 + 0.7 * noise(x * 0.06 + 9, z * 0.06)))
  }
})()

const SPRAYED = { small: ['SOS', 'HELP', 'RIP', 'NO GAS'], large: ['HELP US', 'KEEP OUT', 'NO FOOD', 'ALIVE 3', 'DEAD IN', 'GO SOUTH'] } as const

/** The land with the war's ruin on it; `doors`: the ways in that lead somewhere, which stay clear and whole. */
export function withRuin(land: Land, doors: readonly Door[]): Land {
  // ── The ground, and what is on it ──

  const ground = kept((c: number): Ground => {
    const [cells, fine] = [land.chunk(c), land.fineOf(c)]
    const n = new Uint8Array(CHUNK * CHUNK)
    const top = new Float32Array(CHUNK * CHUNK)
    for (let i = 0; i < CHUNK * CHUNK; i++) {
      const [x, z] = [i >> 4, i & 15]
      const many = groundIn(cells, fine, x, z)
      if (!many) continue
      let isOpen = true
      for (let y = many; y < HEIGHT && isOpen; y++) {
        const cell = cells[i * HEIGHT + y]
        // (A car of the land's own is no hindrance: it is gone, or what has become of it is known.)
        if (cell && kindOf(cell) !== 'bush') isOpen = false
      }
      if (!isOpen) continue
      n[i] = many
      top[i] = many - 1 + heightOf(cells[i * HEIGHT + many - 1])
    }
    return { cells, fine, n, top }
  })
  /** How high the open ground is at a place; null: something stands there, or it is no ground. */
  const topAt = (x: number, z: number) => {
    const [i, k] = [Math.floor(x), Math.floor(z)]
    if (!isInside(i, 0, k)) return null
    const g = ground(chunkOf(i, k))
    const at = (i & 15) * CHUNK + (k & 15)
    return g.n[at] ? g.top[at] : null
  }
  const underOf = (x: number, z: number): Stand['under'] => {
    const [i, k] = [Math.floor(x), Math.floor(z)]
    return [i, ground(chunkOf(i, k)).n[(i & 15) * CHUNK + (k & 15)] - 1, k]
  }
  const isRoad = (x: number, z: number) => {
    const [i, y, k] = underOf(x, z)
    if (y < 0) return false
    const [r, , b] = land.tones[toneOf(ground(chunkOf(i, k)).cells[inChunk(i, y, k)])]?.color ?? [1, 1, 1]
    return r < ROAD_LIGHT && Math.abs(r - b) < 0.02
  }
  /** Whether a rectangle of open and level ground is there. */
  const isLevel = (r: Rect) => {
    const y = topAt(r.x, r.z)
    if (y === null) return false
    for (const [x, z] of placesIn(r)) {
      const at = topAt(x, z)
      if (at === null || Math.abs(at - y) > STEP || isIn(LEFT_ALONE, x, z)) return false
    }
    return true
  }

  // ── The cars that were parked ──

  /** What has become of a parked car, by the cell its middle is in: few are as they were, and there are gaps where others got away. */
  const fateOf = (x: number, z: number): 'gone' | 'whole' | 'wreck' => {
    const h = hash(x * 3 + 11, z * 5 + 17)
    const k = struckAt(x, z)
    const gone = 0.46 - k * 0.16
    return h < gone ? 'gone' : h < gone + 0.075 - k * 0.05 ? 'whole' : 'wreck'
  }
  const rectOfWreck = (w: Wreck): Rect => ({ x: w.x + 0.5, z: w.z + 0.5, w: sizeOf(w.look).w, d: sizeOf(w.look).l, turn: (w.heading * TAU) / HEADINGS })
  const around = squaresRound
  /** Which square it is from the first part's corner, east and south. */
  const placeOfSquare = (c: number) => cornerOf(c).map((v) => v / CHUNK)
  /** The room those still there take, of a square and those round it. */
  const parkedIn = kept((c: number): Rect[] => {
    const [x0, z0] = cornerOf(c)
    const { cells } = ground(c)
    const all: Rect[] = []
    for (let i = 0; i < cells.length; i++) {
      if ((cells[i] & 63) !== CAR) continue
      const [x, z] = [x0 + Math.floor(i / HEIGHT / CHUNK), z0 + (Math.floor(i / HEIGHT) % CHUNK)]
      if (fateOf(x, z) !== 'gone') all.push(rectOfWreck({ x, y: i % HEIGHT, z, look: lookOf(cells[i]) % BODIES, heading: cells[i] >> 11 }))
    }
    return all
  }, KEPT * 4)
  /** The square it is in, and those round it. */
  const boxAt = (x: number, z: number) => [x - CHUNK, z - CHUNK, x + CHUNK, z + CHUNK] as const
  const parkedNear = (x: number, z: number) => squaresIn(...boxAt(x, z)).flatMap(parkedIn)

  // ── The streets ──

  const ways = new Map<number, Way[]>()
  for (const { at, isTurn } of LANES as { at: number[]; isTurn?: number }[])
    for (let i = 2; i < at.length; i += 2) {
      const way: Way = { ax: at[i - 2], az: at[i - 1], bx: at[i], bz: at[i + 1], isTurn: !!isTurn }
      const n = Math.ceil(Math.hypot(way.bx - way.ax, way.bz - way.az) / 6)
      const squares = new Set(Array.from({ length: n + 1 }, (_, k) => [way.ax + ((way.bx - way.ax) * k) / n, way.az + ((way.bz - way.az) * k) / n] as const).filter((p) => isLand(...p)).map((p) => chunkOf(...p)))
      for (const c of squares) ways.set(c, [...(ways.get(c) ?? []), way])
    }
  const signalsIn = new Set(SIGNALS.map((s) => chunkOf(s.x, s.z)))
  const waysNear = (x: number, z: number, r: number) => {
    const near = new Set<Way>()
    for (const c of squaresIn(x - r, z - r, x + r, z + r)) for (const w of ways.get(c) ?? []) if (farFromLine(x, z, w) < r) near.add(w)
    return [...near]
  }
  const farOfLane = (x: number, z: number) => waysNear(x, z, 6).reduce((far, w) => Math.min(far, farFromLine(x, z, w)), 6)
  /** Every lane, a place each metre with the way it goes there; and which come through each square. */
  const lanes = (LANES as { at: number[] }[]).map(({ at }) => {
    const all: { x: number; z: number; wx: number; wz: number }[] = []
    for (let i = 2; i < at.length; i += 2) {
      const [dx, dz] = [at[i] - at[i - 2], at[i + 1] - at[i - 1]]
      const long = Math.hypot(dx, dz) || 1
      for (let s = 0; s < long; s++) all.push({ x: at[i - 2] + (dx * s) / long, z: at[i - 1] + (dz * s) / long, wx: dx / long, wz: dz / long })
    }
    return all
  })
  const lanesIn = new Map<number, Set<number>>()
  lanes.forEach((dots, l) => {
    for (const { x, z } of dots) {
      if (!isInside(Math.floor(x), 0, Math.floor(z))) continue
      const c = chunkOf(x, z)
      if (!lanesIn.has(c)) lanesIn.set(c, new Set())
      lanesIn.get(c)!.add(l)
    }
  })
  /** Whether cars still get by, with these in the street: along each lane near them, past all of them on one and the same side. */
  const leavesWay = (all: readonly Rect[], x: number, z: number, by = PASS_BY) => {
    const near = new Set<number>()
    for (const c of squaresIn(x - by, z - by, x + by, z + by)) for (const l of lanesIn.get(c) ?? []) near.add(l)
    // (Those parked beside it as well.)
    const rects = [...all, ...parkedNear(x, z)].filter((r) => Math.hypot(r.x - x, r.z - z) < by + 10)
    const taken: { dots: (typeof lanes)[number]; side: number }[] = []
    for (const l of near) {
      const dots = lanes[l].filter((d) => Math.abs(d.x - x) < by && Math.abs(d.z - z) < by)
      // (What is nowhere near this one is nothing to it.)
      const inWay = rects.filter((r) => dots.some((d) => Math.hypot(d.x - r.x, d.z - r.z) < 9))
      const side = !inWay.length ? 0 : SIDES.find((s) =>
        dots.every((d) => {
          const [px, pz] = [d.x - d.wz * s, d.z + d.wx * s]
          if (inWay.some((r) => farFromRect(px, pz, r) < LANE_FREE)) return false
          if (!s) return true
          const [mid, side] = [topAt(d.x, d.z), topAt(px, pz)]
          return mid === null || (side !== null && Math.abs(side - mid) <= STEP)
        }),
      )
      if (side === undefined) return false
      if (dots.length) taken.push({ dots, side })
    }
    // Two that come the other way each have room beside one another: else they stand nose to nose.
    return taken.every(({ dots, side }, i) =>
      taken.slice(i + 1).every((o) => {
        if (!side && !o.side) return true
        for (let n = 0; n < dots.length; n += 3) {
          const d = dots[n]
          const e = o.dots.reduce((a, b) => (Math.hypot(b.x - d.x, b.z - d.z) < Math.hypot(a.x - d.x, a.z - d.z) ? b : a))
          if (Math.hypot(e.x - d.x, e.z - d.z) > 8 || d.wx * e.wx + d.wz * e.wz > -0.7) continue
          const right = (e.x - d.x) * -d.wz + (e.z - d.z) * d.wx
          if (side - (right - o.side) < APART) return false
        }
        return true
      }),
    )
  }

  // ── What may stand where ──

  const isKeptOpen = (r: Rect) => {
    const reach = Math.hypot(r.w, r.d) / 2
    if (SIGNALS.some((s) => farFromRect(s.x, s.z, r) < BY_SIGNAL)) return true
    for (const d of doors) {
      if (Math.hypot(d.x - r.x, d.z - r.z) > DOOR_FREE + reach + d.w) continue
      // (The ground before it, as wide as it is.)
      if (farFromRect(d.x + d.nx * 2, d.z + d.nz * 2, r) < d.w / 2 + 1.2 || farFromRect(d.x + d.nx * (DOOR_FREE - 1), d.z + d.nz * (DOOR_FREE - 1), r) < 1.6) return true
    }
    return farFromRect(land.birthplace.x, land.birthplace.z, r) < 5 || land.roads.some(([x, z]) => farFromRect(x + 0.5, z + 0.5, r) < COME_IN_FREE)
  }
  const rectOf = (kind: StandKind, x: number, z: number, turn: number): Rect => ({ x, z, w: lookOfStand(kind).w, d: lookOfStand(kind).d, turn })
  const standAt = (kind: LeftStand['kind'], x: number, z: number, turn: number): LeftStand => ({ kind, x, y: topAt(x, z)!, z, turn, seed: hash(Math.round(x * 16), Math.round(z * 16)) + 0.001, under: underOf(x, z) })

  // ── The lines held across the streets ──

  type Held = { x: number; z: number; stands: LeftStand[]; rects: Rect[] }
  const heldAt = kept((line: (typeof LINES)[number]): Held => {
    const rnd = rndOf(hash(line.x, line.z) + 0.001)
    const made: Held = { x: line.x, z: line.z, stands: [], rects: [] }
    const [sin, cos] = [Math.sin(line.turn), Math.cos(line.turn)]
    const isArmy = line.kind === 'army'
    /** `u`: across the street; `v`: along it. */
    const put = (kind: StandKind | SpillKind, u: number, v: number, turn = 0): boolean => {
      const [x, z] = [line.x + u * cos + v * sin, line.z - u * sin + v * cos]
      if (isSpill(kind)) return topAt(x, z) !== null && !isIn(LEFT_ALONE, x, z) && made.stands.push(standAt(kind, x, z, line.turn + turn)) > 0
      const rect = rectOf(kind, x, z, line.turn + turn)
      if (!isLevel(rect)) return false
      if (lookOfStand(kind).solids) {
        if (isKeptOpen(rect) || [...made.rects, ...parkedNear(x, z)].some((r) => [...placesIn(rect)].some(([a, b]) => farFromRect(a, b, r) < 0.15))) return false
        if (!leavesWay([...made.rects, rect], x, z)) return false
        made.rects.push(rect)
      }
      return made.stands.push(standAt(kind, x, z, line.turn + turn)) > 0
    }
    /** The first of the places by the street, from here on outwards and along it, that has room for it. */
    const park = (kind: StandKind, u: number, v: number, turn: number) => { for (let along = 0; along < 5; along++) for (let out = 0; out < 6; out++) if (put(kind, u + Math.sign(u) * out * 1.5, v + Math.sign(v) * along * 3, turn)) return }
    // Two rows, one open where the other is not: a car had to go slowly round them.
    for (const [v, from] of [[-5, -10], [5, -8.4]] as const) for (let u = from; u <= 10; u += 3.15) put(isArmy ? 'barrier' : rnd() < 0.5 ? 'trestle' : 'barrier', u * (v < 0 ? 1 : -1), v + (rnd() - 0.5) * 0.5, (rnd() - 0.5) * 0.3)
    for (const [u, v, turn] of [[-6.8, 0, 0], [6.8, 1, 0], [-8.4, 1.4, Math.PI / 2], [8.4, -0.6, Math.PI / 2], [-6.4, -8, 0.3], [6.6, 9, -0.2]] as const) put('sandbags', u, v, turn)
    for (const [u, v] of [[-10, -7.5], [10, 7.5], [-13, -7], [13, 7], [-7, 12], [7, -12]] as const) put('wire', u, v, (rnd() - 0.5) * 0.5)
    // What they came in, and a bus for those they were to take away.
    for (const [kind, u, v, turn] of isArmy ? [['truck', 4, -13, 0.12], ['humvee', -4, 13, 3], ['truck', 5, 16, 0.2]] as const : [['bus', 4, -15, 0.08], ['humvee', -4, 13, 3]] as const) park(kind, u, v, turn)
    for (const [u, v] of [[-13, 3], [13, -3], [-15, -4], [15, 5]] as const) put('tent', u, v, u < 0 ? Math.PI / 2 : -Math.PI / 2)
    for (const [u, v] of [[-10, 5], [10.5, 2], [-9, -2.5], [9, -6]] as const) put('crates', u, v, rnd() * 3)
    put('sign', -5.4, -13, Math.PI), put('sign', 5.4, 13)
    for (let i = 0; i < 9; i++) put('cone', (rnd() - 0.5) * 13, (rnd() - 0.5) * 26, rnd() * 3)
    for (const [kind, n] of [['casings', 5], ['blood', 3], ['trail', 1], ['glass', 4], ['litter', 8], ['scorch', 1], ['skid', 2]] as const) for (let i = 0; i < n; i++) put(kind, (rnd() - 0.5) * 15, (rnd() - 0.5) * 24, kind === 'skid' ? (rnd() - 0.5) * 0.4 : rnd() * TAU)
    for (let i = 0; i < 3; i++) put('covered', 5 + rnd() * 6, -4 + rnd() * 10, rnd() * 3)
    return made
  })
  const heldNear = (x: number, z: number, r: number) => LINES.filter((h) => Math.hypot(h.x - x, h.z - z) < r).map(heldAt)

  // ── Cars ──

  /** Those left in the streets of one square, by its lanes: cars given up in a row, or slewed round, or two that met. */
  const wrecksOf = kept((c: number): Wreck[] => {
    const all = ways.get(c)?.filter((w) => !w.isTurn)
    if (!all?.length) return []
    const [i, k] = placeOfSquare(c)
    const [x0, z0] = cornerOf(c)
    const rnd = rndOf(hash(i + 900, k + 77) + 0.001)
    const struck = struckAt(x0 + 8, z0 + 8)
    const many = Math.floor(0.1 + struck * 2.2 + rnd() * 0.95)
    if (!many) return []
    // (Four squares about a corner go by turns, each after those that have its neighbours' already: no two make a wall between them.)
    const order = (n: number) => {
      const [a, b] = placeOfSquare(n)
      return (a & 1) * 2 + (b & 1)
    }
    const others = around(c).filter((n) => order(n) < order(c)).flatMap((n) => wrecksOf(n))
    const stood = [...heldNear(x0 + 8, z0 + 8, 45).flatMap((l) => l.rects), ...others.map(rectOfWreck), ...parkedNear(x0 + 8, z0 + 8)]
    const wrecks: Wreck[] = []
    const isApart = (rect: Rect, from: readonly Rect[], far: number) => !from.some((r) => [...placesIn(rect)].some(([a, b]) => farFromRect(a, b, r) < far))
    const make = (px: number, pz: number, turn: number): Wreck | null => {
      const y = topAt(px, pz)
      const wreck = { x: Math.floor(px), y: y === null ? 0 : Math.ceil(y), z: Math.floor(pz), look: Math.floor(rnd() * BODIES), heading: ((Math.round((turn / TAU) * HEADINGS) % HEADINGS) + HEADINGS) % HEADINGS }
      const rect = rectOfWreck(wreck)
      const isIn = px > x0 + 1.5 && pz > z0 + 1.5 && px < x0 + CHUNK - 1.5 && pz < z0 + CHUNK - 1.5
      return isIn && y !== null && isLevel(rect) && !isKeptOpen(rect) && isApart(rect, stood, 0.4) && isApart(rect, wrecks.map(rectOfWreck), 0.25) ? wreck : null
    }
    const isPassed = (more: Wreck[]) => leavesWay([...stood, ...[...wrecks, ...more].map(rectOfWreck)], x0 + 8, z0 + 8, PASS_SQUARE)
    for (let tries = 0; tries < 9 + many * 5 && wrecks.length < many; tries++) {
      const w = all[Math.floor(rnd() * all.length)]
      const t = rnd()
      const way = Math.atan2(w.bx - w.ax, w.bz - w.az)
      // (Most stand as they were driven, to one side of their lane; the rest were turned across it.)
      const isInRow = rnd() < 0.55
      const off = isInRow ? 0.5 + rnd() * 2.6 : (rnd() - 0.35) * 5
      const [x, z] = [w.ax + (w.bx - w.ax) * t - Math.cos(way) * off, w.az + (w.bz - w.az) * t + Math.sin(way) * off]
      if (heldNear(x, z, 9).length || waysNear(x, z, TURN_FREE).some((o) => o.isTurn)) continue
      const askew = way + (rnd() < 0.5 ? 1 : -1) * (isInRow ? rnd() * 0.2 : 0.25 + rnd() ** 2 * 1.2) + (!isInRow && rnd() < 0.3 ? Math.PI : 0)
      const first = make(x, z, askew)
      if (!first || !isPassed([first])) continue
      wrecks.push(first)
      if (rnd() > 0.4) continue
      // The one that ran into it, its nose in its side or its tail.
      const [a, s] = isInRow ? [askew + (rnd() - 0.5) * 0.5, 4.5] : [askew + (rnd() < 0.5 ? 1 : -1) * (1.1 + rnd() * 0.7), 3.4 + rnd() * 0.5]
      const other = make(first.x + 0.5 - Math.sin(a) * s, first.z + 0.5 - Math.cos(a) * s, a)
      if (other && isPassed([other])) wrecks.push(other)
    }
    return wrecks
  }, KEPT * 8)
  const wrecksNear = (c: number, r = 1) => around(c, r).flatMap(wrecksOf)
  const withCars = (c: number, cells: Uint16Array) => {
    const [x0, z0] = cornerOf(c)
    for (let i = 0; i < cells.length; i++) {
      const cell = cells[i]
      const id = cell & 63
      if (id !== CAR && id !== CAR_BODY) continue
      const [dx, dz] = middleOf(cell)
      const [x, z] = [x0 + Math.floor(i / HEIGHT / CHUNK) + dx, z0 + (Math.floor(i / HEIGHT) % CHUNK) + dz]
      const fate = fateOf(x, z)
      if (fate === 'gone') cells[i] = 0
      else if (fate === 'wreck' && id === CAR) {
        // (Some were pushed out of line.)
        const h = hash(x + 5, z * 3)
        const turned = h < 0.18 ? -1 : h > 0.82 ? 1 : 0
        cells[i] = CAR | (((lookOf(cell) % BODIES) + BODIES) << 6) | ((((cell >> 11) + turned + HEADINGS) % HEADINGS) << 11)
      }
    }
    for (const w of wrecksNear(c)) {
      const rect = rectOfWreck(w)
      for (let x = Math.max(x0, w.x - CAR_R); x <= Math.min(x0 + CHUNK - 1, w.x + CAR_R); x++)
        for (let z = Math.max(z0, w.z - CAR_R); z <= Math.min(z0 + CHUNK - 1, w.z + CAR_R); z++) {
          const isMiddle = x === w.x && z === w.z
          if (!isMiddle && farFromRect(x + 0.5, z + 0.5, rect) > 0) continue
          const at = inChunk(x, w.y, z)
          if (cells[at] && !isMiddle) continue
          cells[at] = isMiddle ? CAR | ((w.look + BODIES) << 6) | (w.heading << 11) : CAR_BODY | ((w.x - x + 3) << 6) | ((w.z - z + 3) << 9)
        }
    }
    return cells
  }

  // ── Shell pits ──

  const pitsAt = new Map<number, (typeof SHELLS)[number][]>()
  for (const s of SHELLS) for (const c of squaresOf(s.x, s.z, pitOf(s.r))) pitsAt.set(c, [...(pitsAt.get(c) ?? []), s])
  const pits = kept((c: number): Scar | null => {
    const shells = pitsAt.get(c)
    if (!shells) return null
    const reader = groundReader({ chunk: land.chunk, fineOf: land.fineOf, scarOf: () => null, get: (x, y, z) => (isInside(x, y, z) ? ground(chunkOf(x, z)).cells[inChunk(x, y, z)] : 0) })
    const scar = newScar()
    let isMarked = false
    for (const s of shells) {
      const y = topAt(s.x, s.z)
      if (y !== null) isMarked = mark(scar, c, reader, s.x, y, s.z, pitOf(s.r)) || isMarked
    }
    return isMarked ? scar : null
  }, SHELLS.length * 16)
  const inPit = (x: number, z: number, r: number) => SHELLS.some((s) => Math.hypot(s.x - x, s.z - z) < s.r * 1.1 + r)

  // ── Walls ──

  /** Where a building burnt, in each part of the land so large (m): a place at its wall, how far the fire went, and from how high up. */
  const BURN = 32
  /** So many of them each way have a number. */
  const BURNS = 4096
  const burnOf = kept((key: number) => {
    const [i, k] = [Math.floor(key / BURNS) - BURNS / 2, (key % BURNS) - BURNS / 2]
    const h = (n: number) => hash(i * 31 + n, k * 17 + n * 7)
    if (h(3) > 0.1 + struckAt((i + 0.5) * BURN, (k + 0.5) * BURN) * 0.8) return null
    for (let n = 0; n < 5; n++) {
      const [x, z] = [(i + h(10 + n)) * BURN, (k + h(20 + n)) * BURN]
      if (!isInside(Math.floor(x), 0, Math.floor(z))) continue
      const c = chunkOf(x, z)
      const walls = (ground(c).fine?.pieces ?? []).filter((p) => !p.isElsewhere)
      if (!walls.length) continue
      const p = walls[Math.floor(h(30) * walls.length)]
      const [x0, z0] = cornerOf(c)
      return { x: x0 + (p.ax + p.bx) / 2, z: z0 + (p.az + p.bz) / 2, r: 7 + h(4) * 8, from: p.y - Math.min(...walls.map((w) => w.y)), high: 6 + h(6) * 14 }
    }
    return null
  }, 1200)
  type Burn = { x: number; z: number; r: number; from: number; high: number }
  const burnsNear = (x: number, z: number): Burn[] => {
    const [i, k] = [Math.floor(x / BURN), Math.floor(z / BURN)]
    const by = [-1, 0, 1].flatMap((a) => [-1, 0, 1].flatMap((b) => [burnOf((i + a + BURNS / 2) * BURNS + k + b + BURNS / 2)])).filter((b) => b !== null)
    return [...BURNT.filter((b) => Math.hypot(b.x - x, b.z - z) < BURN), ...by]
  }
  /** Whether there is room on it for what is sprayed. */
  const isPlain = ({ kind }: FineSquare['pieces'][number]) => kind === 'blank' || kind === 'panel' || kind === 'garage' || kind === 'dock' || kind === 'louvre'
  const wallsOf = (c: number, fine: FineSquare): FineSquare['pieces'] => {
    const [x0, z0] = cornerOf(c)
    let base = Infinity
    for (const p of fine.pieces) base = Math.min(base, p.y)
    const near = doors.filter((d) => Math.abs(d.x - x0 - 8) < 16 && Math.abs(d.z - z0 - 8) < 16)
    return fine.pieces.map((p) => {
      if (p.isElsewhere || p.kind === 'open') return p
      const isWayIn = p.kind === 'door' || p.kind === 'gate'
      if (p.isWayIn || (isWayIn && !p.isShut)) return p
      const [x, z] = [x0 + (p.ax + p.bx) / 2, z0 + (p.az + p.bz) / 2]
      const wide = Math.hypot(p.bx - p.ax, p.bz - p.az)
      const seed = hash(Math.round(x * 8), Math.round(z * 8) + p.y * 57)
      const h = (n: number) => hash(Math.round(x * 8) + n * 101, Math.round(z * 8) + p.y * 57 + n)
      const isLow = p.y <= base + 3
      const isBesideDoor = isLow && near.some((d) => Math.hypot(d.x - x, d.z - z) < d.w / 2 + 3.4)
      const harm: WallHarm = { soot: 0, glass: 'whole', isDark: h(1) < 0.86, holes: 0, seed }
      const told = isLow && WALLS_TOLD.find((w) => isIn([w.at], x, z))
      if (told) return { ...p, harm: { ...harm, glass: told.glass, ...('text' in told && isPlain(p) && wide > 2 ? { text: told.text } : {}) } }
      if (isIn(WALLS_ALONE, x, z) && p.y < base + 8) return { ...p, harm }
      const k = struckAt(x, z)
      if (!isBesideDoor) {
        for (const b of burnsNear(x, z)) {
          const [far, up] = [Math.hypot(b.x - x, b.z - z), p.y - base]
          if (far > b.r || up < b.from - 2 || up > b.from + b.high) continue
          // (Fire goes up a wall: over it more is black than beside it.)
          harm.soot = Math.max(harm.soot, Math.min(1, 1.7 * (1 - far / b.r) * (0.75 + 0.5 * h(2))))
        }
        const broken = isLow ? 0.12 + k * 0.6 : 0.03 + k * 0.3
        harm.glass = harm.soot > 0.38 ? 'burnt' : isLow && h(3) < 0.1 + k * 0.42 ? 'boarded' : h(4) < broken ? 'broken' : 'whole'
        if (h(5) < k * (isLow ? 0.5 : 0.2)) harm.holes = 3 + Math.floor(h(6) * 9)
        if (isPlain(p) && isLow && p.y === base && harm.soot < 0.3 && wide > 2 && h(7) < 0.05 + k * 0.16) harm.text = wide > 3.6 ? SPRAYED.large[Math.floor(h(8) * SPRAYED.large.length)] : SPRAYED.small[Math.floor(h(8) * SPRAYED.small.length)]
      }
      return { ...p, harm }
    })
  }

  // ── What stands and lies about ──

  /** By a way in, open or shut, nothing burns: a lit door is one that opens (the light by it is told apart from no other). */
  const isByWayIn = (c: number, { x, z }: { x: number; z: number }) =>
    doors.some((d) => Math.hypot(d.x - x, d.z - z) < DOOR_FREE + d.w / 2) ||
    around(c).some((n) => {
      const [x0, z0] = cornerOf(n)
      return land.fineOf(n)?.pieces.some((p) => (p.kind === 'door' || p.kind === 'gate') && Math.hypot(x0 + (p.ax + p.bx) / 2 - x, z0 + (p.az + p.bz) / 2 - z) < SHUT_FREE + Math.hypot(p.bx - p.ax, p.bz - p.az) / 2)
    })
  const make = kept((c: number): { stands: LeftStand[]; fires: Fire[] } => {
    const [x0, z0] = cornerOf(c)
    const [i, j] = placeOfSquare(c)
    const rnd = rndOf(hash(j + 300, i + 40) + 0.001)
    const k = struckAt(x0 + 8, z0 + 8)
    const stands: LeftStand[] = []
    const fires: Fire[] = []
    const solid: Rect[] = []
    const [cars, lines] = [wrecksNear(c), heldNear(x0 + 8, z0 + 8, 45)]
    const isMine = (x: number, z: number) => x >= x0 && z >= z0 && x < x0 + CHUNK && z < z0 + CHUNK
    for (const l of lines) stands.push(...l.stands.filter((s) => isMine(s.x, s.z)))
    SIGNALS.forEach((s, i) => isMine(s.x, s.z) && stands.push({ ...standAt('signal', s.x, s.z, armOf(s).turn), signal: i }))
    const inStreet = [...cars.map(rectOfWreck), ...parkedNear(x0 + 8, z0 + 8), ...lines.flatMap((l) => l.rects), ...stands.flatMap((s) => (isSpill(s.kind) || !lookOfStand(s.kind).solids ? [] : [rectOf(s.kind, s.x, s.z, s.turn)]))]
    /** Something put down, if there is room for it; whether there was. */
    const put = (kind: StandKind | SpillKind, x: number, z: number, turn = rnd() * TAU, o: { isByLane?: boolean } = {}) => {
      if (!isMine(x, z) || topAt(x, z) === null || isIn(LEFT_ALONE, x, z)) return false
      if (!isSpill(kind)) {
        const rect = rectOf(kind, x, z, turn)
        if (!isLevel(rect) || inPit(x, z, Math.max(rect.w, rect.d) / 2)) return false
        const apart = lookOfStand(kind).solids ? 0.9 : 0.1
        for (const [a, b] of placesIn(rect)) if ([...inStreet, ...solid].some((r) => farFromRect(a, b, r) < apart)) return false
        if (lookOfStand(kind).solids) {
          if (isKeptOpen(rect)) return false
          // (Where a wreck lies in the street, the rest of it is what they get by on.)
          const free = o.isByLane === false || inStreet.some((r) => Math.hypot(r.x - x, r.z - z) < 14) ? 4.8 : LANE_FREE
          for (const [a, b] of placesIn(rect, 0.5)) if (farOfLane(a, b) < free) return false
          solid.push(rect)
        }
      }
      stands.push(standAt(kind, x, z, turn))
      return true
    }
    for (const { kind, x, z, turn } of PUT) {
      if (!isMine(x, z) || topAt(x, z) === null) continue
      stands.push(standAt(kind, x, z, turn))
      if (!isSpill(kind) && lookOfStand(kind).solids) solid.push(rectOf(kind, x, z, turn))
    }
    const some = (n: number) => Math.floor(n + rnd())
    const anywhere = () => [x0 + rnd() * CHUNK, z0 + rnd() * CHUNK] as const
    const by = (x: number, z: number, r: number) => { const [a, far] = [rnd() * TAU, Math.sqrt(rnd()) * r]; return [x + Math.sin(a) * far, z + Math.cos(a) * far] as const }

    // About its cars, those that were parked and those left in the street.
    const { cells } = ground(c)
    const wrecked = cars.filter((w) => isMine(w.x, w.z)).map((w) => ({ x: w.x, y: w.y, z: w.z, isInStreet: true }))
    for (let i = 0; i < cells.length; i++) {
      if ((cells[i] & 63) !== CAR) continue
      const [x, z] = [x0 + Math.floor(i / HEIGHT / CHUNK), z0 + (Math.floor(i / HEIGHT) % CHUNK)]
      if (fateOf(x, z) === 'wreck') wrecked.push({ x, y: i % HEIGHT, z, isInStreet: false })
    }
    const isBare = (x: number, z: number) => topAt(x, z) !== null
    for (const w of wrecked) {
      const [x, z] = [w.x + 0.5, w.z + 0.5]
      const lay = (kind: SpillKind, r: number, turn = rnd() * TAU) => {
        // (By it, where the ground is open: under it nothing is seen.)
        for (let tries = 0; tries < 4; tries++) { const [a, b] = by(x, z, r); if (isBare(a, b) && isMine(a, b)) return put(kind, a, b, turn) }
        return false
      }
      if (isBurntAt(w.x, w.z)) {
        if (rnd() < (w.isInStreet ? 1 : 0.35)) lay('scorch', w.isInStreet ? 0.8 : 2.5)
        if (rnd() < 0.05 + k * (w.isInStreet ? 0.5 : 0.09)) fires.push({ x, y: w.y + 0.55, z, size: 0.55 + rnd() * 0.45, isColumn: false, flame: 0.4 + rnd() * 0.6, isInCar: true })
      } else if (rnd() < (w.isInStreet ? 1 : 0.3)) lay('glass', 2)
      if (rnd() < (w.isInStreet ? 0.6 : 0.12 + k * 0.1)) lay(rnd() < 0.5 ? 'oil' : 'blood', 2.4)
      if (w.isInStreet && rnd() < 0.65) lay('skid', 5)
      if (rnd() < (w.isInStreet ? 0.6 : 0.09)) { const [a, b] = by(x, z, 3.4); put('luggage', a, b) }
    }

    // What fell from its walls, before them.
    const fine = land.fineOf(c)
    if (fine?.pieces.length) {
      const walls = wallsOf(c, fine)
      const base = Math.min(...walls.map((p) => p.y))
      for (const p of walls) {
        const harm = p.harm
        if (!harm || p.isElsewhere) continue
        const wide = Math.hypot(p.bx - p.ax, p.bz - p.az)
        const [nx, nz] = [-(p.bz - p.az) / wide, (p.bx - p.ax) / wide]
        const [x, z] = [x0 + (p.ax + p.bx) / 2, z0 + (p.az + p.bz) / 2]
        const chance = hash(Math.round(x * 5) + p.y, Math.round(z * 5))
const hole = harm.glass === 'burnt' && chance < 0.03 + k * 0.045 ? windowOf(p) : null
        if (hole) {
          // (Over its sill; of a wide one, not all along it.)
          const w = Math.min(hole.to - hole.from, 1.1 + ((chance * 53) % 1) * 1.5)
          const at = (hole.from + w / 2 + ((chance * 71) % 1) * (hole.to - hole.from - w)) / wide - 0.5
          fires.push({ x: x + (p.bx - p.ax) * at, y: p.y + hole.foot, z: z + (p.bz - p.az) * at, size: 0.8 + ((chance * 31) % 0.5), isColumn: false, flame: 0.5 + ((chance * 97) % 0.5), wall: { nx, nz, w } })
        }
        if (p.y > base) continue
        if (harm.soot > 0.45 && chance < 0.45) for (const far of [1.7, 2.3, 3.1]) if (put('rubble', x + nx * far, z + nz * far, Math.atan2(nx, nz) + (rnd() - 0.5) * 0.2)) break
        if (harm.soot > 0.25 && chance < 0.6) put('bricks', x + nx * 2.2, z + nz * 2.2)
        else if (harm.glass === 'broken' && chance < 0.75) put('glass', x + nx * 1.2, z + nz * 1.2)
        if (harm.holes > 6 && chance < 0.7) put('casings', x + nx * (4 + rnd() * 5), z + nz * (4 + rnd() * 5))
      }
    }

    // What burns at the foot of a column of smoke, if that is on the ground.
    for (const { x, z } of COLUMNS) {
      if (!isMine(x, z) || topAt(x, z) === null) continue
      put('rubble', x, z)
      for (const [kind, r] of [['tyres', 1.5], ['tyres', 2], ['bricks', 2.5], ['ash', 2]] as const) for (let tries = 0; tries < 4 && !put(kind, ...by(x, z, r)); tries++);
    }

    // What happened here: a few things that belong together, and more of them the worse it was.
    for (let n = some(k * 2.1); n > 0; n--) {
      const [x, z] = anywhere()
      if (topAt(x, z) === null) continue
      const kind = rnd()
      const about = (what: StandKind | SpillKind, many: number, r: number) => { for (let i = some(many); i > 0; i--) put(what, ...by(x, z, r)) }
      if (kind < 0.3) {
        // Those who fled, and what they could not carry.
        about('luggage', 2.4, 3.5), about('litter', 1.4, 3), about(rnd() < 0.5 ? 'stroller' : 'bike', 0.5, 3), about('trail', 0.35, 2)
      } else if (kind < 0.56) {
        // Those who held out behind whatever there was.
        const turn = rnd() * TAU
        put(isRoad(x, z) || rnd() < 0.5 ? 'sandbagsLow' : 'barricade', x, z, turn)
        about('casings', 2.6, 3), about('blood', 1.6, 3.5), about('covered', 0.5, 4), about('trail', 0.5, 3)
      } else if (kind < 0.74) about('trash', 2.6, 2.6), about('litter', 2, 3.2), about(rnd() < 0.5 ? 'dumpster' : 'cartDown', 0.7, 3)
      else if (kind < 0.88) about('scorch', 1, 0.5), about('tyres', 1.2, 2), about('bricks', 1, 3), about('ash', 1, 2)
      else about('blood', 1.6, 2.5), about('trail', 0.8, 1), about('glass', 0.8, 3), about('cone', 1, 4), about('trestleDown', 0.5, 4)
    }
    // Carts were left about the shops, and lamps stand along the streets with no light in them, a few brought down beside them.
    const isByShop = Math.hypot(x0 - 175, z0 - 630) < 70
    for (let n = isByShop ? some(1.5) : 0; n > 0; n--) put(rnd() < 0.6 ? 'cart' : 'cartDown', ...anywhere())
    if (ways.has(c) && ((i + j) & 1) === 0)
      for (let tries = 0; tries < 14; tries++) {
        const [x, z] = anywhere()
        const near = waysNear(x, z, 7)
        const far = near.reduce((least, w) => Math.min(least, farFromLine(x, z, w)), 7)
        if (far > 6 || far < 2.8 || isRoad(x, z)) continue
        const w = near.reduce((a, b) => (farFromLine(x, z, a) < farFromLine(x, z, b) ? a : b))
        const way = Math.atan2(w.bx - w.ax, w.bz - w.az)
        // (Its arm out over the street.)
        const isRight = (x - w.ax) * (w.bz - w.az) - (z - w.az) * (w.bx - w.ax) > 0
        const over = way + (isRight ? -Math.PI / 2 : Math.PI / 2)
        const h = rnd()
        const what: StandKind = h < 0.06 + k * 0.12 ? 'lampDown' : h > 0.94 ? 'pole' : 'lamp'
        if (put(what, x, z, what === 'lampDown' ? way + (rnd() - 0.5) * 0.7 : over)) break
      }
    // Paper and rubbish, that the wind has brought together.
    for (let i = 0; i < 4; i++) {
      const [x, z] = anywhere()
      const thick = noise(x * 0.09 + 31, z * 0.09)
      if (rnd() < (thick - 0.32) * (0.5 + k * 1.6)) put(rnd() < 0.85 ? 'litter' : 'ash', x, z)
    }
    if (rnd() < k * 0.3) put('dumpster', ...anywhere())
    return { stands, fires: fires.filter((f) => !isByWayIn(c, f)) }
  }, KEPT * 2)

  // ── Dirt and soot on the ground, and on the roofs ──

  /** Those burnt where they were parked, of a square, under the open sky: what is under a roof leaves no mark on it. */
  const burntIn = kept((c: number) => {
    const [x0, z0] = cornerOf(c)
    const { cells } = ground(c)
    const all: { x: number; z: number; r: number; k: number }[] = []
    for (let i = 0; i < cells.length; i++) {
      if ((cells[i] & 63) !== CAR) continue
      const [x, z] = [x0 + Math.floor(i / HEIGHT / CHUNK), z0 + (Math.floor(i / HEIGHT) % CHUNK)]
      if (fateOf(x, z) !== 'wreck' || !isBurntAt(x, z)) continue
      let up = i + 1
      while (up % HEIGHT && !heightOf(cells[up])) up++
      if (!(up % HEIGHT)) all.push({ x: x + 0.5, z: z + 0.5, r: 3.4, k: 0.8 })
    }
    return all
  }, KEPT * 4)
  const grimeOf = kept((c: number): Grime => {
    const [x0, z0] = cornerOf(c)
    const grime = new Float32Array((CHUNK + 1) ** 2 * 2)
    const burnt: { x: number; z: number; r: number; k: number }[] = burnsNear(x0 + 8, z0 + 8).map((b) => ({ x: b.x, z: b.z, r: b.r * 1.15, k: 1 }))
    for (const s of SHELLS) if (Math.hypot(s.x - x0 - 8, s.z - z0 - 8) < 20) burnt.push({ x: s.x, z: s.z, r: s.r * 2.6, k: 0.75 })
    for (const s of COLUMNS) if (Math.hypot(s.x - x0 - 8, s.z - z0 - 8) < 24) burnt.push({ x: s.x, z: s.z, r: 9 * s.size, k: 1 })
    for (const w of wrecksNear(c)) if (isBurntAt(w.x, w.z)) burnt.push({ x: w.x + 0.5, z: w.z + 0.5, r: 5, k: 0.85 })
    burnt.push(...around(c).flatMap(burntIn))
    for (let i = 0; i <= CHUNK; i++)
      for (let k = 0; k <= CHUNK; k++) {
        const [x, z] = [x0 + i, z0 + k]
        const [wide, small] = [noise(x * 0.07 + 13, z * 0.07 + 5), noise(x * 0.31, z * 0.31 + 21)]
        let char = 0
        for (const b of burnt) char = Math.max(char, b.k * Math.min(1, Math.max(0, 1 - Math.hypot(b.x - x, b.z - z) / b.r + (small - 0.5) * 0.5) * 1.5))
        const at = (i * (CHUNK + 1) + k) * 2
        grime[at] = Math.max(0, Math.min(1, (0.28 + struckAt(x, z) * 0.6) * (0.25 + wide * 1.1 + (small - 0.5) * 0.7)))
        grime[at + 1] = Math.max(0, char)
      }
    return grime
  }, KEPT)

  /** Those on what is here of the land. */
  const columns = new Map<number, Fire>()
  const columnOf = ({ x, z, size }: (typeof COLUMNS)[number], n: number): Fire | null => {
    // (On whatever is highest there.)
    const [i, k] = [Math.floor(x), Math.floor(z)]
    const known = columns.get(n)
    if (known || !isInside(i, 0, k) || land.parts?.isReady(chunkOf(i, k)) === false) return known ?? null
    const cells = ground(chunkOf(i, k)).cells
    let y = HEIGHT - 1
    while (y > 0 && !heightOf(cells[inChunk(i, y, k)])) y--
    const column: Fire = { x, y: y + 1, z, size: size * 1.6, isColumn: true, flame: 0.8 }
    columns.set(n, column)
    return column
  }
  return {
    ...land,
    id: `${land.id}+${RUIN}`,
    chunk: (c) => withCars(c, land.chunk(c)),
    // (A lamp or a traffic light may stand by any street.)
    topOf: (c) => Math.max(land.topOf(c), ways.has(c) || signalsIn.has(c) ? Math.min(land.topOf(c) + LAMP_H, LAMPS_TOP) : 0),
    fineOf: (c) => {
      const fine = land.fineOf(c)
      if (!fine) return fine
      const [x0, z0] = cornerOf(c)
      const boxes = fine.boxes.filter(({ under: [x, , z] }) => !SIGNALS_BEFORE.has(`${x0 + x},${z0 + z}`))
      return { ...fine, boxes, pieces: fine.pieces.length ? wallsOf(c, fine) : fine.pieces }
    },
    pitsOf: pits,
    grimeOf,
    standsOf: (c) => [...(land.standsOf?.(c) ?? []), ...make(c).stands],
    firesOf: (c) => make(c).fires,
    get columns() {
      return COLUMNS.flatMap((c, n) => columnOf(c, n) ?? [])
    },
  }
}
