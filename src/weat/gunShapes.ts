// What the guns are built with (gunModel.ts), beside the builder's own shapes (model.ts): pieces cut from a sheet along an
// outline, with real holes through them. An outline is drawn in the gun's side view: `y` along the barrel, to the muzzle,
// and `z` down from the sights.
//
// Each gun is told once and made two ways (`GunMaker`): in full, for the hands of a player; and simply, for all it is only
// seen in (a shop's racks, the ground, the hands of who is no player): the same outline, without what is small on it.

import * as T from 'three'

import type { Builder } from './model'

export type Spot = readonly [y: number, z: number]
type Corner = readonly [x: number, y: number, z: number]

/** Triangles in one colour, each turned to face the way it is told. */
class Faces {
  private at: number[] = []
  private normal: number[] = []
  add(a: Corner, b: Corner, c: Corner, out: Corner) {
    // (Plain numbers: a gun is made as it is first drawn, between two pictures.)
    const [ux, uy, uz, vx, vy, vz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2], c[0] - a[0], c[1] - a[1], c[2] - a[2]]
    const [x, y, z] = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx]
    const way = x * out[0] + y * out[1] + z * out[2] >= 0 ? 1 : -1
    const l = (Math.hypot(x, y, z) || 1) * way
    const [p, q] = way > 0 ? [b, c] : [c, b]
    this.at.push(a[0], a[1], a[2], p[0], p[1], p[2], q[0], q[1], q[2])
    for (let i = 0; i < 3; i++) this.normal.push(x / l, y / l, z / l)
  }
  quad(a: Corner, b: Corner, c: Corner, d: Corner, out: Corner) {
    this.add(a, b, c, out)
    this.add(a, c, d, out)
  }
  build(b: Builder, color: string) {
    b.faces(color, this.at, this.normal)
  }
}

const vectors = (outline: readonly Spot[], isLeft: boolean) => {
  const v = outline.map(([y, z]) => new T.Vector2(y, z))
  return T.ShapeUtils.isClockWise(v) === isLeft ? v.reverse() : v
}
/** An outline drawn in by `by` on every side. */
const drawnIn = (v: T.Vector2[], by: number) =>
  v.map((p, i) => {
    const [a, b] = [p.clone().sub(v.at(i - 1)!).normalize(), v[(i + 1) % v.length].clone().sub(p).normalize()]
    const [m, n] = [new T.Vector2(-a.y, a.x), new T.Vector2(-b.y, b.x)]
    // (At a sharp corner no farther than twice as much.)
    return p.clone().addScaledVector(m.clone().add(n), by / Math.max(0.5, 1 + m.dot(n)))
  })

type Outline = readonly Spot[]
type Cut = {
  /** Its long edges broken, so wide. */
  bevel?: number
  /** They are rounded instead, in three faces. */
  isRound?: boolean
  /** The corners of its outline are cut off, as of what is carved or moulded. */
  isSoft?: boolean
  /** Right through it. */
  holes?: readonly Outline[]
  /** Large ones, that its outline is known by: cut in the simple one too. */
  open?: readonly Outline[]
}

const softened = (o: Outline): Outline =>
  o.flatMap(([y, z], i) => {
    const [[y0, z0], [y1, z1]] = [o.at(i - 1)!, o[(i + 1) % o.length]]
    return [[y + (y0 - y) * 0.22, z + (z0 - z) * 0.22], [y + (y1 - y) * 0.22, z + (z1 - z) * 0.22]] as const
  })
/** An outline without the corners that hardly change it (m). */
const SIMPLE_BY = 0.0045
const simplified = (o: Outline): Outline => {
  const off = (p: Spot, a: Spot, b: Spot) => {
    const [y, z] = [b[0] - a[0], b[1] - a[1]]
    const l = Math.hypot(y, z)
    return l ? Math.abs((p[0] - a[0]) * z - (p[1] - a[1]) * y) / l : Math.hypot(p[0] - a[0], p[1] - a[1])
  }
  const kept = (part: Outline): Outline => {
    let [far, at] = [SIMPLE_BY, 0]
    for (let i = 1; i < part.length - 1; i++) if (off(part[i], part[0], part.at(-1)!) > far) (far = off(part[i], part[0], part.at(-1)!)), (at = i)
    return at ? [...kept(part.slice(0, at + 1)).slice(0, -1), ...kept(part.slice(at))] : [part[0], part.at(-1)!]
  }
  // (From the corner farthest from the first, so that both are kept.)
  const half = o.reduce((best, p, i) => (Math.hypot(p[0] - o[0][0], p[1] - o[0][1]) > Math.hypot(o[best][0] - o[0][0], o[best][1] - o[0][1]) ? i : best), 0)
  const all = [...kept(o.slice(0, half + 1)).slice(0, -1), ...kept([...o.slice(half), o[0]]).slice(0, -1)]
  return all.length > 2 ? all : o
}

export const oblong = (y0: number, y1: number, z0: number, z1: number): Spot[] => [[y0, z0], [y1, z0], [y1, z1], [y0, z1]]
/** A slot, its corners cut. */
export const slot = (y: number, z: number, l: number, h: number): Spot[] => {
  const c = Math.min(l, h) * 0.35
  const [a, d] = [l / 2, h / 2]
  return [[y - a + c, z - d], [y + a - c, z - d], [y + a, z - d + c], [y + a, z + d - c], [y + a - c, z + d], [y - a + c, z + d], [y - a, z + d - c], [y - a, z - d + c]]
}
/** One that leans to the muzzle. */
export const leaning = (y: number, z: number, l: number, h: number, by: number): Spot[] => [[y - l / 2 + by, z - h / 2], [y + l / 2 + by, z - h / 2], [y + l / 2 - by, z + h / 2], [y - l / 2 - by, z + h / 2]]
/** The outline of a strip `w` wide along a path: a trigger's guard, a wire. */
export const band = (path: readonly Spot[], w: number): Spot[] => {
  const side = (way: 1 | -1) =>
    path.map(([y, z], i): Spot => {
      const [a, b] = [path[Math.max(0, i - 1)], path[Math.min(path.length - 1, i + 1)]]
      const l = Math.hypot(b[0] - a[0], b[1] - a[1])
      return [y - ((b[1] - a[1]) / l) * way * (w / 2), z + ((b[0] - a[0]) / l) * way * (w / 2)]
    })
  return [...side(1), ...side(-1).toReversed()]
}

/** One gun being made, in full or simply. */
export class GunMaker {
  constructor(
    readonly b: Builder,
    readonly isFull: boolean,
  ) {}
  /** What is on the full one only. */
  detail(f: () => void) {
    if (this.isFull) f()
  }
  /** A piece from `x0` to `x1` across the gun, cut along an outline. */
  plate(color: string, [x0, x1]: readonly [number, number], outline: Outline, { bevel = 0, isRound = false, isSoft = false, holes = [], open = [] }: Cut = {}) {
    const { isFull } = this
    const shaped = (o: Outline) => (isFull ? (isSoft ? softened(o) : o) : simplified(o))
    const f = new Faces()
    const rim = vectors(shaped(outline), true)
    // Its edge, from its side in to its face: how far in, and how far from the face.
    const edge: [by: number, x: number][] = !isFull || !bevel ? [[0, 0]] : isRound ? [[0, bevel], [bevel * 0.293, bevel * 0.293], [bevel, 0]] : [[0, bevel], [bevel, 0]]
    const rims = edge.map(([by]) => (by ? drawnIn(rim, by) : rim))
    const cuts = [...(isFull ? holes : []), ...open].map((h) => vectors(shaped(h), false))
    const all = [rims.at(-1)!, ...cuts].flat()
    for (const way of [-1, 1]) {
      const face = way > 0 ? x1 : x0
      const at = (i: number): Corner => [face, all[i].x, all[i].y]
      for (const [i, j, k] of T.ShapeUtils.triangulateShape(rims.at(-1)!, cuts)) f.add(at(i), at(j), at(k), [way, 0, 0])
      for (let e = 1; e < edge.length; e++) {
        const [a, b] = [face - way * edge[e - 1][1], face - way * edge[e][1]]
        rim.forEach((p, i) => {
          const j = (i + 1) % rim.length
          const [o, n] = [rims[e - 1], rims[e]]
          f.quad([a, o[i].x, o[i].y], [a, o[j].x, o[j].y], [b, n[j].x, n[j].y], [b, n[i].x, n[i].y], [way * 0.01, rim[j].y - p.y, p.x - rim[j].x])
        })
      }
    }
    const walls = (v: T.Vector2[], from: number, to: number) =>
      v.forEach((p, i) => {
        const q = v[(i + 1) % v.length]
        f.quad([from, p.x, p.y], [to, p.x, p.y], [to, q.x, q.y], [from, q.x, q.y], [0, q.y - p.y, p.x - q.x])
      })
    walls(rim, x0 + edge[0][1], x1 - edge[0][1])
    for (const c of cuts) walls(c, x0, x1)
    f.build(this.b, color)
  }
  /** One as wide to the left as to the right. */
  slab(color: string, half: number, outline: Outline, more?: Cut) {
    this.plate(color, [-half, half], outline, more)
  }
  /** One on the gun's left (1) or right (−1) side, from so far out to so far out. */
  side(side: 1 | -1, color: string, from: number, to: number, outline: Outline, more?: Cut) {
    this.plate(color, side > 0 ? [from, to] : [-to, -from], outline, more)
  }
  sides(color: string, from: number, to: number, outline: Outline, more?: Cut) {
    for (const s of [1, -1] as const) this.side(s, color, from, to, outline, more)
  }
  /** A strip along a path (`band`), `half` wide to either side. */
  strip(color: string, half: number, path: readonly Spot[], w: number, more?: Cut) {
    this.slab(color, half, band(path, w), more)
  }
  /** A pin's or a screw's head, on both sides of what is `half` wide. */
  pin(y: number, z: number, half: number, r = 0.005, color = '#474e56') {
    this.detail(() => this.b.tube(color, 0, y, z, r, half * 2 + 0.003, 0, Math.PI / 2))
  }
  /** A round bar along the barrel from `y0` to `y1`; a thin one is square on a simple gun. */
  tube(color: string, y0: number, y1: number, z: number, r: number, x = 0) {
    if (this.isFull || r > 0.02) this.b.tube(color, x, (y0 + y1) / 2, z, r, y1 - y0)
    else this.b.part('box', color, x, (y0 + y1) / 2, z, r * 1.8, y1 - y0, r * 1.8, 0, 0, 0, 0, 0)
  }
  box(color: string, x: number, y: number, z: number, w: number, l: number, h: number) {
    this.b.part('box', color, x, y, z, w, l, h, 0, 0, 0, 0, 0)
  }
  /** The rail things are clamped to, from `y0` to `y1`: its foot at `z`, `h` high, its teeth over all of it. */
  rail(color: string, y0: number, y1: number, z: number, h: number) {
    if (!this.isFull) return this.box(color, 0, (y0 + y1) / 2, z - h / 2, 0.022, y1 - y0, h)
    this.slab(color, 0.0095, oblong(y0, y1, z - h * 0.45, z))
    const n = Math.round((y1 - y0) / 0.02)
    const step = (y1 - y0) / n
    for (let i = 0; i < n; i++) this.box(color, 0, y0 + (i + 0.5) * step, z - h * 0.7, 0.027, step * 0.55, h * 0.6)
  }
  /**
   * One face of a handguard, at both sides of the gun: a panel with slots through it, `r` from the middle of the barrel
   * (`z`), so far down round it (`turn`, rad: 0, upright at the side; a quarter turn, level below). Its outline is in its own view, its middle at 0.
   */
  panels(color: string, turn: number, z: number, r: number, outline: Outline, holes: readonly Outline[] = []) {
    const over = (o: Outline) => o.map(([y, s]): Spot => [y, -s])
    this.b.in(0, 0, z, -turn, () => this.plate(color, [r - 0.005, r], outline, { holes }))
    this.b.in(0, 0, z, Math.PI + turn, () => this.plate(color, [r - 0.005, r], over(outline), { holes: holes.map(over) }))
  }
}
