// The wheels of a car that goes (carWheels.ts): they turn as it goes over the ground, and those before as it is steered.

import { expect, test } from 'vitest'

import { unharmed } from '@/weat/carHarm'
import { carParts, harmedParts } from '@/weat/carModel'
import { RollingWheels, type Wheels } from '@/weat/carWheels'
import { AXLE, BODIES, TAXIS } from '@/weat/cars'

const LOOKS = [...Array.from({ length: BODIES }, (_, i) => i), ...TAXIS]
/** Where the corner of a wheel that is farthest forward from its axle has gone: how far round (rad, its top forward). */
const cornerOf = (w: RollingWheels, wheels: Wheels, which: number) => {
  const { from, to, x, y, z } = wheels.each[which]
  const at = wheels.geometry.attributes.position.array
  let i = from
  for (let n = from; n < to; n++) if (at[n * 3 + 2] > at[i * 3 + 2]) i = n
  const now = w.geometry.attributes.position.array
  const round = (a: ArrayLike<number>) => Math.atan2(a[i * 3 + 2] - z, a[i * 3 + 1] - y)
  return { by: Math.atan2(Math.sin(round(now) - round(at)), Math.cos(round(now) - round(at))), across: now[i * 3] - x }
}

test.each(LOOKS)('look %i has four that roll, each as large as its design has them', (look) => {
  const { wheels } = carParts(look)
  expect(wheels.each.length).toBe(4)
  for (const w of wheels.each) expect(w.y).toBe(w.r)
  expect(wheels.each.at(-1)!.to).toBe(wheels.geometry.attributes.position.count)
})
test('they turn by the ground gone over, back in reverse, and stand as it stands', () => {
  const { wheels } = carParts(0)
  const { r } = wheels.each[0]
  const w = new RollingWheels(wheels)
  for (let i = 0; i < 10; i++) w.roll(0.02, 0)
  for (let i = 0; i < 4; i++) expect(cornerOf(w, wheels, i).by).toBeCloseTo(0.2 / r, 2)
  for (let i = 0; i < 50; i++) w.roll(0, 0)
  expect(cornerOf(w, wheels, 0).by).toBeCloseTo(0.2 / r, 2)
  for (let i = 0; i < 15; i++) w.roll(-0.02, 0)
  expect(cornerOf(w, wheels, 0).by).toBeCloseTo(-0.1 / r, 2)
  // (Put somewhere else, it did not roll there.)
  w.roll(60, 0)
  expect(cornerOf(w, wheels, 0).by).toBeCloseTo(-0.1 / r, 2)
})
test('never so far between two pictures that they seem to go backwards', () => {
  for (const look of LOOKS) {
    const { wheels } = carParts(look)
    const w = new RollingWheels(wheels)
    w.roll(0.4, 0)
    expect(w.rolled).toBeGreaterThan(0)
    expect(w.rolled).toBeLessThan(Math.PI / wheels.many)
  }
})
test('those before turn as its way does, or as they are held; those behind never', () => {
  const { wheels } = carParts(3)
  const w = new RollingWheels(wheels)
  // (Round a ring of 14 m to its left; then the same way backwards.)
  for (let i = 0; i < 60; i++) w.roll(0.15, 0.15 / 14)
  expect(w.steer).toBeCloseTo(Math.atan((AXLE * 2) / 14), 2)
  for (let i = 0; i < 60; i++) w.roll(-0.15, -0.15 / 14)
  expect(w.steer).toBeCloseTo(Math.atan((AXLE * 2) / 14), 2)
  for (const [i, { isFront, x }] of wheels.each.entries()) {
    // None goes into the car.
    const { from, to } = wheels.each[i]
    const [at, was] = [w.geometry.attributes.position.array, wheels.geometry.attributes.position.array]
    let isMoved = false
    for (let n = from; n < to; n++) {
      if (Math.abs(was[n * 3] - x) < 1e-6) expect(Math.sign(x) * (at[n * 3] - x)).toBeGreaterThan(-1e-5)
      if (Math.abs(at[n * 3] - was[n * 3]) > 0.01) isMoved = true
    }
    expect(isMoved).toBe(isFront)
  }
  w.roll(0, 0, -0.2)
  expect(w.steer).toBe(-0.2)
})
test('one without air stays as it is, a wreck has none that roll, and what is harmed goes on from where it was', () => {
  expect(harmedParts(0, 1, { ...unharmed(), flat: 1 }).wheels.each.length).toBe(3)
  expect(harmedParts(0, 1, { ...unharmed(), isWreck: true, driver: 'out' }).wheels.each.length).toBe(0)
  const w = new RollingWheels(carParts(0).wheels)
  w.roll(0.1, 0)
  expect(new RollingWheels(harmedParts(0, 1, { ...unharmed(), flat: 1 }).wheels, w).rolled).toBe(w.rolled)
})
