// What is cooked at home (recipes.ts), and sold nowhere: it does more than what it is made of eaten bit by bit, and
// longer. Shelf lives in days, by the FDA's storage chart: two hours in a room, three to four days in a fridge.

import type { Food } from './gear'
import { food } from './groceries'

const COOKED = 2 / 24
/** It takes `takesS` to eat, feeds for `fedS`, and gives energy for `energizedS`. */
const dish = (name: string, kg: number, takesS: number, health: number, stamina: number, fridgeDays: number, fedS: number, energizedS = 0): Food =>
  food(name, kg, health, stamina, COOKED, fridgeDays, { takesS, gives: { fed: fedS, ...(energizedS && { energized: energizedS }) } })

export const DISHES = {
  scrambledEggs: dish('炒蛋', 0.2, 5, 20, 28, 3, 120),
  baconAndEggs: dish('培根煎蛋', 0.3, 6.5, 24, 34, 3, 180, 60),
  friedPotatoes: dish('香煎土豆', 0.5, 7, 14, 28, 4, 150),
  grilledCheese: dish('烤奶酪三明治', 0.3, 5.5, 18, 26, 3, 120),
  tomatoPasta: dish('番茄意面', 0.4, 7, 14, 26, 4, 150, 90),
  tunaPasta: dish('金枪鱼意面', 0.3, 7, 18, 28, 3, 180, 60),
  bolognese: dish('肉酱意面', 0.5, 8, 24, 34, 3, 240, 90),
  friedRice: dish('蛋炒饭', 0.4, 7, 18, 28, 3, 180, 60),
  chickenRice: dish('鸡肉饭', 0.45, 7.5, 22, 30, 3, 210, 90),
  salmonRice: dish('香煎三文鱼饭', 0.6, 9, 34, 40, 3, 240, 150),
  steakPotatoes: dish('牛排配土豆', 0.7, 10, 40, 46, 3, 300, 120),
  burger: dish('汉堡', 0.35, 6.5, 28, 34, 3, 240),
  pizza: dish('披萨', 0.3, 6, 18, 28, 4, 180),
} satisfies Record<string, Food>
