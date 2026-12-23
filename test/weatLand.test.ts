// The land itself (public/weat, made by scripts/weat-map.py): whole, and walked on foot from the birthplace, by the
// player's own size and climbing, to every road one may come in by, into its buildings and up them.

import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'

import { expect, test } from 'vitest'

import { CHUNKS, Grid, HEIGHT, SIZE } from '@/weat/grid'
import { kindOf } from '@/weat/kinds'
import { LAND_URL, readLand } from '@/weat/land'
import { survivorsLand } from '@/weat/shut'
import { solidsOf } from '@/weat/solids'
import { floorAt, isBlockedAt, walk } from '@/weat/walk'

const land = readLand(new Uint8Array(gunzipSync(readFileSync(`public${LAND_URL}`))))
/** With what those who came through the war have put on it. */
const lived = survivorsLand(land)
const CLIMB = 1.01
const DROP = 3

/** Everywhere one can stand, from a place, in steps of so much: the cells (x, z) and twice the height, as one number each; `isIn`: only there. */
function walked(grid: Grid, { x, z }: { x: number; z: number } = land.birthplace, climb = CLIMB, drop = DROP, isIn = (x: number, z: number) => x > 0 && z > 0 && x < SIZE && z < SIZE, step = 1) {
  const n = SIZE / step
  const been = new Set<number>()
  const seen = new Set<number>()
  // (As high as one truly stands: a tread is less than half a cell.)
  const next: [i: number, y: number, k: number][] = []
  const come = (i: number, y: number, k: number) => {
    const at = (i * n + k) * HEIGHT * 2 + Math.round(y * 2)
    if (been.has(at)) return
    been.add(at)
    seen.add((Math.floor(i * step) * SIZE + Math.floor(k * step)) * HEIGHT * 2 + Math.round(y * 2))
    next.push([i, y, k])
  }
  come(Math.floor(x / step), grid.floorUnder(x, z, HEIGHT), Math.floor(z / step))
  while (next.length) {
    const [i, y, k] = next.pop()!
    const [x, z] = [(i + 0.5) * step, (k + 0.5) * step]
    for (const [di, dk] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const [nx, nz] = [x + di * step, z + dk * step]
      if (!isIn(nx, nz)) continue
      const isUp = isBlockedAt(grid, [], nx, y, nz)
      const to = floorAt(grid, [], nx, nz, isUp ? y + climb : y).y
      if (isUp ? to > y && !isBlockedAt(grid, [], nx, to, nz) && !isBlockedAt(grid, [], x, to, z) : y - to <= drop) come(i + di, to, k + dk)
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
  const grid = new Grid(lived.chunk, solidsOf(lived))
  const [station, platform, road, under] = [[503.5, 853.5], [502.5, 825.5], [416.5, 797.5], [484.5, 840.5]]
  const isThere = (seen: Set<number>, [x, z]: number[], isDown = false) => [...seen].some((at) => Math.floor(at / HEIGHT / 2) === Math.floor(x) * SIZE + Math.floor(z) && (at % (HEIGHT * 2)) / 2 < 14 === isDown)
  // (Not over the tracks: nowhere between them but in it.)
  const isWay = (x: number, z: number) => x > 412 && x < 506 && ((z > 850 && z < 866) || (z > 821 && z < 830) || (z > 791 && z < 802) || (x > 482 && x < 487 && z > 790 && z < 866 && grid.floorUnder(x, z, 14) < 14))
  const isStair = (x: number, z: number) => x > 490 && x < 500 && ((z > 852 && z < 855.5) || (z > 824.3 && z < 827))
  // (Across each of the two ramps, near its top.)
  const isRamp = (x: number, z: number) => x > 494 && x < 498 && ((z > 856.5 && z < 866) || (z > 821 && z < 824.3))
  for (const isShut of [isRamp, isStair]) {
    const isIn = (x: number, z: number) => isWay(x, z) && !isShut(x, z)
    const seen = walked(grid, { x: station[0], z: station[1] }, 0.51, 0.51, isIn, 0.25)
    for (const [place, isDown] of [[under, true], [platform, false], [road, false]] as const) expect([place, isThere(seen, place, isDown)]).toEqual([place, true])
  }
})

test('has stairs there on which one gets on, pressing into the wall beside them', () => {
  const grid = new Grid(lived.chunk, solidsOf(lived))
  for (const z of [853.2, 854.6, 825, 826.5])
    for (const slant of [0, -0.2, -0.4, -1]) {
      const w = { x: 488.5, y: 12, z, vy: 0, isGrounded: true, on: null }
      const l = Math.hypot(1, slant)
      for (let t = 0; t < 15 && w.x < 501.5; t += 1 / 60) walk(w, 1 / l, slant / l, false, false, 1 / 60, grid, [], { gravity: 1, speed: 1 })
      expect([z, slant, w.x >= 501.5]).toEqual([z, slant, true])
    }
})
