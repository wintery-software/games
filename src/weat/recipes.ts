// What is cooked at the stove at home, from what is in the pack, the cupboard and the fridge.

import type { GearKind } from './gear'

/** `n`: how many of the dish it makes; `main`: what it is mostly made of, which its first affix is of (affixes.ts). */
export type Recipe = { id: string; makes: GearKind; n: number; main: GearKind; needs: Partial<Record<GearKind, number>> }

const recipe = (makes: GearKind, n: number, main: GearKind, needs: Recipe['needs']): Recipe => ({ id: makes, makes, n, main, needs })

export const RECIPES: readonly Recipe[] = [
  recipe('scrambledEggs', 1, 'eggs', { eggs: 3 }),
  recipe('baconAndEggs', 1, 'bacon', { bacon: 1, eggs: 2 }),
  recipe('friedPotatoes', 1, 'potato', { potato: 3 }),
  recipe('grilledCheese', 2, 'cheese', { bread: 1, cheese: 1 }),
  recipe('tomatoPasta', 2, 'tomato', { pasta: 1, tomato: 2, onion: 1 }),
  recipe('tunaPasta', 2, 'tunaCan', { pasta: 1, tunaCan: 1 }),
  recipe('bolognese', 2, 'groundBeef', { pasta: 1, groundBeef: 1, tomato: 1, onion: 1 }),
  recipe('friedRice', 2, 'rice', { rice: 1, eggs: 2, onion: 1 }),
  recipe('chickenRice', 2, 'chicken', { rice: 1, chicken: 1 }),
  recipe('salmonRice', 1, 'salmon', { rice: 1, salmon: 1 }),
  recipe('steakPotatoes', 1, 'steak', { steak: 1, potato: 2 }),
  recipe('burger', 3, 'groundBeef', { bread: 1, groundBeef: 1, lettuce: 1, tomato: 1, cheese: 1 }),
  recipe('pizza', 2, 'frozenPizza', { frozenPizza: 1 }),
]
/** Everything that goes in any of them. */
export const INGREDIENTS: ReadonlySet<GearKind> = new Set(RECIPES.flatMap((r) => Object.keys(r.needs) as GearKind[]))
