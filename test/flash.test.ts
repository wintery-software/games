// The Flash games' list (src/flash/games.json): it keeps to its schema, the schema names exactly the keys and
// icons the code has, and every game has its SWF and its tile's picture.

import { existsSync, readFileSync } from 'node:fs'

import { describe, expect, test } from 'vitest'

import { GAMES, KEYS } from '@/flash/games'
import { BUTTON_ICONS, ICONS } from '@/flash/icons'
import { settingsAjv } from '../scripts/settings.mjs'

const read = (path: string) => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'))
const schema = read('../src/flash/games.schema.json')

describe('the Flash games', () => {
  test('the list keeps to its schema', () => {
    const valid = settingsAjv().compile(schema)
    expect(valid(read('../src/flash/games.json')), JSON.stringify(valid.errors)).toBe(true)
  })

  test('the schema names the keys and icons the code has', () => {
    expect([...schema.$defs.key.enum].sort()).toEqual(Object.keys(KEYS).sort())
    expect([...schema.properties.games.items.properties.buttons.items.properties.icon.enum].sort()).toEqual([...BUTTON_ICONS].sort())
    expect(Object.keys(ICONS).sort()).toEqual([...BUTTON_ICONS].sort())
  })

  test('each has its own id, its SWF and its picture', () => {
    expect(new Set(GAMES.map((g) => g.id)).size).toBe(GAMES.length)
    for (const g of GAMES) {
      expect(existsSync(new URL(`../public/flash/${g.id}.swf`, import.meta.url)), g.id).toBe(true)
      expect(existsSync(new URL(`../public/icons/games/flash/${g.id}.png`, import.meta.url)), g.id).toBe(true)
    }
  })
})
