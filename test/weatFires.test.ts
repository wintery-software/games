// What burns about the town (ruin.ts), and the films it is drawn with (fires.ts).

import { expect, test } from 'vitest'

import { windowOf } from '@/weat/fine'
import told from '@/weat/fireFrames.json'
import { cornerOf, SQUARES } from '@/weat/grid'
import { survivorsLand } from '@/weat/shut'
import { wholeLand } from './weatWholeLand'

const land = survivorsLand(await wholeLand())
const squares = Array.from({ length: SQUARES }, (_, c) => c)

test('a fire on a wall comes out over the sill of a window that burnt out, within its sides', () => {
  let n = 0
  for (const c of squares) {
    const walls = land.firesOf!(c).filter((f) => f.wall)
    if (!walls.length) continue
    const [x0, z0] = cornerOf(c)
    const pieces = land.fineOf(c)!.pieces.filter((p) => p.harm?.glass === 'burnt')
    for (const { x, y, z, wall } of walls) {
      n++
      expect(
        pieces.some((p) => {
          const hole = windowOf(p)
          const wide = Math.hypot(p.bx - p.ax, p.bz - p.az)
          const [ux, uz] = [(p.bx - p.ax) / wide, (p.bz - p.az) / wide]
          const [dx, dz] = [x - x0 - p.ax, z - z0 - p.az]
          const along = dx * ux + dz * uz
          return hole && Math.abs(p.y + hole.foot - y) < 0.01 && Math.abs(dx * uz - dz * ux) < 0.01 && along - wall!.w / 2 > hole.from - 0.01 && along + wall!.w / 2 < hole.to + 0.01
        }),
      ).toBe(true)
    }
  }
  expect(n).toBeGreaterThan(20)
}, 120_000)

test('each film has all its pictures, and tells how bright each is', () => {
  const [w, h] = told.tile
  const films = Object.values(told.kinds)
  expect(told.w).toBe(told.across * (w * films.length + told.puff.tile))
  expect(told.h).toBe((told.frames / told.across) * h)
  for (const { light } of films) {
    expect(light).toHaveLength(told.frames)
    expect(light.reduce((a, b) => a + b) / told.frames).toBeCloseTo(1, 1)
    // (It goes round with no leap.)
    light.forEach((v, i) => expect(Math.abs(v - light[(i + 1) % told.frames])).toBeLessThan(0.35))
  }
})
