import { art, pictureOfSquares } from './pixels'

/** A round standing on its rim: a copper point in a brass case. 10 by 24 squares, a px each, as the coin's are. */
export const BULLET = art(`
  ....OO....
  ....OO....
  ...OaoO...
  ...OaoO...
  ..OaaooO..
  ..OaaooO..
  ..OaaooO..
  ..OaaooO..
  ..OOOOOO..
  ..OlyyYO..
  ..OlyyYO..
  .OllyyYYO.
  OllyyyyYYO
  OllyyyyYYO
  OllyyyyYYO
  OllyyyyYYO
  OllyyyyYYO
  OllyyyyYYO
  OllyyyyYYO
  OllyyyyYYO
  .OYYYYYYO.
  ..OOOOOO..
  .OlyyyyYO.
  .OOOOOOOO.`)

export const BULLET_ICON = pictureOfSquares(BULLET)
