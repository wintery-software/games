// How near the small map is (src/weat/mapZoom.ts).

import { expect, test } from 'vitest'

import { glideZoom, landScale, nextZoom, ZOOM_FIRST, ZOOM_LEAST, ZOOM_MOST, zoomOf } from '@/weat/mapZoom'

test('the key goes farther stop by stop, from the farthest to the nearest, and round to where it began', () => {
  const seen = [ZOOM_FIRST]
  do seen.push(nextZoom(seen.at(-1)!))
  while (seen.at(-1) !== ZOOM_FIRST)
  expect(seen).toEqual([0, -0.5, -1, 1, 0.5, 0])
  // (From where the bar was left: the next one farther.)
  expect([0.98, 0.3, 0.005, -0.7].map(nextZoom)).toEqual([0.5, 0, -0.5, -1])
})

test('what is kept is always a zoom there is', () => {
  expect([-3, 0.25, 9, NaN, Infinity].map(zoomOf)).toEqual([ZOOM_LEAST, 0.25, ZOOM_MOST, ZOOM_FIRST, ZOOM_FIRST])
})

test('it glides to what is asked for, at any frame rate, and comes there', () => {
  for (const dt of [1 / 144, 1 / 60, 0.1]) {
    let at = 1
    let scale = landScale(at)
    for (let t = 0; t < 1; t += dt) {
      at = glideZoom(at, -1, dt)
      expect(landScale(at)).toBeLessThanOrEqual(scale)
      scale = landScale(at)
    }
    expect(at).toBe(-1)
  }
})
