// What moves about a bath with a shower over it (rooms/homeModel.ts draws the bath): its curtain, drawn from one corner
// both ways round, so that nothing is seen in it from any side; the water; and its steam (effects.ts).

import * as T from 'three'

import type { Bathing } from './bathing'
import type { Effects } from './effects'
import { Builder } from './model'

/** Where a bath is: its middle, how it is turned, and how long and deep a place it takes (m). */
export type BathPlace = { id: string; x: number; y: number; z: number; turn: number; w: number; d: number }

/** The rail, from the bath's middle: how far it reaches along x and z; and how high it is (m). */
export const railOf = ({ w, d }: { w: number; d: number }) => ({ x0: -w / 2 + 0.06, x1: w / 2 - 0.08, z0: -d / 2 + 0.13, z1: d / 2 - 0.23, y: 1.9 })
/** The shower's head, from the bath's middle (m). */
export const headOf = ({ w }: { w: number }) => ({ x: w / 2 - 0.34, y: 1.95, z: -0.09 })

const RAIL = '#b9bfc1'
const FOLDS = ['#dfe3d8', '#cfd6cc'] as const
const BAND = '#7f9185'
/** The curtain hangs from the rail to just over the rim, so far over the floor; so far apart are its folds while it is open, and each is so wide (m). */
const FOOT_Y = 0.57
const GATHERED = 0.02
const FOLD_W = 0.115
const FOLDS_EACH = 25
/** The water: so many streaks at once, down so fast (m/s), and spread so far as they land (m). */
const STREAKS = 34
const FALL_V = 3.4
const SPREAD = 0.24
const LAND_Y = 0.24
const STREAK_H = 0.16
/** Of steam, so many wisps a second. */
const WISPS = 15

export class BathModel {
  readonly group = new T.Group()
  private curtain: T.Mesh
  private water: T.Mesh
  private folds: { at: Float32Array; normal: Float32Array }
  private streaks: Float32Array
  private ways: { x: number; z: number; from: number }[]
  private drawn = -1
  private t = 0
  private owed = 0

  constructor(
    readonly place: BathPlace,
    mesh: (g: T.BufferGeometry) => T.Mesh,
  ) {
    const rail = railOf(place)
    const b = new Builder(5)
    for (let i = 0; i < FOLDS_EACH * 2; i++) {
      const [t, z] = i % 2 ? [0.05, 0.03] : [0.09, 0]
      b.box(FOLD_W, rail.y - FOOT_Y, t, FOLDS[i % 2], 0, FOOT_Y, z, 0, 0)
      b.box(FOLD_W + 0.004, 0.07, t + 0.006, BAND, 0, FOOT_Y + 0.08, z, 0, 0)
    }
    this.curtain = mesh(b.geometry())
    const { position, normal } = this.curtain.geometry.attributes
    this.folds = { at: Float32Array.from({ length: position.count * 3 }, (_, i) => position.getComponent(Math.floor(i / 3), i % 3)), normal: Float32Array.from({ length: normal.count * 3 }, (_, i) => normal.getComponent(Math.floor(i / 3), i % 3)) }

    const w = new Builder(6)
    const head = headOf(place)
    this.ways = Array.from({ length: STREAKS }, () => {
      const [a, r] = [w.rnd() * Math.PI * 2, Math.sqrt(w.rnd())]
      w.box(0.028, STREAK_H, 0.028, '#d8eaf0', 0, 0, 0, 0, 0)
      return { x: Math.cos(a) * r, z: Math.sin(a) * r, from: w.rnd() }
    })
    this.water = mesh(w.geometry())
    this.water.castShadow = false
    this.streaks = Float32Array.from(this.water.geometry.attributes.position.array)
    this.water.position.set(head.x, 0, head.z)
    this.water.visible = false

    // The rail's back, that the bath's own model leaves out.
    const r = new Builder(7)
    r.beam([rail.x0, rail.y, rail.z0], [rail.x1, rail.y, rail.z0], 0.035, RAIL)
    this.group.add(this.curtain, this.water, mesh(r.geometry()))
    for (const m of [this.curtain, this.water]) m.frustumCulled = false
    this.group.position.set(place.x, place.y, place.z)
    this.group.rotation.y = place.turn
    this.draw(0)
  }

  /** On by `dt` s, as it is for whoever is in it; null: no one. */
  turn(dt: number, bathing: Bathing | null, effects: Effects) {
    this.draw(bathing?.curtain ?? 0)
    const water = bathing?.water ?? 0
    this.water.visible = water > 0.02
    if (this.water.visible) this.fall(dt, water)
    this.owed += (bathing?.steam ?? 0) * WISPS * dt
    const rail = railOf(this.place)
    for (; this.owed > 1; this.owed--) {
      const [x, z] = [T.MathUtils.lerp(rail.x0, rail.x1, 0.15 + Math.random() * 0.8), T.MathUtils.lerp(rail.z0, rail.z1, 0.15 + Math.random() * 0.7)]
      const p = this.group.localToWorld(new T.Vector3(x, rail.y - 0.3 + Math.random() * 0.25, z))
      effects.steam(p.x, p.y, p.z)
    }
  }

  /** The curtain, so far drawn: half of it along the front and round the far end, half round the near end and along the back. */
  private draw(k: number) {
    if (Math.abs(k - this.drawn) < 0.0005) return
    this.drawn = k
    const { x0, x1, z0, z1 } = railOf(this.place)
    const each = T.MathUtils.lerp(GATHERED, (x1 - x0 + z1 - z0) / FOLDS_EACH, k)
    const { position, normal } = this.curtain.geometry.attributes
    const n = position.count / (FOLDS_EACH * 2)
    for (let i = 0; i < FOLDS_EACH * 2; i++) {
      const s = (Math.floor(i / 2) + 0.5) * each
      // Where it hangs, and which way it looks: out of the bath.
      const [x, z, out] = i % 2 ? (s < z1 - z0 ? [x0, z1 - s, -Math.PI / 2] : [x0 + s - (z1 - z0), z0, Math.PI]) : s < x1 - x0 ? [x0 + s, z1, 0] : [x1, z1 - (s - (x1 - x0)), Math.PI / 2]
      const [cos, sin] = [Math.cos(out), Math.sin(out)]
      // (Its folds go by twos along each half.)
      const from = ((Math.floor(i / 2) % 2) + (i % 2) * 2) * n
      for (let q = 0; q < n; q++) {
        const [a, b] = [(from + q) * 3, i * n + q]
        const { at, normal: way } = this.folds
        position.setXYZ(b, x + at[a] * cos + at[a + 2] * sin, at[a + 1], z - at[a] * sin + at[a + 2] * cos)
        normal.setXYZ(b, way[a] * cos + way[a + 2] * sin, way[a + 1], -way[a] * sin + way[a + 2] * cos)
      }
    }
    position.needsUpdate = normal.needsUpdate = true
  }

  private fall(dt: number, k: number) {
    this.t += dt
    const top = headOf(this.place).y
    const { position } = this.water.geometry.attributes
    const n = position.count / STREAKS
    this.ways.forEach(({ x, z, from }, i) => {
      const far = (from + (this.t * FALL_V) / (top - LAND_Y)) % 1
      const r = 0.05 + SPREAD * far
      // (The harder it runs, the more of them.)
      const isOn = i < STREAKS * k
      const y = top - (top - LAND_Y) * far - STREAK_H
      for (let q = 0; q < n; q++) {
        const [b, a] = [i * n + q, (i * n + q) * 3]
        position.setXYZ(b, isOn ? this.streaks[a] + x * r : 0, isOn ? Math.max(LAND_Y - 0.02, this.streaks[a + 1] + y) : 0, isOn ? this.streaks[a + 2] + z * r : 0)
      }
    })
    position.needsUpdate = true
  }
}
