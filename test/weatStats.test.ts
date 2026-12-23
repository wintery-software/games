import { describe, expect, test } from 'vitest'
import type { Worn } from '@/weat/clothes'
import { newStack, type Pack } from '@/weat/gear'
import { cover, guard, loadMost, loadOf, overload, pace, rest } from '@/weat/stats'

const NOON = Date.UTC(2026, 11, 21, 20)
const self = (pack: Pack = [], worn: Worn = {}) => ({ pack, worn, effects: {} })

describe('what a survivor comes to', () => {
  test('of oneself, with nothing on and little carried, all is as it is', () => {
    const one = self([newStack('knife', NOON), null])
    expect(pace(one)).toEqual({ value: 1, parts: [] })
    expect(loadMost(one)).toEqual({ value: 10, parts: [] })
    expect(guard(one)).toEqual({ value: 0, parts: [] })
    expect(cover(one)).toEqual({ value: 0, parts: [] })
    expect(rest(one)).toEqual({ value: 1, parts: [] })
  })
  test('over what goes with ease, the load slows, and a pack on the back makes up for it', () => {
    const pack = [newStack('ram', NOON), newStack('shovel', NOON), newStack('shovel', NOON)]
    expect(loadOf({ pack })).toBeCloseTo(20.4)
    const slow = pace(self(pack))
    expect(slow.value).toBeCloseTo(1 - 0.3 * (10.4 / 20))
    expect(slow.parts).toEqual([['负重', slow.value - 1]])
    expect(overload(self(pack))).toBeCloseTo(10.4 / 20)
    expect(overload(self(Array(5).fill(newStack('ram', NOON))))).toBe(1)
    const eased = self(pack, { back: 'hikingPack' })
    expect(loadMost(eased)).toEqual({ value: 22, parts: [['登山包', 12]] })
    expect(pace(eased).value).toBe(1)
    expect(overload(eased)).toBe(0)
  })
  test('clothes add up in pace, and each keeps off its share of what the others let through', () => {
    const one = self([], { feet: 'sneakers', vest: 'stabVest', body: 'leatherJacket' })
    expect(pace(one).value).toBeCloseTo(1.01)
    expect(guard(one).value).toBeCloseTo(1 - 0.84 * 0.91)
    expect(guard(one).parts).toEqual([['皮夹克', 0.09], ['防刺背心', 0.16]])
  })
  test('stamina comes back as what one is under and where one is have it', () => {
    const one = rest({ effects: { infection: null, energized: 30, fed: 10 } }, 3)
    expect(one.value).toBeCloseTo(3)
    expect(one.parts).toEqual([['感染', -0.5], ['精力充沛', 1], ['室内休息', 2]])
  })
})
