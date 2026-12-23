// Words told over the world in one place at one time: none over another.

/** On the page (px): the middle of its foot, its size, and how far up out of the way it is now (null: only just told). */
export type Told = { x: number; y: number; w: number; h: number; up: number | null }
const GAP_PX = 4

/** How far up each has to go (px) to lie clear of those under it, in the order they lie in now: none goes past another. (`words`: the oldest first, which of two at one height is the upper.) */
export function raised(words: readonly Told[]): number[] {
  const ups = words.map(() => 0)
  const placed: { x: number; w: number; top: number }[] = []
  const seenAt = (i: number) => words[i].y - (words[i].up ?? 0)
  for (const i of [...words.keys()].sort((a, b) => seenAt(b) - seenAt(a) || b - a)) {
    const { x, y, w, h } = words[i]
    const under = placed.filter((p) => Math.abs(p.x - x) < (p.w + w) / 2 + GAP_PX)
    const foot = Math.min(y, ...under.map((p) => p.top - GAP_PX))
    ups[i] = y - foot
    placed.push({ x, w, top: foot - h })
  }
  return ups
}

/** How long words stay (s): one alone; what each further row adds; and the longest. */
const ALONE_S = 1
const ROW_S = 0.5
const LONGEST_S = 4
/** How long `rows` of them, there at one time, take to read (s). */
export const readS = (rows: number) => Math.min(LONGEST_S, ALONE_S + ROW_S * (rows - 1))
