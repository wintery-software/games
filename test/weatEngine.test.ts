// How a car's engine sounds at each speed (src/weat/engine.ts).

import { describe, expect, test } from 'vitest'
import { engineAt, ENGINE_LOOPS } from '@/weat/engine'

describe('an engine', () => {
  const hz = (at: ReturnType<typeof engineAt>) => [at.idle.rate * ENGINE_LOOPS.idle.hz, at.run.rate * ENGINE_LOOPS.run.hz]
  test('turns faster and louder with the car, both its recordings alike, with no step in it', () => {
    let was = engineAt(0, false)
    expect([was.idle.k > 0, was.run.k]).toEqual([true, 0])
    for (let v = 0.05; v <= 17; v += 0.05) {
      const at = engineAt(v, false)
      const [idle, run] = hz(at)
      expect(idle).toBeCloseTo(run)
      expect(run).toBeGreaterThan(hz(was)[1])
      expect(run / hz(was)[1]).toBeLessThan(1.05)
      const [k, before] = [at, was].map((a) => Math.hypot(a.idle.k, a.run.k))
      expect(k).toBeGreaterThan(before)
      expect(k - before).toBeLessThan(0.01)
      was = at
    }
    expect(was.idle.k).toBeCloseTo(0)
  })
  test('is under more load with gas, and backwards as forwards', () => {
    expect(hz(engineAt(5, true))[1]).toBeGreaterThan(hz(engineAt(5, false))[1])
    expect(engineAt(-4, false)).toEqual(engineAt(4, false))
  })
})
