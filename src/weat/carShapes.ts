// What the finely made cars are built with (carDesigns.ts tells each of them, carBody.ts puts one together): a body drawn
// as a line round it seen from above, and how far each height of it lies in from that line; all else on it (lamps, gaps,
// trim) is laid on the same surface. What has struck it bends all of it alike, before it is turned into triangles.
//
// Each is told once and made two ways: finely (carFine.ts), for the pictures the cars are painted with (carSkin.ts); and,
// with those on it, of as few shapes as its outline takes (carBody.ts), as the game draws it.
//
// Its front to +z, its left to +x, as the cars go (cars.ts).

import * as T from 'three'

import type { SkinState } from './carFine'
import { type Skin, skinAt, type SkinView, viewOf } from './carSkin'
import type { Builder } from './model'

export type Corner = readonly [x: number, y: number, z: number]
export type Flat = readonly [a: number, b: number]
/** One, or one of where it is (the middle of each face). */
export type Colour = string | ((at: Corner) => string)

/** Two faces that meet at less than this are one round one (the cosine of it). */
const ROUND = Math.cos(0.7)
const minus = (a: Corner, b: Corner): Corner => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const cross = (a: Corner, b: Corner): Corner => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const dot = (a: Corner, b: Corner) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const long = (a: Corner): Corner => {
  const l = Math.hypot(...a) || 1
  return [a[0] / l, a[1] / l, a[2] / l]
}
export const mixed = (a: number, b: number, k: number) => a + (b - a) * k
/** What a line through some points, by their first, is at `at`. */
export const along = (points: readonly Flat[], at: number) => {
  let i = 1
  while (i < points.length - 1 && points[i][0] < at) i++
  const [[a, p], [b, q]] = [points[i - 1], points[i]]
  return a === b ? q : mixed(p, q, Math.max(0, Math.min(1, (at - a) / (b - a))))
}

/** Turned about a line through `at`, across the car (`x`) or upright (`y`). */
export const hinge = (at: Corner, axis: 'x' | 'y', by: number) => {
  const [c, s] = [Math.cos(by), Math.sin(by)]
  return ([x, y, z]: Corner): Corner => {
    const [dx, dy, dz] = [x - at[0], y - at[1], z - at[2]]
    return axis === 'x' ? [x, at[1] + dy * c - dz * s, at[2] + dy * s + dz * c] : [at[0] + dx * c + dz * s, y, at[2] - dx * s + dz * c]
  }
}

export class CarMaker {
  private places: ((p: Corner) => Corner)[] = []
  /** The pictures what is made now is painted with, and in which state it shows it; null: it has its colour alone. */
  state: SkinState | null = null
  /** `bend`: where each point of it has been pushed to. `skin`: the pictures of it. */
  constructor(
    readonly b: Builder,
    private readonly bend: (p: Corner) => Corner = (p) => p,
    private readonly skin: Skin | null = null,
  ) {}
  /** The picture it is painted with, if not the one that shows best what faces its way. */
  view: SkinView | null = null
  /** It is seen from its side or its ends, however much it leans. */
  isUpright = false
  /** How much light it gives of its own (Builder). */
  glow = 0
  /** What `f` makes, painted so. */
  as(state: SkinState | null, f: () => void) {
    const was = this.state
    this.state = state
    f()
    this.state = was
  }
  /** What `f` makes, moved with something that swings. */
  moved(place: (p: Corner) => Corner, f: () => void) {
    this.places.push(place)
    f()
    this.places.pop()
  }
  /** `own`: the same corners before anything was bent, by which it is painted. */
  private put(to: Builder, c: Colour, at: readonly Corner[], normal: readonly Corner[], own: readonly Corner[], state = this.state) {
    let [p, n] = [at, normal]
    for (const place of this.places.toReversed()) {
      n = n.map((v, i) => minus(place([p[i][0] + v[0], p[i][1] + v[1], p[i][2] + v[2]]), place(p[i])))
      p = p.map(place)
    }
    const mid = (i: 0 | 1 | 2) => (at[0][i] + at[1][i] + at[2][i]) / 3
    let skin: number[] | undefined
    if (this.skin && state) {
      const flat = long(cross(minus(own[1], own[0]), minus(own[2], own[0])))
      const s = normal.reduce((sum, v) => sum + dot(v, flat), 0) < 0 ? -1 : 1
      const view = this.view ?? viewOf([flat[0] * s, this.isUpright ? 0 : flat[1] * s, flat[2] * s])
      skin = own.flatMap((q) => skinAt(this.skin!, state, view, q))
    }
    to.faces(typeof c === 'string' ? c : c([mid(0), mid(1), mid(2)]), p.flat(), n.flat(), this.glow, skin)
  }
  /** A surface through rows of points, round where it turns a little; it faces away from `from`. `isOff`: the squares left out; `stateOf`: those painted otherwise. */
  sheet(c: Colour, rows: readonly (readonly Corner[])[], from: Corner, isOff: (row: number, i: number) => boolean = () => false, stateOf: (row: number, i: number) => SkinState | null = () => this.state) {
    const p = rows.map((r) => r.map(this.bend))
    const [R, N] = [p.length - 1, p[0].length - 1]
    const face: Corner[][] = []
    let way = 0
    for (let r = 0; r < R; r++) {
      face.push([])
      for (let i = 0; i < N; i++) {
        const n = cross(minus(p[r + 1][i + 1], p[r][i]), minus(p[r + 1][i], p[r][i + 1]))
        way += dot(n, minus(p[r][i], from))
        face[r].push(n)
      }
    }
    const s = way < 0 ? -1 : 1
    const unit = face.map((r) => r.map((n) => long([n[0] * s, n[1] * s, n[2] * s])))
    /** At a corner of a square, with those about it that it is round with. */
    const normalAt = (r: number, i: number, own: Corner): Corner => {
      let sum: Corner = [0, 0, 0]
      for (const [a, b] of [[r - 1, i - 1], [r - 1, i], [r, i - 1], [r, i]]) {
        const n = unit[a]?.[b]
        if (n && dot(n, own) > ROUND) sum = [sum[0] + n[0], sum[1] + n[1], sum[2] + n[2]]
      }
      return long(sum)
    }
    for (let r = 0; r < R; r++)
      for (let i = 0; i < N; i++) {
        if (isOff(r, i)) continue
        const own = unit[r][i]
        const at = [[r, i], [r, i + 1], [r + 1, i + 1], [r + 1, i]] as const
        const [q, n] = [at.map(([a, b]) => p[a][b]), at.map(([a, b]) => normalAt(a, b, own))]
        for (const three of [[0, 1, 2], [0, 2, 3]]) {
          const [a, b, d] = three.map((k) => q[k])
          const flat = cross(minus(b, a), minus(d, a))
          if (Math.hypot(...flat) < 1e-7) continue
          const [, k, l] = dot(flat, own) < 0 ? [three[0], three[2], three[1]] : three
          const corner = (j: number) => rows[at[j][0]][at[j][1]]
          this.put(this.b, c, [a, q[k], q[l]], [n[three[0]], n[k], n[l]], [corner(three[0]), corner(k), corner(l)], stateOf(r, i))
        }
      }
  }
  /** A flat piece, cut along an outline of its own with holes through it, laid where `on` says; it faces `out`. */
  piece(c: Colour, outline: readonly Flat[], on: (p: Flat) => Corner, out: Corner, holes: readonly (readonly Flat[])[] = [], to = this.b) {
    const wound = (o: readonly Flat[], isLeft: boolean) => {
      const v = o.map(([a, b]) => new T.Vector2(a, b))
      return T.ShapeUtils.isClockWise(v) === isLeft ? v.reverse() : v
    }
    const [rim, cuts] = [wound(outline, true), holes.map((h) => wound(h, false))]
    const all = [rim, ...cuts].flat().map((v) => on([v.x, v.y]))
    for (const [i, j, k] of T.ShapeUtils.triangulateShape(rim, cuts)) this.three(c, all[i], all[j], all[k], out, to)
  }
  /** A line `by` wide round an outline, outside it. */
  ring(c: Colour, outline: readonly Flat[], by: number, on: (p: Flat) => Corner, out: Corner) {
    const n = outline.length
    const isLeft = T.ShapeUtils.area(outline.map(([a, b]) => ({ x: a, y: b }))) > 0 ? -1 : 1
    const way = (i: number): Flat => {
      const [p, q] = [outline[i], outline[(i + 1) % n]]
      const l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1
      return [(-(q[1] - p[1]) / l) * isLeft, ((q[0] - p[0]) / l) * isLeft]
    }
    const outer = outline.map((p, i): Flat => {
      const [a, b] = [way((i + n - 1) % n), way(i)]
      const k = by / Math.max(0.5, 1 + a[0] * b[0] + a[1] * b[1])
      return [p[0] + (a[0] + b[0]) * k, p[1] + (a[1] + b[1]) * k]
    })
    outline.forEach((p, i) => this.quad(c, on(p), on(outline[(i + 1) % n]), on(outer[(i + 1) % n]), on(outer[i]), out))
  }
  private three(c: Colour, p: Corner, q: Corner, r: Corner, out: Corner, to = this.b) {
    const [a, b, d] = [p, q, r].map(this.bend)
    const n = long(cross(minus(b, a), minus(d, a)))
    const isOut = dot(n, out) >= 0
    const own: Corner = isOut ? n : [-n[0], -n[1], -n[2]]
    this.put(to, c, isOut ? [a, b, d] : [a, d, b], [own, own, own], isOut ? [p, q, r] : [p, r, q])
  }
  /** One of three corners, and one of four, bent as the rest. */
  tri(c: Colour, a: Corner, b: Corner, d: Corner, out: Corner) {
    this.three(c, a, b, d, out)
  }
  quad(c: Colour, a: Corner, b: Corner, d: Corner, e: Corner, out: Corner) {
    this.tri(c, a, b, d, out)
    this.tri(c, a, d, e, out)
  }
  /** A flat one round `mid`, through what is about it; painted as if that were the middle of the car, on its ground. */
  disc(rim: readonly Corner[], mid: Corner, out: Corner) {
    const own = (p: Corner): Corner => [0, p[1] - mid[1], p[2] - mid[2]]
    for (let i = 1; i < rim.length - 1; i++) {
      const [a, b, c] = [rim[0], rim[i], rim[i + 1]]
      const isOut = dot(cross(minus(b, a), minus(c, a)), out) >= 0
      const at = isOut ? [a, b, c] : [a, c, b]
      this.put(this.b, '#ffffff', at, [out, out, out], at.map(own))
    }
  }
  /** A box about its middle, leaning back by `lean` (rad); without its underside. */
  box(c: Colour, x: number, y: number, z: number, w: number, h: number, d: number, lean = 0) {
    const [cos, sin] = [Math.cos(lean), Math.sin(lean)]
    const at = (i: number, j: number, k: number): Corner => {
      const [dy, dz] = [(j * h) / 2, (k * d) / 2]
      return [x + (i * w) / 2, y + dy * cos + dz * sin, z + dz * cos - dy * sin]
    }
    const out = (i: number, j: number, k: number) => minus(at(i, j, k), [x, y, z])
    for (const s of [-1, 1]) {
      this.quad(c, at(s, -1, -1), at(s, 1, -1), at(s, 1, 1), at(s, -1, 1), out(s, 0, 0))
      this.quad(c, at(-1, -1, s), at(1, -1, s), at(1, 1, s), at(-1, 1, s), out(0, 0, s))
    }
    this.quad(c, at(-1, 1, -1), at(1, 1, -1), at(1, 1, 1), at(-1, 1, 1), out(0, 1, 0))
  }
  /** What is turned about an axle across the car: so far out to its side, and so far from the axle, for each of its rings; `lowest`: it is pressed flat there. */
  turned(c: Colour, side: number, y: number, z: number, rings: readonly Flat[], n: number, lowest = -Infinity) {
    const rows = rings.map(([x, r]) => Array.from({ length: n + 1 }, (_, i): Corner => [side * x, Math.max(lowest, y + Math.sin((i / n) * Math.PI * 2) * r), z + Math.cos((i / n) * Math.PI * 2) * r]))
    const mid = (rings[0][0] + rings.at(-1)![0]) / 2
    this.sheet(c, rows, [side * (mid - 0.2), y, z])
  }
}
