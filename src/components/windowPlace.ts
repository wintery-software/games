// Where a floating window (FloatingWindow.tsx) stands on the page. It is kept as a share of the room it has to move in,
// each way: 0 at the left (or the top), 1 at the right (or the foot), so that on a page of another size it stands alike.

export type Point = { x: number; y: number }
export type Size = { w: number; h: number }

/** A window comes no nearer to the page's edges (px). */
export const EDGE_PX = 12
/** Windows opened at one place lie so far one from another (px). */
export const APART_PX = 32
const SAME_PX = 16

/** The nearest place to `at` (its top left corner, px) at which all of it is on the page; one too large for the page is in its middle, but for its top, which stays in sight. */
export function keptOnPage(at: Point, size: Size, page: Size): Point {
  const keep = (v: number, long: number, of: number) => (long > of - EDGE_PX * 2 ? Math.max(0, (of - long) / 2) : Math.max(EDGE_PX, Math.min(of - EDGE_PX - long, v)))
  return { x: keep(at.x, size.w, page.w), y: keep(at.y, size.h, page.h) }
}
/** The room it has to move in (px). */
const roomFor = (long: number, of: number) => Math.max(0, of - EDGE_PX * 2 - long)
export const atShare = (share: Point, size: Size, page: Size): Point => keptOnPage({ x: EDGE_PX + share.x * roomFor(size.w, page.w), y: EDGE_PX + share.y * roomFor(size.h, page.h) }, size, page)
export function shareOf(at: Point, size: Size, page: Size): Point {
  const share = (v: number, room: number) => (room ? Math.max(0, Math.min(1, (v - EDGE_PX) / room)) : 0.5)
  return { x: share(at.x, roomFor(size.w, page.w)), y: share(at.y, roomFor(size.h, page.h)) }
}
export type Box = Point & Size
/** What stands in the middle of the page is so high there, and is kept so far from a window's edge (px); in a room narrower than the last between windows it is not to be seen at all. */
const MIDDLE_H_PX = 160
const CLEAR_PX = 110
const LEAST_W_PX = 160
/** How far to the right of the page's middle (px; under 0: to the left) the player is seen clear of the windows, as near the middle as can be; null: there is no room for them. */
export function besideWindows(boxes: readonly Box[], page: Size): number | null {
  const middle = page.w / 2
  let from = 0
  let nearest: number | null = null
  const over = boxes.filter((b) => b.y < page.h / 2 + MIDDLE_H_PX / 2 && b.y + b.h > page.h / 2 - MIDDLE_H_PX / 2).sort((a, b) => a.x - b.x)
  for (const { x, w } of [...over, { x: page.w, w: 0 }]) {
    if (x - from >= LEAST_W_PX) {
      const clear = Math.min(CLEAR_PX, (x - from) / 2)
      const by = Math.max(from + clear, Math.min(x - clear, middle)) - middle
      if (nearest === null || Math.abs(by) < Math.abs(nearest)) nearest = by
    }
    from = Math.max(from, x + w)
  }
  return nearest
}
/** `at`, or beside it, so that it covers none of those open there already. */
export function clearOf(at: Point, others: readonly Point[], size: Size, page: Size): Point {
  // (Where there is no room below and to the right, up and to the left.)
  const { x, y } = keptOnPage({ x: at.x + APART_PX, y: at.y + APART_PX }, size, page)
  const by = { x: x > at.x ? APART_PX : -APART_PX, y: y > at.y ? APART_PX : -APART_PX }
  let to = at
  for (let i = 0; i < others.length && others.some((o) => Math.hypot(o.x - to.x, o.y - to.y) < SAME_PX); i++) to = keptOnPage({ x: to.x + by.x, y: to.y + by.y }, size, page)
  return to
}
