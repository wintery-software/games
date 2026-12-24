import { describe, expect, it } from 'vitest'

import { bodyOf, Falling, lands, poseOf, TOLD_S, worldAt } from '../src/weat/falling'

const DT = 1 / 120
/** A curve's values, and its speed between them. */
const along = (f: (s: number) => number, until: number, dt = DT) => {
  const at = Array.from({ length: Math.round(until / dt) + 1 }, (_, i) => f(i * dt))
  return { at, v: at.slice(1).map((x, i) => (x - at[i]) / dt) }
}
const leaps = (v: number[]) => Math.max(...v.slice(1).map((x, i) => Math.abs(x - v[i])))

describe('how one who falls sees it', () => {
  it('slows the world from its own speed, and never stops it; once told of it, they see it as it is now', () => {
    const { at, v } = along(worldAt, 20)
    expect(v[0]).toBeGreaterThan(0.95)
    expect(leaps(v)).toBeLessThan(0.05)
    expect(Math.min(...v)).toBeGreaterThan(0.2)
    expect(v[Math.round((TOLD_S - 0.1) / DT)]).toBeLessThan(0.25)
    expect(Math.max(...v)).toBeLessThan(1.7)
    // (Never ahead of it.)
    at.forEach((x, i) => expect(x).toBeLessThanOrEqual(i * DT + 1e-9))
    expect(20 - at.at(-1)!).toBeLessThan(0.01)
    expect(v.at(-1)).toBeCloseTo(1, 1)
  })
  it('goes by the same time however long the frames are', () => {
    const [a, b] = [new Falling(), new Falling()]
    let [x, y] = [0, 0]
    for (let i = 0; i < 300; i++) x += a.step(0.01)
    for (let i = 0; i < 30; i++) y += b.step(0.1)
    expect(x).toBeCloseTo(y, 6)
  })
  it('brings the camera in, round and aside, and takes the colours, with no jump of speed', () => {
    const f = new Falling()
    for (const k of ['near', 'close', 'round', 'drain', 'aside'] as const) {
      const { at, v } = along((s) => ((f.s = s), f[k]), 20)
      expect(at[0]).toBe(0)
      // (Told of it, they see it from a little farther off, with some of its colour.)
      if (k !== 'close' && k !== 'drain') expect(Math.min(...v)).toBeGreaterThanOrEqual(0)
      expect(leaps(v)).toBeLessThan(0.1)
    }
    f.s = TOLD_S - 0.2
    expect(f.near).toBeGreaterThan(0.95)
    expect(f.drain).toBeGreaterThan(0.95)
  })
})

describe('a body', () => {
  it('falls back from what is before it, on its face from what is behind it, and the way it is free', () => {
    const free = () => true
    const back = bodyOf(0, Math.PI, free)
    expect(back.isForward).toBe(false)
    expect(back.to).toBeCloseTo(0)
    expect(bodyOf(0, 0, free)).toMatchObject({ isForward: true, to: 0 })
    // A wall behind: not that way.
    const walled = bodyOf(0, Math.PI, (way) => Math.cos(way) > -0.5)
    const way = walled.to + (walled.isForward ? 0 : Math.PI)
    expect(Math.cos(way)).toBeGreaterThan(-0.5)
  })
  it('goes down ever faster, meets the ground once, and lies', () => {
    const b = bodyOf(1, 1 + Math.PI, () => true)
    let landings = 0
    let was = 0
    while (b.s < 3) {
      b.s += DT
      const { down } = poseOf(b)
      if (!b.hasLanded && b.s < 0.7) expect(down).toBeGreaterThan(was)
      was = down
      if (lands(b)) landings++
    }
    expect(landings).toBe(1)
    expect(poseOf(b)).toMatchObject({ down: 1 })
    expect(poseOf(b).rest).toBeCloseTo(1, 3)
  })
})
