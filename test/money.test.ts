import { describe, expect, it } from 'vitest'

import { money } from '../src/cards/money'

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
