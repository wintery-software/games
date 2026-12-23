// Words told over the world in one place at one time: none over another.

/** On the page (px): the middle of its foot, and its size. */
export type Told = { x: number; y: number; w: number; h: number }
const GAP_PX = 4

/** How far up each has to go (px) to lie over none told after it. (`words`: the oldest first.) */
export function raised(words: readonly Told[]): number[] {
  const placed: Told[] = []
  const ups = words.map(() => 0)
  for (let i = words.length - 1; i >= 0; i--) {
    const word = { ...words[i] }
    for (;;) {
      const under = placed.find((p) => Math.abs(p.x - word.x) < (p.w + word.w) / 2 + GAP_PX && word.y > p.y - p.h - GAP_PX && p.y > word.y - word.h - GAP_PX)
      if (!under) break
      word.y = under.y - under.h - GAP_PX
    }
    placed.push(word)
    ups[i] = words[i].y - word.y
  }
  return ups
}
