// A finger drawn across the player's cards: the points of its way, close enough that it misses none.

/**
 * The points from (x0, y0) to (x1, y1), at most `step` apart: (x0, y0) left out, (x1, y1) the last.
 * A fast drag moves a long way between two events; each card on that way is under one of these.
 */
export function along(x0: number, y0: number, x1: number, y1: number, step: number): [number, number][] {
  const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / step))
  return Array.from({ length: n }, (_, i) => [x0 + ((x1 - x0) * (i + 1)) / n, y0 + ((y1 - y0) * (i + 1)) / n])
}

/**
 * The cards a drag chooses (or puts back): each card under its way, once, in the order it comes to
 * them; one already passed over is left as it is, so going back over cards changes nothing.
 */
export function swept(seen: Set<number>, points: [number, number][], pick: (x: number, y: number) => number | null): number[] {
  const out: number[] = []
  for (const [x, y] of points) {
    const id = pick(x, y)
    if (id === null || seen.has(id)) continue
    seen.add(id)
    out.push(id)
  }
  return out
}
