import { describe, expect, test } from 'vitest'

import { footAt, stepOf, stepOn, type Foot } from '@/weat/gait'
import { WALK } from '@/weat/walk'

const DT = 1 / 120
/** One who goes at `v` for so long (s): how far they are and where each foot is, each frame. */
function gone(v: number, s: number) {
  const me = { stride: 0, step: 0 }
  const foot: Foot = { z: 0, y: 0, down: 0 }
  return Array.from({ length: Math.round(s / DT) }, (_, i) => {
    stepOn(me, v * DT, DT)
    const at = (i + 1) * v * DT
    const feet = ([0, 1] as const).map((side) => (footAt(me.stride, side, me.step, foot), { z: at + foot.z, y: foot.y }))
    return { n: Math.floor(me.stride / Math.PI), feet }
  })
}

describe('a step', () => {
  test('is long: two a second walking, under three running', () => {
    expect(WALK.v / stepOf(WALK.v)).toBeCloseTo(1.9, 1)
    expect((WALK.v * WALK.runTimes) / stepOf(WALK.v * WALK.runTimes)).toBeLessThan(2.9)
  })
  test.each([0.5, 1.35, WALK.v, 3.9, WALK.v * WALK.runTimes])('at %s m/s a foot on the ground stays where it is, and none jumps', (v) => {
    const frames = gone(v, 4).slice(120)
    for (const side of [0, 1])
      frames.slice(1).forEach(({ feet }, i) => {
        const was = frames[i].feet[side]
        const went = feet[side].z - was.z
        if (!was.y && !feet[side].y) expect(Math.abs(went)).toBeLessThan(v * DT * 0.12)
        expect(Math.abs(went)).toBeLessThan(v * DT * 7)
        expect(Math.abs(feet[side].y - was.y)).toBeLessThan(0.06)
      })
  })
  test('is heard as the foot comes down', () => {
    const frames = gone(WALK.v, 4).slice(120)
    let steps = 0
    frames.slice(1).forEach((f, i) => {
      if (f.n === frames[i].n) return
      steps++
      expect([0, 1].some((side) => frames[i].feet[side].y > 0 && !f.feet[side].y)).toBe(true)
    })
    expect(steps).toBeGreaterThanOrEqual(5)
    expect(steps).toBeLessThanOrEqual(6)
  })
})
