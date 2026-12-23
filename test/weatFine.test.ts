// What of the land is drawn finer than its cells (src/weat/fine.ts, made by scripts/weat_block.py): its file read, and
// a wall drawn only while the cells it covers are the land's own.

import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'

import { expect, test } from 'vitest'

import { isWhole } from '@/weat/fine'
import { CHUNKS, cornerOf, Grid } from '@/weat/grid'
import { LAND_URL, readLand } from '@/weat/land'

const land = readLand(new Uint8Array(gunzipSync(readFileSync(`public${LAND_URL}`))))
const grid = new Grid(land.chunk)
const get = (x: number, y: number, z: number) => grid.get(x, y, z)
const squares = Array.from({ length: CHUNKS * CHUNKS }, (_, c) => ({ c, fine: land.fineOf(c) })).filter((s) => s.fine)

test('is read whole, and all it names is there', () => {
  expect(squares.length).toBeGreaterThan(50)
  for (const { fine } of squares)
    for (const p of fine!.pieces) {
      expect(land.tones[p.tone]).toBeDefined()
      expect(land.tones[p.trim]).toBeDefined()
      expect(p.h).toBeGreaterThan(0)
    }
})

test('every wall stands as the land was made, and one a cell of which is taken is drawn no more', () => {
  for (const { c, fine } of squares) {
    const [x, z] = cornerOf(c)
    for (const p of fine!.pieces) expect(isWhole(p, get, x, z)).toBe(true)
  }
  const { c, fine } = squares.find((s) => s.fine!.pieces.some((p) => p.kind === 'window' && p.over.length))!
  const [x, z] = cornerOf(c)
  const p = fine!.pieces.find((p) => p.kind === 'window' && p.over.length)!
  const taken = [x + p.over[0], p.y, z + p.over[1]]
  expect(isWhole(p, (i, j, k) => (i === taken[0] && j === taken[1] && k === taken[2] ? 0 : get(i, j, k)), x, z)).toBe(false)
})
