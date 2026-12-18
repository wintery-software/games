import { describe, expect, it } from 'vitest'

import { CHIP_D, CHIP_T } from '../src/cards/art'
import { chipWay } from '../src/cards/chipWay'
import { seeded } from '../src/shared/random'

/** The chip's place at t (its bottom), lift left out. */
function at(a: { x: number; y: number; z: number }, b: { x: number; y: number; z: number }, t: number) {
  const { across, up } = chipWay(a, b, t)
  return { x: a.x + (b.x - a.x) * across, y: a.y + (b.y - a.y) * up, z: a.z + (b.z - a.z) * across }
}

describe('a chip from one stack to another', () => {
  it('is over either stack only above its top, however tall', () => {
    const rnd = seeded(7)
    for (let n = 0; n < 2000; n++) {
      // From the top of one stack (all its chips under it) to the top of another, a little more than a chip's width or more apart.
      const d = CHIP_D * 1.05 + rnd() * 400
      const turn = rnd() * Math.PI * 2
      const a = { x: 0, y: Math.floor(rnd() * 200) * (CHIP_T + 0.04), z: 0 }
      const b = { x: Math.cos(turn) * d, y: Math.floor(rnd() * 200) * (CHIP_T + 0.04), z: Math.sin(turn) * d }
      for (let i = 0; i <= 200; i++) {
        const p = at(a, b, i / 200)
        // Overlapping a stack's column, its bottom no lower than the stack's top.
        if (Math.hypot(p.x - a.x, p.z - a.z) < CHIP_D - 0.01) expect(p.y).toBeGreaterThanOrEqual(a.y - 0.05)
        if (Math.hypot(p.x - b.x, p.z - b.z) < CHIP_D - 0.01) expect(p.y).toBeGreaterThanOrEqual(b.y - 0.05)
      }
    }
  })

  it('starts and ends where it should, still', () => {
    const a = { x: 0, y: 300, z: 0 }
    const b = { x: 120, y: 0, z: 40 }
    for (const [p, q] of [
      [a, b],
      [b, a],
    ]) {
      expect(at(p, q, 0)).toEqual({ x: p.x, y: p.y, z: p.z })
      const end = at(p, q, 1)
      expect(end.x).toBeCloseTo(q.x, 6)
      expect(end.y).toBeCloseTo(q.y, 6)
      expect(end.z).toBeCloseTo(q.z, 6)
      // No jump: a small step in time is a small step in space.
      for (let i = 0; i < 400; i++) {
        const u = at(p, q, i / 400)
        const v = at(p, q, (i + 1) / 400)
        expect(Math.hypot(v.x - u.x, v.y - u.y, v.z - u.z)).toBeLessThan(12)
      }
    }
  })
})
