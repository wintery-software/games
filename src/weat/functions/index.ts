// Every function of the game whose numbers may be set (numbers.ts), as the admin page shows it (kinds.ts). A new one is
// written here too: test/weatFunctions.test.ts fails on one that is not. (One whose every number is set elsewhere has no `params`.)

import { firstOf, numberKeys, type NumberEdits } from '../numbers'
import { BODY } from './body'
import { CARS } from './cars'
import { BOXES_SHOWN, CHANCES } from './chance'
import { COMBAT, WEAPONS } from './combat'
import { GROWTH, ROBOTS_SHOWN } from './growth'
import { type GameFunction, type GroupId, textOf } from './kinds'
import { MEDICAL } from './medical'
import { PRICES } from './prices'

export const FUNCTIONS: readonly GameFunction[] = [...BODY, ...MEDICAL, ...PRICES, ...COMBAT, ...CARS, ...GROWTH, ...ROBOTS_SHOWN, ...CHANCES, ...BOXES_SHOWN, ...WEAPONS]
export const GROUP_NAMES: Record<GroupId, string> = { body: '移动与体力', medical: '治疗', prices: '物价', combat: '战斗', cars: '载具', growth: '成长', robots: '智械', chance: '随机与掉落', boxes: '搜索容器', weapons: '近战武器' }
const byId = new Map(FUNCTIONS.map((f) => [f.id, f]))
export const functionOf = (id: string | null) => (id === null ? undefined : byId.get(id))

/** What an edit changed, in words, for the log: which number of which function, from what to what. */
export function editsTold(was: NumberEdits, now: NumberEdits): string {
  return FUNCTIONS.flatMap(({ id, name, params }) => {
    const changed = numberKeys(id).flatMap((key) => {
      const [before, after] = [was, now].map((e) => e[id]?.[key] ?? firstOf(id, key))
      return before === after ? [] : [`${params[key].name} ${textOf(params[key], before)} → ${textOf(params[key], after)}`]
    })
    return changed.length ? [`${name}：${changed.join('，')}`] : []
  }).join('；')
}
