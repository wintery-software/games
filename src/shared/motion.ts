// Motion that never stops dead between its steps, nor jumps in speed: each step of it starts from where the last one has
// things, at the speed they have there, whenever it takes over. A step that comes to rest only nears it, slower and
// slower (a spring with no swing in it: e to the less and less); one that falls is as fast as it can be as it lands.
//
// A way says where things are, as numbers (a box on the screen, a point, a scale), so many ms after it began. What is
// more than numbers (a turn, a path round the table) is led by `near`, and carries its speed over with `carry`.

export type Way = (ms: number) => number[]
/** Where things are, and how fast they go (a ms). */
export type State = { at: number[]; v: number[] }

/**
 * A step that comes to rest: up to full speed in a few hundredths of its time (RISE), four fifths of the way there in the
 * first quarter of its time and all but there by half; what is left dies away fast (FALL: e to the less and less, over
 * the step's time), so that it is put down where it goes rather than drawn there slowly at the end, and never quite to nothing.
 */
const RISE = 20
const FALL = 10
/** How long a step of `ms` goes on before what is left of it is nothing at all. */
export const restOf = (ms: number) => ms * 1.3

/** Of the way to its rest, how much is behind it after `t` of a step that is there at 1: off from standing still, very fast, then nearer and nearer. */
export const near = (t: number) => (t <= 0 ? 0 : 1 - (RISE * Math.exp(-FALL * t) - FALL * Math.exp(-RISE * t)) / (RISE - FALL))
/** The speed a step takes over, as far as it carries in a step of `ms`: so many ms of it, all of it at first and then none. */
export const carry = (t: number, ms: number) => (t <= 0 ? 0 : (ms * (Math.exp((-FALL * t) / ms) - Math.exp((-RISE * t) / ms))) / (RISE - FALL))
/** Out and back while a step goes by: 1 at its most, when it is half way. */
export const swell = (t: number) => {
  const x = 13 * t
  return x <= 0 ? 0 : (x * x * Math.exp(2 - x)) / 4
}

/** Between two moments this far apart (ms), speed is taken. */
const DT = 0.5
export function stateOf(way: Way, ms: number): State {
  const a = way(Math.max(0, ms - DT))
  const b = way(ms + DT)
  const dt = ms + DT - Math.max(0, ms - DT)
  return { at: way(ms), v: b.map((x, i) => (x - a[i]) / dt) }
}

/** To rest at `to`, there in `ms`. */
export const settling = (from: State, to: number[], ms: number): Way => (t) => to.map((x, i) => from.at[i] + (x - from.at[i]) * near(t / ms) + from.v[i] * carry(t, ms))

/** To `to` in `ms`, faster and faster, as what falls: there at full speed (`hard`: 2 as gravity has it; more, and it is later and harder). */
export const falling = (from: State, to: number[], ms: number, hard = 2): Way => (t) => {
  const u = Math.min(1, t / ms)
  return to.map((x, i) => from.at[i] + from.v[i] * u * ms + (x - from.at[i] - from.v[i] * ms) * u ** hard)
}

// A picture of the page flown over it.

/** A box on the screen (CSS px): its middle and its size. */
export type Box = { x: number; y: number; w: number; h: number }
export const boxOf = ([x, y, w]: number[], like: Box): Box => ({ x, y, w, h: (w * like.h) / like.w })
export const atBox = (b: Box) => [b.x, b.y, b.w]

/** How far the arc's middle stands out from the straight line, of the line's length, and at least (px). */
const BULGE = 0.24
const BULGE_MIN = 44
/** What is shown is this much smaller, and this much of its height lower, as it comes, than it would be in the end: it grows and rises on, ever slower (ms to be there). */
const CREEP = 0.06
const CREEP_UP = 0.03
const CREEP_MS = 6800

/** Out of `from`, upright and larger and larger along an arc that bulges up the screen, to be shown at `to`: there in `ms`, and still drifting on. */
export function showing(from: Box, to: Box, ms: number): Way {
  const rest = { x: to.x, y: to.y + to.h * CREEP_UP, w: to.w * (1 - CREEP) }
  const dx = rest.x - from.x
  const dy = rest.y - from.y
  const far = Math.hypot(dx, dy) || 1
  // Square to the line, to its upper side; along a steep one to the side it is going to, so as not to leave the screen.
  const upper = dx < 0 ? -1 : 1
  const side = Math.abs(dy) > Math.abs(dx) && dy < 0 ? -upper : upper
  const bulge = 2 * Math.max(BULGE_MIN, far * BULGE)
  const mid = { x: (from.x + rest.x) / 2 + ((side * dy) / far) * bulge, y: (from.y + rest.y) / 2 - ((side * dx) / far) * bulge }
  return (t) => {
    const k = near(t / ms)
    const on = (a: number, b: number, c: number) => (1 - k) ** 2 * a + 2 * k * (1 - k) * b + k * k * c
    const creep = near(t / CREEP_MS)
    return [on(from.x, mid.x, rest.x), on(from.y, mid.y, rest.y) + (to.y - rest.y) * creep, from.w + (rest.w - from.w) * k + (to.w - rest.w) * creep]
  }
}

/** The frames of a way for an element that lies at `rest`, `ms` long, a frame each `each` ms; `look`: what else it has at a moment. */
export function framesOf(way: Way, rest: Box, ms: number, look?: (ms: number) => Keyframe, each = 16): Keyframe[] {
  const n = Math.ceil(ms / each)
  return Array.from({ length: n + 1 }, (_, i) => {
    const t = (i / n) * ms
    const [x, y, w] = way(t)
    return { transform: `translate(${x - rest.x}px, ${y - rest.y}px) scale(${w / rest.w})`, ...look?.(t) }
  })
}
