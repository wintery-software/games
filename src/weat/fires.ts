// What still burns about the town (ruin.ts): flames, and the smoke that goes up from them with the wind, some of it so
// high and thick that it is seen from streets away. Where each flame and puff is follows from the time alone, so there is
// nothing to keep; the nearest are drawn, all in two draws. Their light is of the stage's own lamps.

import * as T from 'three'

import type { Fire } from './ruin'

/** So many burn at once in the picture, and so many columns stand over it; less on a phone. */
const FIRES = [10, 6] as const
const COLUMNS = [4, 3] as const
const FLAMES_EACH = 7
const PUFFS_EACH = 6
const COLUMN_PUFFS = 34
/** How far one is seen (m): a fire, and a column, that leans in over the picture from outside it. */
const FIRE_R = 60
const COLUMN_R = 95
/** How high a column goes (m), and how long its smoke takes (s). */
const COLUMN_H = 46
const COLUMN_S = 26
const PUFF_S = 4.5
const FLAME_S = 0.75
/** How far the wind takes smoke, for how it blows. */
const DRIFT = 0.55
/** How much hides what is behind a puff. */
const OPACITY = 0.3

type Shown = Fire & { far: number; phase: number }
const fract = (v: number) => v - Math.floor(v)

export class Fires {
  readonly group = new T.Group()
  private flames: T.InstancedMesh
  private smoke: T.InstancedMesh
  private near: Shown[] = []
  private high: Shown[] = []
  private time = 0
  private few: 0 | 1
  private m = new T.Matrix4()
  private q = new T.Quaternion()
  private e = new T.Euler()
  private at = new T.Vector3()
  private size = new T.Vector3()
  private color = new T.Color()

  constructor(isPhone: boolean) {
    this.few = isPhone ? 1 : 0
    const ball = new T.IcosahedronGeometry(1, 1)
    this.flames = new T.InstancedMesh(ball, new T.MeshBasicMaterial(), (FIRES[this.few] + COLUMNS[this.few]) * FLAMES_EACH * 2)
    this.smoke = new T.InstancedMesh(ball, new T.MeshLambertMaterial({ transparent: true, opacity: OPACITY, depthWrite: false }), FIRES[this.few] * PUFFS_EACH + COLUMNS[this.few] * COLUMN_PUFFS)
    for (const m of [this.flames, this.smoke]) {
      m.setColorAt(0, this.color.set('#ffffff'))
      m.frustumCulled = false
      m.count = 0
      this.group.add(m)
    }
    this.smoke.renderOrder = 4
  }

  /** Those about what is looked at, of all there are. */
  choose(fires: Iterable<Fire>, columns: readonly Fire[], look: T.Vector3) {
    const nearest = (all: Iterable<Fire>, r: number, most: number) =>
      [...all].map((f): Shown => ({ ...f, far: Math.hypot(f.x - look.x, f.z - look.z), phase: fract(f.x * 0.37 + f.z * 0.71) })).filter((f) => f.far < r).sort((a, b) => a.far - b.far).slice(0, most)
    this.near = nearest(fires, FIRE_R, FIRES[this.few])
    this.high = nearest(columns, COLUMN_R, COLUMNS[this.few])
  }
  /** Where their light comes from. */
  *lights() {
    for (const f of [...this.near, ...this.high]) if (f.flame > 0.2) yield { at: new T.Vector3(f.x, f.y + 0.5 + f.size * 0.6, f.z), k: f.size * (0.8 + 0.2 * Math.sin(this.time * 11 + f.phase * 40) * Math.sin(this.time * 7.3 + f.phase * 9)) }
  }

  move(dt: number, wind: T.Vector2) {
    this.time += dt
    const t = this.time
    let [n, s] = [0, 0]
    const put = (of: T.InstancedMesh, i: number, x: number, y: number, z: number, w: number, h: number, spin: number, r: number, g: number, b: number) => {
      of.setMatrixAt(i, this.m.compose(this.at.set(x, y, z), this.q.setFromEuler(this.e.set(spin, spin * 1.7, 0)), this.size.set(w, h, w)))
      of.setColorAt(i, this.color.setRGB(r, g, b))
    }
    for (const f of [...this.near, ...this.high]) {
      const many = Math.round(FLAMES_EACH * f.flame * (f.isColumn ? 2 : 1))
      const wide = f.isColumn ? f.size * 0.8 : f.size * 0.45
      for (let i = 0; i < many; i++) {
        const own = fract(i * 0.618 + f.phase)
        const k = fract(t / (FLAME_S * (0.8 + own * 0.5)) + own * 7)
        const a = own * 40 + Math.floor(t / FLAME_S + own * 7) * 2.4
        const out = wide * (0.25 + 0.75 * fract(own * 9.7)) * (1 - k * 0.75)
        const w = f.size * (f.isColumn ? 0.42 : 0.3) * (1.15 - k) * (0.7 + own * 0.6)
        // From white-hot to a dull red.
        put(this.flames, n++, f.x + Math.cos(a) * out + wind.x * 0.05 * k, f.y + k * f.size * 1.5, f.z + Math.sin(a) * out + wind.y * 0.05 * k, w, w * 1.7, k * 2 + own * 6, 3 - k * 1.7, Math.max(0.12, 1.9 - k * 2.1), Math.max(0.02, 0.7 - k * 1.4))
      }
      const [puffs, high, life] = f.isColumn ? [COLUMN_PUFFS, COLUMN_H * (0.75 + f.size * 0.2), COLUMN_S] : [PUFFS_EACH, 5 + f.size * 4, PUFF_S]
      for (let i = 0; i < puffs; i++) {
        const own = fract(i * 0.618 + f.phase * 3)
        const k = fract(t / life + i / puffs)
        const sway = Math.sin(t * 0.5 + own * 30 + k * 5) * 0.25
        // (It widens as it rises, and is thin at its end.)
        const w = f.size * (f.isColumn ? 0.75 + k * 3.2 : 0.3 + k * 0.85) * (0.8 + own * 0.45) * Math.min(1, k * 9) * Math.min(1, (1 - k) * 3.2)
        const drift = k ** 1.35 * high * DRIFT * 0.18
        const dark = 0.035 + k * (f.isColumn ? 0.1 : 0.16) + own * 0.03
        put(this.smoke, s++, f.x + wind.x * drift + (own - 0.5 + sway) * w * 0.9, f.y + f.size * 0.7 + k * high, f.z + wind.y * drift + (fract(own * 5.3) - 0.5 - sway) * w * 0.9, w, w * 0.9, own * 6 + k * 1.5, dark, dark * 0.97, dark * 0.94)
      }
    }
    this.flames.count = n
    this.smoke.count = s
    for (const m of [this.flames, this.smoke]) (m.instanceMatrix.needsUpdate = true), (m.instanceColor!.needsUpdate = true)
  }
}
