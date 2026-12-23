// A parked plane, its nose to +z, by its measures (planes.ts): a round body drawn out along its length, wings and a
// tail of real thickness, engines, propellers and wheels, each in its own plain colours.

import type { Builder } from './model'
import { planeOf, PLANES, type Livery, type PlaneKind, type PlaneShape } from './planes'

type Point = readonly [x: number, y: number, z: number]
type Loop = Point[]

/** The body, what runs along its side, its tail, and the wings. */
const PAINTS: Record<Livery, { body: string; line: string; tail: string; wing: string }> = {
  plain: { body: '#eceded', line: '#a9b0b6', tail: '#eceded', wing: '#e4e6e7' },
  blue: { body: '#f0f1f1', line: '#2c4a78', tail: '#2c4a78', wing: '#e4e6e7' },
  dark: { body: '#22314d', line: '#c3c8cc', tail: '#22314d', wing: '#22314d' },
  red: { body: '#f0eeea', line: '#9c2f2c', tail: '#f0eeea', wing: '#e4e6e7' },
}
const GLASS = '#232c34'
const METAL = '#b4babf'
const INSIDE = '#2a2e33'
const RUBBER = '#1f2022'
/** A body is round by so many sides; the body's own, from its right over the top. */
const SIDES = 16

const less = (a: Point, b: Point): Point => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const cross = (a: Point, b: Point): Point => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const dot = (a: Point, b: Point) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const middle = (all: readonly Point[]): Point => [0, 1, 2].map((i) => all.reduce((s, p) => s + p[i], 0) / all.length) as unknown as Point

/** A skin over loops of as many points each, one after another, closed at both ends; round (`isRound`), or with edges. `toneOf`: the colour of the k-th side after the i-th loop. */
function skin(b: Builder, loops: Loop[], toneOf: (i: number, k: number) => string, isRound = false) {
  const n = loops[0].length
  const mids = loops.map(middle)
  const out = (p: Point, q: Point, r: Point, from: Point) => {
    const face = cross(less(q, p), less(r, p))
    return { face, isOut: dot(face, less(middle([p, q, r]), from)) >= 0 }
  }
  const tri = (c: string, [p, q, r]: Point[], from: Point, round?: Point[]) => {
    const { face, isOut } = out(p, q, r, from)
    if (Math.hypot(...face) < 1e-9) return
    const normal: Point = isOut ? face : [-face[0], -face[1], -face[2]]
    const [u, v, w] = round ?? [normal, normal, normal]
    b.faces(c, isOut ? [...p, ...q, ...r] : [...p, ...r, ...q], isOut ? [...u, ...v, ...w] : [...u, ...w, ...v])
  }
  /** Which way the skin faces at a point of it. */
  const normalAt = (i: number, k: number): Point => {
    const [back, on] = [loops[Math.max(0, i - 1)][k], loops[Math.min(loops.length - 1, i + 1)][k]]
    const v = cross(less(on, back), less(loops[i][(k + 1) % n], loops[i][(k + n - 1) % n]))
    return dot(v, less(loops[i][k], mids[i])) < 0 ? [-v[0], -v[1], -v[2]] : v
  }
  for (let i = 0; i + 1 < loops.length; i++) {
    const from = middle([mids[i], mids[i + 1]])
    for (let k = 0; k < n; k++) {
      const j = (k + 1) % n
      const [p, q, r, s] = [loops[i][k], loops[i][j], loops[i + 1][j], loops[i + 1][k]]
      const round = isRound ? [normalAt(i, k), normalAt(i, j), normalAt(i + 1, j), normalAt(i + 1, k)] : null
      const c = toneOf(i, k)
      tri(c, [p, q, r], from, round ? [round[0], round[1], round[2]] : undefined)
      tri(c, [p, r, s], from, round ? [round[0], round[2], round[3]] : undefined)
    }
  }
  for (const [i, beside] of [[0, 1], [loops.length - 1, loops.length - 2]]) for (let k = 0; k < n; k++) tri(toneOf(Math.min(i, loops.length - 2), k), [mids[i], loops[i][k], loops[i][(k + 1) % n]], mids[beside])
}

const ringAt = (x: number, y: number, z: number, w: number, h = w): Loop => Array.from({ length: SIDES }, (_, k) => [x + Math.cos((k / SIDES) * Math.PI * 2) * w, y + Math.sin((k / SIDES) * Math.PI * 2) * h, z])

/** The body: along it from the nose (0) to the tail (1), how thick it is, and how much its middle is lowered or raised (both times its half width). */
const JET: [at: number, k: number, up: number][] = [
  [0, 0.05, -0.3], [0.012, 0.28, -0.27], [0.035, 0.52, -0.2], [0.065, 0.72, -0.13], [0.09, 0.84, -0.08], [0.125, 0.95, -0.02], [0.16, 1, 0], [0.62, 1, 0], [0.72, 0.94, 0.05], [0.81, 0.77, 0.18], [0.9, 0.5, 0.36], [0.97, 0.25, 0.5], [1, 0.1, 0.56],
]
const LITTLE: typeof JET = [
  [0, 0.45, -0.15], [0.03, 0.72, -0.13], [0.16, 0.86, -0.1], [0.2, 0.9, -0.05], [0.27, 1.04, 0.14], [0.45, 1.06, 0.16], [0.56, 0.9, 0.12], [0.7, 0.62, 0.12], [0.85, 0.4, 0.16], [1, 0.14, 0.24],
]
function body(b: Builder, kind: PlaneKind, { l, r, y }: PlaneShape, paint: (typeof PAINTS)[Livery]) {
  const rings = kind === 'small' ? LITTLE : JET
  const loops = rings.map(([at, k, up]) => ringAt(0, y + up * r, l / 2 - at * l, k * r))
  // (Its sides go round from the right by the top: 0–7 over the middle, 8–15 under it.)
  const isPane = (i: number, k: number) => (kind === 'small' ? (i === 3 && k > 0 && k < 7) || (i === 4 && (k < 2 || (k > 5 && k < 8))) : (i === 3 && k >= 1 && k <= 6) || (i === 4 && (k === 1 || k === 6)))
  skin(b, loops, (i, k) => (isPane(i, k) ? GLASS : (k === 15 || k === 8) && i > 1 ? paint.line : paint.body), true)
  // The cabin's windows.
  if (kind === 'small') return
  const [from, to] = [l * 0.27, -l * 0.1]
  const n = kind === 'large' ? 8 : kind === 'middling' ? 6 : 5
  const [up, high] = [0.34 * r, kind === 'large' ? 0.42 : 0.34]
  const out = Math.sqrt(r * r - up * up) - 0.02
  for (const side of [-1, 1]) for (let i = 0; i < n; i++) b.part('box', GLASS, side * out, y + up, from + ((to - from) * i) / (n - 1), 0.06, high, high * 0.8, 0, 0, side * 0.32, 0, 0)
}

/** A slice of a wing: thick near its front, thin behind. `at`: its front edge; `out`: the way it is thick. */
const slice = (at: Point, deep: number, thick: number, out: 'y' | 'x'): Loop => [[0, 0], [0.12, 0.38], [0.4, 0.5], [1, 0.06], [1, -0.06], [0.4, -0.38], [0.12, -0.3]].map(([back, up]) => (out === 'y' ? [at[0], at[1] + up * thick, at[2] - back * deep] : [at[0] + up * thick, at[1], at[2] - back * deep]))

function wings(b: Builder, kind: PlaneKind, s: PlaneShape, paint: (typeof PAINTS)[Livery]) {
  const { wing, fin, tail, span, r, y } = s
  const half = span / 2
  const isOver = wing.y > y + r * 0.9
  for (const side of [-1, 1]) {
    const at = (k: number): Loop => slice([side * half * k, wing.y + wing.up * k, wing.z - wing.back * k], wing.root + (wing.tip - wing.root) * k, (wing.root + (wing.tip - wing.root) * k) * 0.13, 'y')
    skin(b, [at(isOver ? 0 : 0.04), at(0.5), at(1)], () => paint.wing)
    // The tips of a jet's wings turned up.
    if (kind === 'large' || kind === 'middling') {
      const tip = at(1)[0]
      const high = kind === 'large' ? 1.5 : 1.1
      skin(b, [slice(tip, wing.tip, 0.12, 'x'), slice([tip[0] + side * 0.32, tip[1] + high, tip[2] - wing.tip * 0.75], wing.tip * 0.45, 0.06, 'x')], () => paint.tail)
    }
    if (isOver) b.beam([side * r * 0.9, y - r * 0.55, wing.z - 0.5], [side * half * 0.48, wing.y - 0.02, wing.z - 0.6], 0.08, paint.wing)
    // The tail's own.
    const top = tail.isT ? fin.top - 0.12 : y + r * 0.25
    const front = tail.isT ? fin.z - fin.back + 0.25 : fin.z - 0.1
    const deep = tail.isT ? fin.tip * 0.92 : fin.root * 0.85
    const of = (k: number): Loop => slice([(side * tail.span * k) / 2, top, front - deep * 0.55 * k], deep * (1 - 0.5 * k), deep * (1 - 0.5 * k) * 0.1, 'y')
    skin(b, [of(0), of(1)], () => paint.body)
  }
  skin(b, [slice([0, y + r * 0.35, fin.z + 0.35], fin.root * 1.12, 0.3, 'x'), slice([0, y + r * 1.1, fin.z - 0.25], fin.root * 0.96, 0.26, 'x'), slice([0, fin.top, fin.z - fin.back], fin.tip, 0.17, 'x')], () => paint.tail)
}

function engines(b: Builder, kind: PlaneKind, { engine, y, r, wing }: PlaneShape, paint: (typeof PAINTS)[Livery]) {
  const { x, y: ey, z, r: er, l, propR } = engine
  for (const side of x ? [-1, 1] : [1]) {
    const at = (k: number, w: number) => ringAt(side * x, ey, z + l * (0.5 - k), er * w)
    if (!propR) {
      // Its cowl, a lip of bare metal round the dark of its mouth, and the pipe behind.
      const loops = [at(0.05, 0.72), at(0, 0.8), at(0.02, 0.92), at(0.12, 1), at(0.6, 0.98), at(0.86, 0.76), at(0.87, 0.62), at(1, 0.5)]
      skin(b, loops, (i) => (i < 2 ? METAL : i > 4 ? '#7d848a' : paint.body), true)
      b.part('tube', INSIDE, side * x, ey, z + l * 0.451, er * 0.72, 0.02, er * 0.72, Math.PI / 2, 0, 0, 0, 0)
      b.part('tube', INSIDE, side * x, ey, z - l * 0.505, er * 0.42, 0.02, er * 0.42, Math.PI / 2, 0, 0, 0, 0)
      // What holds it to the body.
      b.box(x - r * 0.8, 0.16, l * 0.5, paint.body, side * ((x + r * 0.6) / 2), ey - 0.12, z - l * 0.04, 0, 0)
      continue
    }
    if (x) {
      skin(b, [at(0, 0.5), at(0.06, 0.8), at(0.25, 1), at(0.6, 0.95), at(1, 0.3)], () => paint.body, true)
      b.box(0.24, 0.16, 0.5, INSIDE, side * x, ey - er * 0.95, z + l * 0.36, 0, 0)
    }
    const nose = x ? z + l / 2 : z + l / 2 + 0.2
    b.part('cone', METAL, side * x, ey, nose + 0.16, er * 0.42, 0.42, er * 0.42, Math.PI / 2, 0, 0, 0, 0)
    const blades = x ? 4 : 2
    for (let i = 0; i < blades; i++) {
      const way = (i / blades) * Math.PI * 2 + 0.5
      b.part('box', '#33373b', side * x + Math.sin(way) * propR * 0.55, ey + Math.cos(way) * propR * 0.55, nose + 0.06, 0.15, propR * 0.9, 0.05, 0, 0.35, -way, 0, 0)
    }
  }
  // The wheels: one leg before, one under each wing.
  const isLittle = kind === 'small'
  const w = kind === 'large' ? 0.42 : kind === 'middling' ? 0.34 : isLittle ? 0.2 : 0.27
  const front = kind === 'small' ? 2.5 : (PLANES[kind].l / 2) * 0.76
  const main = wing.z - wing.root * 0.72
  const wide = kind === 'large' ? 2.3 : kind === 'middling' ? 1.7 : x && propR ? x : 1.25
  for (const [lx, lz, top, n] of [[0, front, y - r * 0.7, isLittle ? 1 : 2], [-wide, main, isLittle ? y - r * 0.6 : wing.y, isLittle ? 1 : 2], [wide, main, isLittle ? y - r * 0.6 : wing.y, isLittle ? 1 : 2]]) {
    b.beam([isLittle ? lx * 0.35 : lx, top, lz], [lx, w, lz], 0.1, METAL)
    for (let i = 0; i < n; i++) b.part('tube', RUBBER, lx + (n > 1 ? (i - 0.5) * w * 0.9 : 0), w * 0.9, lz, w * 0.9, w * 0.55, w * 0.9, 0, 0, Math.PI / 2, 0, 0)
  }
}

/** The plane a cell is the middle of. */
export function buildPlane(b: Builder, cell: number) {
  const { kind, livery } = planeOf(cell)
  const paint = PAINTS[livery]
  body(b, kind, PLANES[kind], paint)
  wings(b, kind, PLANES[kind], paint)
  engines(b, kind, PLANES[kind], paint)
}
