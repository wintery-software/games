import { describe, expect, it } from 'vitest'

import { BID_NOTES, BID_STEP, NO_BID_NOTES, NO_BID_STEP, bidSamples } from '@/cards/sound'

const SR = 48000

/** Each beep's pitch, from its zero crossings over its first 60 ms. */
function pitches(d: Float32Array, beeps: number, step: number) {
  return Array.from({ length: beeps }, (_, k) => {
    const i0 = Math.round(k * step * SR) + 48
    const i1 = i0 + Math.round(0.06 * SR)
    let ups = 0
    for (let i = i0 + 1; i < i1; i++) if (d[i - 1] <= 0 && d[i] > 0) ups++
    return (ups * SR) / (i1 - i0)
  })
}

describe('bid chimes', () => {
  it('beeps once a point, each higher', () => {
    for (const n of [1, 2, 3]) {
      const d = bidSamples(SR, n)
      const f = pitches(d, n, BID_STEP)
      f.forEach((x, k) => expect(Math.abs(x - BID_NOTES[k]) / BID_NOTES[k]).toBeLessThan(0.03))
      for (let k = 1; k < n; k++) expect(f[k]).toBeGreaterThan(f[k - 1])
      // Silent between the beeps, and at the end.
      for (let k = 1; k < n; k++) expect(Math.abs(d[Math.round(k * BID_STEP * SR) - 4])).toBeLessThan(0.01)
      expect(Math.abs(d[d.length - 1])).toBeLessThan(0.01)
    }
  })

  it('no bid: two beeps, falling', () => {
    const d = bidSamples(SR, 0)
    const f = pitches(d, 2, NO_BID_STEP)
    f.forEach((x, k) => expect(Math.abs(x - NO_BID_NOTES[k]) / NO_BID_NOTES[k]).toBeLessThan(0.03))
    expect(f[1]).toBeLessThan(f[0])
  })

  it('peaks at 1', () => {
    for (const n of [0, 1, 2, 3]) expect(Math.max(...bidSamples(SR, n).map(Math.abs))).toBeCloseTo(1, 5)
  })
})
