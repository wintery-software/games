import { expect, test } from 'vitest'
import { besideOf, sideOf, turnRound } from '@/weat/filling'

test('the ring is on the side the aim is not, and stays while the aim is straight up or down', () => {
  expect(sideOf(100, 20, null)).toBe(-1)
  expect(sideOf(-100, 20, -1)).toBe(1)
  expect(sideOf(10, -100, 1)).toBe(1)
  expect(sideOf(10, -100, -1)).toBe(-1)
})
test('from side to side it goes over their head, clear of them all the way', () => {
  const body = { x: 0, y: 0, head: 40, metre: 50 }
  expect(besideOf(0, body)).toEqual({ x: 61, y: 0 })
  let round = 0
  for (let i = 0; i < 60; i++) {
    round = turnRound(round, -1, 1 / 60)
    const { x, y } = besideOf(round, body)
    expect(Math.hypot(x, y)).toBeGreaterThan(50)
    expect(y).toBeLessThanOrEqual(0)
  }
  expect(round).toBeCloseTo(1, 3)
  expect(turnRound(0, -1, Infinity)).toBe(1)
})
