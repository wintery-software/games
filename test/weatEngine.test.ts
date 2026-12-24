// How a car's engine sounds as it is driven (src/weat/engine.ts).

import { describe, expect, test } from 'vitest'
import { MAKES } from '@/weat/cars'
import { DRIVE } from '@/weat/driving'
import { Engine, ENGINES, Motor, SHIFT_S } from '@/weat/engine'

describe.each([...MAKES, 'motorcycle'] as const)('an engine, %s', (make) => {
  const kind = ENGINES[make]
  const hz = (at: ReturnType<Engine['at']>) => at.run.rate * kind.run.hz
  const loud = (at: ReturnType<Engine['at']>) => Math.hypot(at.idle.k, at.run.k)

  test('turns both its recordings alike, neither much faster nor slower than it was recorded where it is heard', () => {
    const e = new Engine(kind)
    for (let v = 0, now = 0; v <= DRIVE.v; v += 0.02, now += 0.02) {
      const at = e.at(v, true, now)
      expect(at.idle.rate * kind.idle.hz).toBeCloseTo(hz(at))
      for (const { rate, k } of [at.idle, at.run]) if (k > 0.25) expect(rate > 0.45 && rate < 2, `${rate} at ${v}`).toBe(true)
    }
  })
  test('goes up through its gears, faster in each and slower in the next, and is quieter while it changes', () => {
    const e = new Engine(kind)
    let was = e.at(0, true, 0)
    let n = 0
    for (let v = 0.02, now = 0.02; v <= DRIVE.v; v += 0.02, now += 0.02) {
      const at = e.at(v, true, now)
      if (at.gear > was.gear) n++, expect(hz(at)).toBeLessThan(hz(was) * 0.85), expect(loud(at)).toBeLessThan(loud(was))
      else expect(hz(at)).toBeGreaterThanOrEqual(hz(was))
      was = at
    }
    expect(n).toBe(kind.gears.length - 1)
  })
  test('does not go to and fro between two gears', () => {
    const e = new Engine(kind)
    const at = (v: number) => e.at(v, true, 0).gear
    expect([at(kind.gears[0] + 0.1), at(kind.gears[0] - 0.3), at(kind.gears[0] + 0.1), at(1)]).toEqual([1, 1, 1, 0])
  })
  test('is louder with gas than without, and quiet as it stands', () => {
    const e = new Engine(kind)
    e.at(8, true, 0)
    const [pulled, rolled] = [true, false].map((is) => loud(e.at(8, is, SHIFT_S * 2)))
    expect(pulled).toBeGreaterThan(rolled * 1.4)
    expect(loud(new Engine(kind).at(0, false, 0))).toBeLessThan(rolled)
  })
})

describe('an electric car’s motor', () => {
  const motor = new Motor()
  const at = (v: number, isPulling = true) => motor.turnsAt(v, isPulling)[0]
  test('silent as it stands, and it rises with the speed without a gear', () => {
    expect(at(0).k).toBe(0)
    for (let v = 1; v < 20; v++) expect(at(v + 1).rate).toBeGreaterThan(at(v).rate)
  })
  test('louder under gas than let roll, and quieter at speed than as it moves off', () => {
    expect(at(8).k).toBeGreaterThan(at(8, false).k * 2)
    expect(at(18).k).toBeLessThan(at(4).k)
  })
  test('the same backwards', () => {
    expect(at(-4)).toEqual(at(4))
  })
})
