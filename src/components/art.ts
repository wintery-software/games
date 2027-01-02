// The menus' tile pictures: each a square picture of its own, drawn once (public/icons/games), so
// it fills its tile whatever the tile's size and nothing of it can spill past the tile's edge. A Flash
// game's is flash/<id> (flash/games.json), and so is a series'.

import { GAMES, SERIES } from '@/flash/games'

export type Art = 'eight-ball' | 'duo' | 'cards' | 'blackjack' | 'doudizhu' | 'gandengyan' | 'gandengyan-classic' | 'chipmerchant' | 'puzzles' | 'anycube' | 'flash' | `flash/${string}`

const ARTS: Art[] = ['eight-ball', 'duo', 'cards', 'blackjack', 'doudizhu', 'gandengyan', 'gandengyan-classic', 'chipmerchant', 'puzzles', 'anycube', 'flash', ...[...GAMES, ...SERIES].map((g) => `flash/${g.id}` as const)]

export const artSrc = (art: Art) => `/icons/games/${art}.png`

/** All of them loaded and decoded, so that no menu shows one coming in (App waits for it before the first screen). */
export function artReady() {
  return Promise.all(
    ARTS.map((art) => {
      const img = new Image()
      img.src = artSrc(art)
      return img.decode().catch(() => {})
    }),
  )
}
