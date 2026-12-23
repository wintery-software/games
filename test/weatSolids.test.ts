// What stands about on the land and is drawn as it lies (src/weat/solids.ts): it is in the way as it is drawn, and shuts no one in.

import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'

import { expect, test } from 'vitest'

import { CHUNKS, Grid, HEIGHT } from '@/weat/grid'
import { cellOf } from '@/weat/kinds'
import { LAND_URL, readLand } from '@/weat/land'
import { meets, solidsOf, type Solid } from '@/weat/solids'
import { survivorsLand } from '@/weat/shut'
import { floorAt, isBlockedAt, PLAYER_R, walk, type Walker } from '@/weat/walk'

const land = survivorsLand(readLand(new Uint8Array(gunzipSync(readFileSync(`public${LAND_URL}`)))))
const solids = solidsOf(land)
const gridOf = () => new Grid(land.chunk, solids)
const RULES = { gravity: 1, speed: 1 }
const TOWER = { x: 487, z: 534.6 }
const walkerAt = (grid: Grid, x: number, z: number): Walker => ({ x, y: floorAt(grid, [], x, z, HEIGHT).y, z, vy: 0, isGrounded: true, on: null })

test('two boxes at a slant meet only where they do', () => {
  const s = { x: 0, z: 0, y: 0, top: 1, cos: Math.SQRT1_2, sin: Math.SQRT1_2, w: 2, d: 0.1, under: [0, 0, 0] as const }
  expect(meets(s, 0.9, 0.9, 1.1, 1.1)).toBe(true)
  expect(meets(s, 0.9, -1.1, 1.1, -0.9)).toBe(false)
  expect(meets(s, 0.4, 0, 0.9, 0.5)).toBe(true)
  expect(meets(s, 1.5, 1.5, 2, 2)).toBe(false)
})

test('no one walks into the tower in the park, from any side, nor stands in one of its planks', () => {
  const grid = gridOf()
  for (let i = 0; i < 48; i++) {
    const a = (i / 48) * Math.PI * 2
    const w = walkerAt(grid, TOWER.x + Math.cos(a) * 4, TOWER.z + Math.sin(a) * 4)
    for (let t = 0; t < 240; t++) walk(w, -Math.cos(a), -Math.sin(a), t % 40 === 0, true, 0.016, grid, [], RULES)
    expect(Math.hypot(w.x - TOWER.x, w.z - TOWER.z), `from ${i}`).toBeGreaterThan(2.1)
    expect(isBlockedAt(grid, [], w.x, w.y + 0.02, w.z)).toBe(false)
  }
})

test('a wall at a slant is slid along, past where its pieces do not quite meet; and one that is faced holds', () => {
  const [cos, sin] = [Math.cos(0.4), Math.sin(0.4)]
  // (Two pieces of one wall, the first a centimetre nearer to who walks by it.)
  const pieces = [0, 1].map((i): Solid => ({ x: 20 + cos * i * 8 + sin * 0.01 * (1 - i), z: 20 + sin * i * 8 - cos * 0.01 * (1 - i), y: 16, top: 18, cos, sin, w: 4, d: 0.1, under: [20, 15, 20] }))
  const grid = new Grid(undefined, { at: () => pieces })
  // (Of a tone: what stands about is only there with a cell of the drawn land under it.)
  for (let x = 10; x < 40; x++) for (let z = 10; z < 40; z++) grid.set(x, 15, z, cellOf('dirt') | (1 << 11))
  const go = (dx: number, dz: number, dt: number) => {
    const w: Walker = { x: 27, y: 16, z: 22, vy: 0, isGrounded: true, on: null }
    for (let t = 0; t < 8; t += dt) walk(w, dx, dz, false, false, dt, grid, [], RULES)
    return w
  }
  for (const dt of [1 / 30, 1 / 60, 1 / 240]) {
    // (Both ways of it into the wall.)
    for (const turn of [0, 0.2, 0.4]) expect(go(-Math.cos(turn), Math.sin(turn), dt).x, `${turn} at ${dt}`).toBeLessThan(20)
    const w = go(-sin, cos, dt)
    expect(Math.hypot(w.x - 27, w.z - 22), `${dt}`).toBeLessThan(1)
  }
})

test('a low kerb is stepped onto and walked along, and stands on the ground', () => {
  const grid = gridOf()
  const w = walkerAt(grid, 501, 536)
  const ground = w.y
  let top = 0
  for (let t = 0; t < 400; t++) walk(w, 0, 1, false, true, 0.016, grid, [], RULES), (top = Math.max(top, w.y))
  expect(top - ground).toBeCloseTo(0.5, 1)
  expect(w.z).toBeGreaterThan(541)
})

test('it is gone with the ground it stood on', () => {
  const grid = gridOf()
  const [x, z] = [470, 534.6]
  expect(isBlockedAt(grid, [], x, floorAt(grid, [], x - 1, z, HEIGHT).y, z)).toBe(true)
  const post = solids.at(470, 534).find((s) => s.top - s.y > 1.5)!
  grid.set(...post.under, cellOf('dirt', 'slab'))
  expect(isBlockedAt(grid, [], x, post.y, z)).toBe(false)
})

test('nothing of what stands about is sunk in the ground', () => {
  const grid = gridOf()
  const seen = new Set<object>()
  const sunk: string[] = []
  for (let x = 0; x < CHUNKS * 16; x++)
    for (let z = 0; z < CHUNKS * 16; z++)
      for (const s of solids.at(x, z)) {
        if (seen.has(s)) continue
        seen.add(s)
        // (What is told to lie flat, or on a slope's own edge, is not looked at.)
        if (s.top - s.y < 0.3 || Math.min(s.w, s.d) < 0.12) continue
        const [i, y, k] = s.under
        const top = y + (((grid.get(i, y, k) >> 6) & 7) === 1 ? 0.5 : 1)
        if (Math.floor(s.x) === i && Math.floor(s.z) === k && s.y < top - 0.2 && s.top < top + 0.2) sunk.push(`${s.x.toFixed(1)} ${s.z.toFixed(1)}`)
      }
  expect(seen.size).toBeGreaterThan(500)
  expect(sunk).toEqual([])
})

test('the ways in to the land are open', () => {
  const grid = gridOf()
  for (const [x, z] of land.roads) expect(isBlockedAt(grid, [], x + 0.5, floorAt(grid, [], x + 0.5, z + 0.5, HEIGHT, PLAYER_R).y, z + 0.5), `${x} ${z}`).toBe(false)
})
