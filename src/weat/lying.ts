// What lies on the ground, thrown away or left by whoever died there: for how long, and how it is seen to go.

import { numbers } from './numbers'

/** How long a thing lies there (ms, the earth's own time, whether or not anyone is in the world). */
const LYING = numbers('lying', { min: [1, 1440] })
export const liesMs = () => LYING.min * 60_000
/** A thing so near is picked up (m). */
export const PICK_R = 1
/** It blinks for so long before it is gone (ms), so many times a second as it begins and as it ends. */
export const LIES_BLINK_MS = 30_000
const BLINK_HZ = [1, 3]
/** The part of each blink it is seen for. */
const SEEN = 0.65

/** Whether a thing with so long left (ms) is seen just now, or between two blinks. */
export function isLyingSeen(leftMs: number) {
  if (leftMs >= LIES_BLINK_MS) return true
  // (Its time is up, and the server's word of it is on its way.)
  if (leftMs <= 0) return false
  const [s, most] = [(LIES_BLINK_MS - leftMs) / 1000, LIES_BLINK_MS / 1000]
  // (Quicker and quicker, with no jump: the blinks so far, not the pace of now.)
  return (BLINK_HZ[0] * s + ((BLINK_HZ[1] - BLINK_HZ[0]) * s * s) / (2 * most)) % 1 < SEEN
}
