import { describe, expect, test } from 'vitest'

import { atBox, boxOf, falling, framesOf, near, settling, showing, stateOf, type Box, type Way } from '../src/shared/motion'

const large: Box = { x: 200, y: 260, w: 200, h: 280 }
const seats: Record<string, Box> = { right: { x: 370, y: 300, w: 28, h: 40 }, left: { x: 20, y: 300, w: 28, h: 40 }, over: { x: 200, y: 60, w: 28, h: 40 }, hand: { x: 260, y: 700, w: 80, h: 112 } }
const speed = (way: Way, ms: number) => Math.hypot(...stateOf(way, ms).v)

test('off from a standstill, quickly, then nearer and nearer to its rest, all but there by half its time, never quite there', () => {
  expect(near(0)).toBe(0)
  for (const [t, is] of [[0.25, 0.84], [0.5, 0.987], [0.8, 0.9997]]) expect(Math.abs(near(t) - is)).toBeLessThan(0.015)
  expect(near(1)).toBeLessThan(1)
  const step = (t: number) => near(t + 0.01) - near(t)
  for (let t = 0.2; t < 1.5; t += 0.05) expect(step(t + 0.05)).toBeLessThan(step(t))
})

describe('a card shown to all', () => {
  for (const [name, from] of Object.entries(seats))
    test(`from the ${name}: larger all the way, and never still while it is shown`, () => {
      const way = showing(from, large, 1000)
      expect(boxOf(way(0), large)).toMatchObject({ x: from.x, y: from.y, w: from.w })
      for (let t = 10; t <= 2000; t += 10) {
        expect(way(t)[2]).toBeGreaterThan(way(t - 10)[2])
        expect(speed(way, t)).toBeGreaterThan(0.0015)
      }
      expect(way(2000)[2]).toBeLessThan(large.w)
      expect(way(2000)[2]).toBeGreaterThan(large.w * 0.95)
    })

  test('along an arc that bulges up the screen', () => {
    for (const from of [seats.left, seats.right]) {
      const way = showing(from, large, 1000)
      for (let t = 60; t < 500; t += 20) {
        const [x, y] = way(t)
        expect(y).toBeLessThan(from.y + ((large.y + 9 - from.y) * (x - from.x)) / (large.x - from.x))
      }
    }
  })
})

describe('one step into the next', () => {
  const way = showing(seats.left, large, 1000)
  for (const ms of [120, 500, 2000]) {
    const s = stateOf(way, ms)
    for (const [name, next] of [
      ['to rest', settling(s, atBox(seats.hand), 400)],
      ['falling', falling(s, atBox(seats.hand), 480)],
    ] as const)
      test(`${name}, taken over ${ms} ms in: at the same place and the same speed`, () => {
        const v = next(0.01).map((x, i) => (x - next(0)[i]) / 0.01)
        for (let i = 0; i < 3; i++) {
          expect(next(0)[i]).toBeCloseTo(s.at[i], 9)
          expect(Math.abs(v[i] - s.v[i])).toBeLessThan(0.02)
        }
      })
  }

  test('what falls goes faster and faster, and is there at its fastest', () => {
    const fall = falling(stateOf(way, 2000), atBox(seats.right), 480)
    for (let t = 20; t < 470; t += 10) expect(speed(fall, t + 10)).toBeGreaterThan(speed(fall, t))
    expect(fall(480)[0]).toBeCloseTo(seats.right.x, 9)
    expect(speed(fall, 479)).toBeGreaterThan(0.6)
  })
})

test('its frames are where the element lies once it is there', () => {
  const f = framesOf(() => atBox(large), large, 100)
  expect(f.at(-1)!.transform).toBe('translate(0px, 0px) scale(1)')
})
