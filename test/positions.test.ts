import { describe, expect, test } from 'vitest'
import { D, L, R, W } from '../src/billiards/table'
import { MAX_SEED, parseSeed, position, type PositionKind } from '../src/billiards/position'

const KINDS: PositionKind[] = ['played', 'scattered']
const seeds = (n: number) => Array.from({ length: n }, (_, i) => i + 1)

describe('a seed gives one position', () => {
  for (const kind of KINDS) {
    test(`${kind}: the same seed, the same table; another seed, another table`, () => {
      expect(position(7, kind)).toEqual(position(7, kind))
      expect(position(7, kind)).not.toEqual(position(8, kind))
    })

    test(`${kind}: the balls lie on the bed, apart, with the 8 on, and the game still on`, () => {
      for (const seed of seeds(30)) {
        const { balls, rules } = position(seed, kind)
        const on = balls.filter((b) => b.on)
        expect(rules.winner).toBeNull()
        expect(rules.breaking).toBe(false)
        expect(on.some((b) => b.n === 8)).toBe(true)
        expect(on.some((b) => b.n === 0) || rules.ballInHand !== null).toBe(true)
        for (const b of on) {
          expect(b.x).toBeGreaterThan(R - 1)
          expect(b.x).toBeLessThan(L - R + 1)
          expect(b.y).toBeGreaterThan(R - 1)
          expect(b.y).toBeLessThan(W - R + 1)
          for (const c of on) if (c !== b) expect(Math.hypot(b.x - c.x, b.y - c.y)).toBeGreaterThan(D - 0.5)
        }
      }
    }, 60_000)
  }
})

describe('a seed as a player types it', () => {
  test('a whole number from 0 to MAX_SEED, in digits', () => {
    expect(parseSeed('0')).toBe(0)
    expect(parseSeed(' 42 ')).toBe(42)
    expect(parseSeed(String(MAX_SEED))).toBe(MAX_SEED)
    for (const t of ['', ' ', '-1', '1.5', '1e3', '0x10', 'abc', String(MAX_SEED + 1), '99999999999']) expect(parseSeed(t)).toBeNull()
  })
})
