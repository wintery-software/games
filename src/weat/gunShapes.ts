// The shapes a finely made gun is built of (rifleModel.ts), beside the builder's own (model.ts): pieces cut from a sheet
// along an outline, with real holes through them. An outline is drawn in the gun's side view: `y` along the barrel, to the
// muzzle, and `z` down from the sights.

import * as T from 'three'

import type { Builder } from './model'

export type Spot = readonly [y: number, z: number]
type Corner = readonly [x: number, y: number, z: number]

/** Triangles in one colour, each turned to face the way it is told. */
class Faces {
  private at: number[] = []
  private normal: number[] = []
  add(a: Corner, b: Corner, c: Corner, out: Corner) {
    const [u, v] = [new T.Vector3(...b).sub(new T.Vector3(...a)), new T.Vector3(...c).sub(new T.Vector3(...a))]
    const n = u.cross(v).normalize()
    const isOut = n.dot(new T.Vector3(...out)) >= 0
    if (!isOut) n.negate()
    for (const p of isOut ? [a, b, c] : [a, c, b]) this.at.push(...p), this.normal.push(n.x, n.y, n.z)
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

/** A piece from `x0` to `x1` across the gun, cut along an outline, its long edges broken by `bevel`; `holes` go right through it. */
export function plate(b: Builder, color: string, [x0, x1]: readonly [number, number], outline: readonly Spot[], { bevel = 0, holes = [] }: { bevel?: number; holes?: readonly (readonly Spot[])[] } = {}) {
  const f = new Faces()
  const rim = vectors(outline, true)
  const face = bevel ? drawnIn(rim, bevel) : rim
  const cuts = holes.map((h) => vectors(h, false))
  const all = [face, ...cuts].flat()
  const sides = [[x0, x0 + bevel, -1], [x1, x1 - bevel, 1]] as const
  for (const [x, , way] of sides) {
    const at = (i: number): Corner => [x, all[i].x, all[i].y]
    for (const [i, j, k] of T.ShapeUtils.triangulateShape(face, cuts)) f.add(at(i), at(j), at(k), [way, 0, 0])
  }
  const walls = (v: T.Vector2[], from: number, to: number) =>
    v.forEach((p, i) => {
      const q = v[(i + 1) % v.length]
      f.quad([from, p.x, p.y], [to, p.x, p.y], [to, q.x, q.y], [from, q.x, q.y], [0, q.y - p.y, p.x - q.x])
    })
  walls(rim, x0 + bevel, x1 - bevel)
  for (const c of cuts) walls(c, x0, x1)
  if (bevel)
    for (const [x, inner, way] of sides)
      rim.forEach((p, i) => {
        const j = (i + 1) % rim.length
        const q = rim[j]
        f.quad([inner, p.x, p.y], [inner, q.x, q.y], [x, face[j].x, face[j].y], [x, face[i].x, face[i].y], [way * 0.01, q.y - p.y, p.x - q.x])
      })
  f.build(b, color)
}
/** One as wide to the left as to the right. */
export const slab = (b: Builder, color: string, half: number, outline: readonly Spot[], more?: Parameters<typeof plate>[4]) => plate(b, color, [-half, half], outline, more)
export const oblong = (y0: number, y1: number, z0: number, z1: number): Spot[] => [[y0, z0], [y1, z0], [y1, z1], [y0, z1]]

/** A slot along the barrel, its corners cut. */
export const slot = (y: number, z: number, l: number, h: number): Spot[] => {
  const c = h * 0.35
  const [a, d] = [l / 2, h / 2]
  return [[y - a + c, z - d], [y + a - c, z - d], [y + a, z - d + c], [y + a, z + d - c], [y + a - c, z + d], [y - a + c, z + d], [y - a, z + d - c], [y - a, z - d + c]]
}
/** One that leans to the muzzle. */
export const leaning = (y: number, z: number, l: number, h: number, by: number): Spot[] => [[y - l / 2 + by, z - h / 2], [y + l / 2 + by, z - h / 2], [y + l / 2 - by, z + h / 2], [y - l / 2 - by, z + h / 2]]

/** The rail things are clamped to, from `y0` to `y1`: its foot at `z`, `h` high, its teeth over all of it. */
export function rail(b: Builder, color: string, y0: number, y1: number, z: number, h: number) {
  slab(b, color, 0.0095, oblong(y0, y1, z - h * 0.45, z))
  const n = Math.round((y1 - y0) / 0.02)
  const step = (y1 - y0) / n
  for (let i = 0; i < n; i++) b.part('box', color, 0, y0 + (i + 0.5) * step, z - h * 0.7, 0.027, step * 0.55, h * 0.6, 0, 0, 0, 0, 0)
}
/**
 * One face of a handguard, at both sides of the gun: a panel with slots through it, `r` from the middle of the barrel
 * (`z`), so far down round it (`turn`, rad: 0, upright at the side; a quarter turn, level below). Its outline is in its own view, its middle at 0.
 */
export function panels(b: Builder, color: string, turn: number, z: number, r: number, outline: readonly Spot[], holes: readonly (readonly Spot[])[] = []) {
  const over = (o: readonly Spot[]) => o.map(([y, s]): Spot => [y, -s])
  b.in(0, 0, z, -turn, () => plate(b, color, [r - 0.005, r], outline, { holes }))
  b.in(0, 0, z, Math.PI + turn, () => plate(b, color, [r - 0.005, r], over(outline), { holes: holes.map(over) }))
}
