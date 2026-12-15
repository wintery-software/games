// A picture of the page flown from one box on the screen to another, as a card is: out along an arc to be shown large,
// and tossed, smaller, to where it goes. Its frames are for the page to play (Element.animate) on an element lying at
// rest in one of the boxes.

/** A box on the screen (CSS px: its middle and its size), and how far it is turned (rad, clockwise). */
export type Box = { x: number; y: number; w: number; h: number; turn?: number }

const lerp = (a: number, b: number, t: number) => a + (b - a) * t
/** Off at once, then slower and slower to its rest. */
const out = (t: number) => 1 - Math.max(0, 1 - t) ** 3

/** How far the arc's middle stands out from the straight line, of the line's length, and at least (px). */
const BULGE = 0.24
const BULGE_MIN = 44

/** Where it is, `t` of the time gone, flown from `from` to `to`: upright all the way, whole, larger and larger, along an arc that bulges up the screen. */
export function showAt(from: Box, to: Box, t: number): Box {
  const k = out(t)
  const dx = to.x - from.x
  const dy = to.y - from.y
  const far = Math.hypot(dx, dy) || 1
  // Square to the line, to its upper side; along a steep one to the side it is going to, so as not to leave the screen.
  const upper = dx < 0 ? -1 : 1
  const side = Math.abs(dy) > Math.abs(dx) && dy < 0 ? -upper : upper
  const bulge = 2 * Math.max(BULGE_MIN, far * BULGE)
  const mid = { x: (from.x + to.x) / 2 + ((side * dy) / far) * bulge, y: (from.y + to.y) / 2 - ((side * dx) / far) * bulge }
  const on = (a: number, b: number, c: number) => (1 - k) ** 2 * a + 2 * k * (1 - k) * b + k * k * c
  const w = lerp(from.w, to.w, k)
  return { x: on(from.x, mid.x, to.x), y: on(from.y, mid.y, to.y), w, h: (w * to.h) / to.w }
}

/** Where it is, `t` of the time gone, tossed from `from` to `to`: straight there, smaller and smaller, turned as it will lie. */
export function tossAt(from: Box, to: Box, t: number): Box {
  const k = out(t)
  return { x: lerp(from.x, to.x, k), y: lerp(from.y, to.y, k), w: lerp(from.w, to.w, k), h: lerp(from.h, to.h, k), turn: (to.turn ?? 0) * k }
}

/** Where it is, `t` of the time gone, snapped from `from` to `to`: drawn back a moment, then off faster and faster. */
export function snapAt(from: Box, to: Box, t: number): Box {
  const k = t < 0.28 ? -0.05 * Math.sin((Math.PI * t) / 0.28) : ((t - 0.28) / 0.72) ** 2.4
  return { x: lerp(from.x, to.x, k), y: lerp(from.y, to.y, k), w: lerp(from.w, to.w, k), h: lerp(from.h, to.h, k) }
}

/** The frames of a way (`at`, its pace in it) for an element that lies in `rest`; `light`: how bright it is at each moment. */
export function framesOf(at: (t: number) => Box, rest: Box, light: (t: number) => number, n = 40): Keyframe[] {
  return Array.from({ length: n + 1 }, (_, i) => {
    const b = at(i / n)
    return { transform: `translate(${b.x - rest.x}px, ${b.y - rest.y}px) rotate(${b.turn ?? 0}rad) scale(${b.w / rest.w}, ${b.h / rest.h})`, filter: `brightness(${light(i / n)})` }
  })
}
