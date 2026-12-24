import { describe, expect, it } from 'vitest'

import { type Clearing, Edge, onTheWay } from '../src/weat/edge'

const [w, h] = [50, 40]
const PLAYER = { x: 196, y: 460 }
/** A phone held upright, as large as hers, with its small map, its stick, its buttons and what is at its foot. */
const UPRIGHT: Clearing = {
  page: { left: 12, top: 54, right: 381, bottom: 818 },
  boxes: [
    { left: 266, top: 75, right: 374, bottom: 183 },
    { left: 12, top: 543, right: 131, bottom: 663 },
    { left: 285, top: 621, right: 381, bottom: 661 },
    { left: 10, top: 671, right: 383, bottom: 818 },
  ],
  w,
  h,
}
const at = (to: { x: number; y: number }, c = UPRIGHT, from = PLAYER) => {
  const { x, y, k } = onTheWay(to, from, c)
  return { x: x + (to.x - x) * k, y: y + (to.y - y) * k }
}
const isMet = (p: { x: number; y: number }, c: Clearing) => c.boxes.some((b) => p.x + w / 2 > b.left && p.x - w / 2 < b.right && p.y > b.top && p.y - h < b.bottom)

describe('the way to a marked place', () => {
  it('stands on the place where that is to be seen', () => {
    expect(at({ x: 120, y: 300 })).toEqual({ x: 120, y: 300 })
    // (Past where the old oval ended: a fifth of the height from the middle.)
    expect(at({ x: 196, y: 130 })).toEqual({ x: 196, y: 130 })
  })
  it('is at the edge of the page for one out of sight', () => {
    expect(at({ x: 196, y: -4000 }).y).toBeCloseTo(54 + h)
    expect(at({ x: -4000, y: 460 }).x).toBeCloseTo(12 + w / 2)
    expect(at({ x: 4000, y: 460 }).x).toBeCloseTo(381 - w / 2)
  })
  it('is at the edge of what lies before it, whether the place is under that or beyond it', () => {
    expect(at({ x: 196, y: 5000 }).y).toBeCloseTo(671 - 8)
    const p = at({ x: 320, y: 130 })
    expect(p.y).toBeCloseTo(183 + 8 + h)
  })
  it('is on the page, clear of all, and on the straight way there from the player, whichever way that is', () => {
    for (const from of [PLAYER, { x: 200, y: 560 }, { x: 150, y: 330 }])
      // (One of them stands close by the stick: there is little way to go.)
      for (let a = 0; a < 360; a++) {
        const [dx, dy] = [Math.cos((a * Math.PI) / 180), Math.sin((a * Math.PI) / 180)]
        const p = at({ x: from.x + dx * 3000, y: from.y + dy * 3000 }, UPRIGHT, from)
        expect(isMet(p, UPRIGHT)).toBe(false)
        expect(p.x - w / 2).toBeGreaterThanOrEqual(12 - 1e-6)
        expect(p.x + w / 2).toBeLessThanOrEqual(381 + 1e-6)
        expect(p.y - h).toBeGreaterThanOrEqual(54 - 1e-6)
        expect((p.x - from.x) * dy - (p.y - from.y) * dx).toBeCloseTo(0)
        expect((p.x - from.x) * dx + (p.y - from.y) * dy).toBeGreaterThan(20)
      }
  })
  it('begins at the edge nearest a player who is off the page', () => {
    const p = at({ x: 196, y: -500 }, UPRIGHT, { x: 900, y: 400 })
    expect(p.x + w / 2).toBeLessThanOrEqual(381 + 1e-6)
    expect(p.y - h).toBeGreaterThanOrEqual(54 - 1e-6)
  })
})

describe('the pin from picture to picture', () => {
  it('goes with the world at once, and glides where it would leap', () => {
    const edge = new Edge()
    const bare = { ...UPRIGHT, boxes: [] }
    const to = { x: 196, y: -4000 }
    expect(edge.place('a', to, PLAYER, bare, 0).y).toBeCloseTo(94)
    // Something comes to lie there, down to 200.
    const under = { ...bare, boxes: [{ left: 100, top: 54, right: 300, bottom: 200 }] }
    const y = [16, 100, 200, 1000].map((now) => edge.place('a', to, PLAYER, under, now).y)
    expect(y[0]).toBeLessThan(160)
    expect(y).toEqual([...y].sort((a, b) => a - b))
    expect(y[3]).toBeCloseTo(248)
    // Another place: there at once.
    expect(edge.place('b', { x: 196, y: 300 }, PLAYER, under, 1016)).toEqual({ x: 196, y: 300 })
  })
  it('stays on a place that is seen as the player walks', () => {
    const edge = new Edge()
    for (let i = 0; i < 60; i++) expect(edge.place('a', { x: 200, y: 300 + i * 6 }, PLAYER, { ...UPRIGHT, boxes: [] }, i * 16).y).toBeCloseTo(300 + i * 6)
  })
})
