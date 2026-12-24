import { describe, expect, it } from 'vitest'

import names from '../src/i18n/zh-CN/weat/names'
import { byName, inGroups } from '../src/shared/nameOrder'
import { GEAR_KINDS, gearOf } from '../src/weat/gear'
import { GEAR_GROUPS, gearGroupOf } from '../src/weat/gearGroups'
import { FUNCTIONS } from '../src/weat/functions'

const sorted = (all: string[], locale = 'zh-CN') => byName(all, (s) => s, locale)

describe('the order names are listed in', () => {
  it('goes by the first letter, a Chinese name by its pinyin’s among the Latin ones', () => {
    expect(sorted(['小刀', '厨刀', 'T 恤', '武士刀', 'Glock 19 手枪', '高尔夫球杆', '扳手', '铁铲', 'IV 级防弹衣', '鸭脖', '自行车头盔'])).toEqual(['扳手', '厨刀', '高尔夫球杆', 'Glock 19 手枪', 'IV 级防弹衣', '铁铲', 'T 恤', '武士刀', '小刀', '鸭脖', '自行车头盔'])
  })
  it('has numbers first, the lesser before the greater', () => {
    expect(sorted(['电池', '12 号霰弹', '.45 子弹', '9 mm 子弹', '.223 子弹', '.22 子弹', '7.62 × 39 子弹'])).toEqual(['.22 子弹', '.223 子弹', '.45 子弹', '7.62 × 39 子弹', '9 mm 子弹', '12 号霰弹', '电池'])
    expect(sorted(['SR-25', 'SR-3'])).toEqual(['SR-3', 'SR-25'])
  })
  it('is each language’s own', () => {
    expect(sorted(['Wrench', 'épée', 'Bat', 'fire axe'], 'en')).toEqual(['Bat', 'épée', 'fire axe', 'Wrench'])
  })
  it('leaves what it is given as it was, and no group empty', () => {
    const all = ['b', 'a']
    expect(inGroups(all, (s) => s, ['c', 'b'], (s) => s, 'en')).toEqual([{ group: 'b', all: ['b'] }, { group: 'a', all: ['a'] }])
    sorted(all)
    expect(all).toEqual(['b', 'a'])
  })
})

describe('the groups gear is listed in', () => {
  it('hold every thing, each in one there is', () => {
    for (const k of GEAR_KINDS) expect(GEAR_GROUPS, k).toContain(gearGroupOf(k))
  })
  it('have each gun under the word for it in its name', () => {
    for (const k of GEAR_KINDS) if (gearOf(k).is === 'gun') expect(names.gear[k].endsWith(names.gearGroup[gearGroupOf(k) as 'pistol']), k).toBe(true)
  })
  it('hold together what a function is tried with, and first picks what it did', () => {
    const inputs = FUNCTIONS.flatMap((f) => f.trial?.inputs ?? [])
    const guns = inputs.filter((i) => i.key === 'gun')
    expect(guns.length).toBeGreaterThan(0)
    for (const input of inputs) {
      if (!('options' in input) || typeof input.first === 'function') continue
      expect(input.options.map((o) => o.value), input.key).toContain(input.first)
      const groups = input.options.map((o) => o.group)
      expect(groups.filter((g, i) => !i || g !== groups[i - 1]).length, input.key).toBe(new Set(groups).size)
    }
  })
})
