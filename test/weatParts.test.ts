// The parts the land is made of (grid.ts, land.ts): how their squares are numbered, and how they come and go.

import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'

import { expect, test, vi } from 'vitest'

import { CHUNK, chunkOf, cornerOf, isJoined, isLand, isSomewhere, LAND_PARTS, PART_SIZE, PART_SQUARES, PART_STEP, ROOMS_X, SQUARES } from '@/weat/grid'
import { LAND_URL, LAND_URLS, readLand, squaresOfLand } from '@/weat/land'
import { PLACES } from '@/weat/rooms/all'

const file = (url: string) => new Response(readFileSync(`public${url}`))
const fresh = (ask = async (url: string) => file(url)) => {
  const asked: string[] = []
  const land = readLand(new Uint8Array(gunzipSync(readFileSync(`public${LAND_URL}`))), (url) => (asked.push(url), ask(url)))
  return { land, parts: land.parts!, asked }
}
const middleOf = (i: number) => ({ x: LAND_PARTS[i][0] + PART_SIZE / 2, z: LAND_PARTS[i][1] + PART_SIZE / 2 })

test('each square has one number, those of the first part what they always had', () => {
  for (const [x, z] of [[0, 0], [17, 0], [0, 17], [1023, 1023]]) expect(chunkOf(x, z)).toBe(Math.floor(x / CHUNK) * (PART_SIZE / CHUNK) + Math.floor(z / CHUNK))
  for (let c = 0; c < SQUARES; c++) {
    const [x, z] = cornerOf(c)
    expect(chunkOf(x, z)).toBe(c)
  }
  for (const v of LAND_PARTS.flat()) expect(v % PART_STEP === 0).toBe(true)
  expect(isLand(-1, 1023) && isLand(-3072, -1024) && !isLand(-1025, 0) && !isLand(1, -1) && !isLand(1024, 5)).toBe(true)
  // (Between downtown and the rooms there is nothing to stand on, and no way there from the rest.)
  expect([isLand(4608, -256), isSomewhere(4607, 100), isSomewhere(5632, 100), isSomewhere(ROOMS_X, 100)]).toEqual([true, false, false, true])
  expect([isJoined({ x: 5, z: 5 }, { x: -3000, z: -900 }), isJoined({ x: 5, z: 5 }, { x: 5000, z: 5 })]).toEqual([true, false])
})

test('a part comes as someone comes near it, and goes once they are far', async () => {
  const { parts, land, asked } = fresh()
  const west = chunkOf(-600, 500)
  parts.tend([middleOf(0)])
  expect(asked).toEqual([])
  // (What lies by its edge waits for it: it is made with what is round it.)
  expect([parts.isReady(chunkOf(500, 500)), parts.isReady(chunkOf(20, 500)), parts.isReady(west)]).toEqual([true, false, false])
  let came = -1
  parts.tend([{ x: 300, z: 600 }], (i) => (came = i))
  parts.tend([{ x: 300, z: 600 }])
  expect(asked).toEqual([LAND_URLS[1]])
  await vi.waitFor(() => expect(came).toBe(1))
  expect([parts.isReady(chunkOf(20, 600)), parts.isReady(west)]).toEqual([true, true])
  expect(land.chunk(west).some(Boolean)).toBe(true)
  parts.tend([{ x: 700, z: 600 }])
  expect(parts.isReady(west)).toBe(true)
  parts.tend([{ x: 900, z: 600 }])
  expect(parts.isReady(west)).toBe(false)
  expect(land.chunk(west).some(Boolean)).toBe(false)
})

test('one that does not come is asked for again, not at once', async () => {
  const { parts, asked } = fresh(() => Promise.reject(new Error('gone')))
  parts.tend([{ x: 10, z: 500 }])
  await expect(parts.round([{ x: 10, z: 500 }])).rejects.toThrow()
  const n = asked.length
  parts.tend([{ x: 10, z: 500 }])
  expect(asked.length).toBe(n)
})

test('an earlier make of the land, of one part, is read with nothing where it had none', async () => {
  const chunk = await squaresOfLand(LAND_URL.split('/').at(-1)!, [0], async (url) => file(url))
  expect(chunk(2000).some(Boolean)).toBe(true)
  expect(chunk(PART_SQUARES + 5).some(Boolean)).toBe(false)
})

test("the gun shop is where it stands: by the freeway, two kilometres and more from the first part's middle", () => {
  const [{ x, z }] = PLACES.find((p) => p.id === 'reeds')!.doors!
  expect(isLand(x, z)).toBe(true)
  expect(Math.hypot(x - middleOf(0).x, z - middleOf(0).z)).toBeGreaterThan(2500)
})
