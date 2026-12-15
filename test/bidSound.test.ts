import { describe, expect, it } from 'vitest'

import { BID_NOTES, BID_STEP, NO_BID_NOTES, bidSamples } from '@/cards/sound'

const SR = 48000

/** Each note's pitch, from its zero crossings between 20 and 120 ms into it (past the mallet's tap and the bar's upper mode). */
function pitches(d: Float32Array, notes: number) {
  return Array.from({ length: notes }, (_, k) => {
    const i0 = Math.round((k * BID_STEP + 0.02) * SR)
    const i1 = i0 + Math.round(0.1 * SR)
    let ups = 0
    for (let i = i0 + 1; i < i1; i++) if (d[i - 1] <= 0 && d[i] > 0) ups++
    return (ups * SR) / (i1 - i0)
  })
}

describe('bid sounds', () => {
  it('a note a point, each higher', () => {
    for (const n of [1, 2, 3]) {
      const f = pitches(bidSamples(SR, n), n)
      f.forEach((x, k) => expect(Math.abs(x - BID_NOTES[k]) / BID_NOTES[k]).toBeLessThan(0.05))
      for (let k = 1; k < n; k++) expect(f[k]).toBeGreaterThan(f[k - 1])
    }
  })

  it('no bid: two notes, falling, the mirror of a bid of two', () => {
    const f = pitches(bidSamples(SR, 0), 2)
    f.forEach((x, k) => expect(Math.abs(x - NO_BID_NOTES[k]) / NO_BID_NOTES[k]).toBeLessThan(0.05))
    expect(f[1]).toBeLessThan(f[0])
    expect([...NO_BID_NOTES].reverse()).toEqual(BID_NOTES.slice(0, 2))
  })

  it('peaks at 1, silent at its end, the same every time', () => {
    for (const n of [0, 1, 2, 3]) {
      const d = bidSamples(SR, n)
      expect(Math.max(...d.map(Math.abs))).toBeCloseTo(1, 5)
      expect(Math.abs(d[d.length - 1])).toBeLessThan(0.001)
      expect(bidSamples(SR, n)).toEqual(d)
    }
  })
})
