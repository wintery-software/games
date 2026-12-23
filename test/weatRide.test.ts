import { describe, expect, test } from 'vitest'
import { HOME_FLOORS, homeFloorOf, Ride } from '@/weat/ride'

const DT = 1 / 60
/** A ride whose other end is there after `readyS`: how long it takes, the floors it shows, and what is heard. */
function ride(isUp: boolean, floor: number, readyS: number, dt = DT) {
  const heard: string[] = []
  const r = new Ride(isUp, floor, (name) => heard.push(name))
  const shown = [r.shown]
  let s = 0
  let openS = 0
  let jump = 0
  for (; !r.isOver && s < 60; s += dt) {
    const was = r.gone
    const wasV = r.v
    r.step(dt, s >= readyS)
    jump = Math.max(jump, Math.abs(r.v - wasV))
    if (r.shown !== shown.at(-1)) shown.push(r.shown)
    if (r.v > 0) expect(r.doors).toBe(0)
    expect(r.gone).toBeGreaterThanOrEqual(was)
    if (!openS && r.doors > 0 && s > 1.5) openS = s
  }
  return { r, s, openS, shown, heard, jump }
}

describe('a ride in a lift', () => {
  test('it takes 2.5 s at the least, and little more when what is there is ready', () => {
    for (const isUp of [true, false])
      for (const floor of HOME_FLOORS) {
        const { s, r } = ride(isUp, floor, 0)
        expect(s).toBeGreaterThan(2.5)
        expect(s).toBeLessThan(4.2)
        expect(r.gone).toBe(floor - 1)
      }
  })
  test('it shows each floor once, and stops at the one it goes to', () => {
    expect(ride(true, 4, 0).shown).toEqual([1, 2, 3, 4])
    expect(ride(false, 5, 0).shown).toEqual([5, 4, 3, 2, 1])
    expect(ride(true, 3, 7).shown).toEqual([1, 2, 3])
  })
  test('it goes on until what is there is ready, then stops at a floor and opens', () => {
    for (const readyS of [2, 3.1, 5, 8.35]) {
      const { r, s, openS } = ride(true, 3, readyS)
      expect(openS).toBeGreaterThan(readyS)
      expect(s - readyS).toBeLessThan(2.6)
      expect(r.gone).toBe(Math.round(r.gone))
    }
  })
  test('it sets off and stops gently, at a slow frame rate too', () => {
    for (const dt of [1 / 144, 1 / 60, 1 / 20]) expect(ride(true, 5, 3, dt).jump).toBeLessThan(dt * 14 + 0.15)
  })
  test('its doors, its stop, and its doors again are heard, each once', () => {
    expect(ride(true, 5, 4).heard).toEqual(['lift-shut', 'lift-ding', 'lift-open'])
  })
  test("a player's home is always on the same floor", () => {
    expect(homeFloorOf('a')).toBe(homeFloorOf('a'))
    expect(HOME_FLOORS).toContain(homeFloorOf('b'))
  })
})
