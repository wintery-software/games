import { describe, expect, test } from 'vitest'

import { genieAt, tossAt, type Box } from '../src/shared/genie'

const open: Box = { x: 200, y: 300, w: 200, h: 280 }
const corners = (b: Box) => [0, 1].flatMap((v) => [0, 1].map((u) => [u, v, b.x + (u - 0.5) * b.w, b.y + (v - 0.5) * b.h] as const))

describe('a picture poured out of a place', () => {
  for (const [name, shut] of Object.entries({ under: { x: 330, y: 700, w: 80, h: 110 }, beside: { x: 20, y: 320, w: 10, h: 18 }, over: { x: 160, y: 190, w: 40, h: 50 } })) {
    test(`whole at rest, and whole in the place (${name})`, () => {
      for (const [u, v, x, y] of corners(open)) {
        const p = genieAt(open, shut, u, v, 0)
        expect(p.x).toBeCloseTo(x, 4)
        expect(p.y).toBeCloseTo(y, 4)
      }
      for (const [u, v, x, y] of corners(shut)) {
        const p = genieAt(open, shut, u, v, 1)
        expect(p.x).toBeCloseTo(x, 4)
        expect(p.y).toBeCloseTo(y, 4)
      }
    })
    test(`no point of it ever jumps (${name})`, () => {
      for (const [u, v] of [[0, 0], [1, 1], [0.5, 0.5], [1, 0]])
        for (let k = 0; k < 400; k++) {
          const a = genieAt(open, shut, u, v, k / 400)
          const b = genieAt(open, shut, u, v, (k + 1) / 400)
          expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeLessThan(9)
        }
    })
  }

  test('out of its place fast, and slower and slower to its rest', () => {
    const shut = { x: 200, y: 800, w: 20, h: 20 }
    for (const v of [0, 0.5, 1]) {
      // How far it still is from its rest, at each tenth of its time coming out.
      const left = Array.from({ length: 11 }, (_, k) => Math.abs(genieAt(open, shut, 0.5, v, 1 - k / 10).y - genieAt(open, shut, 0.5, v, 0).y) / Math.abs(genieAt(open, shut, 0.5, v, 1).y - genieAt(open, shut, 0.5, v, 0).y))
      expect(left[5]).toBeLessThan(0.15)
      const way = left.slice(1).map((l, k) => left[k] - l)
      const first = way.findIndex((w) => w > 0.01)
      for (let k = first + 2; k < way.length; k++) expect(way[k]).toBeLessThanOrEqual(way[k - 1] + 1e-9)
    }
  })

  test('the edge nearest the place is held narrow while the far one is still wide', () => {
    const shut = { x: 200, y: 800, w: 20, h: 20 }
    const wide = (v: number) => genieAt(open, shut, 1, v, 0.5).x - genieAt(open, shut, 0, v, 0.5).x
    expect(wide(1)).toBeLessThan(wide(0) * 0.6)
  })
})

test('tossed: whole and flat all the way, from its rest to its place, never larger on the way', () => {
  const shut: Box = { x: 160, y: 190, w: 40, h: 50, turn: 0.4 }
  let last = Infinity
  for (let k = 0; k <= 20; k++) {
    const [a, b, c, d] = corners(open).map(([u, v]) => tossAt(open, shut, u, v, k / 20))
    // Its opposite sides alike: no side of it is narrowed.
    expect(b.x - a.x).toBeCloseTo(d.x - c.x, 6)
    expect(b.y - a.y).toBeCloseTo(d.y - c.y, 6)
    const wide = Math.hypot(b.x - a.x, b.y - a.y)
    expect(wide).toBeLessThanOrEqual(last)
    last = wide
  }
  expect(last).toBeCloseTo(shut.w, 6)
  expect(tossAt(open, shut, 0.5, 0.5, 0)).toEqual({ x: open.x, y: open.y })
  expect(tossAt(open, shut, 0.5, 0.5, 1)).toEqual({ x: shut.x, y: shut.y })
})
