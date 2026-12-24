// How much of the world is seen, from the nearest to the farthest: so much from the picture's foot to its head (m), set on
// the admin page for everyone (`view/…` in economy.ts), and the same in a window of any size.

import { DRIVE_ZOOM } from './driving'
import { valueOf, type ViewEnd } from './economy'

/** A picture taller than so many times its width counts as no taller: a phone held upright sees far enough to its sides, and more from its foot to its head. */
const TALL = 1.5
/** So much of a picture's height counts. */
export const heightThatCounts = (w: number, h: number) => Math.min(h, w * TALL)
export const seenFrom = (end: ViewEnd) => valueOf(end)!
/** What such a picture shows (m), from where so much is to be seen; at the wheel, more. */
export function shownIn({ w, h }: { w: number; h: number }, metres: number, isDriving = false) {
  const k = metres / heightThatCounts(w, h) / (isDriving ? DRIVE_ZOOM : 1)
  return { wide: w * k, high: h * k }
}
