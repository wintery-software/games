import { describe, expect, test } from 'vitest'

import { extent, isIn, layPlays, type Area, type Baize } from '../src/cards/gandengyan/quarters'
import type { Place } from '../src/cards/gandengyan/room'

const PLACES: Record<number, Place[]> = { 2: ['me', 'across'], 3: ['me', 'right', 'left'], 4: ['me', 'right', 'across', 'left'] }
const baize = (seats: number): Baize => ({ seats, middle: -20, all: { x1: -420, x2: 420, z1: -420, z2: 390 }, taken: [{ x1: -420, x2: -320, z1: -110, z2: 70 }, { x1: 320, x2: 420, z1: -110, z2: 70 }], most: 2.4 })
const area = (n: number, l: { x: number; z: number; s: number; per: number }): Area => {
  const [w, h] = extent(n, l.per).map((v) => v * l.s)
  return { x1: l.x - w / 2, x2: l.x + w / 2, z1: l.z - h / 2, z2: l.z + h / 2 }
}
const over = (a: Area, b: Area) => a.x1 < b.x2 && a.x2 > b.x1 && a.z1 < b.z2 && a.z2 > b.z1

describe('where the plays lie', () => {
  test('each in its own part, clear of one another and of all that lies there', () => {
    for (const seats of [2, 3, 4])
      for (const ns of [[1, 1, 1, 1], [5, 5, 5, 5], [12, 11, 10, 9], [12, 12, 12, 12], [3, 12, 1, 7]]) {
        const b = baize(seats)
        const plays = PLACES[seats].map((place, i) => ({ place, n: ns[i] }))
        const at = layPlays(plays, b).map((l, i) => area(plays[i].n, l))
        at.forEach((a, i) => {
          expect(isIn(plays[i].place, a, b), `${seats} ${ns} ${plays[i].place}`).toBe(true)
          for (const t of [...b.taken, ...at.filter((_, j) => j !== i)]) expect(over(a, t)).toBe(false)
        })
      }
  })

  test('a row as long as it may be at the size they all are, then two, none of a run’s pairs parted', () => {
    const b = baize(4)
    const lay = (n: number, isPairs = false) => layPlays(PLACES[4].map((place) => ({ place, n: place === 'left' ? n : 1, isPairs })), b)
    expect(lay(5)[3].per).toBe(5)
    expect(lay(5)[3].s).toBe(lay(5)[0].s)
    expect(lay(12)[3].per).toBe(6)
    expect(lay(10)[3].per).toBe(5)
    expect(lay(10, true)[3].per).toBe(6)
  })
})
