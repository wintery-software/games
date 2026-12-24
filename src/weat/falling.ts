// A player falls: how their body goes down, for all who see it; and, for the one it happens to, how it is seen: the
// world slows, the camera comes in and round, and the colours go, one curve each; and once they are told of it, what
// is about them is seen as it is now: the world catches up with the others' and goes on at its own pace, the camera,
// still on them, draws off, and some of the colours are back. None of it starts or stops dead: each comes from the
// speed there was and only nears rest. The slow world is this page's alone: what the server says meanwhile waits its
// turn (play.ts), and the world of the others goes on.

/** How slow the world gets, and how soon (s). */
const PACE_MIN = 0.22
const PACE_S = 0.24
/** How soon the camera is in, and the colours are gone (1/s); and what is left to come in after that, and how slowly (s). */
const NEAR_K = 2
const DRAIN_K = 1.5
const DRIFT = 0.12
const DRIFT_S = 7
/** How far round the camera goes (rad). */
const ROUND_RAD = 0.3
/** So long after the fall one is told of it (s), and the picture then makes room for the words, so soon (1/s). */
export const TOLD_S = 3.6
const ASIDE_K = 3.2
/** From then on the world is as it is now, so soon (1/s); and the camera draws off by so much of the way it came, so soon (1/s), and so much of the colour is back. */
const CATCH_UP_K = 0.6
const OFF = 0.6
const OFF_K = 1.1
const COLOUR_BACK = 0.45

/** A body is on the ground after so long (s), comes up from it once more by so much (of a quarter turn), and for so long (s). */
export const DOWN_S = 0.72
const BOUNCE = 0.05
const BOUNCE_S = 0.18
/** How soon its limbs are out of what they did (s), and at rest on the ground (1/s). */
const LIMP_S = 0.14
const REST_K = 9

const { exp, max, min, PI, sin } = Math

/** From 0, at rest, to near 1: with no start or end to be seen. */
export const eased = (s: number, k: number) => (s <= 0 ? 0 : 1 - (1 + k * s) * exp(-k * s))
/** How far the slowed world is behind the clock, so long after the fall, and how fast that grows (s). */
const behindAt = (s: number) => (1 - PACE_MIN) * (s - PACE_S * (1 - exp(-s / PACE_S)))
const [TOLD_BEHIND_S, TOLD_BEHIND_V] = [behindAt(TOLD_S), (1 - PACE_MIN) * (1 - exp(-TOLD_S / PACE_S))]
/** How much of the world's time has gone by, so long after the fall (s): slowly, until they are told of it, and then until it is as late there as it is. */
export function worldAt(s: number) {
  const after = s - TOLD_S
  return s - (after < 0 ? behindAt(s) : (TOLD_BEHIND_S + (TOLD_BEHIND_V + CATCH_UP_K * TOLD_BEHIND_S) * after) * exp(-CATCH_UP_K * after))
}

/** The player's own fall, as they see it. */
export class Falling {
  /** Since it began (s): on the clock, and in the slowed world. */
  s = 0
  worldS = 0
  /** The player has been told of it. */
  isTold = false
  /** A frame of `dt` s: how much of it goes by in the world. */
  step(dt: number) {
    const was = this.worldS
    this.s += dt
    this.worldS = worldAt(this.s)
    return this.worldS - was
  }
  /** How far the camera is in, 0 to 1, and a little over. */
  get near() {
    return eased(this.s, NEAR_K) + DRIFT * eased(this.s, 1 / DRIFT_S)
  }
  /** How much larger they are seen for it: as far as it is in, until it draws off again. */
  get close() {
    return this.near * (1 - OFF * eased(this.s - TOLD_S, OFF_K))
  }
  /** How far round it has gone (rad). */
  get round() {
    return ROUND_RAD * (eased(this.s, NEAR_K / 2) + eased(this.s, 1 / DRIFT_S))
  }
  /** How much of the colour is gone, 0 to 1. */
  get drain() {
    return eased(this.s, DRAIN_K) * (1 - COLOUR_BACK * this.aside)
  }
  /** How far the picture has made room for the words, 0 to 1. */
  get aside() {
    return eased(this.s - TOLD_S + 0.2, ASIDE_K)
  }
}

/** A body on its way down: since when (s), the way it faced and the way it comes to face (rad), and whether it falls on its face. */
export type Body = { s: number; from: number; to: number; isForward: boolean; hasLanded: boolean; /** Off their feet already as they died: they lie as that has them (motion.ts). */ isLaid?: boolean }

/** The ways round `away` a body is let fall, the nearest first (rad). */
const WAYS = [0, 0.5, -0.5, 1, -1, 1.6, -1.6, 2.3, -2.3, PI]
const turnOf = (a: number, b: number) => Math.atan2(sin(b - a), Math.cos(b - a))

/** One facing `facing` falls, driven the way `away` (rad), or, where that way is not free, the nearest that is. On their back or on their face: whichever turns them less. */
export function bodyOf(facing: number, away: number, isFree: (way: number) => boolean): Body {
  const way = away + (WAYS.find((w) => isFree(away + w)) ?? 0)
  const isForward = Math.abs(turnOf(facing, way)) < PI / 2
  return { s: 0, from: facing, to: facing + turnOf(facing, isForward ? way : way + PI), isForward, hasLanded: false }
}

/** How a body lies: `down`, 0 standing to 1 on the ground; `limp`, how far its limbs are out of what they did; `fling`, how far they are thrown out by the fall; `rest`, how far they have come to rest; `facing` (rad). */
export type Pose = { down: number; limp: number; fling: number; rest: number; facing: number; isForward: boolean }

export function poseOf(b: Body): Pose {
  const k = min(1, b.s / DOWN_S)
  const after = max(0, b.s - DOWN_S)
  // (Struck, it is on its way at once, and ever faster, as what topples is.)
  const down = 0.22 * k + 0.78 * k ** 2.6 - (after && after < BOUNCE_S ? BOUNCE * sin((after / BOUNCE_S) * PI) : 0)
  return { down, limp: eased(b.s, 3 / LIMP_S), fling: sin(k * PI * 0.5), rest: 1 - exp(-after * REST_K), facing: b.from + (b.to - b.from) * k * k * (3 - 2 * k), isForward: b.isForward }
}
/** It meets the ground now. */
export function lands(b: Body) {
  if (b.hasLanded || b.s < DOWN_S) return false
  return (b.hasLanded = true)
}
