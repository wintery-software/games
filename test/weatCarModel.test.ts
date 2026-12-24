// The finely made cars: as large as they are struck, of fewer triangles than those before them (424 whole, about 720
// wrecked, 816 driven), and painted with the pictures of the designs there are.

import { createHash } from 'node:crypto'

import { describe, expect, test } from 'vitest'

import { unharmed } from '@/weat/carHarm'
import { bake } from '@/weat/carBake'
import { carParts, harmedParts } from '@/weat/carModel'
import skins from '@/weat/carSkins.json'
import { designOf } from '@/weat/carDesigns'
import { BODIES, isTaxi, sizeOf, TAXIS } from '@/weat/cars'
import { Builder, car } from '@/weat/model'
import { type Harm, harmFrom, wreck } from '@/weat/wreckModel'

const FINE = [...Array.from({ length: BODIES }, (_, i) => i), ...TAXIS]
const trianglesOf = (g: { attributes: { position?: { count: number } } }) => g.attributes.position!.count / 3
const boxOf = (f: (b: Builder) => void) => {
  const b = new Builder(3)
  f(b)
  const g = b.geometry()
  g.computeBoundingBox()
  const { min, max } = g.boundingBox!
  return { min: min.toArray(), max: max.toArray(), size: max.clone().sub(min), at: [...g.attributes.position.array], skin: [...(g.attributes.aSkin?.array ?? [])] }
}

describe.each(FINE)('the finely made car %i', (look) => {
  const { w, l, h } = sizeOf(look)
  test('it is as large as it is struck', () => {
    const { size, min, at } = boxOf((b) => car(b, look))
    expect(size.z).toBeGreaterThan(l - 0.1)
    expect(size.z).toBeLessThan(l + 0.06)
    // (Its mirrors stand out.)
    expect(size.x).toBeGreaterThan(w - 0.02)
    expect(size.x).toBeLessThan(w + 0.34)
    expect(size.y).toBeGreaterThan(h - 0.1)
    expect(size.y).toBeLessThan(h + 0.03)
    expect(min[1]).toBeGreaterThan(-0.01)
    expect(at.every(Number.isFinite)).toBe(true)
  })
  test('driven, it has the outline of the others', () => {
    const [simple, full] = [boxOf((b) => wreck(b, look)), boxOf((b) => wreck(b, look, {}, new Builder(1)))]
    for (const k of ['min', 'max'] as const) for (const i of [0, 1, 2]) expect(Math.abs(simple[k][i] - full[k][i])).toBeLessThan(0.07)
  })
  test('it takes far fewer triangles than those before it', () => {
    const { body, lamps, brakes, wheels } = carParts(look)
    // (A taxi of the machines has on it what it sees with, and is always as finely drawn as a player's.)
    const more = isTaxi(look) ? 170 : 0
    expect(trianglesOf(body)).toBeLessThan(200 + more)
    expect(trianglesOf(wheels.geometry)).toBeLessThan(120)
    expect(trianglesOf(lamps) + trianglesOf(brakes)).toBeLessThan(48)
    const driven = harmedParts(look, 1, { ...unharmed(look), driver: isTaxi(look) ? 'machine' : 'player', who: 'a' })
    expect(trianglesOf(driven.body)).toBeLessThan(816)
    expect(driven.glass).not.toBeNull()
    // (Left by who drove it, it is one of the many again.)
    const left = harmedParts(look, 1, { ...unharmed(look), driver: 'out' })
    expect(left.glass).toBeNull()
    expect(trianglesOf(left.body)).toBeLessThan(260 + more)
    let sum = 0
    for (let i = 0; i < 100; i++) {
      const b = new Builder(i + 1)
      wreck(b, look, harmFrom(b.rnd))
      sum += b.count / 3
    }
    expect(sum / 100).toBeLessThan(350)
  })
  test('each harm shows', () => {
    const { at: plain, skin: plainSkin } = boxOf((b) => wreck(b, look, { dust: 0 }))
    const harms: Harm[] = [{ front: 0.6 }, { back: 0.6 }, { left: 0.7 }, { right: 0.7 }, { glass: { front: 0.3 } }, { glass: { front: 1 } }, { glass: { left: 0.3 } }, { glass: { right: 1 } }, { tyres: [0.8, 0, 0, 0] }, { tyres: [1, 1, 1, 1] }, { doors: [0.9, 0, 0, 0] }, { doors: designOf(look).doorsAt.length > 1 ? [0, 0, 0, 0.9] : [0, 0.9, 0, 0] }, { hood: 1 }, { trunk: 1 }, { burnt: 1 }]
    for (const harm of harms) {
      const { at, skin } = boxOf((b) => wreck(b, look, { dust: 0, ...harm }))
      expect(at.every(Number.isFinite)).toBe(true)
      expect(at.length !== plain.length || at.some((v, i) => Math.abs(v - plain[i]) > 0.02) || skin.some((v, i) => v !== plainSkin[i])).toBe(true)
    }
  })
})

test('the pictures in carSkins.png are of the designs there are (node scripts/weat-car-skins.mjs)', () => {
  const { width, height, data } = bake()
  expect({ width, height, of: createHash('sha256').update(data).digest('hex') }).toEqual(skins)
})
