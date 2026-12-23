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

/** Everywhere one can stand, cell by cell, from a place: (x, z) and twice the height, as one number; `isIn`: only there. */
function walked(grid: Grid, { x, z }: { x: number; z: number } = land.birthplace, climb = CLIMB, drop = DROP, isIn = (x: number, z: number) => x > 0 && z > 0 && x < SIZE && z < SIZE) {
  const seen = new Set<number>()
  const next: number[] = []
  const come = (x: number, y: number, z: number) => {
    const at = (x * SIZE + z) * HEIGHT * 2 + Math.round(y * 2)
    if (!seen.has(at)) seen.add(at), next.push(at)
  }
  come(Math.floor(x), grid.floorUnder(x, z, HEIGHT), Math.floor(z))
  while (next.length) {
    const at = next.pop()!
    const [y, column] = [(at % (HEIGHT * 2)) / 2, Math.floor(at / HEIGHT / 2)]
    const [x, z] = [Math.floor(column / SIZE) + 0.5, (column % SIZE) + 0.5]
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const [nx, nz] = [x + dx, z + dz]
      if (!isIn(nx, nz)) continue
      const isUp = isBlockedAt(grid, [], nx, y, nz)
      const to = floorAt(grid, [], nx, nz, isUp ? y + climb : y).y
      if (isUp ? to > y && !isBlockedAt(grid, [], nx, to, nz) && !isBlockedAt(grid, [], x, to, z) : y - to <= drop) come(nx - 0.5, to, nz - 0.5)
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

test('has a way under the railway, walked by its stairs and by its ramps, with no jump or climb', () => {
  const grid = new Grid(land.chunk)
  const [station, platform, road, under] = [[503.5, 853.5], [502.5, 825.5], [416.5, 797.5], [484.5, 840.5]]
  const isThere = (seen: Set<number>, [x, z]: number[], isDown = false) => [...seen].some((at) => Math.floor(at / HEIGHT / 2) === Math.floor(x) * SIZE + Math.floor(z) && (at % (HEIGHT * 2)) / 2 < 14 === isDown)
  // (Not over the tracks: nowhere between them but in it.)
  const isWay = (x: number, z: number) => x > 412 && x < 506 && ((z > 850 && z < 866) || (z > 821 && z < 830) || (z > 791 && z < 802) || (x > 482 && x < 487 && z > 790 && z < 866 && grid.floorUnder(x, z, 14) < 14))
  const isStair = (x: number, z: number) => x > 490 && x < 500 && ((z > 852 && z < 855.5) || (z > 824.3 && z < 827))
  for (const isIn of [isWay, (x: number, z: number) => isWay(x, z) && !isStair(x, z)]) {
    const seen = walked(grid, { x: station[0], z: station[1] }, 0.51, 0.51, isIn)
    for (const [place, isDown] of [[under, true], [platform, false], [road, false]] as const) expect([place, isThere(seen, place, isDown)]).toEqual([place, true])
  }
})
