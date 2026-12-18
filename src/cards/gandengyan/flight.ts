// The way a card goes when a skill card's effect (vfx.ts) has hold of it: one curve from where it was to where it ends
// up, smooth all the way, so nothing it passes through stops it; its last stretch, slower and slower, is the room's
// (HAND_OVER).

import * as THREE from 'three'

import type { VfxKind } from './vfx'

/** This much of the way along, the card goes on to its rest as any other does, from the speed it has (shared/motion.ts). */
export const HAND_OVER = 0.84

/** Smooth from 0 to 1, its speed and its acceleration nothing at both ends (0 before, 1 after). */
export const smooth = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * t * (t * (6 * t - 15) + 10))

/**
 * - whirl: drawn in to an axis, round it, and flung out;
 * - spark: fast and low, crackling;
 * - drag: pulled in, tug by tug;
 * - sway: carried, swinging from side to side;
 * - stream: a wide arc, one way or the other;
 * - arc: an arc;
 * - slam: thrown up, and down on the baize as hard as it falls (the one that does not slow down to land).
 */
export type Style = 'whirl' | 'spark' | 'drag' | 'sway' | 'stream' | 'arc' | 'slam'

export type Flight = {
  style: Style
  /** 0 to 1, the card's own. */
  seed: number
  /** Which side of the straight way it bends to. */
  side: 1 | -1
  /** What a whirl goes round (y: the baize). */
  axis: THREE.Vector3
  /** How far that leans, for each mm up (across the baize). */
  lean?: THREE.Vector3
  /** Which way round. */
  spin: 1 | -1
  /** A slam's: how strong (see bombPower). */
  power?: number
}

/** How an effect of this kind carries a card, for what it does with it. */
export function styleOf(kind: VfxKind, isSwap: boolean): Style {
  if (kind === 'tornado') return 'whirl'
  if (isSwap) return 'stream'
  return ({ lightning: 'spark', curse: 'drag', shadow: 'sway', frost: 'arc', fire: 'stream', light: 'arc', time: 'stream', paradox: 'stream' } as const)[kind]
}

type Pose = { p: THREE.Vector3; q: THREE.Quaternion; s: number }

const bump = (k: number) => Math.sin(Math.PI * k)

/**
 * Where the card is, `t` (0 to 1) of the way from `a` to `b`. `out` and `into`: how far it goes straight up the hand's
 * face to be clear of the cards beside it, leaving a hand held up and coming into one (null: neither).
 */
export function flyAt(f: Flight, a: Pose, b: Pose, t: number, out: THREE.Vector3 | null, into: THREE.Vector3 | null): Pose {
  // Clear of the hand first, and over its place before it goes down into it: the way itself between the two.
  const t0 = out ? 0.08 : 0
  const t1 = into ? 0.84 : 1
  const u = Math.min(1, Math.max(0, (t - t0) / (t1 - t0)))
  const held = smooth(u / 0.45) * (1 - smooth((u - 0.55) / 0.45))
  const p = new THREE.Vector3()
  const q = new THREE.Quaternion()
  let k = smooth(u)
  if (f.style === 'whirl') {
    const ax = a.p.x - f.axis.x
    const az = a.p.z - f.axis.z
    const bx = b.p.x - f.axis.x
    const bz = b.p.z - f.axis.z
    const from = Math.atan2(az, ax)
    const gap = THREE.MathUtils.euclideanModulo((Math.atan2(bz, bx) - from) * f.spin, 2 * Math.PI)
    const way = f.spin * (gap + 2 * Math.PI * (gap > Math.PI ? 2 : 3))
    const round = way * k
    const core = 64 + 74 * f.seed
    const r = THREE.MathUtils.lerp(THREE.MathUtils.lerp(Math.hypot(ax, az), core, smooth(u / 0.5)), Math.hypot(bx, bz), smooth((u - 0.5) / 0.5))
    const high = (90 + 190 * f.seed) * held
    p.set(f.axis.x + r * Math.cos(from + round), THREE.MathUtils.lerp(a.p.y, b.p.y, k) + high, f.axis.z + r * Math.sin(from + round))
    if (f.lean) p.addScaledVector(f.lean, high)
    q.copy(heldAs(f, a.q, b.q, 0))
  } else {
    const slam = f.style === 'slam'
    if (f.style === 'drag') k += 0.035 * Math.sin(6 * Math.PI * u) * held
    const line = b.p.clone().sub(a.p)
    const aside = new THREE.Vector3(-line.z, 0, line.x).normalize().multiplyScalar(f.side)
    p.copy(a.p).addScaledVector(line, k)
    const { bend, lift } = { spark: { bend: 14, lift: 46 }, drag: { bend: 10, lift: 34 }, sway: { bend: 46, lift: 84 }, stream: { bend: 150, lift: 150 }, arc: { bend: 46, lift: 76 }, slam: { bend: 0, lift: 0 } }[f.style]
    p.addScaledVector(aside, bend * (0.7 + 0.6 * f.seed) * bump(k))
    if (!slam) p.y += (lift + 30 * f.seed) * bump(k)
    if (slam) {
      const w = u ** 1.4
      p.y += 4 * 210 * (0.75 + 0.25 * (f.power ?? 1)) * w * (1 - w)
    }
    if (f.style === 'spark') p.addScaledVector(aside, 7 * Math.sin(u * 46 + f.seed * 9) * held)
    if (f.style === 'sway') p.addScaledVector(aside, 20 * Math.sin(u * 8 + f.seed * 6) * held)
    q.copy(heldAs(f, a.q, b.q, slam ? smooth((u - 0.75) / 0.25) : 0))
  }
  if (out) p.addScaledVector(out, smooth(t / 0.22) * (1 - smooth((t - 0.22) / 0.4)))
  if (into) p.addScaledVector(into, smooth((t - 0.3) / 0.35) * (1 - smooth((t - 0.62) / 0.38)))
  return { p, q, s: THREE.MathUtils.lerp(a.s, b.s, smooth(u)) }
}

const FACE = new THREE.Vector3(0, 1, 0)
const HALF_TURN = new THREE.Quaternion()
/** Whether a flight holds its card half turned: chosen as it takes off, and kept (its end moves a little as it goes). */
const halved = new WeakMap<Flight, boolean>()

/**
 * How a card is turned on its way from `a` to `b`: not at all, neither round nor over, as it takes off all the way;
 * `landing` (0 to 1) of the turn to `b` made (none, but for a slam: the room makes it as the card settles, from
 * standing still, the short way). A back that stays a back looks the same turned half round, so it is held as the half
 * turn that leaves the least to turn at the end (never more than a quarter in its own plane), the one it took off as.
 */
function heldAs(f: Flight, a: THREE.Quaternion, b: THREE.Quaternion, landing: number) {
  const na = FACE.clone().applyQuaternion(a)
  const turned = HALF_TURN.setFromAxisAngle(na, Math.PI).clone().multiply(a)
  let isHalved = halved.get(f)
  if (isHalved === undefined) {
    isHalved = na.y < 0 && FACE.clone().applyQuaternion(b).y < 0 && Math.abs(turned.dot(b)) > Math.abs(a.dot(b))
    halved.set(f, isHalved)
  }
  const from = isHalved ? turned : a.clone()
  return landing > 0 ? from.slerp(b, landing) : from
}
