// Someone goes through a way in (doors.ts) or a room's door (rooms.ts): it opens before them, they walk through in one
// go, and it shuts behind them. When all of it happens, and where they are the while, is told here, for the server and
// every page alike; how it looks, in gateModel.ts.

import type { Door } from './doors'
import { entryOf, type RoomPlan } from './rooms'

const { atan2, hypot, max, min } = Math

type At = { x: number; z: number }
/** A door whose leaves are pulled open, or a shutter that rolls up. */
export type GateKind = 'pull' | 'shutter'
/** What there is to go through: the middle of its foot, and the way it faces, out of the building or the room. */
export type Gate = At & { nx: number; nz: number; kind: GateKind }
/** Into a building from the land, out of it onto the land; out of a room, and into it. */
export type Way = 'in' | 'out' | 'leave' | 'arrive'

/** How fast they walk through (m/s), and how soon they come to that, or to rest (s). */
const V = 3.2
const RAMP_S = 0.18
/** So far behind a gate no more is seen of them; and so far beyond a room's door (m). */
const BEHIND = 0.8
const BEYOND = 0.7
/** They come straight at it from so far before it, or half as far as they are (m). */
const STRAIGHT = 0.9
/** It opens in so long, and shuts in so long (s); going through one takes no less, and no longer. */
export const OPEN_S: Record<GateKind, number> = { pull: 0.4, shutter: 0.75 }
export const SHUT_S: Record<GateKind, number> = { pull: 0.45, shutter: 0.58 }
const LEAST_S: Record<GateKind, number> = { pull: 0.75, shutter: 1 }
const ROOM_LEAST_S = 0.5
/** No one is in it before it is so far open (0 to 1): slower they set out, if need be. */
const PASSABLE: Record<GateKind, number> = { pull: 0.5, shutter: 0.7 }
const MOST_S = 1.3
/** They are clear of its leaves this far before it, and of where it shuts this far beyond it (m). */
const CLEAR = 0.98
const PAST = 0.35

const STEPS = 12
const smooth = (k: number) => {
  const q = max(0, min(1, k))
  return q * q * (3 - 2 * q)
}

export class Passage {
  /** How long it takes, from the first step to the last (s). */
  readonly s: number
  /** How long it is till they are somewhere else, or may do as they like again: in by it, it has shut behind them (s). */
  readonly takes: number
  /** Points of their way, evenly far along it, and how long it is (m). */
  private points: At[]
  private far = 0
  private shutsAt: number
  /** How long they take to come to their full speed, and from it to rest (s): 0 where they are walking before it, or on after it. */
  private startS: number
  private endS: number

  constructor(
    readonly gate: Gate,
    readonly way: Way,
    readonly from: At,
    readonly to: At,
  ) {
    const { x, z, nx, nz, kind } = gate
    // (One curve: from where they stand, straight through it.)
    const side = way === 'in' ? 1 : -1
    const off = ((from.x - x) * nx + (from.z - z) * nz) * side
    const near = way === 'in' || way === 'leave' ? max(0, min(STRAIGHT, off / 2)) : 0
    const mid = this.isRest ? { x: (from.x + to.x) / 2, z: (from.z + to.z) / 2 } : { x: x + nx * near * side, z: z + nz * near * side }
    const at = (k: number) => ({ x: (1 - k) ** 2 * from.x + 2 * k * (1 - k) * mid.x + k * k * to.x, z: (1 - k) ** 2 * from.z + 2 * k * (1 - k) * mid.z + k * k * to.z })
    const all = Array.from({ length: STEPS * 4 + 1 }, (_, i) => at(i / (STEPS * 4)))
    const along = [0]
    for (let i = 1; i < all.length; i++) along.push(along[i - 1] + hypot(all[i].x - all[i - 1].x, all[i].z - all[i - 1].z))
    this.far = along.at(-1)!
    this.points = Array.from({ length: STEPS + 1 }, (_, i) => {
      const d = (this.far * i) / STEPS
      const j = max(1, along.findIndex((v) => v >= d - 1e-9))
      const k = along[j] > along[j - 1] ? (d - along[j - 1]) / (along[j] - along[j - 1]) : 0
      return { x: all[j - 1].x + (all[j].x - all[j - 1].x) * k, z: all[j - 1].z + (all[j].z - all[j - 1].z) * k }
    })
    const isRoom = way === 'leave' || way === 'arrive'
    let s = min(MOST_S, max(isRoom ? ROOM_LEAST_S : LEAST_S[kind], this.far / V + RAMP_S / 2))
    this.endS = this.isRest ? RAMP_S : 0
    this.startS = way === 'arrive' ? 0 : RAMP_S
    if (way !== 'arrive') {
      const toGate = max(0, along[max(0, all.findIndex((p) => ((p.x - x) * nx + (p.z - z) * nz) * side <= 0))])
      const passableS = OPEN_S[kind] * (0.5 - Math.sin(Math.asin(1 - 2 * PASSABLE[kind]) / 3))
      const isTooSoon = () => this.farAfter(passableS, s) > toGate
      while (isTooSoon() && this.startS < s - this.endS) this.startS = min(s - this.endS, this.startS + 0.05)
      while (isTooSoon() && s < MOST_S) this.startS = (s = min(MOST_S, s + 0.05)) - this.endS
    }
    this.s = s
    // (It shuts as soon as they are clear of it.)
    const clear = this.isRest ? CLEAR : PAST
    this.shutsAt = s
    for (let t = s; t > 0 && this.beyond(t) >= clear; t -= 0.02) this.shutsAt = t
    this.takes = this.isRest ? s : max(s, this.shutsAt + SHUT_S[kind])
  }
  get isRest() {
    return this.way === 'out' || this.way === 'arrive'
  }
  /** How far they are after so long, of a way that takes `s` (m, s): evenly faster, as fast as it takes, evenly slower. */
  private farAfter(t: number, s: number) {
    const { far, startS, endS } = this
    const v = far / (s - (startS + endS) / 2)
    const q = max(0, min(s, t))
    if (q < startS) return (v * q * q) / (2 * startS)
    if (q > s - endS) return far - (v * (s - q) ** 2) / (2 * endS)
    return v * (q - startS / 2)
  }
  /** Where they are after so long (s), and the way they face. */
  at(t: number): At & { facing: number } {
    const { s, far, points } = this
    const k = far ? (this.farAfter(t, s) / far) * STEPS : 0
    const i = max(0, min(STEPS - 1, Math.floor(k)))
    const [a, b] = [points[i], points[i + 1]]
    return { x: a.x + (b.x - a.x) * (k - i), z: a.z + (b.z - a.z) * (k - i), facing: atan2(b.x - a.x, b.z - a.z) }
  }
  /** How far they are past the gate after so long, the way they go (m; less than 0 before it). */
  beyond(t: number) {
    const { x, z } = this.at(t)
    const { gate, way } = this
    return ((x - gate.x) * gate.nx + (z - gate.z) * gate.nz) * (way === 'in' || way === 'arrive' ? -1 : 1)
  }
  /** How far it is open after so long, 0 to 1. */
  open(t: number) {
    const { kind } = this.gate
    return smooth(t / OPEN_S[kind]) * (1 - smooth((t - this.shutsAt) / SHUT_S[kind]))
  }
  get shuts() {
    return this.shutsAt
  }
  /** It is shut again, and they are through. */
  isOver = (t: number) => t >= max(this.takes, this.shutsAt + SHUT_S[this.gate.kind])
}

export const gateOf = ({ x, z, nx, nz, kind }: Door): Gate => ({ x, z, nx, nz, kind })
/** The door of a room. */
export function roomGate(plan: RoomPlan, slot: number): Gate {
  const { x, z, facing } = entryOf(plan, slot)
  const [nx, nz] = [-Math.sin(facing), -Math.cos(facing)]
  return { x: x + nx * COME_IN, z: z + nz * COME_IN, nx, nz, kind: 'pull' }
}
/** From where one stands, come in, to the wall its door is in (rooms.ts has the middle of the door's cell). */
const COME_IN = 1

export const goIn = (gate: Gate, from: At) => new Passage(gate, 'in', from, { x: gate.x - gate.nx * BEHIND, z: gate.z - gate.nz * BEHIND })
export const comeOut = (gate: Gate, to: At) => new Passage(gate, 'out', { x: gate.x - gate.nx * BEHIND, z: gate.z - gate.nz * BEHIND }, to)
export const leaveRoom = (gate: Gate, from: At) => new Passage(gate, 'leave', from, { x: gate.x + gate.nx * BEYOND, z: gate.z + gate.nz * BEYOND })
export const comeIntoRoom = (gate: Gate, to: At) => new Passage(gate, 'arrive', { x: gate.x + gate.nx * BEYOND, z: gate.z + gate.nz * BEYOND }, to)
