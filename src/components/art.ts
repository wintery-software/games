// The menus' tile pictures: each a square picture of its own, drawn once (public/icons/games), so
// it fills its tile whatever the tile's size and nothing of it can spill past the tile's edge.

export type Art = 'eight-ball' | 'duo' | 'cards' | 'blackjack' | 'doudizhu' | 'gandengyan' | 'gandengyan-classic' | 'puzzles' | 'anycube' | 'flash' | 'orbox-b' | 'super-metal-armor'

const ARTS: Art[] = ['eight-ball', 'duo', 'cards', 'blackjack', 'doudizhu', 'gandengyan', 'gandengyan-classic', 'puzzles', 'anycube', 'flash', 'orbox-b', 'super-metal-armor']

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
