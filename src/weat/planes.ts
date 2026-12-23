// The planes that stand at the airfield by the town: where each is, and what kind, as they stood in an aerial photograph
// of 2024 (USDA NAIP, in the public domain), and what of it is where. They are put on the land as it is opened
// (parkPlanes.ts); each is drawn from its middle, by planeModel.ts, and is in the way as it is drawn (grid.ts).

import { GROWTHS } from './kinds'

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

export const TURNS = 32
/** The way a plane faces, of so many. */
export const headingCell = ({ dx, dz }: Parked) => ((Math.round((Math.atan2(dx, dz) * TURNS) / (Math.PI * 2)) % TURNS) + TURNS) % TURNS
export const planeCell = (p: Parked) => GROWTHS.plane.id | (KINDS.indexOf(p.kind) << 6) | (LIVERIES.indexOf(p.livery) << 9) | (headingCell(p) << 11)
/** Which plane a cell is the middle of (its way: kinds.ts headingOf). */
export const planeOf = (cell: number): { kind: PlaneKind; livery: Livery } => ({ kind: KINDS[(cell >> 6) & 7] ?? 'small', livery: LIVERIES[(cell >> 9) & 3] })

// ── What of it is where ──

/** The body: along it from the nose (0) to the tail (1), how thick it is, and how much its middle is lowered or raised (both times its half width). */
type Rings = readonly (readonly [at: number, k: number, up: number])[]
const JET: Rings = [
  [0, 0.05, -0.3], [0.012, 0.28, -0.27], [0.035, 0.52, -0.2], [0.065, 0.72, -0.13], [0.09, 0.84, -0.08], [0.125, 0.95, -0.02], [0.16, 1, 0], [0.62, 1, 0], [0.72, 0.94, 0.05], [0.81, 0.77, 0.18], [0.9, 0.5, 0.36], [0.97, 0.25, 0.5], [1, 0.1, 0.56],
]
const LITTLE: Rings = [
  [0, 0.45, -0.15], [0.03, 0.72, -0.13], [0.16, 0.86, -0.1], [0.2, 0.9, -0.05], [0.27, 1.04, 0.14], [0.45, 1.06, 0.16], [0.56, 0.9, 0.12], [0.7, 0.62, 0.12], [0.85, 0.4, 0.16], [1, 0.14, 0.24],
]
export const ringsOf = (kind: PlaneKind) => (kind === 'small' ? LITTLE : JET)
/** How thick a wing is, of how deep it is there. */
export const WING_T = 0.13
export const TAIL_T = 0.1
/** A slice of a wing: how far behind its front edge (of its depth), and how high over its middle its top and its underside are (of its thickness). */
export const SLICE = [[0, 0, 0], [0.12, 0.38, -0.3], [0.4, 0.5, -0.38], [1, 0.06, -0.06]] as const
/** Whether its wings lie over its body, each held up by a strut. */
export const isHighWing = ({ wing, r, y }: PlaneShape) => wing.y > y + r * 0.9
/** The tail's wings: how high, where their front edge is and how deep they are at the fin, and how far back and how deep at their tips (of that depth). */
export const tailOf = ({ tail, fin, y, r }: PlaneShape) => ({
  y: tail.isT ? fin.top - 0.12 : y + r * 0.25,
  front: tail.isT ? fin.z - fin.back + 0.25 : fin.z - 0.1,
  deep: tail.isT ? fin.tip * 0.92 : fin.root * 0.85,
  back: 0.55,
  tip: 0.5,
})
/** Its wheels, one leg before and one under each wing: where each leg is, how high it begins, how many wheels it has, and how large they are (each `r` = 0.9 of it, 0.55 of it wide). */
export function wheelsOf(kind: PlaneKind) {
  const { l, r, y, wing, engine }: PlaneShape = PLANES[kind]
  const isLittle = kind === 'small'
  const size = kind === 'large' ? 0.42 : kind === 'middling' ? 0.34 : isLittle ? 0.2 : 0.27
  const wide = kind === 'large' ? 2.3 : kind === 'middling' ? 1.7 : engine.x && engine.propR ? engine.x : 1.25
  const main = { z: wing.z - wing.root * 0.72, top: isLittle ? y - r * 0.6 : wing.y, n: isLittle ? 1 : 2 }
  return { size, legs: [{ x: 0, z: isLittle ? 2.5 : (l / 2) * 0.76, top: y - r * 0.7, n: isLittle ? 1 : 2 }, { x: -wide, ...main }, { x: wide, ...main }] }
}

/** The value between those of the two of `all` (by their first) that `at` is between. */
function between(all: readonly (readonly number[])[], at: number, i: number) {
  const n = Math.max(1, all.findIndex((v) => v[0] >= at))
  const [a, b] = [all[n - 1], all[n]]
  return a[i] + ((b[i] - a[i]) * (at - a[0])) / (b[0] - a[0])
}
/** A round body's top is stood on as if it were this flat (of its half width). */
const FLAT = 0.95
/** What is thinner is in the way as if it were so thick (half, m): no one stands with it in them. */
const THINNEST = 0.13

/** From where to where something of a plane is over a place `along` it from its middle and `across` (m over its foot), as it is drawn (planeModel.ts). */
export function spansOver(kind: PlaneKind, along: number, across: number): [from: number, to: number][] {
  const s: PlaneShape = PLANES[kind]
  const { l, span, r, y, wing, fin, tail, engine } = s
  const side = Math.abs(across)
  const spans: [number, number][] = []
  if (side > span / 2 || Math.abs(along) > l / 2 + 2) return spans
  const round = (off: number, thick: number, middle: number) => {
    if (off >= thick) return
    const half = Math.sqrt(thick * thick - off * off)
    spans.push([middle - half, middle + Math.min(half, thick * FLAT)])
  }
  const slice = (front: number, deep: number, middle: number, thick: number) => {
    const back = (front - along) / deep
    if (back >= 0 && back <= 1) spans.push([middle + between(SLICE, back, 2) * thick, middle + between(SLICE, back, 1) * thick])
  }
  const at = 0.5 - along / l
  if (at >= 0 && at <= 1) round(side, between(ringsOf(kind), at, 1) * r, y + between(ringsOf(kind), at, 2) * r)
  // The wings, and the tail's.
  const k = side / (span / 2)
  const deep = wing.root + (wing.tip - wing.root) * k
  slice(wing.z - wing.back * k, deep, wing.y + wing.up * k, deep * WING_T)
  const t = tailOf(s)
  const tk = side / (tail.span / 2)
  if (tk <= 1) slice(t.front - t.deep * t.back * tk, t.deep * (1 - t.tip * tk), t.y, t.deep * (1 - t.tip * tk) * TAIL_T)
  // The fin leans back: over a place, it is from where its front edge passes to where its rear one does.
  if (side < 0.15) {
    const [low, high] = [y + r * 0.35, fin.top]
    const [front, rear] = [[fin.z + 0.35, fin.z - fin.back], [fin.z + 0.35 - fin.root * 1.12, fin.z - fin.back - fin.tip]]
    const to = Math.min(1, (front[0] - along) / (front[0] - front[1]))
    const from = Math.max(0, (rear[0] - along) / (rear[0] - rear[1]))
    if (to > from) spans.push([low + (high - low) * from, low + (high - low) * to])
  }
  if (engine.x) {
    if (Math.abs(along - engine.z) < engine.l / 2) round(Math.abs(side - engine.x), engine.r, engine.y)
    if (!engine.propR && side < engine.x && side > r * 0.6 && Math.abs(along - engine.z + engine.l * 0.04) < engine.l * 0.25) spans.push([engine.y - 0.2, engine.y - 0.04])
  }
  if (isHighWing(s) && Math.abs(along - wing.z + 0.55) < THINNEST) {
    const [from, to] = [r * 0.9, (span / 2) * 0.48]
    const up = y - r * 0.55 + ((wing.y - y + r * 0.55) * (side - from)) / (to - from)
    if (side > from && side < to) spans.push([up - 0.08, up + 0.08])
  }
  const { size, legs } = wheelsOf(kind)
  for (const { x, z, top, n } of legs) {
    const [off, before] = [Math.abs(across - x), Math.abs(along - z)]
    if (off < Math.max(THINNEST, size * (n > 1 ? 0.725 : 0.275)) && before < size * 0.9) spans.push([0, size * 1.8])
    if (off < THINNEST && before < THINNEST) spans.push([0, top])
  }
  return spans
}
