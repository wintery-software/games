// What the shops sell to eat and drink, besides what lies about (gear.ts): what is ready to eat, and what is to be
// cooked, which raw does one harm. Shelf lives in days, in a room and in a fridge: of eggs, meat, fish and
// sausages by the FDA's storage chart (at its longest; two hours in a room), of the rest about as long as each lasts.

import type { Food } from './gear'

type More = Partial<Pick<Food, 'gives' | 'cures' | 'stack' | 'takesS'>>
export const food = (name: string, kg: number, health: number, stamina: number, roomDays: number, fridgeDays: number, more: More = {}): Food => ({ is: 'food', name, kg, health, stamina, roomDays, fridgeDays, stack: 5, ...more })

/** Two hours: what must be kept cold lasts no longer in a room. */
const COLD = 2 / 24
/** Eaten raw, it makes one ill for so long (s). */
const RAW: More = { gives: { poison: 40 } }
const HALF_RAW: More = { gives: { poison: 15 } }

/** To be eaten as it is. */
const READY = {
  milk: food('牛奶', 1, 10, 22, COLD, 7, { takesS: 5 }),
  orangeJuice: food('橙汁', 1, 8, 26, COLD, 14, { takesS: 5, gives: { energized: 60 } }),
  coldBrew: food('罐装咖啡', 0.33, 0, 20, 270, 270, { takesS: 3.5, gives: { energized: 240 } }),
  banana: food('香蕉', 0.15, 6, 14, 4, 6, { takesS: 3 }),
  orange: food('橙子', 0.2, 8, 12, 10, 21, { takesS: 6, cures: ['poison'] }),
  lettuce: food('生菜', 0.4, 4, 4, 1, 10, { takesS: 5 }),
  tomato: food('番茄', 0.15, 5, 6, 5, 7, { takesS: 3.5 }),
  cheese: food('奶酪', 0.25, 12, 18, COLD * 2, 180, { takesS: 5 }),
  peanutButter: food('花生酱', 0.45, 12, 34, 270, 270, { takesS: 7, gives: { fed: 90 } }),
  chocolate: food('巧克力', 0.1, 5, 24, 540, 540, { takesS: 3.5, gives: { energized: 60 }, stack: 10 }),
  cookies: food('饼干', 0.3, 6, 18, 60, 60, { takesS: 5 }),
  cereal: food('麦片', 0.4, 8, 22, 240, 240, { takesS: 6, gives: { fed: 60 } }),
  tunaCan: food('金枪鱼罐头', 0.15, 14, 18, 1095, 1095, { takesS: 5.5, gives: { fed: 60 } }),
  soupCan: food('浓汤罐头', 0.4, 16, 22, 730, 730, { takesS: 7, gives: { fed: 90 } }),
  hotDogs: food('热狗肠', 0.4, 14, 20, COLD, 14, { takesS: 5, gives: { fed: 60 } }),
  duckNeck: food('鸭脖', 0.25, 12, 18, 1, 7, { takesS: 6, gives: { energized: 90 } }),
} satisfies Record<string, Food>
/** To be cooked. */
export const TO_COOK = {
  eggs: food('鸡蛋', 0.06, 4, 6, COLD, 35, { takesS: 2, ...HALF_RAW, stack: 12 }),
  potato: food('土豆', 0.25, 2, 6, 45, 14, { takesS: 6, ...HALF_RAW }),
  onion: food('洋葱', 0.2, 2, 4, 30, 60, { takesS: 6 }),
  rice: food('大米', 0.5, 0, 4, 730, 730, { takesS: 8 }),
  pasta: food('意大利面', 0.5, 0, 4, 730, 730, { takesS: 8 }),
  groundBeef: food('牛肉糜', 0.45, 6, 8, COLD, 2, { takesS: 7, ...RAW }),
  steak: food('牛排', 0.35, 8, 10, COLD, 5, { takesS: 9, ...RAW }),
  chicken: food('鸡胸肉', 0.4, 6, 8, COLD, 2, { takesS: 7, ...RAW }),
  salmon: food('三文鱼', 0.3, 8, 8, COLD, 2, { takesS: 6, ...RAW }),
  bacon: food('培根', 0.35, 6, 10, COLD, 7, { takesS: 5, ...RAW }),
  frozenPizza: food('冷冻披萨', 0.6, 6, 10, COLD, 3, { takesS: 9, ...HALF_RAW }),
} satisfies Record<string, Food>
export const GROCERIES = { ...READY, ...TO_COOK }
