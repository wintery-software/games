// What moves on two wheels as it goes: its wheels, turned by as much ground as it has gone over; its fork and its bars, to
// where it is steered; its cranks, as whoever rides it treads them, and its pedals, that stay level. All of it is one mesh
// of its own, as a car's wheels are (carWheels.ts), and is put anew only where something of it has moved.

import * as T from 'three'

import { FITS } from './bikeFit'
import type { BikeMoving } from './bikeModel'
import { BIKES } from './bikes'

/** Farther than this at once (m) it was put there, and did not roll. */
const PUT_FAR = 4
/** Its bars are never seen turned farther (rad); and are, where not told, by its way, over so much ground (1/m). */
const STEER_MOST = 0.7
const STEER_K = 3
/** The cranks turn once while its wheels do so often, but no faster than this (rad/s). */
const GEARS = 2.4
const TREADS_MOST = 11
/** Between two pictures its wheels turn no more than this (rad), else they would seem to stand, or to go backwards. */
const SEEN_MOST = 0.75
const SEEN = 0.004
const LOWEST = 0.002
const clamp = (v: number, most: number) => Math.max(-most, Math.min(most, v))

export class BikeWheels {
  readonly geometry: T.BufferGeometry
  private readonly at: Float32Array
  private readonly normal: Int8Array
  rolled: number
  steer: number
  /** How far the cranks are round (rad): 0, the right one is straight up. */
  trodden: number
  private put = [0, 0, 0]
  /** `was`: those it had before, that these go on from. */
  constructor(
    private readonly moving: BikeMoving,
    was: BikeWheels | null = null,
  ) {
    this.rolled = was?.rolled ?? 0
    this.steer = was?.steer ?? 0
    this.trodden = was?.trodden ?? 0.9
    this.geometry = moving.geometry.clone()
    this.at = moving.geometry.attributes.position.array as Float32Array
    this.normal = moving.geometry.attributes.normal.array as Int8Array
    for (const k of ['position', 'normal'] as const) (this.geometry.attributes[k] as T.BufferAttribute).setUsage(T.DynamicDrawUsage)
    this.place()
  }

  /** It has gone `along` (m) and come round by `turn` (rad, to its left) in `dt` s; `steer`: how its bars are held, where that is known; `treads`: its rider treads the pedals. */
  roll(along: number, turn: number, steer: number | undefined, treads: boolean, dt: number) {
    if (Math.abs(along) > PUT_FAR) return
    const { axle, r } = BIKES[this.moving.kind]
    this.rolled = (this.rolled + clamp(along / r, SEEN_MOST)) % (Math.PI * 2)
    if (treads && along > 0) this.trodden = (this.trodden + Math.min(along / r / GEARS, TREADS_MOST * dt)) % (Math.PI * 2)
    if (steer !== undefined) this.steer = clamp(steer, STEER_MOST)
    else if (Math.abs(along) > 0.002) this.steer += (clamp(Math.atan((turn * axle * 2) / along), STEER_MOST) - this.steer) * Math.min(1, Math.abs(along) * STEER_K)
    if ([this.rolled, this.steer, this.trodden].some((v, i) => Math.abs(v - this.put[i]) > SEEN)) this.place()
  }

  private place() {
    this.put = [this.rolled, this.steer, this.trodden]
    const { kind, each } = this.moving
    const { axle, r } = BIKES[kind]
    const { steers, pedals } = FITS[kind]
    const { position, normal } = this.geometry.attributes as Record<string, T.BufferAttribute>
    const [to, toward] = [position.array as Float32Array, normal.array as Int8Array]
    /** The line it is steered about, up. */
    const [uy, uz] = [Math.cos(steers.back), -Math.sin(steers.back)]
    const [cs, ss] = [Math.cos(this.steer), Math.sin(this.steer)]
    const steered = (out: Float32Array | Int8Array, i: number, x: number, y: number, z: number) => {
      // (Rodrigues' turn about it.)
      const on = (y * uy + z * uz) * (1 - cs)
      out[i] = x * cs + (uy * z - uz * y) * ss
      out[i + 1] = y * cs + uz * x * ss + uy * on
      out[i + 2] = z * cs - uy * x * ss + uz * on
    }
    for (const { is, from, to: end } of each) {
      const isSteered = is === 'front' || is === 'steers'
      const [my, mz, a] = is === 'rear' ? [r, -axle, this.rolled] : is === 'front' ? [r, axle, this.rolled] : is === 'steers' || !pedals ? [0, 0, 0] : [pedals.y, pedals.z, this.trodden]
      const [c, s] = [Math.cos(a), Math.sin(a)]
      const isLevel = is === 'pedalR' || is === 'pedalL'
      // (A pedal goes round with the end of its crank, and is not turned.)
      const side = is === 'pedalR' ? 1 : -1
      const [oy, oz] = isLevel ? [side * pedals!.crank * (c - 1), side * pedals!.crank * s] : [0, 0]
      for (let i = from * 3; i < end * 3; i += 3) {
        const [x, y, z] = [this.at[i], this.at[i + 1] - my, this.at[i + 2] - mz]
        const [nx, ny, nz] = [this.normal[i], this.normal[i + 1], this.normal[i + 2]]
        let [py, pz, qy, qz] = isLevel ? [y + oy, z + oz, ny, nz] : [y * c - z * s, y * s + z * c, ny * c - nz * s, ny * s + nz * c]
        py += my
        pz += mz
        if (isSteered) {
          steered(to, i, x, py - steers.y, pz - steers.z)
          to[i + 1] += steers.y
          to[i + 2] += steers.z
          steered(toward, i, nx, qy, qz)
        } else {
          to[i] = x
          to[i + 1] = py
          to[i + 2] = pz
          toward[i] = nx
          toward[i + 1] = qy
          toward[i + 2] = qz
        }
        if (to[i + 1] < LOWEST) to[i + 1] = LOWEST
      }
    }
    position.needsUpdate = normal.needsUpdate = true
  }
}
