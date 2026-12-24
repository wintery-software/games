import { describe, expect, test } from 'vitest'
import { acousticsOf, throughDoor } from '@/weat/acoustics'
import { echoOf } from '@/weat/echo'
import { entryOf, isFreeIn, originOf, wayToThing, roomZoneAt } from '@/weat/rooms'
import { SHOP_ROOMS } from '@/weat/rooms/shops'
import { SwingDoor, SwingDoors } from '@/weat/swing'
import { WALK } from '@/weat/walk'

const PLAN = SHOP_ROOMS.guns
const O = originOf(3)
const [RANGE, SHOP] = PLAN.swings!
const DT = 1 / 60
const shut = new Map([['range', 0], ['shop', 0]])

describe('a door that swings', () => {
  /** Someone goes along z at `v`, from `z` to `to`, `x` from the room's corner; how far it was open where they were in it, and what was heard. */
  const goThrough = (door: SwingDoor, z: number, to: number, v: number, x = SHOP.x + 1) => {
    const heard: string[] = []
    let least = Infinity
    const way = Math.sign(to - z)
    for (; (to - z) * way > 0; z += v * DT * way) {
      const what = door.step(DT, [{ x, z }])
      if (what) heard.push(what)
      if (Math.abs(z - SHOP.z - 0.5) < 0.2) least = Math.min(least, Math.abs(door.at))
    }
    for (let t = 0; t < 4; t += DT) {
      const what = door.step(DT, [{ x, z }])
      if (what) heard.push(what)
    }
    return { least, heard, at: door.at }
  }
  test('is pushed open by who walks or runs against it, from either side, and shuts by itself behind them', () => {
    for (const [z, to] of [[34, 28], [28, 34]])
      for (const v of [WALK.v, WALK.v * WALK.runTimes]) {
        const { least, heard, at } = goThrough(new SwingDoor(SHOP), z, to, v)
        expect(least).toBeGreaterThan(0.15)
        expect(heard).toEqual(['opens', 'shuts'])
        expect(at).toBe(0)
      }
  })
  test('opens away from who pushes it', () => {
    const [north, south] = [new SwingDoor(SHOP), new SwingDoor(SHOP)]
    for (let i = 0; i < 30; i++) north.step(DT, [{ x: SHOP.x + 1, z: SHOP.z + 0.9 }]), south.step(DT, [{ x: SHOP.x + 1, z: SHOP.z + 0.1 }])
    expect(north.at).toBeLessThan(0)
    expect(south.at).toBeGreaterThan(0)
  })
  test('stays open while someone stands in it, and shut for who is only near', () => {
    const door = new SwingDoor(SHOP)
    for (let i = 0; i < 300; i++) door.step(DT, [{ x: SHOP.x + 1, z: SHOP.z + 0.5 }])
    expect(Math.abs(door.at)).toBeGreaterThan(0.2)
    const other = new SwingDoor(SHOP)
    for (let i = 0; i < 300; i++) other.step(DT, [{ x: SHOP.x + 1, z: SHOP.z + 2 }, { x: SHOP.x - 1, z: SHOP.z + 0.5 }])
    expect(other.at).toBe(0)
  })
  test('its leaves never jump', () => {
    const door = new SwingDoor(SHOP)
    let was = 0
    for (let z = 34; z > 28; z -= WALK.v * WALK.runTimes * DT) door.step(DT, [{ x: SHOP.x + 1.3, z }]), expect(Math.abs(door.at - was)).toBeLessThan(0.13), (was = door.at)
  })
})

describe('the small room between the shop and the range', () => {
  test('is the only way from one to the other, through both doors', () => {
    const reach = (without: typeof PLAN.swings) => {
      const seen = new Set(['28,33'])
      for (const c of seen) {
        const [x, z] = c.split(',').map(Number)
        for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const [nx, nz] = [x + dx, z + dz]
          if (isFreeIn(PLAN, nx, nz) && !without!.some((s) => nx >= s.x && nx < s.x + s.w && nz >= s.z && nz < s.z + s.d)) seen.add(`${nx},${nz}`)
        }
      }
      return seen
    }
    expect(reach([]).has('10,25')).toBe(true)
    for (const s of PLAN.swings!) expect(reach([s]).has('10,25')).toBe(false)
    expect(wayToThing(PLAN, 3, entryOf(PLAN, 3), PLAN.fixtures.find((f) => f.id === 'lanes-1')!)).not.toBeNull()
  })
  test('has no straight way through both, and one walking it shuts one behind them before the other opens', () => {
    expect(SHOP.x + SHOP.w).toBeLessThanOrEqual(RANGE.x)
    const doors = new SwingDoors(PLAN, 3)
    let both = 0
    let z = 33
    let x = 26
    for (let t = 0; t < 8; t += DT) {
      if (z > 29.5) z -= WALK.v * DT
      else if (x < 28) x += WALK.v * DT
      else z -= WALK.v * DT
      doors.step(DT, [{ x: O.x + x, z: O.z + z }])
      both = Math.max(both, Math.min(...doors.doors.map((d) => Math.abs(d.at))))
    }
    expect(z).toBeLessThan(25)
    expect(both).toBeLessThan(0.35)
  })
  test('each place is in its zone', () => {
    const at = (x: number, z: number) => roomZoneAt(PLAN, 3, { x: O.x + x, z: O.z + z })
    expect([at(10, 25), at(10, 5), at(27, 29.5), at(10, 32), at(5, 29.5), at(28.5, 33)]).toEqual(['range', 'range', 'lock', 'shop', 'shop', 'shop'])
  })
})

describe('what is heard through the doors', () => {
  const heard = (from: 'shop' | 'lock' | 'range', to: 'shop' | 'lock' | 'range', open: [number, number]) => acousticsOf(PLAN, from, new Map([['range', open[0]], ['shop', open[1]]])).get(to)!
  test('is quieter and duller with each that is shut, and the same both ways', () => {
    const all = ([[0, 0], [0, 1], [1, 1]] as [number, number][]).map((open) => heard('shop', 'range', open))
    for (let i = 1; i < all.length; i++) expect(all[i].gain).toBeGreaterThan(all[i - 1].gain * 2), expect(all[i].hz).toBeGreaterThan(all[i - 1].hz * 1.3)
    expect(all[0].gain).toBeLessThan(0.12)
    expect(all[2].gain).toBeGreaterThan(0.75)
    for (const open of [[0, 0], [0.4, 1], [1, 0.2]] as [number, number][]) expect(heard('range', 'shop', open).gain).toBeCloseTo(heard('shop', 'range', open).gain)
    expect(heard('range', 'range', [0, 0]).gain).toBe(1)
    expect(acousticsOf(PLAN, 'lock', shut).get('range')!.gain).toBeGreaterThan(all[0].gain)
  })
  test('changes evenly as one opens', () => {
    let was = throughDoor(0)
    for (let k = 0.02; k <= 1; k += 0.02) {
      const now = throughDoor(k)
      expect(now.gain).toBeGreaterThan(was.gain)
      expect(now.gain / was.gain).toBeLessThan(1.15)
      was = now
    }
  })
})

describe('the echo of the range', () => {
  const RATE = 16000
  let seed = 7
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
  const [left, right] = echoOf({ w: 30, d: 27, h: 3.2 }, RATE, rnd)
  const loud = (a: Float32Array, from: number, to: number) => Math.sqrt(a.slice(from * RATE, to * RATE).reduce((s, v) => s + v * v, 0) / ((to - from) * RATE))
  test('comes after the shot, dies away evenly, and is over within its time', () => {
    expect(loud(left, 0, 0.004)).toBeLessThan(loud(left, 0.006, 0.05) / 5)
    const steps = [0.05, 0.2, 0.4, 0.7, 1, 1.3].map((t) => 20 * Math.log10(loud(left, t, t + 0.1)))
    for (let i = 1; i < steps.length; i++) expect(steps[i]).toBeLessThan(steps[i - 1]), expect(steps[i - 1] - steps[i]).toBeLessThan(30)
    expect(steps[0] - steps[4]).toBeGreaterThan(30)
    expect(Math.abs(left.at(-1)!)).toBeLessThan(1e-4)
  })
  test('is another to each ear', () => {
    expect(left.some((v, i) => Math.abs(v - right[i]) > 1e-6)).toBe(true)
    expect(loud(left, 0, 1) / loud(right, 0, 1)).toBeGreaterThan(0.7)
    expect(loud(left, 0, 1) / loud(right, 0, 1)).toBeLessThan(1.4)
  })
})
