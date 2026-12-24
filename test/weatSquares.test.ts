import { describe, expect, it } from 'vitest'

import { COMPASS, compassSquares, rimSquares } from '@/weat/compass'
import { arrowSquares, HOME, PIN, SIGNS, SKULL, ZOMBIE } from '@/weat/mapSigns'
import { inkOf } from '@/weat/pixels'
import { DAY_ICONS, NIGHT_ICONS } from '@/weat/weatherIcons'
import { WEATHER_KEYS } from '@/weat/weather'

const TURNS = Array.from({ length: 36 }, (_, i) => (i * Math.PI) / 18)
/** Rows all as long as each other, of known inks. */
const expectPicture = (rows: readonly string[]) => {
  expect(new Set(rows.map((r) => r.length)).size).toBe(1)
  for (const c of new Set(rows.join(''))) if (c !== '.') expect(inkOf(c), c).toBeTruthy()
}

describe('what is drawn in squares on and round the small map', () => {
  it('has a picture for every weather, by day and by night, no two alike', () => {
    const all = [...WEATHER_KEYS.map((k) => DAY_ICONS[k]), ...WEATHER_KEYS.map((k) => NIGHT_ICONS[k])]
    expect(new Set(all).size).toBe(2 * WEATHER_KEYS.length)
  })
  it('has whole pictures', () => {
    for (const rows of [HOME, SKULL, PIN, ZOMBIE, rimSquares(80), rimSquares(48), ...TURNS.map(arrowSquares)]) expectPicture(rows)
    for (const [kind, rows] of Object.entries(SIGNS)) {
      expectPicture(rows)
      expect([rows.length, rows[0].length], kind).toEqual([7, 7])
    }
  })
  it('shows the whole letter of the compass however it is turned', () => {
    for (const turn of TURNS) {
      const rows = compassSquares(turn)
      expectPicture(rows)
      expect([rows.length, rows[0].length]).toEqual([COMPASS, COMPASS])
      expect(rows.filter((r) => r.includes('rwwrrwr')).length, `${turn}`).toBe(1)
      expect(rows.filter((r) => r.includes('rwrrwwr')).length, `${turn}`).toBe(1)
    }
  })
})
