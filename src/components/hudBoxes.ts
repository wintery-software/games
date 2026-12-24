import type { Box } from '@/weat/names'

// What of the page lies over the world, as it is now: each thing there is to see of the interface, by its box. It is read
// off the page itself, so whatever is put there, or moved, is told of with no word of its own.

/** Not the interface's: the world, and what stands in it at a thing. */
const WORLDS = '[data-world], [data-at-thing], [data-guide]'
const PICTURES = 'img, canvas, svg, video, button, input, textarea'
/** What takes up so much of the page each way lies under or over all of it, and is not in the way. */
const ALL_OF_IT = 0.9
/** Less is nothing to see (px): words for a screen reader alone. */
const LEAST_PX = 3

const isClear = (color: string) => /^transparent$|[,/] ?0\)$/.test(color)
const hasWords = (e: Element) => [...e.childNodes].some((n) => n.nodeType === Node.TEXT_NODE && !!n.nodeValue?.trim())
const isSeen = (e: Element, s: CSSStyleDeclaration) => e.matches(PICTURES) || !isClear(s.backgroundColor) || s.backgroundImage !== 'none' || s.boxShadow !== 'none' || parseFloat(s.borderTopWidth) > 0 || hasWords(e)

/** The boxes of it all (px of the page). */
export function hudBoxes() {
  const boxes: Box[] = []
  const look = (e: Element) => {
    if (e.matches(WORLDS)) return
    const s = getComputedStyle(e)
    if (s.display === 'none' || s.visibility !== 'visible' || s.opacity === '0') return
    if (isSeen(e, s)) {
      const { left, top, right, bottom, width, height } = e.getBoundingClientRect()
      const isAll = width > innerWidth * ALL_OF_IT && height > innerHeight * ALL_OF_IT
      if (!isAll) return void (width > LEAST_PX && height > LEAST_PX && boxes.push({ left, top, right, bottom }))
    }
    for (const c of e.children) look(c)
  }
  for (const e of document.body.children) look(e)
  return boxes
}
