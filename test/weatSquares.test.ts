import { describe, expect, it } from 'vitest'

import { CAMERAS } from '@/shared/settings'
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
  it('has the compass tell what the camera keeps straight up, each otherwise, whatever way the needle points', () => {
    for (const turn of TURNS) {
      const all = CAMERAS.map((camera) => compassSquares(turn, camera))
      all.forEach(expectPicture)
      expect(new Set(all.map((rows) => rows.slice(3, 9).join('\n'))).size).toBe(CAMERAS.length)
    }
  })
  it('keeps the letter of the compass where it is, and turns the needle: its red end to the north', () => {
    const middle = (COMPASS - 1) / 2
    for (const turn of TURNS) {
      const rows = compassSquares(turn)
      expectPicture(rows)
      expect([rows.length, rows[0].length]).toEqual([COMPASS, COMPASS])
      expect(rows.slice(0, 8).map((r) => r.slice(middle - 3, middle + 4)), `${turn}`).toEqual(compassSquares(0).slice(0, 8).map((r) => r.slice(middle - 3, middle + 4)))
      expect(rows.findIndex((r) => r.includes('rwwrrwr'))).toBe(3)
      const at = (far: number) => rows[Math.round(middle - Math.cos(turn) * far)][Math.round(middle + Math.sin(turn) * far)]
      expect('rR', `${turn}`).toContain(at(4))
      expect('wW', `${turn}`).toContain(at(-4))
    }
  })
})
