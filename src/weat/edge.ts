import type { Box } from './names'

// Where what leads to a place stands on the page (px): on the place itself, where that is to be seen, or, where it is not,
// as far towards it as the page is clear: at the page's edge, or at that of whatever of the interface lies before it.
// What stands there is a pin, its point at the foot, and what is over it.

type At = { x: number; y: number }
/** What the page leaves it: the page but for its margins and the safe area, what of the interface lies on it, and how large it is itself. */
export type Clearing = { page: Box; boxes: readonly Box[]; w: number; h: number }

/** So far it keeps from what lies on the page (px). */
const APART_PX = 8
/** A step longer than this in one picture is a leap, from one edge to another: it glides there instead, so soon (px, 1/s). */
const LEAP_PX = 24
const GLIDE_K = 14

/** Where a line from `from` to `to` goes into a box and out of it again (from 0 to 1 on the line, and beyond); null: it goes by it. */
function through(from: At, to: At, { left, top, right, bottom }: Box) {
  let [into, out] = [-Infinity, Infinity]
  for (const [at, by, low, high] of [
    [from.x, to.x - from.x, left, right],
    [from.y, to.y - from.y, top, bottom],
  ]) {
    if (!by) {
      if (at <= low || at >= high) return null
      continue
    }
    const [a, b] = [(low - at) / by, (high - at) / by]
    into = Math.max(into, Math.min(a, b))
    out = Math.min(out, Math.max(a, b))
  }
  return into < out ? { into, out } : null
}

const isIn = (p: At, b: Box) => p.x > b.left && p.x < b.right && p.y > b.top && p.y < b.bottom
const kept = (v: number, low: number, high: number) => (low > high ? (low + high) / 2 : Math.max(low, Math.min(high, v)))

/** Where the pin's point goes for a place at `to`, seen from `from` (the player): how far along the way there (1: on it). */
export function onTheWay(to: At, from: At, { page, boxes, w, h }: Clearing) {
  // (Where its point may be: all of it is then on the page, and clear of what lies there.)
  const room = { left: page.left + w / 2, top: page.top + h, right: page.right - w / 2, bottom: page.bottom }
  const taken = boxes.map((b) => ({ left: b.left - w / 2 - APART_PX, top: b.top - APART_PX, right: b.right + w / 2 + APART_PX, bottom: b.bottom + h + APART_PX }))
  const start = { x: kept(from.x, room.left, room.right), y: kept(from.y, room.top, room.bottom) }
  if (isIn(to, room) && !taken.some((b) => isIn(to, b))) return { ...start, k: 1 }
  let k = Math.max(0, Math.min(1, through(start, to, room)?.out ?? 0))
  // (What the player themself is under stops nothing.)
  for (const b of taken) {
    const way = !isIn(start, b) && through(start, to, b)
    if (way && way.into >= 0) k = Math.min(k, way.into)
  }
  return { ...start, k }
}

/** The pin, from picture to picture: it goes with the way there at once, and glides where it would leap from one edge to another. */
export class Edge {
  private last: { of: string; reach: number; at: number } | null = null
  /** How much farther out it still is than it is to be (px). */
  private over = 0

  /** Where its point is now; `of`: what it leads to, by name. */
  place(of: string, to: At, from: At, clearing: Clearing, now: number): At {
    const { x, y, k } = onTheWay(to, from, clearing)
    const [dx, dy] = [to.x - x, to.y - y]
    const far = Math.hypot(dx, dy)
    const reach = far * k
    if (this.last?.of === of) {
      const step = this.last.reach - reach
      if (Math.abs(step) > LEAP_PX) this.over += step
      this.over *= Math.exp((-GLIDE_K * (now - this.last.at)) / 1000)
      if (Math.abs(this.over) < 0.5) this.over = 0
    } else this.over = 0
    this.last = { of, reach, at: now }
    const by = far ? (reach + this.over) / far : 0
    return { x: x + dx * by, y: y + dy * by }
  }
  /** Nothing is led to. */
  clear() {
    this.last = null
  }
}
