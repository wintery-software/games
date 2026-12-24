import { afterEach, describe, expect, test } from 'vitest'

import { doorsOf } from '@/weat/doors'
import { chunkOf, cornerOf } from '@/weat/grid'
import { setGunEdits } from '@/weat/gunEdits'
import { affixAt } from '@/weat/affixes'
import { GEAR, type GearKind } from '@/weat/gear'
import { GUNS, mostOf } from '@/weat/guns'
import { QUALITIES, type Quality } from '@/weat/quality'
import { PLACES } from '@/weat/rooms/all'
import { GROUND, LANE, MARKS } from '@/weat/preview/ground'
import { farOf, type Fit, fitFor, fitted, MELEE_KINDS, numbersOf, type Of, partsFor, PLAIN } from '@/weat/preview/held'
import { type Tally, ArmTrial, NO_TALLY, type Trial } from '@/weat/preview/armTrial'
import { ALONG } from '@/weat/preview/local'
import { measured, perShotAt } from '@/weat/preview/measure'

const seeded = (seed = 3) => () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32
const scoped = (q: Quality): Fit => ({ q: 0, affixes: [affixAt('scope', q)] })
const TRIAL: Trial = { kind: 'pistol', fit: PLAIN, target: 'humanoid', far: 5, many: 1, isComing: false }
function make(trial: Partial<Trial> = {}) {
  let tally: Tally = NO_TALLY
  const trying = new ArmTrial((t) => (tally = t), seeded())
  trying.set({ ...TRIAL, ...trial })
  const { local } = trying
  const run = (s: number) => {
    for (let i = 0; i < Math.round(s * 10); i++) local.turn(0.1)
  }
  run(0.1)
  return { trying, local, run, fire: () => (local.hear({ t: 'shoot', facing: ALONG }), run(1)), tally: () => tally, robots: () => [...local.world.horde.all.values()] }
}
afterEach(() => setGunEdits({}))

test('who fires has all that is chosen before one is in the world, so that the picture does not wait for it', () => {
  const { world, me } = make().local
  expect(world.ownOf(me)).toMatchObject({ gender: expect.any(String), look: expect.any(Object) })
})

test('the lane has no door of the real land by it', () => {
  for (const d of doorsOf(GROUND, PLACES)) expect(d.x > LANE.x - 40 && d.x < LANE.x + LANE.long + 40 && Math.abs(d.z - LANE.z) < 30, d.place).toBe(false)
})

test('how far it is is painted on the lane every ten metres up to a hundred, and every fifty from there on', () => {
  expect(MARKS).toEqual([10, 20, 30, 40, 50, 60, 70, 80, 90, 100, 150, 200, 250, 300, 350, 400, 450, 500, 550, 600, 650, 700, 750, 800, 850, 900])
  const squares = Array.from({ length: LANE.long + 1 }, (_, x) => [-16, 0].map((dz) => chunkOf(LANE.x + x, LANE.z + dz))).flat()
  const lines = [...new Set(squares)].flatMap((c) => GROUND.linesOf(c).map((l) => ({ ...l, x: cornerOf(c)[0] + (l.x0 + l.x1) / 2 - LANE.x, z: cornerOf(c)[1] + (l.z0 + l.z1) / 2 - LANE.z })))
  // Lines across it at them, and each number between its line and the one before, on the near side.
  expect([...new Set(lines.filter((l) => l.x0 === l.x1).map((l) => l.x))].sort((a, b) => a - b)).toEqual([0, ...MARKS])
  const digits = lines.filter((l) => l.x0 !== l.x1)
  for (const { x, z } of digits) expect(MARKS.some((far) => x < far && x > far - 6) && z > 1 && z < 4.5, `${x}, ${z}`).toBe(true)
  for (const far of MARKS) expect(digits.some((l) => l.x < far && l.x > far - 6), `${far}`).toBe(true)
})

describe('a gun tried', () => {
  test('strikes what stands there, which stays where it is, and is there again once dead', () => {
    const { fire, run, tally, robots } = make({ far: 4 })
    fire()
    expect(tally()).toMatchObject({ fired: 1, hit: 1, killed: 1, last: { rounds: 1 } })
    expect(robots()).toHaveLength(0)
    // (Fired at nobody, it is not counted.)
    fire()
    expect(tally().fired).toBe(1)
    run(2)
    expect(robots()).toHaveLength(1)
    expect(robots()[0].x).toBeCloseTo(LANE.x + 4)
  })
  test('one thrown back comes back to its place', () => {
    const { fire, run, robots } = make({ target: 'demolisher', kind: 'pistol' })
    fire()
    run(3)
    expect(robots()[0].health).toBeLessThan(200)
    expect(robots()[0].x).toBeCloseTo(LANE.x + 5)
  })
  test('they come, if they are to, however far off', () => {
    const { run, robots } = make({ isComing: true, far: 150 })
    run(10)
    expect(robots()[0].x).toBeLessThan(LANE.x + 142)
  })
  test('a board shows where each shot went; its rounds never come to an end', () => {
    const { fire, run, local, tally } = make({ target: 'board', far: 10 })
    for (let i = 0; i < 40; i++) {
      if (!local.me.pack[0]!.loaded) local.hear({ t: 'reload' }), run(3)
      fire()
    }
    expect(tally().fired).toBe(40)
    expect(tally().holes.length).toBeGreaterThan(35)
    const most = Math.max(...tally().holes.map(([across]) => Math.abs(across)))
    expect(most).toBeGreaterThan(0.05)
    expect(most).toBeLessThan(10 * Math.tan((GUNS.pistol.spreadDeg * Math.PI) / 180) + 0.02)
  })
  test('a scope put on it is what it fires by at once', () => {
    const { trying, fire, tally, local } = make({ kind: 'm82', target: 'board', far: 700 })
    for (let i = 0; i < 5; i++) fire(), local.turn(1)
    expect(tally().holes).toHaveLength(0)
    trying.set({ ...TRIAL, kind: 'm82', target: 'board', far: 700, fit: scoped(4) })
    for (let i = 0; i < 5; i++) fire(), local.turn(1)
    expect(tally().holes.length).toBeGreaterThan(0)
  })
  test('a number changed is what it fires by at once', () => {
    const { trying, fire, robots } = make({ target: 'demolisher' })
    trying.setGuns({ pistol: { damage: 5000 } })
    fire()
    expect(robots()).toHaveLength(0)
  })
})

describe('a gun measured', () => {
  const of = (kind: GearKind, edits = {}, scope: Quality | null = null): Of => ({ kind, edits, fit: scope === null ? PLAIN : scoped(scope) })
  test('hits less and does less the farther off', () => {
    const [near, far] = [3, GUNS.pistol.range * 0.9].map((d) => measured(of('pistol'), 'humanoid', d))
    expect(near.hitShare).toBeGreaterThan(far.hitShare)
    expect(near.damage).toBeGreaterThan(far.damage)
    expect(near.perS).toBeGreaterThan(far.perS)
    expect(near.rounds).toBe(1)
  })
  test('tells more harm, a faster gun and a quicker filling', () => {
    const at = (edits: object) => measured(of('pistol', { pistol: edits }), 'demolisher', 5)
    const was = at({})
    expect(at({ damage: 200 }).rounds!).toBeLessThan(was.rounds!)
    expect(at({ everyS: 0.1 }).killS!).toBeLessThan(was.killS!)
    expect(at({ reloadS: 10 }).perS).toBeLessThan(was.perS)
  })
  test('one that cannot reach does nothing', () => {
    const beyond = GUNS.pistol.range + 5
    expect(perShotAt(of('pistol'), 'humanoid', beyond)).toBe(0)
    expect(measured(of('pistol'), 'humanoid', beyond)).toMatchObject({ hitShare: 0, damage: 0, rounds: null })
  })
  test('reaches farther the better its scope is, and with the best as far as it ever does', () => {
    const { range } = GUNS.ar15
    const beyond = range + 60
    expect(perShotAt(of('ar15'), 'humanoid', beyond)).toBe(0)
    expect(perShotAt(of('ar15', {}, 0), 'humanoid', beyond)).toBe(0)
    expect(perShotAt(of('ar15', {}, 4), 'humanoid', beyond)).toBeGreaterThan(0)
    expect(perShotAt(of('ar15', {}, 4), 'humanoid', mostOf(GUNS.ar15) + 5)).toBe(0)
    const ranges = ([null, 0, 1, 2, 3, 4] as const).map((scope) => farOf(numbersOf(of('ar15', {}, scope))))
    expect(ranges).toEqual([300, 340, 380, 420, 460, 500])
  })
  test('takes a scope by its numbers as they are edited', () => {
    const takesScope = (o: Of) => partsFor(o).includes('scope')
    expect([takesScope(of('ar15')), takesScope(of('pistol')), takesScope(of('shotgun'))]).toEqual([true, false, false])
    expect(takesScope(of('shotgun', { shotgun: { rangeMost: 600 } }))).toBe(true)
    expect(farOf(numbersOf(of('shotgun', { shotgun: { rangeMost: 600 } }, 4)))).toBe(600)
  })
  test('comes to the same each time', () => {
    const once = () => measured(of('shotgun'), 'riot', 6)
    expect(once()).toEqual(once())
  })
  test('what is swung strikes as far as it reaches, and what wounds goes on doing so', () => {
    for (const kind of MELEE_KINDS) {
      const { reach } = GEAR[kind] as { reach: number }
      expect(perShotAt(of(kind), 'humanoid', reach), kind).toBeGreaterThan(0)
      expect(perShotAt(of(kind), 'humanoid', reach + 0.5), kind).toBe(0)
    }
    const wounds = (affixes: Fit['affixes']) => measured({ ...of('katana'), fit: { q: 0, affixes } }, 'humanoid', 1).perS
    expect(wounds([{ id: 'serratedEdge', by: 1 }])).toBeGreaterThan(wounds([{ id: 'serratedEdge', by: 0 }]))
  })
})

describe('a weapon fitted', () => {
  const plain = (kind: GearKind, q: Quality = 0): Of => ({ kind, edits: {}, fit: { q, affixes: [] } })
  test('takes what the workbench may give it, one for each place, and is as good as so many need', () => {
    const of = plain('ar15')
    const one = fitted(of, 'scope', 4)!
    expect(one).toEqual({ q: 0, affixes: [affixAt('scope', 4)] })
    const two = fitted({ ...of, fit: one }, 'longBarrel', 2)!
    expect(two).toMatchObject({ q: 1, affixes: [{ id: 'scope' }, { id: 'longBarrel' }] })
    // (In the place of another.)
    expect(fitted({ ...of, fit: two }, 'redDot', 3)).toEqual({ q: 1, affixes: [affixAt('redDot', 3), affixAt('longBarrel', 2)] })
    expect(fitted(of, 'razorEdge', 4)).toBeNull()
    expect(fitted(plain('ar15', 4), 'chromedAction', 4)).toBeNull()
  })
  test('another has of it only what it may', () => {
    const affixes = [affixAt('scope', 4), affixAt('laser', 1), affixAt('longBarrel', 4)]
    expect(fitFor({ ...plain('ar15'), fit: { q: 4, affixes } }).affixes.map((a) => a.id)).toEqual(['scope', 'longBarrel'])
    expect(fitFor({ ...plain('pistol'), fit: { q: 0, affixes } }).affixes.map((a) => a.id)).toEqual(['laser'])
    expect(fitFor({ ...plain('katana'), fit: { q: 4, affixes } }).affixes).toEqual([])
  })
  test('every weapon is tried with every part it may have', () => {
    for (const kind of ['ar15', 'shotgun', 'revolver', 'katana', 'bat', 'stunBaton'] as const)
      for (const id of partsFor(plain(kind))) for (const q of QUALITIES) expect(numbersOf({ ...plain(kind), fit: fitted(plain(kind), id, q)! }), `${kind} ${id}`).toBeTruthy()
  })
  test('blows are counted as shots are', () => {
    const { local, run, tally } = make({ kind: 'sledgehammer', far: 1.2, target: 'demolisher' })
    local.hear({ t: 'swing', facing: ALONG })
    run(0.5)
    expect(tally()).toMatchObject({ fired: 1, hit: 1 })
    expect(tally().damage).toBeGreaterThan(40)
  })
})
