// What businesses and makers are called (brands.ts): never by a name that is a trade mark, wherever they are shown.

import { expect, test } from 'vitest'

import en from '@/i18n/en/weat/names'
import es from '@/i18n/es/weat/names'
import ja from '@/i18n/ja/weat/names'
import ko from '@/i18n/ko/weat/names'
import zh from '@/i18n/zh-CN/weat/names'
import zhTW from '@/i18n/zh-TW/weat/names'
import BRANDS from '@/weat/brands.json'
import { SPOTS } from '@/weat/errands'
import { PLACES } from '@/weat/rooms/all'
import { GLYPHS, SHUT_SIGNS, SIGNS, WALL_SIGNS } from '@/weat/signs'

const plain = (name: string) => name.toLowerCase().replaceAll('’', "'")
/** Those that go by another name; one no trade mark was found for keeps its own. */
const real = Object.entries(BRANDS).flatMap(([name, shown]) => (plain(name) === plain(shown) ? [] : [plain(name)]))
/** Models, and a word for a coating, that are trade marks too. */
const MARKS = ['10/22', 'AR-15', 'DDM4', 'MCX', 'MP5', 'P320', 'PDP', '2011', 'T3x', 'Vector', 'M82', 'Teflon', 'teflón', '特氟龙', '鐵氟龍', 'テフロン', '테플론']
/** These go by their own names: what belongs to everyone, and what is the game's own. */
const PUBLIC = ['Santa Clara Police Department', 'Santa Clara Caltrain Station', 'Saint James Park Post Office', 'San José City Hall', 'Cathedral Basilica of Saint Joseph', 'Plaza de San José', '']

test('each has a name of its own in the game, no trade mark and unlike the others, that a sign can be written with', () => {
  const names = Object.values(BRANDS)
  expect(new Set(names).size).toBe(names.length)
  for (const name of names) {
    expect(real).not.toContain(plain(name))
    for (const c of name) expect(c === ' ' || c in GLYPHS, `${name}: ${c}`).toBe(true)
  }
})

test('no place, thing or sign goes by a trade mark', () => {
  const names: string[] = Object.values(BRANDS)
  for (const { id, name = '' } of PLACES) expect(PUBLIC.includes(name) || names.includes(name), id).toBe(true)
  for (const { name } of Object.values(SPOTS)) expect(PUBLIC.includes(name) || names.includes(name), name).toBe(true)
  const shown = [...PLACES.map((p) => p.name ?? ''), ...[zh, en, zhTW, ja, ko, es].flatMap((names) => Object.values(names.gear)), ...[...Object.values(SIGNS), ...Object.values(SHUT_SIGNS).flat(), ...WALL_SIGNS].map((s) => s.lines.map((l) => l.text).join(' '))]
  for (const text of shown) for (const r of real) expect(` ${plain(text)} `, text).not.toContain(` ${r} `)
})

test('no gun or part goes by a model that is a trade mark, in any language', () => {
  const all = import.meta.glob<typeof en>('../src/i18n/*/weat/names.ts', { eager: true, import: 'default' })
  expect(Object.keys(all).length).toBeGreaterThan(1)
  for (const [file, { gear, affix }] of Object.entries(all)) for (const text of [...Object.values(gear), ...Object.values(affix)]) for (const mark of MARKS) expect(text, file).not.toContain(mark)
})
