// The land itself (public/weat, made by scripts/weat-map.py): whole, and walked on foot from the birthplace, by the
// player's own size and climbing, to every road one may come in by, into its buildings and up them.

import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'

import { expect, test } from 'vitest'

import { CHUNKS, Grid, HEIGHT, SIZE } from '@/weat/grid'
import { kindOf } from '@/weat/kinds'
import { LAND_URL, readLand } from '@/weat/land'
import { floorAt, isBlockedAt } from '@/weat/walk'

const land = readLand(new Uint8Array(gunzipSync(readFileSync(`public${LAND_URL}`))))
const CLIMB = 1.01
const DROP = 3

/** Everywhere one can stand, cell by cell, from the birthplace: (x, z) and twice the height, as one number. */
function walked(grid: Grid) {
  const seen = new Set<number>()
  const next: number[] = []
  const come = (x: number, y: number, z: number) => {
    const at = (x * SIZE + z) * HEIGHT * 2 + Math.round(y * 2)
    if (!seen.has(at)) seen.add(at), next.push(at)
  }
  const { x, z } = land.birthplace
  come(Math.floor(x), grid.floorUnder(x, z, HEIGHT), Math.floor(z))
  while (next.length) {
    const at = next.pop()!
    const [y, column] = [(at % (HEIGHT * 2)) / 2, Math.floor(at / HEIGHT / 2)]
    const [x, z] = [Math.floor(column / SIZE) + 0.5, (column % SIZE) + 0.5]
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const [nx, nz] = [x + dx, z + dz]
      if (nx < 0 || nz < 0 || nx > SIZE || nz > SIZE) continue
      const isUp = isBlockedAt(grid, [], nx, y, nz)
      const to = floorAt(grid, [], nx, nz, isUp ? y + CLIMB : y).y
      if (isUp ? to > y && !isBlockedAt(grid, [], nx, to, nz) && !isBlockedAt(grid, [], x, to, z) : y - to <= DROP) come(nx - 0.5, to, nz - 0.5)
    }
  }
  return seen
}

test('is whole, and all of it is reached on foot', () => {
  for (let c = 0; c < CHUNKS * CHUNKS; c++) for (const cell of land.chunk(c)) if (cell && !kindOf(cell)) throw new Error(`square ${c} holds ${cell}`)
  const seen = walked(new Grid(land.chunk))
  const columns = new Set([...seen].map((at) => Math.floor(at / HEIGHT / 2)))
  expect(land.roads.length).toBeGreaterThan(300)
  expect(land.roads.filter(([x, z]) => !columns.has(x * SIZE + z))).toEqual([])
  expect(columns.size / SIZE ** 2).toBeGreaterThan(0.95)
  // (Floors over floors: the insides, up to the roofs.)
  expect(seen.size / columns.size).toBeGreaterThan(1.2)
}, 30_000)
