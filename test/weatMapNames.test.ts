import { expect, test } from 'vitest'
import { LANDMARKS } from '@/weat/landmarks'
import { namesOn, sightOf } from '@/weat/mapNames'

const writing = { widthOf: (text: string) => text.length * 7, namePx: 12, linePx: 14 }

test('only streets about what is in sight are named, each where it would be on the whole map', () => {
  const sight = sightOf(300, 300, 1, 0, 800, 600)
  const [here, all] = [namesOn(LANDMARKS, 1, 0, writing, [], {}, sight), namesOn(LANDMARKS, 1, 0, writing)]
  expect(here.streets.length).toBeGreaterThan(5)
  expect(here.streets.length).toBeLessThan(all.streets.length)
  for (const s of here.streets) expect(Math.abs(s.x - sight.x) <= sight.w && Math.abs(s.y - sight.y) <= sight.h).toBe(true)
  const isInMiddle = ({ x, y }: { x: number; y: number }) => Math.abs(x - 300) < 400 && Math.abs(y - 300) < 300
  expect(here.streets.filter(isInMiddle)).toEqual(all.streets.filter(isInMiddle))
})

test('moved a little, the map keeps its names as they are', () => {
  expect(sightOf(310, 295, 1, 0, 800, 600)).toEqual(sightOf(300, 300, 1, 0, 800, 600))
})
