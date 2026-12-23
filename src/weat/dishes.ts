// What is cooked at home (recipes.ts), and sold nowhere: it does more than what it is made of eaten bit by bit, and
// longer. Shelf lives in days, by the FDA's storage chart: two hours in a room, three to four days in a fridge.

import type { Food } from './gear'
import { food } from './groceries'

const COOKED = 2 / 24
/** It takes `takesS` to eat, feeds for `fedS`, and gives energy for `energizedS`. */
const dish = (kg: number, takesS: number, health: number, stamina: number, fridgeDays: number, fedS: number, energizedS = 0): Food =>
  food(kg, health, stamina, COOKED, fridgeDays, { takesS, gives: { fed: fedS, ...(energizedS && { energized: energizedS }) } })

export const DISHES = {
  scrambledEggs: dish(0.2, 5, 20, 28, 3, 120),
  baconAndEggs: dish(0.3, 6.5, 24, 34, 3, 180, 60),
  friedPotatoes: dish(0.5, 7, 14, 28, 4, 150),
  grilledCheese: dish(0.3, 5.5, 18, 26, 3, 120),
  tomatoPasta: dish(0.4, 7, 14, 26, 4, 150, 90),
  tunaPasta: dish(0.3, 7, 18, 28, 3, 180, 60),
  bolognese: dish(0.5, 8, 24, 34, 3, 240, 90),
  friedRice: dish(0.4, 7, 18, 28, 3, 180, 60),
  chickenRice: dish(0.45, 7.5, 22, 30, 3, 210, 90),
  salmonRice: dish(0.6, 9, 34, 40, 3, 240, 150),
  steakPotatoes: dish(0.7, 10, 40, 46, 3, 300, 120),
  burger: dish(0.35, 6.5, 28, 34, 3, 240),
  pizza: dish(0.3, 6, 18, 28, 4, 180),
} satisfies Record<string, Food>
