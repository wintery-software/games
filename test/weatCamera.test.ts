import { describe, expect, it } from 'vitest'

import { keptAside } from '../src/weat/aside'
import { CORDON_SIDES, placeBy } from '../src/weat/cordon'
import { VIEW_ENDS } from '../src/weat/economy'
import { fieldOf } from '../src/weat/economyFields'
import { Fingers } from '../src/weat/fingers'
import { turned } from '../src/weat/geo'
import { NORTH_TURN, NORTH_UP } from '../src/weat/map'
import { entryOf, FLOOR_Y, originOf } from '../src/weat/rooms'
import { lookInto, middleFor, sizeOfRoom } from '../src/weat/roomView'
import { ROOMS } from '../src/weat/rooms/all'
import { Turning } from '../src/weat/turning'
import { seenFrom, shownIn } from '../src/weat/zoom'

const DEG = Math.PI / 180
const run = (t: Turning, s: number, keys = 0) => {
  for (let i = 0; i < s * 60; i++) t.step(1 / 60, keys)
}

describe('the camera turning', () => {
  it('turns as long as a key is held, and stays where it is let go', () => {
    const t = new Turning()
    run(t, 0.5, 1)
    run(t, 0.5)
    const at = t.at
    expect(at).toBeGreaterThan(40 * DEG)
    run(t, 1)
    expect(t.at).toBe(at)
  })
  it('goes as far as it is dragged', () => {
    const t = new Turning()
    t.by(1)
    run(t, 1)
    t.letGo()
    run(t, 1)
    expect(t.at).toBeCloseTo(1, 3)
  })
  it('settles on a quarter turn it is let go near, but not on the one it has just left', () => {
    const t = new Turning()
    t.by(88 * DEG)
    t.letGo()
    run(t, 1)
    expect(t.at).toBeCloseTo(90 * DEG, 6)
    t.by(2 * DEG)
    t.letGo()
    run(t, 1)
    expect(t.at).toBeCloseTo(92 * DEG, 6)
  })
  it('faces a way the short way round, with no jump', () => {
    const t = new Turning()
    t.by(350 * DEG)
    t.letGo()
    run(t, 1)
    t.face(0)
    let most = 0
    for (let i = 0; i < 90; i++) {
      const was = t.at
      t.step(1 / 60, 0)
      most = Math.max(most, Math.abs(t.at - was))
    }
    expect(t.at).toBeCloseTo(360 * DEG, 6)
    expect(most).toBeLessThan(2 * DEG)
  })
  it('begins at the way it is given, and stays there', () => {
    const t = new Turning(NORTH_TURN)
    run(t, 1)
    expect(t.at).toBe(NORTH_TURN)
  })
  it('has the north up, facing it', () => {
    const [x, z] = turned(0, -1)
    expect(-Math.sin(NORTH_UP)).toBeCloseTo(x, 9)
    expect(-Math.cos(NORTH_UP)).toBeCloseTo(z, 9)
  })
})

describe('two fingers', () => {
  /** Two fingers `far` apart, lying `way` round (rad), about (x, y). */
  const at = (far: number, way: number, x = 200, y = 400) => [-1, 1].map((k) => ({ x: x + (k * far * Math.cos(way)) / 2, y: y + (k * far * Math.sin(way)) / 2 })) as [{ x: number; y: number }, { x: number; y: number }]
  const go = (path: (k: number) => ReturnType<typeof at>) => {
    const f = new Fingers(...path(0))
    const sum = { zoom: 1, turn: 0, x: 0, y: 0 }
    for (let i = 1; i <= 40; i++) {
      const did = f.move(...path(i / 40))
      sum.zoom *= did.zoom
      sum.turn += did.turn
      sum.x += did.x
      sum.y += did.y
    }
    return sum
  }
  it('zoom, and do nothing else, though they go round a little', () => {
    const did = go((k) => at(120 + 120 * k, 0.1 * k, 200 + 8 * k))
    expect(did.zoom).toBeGreaterThan(1.7)
    expect(did).toMatchObject({ turn: 0, x: 0, y: 0 })
  })
  it('turn, and do nothing else, though they come a little apart', () => {
    const did = go((k) => at(200 + 12 * k, 1.2 * k))
    expect(did.turn).toBeGreaterThan(1)
    expect(did).toMatchObject({ zoom: 1, x: 0, y: 0 })
  })
  it('move, and do nothing else', () => {
    const did = go((k) => at(160 + 5 * k, 0.05 * k, 200 + 90 * k, 400 - 60 * k))
    expect(did.x).toBeGreaterThan(70)
    expect(did.y).toBeLessThan(-45)
    expect(did).toMatchObject({ zoom: 1, turn: 0 })
  })
  it('turn the short way over the half turn', () => {
    expect(go((k) => at(200, Math.PI - 0.5 + k)).turn).toBeCloseTo(1, 0)
  })
})

describe('the camera moved aside', () => {
  it('goes no farther than the wall round the land', () => {
    expect(keptAside({ x: 5, z: -7 }, { x: 500, z: 500 }, null)).toEqual({ x: 5, z: -7 })
    for (const side of CORDON_SIDES) {
      const from = placeBy(side, side.l / 2, 10)
      const [out, back] = [placeBy(side, side.l / 2, -40), placeBy(side, side.l / 2, 30)]
      const by = keptAside({ x: out.x - from.x, z: out.z - from.z }, from, null)
      expect(Math.hypot(by.x, by.z)).toBeCloseTo(10, 6)
      expect(keptAside({ x: back.x - from.x, z: back.z - from.z }, from, null)).toEqual({ x: back.x - from.x, z: back.z - from.z })
    }
  })
  it.each(Object.entries(ROOMS))('stays by the player in the room %s, and within its walls', (_, plan) => {
    const room = { plan, slot: 3 }
    const at = entryOf(plan, room.slot)
    for (const [x, z] of [[0.05, 0], [-0.05, 0.05], [0, -0.05]]) {
      const by = keptAside({ x, z }, at, room)
      expect(Math.hypot(by.x - x, by.z - z)).toBeLessThan(1e-6)
    }
    for (const [x, z] of [[80, 0], [-80, 0], [0, 80], [0, -80]]) {
      const by = keptAside({ x, z }, at, room)
      expect(Math.abs(by.x)).toBeLessThanOrEqual(plan.w)
      expect(Math.abs(by.z)).toBeLessThanOrEqual(plan.d)
    }
  })
})

describe('a room looked into', () => {
  const RAISED = Math.PI / 6
  const waysAt = (turn: number) => {
    const [sin, cos] = [Math.sin(turn), Math.cos(turn)]
    return { right: { x: cos, y: 0, z: -sin }, up: { x: -sin * Math.sin(RAISED), y: Math.cos(RAISED), z: -cos * Math.sin(RAISED) } }
  }
  const dot = (a: { x: number; y: number; z: number }, b: typeof a) => a.x * b.x + a.y * b.y + a.z * b.z

  it.each(Object.entries(ROOMS))('lies all of it in what is clear of the page, wherever the player is: %s', (_, plan) => {
    const { w, h } = sizeOfRoom(plan, RAISED)
    // (More is clear at the left and the top than at the right and the foot.)
    const free = { left: -w * 0.7, right: w * 0.31, bottom: -h * 0.4, top: h * 0.61 }
    const o = { ...originOf(5), y: FLOOR_Y }
    for (let turn = 0; turn < 6.3; turn += 0.35) {
      const { right, up } = waysAt(turn)
      for (const [x, z] of [[0, 0], [plan.w, 0], [plan.w / 2, plan.d]]) {
        const at = { x: o.x + x, y: o.y + 1, z: o.z + z }
        const eye = { ...lookInto(plan, o, at, right, up, free), y: at.y }
        for (const cx of [0, plan.w]) for (const cz of [0, plan.d]) for (const cy of [0, plan.h]) {
          const p = { x: o.x + cx - eye.x, y: o.y + cy - eye.y, z: o.z + cz - eye.z }
          expect(dot(p, right)).toBeGreaterThan(free.left)
          expect(dot(p, right)).toBeLessThan(free.right)
          expect(dot(p, up)).toBeGreaterThan(free.bottom)
          expect(dot(p, up)).toBeLessThan(free.top)
        }
      }
    }
  })
  it('goes after the player when it is larger, and leaves nothing of the page unused', () => {
    expect(middleFor(50, 0, 100, -10, 10)).toBe(50)
    expect(middleFor(0, 0, 100, -10, 10)).toBe(10)
    expect(middleFor(100, 0, 100, -10, 10)).toBe(90)
    // (The same from either side of just as large.)
    expect(middleFor(3, 0, 20, -4, 16)).toBeCloseTo(middleFor(18, 0, 20.000001, -4, 16.000001))
  })
})

describe('how much of the world is seen', () => {
  it('is so much from the foot of the picture to its head, whatever its size', () => {
    const farthest = seenFrom('view/farthest')
    for (const [w, h] of [[1920, 1080], [2230, 1650], [852, 393]]) expect(shownIn({ w, h }, farthest).high).toBeCloseTo(farthest, 6)
  })
  it('is more on a phone held upright, and at the wheel', () => {
    expect(shownIn({ w: 393, h: 852 }, 15).high).toBeCloseTo((15 * 852) / 393 / 1.5, 6)
    expect(shownIn({ w: 1920, h: 1080 }, 15, true).high).toBeCloseTo(15 / 0.7, 6)
  })
  it('is never set to more from the nearest than from the farthest', () => {
    const [nearest, farthest] = VIEW_ENDS.map(fieldOf)
    expect(nearest.max).toBeLessThanOrEqual(farthest.min)
  })
})
