// What is cooked at the stove at home, from what is in the pack, the cupboard and the fridge.

import type { GearKind } from './gear'
import { type At, type KindOf, numbers, numbersAt, presetFor } from './numbers'

/** `n`: how many of the dish it makes; `main`: what it is mostly made of, which its first affix is of (affixes.ts). */
export type Recipe = { id: string; makes: GearKind; n: number; main: GearKind; needs: Partial<Record<GearKind, number>> }

function recipe(id: KindOf<'recipe'>, main: GearKind): Recipe {
  const { makes: n, ...needs } = presetFor('recipe', id)
  const is = { id, makes: id, n, main, needs }
  numbersAt(`recipe-${id}`, { makes: [is, 'n', 1, 20, 'whole'], ...Object.fromEntries(Object.keys(needs).map((k) => [k, [needs, k, 1, 20, 'whole'] satisfies At])) })
  return is
}

export const RECIPES: readonly Recipe[] = [
  recipe('scrambledEggs', 'eggs'),
  recipe('baconAndEggs', 'bacon'),
  recipe('friedPotatoes', 'potato'),
  recipe('grilledCheese', 'cheese'),
  recipe('tomatoPasta', 'tomato'),
  recipe('tunaPasta', 'tunaCan'),
  recipe('bolognese', 'groundBeef'),
  recipe('friedRice', 'rice'),
  recipe('chickenRice', 'chicken'),
  recipe('salmonRice', 'salmon'),
  recipe('steakPotatoes', 'steak'),
  recipe('burger', 'groundBeef'),
  recipe('pizza', 'frozenPizza'),
]
/** Everything that goes in any of them. */
export const INGREDIENTS: ReadonlySet<GearKind> = new Set(RECIPES.flatMap((r) => Object.keys(r.needs) as GearKind[]))

/** `cost`: what cooking takes of one's stamina. `luck`: how good a dish of the plainest things may be (quality.ts); `luckMore`: so much more for each step up of what goes in it, taken together. */
export const COOKING = numbers('cooking', { cost: [0, 100], luck: [0, 20], luckMore: [0, 20] })
export const dishLuck = (good: number) => COOKING.luck + COOKING.luckMore * good
