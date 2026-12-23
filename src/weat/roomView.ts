// Where the camera looks in a room: at the middle of it while all of it has room on the page, clear of what lies over
// the world there; else after the player, but never farther than to the room's edges.

import type { RoomPlan } from './rooms'

type Point = { x: number; y: number; z: number }
/** How much of the page, from each of its edges, is kept clear of (px). */
export type Clear = { left: number; top: number; right: number; bottom: number }
/** The same as the room the picture has, from the middle of it to the right and up (units). */
export type Free = { left: number; right: number; bottom: number; top: number }

/** What of a room is outside its walls' inner sides, and under its floor (units). */
const ROOM_EDGE = 0.32

/** How wide a room is, and how high in the picture, whichever way it is turned (units); `raised`: how far over level ground the camera is (radians). */
export function sizeOfRoom({ w, d, h }: RoomPlan, raised: number) {
  const across = Math.hypot(w + ROOM_EDGE * 2, d + ROOM_EDGE * 2)
  return { w: across, h: across * Math.sin(raised) + (h + ROOM_EDGE) * Math.cos(raised) }
}

/** The middle of the picture along one way of it: `low` to `high` in the middle of what is free, or, longer than that, `at` as near to it as leaves none of it unused. */
export function middleFor(at: number, low: number, high: number, from: number, to: number) {
  if (high - low <= to - from) return (low + high - from - to) / 2
  return Math.max(low - from, Math.min(high - to, at - (from + to) / 2))
}

/** What is looked at, at the height of `at` (the player), of a room whose corner is at `corner`; `right` and `up`: the picture's ways. */
export function lookInto(plan: RoomPlan, corner: Point, at: Point, right: Point, up: Point, free: Free) {
  const along = (way: Point, p: Point) => way.x * p.x + way.y * p.y + way.z * p.z
  const corners = [-ROOM_EDGE, plan.w + ROOM_EDGE].flatMap((x) => [-ROOM_EDGE, plan.d + ROOM_EDGE].flatMap((z) => [-ROOM_EDGE, plan.h].map((y) => ({ x: corner.x + x, y: corner.y + y, z: corner.z + z }))))
  const middle = (way: Point, from: number, to: number) => {
    const all = corners.map((c) => along(way, c))
    return middleFor(along(way, at), Math.min(...all), Math.max(...all), from, to)
  }
  const u = middle(right, free.left, free.right)
  // (Up the picture is away over the ground, and up.)
  const flat = Math.hypot(up.x, up.z)
  const away = (middle(up, free.bottom, free.top) - at.y * up.y) / flat
  return { x: right.x * u + (up.x / flat) * away, z: right.z * u + (up.z / flat) * away }
}
