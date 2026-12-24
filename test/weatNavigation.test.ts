import { describe, expect, it } from 'vitest'

import { existsSync } from 'node:fs'
import { type Driving, type Leading, Navigation, soonAt, type Word } from '@/weat/navigation'
import { Roads } from '@/weat/roads'
import ROADS from '@/weat/roads.json'
import CUTS from '@/weat/voice.json'
import { cutsOf } from '@/weat/voice'
import { BLOCK, FLOOR, ground } from './weatStreets'
import { isHere } from './weatWholeLand'

const GRID = ground()
/** A drive, a tenth of a second at a time: along the way they are led, unless `steer` says otherwise. */
function drive(mark: { x: number; z: number } | null, v = 12) {
  const shown: (Leading | null)[] = []
  const said: Word[][] = []
  const n = new Navigation({ shown: (s) => shown.push(s), say: (w) => said.push(w) }, new Roads(BLOCK), { planning: 1000, going: 1000 })
  const car: Driving = { x: 150, z: 102, y: FLOOR, facing: Math.PI / 2, v }
  const is = { now: 0, mark, isAtWheel: true }
  const turn = () => n.turn((is.now += 100), 0.1, is.isAtWheel ? car : null, is.mark, { grid: GRID, wrecks: () => [] })
  const go = (s: number, steer: (car: Driving) => void = follow) => {
    for (let i = 0; i < s * 10; i++) steer(car), turn()
  }
  /** On, to a place a little ahead on the way. */
  const follow = () => {
    const line = n.line
    if (!line) return
    const to = line.find((p) => Math.hypot(p.x - car.x, p.z - car.z) > 3) ?? line[line.length - 1]
    const l = Math.hypot(to.x - car.x, to.z - car.z)
    if (l < 0.1) return
    car.facing = Math.atan2(to.x - car.x, to.z - car.z)
    const step = Math.min(l, v * 0.1)
    car.x += ((to.x - car.x) / l) * step
    car.z += ((to.z - car.z) / l) * step
  }
  return { n, car, is, turn, go, shown, said }
}
const stand = () => {}

describe('leading a driver', () => {
  it('says that the way is being worked out, for long enough to be read', () => {
    const d = drive({ x: 200, z: 198 })
    d.go(1.4, stand)
    expect(d.shown).toEqual([{ is: 'planning' }])
    d.go(1, stand)
    expect(d.shown[1]).toMatchObject({ is: 'going', turn: 'right', name: 'East Lane' })
    expect(d.said.slice(0, 2)).toEqual([['planning'], ['start']])
  })
  it('tells each turn ahead and at it, in order, and that they are there', () => {
    const d = drive({ x: 200, z: 198 })
    d.go(60)
    const words = d.said.filter((w) => w.length).map((w) => w.map((x) => (typeof x === 'string' ? x : x.onto)).join(' '))
    expect(words).toEqual([
      'planning',
      'start',
      'ahead100 turn-right East Lane',
      'turn-right East Lane',
      'turn-right Second Street',
      'there',
    ])
    expect(d.shown.filter((s) => s?.is === 'arrive')).toHaveLength(1)
    // It is told for a while, and then no more.
    expect(d.shown[d.shown.length - 1]).toBeNull()
    expect(d.n.line).toBeNull()
  })
  it('is at its end once the world has taken the mark away', () => {
    const d = drive({ x: 200, z: 198 })
    d.go(26)
    while (d.n.line && Math.hypot(d.car.x - 200, d.car.z - 198) > 20) d.go(0.1)
    d.is.mark = null
    d.go(0.1)
    expect(d.shown[d.shown.length - 1]).toEqual({ is: 'arrive' })
    d.go(6)
    expect(d.shown[d.shown.length - 1]).toBeNull()
  })
  it('finds another way once they have left it', () => {
    const d = drive({ x: 200, z: 198 })
    d.go(3)
    // Past the turn, and on.
    d.go(16, (car) => (car.x += 1.2))
    expect(d.shown.filter((s) => s?.is === 'planning').length).toBeGreaterThan(1)
  })
  it('leads another way once they turn back before what is in the way', () => {
    const d = drive({ x: 200, z: 198 })
    d.go(2.5)
    while (d.car.x < 270) d.go(0.1)
    const before = d.n.version
    d.go(4, (car) => ((car.facing = -Math.PI / 2), (car.x -= 1.2), (car.z = 98)))
    d.go(2, stand)
    expect(d.n.version).toBeGreaterThan(before)
    expect(d.shown[d.shown.length - 1]).toMatchObject({ name: 'West Lane' })
  })
  it('says a turn once, though they roll back a little after it', () => {
    const d = drive({ x: 200, z: 198 })
    d.go(3)
    while (d.car.z < 120) d.go(0.1)
    const n = d.said.length
    d.go(1, (car) => (car.z -= 1.4))
    d.go(3)
    expect(d.said).toHaveLength(n)
  })
  it('ends as they get out, or take the mark away', () => {
    for (const end of [{ isAtWheel: false }, { mark: null }]) {
      const d = drive({ x: 200, z: 198 })
      d.go(5)
      Object.assign(d.is, end)
      d.turn()
      expect(d.shown[d.shown.length - 1]).toBeNull()
      expect(d.n.isOnTheWay).toBe(false)
    }
  })
  it('says a turn the sooner the faster they go', () => {
    expect(soonAt(0)).toBeLessThan(soonAt(10))
    expect(soonAt(10)).toBeLessThan(soonAt(25))
  })
})

describe('the voice', () => {
  // (The streets of the city's other parts are not recorded yet: they are left out, see below.)
  it('has a recording of all there is to say, every street with a name in the parts kept with the code among it', () => {
    const turns = ['left', 'right', 'keepLeft', 'keepRight', 'back', 'straight', 'arrive', 'walk'] as const
    const words: Word[] = ['planning', 'start', 'ahead300', 'ahead200', 'ahead100', 'then', 'there', ...turns.map((t) => `turn-${t}` as const)]
    for (const w of words) expect(cutsOf([w]), `${w}`).toHaveLength(1)
    for (const { name, at } of ROADS as { name?: string; at: number[] }[]) if (name && at.every((x, i) => i % 2 || isHere(x, at[i + 1]))) expect(cutsOf([{ onto: name }]), name).toHaveLength(1)
    expect(existsSync('public/assets/voice/navigation.mp3')).toBe(true)
  })
  it('has none over another', () => {
    const cuts = Object.values(CUTS as unknown as Record<string, number[]>).sort((a, b) => a[0] - b[0])
    for (let i = 1; i < cuts.length; i++) expect(cuts[i][0]).toBeGreaterThan(cuts[i - 1][0] + cuts[i - 1][1])
  })
  it('leaves out a street it has none of', () => {
    expect(cutsOf(['turn-left', { onto: 'Nowhere Street' }])).toHaveLength(1)
  })
})
