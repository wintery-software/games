// The words over things, kept off one another on the page (px).

export type Box = { left: number; top: number; right: number; bottom: number }

/** How far up a box goes to be clear of all the others by `gap`; 0: it is. */
export function upClear(box: Box, others: readonly Box[], gap: number) {
  let up = 0
  // (From the lowest up: clear of one, it may have come to the next.)
  for (const o of [...others].sort((a, b) => b.bottom - a.bottom)) {
    const isMet = box.left < o.right + gap && box.right > o.left - gap && box.top - up < o.bottom + gap && box.bottom - up > o.top - gap
    if (isMet) up = box.bottom - o.top + gap
  }
  return up
}
