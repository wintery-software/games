// The ground's pieces lie side by side, never one over another at one height (src/weat/laid.ts): two would flicker
// through one another as the picture moves.

import { describe, expect, it } from 'vitest'

import { buildChunk } from '@/weat/chunk'
import { chunkOf, cornerOf, Grid } from '@/weat/grid'
import { apart, without } from '@/weat/laid'
import { wholeLand } from './weatWholeLand'

const areaOf = (at: readonly number[]) => {
  let sum = 0
  for (let i = 0; i < at.length; i += 2) sum += at[i] * at[(i + 3) % at.length] - at[(i + 2) % at.length] * at[i + 1]
  return Math.abs(sum) / 2
}
const all = (shapes: readonly (readonly number[])[]) => shapes.reduce((sum, s) => sum + areaOf(s), 0)
const CELL = [0, 1, 1, 1, 1, 0, 0, 0]

describe('a piece without another', () => {
  it('is what the other leaves of it, whichever way round either goes', () => {
    const half = [0.5, 0, 0.5, 1, 1.5, 1, 1.5, 0]
    expect(all(without(CELL, half))).toBeCloseTo(0.5)
    expect(all(without(CELL, [1.5, 0, 1.5, 1, 0.5, 1, 0.5, 0]))).toBeCloseTo(0.5)
    expect(all(without([0, 0, 1, 0, 1, 1, 0, 1], half))).toBeCloseTo(0.5)
    expect(all(without(CELL, [0.25, 0.25, 0.25, 0.75, 0.75, 0.75, 0.75, 0.25]))).toBeCloseTo(0.75)
  })
  it('is itself where they only meet, and nothing where it is covered', () => {
    const beside = [1, 0, 1, 1, 2, 1, 2, 0]
    expect(without(CELL, beside)).toEqual([CELL])
    expect(without([0.2, 0.2, 0.2, 0.4, 0.4, 0.4], CELL)).toEqual([])
  })
  it('keeps a corner that lies on the other’s edge, and one a little within its own shape', () => {
    // (Of the land: rounded to the file's grid, a point along an edge lies a little inside it.)
    const [first, second] = [[0.225, 0.75, 0.275, 0.5625, 0.3625, 0.2125, 0.425, 0, 0.4125, 0, 0, 0, 0, 1], [0.3625, 0.2125, 0.275, 0.5625, 0.275, 1, 0.325, 1]].map((s) => s.map((v) => v + 1 - 1))
    expect(all(without(second, first))).toBeCloseTo(areaOf(second), 2)
  })
  it('leaves of many what they cover together, each part once', () => {
    const left = apart([[0, 1, 0.6, 1, 0.6, 0, 0, 0], [0.4, 1, 1, 1, 1, 0, 0.4, 0], CELL]).map(all)
    expect(left[0]).toBeCloseTo(0.6)
    expect(left[1]).toBeCloseTo(0.4)
    expect(left[2]).toBeCloseTo(0)
  })
})

it('no two colours of the ground lie at one height where the streets cross, and none of it is left bare', async () => {
  const land = await wholeLand()
  const grid = new Grid(land.chunk)
  const LOOKS = 6
  // Coleman Avenue and West Brokaw Road; and by the car park east of it.
  for (const [x, z] of [[424, 424], [424, 472], [456, 392], [552, 344]]) {
    const c = chunkOf(x, z)
    const [x0, z0] = cornerOf(c)
    const { land: g } = buildChunk(grid, c, [], land.fineOf(c), { all: land.tones, trims: land.trims }, { chunk: land.chunk, fineOf: land.fineOf, scarOf: () => null })
    const { position, normal, color } = g.attributes
    const index = g.index!.array
    const tops = new Map<number, { y: number; red: number }[]>()
    for (let t = 0; t < index.length; t += 3) {
      if (normal.getY(index[t]) < 0.6) continue
      const [a, b, d] = [0, 1, 2].map((k) => ({ x: position.getX(index[t + k]) - x0, y: position.getY(index[t + k]), z: position.getZ(index[t + k]) - z0 }))
      const det = (b.x - a.x) * (d.z - a.z) - (d.x - a.x) * (b.z - a.z)
      if (det > -1e-6) continue
      const from = (k: 'x' | 'z') => Math.max(0, Math.ceil(Math.min(a[k], b[k], d[k]) * LOOKS - 0.5))
      const to = (k: 'x' | 'z') => Math.min(16 * LOOKS - 1, Math.floor(Math.max(a[k], b[k], d[k]) * LOOKS - 0.5))
      for (let i = from('x'); i <= to('x'); i++)
        for (let k = from('z'); k <= to('z'); k++) {
          const [px, pz] = [(i + 0.5) / LOOKS + 0.003 - a.x, (k + 0.5) / LOOKS + 0.0017 - a.z]
          const [u, v] = [(px * (d.z - a.z) - (d.x - a.x) * pz) / det, ((b.x - a.x) * pz - px * (b.z - a.z)) / det]
          if (u < 0 || v < 0 || u + v > 1) continue
          const at = i * 1000 + k
          tops.set(at, [...(tops.get(at) ?? []), { y: a.y * (1 - u - v) + b.y * u + d.y * v, red: color.getX(index[t]) }])
        }
    }
    let both = 0
    for (const l of tops.values()) {
      l.sort((p, q) => q.y - p.y)
      if (l.length > 1 && l[0].y - l[1].y < 0.004 && Math.abs(l[0].red - l[1].red) > 0.1) both++
    }
    expect(both, `at ${x}, ${z}`).toBeLessThan(4)
    expect(tops.size, `at ${x}, ${z}`).toBeGreaterThan((16 * LOOKS) ** 2 * 0.98)
  }
})
