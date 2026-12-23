import { art, pictureOfSquares } from './pixels'

/** A coin of 16 by 16 squares, as large as it is shown beside a number (px): a star struck in it. */
export const COIN = art(`
  .....OOOOOO.....
  ...OOllllyyOO...
  ..OllyyyyyyyYO..
  .OlyyyyooyyyyYO.
  .OlyyyyooyyyyYO.
  OlyyyyooooyyyyYO
  OlyooooooooooyYO
  OlyyoooooooolyYO
  OlyyyoooooolyyYO
  OyyyyoooooolyyYO
  OyyyooooooooyyYO
  .OyyooyyyyoolYO.
  .OyyyyyyyyyyyYO.
  ..OYyyyyyyyyYO..
  ...OOYYYYYYOO...
  .....OOOOOO.....`)

export const COIN_ICON = pictureOfSquares(COIN)
