import type { Camera } from '@/shared/settings'
import { art, LINE } from './pixels'

// The small map's compass and its rim, in squares (pixels.ts), worked out rather than drawn: the needle keeps to the
// squares however it is turned. Its letter is N in every language, and stays at the top while
// the needle turns, its red end to the north (the user's choice, 2026-12-23); in its place, or by its colour, what the
// camera keeps straight up is told (2026-12-24).

/** The compass's squares on a side; how far its case and its dial reach; and how far up its letter is. */
export const COMPASS = 27
const CASE_R = 11.4
const DIAL_R = 8.6
const NEEDLE_L = 7.6
const NEEDLE_W = 2.3
const LETTER_UP = 9
const N = art(`
  rrrrrrr
  rwrrrwr
  rwwrrwr
  rwrwrwr
  rwrrwwr
  rwrrrwr
  rrrrrrr`)
/** What is at its top, by what the camera keeps straight up: north, its letter; the way the player goes, an arrow; nothing, the letter faint. */
const TOPS: Record<Camera, readonly string[]> = {
  north: N,
  free: N.map((row) => row.replaceAll('r', 'N')),
  forward: art(`
  BBBBBBB
  BBBwBBB
  BBwwwBB
  BwwwwwB
  BBwwwBB
  BBwwwBB
  BBBBBBB`),
}

/** The light on what is round, from the upper left: the lighter of two inks, or the darker. */
const lit = (x: number, y: number, [light, shade]: readonly [string, string]) => (x + y < 0 ? light : shade)

/** Rows of the compass, north so far from up, the way a clock goes (rad). `camera`: what is kept straight up. */
export function compassSquares(north: number, camera: Camera = 'north'): string[] {
  const top = TOPS[camera]
  const c = (COMPASS - 1) / 2
  const [nx, ny] = [Math.sin(north), -Math.cos(north)]
  const [lx, ly] = [c - 3, c - LETTER_UP - 3]
  const inkAt = (i: number, j: number) => {
    const letter = top[j - ly]?.[i - lx]
    if (letter) return letter
    if (i >= lx - 1 && i <= lx + 7 && j >= ly - 1 && j <= ly + 7 && !((i === lx - 1 || i === lx + 7) && (j === ly - 1 || j === ly + 7))) return LINE
    const [x, y] = [i - c, j - c]
    const r = Math.hypot(x, y)
    if (r > CASE_R) return '.'
    if (r > CASE_R - 1) return LINE
    if (r > DIAL_R) return lit(x, y, ['w', 'W'])
    if (r > DIAL_R - 1) return LINE
    // Along the needle, and across it: the wider the nearer the middle; its left half lit.
    const [along, across] = [x * nx + y * ny, x * -ny + y * nx]
    if (Math.abs(across) <= NEEDLE_W * (1 - Math.abs(along) / NEEDLE_L)) return along > 0 ? (across < 0 ? 'r' : 'R') : across < 0 ? 'w' : 'W'
    return 'h'
  }
  return Array.from({ length: COMPASS }, (_, j) => Array.from({ length: COMPASS }, (_, i) => inkAt(i, j)).join(''))
}

/** How thick the rim is, in squares: a line, two of its own, a line. */
export const RIM_T = 4
/** Rows of a rim so many squares across. */
export function rimSquares(size: number): string[] {
  const c = (size - 1) / 2
  return Array.from({ length: size }, (_, j) =>
    Array.from({ length: size }, (_, i) => {
      const [x, y] = [i - c, j - c]
      const deep = size / 2 - Math.hypot(x, y)
      if (deep < 0 || deep >= RIM_T) return '.'
      return deep < 1 || deep >= RIM_T - 1 ? LINE : deep < 2 ? lit(x, y, ['w', 'W']) : lit(x, y, ['W', 'h'])
    }).join(''),
  )
}
