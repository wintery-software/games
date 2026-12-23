// The planes that stand at the airfield by the town: where each is, and what kind, as they stood in an aerial photograph
// of 2024 (USDA NAIP, in the public domain). They are put on the land as it is opened, in cells of their own, so that
// all go round them; each is drawn from its middle, by planeModel.ts.

import { chunkOf, HEIGHT, inChunk, isInside } from './grid'
import { GROWTHS, heightOf } from './kinds'
import type { Land } from './land'

/** From where the front edge of a wing meets the body, or the foot of the fin: how far before the plane's middle (m); how deep it is there and at its tip, how far back the tip is, how high it is, and how much higher at the tip. */
type Wing = { z: number; root: number; tip: number; back: number; y: number; up: number }
/** A plane's measures (m): its length and span, its body's half width and how high its middle is; how high the fin's top is, and how wide the tail's wings, on top of it (`isT`) or at its foot. */
export type PlaneShape = {
  l: number
  span: number
  r: number
  y: number
  wing: Wing
  fin: { z: number; root: number; tip: number; back: number; top: number }
  tail: { span: number; isT: boolean }
  /** Its engines: how far to each side, before the middle and high; how thick (half) and long. With `propR`, each has a propeller so long. */
  engine: { x: number; y: number; z: number; r: number; l: number; propR?: number }
}
/** A large business jet, a middling one, a light one, a twin with propellers, and a small one with its wings over it. */
export const PLANES = {
  large: { l: 29.4, span: 28.4, r: 1.25, y: 2.7, wing: { z: 3.4, root: 6.6, tip: 1.6, back: 8, y: 1.75, up: 0.9 }, fin: { z: -8.2, root: 5, tip: 2.9, back: 3.6, top: 7.7 }, tail: { span: 10.4, isT: true }, engine: { x: 2.2, y: 3.3, z: -7, r: 0.78, l: 4.4 } },
  middling: { l: 20.4, span: 19.2, r: 1.05, y: 2.2, wing: { z: 2.6, root: 4.4, tip: 1.3, back: 4.4, y: 1.4, up: 0.7 }, fin: { z: -5.6, root: 3.6, tip: 2.1, back: 2.6, top: 6.1 }, tail: { span: 7.2, isT: true }, engine: { x: 1.8, y: 2.7, z: -4.8, r: 0.58, l: 3.2 } },
  light: { l: 13.6, span: 13.6, r: 0.78, y: 1.65, wing: { z: 1.4, root: 2.6, tip: 1.1, back: 1.2, y: 1.05, up: 0.5 }, fin: { z: -3.7, root: 2.4, tip: 1.4, back: 1.7, top: 4.3 }, tail: { span: 5, isT: true }, engine: { x: 1.25, y: 2.05, z: -2.9, r: 0.38, l: 2.1 } },
  twin: { l: 13.3, span: 15, r: 0.76, y: 1.9, wing: { z: 1.5, root: 2.5, tip: 1.1, back: 0.6, y: 1.35, up: 0.7 }, fin: { z: -3.6, root: 2.5, tip: 1.5, back: 1.3, top: 4.4 }, tail: { span: 5.4, isT: true }, engine: { x: 2.7, y: 1.6, z: 1.1, r: 0.4, l: 3.6, propR: 1.15 } },
  small: { l: 8.2, span: 10.8, r: 0.56, y: 1.3, wing: { z: 1.5, root: 1.6, tip: 1.15, back: 0.12, y: 2.05, up: 0.15 }, fin: { z: -2.6, root: 1.2, tip: 0.7, back: 0.7, top: 2.7 }, tail: { span: 3.4, isT: false }, engine: { x: 0, y: 1.25, z: 3.3, r: 0.4, l: 1.2, propR: 0.95 } },
} as const satisfies Record<string, PlaneShape>
export type PlaneKind = keyof typeof PLANES
const KINDS = Object.keys(PLANES) as PlaneKind[]
/** How each is painted. */
export const LIVERIES = ['plain', 'blue', 'dark', 'red'] as const
export type Livery = (typeof LIVERIES)[number]

type Parked = { kind: PlaneKind; livery: Livery; x: number; z: number; /** The way its nose is. */ dx: number; dz: number }
const parked = (kind: PlaneKind, all: [x: number, z: number, dx: number, dz: number, livery?: Livery][]): Parked[] => all.map(([x, z, dx, dz, livery = 'plain']) => ({ kind, livery, x, z, dx, dz }))
export const PARKED: readonly Parked[] = [
  ...parked('large', [
    [614.8, 31.2, 102, -60],
    [597.6, 87.9, -20, 97, 'blue'],
    [891.4, 77.2, 95, 25],
  ]),
  ...parked('middling', [
    [559.4, 80.1, 20, -75],
    [574.2, 83.2, -20, 72, 'red'],
    [736.2, 64.2, -18, 75, 'blue'],
    [714.1, 95.7, -10, 67],
    [761.9, 109.2, -19, 80],
    [663.4, 192.4, 36, 53, 'blue'],
    [374.4, 12.6, 22, -85, 'red'],
  ]),
  ...parked('light', [
    [608, 65.8, 48, 18, 'blue'],
    [584.3, 91, -8, 50],
    [736.7, 107.6, -14, 52],
    [405.5, 10.5, -10, 70, 'dark'],
  ]),
  ...parked('twin', [
    [830.3, 135.5, -10, 48, 'blue'],
    [714.6, 204.1, 44, -2],
    [721.1, 231.4, -12, -28, 'red'],
  ]),
  ...parked('small', [
    [833.7, 120.1, -28, -3, 'blue'],
    [895.3, 138.6, 30, 15],
    [648.8, 203.6, 15, -12, 'blue'],
    [660, 208.8, 0, 17, 'red'],
    [716.7, 190.3, 27, -2, 'red'],
    [708.6, 219.7, 19, 0],
    [233.7, 34.6, 38, 5],
  ]),
]

// ── In cells ──
//
// The cell at its middle says which it is and the way it faces; those round it, that something of it is there.

const TURNS = 32
const BODY = GROWTHS.planeBody.id
/** A body narrower than this (half, m) would have gaps in its cells. */
const NARROWEST = 0.72
const headingCell = ({ dx, dz }: Parked) => ((Math.round((Math.atan2(dx, dz) * TURNS) / (Math.PI * 2)) % TURNS) + TURNS) % TURNS
const planeCell = (p: Parked) => GROWTHS.plane.id | (KINDS.indexOf(p.kind) << 6) | (LIVERIES.indexOf(p.livery) << 9) | (headingCell(p) << 11)
/** Which plane a cell is the middle of (its way: kinds.ts headingOf). */
export const planeOf = (cell: number): { kind: PlaneKind; livery: Livery } => ({ kind: KINDS[(cell >> 6) & 7] ?? 'small', livery: LIVERIES[(cell >> 9) & 3] })

/** What of a plane is over a place `along` it from its middle and `across`: from the ground up to a height, or at one height only (cells over its foot); null: nothing. */
export function overOf(kind: PlaneKind, along: number, across: number): { from: number; to: number } | null {
  const { l, span, r, y, wing, fin, engine }: PlaneShape = PLANES[kind]
  const side = Math.abs(across)
  const finTop = Math.floor(fin.top)
  if (Math.abs(along) < l / 2 && side < Math.max(r, NARROWEST)) return { from: 0, to: along < fin.z - 0.5 && along > fin.z - fin.root - fin.back && side < NARROWEST ? finTop : Math.round(y + r) }
  if (engine.x && Math.abs(side - engine.x) < engine.r + 0.1 && Math.abs(along - engine.z) < engine.l / 2) return { from: 1, to: Math.round(engine.y + engine.r) }
  const k = side / (span / 2)
  if (k > 1) return null
  const front = wing.z - wing.back * k
  // (A tip narrower than a cell still takes one.)
  const deep = Math.max(1.1, wing.root + (wing.tip - wing.root) * k)
  return along < front + 0.1 && along > front - deep ? { from: Math.floor(wing.y), to: Math.floor(wing.y) + 1 } : null
}

/** The land with its planes on it: only where nothing is. */
export function parkPlanes(land: Land): Land {
  /** For each square: the columns something of a plane is over, and how high (cells). */
  const squares = new Map<number, { x: number; z: number; from: number; to: number; isDown: boolean; cell: number }[]>()
  const tops = new Map<number, number>()
  const wide = new Map<number, number>()
  for (const p of PARKED) {
    const [mx, mz] = [Math.floor(p.x), Math.floor(p.z)]
    const cells = land.chunk(chunkOf(mx, mz))
    let foot = HEIGHT - 1
    while (foot > 0 && !heightOf(cells[inChunk(mx, foot - 1, mz)])) foot--
    const heading = (headingCell(p) * Math.PI * 2) / TURNS
    const [sin, cos] = [Math.sin(heading), Math.cos(heading)]
    const { l, span } = PLANES[p.kind]
    const reach = Math.ceil(Math.max(l, span) / 2) + 1
    wide.set(chunkOf(mx, mz), Math.max(wide.get(chunkOf(mx, mz)) ?? 0, reach))
    for (let x = mx - reach; x <= mx + reach; x++)
      for (let z = mz - reach; z <= mz + reach; z++) {
        if (!isInside(x, 0, z)) continue
        const [dx, dz] = [x - mx, z - mz]
        const over = overOf(p.kind, dx * sin + dz * cos, dx * cos - dz * sin)
        if (!over) continue
        const c = chunkOf(x, z)
        if (!squares.has(c)) squares.set(c, [])
        squares.get(c)!.push({ x, z, from: foot + over.from, to: foot + over.to, isDown: !over.from, cell: x === mx && z === mz ? planeCell(p) : BODY })
        tops.set(c, Math.max(tops.get(c) ?? 0, foot + over.to))
      }
  }
  return {
    ...land,
    topOf: (c) => Math.max(land.topOf(c), tops.get(c) ?? 0),
    wideOf: (c) => wide.get(c) ?? 0,
    chunk: (c) => {
      const cells = land.chunk(c)
      for (const { x, z, from, to, isDown, cell } of squares.get(c) ?? []) {
        const column = inChunk(x, 0, z)
        for (let y = from; y < to; y++) if (!cells[column + y]) cells[column + y] = cell !== BODY && y === from ? cell : BODY
        // (Where the ground is lower there, down to it.)
        if (isDown) for (let y = from - 1; y > 0 && !cells[column + y]; y--) cells[column + y] = BODY
      }
      return cells
    },
  }
}
