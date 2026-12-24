// Where a shot would go, drawn over the world for whoever holds the gun: a line from its muzzle to where it ends, with a
// mark there and on whomever it strikes, over how far it may stray to either side. What comes where is shot.ts's.

import * as T from 'three'

export type Point = { x: number; y: number; z: number }
/** `line`: from the muzzle to its end; none for a gun of many pellets, whose shot has no one way: it is drawn by its edges. `fan`: where it may stray to, from one side to the other, each way from by the muzzle to its end. */
export type Sight = { line: [Point, Point] | null; fan: [Point, Point][]; marks: { at: Point; isFoe: boolean }[]; /** It can be fired now. */ isReady: boolean }

const LIGHT = [1, 0.95, 0.8] as const
const DARK = [0.02, 0.025, 0.03] as const
const FOE = [1, 0.1, 0.05] as const
/** How much is seen of the line, of a wide shot's edges, of the dark to either side of both, and of the fan, at the muzzle and at its end. */
const LINE = 0.9
const EDGE = 0.6
const SHADE = 0.4
const FAN = [0.16, 0.07] as const
/** By night, over darker ground, so much of the fan does. */
const FAN_BY_NIGHT = 0.5
/** Behind something, so much of it is left; and while the gun is filled. */
const HIDDEN = 0.4
const WAITING = 0.4
/** A mark and the dark round it are so wide (pixels of the small picture). */
const MARK_PX = 3
const MARK_ROUND_PX = 5
/** It comes and goes this fast (1/s). */
const COME_K = 24
const LINES = 3
const FAN_MOST = 16
const MARKS_MOST = 24

/** Corners with a colour each, `most` of them, written anew every frame. */
class Corners {
  readonly geometry = new T.BufferGeometry()
  private at: T.BufferAttribute
  private color: T.BufferAttribute
  private n = 0

  constructor(most: number) {
    this.at = new T.BufferAttribute(new Float32Array(most * 3), 3).setUsage(T.DynamicDrawUsage)
    this.color = new T.BufferAttribute(new Float32Array(most * 4), 4).setUsage(T.DynamicDrawUsage)
    this.geometry.setAttribute('position', this.at).setAttribute('color', this.color)
  }
  begin() {
    this.n = 0
  }
  add({ x, y, z }: Point, [r, g, b]: readonly [number, number, number], a: number) {
    if (this.n >= this.at.count) return
    this.at.setXYZ(this.n, x, y, z)
    this.color.setXYZW(this.n++, r, g, b, a)
  }
  end() {
    this.geometry.setDrawRange(0, this.n)
    this.at.needsUpdate = this.color.needsUpdate = true
  }
}

export class AimLine {
  readonly group = new T.Group()
  private fan = new Corners((FAN_MOST - 1) * 6)
  private lines = new Corners(LINES * 3 * 2)
  private rounds = new Corners(MARKS_MOST)
  private marks = new Corners(MARKS_MOST)
  /** Each with how much of it is seen of itself. */
  private materials: { material: T.Material; k: number }[] = []
  private sight: Sight | null = null
  private k = 0

  constructor() {
    const made = <M extends T.Material>(material: M, k = 1) => {
      Object.assign(material, { vertexColors: true, transparent: true, depthWrite: false, fog: false })
      this.materials.push({ material, k })
      return material
    }
    // (What of it is behind something is drawn too, fainter.)
    const both = <M extends T.Material>(make: () => M) => [made(make()), Object.assign(made(make(), HIDDEN), { depthFunc: T.GreaterDepth })]
    const dots = (size: number) => made(new T.PointsMaterial({ size, sizeAttenuation: false, depthTest: false }))
    const all = [
      ...both(() => new T.MeshBasicMaterial({ side: T.DoubleSide })).map((m) => new T.Mesh(this.fan.geometry, m)),
      ...both(() => new T.LineBasicMaterial()).map((m) => new T.LineSegments(this.lines.geometry, m)),
      new T.Points(this.rounds.geometry, dots(MARK_ROUND_PX)),
      new T.Points(this.marks.geometry, dots(MARK_PX)),
    ]
    all.forEach((o, i) => ((o.renderOrder = 10 + i), (o.frustumCulled = false)))
    this.group.add(...all)
  }

  /** What is aimed at from now on; null: nothing. */
  show(sight: Sight | null) {
    this.sight = sight
  }
  /** `right` and `up`: the picture's, in the world; `unit`: its pixels to a metre; `day`: how light it is (0 to 1). */
  move(dt: number, right: T.Vector3, up: T.Vector3, unit: number, day: number) {
    const { sight } = this
    this.k += ((sight ? (sight.isReady ? 1 : WAITING) : 0) - this.k) * (1 - Math.exp(-dt * COME_K))
    if (!sight && this.k < 0.02) this.k = 0
    this.group.visible = this.k > 0
    for (const { material, k } of this.materials) material.opacity = this.k * k
    // (Going, it stays where it was.)
    if (!sight) return
    for (const c of [this.fan, this.lines, this.rounds, this.marks]) c.begin()
    const seen = FAN_BY_NIGHT + (1 - FAN_BY_NIGHT) * day
    for (let i = 1; i < sight.fan.length; i++) {
      const [[a, b], [c, d]] = [sight.fan[i - 1], sight.fan[i]]
      for (const [p, end] of [[a, 0], [b, 1], [c, 0], [c, 0], [b, 1], [d, 1]] as const) this.fan.add(p, LIGHT, FAN[end] * seen)
    }
    const lines = sight.line ? [sight.line] : sight.fan.length ? [sight.fan[0], sight.fan[sight.fan.length - 1]] : []
    for (const [a, b] of lines) {
      // (One pixel wide, with a dark one to either side: beside it, or, the more it lies across, over and under it.)
      const d = { x: b.x - a.x, y: b.y - a.y, z: b.z - a.z }
      const along = (v: T.Vector3) => Math.abs(d.x * v.x + d.y * v.y + d.z * v.z)
      const side = along(right) > along(up) ? up : right
      const by = (p: Point, px: number) => ({ x: p.x + (side.x * px) / unit, y: p.y + (side.y * px) / unit, z: p.z + (side.z * px) / unit })
      for (const px of [-1, 1]) for (const p of [a, b]) this.lines.add(by(p, px), DARK, SHADE)
      for (const p of [a, b]) this.lines.add(p, LIGHT, sight.line ? LINE : EDGE)
    }
    for (const { at, isFoe } of sight.marks) this.rounds.add(at, DARK, 0.75), this.marks.add(at, isFoe ? FOE : LIGHT, 1)
    for (const c of [this.fan, this.lines, this.rounds, this.marks]) c.end()
  }
  dispose() {
    for (const c of [this.fan, this.lines, this.rounds, this.marks]) c.geometry.dispose()
    for (const { material } of this.materials) material.dispose()
  }
}
