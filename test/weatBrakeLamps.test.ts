// A car's brake lamps (brakeLamps.ts): lit as it slows by its brakes, however its speed is told, and never as it only rolls on.

import { expect, test } from 'vitest'

import { BrakeLamps } from '@/weat/brakeLamps'
import type { Driver } from '@/weat/carHarm'

const DT = 1 / 60
/** One that goes at `v`, then slows by `by` (m/s²) for `s`; `everyS`: its speed is told only so often. Whether they were lit, at each picture. */
const slowed = (v: number, by: number, s: number, { driver = 'player', everyS = 0, lamps = new BrakeLamps() }: { driver?: Driver; everyS?: number; lamps?: BrakeLamps } = {}) => {
  for (let i = 0; i < 60; i++) lamps.turn(v, driver, DT)
  const lit: boolean[] = []
  let told = v
  for (let t = 0, next = 0; t < s; t += DT) {
    if (t >= next) (told = Math.max(0, v - by * t)), (next += everyS)
    lamps.turn(told, driver, DT)
    lit.push(lamps.isLit)
  }
  return lit
}
const changes = (lit: boolean[]) => lit.filter((is, i) => i && is !== lit[i - 1]).length

test('braked, they are lit at once and stay lit, standing too', () => {
  const lit = slowed(12, 11, 3)
  expect(lit.indexOf(true) * DT).toBeLessThan(0.15)
  expect(changes(lit)).toBe(1)
  expect(lit.at(-1)).toBe(true)
})
test('the same where the server tells of it ten times a second, never flickering', () => {
  for (const by of [4.5, 6, 8.5]) {
    const lit = slowed(13, by, 13 / by + 1, { driver: 'in', everyS: 0.1 })
    expect(changes(lit)).toBe(1)
    expect(lit.at(-1)).toBe(true)
  }
})
test('let roll, they stay dark: the player’s own, and the city’s', () => {
  expect(slowed(12, 1.4, 5)).not.toContain(true)
  expect(slowed(12, 1.4, 10)).not.toContain(true)
  expect(slowed(12, 2.6, 4, { everyS: 0.1 })).not.toContain(true)
})
test('let go of, the brake no longer lights them, nor once it goes on', () => {
  const lamps = new BrakeLamps()
  expect(slowed(14, 11, 0.5, { lamps }).at(-1)).toBe(true)
  for (let i = 0, v = 8.5; i < 40; i++) lamps.turn((v -= 1.4 * DT), 'player', DT)
  expect(lamps.isLit).toBe(false)
  slowed(8, 11, 2, { lamps })
  expect(lamps.isLit).toBe(true)
  for (let i = 1; i < 30; i++) lamps.turn(i * 0.08, 'player', DT)
  expect(lamps.isLit).toBe(false)
})
test('the city’s drivers stand on their brakes; with no one alive at the wheel nothing is lit', () => {
  const lamps = new BrakeLamps()
  lamps.turn(0, 'in', DT)
  expect(lamps.isLit).toBe(true)
  lamps.turn(0, 'dead', DT)
  expect(lamps.isLit).toBe(false)
  expect(slowed(12, 11, 1, { driver: 'dead' })).not.toContain(true)
})
