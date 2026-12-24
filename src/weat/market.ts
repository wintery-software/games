// Which real prices those of Weat's food follow: each thing an index of the US consumer price index (CPI-U, the average
// of US cities, not seasonally adjusted), told by the Bureau of Labor Statistics once a month. As many hundredths as an
// index moves, so many does the price (worker/weatMarket.ts).

import { EVERYWHERE } from './economy'
import type { GearKind } from './gear'
import { numbers } from './numbers'

/** The indexes, by the codes of what they are of, and their names as they are told on the admin page. */
export const SERIES = {
  SEFA02: '早餐谷物',
  SEFA03: '米、面食与玉米粉',
  SEFB01: '面包',
  SEFB03: '蛋糕与饼干',
  SEFC01: '生牛肉末',
  SEFC03: '生牛排',
  SEFD01: '培根与早餐香肠',
  SEFF01: '鸡肉',
  SEFF02: '其他生禽肉',
  SEFG01: '新鲜水产',
  SEFH: '鸡蛋',
  SEFJ01: '牛奶',
  SEFJ02: '奶酪',
  SEFK01: '苹果',
  SEFK02: '香蕉',
  SEFK03: '柑橘类水果',
  SEFL01: '土豆',
  SEFL02: '生菜',
  SEFL03: '番茄',
  SEFL04: '其他新鲜蔬菜',
  SEFM01: '罐装果蔬',
  SEFN01: '碳酸饮料',
  SEFN03: '果汁与无气饮料',
  SEFP01: '咖啡',
  SEFR02: '糖果与口香糖',
  SEFT01: '汤',
  SEFT02: '冷冻预制食品',
  SEFT03: '零食',
  SEFV02: '快餐',
  SS05011: '法兰克福香肠',
  SS07011: '常温水产',
  SS16014: '花生酱',
} as const
export type Series = keyof typeof SERIES

export const FOLLOWED: Partial<Record<GearKind, Series>> = {
  water: 'SEFN03',
  soda: 'SEFN01',
  sportsDrink: 'SEFN03',
  orangeJuice: 'SEFN03',
  coldBrew: 'SEFP01',
  energyBar: 'SEFT03',
  chips: 'SEFT03',
  cookies: 'SEFB03',
  chocolate: 'SEFR02',
  jerky: 'SEFT03',
  bread: 'SEFB01',
  sandwich: 'SEFV02',
  cereal: 'SEFA02',
  peanutButter: 'SS16014',
  cannedBeans: 'SEFM01',
  soupCan: 'SEFT01',
  tunaCan: 'SS07011',
  rice: 'SEFA03',
  pasta: 'SEFA03',
  apple: 'SEFK01',
  banana: 'SEFK02',
  orange: 'SEFK03',
  lettuce: 'SEFL02',
  tomato: 'SEFL03',
  potato: 'SEFL01',
  onion: 'SEFL04',
  milk: 'SEFJ01',
  cheese: 'SEFJ02',
  eggs: 'SEFH',
  hotDogs: 'SS05011',
  duckNeck: 'SEFF02',
  bacon: 'SEFD01',
  groundBeef: 'SEFC01',
  chicken: 'SEFF01',
  steak: 'SEFC03',
  salmon: 'SEFG01',
  frozenPizza: 'SEFT02',
}

/** Whether the price of a thing everywhere goes by the real one: by none that a person has set. */
export const isFollowing = (place: string, item: string, isHeld: boolean) => place === EVERYWHERE && Object.hasOwn(FOLLOWED, item) && !isHeld

/** More than this share at once is not followed before an admin has agreed. */
export const MARKET = numbers('market', { changeMost: [0, 1] })

/** A month of an index: `2026M11`. */
export type Month = string
export const monthText = (m: Month) => `${+m.slice(0, 4)} 年 ${+m.slice(5)} 月`

/** Of one thing: the index its price goes by now, and one it is still to be agreed to; what it costs, and whether a person has set that (it then follows nothing). */
export type MarketRow = { item: GearKind; series: Series; month: Month; level: number; nextMonth: Month | null; nextLevel: number | null; value: number | null; isHeld: boolean }
/** What it would cost by the index that is next. */
export const nextValue = ({ value, level, nextLevel }: Pick<MarketRow, 'level' | 'nextLevel'> & { value: number }) => +((value * nextLevel!) / level).toFixed(4)
/** By what share an index moved, up or down; and whether it is followed only once an admin has agreed. */
export const changeOf = ({ level, nextLevel }: Pick<MarketRow, 'level' | 'nextLevel'>) => Math.abs(nextLevel! / level - 1)
export const isToAgree = (r: Pick<MarketRow, 'level' | 'nextLevel'>) => changeOf(r) > MARKET.changeMost
/** `month`: the one it was seen to be offered for. */
export type MarketAct = { act: 'take' | 'leave'; item: GearKind; month: Month } | { act: 'follow' | 'hold'; item: GearKind }
