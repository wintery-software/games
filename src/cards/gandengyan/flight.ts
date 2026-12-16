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
 * - burn: up into the flame, turning slowly, and gone there;
 * - stream: a wide arc, one way or the other;
 * - arc: an arc;
 * - slam: thrown up, and down on the baize as hard as it falls (the one that does not slow down to land).
 */
export type Style = 'whirl' | 'spark' | 'drag' | 'sway' | 'burn' | 'stream' | 'arc' | 'slam'

export type Flight = {
  style: Style
  /** 0 to 1, the card's own. */
  seed: number
  /** Which side of the straight way it bends to. */
  side: 1 | -1
  /** What a whirl goes round (y: the baize). */
  axis: THREE.Vector3
  /** Which way round. */
  spin: 1 | -1
}

/** How an effect of this kind carries a card, for what it does with it. */
export function styleOf(kind: VfxKind, doing: 'give' | 'draw' | 'discard', isSwap: boolean): Style {
  if (kind === 'tornado') return 'whirl'
  if (isSwap) return 'stream'
  if (doing === 'discard') return kind === 'fire' ? 'burn' : 'arc'
  return ({ lightning: 'spark', curse: 'drag', shadow: 'sway', frost: 'arc', fire: 'stream', light: 'arc', time: 'stream', paradox: 'stream' } as const)[kind]
}

type Pose = { p: THREE.Vector3; q: THREE.Quaternion; s: number }

const UP = new THREE.Vector3(0, 1, 0)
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
  const turn = new THREE.Quaternion()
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
    p.set(f.axis.x + r * Math.cos(from + round), THREE.MathUtils.lerp(a.p.y, b.p.y, k) + (90 + 190 * f.seed) * held, f.axis.z + r * Math.sin(from + round))
    // Turned with its way round; and over itself once, as it goes.
    const end = new THREE.Quaternion().setFromAxisAngle(UP, way).multiply(b.q)
    q.setFromAxisAngle(UP, -round).multiply(new THREE.Quaternion().slerpQuaternions(a.q, end, k))
    turn.setFromAxisAngle(X, 2 * Math.PI * k * (f.seed > 0.5 ? 1 : -1))
    q.multiply(turn)
  } else {
    const burn = f.style === 'burn'
    // (Burning, it is over its place in the hand first, and goes as it comes down.)
    if (burn) k = smooth((u - 0.22) / 0.78)
    const slam = f.style === 'slam'
    if (f.style === 'drag') k += 0.035 * Math.sin(6 * Math.PI * u) * held
    const line = b.p.clone().sub(a.p)
    const aside = new THREE.Vector3(-line.z, 0, line.x).normalize().multiplyScalar(f.side)
    p.copy(a.p).addScaledVector(line, k)
    const { bend, lift, roll } = { spark: { bend: 14, lift: 46, roll: 1 }, drag: { bend: 10, lift: 34, roll: 0 }, sway: { bend: 46, lift: 84, roll: 0 }, burn: { bend: 0, lift: 0, roll: 1 }, stream: { bend: 150, lift: 150, roll: 1 }, arc: { bend: 46, lift: 76, roll: 1 }, slam: { bend: 0, lift: 0, roll: 0 } }[f.style]
    p.addScaledVector(aside, bend * (0.7 + 0.6 * f.seed) * bump(k))
    if (!slam) p.y += (lift + 30 * f.seed) * bump(k)
    if (burn) p.y += (110 + 50 * f.seed) * smooth(u / 0.5) * (1 - smooth((u - 0.46) / 0.54))
    if (slam) {
      const w = u ** 1.4
      p.y += 4 * 210 * w * (1 - w)
    }
    if (f.style === 'spark') p.addScaledVector(aside, 7 * Math.sin(u * 46 + f.seed * 9) * held)
    if (f.style === 'sway') p.addScaledVector(aside, 20 * Math.sin(u * 8 + f.seed * 6) * held)
    q.slerpQuaternions(a.q, b.q, smooth(u / (burn ? 1 : 0.9)))
    // Swung to its way as it goes, and over itself along its long side.
    const bank = { spark: 0.5, drag: 0.2, sway: 0.45, burn: 0.35, stream: 0.7, arc: 0.4, slam: 0.3 }[f.style] * held
    turn.setFromAxisAngle(X, bank * f.side)
    q.multiply(turn)
    if (roll) q.multiply(turn.setFromAxisAngle(Z, 2 * Math.PI * roll * f.side * smooth(u)))
  }
  if (out) p.addScaledVector(out, smooth(t / 0.22) * (1 - smooth((t - 0.22) / 0.4)))
  if (into) p.addScaledVector(into, smooth((t - 0.3) / 0.35) * (1 - smooth((t - 0.62) / 0.38)))
  return { p, q, s: THREE.MathUtils.lerp(a.s, b.s, f.style === 'burn' ? smooth((u - 0.62) / 0.38) : smooth(u)) }
}

const X = new THREE.Vector3(1, 0, 0)
const Z = new THREE.Vector3(0, 0, 1)
