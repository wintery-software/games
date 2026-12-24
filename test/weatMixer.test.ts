// To which side a sound is heard, how much of it is left, and which of too many gives way (src/weat/mixer.ts), and what
// a building between takes of it (src/weat/acoustics.ts).

import { describe, expect, test } from 'vitest'
import { veilBetween } from '@/weat/acoustics'
import { cellOf } from '@/weat/kinds'
import { isDulled, Lately, leastOf, nearestOf, nearness, shiftOf, sideOf, throughAir } from '@/weat/mixer'

const at = (x: number, z: number, y = 0) => ({ x, y, z })

describe('where a sound is', () => {
  const ear = (x: number, z: number) => ({ ...at(0, 0), right: { x, z } })
  test('is heard to the side it lies in the picture, and to the other once that is turned about', () => {
    expect(sideOf(ear(1, 0), at(20, 0))).toBeGreaterThan(0.8)
    expect(sideOf(ear(-1, 0), at(20, 0))).toBeCloseTo(-sideOf(ear(1, 0), at(20, 0)))
    expect(sideOf(ear(0, 1), at(20, 0))).toBeCloseTo(0)
  })
  test('comes to the middle beside one, and never leaves the other ear with nothing', () => {
    expect(sideOf(ear(1, 0), at(0, 0))).toBe(0)
    expect(sideOf(ear(1, 0), at(0.5, 0))).toBeLessThan(0.2)
    expect(sideOf(ear(1, 0), at(1000, 0))).toBeLessThanOrEqual(0.85)
  })
  test('is weaker and duller the farther, and behind a wall', () => {
    expect([nearness(0, 40), nearness(40, 40), nearness(80, 40)]).toEqual([1, 0, 0])
    expect(isDulled(throughAir(0.2, 0).hz)).toBe(false)
    expect(throughAir(0.9, 0).hz).toBeLessThan(throughAir(0.5, 0).hz)
    expect(throughAir(0.2, 1).k).toBeLessThan(throughAir(0.2, 0).k)
    expect(isDulled(throughAir(0.2, 1).hz)).toBe(true)
  })
  test('is higher as it comes and lower as it goes, by a little', () => {
    expect(shiftOf(0)).toBe(1)
    expect(shiftOf(-15)).toBeGreaterThan(1.03)
    expect(shiftOf(15)).toBeLessThan(0.97)
    expect([shiftOf(-1000), shiftOf(1000)].map((k) => Math.round(k * 10) / 10)).toEqual([1.1, 0.9])
  })
})

describe('two at once', () => {
  const one = (x: number, now: number, who = '') => ({ ...at(x, 0), at: now, who })
  test('of a kind are two from two places or of two people, and one from one', () => {
    const lately = new Lately()
    expect(['a', 'a', 'b'].map((who) => lately.isNew('gun', one(0, 0, who)))).toEqual([true, false, true])
    expect([0, 0.2, 5].map((x) => lately.isNew('step', one(x, 0)))).toEqual([true, false, true])
    expect(lately.isNew('gun', one(0, 100, 'a'))).toBe(true)
  })
  test('of a kind are no more than a few', () => {
    const lately = new Lately()
    expect(Array.from({ length: 30 }, (_, i) => lately.isNew('impact', one(i * 2, 0))).filter(Boolean)).toHaveLength(4)
  })
})

describe('too many at once', () => {
  test('the one missed least gives way, or the new one if that is it', () => {
    const [step, shot] = [{ loud: 0.1, rank: 1 }, { loud: 0.1, rank: 4 }]
    expect(leastOf([shot, step], { loud: 0.2, rank: 1 })).toBe(step)
    expect(leastOf([shot, step], { loud: 0.05, rank: 1 })).toBeNull()
  })
  test('the nearest cars are heard, and two as near do not take turns', () => {
    const cars = [{ id: 1, far: 10 }, { id: 2, far: 9 }, { id: 3, far: 30 }]
    expect(nearestOf(cars, 1, () => false)[0].id).toBe(2)
    expect(nearestOf(cars, 1, (c) => c.id === 1)[0].id).toBe(1)
    expect(nearestOf([...cars, { id: 4, far: 2 }], 1, (c) => c.id === 1)[0].id).toBe(4)
  })
})

describe('what lies between', () => {
  /** A wall across the way, from x 10 on, so thick. */
  const wall = (thick: number, what: Parameters<typeof cellOf>[0]) => ({ get: (x: number, y: number) => (y < 8 && x >= 10 && x < 10 + thick ? cellOf(what) : 0) })
  test('a house takes the most of it, a thin wall some, a hedge and an open way nothing', () => {
    const veil = (thick: number, what: Parameters<typeof cellOf>[0] = 'stone') => veilBetween(wall(thick, what), at(0, 0.5), at(30, 0.5))
    expect(veil(0)).toBe(0)
    expect(veil(1)).toBeGreaterThan(0.2)
    expect(veil(1)).toBeLessThan(0.7)
    expect(veil(8)).toBe(1)
    expect(veil(8, 'bush')).toBe(0)
  })
  test('what strikes the wall itself is not behind it', () => {
    expect(veilBetween(wall(8, 'stone'), at(0, 0.5), at(10.2, 0.5))).toBe(0)
  })
})
