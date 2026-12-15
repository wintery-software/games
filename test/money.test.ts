import { describe, expect, it } from 'vitest'

import { chipsTyped, money } from '../src/cards/money'

describe('money', () => {
  it('writes under a million in full', () => {
    expect(money(0)).toBe('$0')
    expect(money(25)).toBe('$25')
    expect(money(999_999)).toBe('$999,999')
  })
  it('writes millions and billions to two places, cut, without trailing zeros', () => {
    expect(money(1_000_000)).toBe('$1M')
    expect(money(12_345_678)).toBe('$12.34M')
    expect(money(12_350_000)).toBe('$12.35M')
    expect(money(1_200_000_000)).toBe('$1.2B')
    expect(money(999_999_999)).toBe('$999.99M')
    expect(money(1_000_000_700)).toBe('$1B')
    expect(money(2_500_000_000_000)).toBe('$2,500B')
  })
  it('keeps the sign', () => {
    expect(money(-1_500_000)).toBe('$-1.5M')
  })
})

describe('chipsTyped', () => {
  it('reads whole numbers, with commas', () => {
    expect(chipsTyped('2500')).toBe(2500)
    expect(chipsTyped(' 1,234,567 ')).toBe(1_234_567)
    expect(chipsTyped('0')).toBe(0)
  })
  it('reads thousands, millions and billions, to the chip', () => {
    expect(chipsTyped('5K')).toBe(5000)
    expect(chipsTyped('2.5m')).toBe(2_500_000)
    expect(chipsTyped('1.1M')).toBe(1_100_000)
    expect(chipsTyped('10B')).toBe(10_000_000_000)
    expect(chipsTyped('1.000000001b')).toBe(1_000_000_001)
  })
  it('reads nothing else', () => {
    for (const bad of ['', '-5', '1.5', '1.0005K', 'abc', '1e9', '5KB', '9'.repeat(20)]) expect(chipsTyped(bad)).toBeNull()
  })
})
