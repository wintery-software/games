// The Flash games' list (src/flash/games.json): it keeps to its schema, the schema names exactly the keys and
// actions the code has, each game gives the stick's four ways a key each, and every game has its SWF and its
// tile's picture, and the shell it is played in takes the game's stage.

import { existsSync, readFileSync } from 'node:fs'

import { describe, expect, test } from 'vitest'

import { GAMES, KEYS } from '@/flash/games'
import { BUTTON_ACTIONS, WAYS } from '@/shared/pad'
import { shellOf, stageOf } from '../scripts/flash-shell.mjs'
import { settingsAjv } from '../scripts/settings.mjs'

const read = (path: string) => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'))
const schema = read('../src/flash/games.schema.json')
const list = read('../src/flash/games.json')

describe('the Flash games', () => {
  test('the list keeps to its schema', () => {
    const valid = settingsAjv().compile(schema)
    expect(valid(list), JSON.stringify(valid.errors)).toBe(true)
  })

  test('the schema names the keys and actions the code has', () => {
    expect([...schema.$defs.key.enum].sort()).toEqual(Object.keys(KEYS).sort())
    expect([...schema.properties.games.items.properties.keys.additionalProperties.enum].sort()).toEqual([...WAYS, ...BUTTON_ACTIONS].sort())
  })

  test("each gives the stick's four ways a key each", () => {
    for (const g of list.games) {
      const actions = Object.values<string>(g.keys)
      for (const w of WAYS) expect(actions.filter((a) => a === w), `${g.id} ${w}`).toHaveLength(1)
    }
  })

  test('each has its own id, its SWF and its picture', () => {
    expect(new Set(GAMES.map((g) => g.id)).size).toBe(GAMES.length)
    for (const g of GAMES) {
      expect(existsSync(new URL(`../public/flash/${g.id}.swf`, import.meta.url)), g.id).toBe(true)
      expect(existsSync(new URL(`../public/icons/games/flash/${g.id}.png`, import.meta.url)), g.id).toBe(true)
    }
  })

  test("each game's shell has the game's stage, and the list says its size", () => {
    for (const g of GAMES) {
      const stage = stageOf(readFileSync(new URL(`../public/flash/${g.id}.swf`, import.meta.url)))
      expect([stage.width, stage.height], g.id).toEqual([g.width, g.height])
      expect(stageOf(shellOf(stage)), g.id).toEqual(stage)
    }
  })
})
