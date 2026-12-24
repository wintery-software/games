// What the shops sell to eat and drink, besides what lies about (gear.ts): what is ready to eat, and what is to be
// cooked, which raw does one harm. Shelf lives in days, in a room and in a fridge: of eggs, meat, fish and
// sausages by the FDA's storage chart (at its longest; two hours in a room), of the rest about as long as each lasts.

import type { EffectKind } from './effectKinds'
import type { Food } from './gear'
import { type KindOf, presetFor } from './numbers'

/** All that is told in numbers of what is eaten or put on, as things.json has it. What is there besides these is an effect, for so long (s). */
export function remedyOf(numbers: Readonly<Record<string, number>>) {
  const { health, stamina, takesS, kg, stack, roomDays, fridgeDays, ...gives } = numbers
  return { health, stamina, takesS, kg, stack, roomDays, fridgeDays, ...(Object.keys(gives).length && { gives: gives as Partial<Record<EffectKind, number>> }) }
}
export const food = (kind: KindOf<'food'>, more: Partial<Pick<Food, 'gives' | 'cures' | 'isDrink'>> = {}): Food => ({ is: 'food', ...remedyOf(presetFor('food', kind)), ...more })

/** Eaten raw, it makes one ill. */
const RAW = { gives: { poison: 0 } }

/** To be eaten as it is. */
const READY = {
  milk: food('milk', { isDrink: true }),
  orangeJuice: food('orangeJuice', { isDrink: true }),
  coldBrew: food('coldBrew', { isDrink: true }),
  banana: food('banana'),
  orange: food('orange', { cures: ['poison'] }),
  lettuce: food('lettuce'),
  tomato: food('tomato'),
  cheese: food('cheese'),
  peanutButter: food('peanutButter'),
  chocolate: food('chocolate'),
  cookies: food('cookies'),
  cereal: food('cereal'),
  tunaCan: food('tunaCan'),
  soupCan: food('soupCan'),
  hotDogs: food('hotDogs'),
  duckNeck: food('duckNeck'),
} satisfies Record<string, Food>
/** To be cooked. */
export const TO_COOK = {
  eggs: food('eggs', RAW),
  potato: food('potato', RAW),
  onion: food('onion'),
  rice: food('rice'),
  pasta: food('pasta'),
  groundBeef: food('groundBeef', RAW),
  steak: food('steak', RAW),
  chicken: food('chicken', RAW),
  salmon: food('salmon', RAW),
  bacon: food('bacon', RAW),
  frozenPizza: food('frozenPizza', RAW),
} satisfies Record<string, Food>
export const GROCERIES = { ...READY, ...TO_COOK }
