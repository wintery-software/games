import { describe, expect, test } from 'vitest'

import { framesOf, showAt, snapAt, tossAt, type Box } from '../src/shared/fly'

const large: Box = { x: 200, y: 260, w: 200, h: 280 }
const seats: Record<string, Box> = { right: { x: 370, y: 300, w: 28, h: 40 }, left: { x: 20, y: 300, w: 28, h: 40 }, over: { x: 200, y: 60, w: 28, h: 40 }, hand: { x: 260, y: 700, w: 80, h: 112 } }
const steps = Array.from({ length: 41 }, (_, i) => i / 40)

describe('a card flown out to be shown', () => {
  for (const [name, from] of Object.entries(seats))
    test(`from the ${name}: upright, whole and larger all the way, fast and then slower`, () => {
      const way = steps.map((t) => showAt(from, large, t))
      expect(way[0]).toMatchObject({ x: from.x, y: from.y, w: from.w })
      expect(way[40].x).toBeCloseTo(large.x, 6)
      expect(way[40].y).toBeCloseTo(large.y, 6)
      expect(way[40].w).toBeCloseTo(large.w, 6)
      for (let i = 1; i < way.length; i++) {
        expect(way[i].turn ?? 0).toBe(0)
        expect(way[i].h / way[i].w).toBeCloseTo(large.h / large.w, 6)
        expect(way[i].w).toBeGreaterThan(way[i - 1].w)
        if (i > 1) expect(way[i].w - way[i - 1].w).toBeLessThan(way[i - 1].w - way[i - 2].w)
      }
    })

  test('along an arc that bulges up the screen', () => {
    for (const from of [seats.left, seats.right])
      for (const t of steps.slice(1, 30)) {
        const at = showAt(from, large, t)
        const straight = from.y + ((large.y - from.y) * (at.x - from.x)) / (large.x - from.x)
        expect(at.y).toBeLessThan(straight)
      }
  })
})

test('tossed: straight to where it lies, smaller all the way', () => {
  const to: Box = { x: 160, y: 60, w: 30, h: 40, turn: 0.4 }
  const way = steps.map((t) => tossAt(large, to, t))
  expect(way[0]).toEqual({ ...large, turn: 0 })
  expect(way[40]).toEqual(to)
  for (let i = 1; i < way.length; i++) expect(way[i].w).toBeLessThan(way[i - 1].w)
})

test('its frames begin or end at rest where the element lies', () => {
  const f = framesOf((t) => showAt(seats.right, large, t), large, () => 1)
  expect(f.at(-1)!.transform).toBe('translate(0px, 0px) rotate(0rad) scale(1, 1)')
})

test('snapped: faster and faster into its place', () => {
  const to: Box = { x: 20, y: 60, w: 12, h: 16 }
  const way = steps.map((t) => snapAt(large, to, t))
  expect(way[0]).toMatchObject({ x: large.x, y: large.y, w: large.w, h: large.h })
  expect(way[40].x).toBeCloseTo(to.x, 6)
  expect(way[40].w).toBeCloseTo(to.w, 6)
  const step = (i: number) => way[i - 1].w - way[i].w
  expect(step(40)).toBeGreaterThan(step(25))
})
