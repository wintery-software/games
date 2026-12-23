import { expect, it } from 'vitest'

import { upClear } from '@/weat/names'

const box = (left: number, top: number, w = 60, h = 24) => ({ left, top, right: left + w, bottom: top + h })

it('leaves a name where it is while nothing is near it', () => {
  expect(upClear(box(0, 100), [], 4)).toBe(0)
  expect(upClear(box(0, 100), [box(80, 100), box(0, 140)], 4)).toBe(0)
})
it('puts it over what it would lie on or touch', () => {
  expect(upClear(box(0, 100), [box(30, 110)], 4)).toBe(18)
  expect(upClear(box(0, 100), [box(62, 100)], 4)).toBe(28)
})
it('puts it over the next one too, in whatever order they are told', () => {
  const [low, high] = [box(0, 100), box(20, 76)]
  expect(upClear(box(0, 104), [low, high], 4)).toBe(56)
  expect(upClear(box(0, 104), [high, low], 4)).toBe(56)
})
