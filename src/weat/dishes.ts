// What is cooked at home (recipes.ts), and sold nowhere: it does more than what it is made of eaten bit by bit, and
// longer. Shelf lives in days, by the FDA's storage chart: two hours in a room, three to four days in a fridge.

import type { Food } from './gear'
import { food } from './groceries'

export const DISHES = {
  scrambledEggs: food('scrambledEggs'),
  baconAndEggs: food('baconAndEggs'),
  friedPotatoes: food('friedPotatoes'),
  grilledCheese: food('grilledCheese'),
  tomatoPasta: food('tomatoPasta'),
  tunaPasta: food('tunaPasta'),
  bolognese: food('bolognese'),
  friedRice: food('friedRice'),
  chickenRice: food('chickenRice'),
  salmonRice: food('salmonRice'),
  steakPotatoes: food('steakPotatoes'),
  burger: food('burger'),
  pizza: food('pizza'),
} satisfies Record<string, Food>
