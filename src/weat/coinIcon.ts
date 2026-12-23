import { art, pictureOfSquares } from './pixels'

/** A coin of 16 by 16 squares, as large as it is shown beside a number (px): a dollar sign struck in it. */
export const COIN = art(`
  .....OOOOOO.....
  ...OOllllyyOO...
  ..OllyyyyyyyYO..
  .OlyyyyOOyyyyYO.
  .OlyyOOOOOOyyYO.
  OlyyOOyOOyyyyyYO
  OlyyOOyOOyyyyyYO
  OlyyyOOOOOyyyyYO
  OyyyyyyOOyOOyyYO
  OyyyyyyOOyOOyyYO
  OyyyyOOOOOOyyyYO
  .OyyyyyOOyyyyYO.
  .OyyyyyyyyyyyYO.
  ..OYyyyyyyyyYO..
  ...OOYYYYYYOO...
  .....OOOOOO.....`)

export const COIN_ICON = pictureOfSquares(COIN)
