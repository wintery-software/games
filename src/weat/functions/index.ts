// Every function of the game whose numbers may be set (numbers.ts), as the admin page shows it (kinds.ts). A new one is
// written here too: test/weatFunctions.test.ts fails on one that is not. (One whose every number is set elsewhere has no `params`.)

import { firstOf, functionIds, numberKeys, type NumberEdits } from '../numbers'
import { BODY } from './body'
import { CARS } from './cars'
import { BOXES_SHOWN, CHANCES } from './chance'
import { COMBAT, WEAPONS } from './combat'
import { GROWTH, ROBOTS_SHOWN } from './growth'
import type { GameFunction, GroupId } from './kinds'
import { MEDICAL } from './medical'
import { PRICES } from './prices'
import { THINGS_SHOWN } from './things'
import { HABITS, HOME_SHOWN, ROBOT_WAYS, TRADE } from './world'

export const FUNCTIONS: readonly GameFunction[] = [...BODY, ...HABITS, ...MEDICAL, ...HOME_SHOWN, ...PRICES, ...TRADE, ...COMBAT, ...CARS, ...GROWTH, ...ROBOT_WAYS, ...ROBOTS_SHOWN, ...CHANCES, ...BOXES_SHOWN, ...WEAPONS, ...THINGS_SHOWN]
export const GROUP_NAMES: Record<GroupId, string> = {
  body: '移动与体力', medical: '治疗', home: '住所与烹饪', prices: '物价', trade: '补货、差事与物品', combat: '战斗', cars: '载具', growth: '成长', robots: '智械', chance: '随机与掉落',
  weapons: '近战武器', food: '食物', medicine: '药品', clothes: '服装', ammo: '弹药', materials: '材料', recipes: '食谱',
  affixes: '武器词条', drops: '智械掉落', boxes: '搜索容器', zones: '区域等级',
}
/** The groups, by what they are of: the rules the game goes by, and what each thing, part, find and zone has of its own. */
export const KINDS_SHOWN: readonly { id: string; name: string; groups: readonly GroupId[] }[] = [
  { id: 'rules', name: '规则', groups: ['body', 'medical', 'home', 'prices', 'trade', 'combat', 'cars', 'growth', 'robots', 'chance'] },
  { id: 'things', name: '物品', groups: ['weapons', 'food', 'medicine', 'clothes', 'ammo', 'materials', 'recipes'] },
  { id: 'affixes', name: '词条', groups: ['affixes'] },
  { id: 'finds', name: '掉落', groups: ['drops', 'boxes'] },
  { id: 'zones', name: '区域', groups: ['zones'] },
]
const byId = new Map(FUNCTIONS.map((f) => [f.id, f]))
export const functionOf = (id: string | null) => (id === null ? undefined : byId.get(id))

/** Every number as it is by default (numbers.json, and things.json). */
export const NUMBER_DEFAULTS: NumberEdits = Object.fromEntries(functionIds().map((id) => [id, Object.fromEntries(numberKeys(id).map((key) => [key, firstOf(id, key)]))]))
