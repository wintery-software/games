// The finely made cars: as large as they are struck, the same in full and simply, and no more triangles than a street of them may take.

import { describe, expect, test } from 'vitest'

import { unharmed } from '@/weat/carHarm'
import { designOf } from '@/weat/carDesigns'
import { carParts, harmedParts } from '@/weat/carModel'
import { BODIES, sizeOf } from '@/weat/cars'
import { Builder, car } from '@/weat/model'
import { type Harm, harmFrom, wreck } from '@/weat/wreckModel'

const FINE = Array.from({ length: BODIES }, (_, i) => i).filter(designOf)
const trianglesOf = (g: { attributes: { position?: { count: number } } }) => g.attributes.position!.count / 3
const boxOf = (f: (b: Builder) => void) => {
  const b = new Builder(3)
  f(b)
  const g = b.geometry()
  g.computeBoundingBox()
  const { min, max } = g.boundingBox!
  return { min: min.toArray(), max: max.toArray(), size: max.clone().sub(min), at: [...g.attributes.position.array] }
}

describe.each(FINE)('the finely made car %i', (look) => {
  const { w, l, h } = sizeOf(look)
  test('it is as large as it is struck', () => {
    const { size, min, at } = boxOf((b) => car(b, look))
    expect(size.z).toBeGreaterThan(l - 0.06)
    expect(size.z).toBeLessThan(l + 0.06)
    // (Its mirrors stand out.)
    expect(size.x).toBeGreaterThan(w - 0.02)
    expect(size.x).toBeLessThan(w + 0.34)
    expect(size.y).toBeGreaterThan(h - 0.06)
    expect(size.y).toBeLessThan(h + 0.03)
    expect(min[1]).toBeGreaterThan(-0.01)
    expect(at.every(Number.isFinite)).toBe(true)
  })
  test('in full it has the outline of the simple one', () => {
    const [simple, full] = [boxOf((b) => wreck(b, look)), boxOf((b) => wreck(b, look, {}, true))]
    for (const k of ['min', 'max'] as const) for (const i of [0, 1, 2]) expect(Math.abs(simple[k][i] - full[k][i])).toBeLessThan(0.07)
  })
  test('many simple ones are cheap, and the one that is driven is fine', () => {
    expect(trianglesOf(carParts(look).body)).toBeLessThan(700)
    const driven = harmedParts(look, 1, { ...unharmed(), driver: 'player', who: 'a' })
    expect(trianglesOf(driven.body)).toBeGreaterThan(2000)
    expect(trianglesOf(driven.body)).toBeLessThan(4000)
    expect(driven.glass).not.toBeNull()
    // (Left by who drove it, it is one of the many again.)
    const left = harmedParts(look, 1, { ...unharmed(), driver: 'out' })
    expect(left.glass).toBeNull()
    expect(trianglesOf(left.body)).toBeLessThan(1000)
    let sum = 0
    for (let i = 0; i < 100; i++) {
      const b = new Builder(i + 1)
      wreck(b, look, harmFrom(b.rnd))
      sum += b.count / 3
    }
    expect(sum / 100).toBeLessThan(850)
  })
  test('each harm shows', () => {
    const plain = boxOf((b) => wreck(b, look, { dust: 0 })).at
    const harms: Harm[] = [{ front: 0.6 }, { back: 0.6 }, { left: 0.7 }, { right: 0.7 }, { glass: { front: 0.3 } }, { glass: { front: 1 } }, { glass: { left: 0.3 } }, { glass: { right: 1 } }, { tyres: [0.8, 0, 0, 0] }, { tyres: [1, 1, 1, 1] }, { doors: [0.9, 0, 0, 0] }, { doors: [0, 0, 0, 0.9] }, { hood: 1 }, { trunk: 1 }, { burnt: 1 }]
    for (const harm of harms) {
      const { at } = boxOf((b) => wreck(b, look, { dust: 0, ...harm }))
      expect(at.every(Number.isFinite)).toBe(true)
      expect(at.length !== plain.length || at.some((v, i) => Math.abs(v - plain[i]) > 0.02)).toBe(true)
    }
  })
})
