import { art, pictureOfSquares } from './pixels'

/** Whoever has fallen, on their way up: a ghost of 16 by 16 squares, in good spirits. */
export const GHOST = art(`
  ....kkkkkkkk....
  ...kwwwwwwwwk...
  ..kwwwwwwwwwwk..
  .kwwwwwwwwwwwwk.
  .kwwwwwwwwwwwwk.
  .kwwwkwwwwkwwwk.
  kkwwwkwwwwkwwwkk
  kwwwwwwwwwwwwwwk
  kWwwppwkkwppwwWk
  .kwwwwwwwwwwwwk.
  .kwwwwwwwwwwwwk.
  .kwwwwwwwwwwwwk.
  .kwwwwwwwwwwwWk.
  .kwwWwwwWwwwWWk.
  .kWkkkWWkkkWWk..
  ..k...kk...kk...`)

export const GHOST_ICON = pictureOfSquares(GHOST)
