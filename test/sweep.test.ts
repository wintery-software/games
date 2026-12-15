import { describe, expect, it } from 'vitest'

import { along, swept } from '../src/cards/doudizhu/sweep'

describe('a drag across the hand', () => {
  it('has a point at least every step along its way, ending where it ends', () => {
    const pts = along(0, 0, 100, 0, 6)
    expect(pts.at(-1)).toEqual([100, 0])
    let x = 0
    for (const [px] of pts) {
      expect(px - x).toBeLessThanOrEqual(6)
      x = px
    }
    expect(along(5, 5, 5, 5, 6)).toEqual([[5, 5]])
  })

  // Cards 20 px apart, as a hand fanned across the screen: card i from x = 20i to 20i + 20.
  const pick = (x: number) => (x >= 0 && x < 200 ? Math.floor(x / 20) : null)

  it('takes every card a fast drag passes over, once each, in order', () => {
    const seen = new Set([0])
    // One move event from card 0 to card 7: 140 px at once.
    expect(swept(seen, along(10, 0, 150, 0, 6), pick)).toEqual([1, 2, 3, 4, 5, 6, 7])
  })

  it('leaves cards already passed over as they are, going back', () => {
    const seen = new Set([0])
    swept(seen, along(10, 0, 90, 0, 6), pick)
    expect(swept(seen, along(90, 0, 10, 0, 6), pick)).toEqual([])
    expect(swept(seen, along(10, 0, 130, 0, 6), pick)).toEqual([5, 6])
  })

  it('skips the gaps between and beyond the cards', () => {
    expect(swept(new Set(), along(-50, 0, 30, 0, 6), pick)).toEqual([0, 1])
  })
})
