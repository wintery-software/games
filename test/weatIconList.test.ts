import { globSync, readFileSync } from 'node:fs'
import { expect, test } from 'vitest'

import { ICON_GROUPS, isIcon } from '@/weat/assets'
import { ICON_GROUP_KEYS, iconsOf } from '@/weat/iconList'

const SOURCE = readFileSync('src/components/weatIcons.ts', 'utf8')
/** Drawn in squares, and no icon: a word. */
const NO_ICONS = ['src/weat/deathWord.ts']

test('every picture in squares is listed, by the file it is drawn in', () => {
  const drawn = [...globSync('src/weat/**/*.ts'), ...globSync('src/components/**/*.ts*')].filter((f) => readFileSync(f, 'utf8').includes('art(`') && !NO_ICONS.includes(f))
  expect(Object.values(ICON_GROUPS).flatMap((g): readonly string[] => g.files).sort()).toEqual(drawn.sort())
})
test('each has a name of its own, and its squares', () => {
  const all = ICON_GROUP_KEYS.flatMap((g) => iconsOf(g, SOURCE))
  expect(new Set(all.map((i) => i.asset)).size).toBe(all.length)
  for (const { asset, name, w, h, inks } of all) {
    expect(isIcon(asset), asset).toBe(true)
    expect(name, asset).toBeTruthy()
    expect(inks.length, asset).toBe(w * h)
    expect(inks.some(Boolean), asset).toBe(true)
  }
})
test('an icon of the library’s is what its path draws', () => {
  const close = iconsOf('interface', SOURCE).find((i) => i.name === 'Cancel01Icon')!
  const rows = Array.from({ length: close.h }, (_, y) => close.inks.slice(y * close.w, (y + 1) * close.w).map((c) => (c ? '#' : '.')).join(''))
  expect(rows).toEqual(rows.map((r) => [...r].reverse().join('')))
  expect(rows).toEqual([...rows].reverse())
})
