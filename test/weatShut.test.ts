// The buildings of the land as survivors have it (shut.ts): walked on foot, no way leads into one; the ways in that have
// a room behind them are come to all the same.


import { expect, test } from 'vitest'

import { doorsOf, outOf } from '@/weat/doors'
import { wayDowntown } from '@/weat/downtown'
import { type Runner, World } from '@/weat/game'
import { newStack } from '@/weat/gear'
import { Grid, HEIGHT, isLand, LAND_FROM, LAND_TO } from '@/weat/grid'
import { PLACES } from '@/weat/rooms/all'
import { survivorsLand } from '@/weat/shut'
import { solidsOf } from '@/weat/solids'
import { floorAt, isBlockedAt } from '@/weat/walk'
import { wholeLand } from './weatWholeLand'

const made = await wholeLand()
const land = survivorsLand(made)
/** Under a canopy, a bridge or the edge of a roof one may still go: no more of it from one place in the open than this (cells). */
const CANOPY_MOST = 400
/** Under the long bridge of De La Cruz Boulevard there is more of it (x0, z0, x1, z1). */
const UNDER_BRIDGE = [-100, 740, 0, 980] as const

test('no one gets into a building on the land itself, and every door with a room behind it is come to', () => {
  const grid = new Grid(land.chunk, solidsOf(land))
  const deep = LAND_TO[1] - LAND_FROM[1]
  const keyOf = (x: number, y: number, z: number) => ((x - LAND_FROM[0]) * deep + z - LAND_FROM[1]) * HEIGHT * 2 + Math.round(y * 2)
  const placeOf = (at: number): [x: number, y: number, z: number] => [Math.floor(at / HEIGHT / 2 / deep) + LAND_FROM[0] + 0.5, (at % (HEIGHT * 2)) / 2, (Math.floor(at / HEIGHT / 2) % deep) + LAND_FROM[1] + 0.5]
  /** Each place come to, and the last in the open on the way there (its own, in the open). */
  const seen = new Map<number, number>()
  const next: number[] = []
  const come = (x: number, y: number, z: number, was?: number) => {
    const at = keyOf(Math.floor(x), y, Math.floor(z))
    if (seen.has(at)) return
    seen.set(at, was !== undefined && grid.floorUnder(x, z, HEIGHT) > y + 1.9 ? seen.get(was)! : at)
    next.push(at)
  }
  const { x, z } = land.birthplace
  come(x, grid.floorUnder(x, z, HEIGHT), z)
  const goOn = () => {
    while (next.length) {
      const at = next.pop()!
      const [x, y, z] = placeOf(at)
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const [nx, nz] = [x + dx, z + dz]
        if (!isLand(nx, nz)) continue
        const isUp = isBlockedAt(grid, [], nx, y, nz)
        const to = floorAt(grid, [], nx, nz, isUp ? y + 1.01 : y).y
        if (!isUp || (to > y && !isBlockedAt(grid, [], nx, to, nz) && !isBlockedAt(grid, [], x, to, z))) come(nx, to, nz, at)
      }
    }
  }
  goOn()
  const under = new Map<number, number>()
  for (const [at, open] of seen) if (at !== open) under.set(open, (under.get(open) ?? 0) + 1)
  const isUnderBridge = ([x, , z]: readonly number[]) => x > UNDER_BRIDGE[0] && z > UNDER_BRIDGE[1] && x < UNDER_BRIDGE[2] && z < UNDER_BRIDGE[3]
  expect([...under].filter(([at, n]) => n > CANOPY_MOST && !isUnderBridge(placeOf(at))).map(([at, n]) => [...placeOf(at), n])).toEqual([])

  // (Downtown there is no way to from there: one comes in at its streets. Its buildings are open below in places.)
  const [cx, cz] = land.roads[wayDowntown(land.roads)!].map((v) => v + 0.5)
  come(cx, grid.floorUnder(cx, cz, HEIGHT), cz)
  goOn()
  const isThere = (p: { x: number; y: number; z: number }) => [0, 0.5, -0.5, 1, -1].some((d) => seen.has(keyOf(Math.floor(p.x), p.y + d, Math.floor(p.z))))
  for (const place of PLACES.filter((p) => !p.isShut)) expect([place.id, doorsOf(land, [place]).some((d) => ((out) => out && isThere(out))(outOf(grid, d)))]).toEqual([place.id, true])
}, 300_000)

test('who, and what, was in a building before they were shut is outside it, on the ground', () => {
  const now = Date.UTC(2026, 11, 22, 20)
  const none: Runner = { start: () => ({ asks: [], logs: [] }) as never, step: () => ({ asks: [], logs: [] }) as never, end: () => {} }
  const inside = { x: 520.5, y: 12, z: 470.5 }
  const kept = { meta: { time: 9, ids: 9, land: 'before.bin', isLeft: true }, 'drop:4': { ...inside, stack: newStack('bat', now), until: now + 1e6, of: 'a' } }
  const w = new World(none, made, kept, Math.random, () => now)
  const p = w.join('a', '甲', { ...w.playerKept(w.join('b', '乙')), ...inside, id: 'a', land: 'before.bin' })
  const [d] = w.drops.values()
  for (const at of [p, d]) {
    expect(w.grid.floorUnder(at.x, at.z, HEIGHT)).toBeCloseTo(at.y)
    expect(at.y).toBeLessThan(15)
    expect(Math.hypot(at.x - inside.x, at.z - inside.z)).toBeLessThan(90)
  }
})
