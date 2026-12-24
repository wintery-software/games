// The land as it is drawn (src/weat/fine.ts): no steps in it but where there are walls, and whoever walks over it is
// drawn on it (src/weat/footing.ts).

import { expect, test } from 'vitest'

import { slopeAt } from '@/weat/fine'
import { Footing, type Stood } from '@/weat/footing'
import { CHUNK, chunkOf, cornerOf, Grid } from '@/weat/grid'
import { withPits } from '@/weat/scar'
import { floorAt } from '@/weat/walk'
import { wholeLand } from './weatWholeLand'

const land = await wholeLand()
const grid = new Grid((c) => withPits(land, c))
/** Over a bridge from end to end, up a bank beside one, and along a street that rises. */
const WAYS = { bridge: [[-96.4, 993.7], [-81.6, 921.3]], bank: [[-104, 905], [-86, 925]], cross: [[-41.5, 568.7], [-70, 522]] } as const

test('two cells of one surface are drawn at one height along the edge between them', () => {
  let seen = 0
  let apart = 0
  for (const [x0, z0] of [[-96, 928], [-64, 544], [-1776, -912], [480, 512]]) {
    const c = chunkOf(x0, z0)
    const [X, Z] = cornerOf(c)
    const fine = land.fineOf(c)!
    for (let x = 0; x < CHUNK - 1; x++)
      for (let z = 0; z < CHUNK; z++) {
        const [a, b] = [grid.floorUnder(X + x + 0.5, Z + z + 0.5, 63), grid.floorUnder(X + x + 1.5, Z + z + 0.5, 63)]
        if (Math.abs(a - b) > 0.5) continue
        for (const w of [0, 0.5, 1]) {
          const [p, q] = [slopeAt(fine, x + 1, z + w, a, [x, z]), slopeAt(fine, x + 1, z + w, b, [x + 1, z])]
          if (p === null || q === null) continue
          seen++
          if (Math.abs(p - q) > 0.02) apart++
        }
      }
  }
  expect(seen).toBeGreaterThan(500)
  // (But for a corner here and there where a bank meets a wall.)
  expect(apart / seen).toBeLessThan(0.005)
})

test.each(Object.entries(WAYS))('someone who walks is drawn going up and down evenly: %s', (_, [from, to]) => {
  const footing = new Footing(grid, land, (c) => land.pitsOf?.(c) ?? null)
  const far = Math.hypot(to[0] - from[0], to[1] - from[1])
  const n = Math.round(far / 0.04)
  const p: Stood = { x: from[0], y: grid.floorUnder(from[0], from[1], 63), z: from[1] }
  let was: number | null = null
  let most = 0
  for (let i = 0; i <= n; i++) {
    Object.assign(p, { x: from[0] + ((to[0] - from[0]) * i) / n, z: from[1] + ((to[1] - from[1]) * i) / n })
    p.y = floorAt(grid, [], p.x, p.z, p.y + 1.01).y
    const y = footing.stand(p, 0.02)
    if (was !== null) most = Math.max(most, Math.abs(y - was))
    was = y
    expect(Math.abs(y - p.y)).toBeLessThan(1.1)
  }
  // (No more than a steep bank rises over so short a way.)
  expect(most).toBeLessThan(0.06)
})
