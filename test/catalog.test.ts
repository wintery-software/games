// The games as the account service has them (src/shared/catalog.ts): what it takes, and every game's screen one of theirs.

import { readFileSync } from 'node:fs'

import { expect, test } from 'vitest'

import { SCREENS } from '@/components/nav'
import { CATALOG, gameAt } from '@/shared/catalog'

test('each has an id, both names, a screen of the site and a picture large enough', () => {
  expect(new Set(CATALOG.map(({ id }) => id)).size).toBe(CATALOG.length)
  for (const { id, name, path, icon } of CATALOG) {
    expect(id).toMatch(/^[a-z][a-z0-9_]{0,63}$/)
    expect(name['zh-CN'], id).toBeTruthy()
    expect(name.en, id).toMatch(/^[ -~]+$/)
    expect(SCREENS[path]?.game, id).toBe(true)
    // (A PNG's width is its bytes 16 to 19.)
    expect(readFileSync(`public/icons/games/${icon}.png`).readUInt32BE(16), id).toBeGreaterThanOrEqual(176)
  }
})

// They are never changed: the players' time is kept by them.
test('the ids are as they were', () => {
  expect(CATALOG.map(({ id }) => id)).toEqual(
    expect.arrayContaining(['eight_ball', 'blackjack', 'doudizhu', 'gandengyan_classic', 'gandengyan_infinite', 'chip_merchant', 'anycube', 'anycube_mirage', 'orbox_b', 'super_metal_armor', 'crazy_flasher_1', 'crazy_flasher_2', 'crazy_flasher_3', 'crazy_flasher_4', 'crazy_flasher_5']),
  )
})

test('every game screen is a game’s', () => {
  for (const [path, { game }] of Object.entries(SCREENS)) if (game) expect(gameAt(path), path).toBeDefined()
  expect(['/cards/gandengyan/', '/cards/gandengyan/classic/?table=AB', '/puzzles/anycube/workshop/play/', '/puzzles/anycube/mirage/'].map((path) => gameAt(path).id)).toEqual(['gandengyan_infinite', 'gandengyan_classic', 'anycube', 'anycube_mirage'])
})
