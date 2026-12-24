// The wheels of a car that goes (carBody.ts leaves them out of it): all of them in one mesh of the car's own, each of
// them turned about its axle by as much ground as the car has gone over, and the front ones to where it is steered.
// Their corners are moved here, so that every car's wheels are one thing to draw, with the shader of all the rest.

import * as T from 'three'

import type { WheelAt } from './carBody'
import { AXLE } from './cars'

/** `many`: into so many like parts its rim is told. */
export type Wheels = { geometry: T.BufferGeometry; each: readonly WheelAt[]; many: number }

/** So far out a wheel is seen to turn (rad): its arch is painted on the car's side, not cut into it. */
const STEER_MOST = 0.26
/** Farther than this at once (m) it was put there, and did not roll. */
const PUT_FAR = 4
/** With so much ground (1/m) its wheels are seen to be turned as its way is. */
const STEER_K = 1.6
/** Between two pictures a rim turns by no more than this share of one of its like parts, else it would seem to go backwards. */
const SEEN_K = 0.4
/** Turned by less than this (rad) it looks the same. */
const SEEN = 0.004
const LOWEST = 0.002

const clamp = (v: number, most: number) => Math.max(-most, Math.min(most, v))

export class RollingWheels {
  readonly geometry: T.BufferGeometry
  private readonly at: Float32Array
  private readonly normal: Int8Array
  /** How far they have turned, and how far the front ones are turned to the left (rad); and so when their corners were last put. */
  rolled: number
  steer: number
  private put = { rolled: 0, steer: 0 }
  /** `was`: those it had before, that these go on from. */
  constructor(
    private readonly wheels: Wheels,
    was: RollingWheels | null = null,
  ) {
    this.rolled = was?.rolled ?? 0
    this.steer = was?.steer ?? 0
    this.geometry = wheels.geometry.clone()
    this.at = wheels.geometry.attributes.position.array as Float32Array
    this.normal = wheels.geometry.attributes.normal.array as Int8Array
    for (const k of ['position', 'normal'] as const) (this.geometry.attributes[k] as T.BufferAttribute).setUsage(T.DynamicDrawUsage)
    this.place()
  }

  /** The car has gone `along` (m; backwards under 0) and come round by `turn` (rad, to its left); `steer`: how its wheels are held, where that is known; else it is seen from its way. */
  roll(along: number, turn: number, steer?: number) {
    if (Math.abs(along) > PUT_FAR) return
    const { each, many } = this.wheels
    if (!each.length) return
    const step = clamp(along / each[0].r, (SEEN_K * Math.PI * 2) / many)
    this.rolled = (this.rolled + step) % (Math.PI * 2)
    if (steer !== undefined) this.steer = clamp(steer, STEER_MOST)
    else if (Math.abs(along) > 0.002) this.steer += (clamp(Math.atan((turn * AXLE * 2) / along), STEER_MOST) - this.steer) * Math.min(1, Math.abs(along) * STEER_K)
    if (Math.abs(this.rolled - this.put.rolled) > SEEN || Math.abs(this.steer - this.put.steer) > SEEN) this.place()
  }

  private place() {
    this.put = { rolled: this.rolled, steer: this.steer }
    const { position, normal } = this.geometry.attributes as Record<string, T.BufferAttribute>
    const [to, toward] = [position.array as Float32Array, normal.array as Int8Array]
    const [c, s] = [Math.cos(this.rolled), Math.sin(this.rolled)]
    for (const w of this.wheels.each) {
      const steer = w.isFront ? this.steer : 0
      const [cos, sin] = [Math.cos(steer), Math.sin(steer)]
      // (Out by as much as its one end would else go into the car.)
      const x0 = w.x + Math.sign(w.x) * w.r * Math.abs(sin)
      for (let i = w.from * 3; i < w.to * 3; i += 3) {
        const [x, y, z] = [this.at[i] - w.x, this.at[i + 1] - w.y, this.at[i + 2] - w.z]
        const along = y * s + z * c
        to[i] = x0 + x * cos + along * sin
        to[i + 1] = Math.max(LOWEST, w.y + y * c - z * s)
        to[i + 2] = w.z - x * sin + along * cos
        const [nx, ny, nz] = [this.normal[i], this.normal[i + 1], this.normal[i + 2]]
        const out = ny * s + nz * c
        toward[i] = nx * cos + out * sin
        toward[i + 1] = ny * c - nz * s
        toward[i + 2] = -nx * sin + out * cos
      }
    }
    position.needsUpdate = normal.needsUpdate = true
  }
}
