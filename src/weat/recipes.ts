// What is cooked at the stove at home, from what is in the pack, the cupboard and the fridge.

import type { GearKind } from './gear'

/** `n`: how many of the dish it makes. */
export type Recipe = { id: string; makes: GearKind; n: number; needs: Partial<Record<GearKind, number>> }

const recipe = (makes: GearKind, n: number, needs: Recipe['needs']): Recipe => ({ id: makes, makes, n, needs })

export const RECIPES: readonly Recipe[] = [
  recipe('scrambledEggs', 1, { eggs: 3 }),
  recipe('baconAndEggs', 1, { bacon: 1, eggs: 2 }),
  recipe('friedPotatoes', 1, { potato: 3 }),
  recipe('grilledCheese', 2, { bread: 1, cheese: 1 }),
  recipe('tomatoPasta', 2, { pasta: 1, tomato: 2, onion: 1 }),
  recipe('tunaPasta', 2, { pasta: 1, tunaCan: 1 }),
  recipe('bolognese', 2, { pasta: 1, groundBeef: 1, tomato: 1, onion: 1 }),
  recipe('friedRice', 2, { rice: 1, eggs: 2, onion: 1 }),
  recipe('chickenRice', 2, { rice: 1, chicken: 1 }),
  recipe('salmonRice', 1, { rice: 1, salmon: 1 }),
  recipe('steakPotatoes', 1, { steak: 1, potato: 2 }),
  recipe('burger', 3, { bread: 1, groundBeef: 1, lettuce: 1, tomato: 1, cheese: 1 }),
  recipe('pizza', 2, { frozenPizza: 1 }),
]
/** Everything that goes in any of them. */
export const INGREDIENTS: ReadonlySet<GearKind> = new Set(RECIPES.flatMap((r) => Object.keys(r.needs) as GearKind[]))
