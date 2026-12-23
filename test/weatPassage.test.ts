import variant from '@jitl/quickjs-ng-wasmfile-release-sync'
import { beforeAll, describe, expect, test } from 'vitest'
import type { Door } from '@/weat/doors'
import { World } from '@/weat/game'
import { GUARDS_MOST, GUARD_AGAIN_S } from '@/weat/indoors'
import { comeIntoRoom, comeOut, goIn, leaveRoom, type Gate, type GateKind, type Passage } from '@/weat/passage'
import { entryOf } from '@/weat/rooms'
import { PLACES, planOf } from '@/weat/rooms/all'
import { Sandbox } from '@/weat/sandbox'
import { Through } from '@/weat/through'
import { through, VILLAGE } from './weatVillage'

let sandbox: Sandbox
beforeAll(async () => {
  sandbox = await Sandbox.make(variant)
})

const gate = (kind: GateKind): Gate => ({ x: 10, z: 20, nx: 0, nz: 1, kind })
const all = (kind: GateKind): Passage[] => [
  goIn(gate(kind), { x: 11, z: 22 }),
  goIn(gate(kind), { x: 10, z: 20.3 }),
  comeOut(gate(kind), { x: 10, z: 21.7 }),
  leaveRoom(gate(kind), { x: 10.4, z: 18.8 }),
  comeIntoRoom(gate(kind), { x: 10, z: 19 }),
]
const step = 1 / 60

describe.each(['pull', 'shutter'] as const)('through a way in (%s)', (kind) => {
  test('takes about a second', () => {
    for (const p of all(kind)) expect(p.s, p.way).toBeLessThanOrEqual(1.3)
    for (const p of all(kind)) expect(p.s, p.way).toBeGreaterThanOrEqual(0.5)
  })
  test('goes from where they stand to its other side in one go, never at a jump', () => {
    for (const p of all(kind)) {
      expect(p.at(0)).toMatchObject({ x: expect.closeTo(p.from.x), z: expect.closeTo(p.from.z) })
      expect(p.at(p.s)).toMatchObject({ x: expect.closeTo(p.to.x), z: expect.closeTo(p.to.z) })
      let [was, v] = [p.at(0), p.isRest ? NaN : 0]
      for (let t = step; t < p.s; t += step) {
        const at = p.at(t)
        const now = Math.hypot(at.x - was.x, at.z - was.z) / step
        if (!Number.isNaN(v)) expect(Math.abs(now - v), `${p.way} at ${t}`).toBeLessThan(0.8)
        ;[was, v] = [at, now]
      }
    }
  })
  test('it is open as they are in it, and shut before and after', () => {
    for (const p of all(kind)) {
      expect(p.open(0)).toBe(0)
      for (let t = 0; t < p.s; t += step) if (Math.abs(p.at(t).z - p.gate.z) < 0.05) expect(p.open(t), `${p.way} at ${t}`).toBeGreaterThan(p.way === 'arrive' ? 0 : 0.45)
      for (let t = 0; t < 4; t += step) if (p.isOver(t)) expect(p.open(t)).toBe(0)
      expect(p.isOver(2.2)).toBe(true)
    }
  })
})

test('down to a door at the foot of its steps, and up from it again; each of its sounds is heard once', () => {
  for (const [passage, first, last] of [[goIn(gate('shutter'), { x: 10, z: 22 }), 12, 10], [comeOut(gate('shutter'), { x: 10, z: 21.7 }), 10, 12]] as const) {
    const g = new Through(passage, 0, 12, 10)
    expect(g.at.y).toBeCloseTo(first)
    const heard: unknown[] = []
    let was: number = first
    for (; !g.isOver; ) {
      heard.push(g.step(step))
      expect(Math.abs(g.at.y - was)).toBeLessThan(0.15)
      was = g.at.y
    }
    expect(was).toBeCloseTo(last)
    expect(heard.filter(Boolean)).toEqual(['shutter-up', 'shutter-down'])
  }
})

const [X, Z] = [47.5, 47.5]
const HOME = PLACES.find((p) => planOf(p.id).isPrivate)!.id
const door = (over: Partial<Door> = {}): Door => ({ place: HOME, x: X, z: Z - 2, y: -1, nx: 0, nz: 1, w: 2, kind: 'pull', ...over })
function make(doors = [door()]) {
  const w = new World(sandbox, VILLAGE, undefined, () => 0.5, () => 0, undefined, { isBuildable: false, hasZombies: true })
  w.indoors.doors = doors
  w.join('a', 'a')
  const p = w.players.get('a')!
  Object.assign(p, { x: X, z: Z - 1.5, y: w.grid.floorUnder(X, Z - 1.5, 40), flat: HOME })
  return { w, p }
}
const bomb = (w: World, p: { x: number; y: number; z: number }) => w.blast(p.x, p.y, p.z + 0.5, 3, null, { what: 'bomb', by: null })
const on = (w: World, s: number) => {
  for (let i = 0; i < Math.round(s / 0.05); i++) w.tick(0.05)
}
const toExit = (p: ReturnType<typeof make>['p']) => {
  const { x, y, z } = entryOf(planOf(HOME), p.inside!.slot)
  Object.assign(p, { x, y, z })
}

describe('while on their way through', () => {
  test('nothing harms them, from the moment they ask; nor do they do anything', () => {
    const { w, p } = make()
    w.hear('a', { t: 'enter' })
    expect(p.passing).toMatchObject({ way: 'in', isGuarded: true })
    const { health, x, z } = p
    bomb(w, p)
    w.hear('a', { t: 'swing', facing: 0 })
    w.hear('a', { t: 'me', x: x + 0.3, y: p.y, z, facing: 0, isMoving: true })
    w.tick(0.05)
    expect(p).toMatchObject({ health, x, z, swungAt: -99 })
    through(w, p)
    expect(p.inside?.place).toBe(HOME)
  })
  test('everyone near is told which door it is, and who', () => {
    const { w } = make([door({ x: X + 9 }), door()])
    w.drain()
    w.hear('a', { t: 'enter' })
    w.tick(0.05)
    expect(JSON.stringify(w.drain())).toContain('"t":"passes","id":"a","way":"in","door":1')
  })
  test('they are harmed again as soon as they are through', () => {
    const { w, p } = make()
    w.hear('a', { t: 'enter' })
    through(w, p)
    toExit(p)
    w.hear('a', { t: 'leave' })
    through(w, p)
    expect(p).toMatchObject({ inside: null, passing: { way: 'away' } })
    w.hear('a', { t: 'here' })
    expect(p.passing?.way).toBe('out')
    const { health } = p
    bomb(w, p)
    w.tick(0.05)
    expect(p.health).toBe(health)
    on(w, 1.3)
    expect(p.passing).toBeNull()
    bomb(w, p)
    w.tick(0.05)
    expect(p.health).toBeLessThan(health)
  })
  test('one whose page says nothing more is through by itself, and can be harmed', () => {
    const { w, p } = make()
    w.hear('a', { t: 'enter' })
    on(w, 4)
    expect(p).toMatchObject({ passing: null, inside: { place: HOME } })
    toExit(p)
    w.hear('a', { t: 'leave' })
    on(w, 15)
    expect(p).toMatchObject({ passing: null, inside: null, rideUntil: 0 })
  })
  test('said over and over, that they are out changes nothing', () => {
    const { w, p } = make()
    w.hear('a', { t: 'enter' })
    through(w, p)
    toExit(p)
    w.hear('a', { t: 'leave' })
    through(w, p)
    w.hear('a', { t: 'here' })
    const until = p.passing!.until
    on(w, 0.3)
    w.hear('a', { t: 'here' })
    expect(p.passing!.until).toBe(until)
    on(w, 1.2)
    w.hear('a', { t: 'here' })
    expect(p.passing).toBeNull()
  })
  test('back and forth through a door, one is soon harmed as anywhere', () => {
    const { w, p } = make()
    const guards: boolean[] = []
    for (let i = 0; i < 3; i++) {
      Object.assign(p, { x: X, z: Z - 1.5, y: w.grid.floorUnder(X, Z - 1.5, 40) })
      w.hear('a', { t: 'enter' })
      guards.push(p.passing!.isGuarded)
      through(w, p)
      toExit(p)
      w.hear('a', { t: 'leave' })
      guards.push(p.passing!.isGuarded)
      through(w, p)
      w.hear('a', { t: 'here' })
      on(w, 1.3)
    }
    expect(guards.slice(0, GUARDS_MOST)).toEqual(Array(GUARDS_MOST).fill(true))
    expect(guards.filter((g) => !g).length).toBeGreaterThanOrEqual(2)
    on(w, GUARD_AGAIN_S * GUARDS_MOST)
    w.hear('a', { t: 'enter' })
    expect(p.passing!.isGuarded).toBe(true)
  })
})

test('each of a building’s ways in leads home, and out by it again', () => {
  const doors = [door(), door({ x: X - 6, kind: 'shutter' }), door({ x: X + 6, z: Z + 2 })]
  const { w, p } = make(doors)
  for (const [i, d] of doors.entries()) {
    Object.assign(p, { x: d.x, z: d.z + 0.5, y: w.grid.floorUnder(d.x, d.z + 0.5, 40) })
    w.hear('a', { t: 'enter' })
    expect(p.passing?.door).toBe(i)
    through(w, p)
    expect(p.inside).toMatchObject({ place: HOME, door: i })
    toExit(p)
    w.hear('a', { t: 'leave' })
    through(w, p)
    expect(Math.hypot(p.x - d.x, p.z - d.z)).toBeLessThan(3)
    w.hear('a', { t: 'here' })
    expect(p.passing).toMatchObject({ way: 'out', door: i })
    on(w, 1.3)
  }
})
