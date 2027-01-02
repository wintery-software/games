// The chip merchant's cards: what each costs, gives and is worth, made from deck.json, where they are written.

import DECK from './deck.json'

/** The chips' colours, in the order every list of five has them; then gold, which stands for any. */
export const COLOURS = ['red', 'white', 'green', 'black', 'purple'] as const
export const GOLD = 5
/** So many of each colour (red, white, green, black, purple). */
export type Five = [number, number, number, number, number]

/** A card for sale: of `tier` 0 to 2, it gives a chip of `colour` for good, and is worth `points`. */
export type MerchantCard = { id: number; tier: number; colour: number; points: number; cost: Five }

/** A noble, who comes to the first with the cards asked for (`needs`); `portrait`: which of the five pictures. */
export type Noble = { id: number; portrait: number; needs: Five; points: number }

export const CARDS: MerchantCard[] = (DECK.tiers as unknown as { points: number; cost: Record<string, number> }[][]).flatMap((kinds, tier) =>
  kinds.flatMap(({ points, cost }) =>
    COLOURS.map((_, colour) => {
      const five: Five = [0, 0, 0, 0, 0]
      for (const [step, n] of Object.entries(cost)) five[(colour + Number(step)) % 5] = n
      return { id: 0, tier, colour, points, cost: five }
    }),
  ),
)
CARDS.forEach((card, i) => (card.id = i))

export const TIERS = DECK.tiers.length
export const NOBLES = DECK.nobles as Five[]
export const NOBLE_POINTS = DECK.noblePoints
/** How many different pictures of nobles there are. */
export const PORTRAITS = 5
