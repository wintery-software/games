// Weat's leaves (src/weat/foliage.ts, model.ts): every tree has them, they keep to its crown, and a spray is turned as asked.

import * as T from 'three'
import { describe, expect, test } from 'vitest'
import { rollOf, Wind } from '@/weat/foliage'
import { GROWTHS } from '@/weat/kinds'
import { buildCell, Builder } from '@/weat/model'

const cell = (kind: 'tree' | 'pine' | 'palm', h: number, r: number, look = 0) => GROWTHS[kind].id | (Math.round((r - 0.8) / 0.8) << 6) | (look << 9) | (h << 11)
const leavesOf = (value: number, seed: number) => {
  const b = new Builder(seed)
  buildCell(b, value, 100, 10, 200)
  return b.foliage.geometry()!
}

describe('leaves', () => {
  const trees = [cell('tree', 6, 1.6, 1), cell('tree', 8, 2.4), cell('tree', 14, 4), cell('tree', 28, 6.4, 2), cell('tree', 7, 2.4, 3), cell('pine', 12, 2.4), cell('palm', 9, 1.6)]
  test.each(trees)('of tree %# keep to its crown, off the ground', (value) => {
    const h = value >> 11
    const r = 0.8 + ((value >> 6) & 7) * 0.8
    for (let seed = 1; seed < 6; seed++) {
      const g = leavesOf(value, seed)
      const spot = g.getAttribute('spot')
      expect(spot.count).toBeGreaterThan(30)
      expect(spot.count).toBeLessThan(6000)
      for (let i = 0; i < spot.count; i++) {
        expect(Math.hypot(spot.getX(i) - 100.5, spot.getZ(i) - 200.5)).toBeLessThan(r * 1.3 + 0.3)
        expect(spot.getY(i)).toBeGreaterThan(10.3)
        expect(spot.getY(i)).toBeLessThan(10 + h + 0.8)
      }
      // All are on one tree, that stands where it was put.
      const root = g.getAttribute('root')
      expect([root.getX(0), root.getY(0), root.getZ(0), root.getW(0)]).toEqual([100.5, 200.5, 10, h])
    }
  })
  test('a bush has some, a stone none', () => {
    expect(leavesOf(GROWTHS.bush.id, 3).instanceCount).toBeGreaterThan(20)
    const b = new Builder(1)
    buildCell(b, 3 | (2 << 6), 0, 0, 0)
    expect(b.foliage.geometry()).toBeNull()
  })
  test('the same tree grows the same each time', () => {
    expect([...leavesOf(trees[1], 9).getAttribute('spot').array]).toEqual([...leavesOf(trees[1], 9).getAttribute('spot').array])
  })

  test("a spray's top points the way it is asked to", () => {
    for (const [out, up] of [[[0.2, 0.5, 0.8], [0.6, 0.7, -0.4]], [[0, 1, 0.1], [1, 0, 0.3]], [[-0.9, 0.1, 0.2], [0, 1, 0]]]) {
      const n = new T.Vector3(...out).normalize()
      const want = new T.Vector3(...up)
      want.addScaledVector(n, -want.dot(n)).normalize()
      // As the shader turns it.
      const t = rollOf(n, want) * Math.PI * 2
      const a = new T.Vector3(...(Math.abs(n.y) < 0.95 ? [0, 1, 0] : [1, 0, 0])).cross(n).normalize()
      const b = n.clone().cross(a)
      expect(b.multiplyScalar(Math.cos(t)).addScaledVector(a, -Math.sin(t)).distanceTo(want)).toBeLessThan(1e-6)
    }
  })

  test('nothing jumps as the wind turns and drops, and all is still without it', () => {
    const wind = new Wind()
    const TAU = Math.PI * 2
    const phases = () => [...wind.uniforms.windBeats.value, ...wind.uniforms.windGusts.value.toArray()]
    let was = phases()
    for (let i = 0; i < 600; i++) {
      wind.move(1 / 60, new T.Vector2(Math.cos(i / 40) * 12 * (1 - i / 600), Math.sin(i / 25) * 9 * (1 - i / 600)), 1, 1)
      const now = phases()
      now.forEach((v, k) => {
        const by = Math.abs(v - was[k])
        expect(Math.min(by, TAU - by)).toBeLessThan(0.25)
      })
      was = now
    }
    wind.move(1 / 60, new T.Vector2(0, 0), 1, 1)
    expect(wind.uniforms.windWay.value.z).toBe(0)
  })
})
