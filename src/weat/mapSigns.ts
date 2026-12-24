import type { LandmarkKind } from './landmarks'
import { art, outlined } from './pixels'

// What the small map shows, as pictures in its own squares (pixels.ts): the player's home, their mark and where they fell,
// each a thing by itself; and every other place, a sign of 7 by 7 on a plate of its trade's colour (mapIcons.ts).

export const HOME = outlined(art(`
  ....b....
  ...bbb...
  ..bbbbb..
  .bbbbbbb.
  bbbbbbbbb
  .iiiiiii.
  .iiBBBii.
  .iiBBBii.`))
export const SKULL = outlined(art(`
  .wwwwwww.
  wwwwwwwww
  wkkwwwkkw
  wkkwwwkkw
  wwwwkwwww
  .wwwwwww.
  ..wkwkw..`))
/** Its point on the place. */
export const PIN = outlined(art(`
  ..bbb..
  .bbbbb.
  bbwwwbb
  bbwwwbb
  bbwwwbb
  .bbbbb.
  ..bbb..
  ...b...
  ...b...`))

/** `w` drawn on the plate. The way out of a room has one too. */
export const SIGNS: Record<LandmarkKind | 'exit', string[]> = {
  home: art(`
    ...w...
    ..www..
    .wwwww.
    wwwwwww
    .wwwww.
    .ww.ww.
    .ww.ww.`),
  flats: art(`
    .wwwww.
    .w.w.w.
    .wwwww.
    .w.w.w.
    .wwwww.
    .ww.ww.
    .ww.ww.`),
  fuel: art(`
    wwww...
    w..w.w.
    w..w..w
    wwwww.w
    wwww.ww
    wwww...
    wwww...`),
  guns: art(`
    .......
    wwwwwww
    wwwwwww
    .www.w.
    .www...
    ww.....
    ww.....`),
  alliance: art(`
    w......
    wwwwww.
    wwwwwww
    wwwwww.
    w......
    w......
    w......`),
  aid: art(`
    ..www..
    ..www..
    wwwwwww
    wwwwwww
    wwwwwww
    ..www..
    ..www..`),
  police: art(`
    ...w...
    ..www..
    wwwwwww
    .wwwww.
    ..www..
    .ww.ww.
    .w...w.`),
  station: art(`
    .wwwww.
    .w...w.
    .w...w.
    .wwwww.
    .w.w.w.
    .wwwww.
    w.....w`),
  underpass: art(`
    ...ww..
    ...ww..
    .wwww..
    w.ww.w.
    ..www..
    .w..w..
    w...w..`),
  food: art(`
    w.w..ww
    w.w..ww
    www..ww
    .w...ww
    .w....w
    .w....w
    .w....w`),
  garage: art(`
    .w...w.
    .w...w.
    .wwwww.
    ..www..
    ..www..
    ..www..
    ..www..`),
  warehouse: art(`
    ...w...
    .wwwww.
    wwwwwww
    w.....w
    w.www.w
    w.....w
    w.www.w`),
  office: art(`
    ..www..
    ..w.w..
    wwwwwww
    wwwwwww
    ...w...
    wwwwwww
    wwwwwww`),
  bank: art(`
    ...w...
    .wwwww.
    wwwwwww
    .w.w.w.
    .w.w.w.
    .w.w.w.
    wwwwwww`),
  clinic: art(`
    .ww.ww.
    wwwwwww
    wwwwwww
    wwwwwww
    .wwwww.
    ..www..
    ...w...`),
  store: art(`
    wwwwwww
    w.w.w.w
    wwwwwww
    .w...w.
    .w.www.
    .w.www.
    .w.www.`),
  shut: art(`
    ww...ww
    .ww.ww.
    ..www..
    ...w...
    ..www..
    .ww.ww.
    ww...ww`),
  exit: art(`
    www....
    w...w..
    w...ww.
    w.wwwww
    w...ww.
    w...w..
    www....`),
}

/** How far a plate reaches past its sign, on each side: one square, and the line round it. */
export const PLATE_T = 2

export const ROBOT = outlined(['rr', 'rr'])

/** The player's arrow, in squares on a side; from its middle: its point, its two tails and the notch between them. */
const ARROW = 11
const [TIP, TAIL_X, TAIL_Y, NOTCH] = [-4.1, 3.1, 3.1, 1.7]
/** The way someone faces, so far from up (rad): an arrow that keeps to the squares however it is turned. */
export function arrowSquares(heading: number): string[] {
  const [sin, cos] = [Math.sin(heading), Math.cos(heading)]
  const c = (ARROW - 1) / 2
  const rows = Array.from({ length: ARROW }, (_, j) =>
    Array.from({ length: ARROW }, (_, i) => {
      // (As it lies with the arrow pointing up; one half mirrors the other.)
      const [x, y] = [(i - c) * cos + (j - c) * sin, (c - i) * sin + (j - c) * cos]
      const wide = ((y - TIP) / (TAIL_Y - TIP)) * TAIL_X
      const low = NOTCH + (Math.abs(x) / TAIL_X) * (TAIL_Y - NOTCH)
      return y >= TIP && Math.abs(x) <= wide && y <= low ? (x < 0 ? 'b' : 'B') : '.'
    }).join(''),
  )
  return outlined(outlined(rows, 'w'))
}
