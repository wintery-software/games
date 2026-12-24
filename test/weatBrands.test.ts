// What businesses and makers are called (brands.ts): never by their real names, wherever they are shown.

import { expect, test } from 'vitest'

import BRANDS from '@/weat/brands.json'
import { SPOTS } from '@/weat/errands'
import { GEAR_KINDS, gearOf } from '@/weat/gear'
import { PLACES } from '@/weat/rooms/all'
import { GLYPHS, SHUT_SIGNS, SIGNS, WALL_SIGNS } from '@/weat/signs'

const plain = (name: string) => name.toLowerCase().replaceAll('’', "'")
const real = Object.keys(BRANDS).map(plain)
/** These go by their own names: what belongs to everyone, and what is the game's own. */
const PUBLIC = ['Santa Clara Police Department', 'Santa Clara Caltrain Station', '军方临时救护站', 'Saint James Park 军方临时救护站', 'Saint James Park Post Office', 'San José City Hall', 'Cathedral Basilica of Saint Joseph', 'Plaza de San José', '']

test('each has a name of its own in the game, unlike its real one and the others, that a sign can be written with', () => {
  const names = Object.values(BRANDS)
  expect(new Set(names).size).toBe(names.length)
  for (const name of names) {
    expect(real).not.toContain(plain(name))
    for (const c of name) expect(c === ' ' || c in GLYPHS, `${name}: ${c}`).toBe(true)
  }
})

test('no place, thing or sign goes by a real name', () => {
  const names: string[] = Object.values(BRANDS)
  for (const { id, name } of PLACES) expect(PUBLIC.includes(name) || names.includes(name), id).toBe(true)
  for (const { name } of Object.values(SPOTS)) expect(PUBLIC.includes(name) || names.includes(name), name).toBe(true)
  const shown = [...PLACES.map((p) => p.name), ...GEAR_KINDS.map((k) => gearOf(k).name), ...[...Object.values(SIGNS), ...Object.values(SHUT_SIGNS).flat(), ...WALL_SIGNS].map((s) => s.lines.map((l) => l.text).join(' '))]
  for (const text of shown) for (const r of real) expect(` ${plain(text)} `, text).not.toContain(` ${r} `)
})
