import { afterEach, describe, expect, test } from 'vitest'

import { doorsOf } from '@/weat/doors'
import { setGunEdits } from '@/weat/gunEdits'
import { GUNS, type GunKind, mostOf } from '@/weat/guns'
import { PLACES } from '@/weat/rooms/all'
import { GROUND, LANE } from '@/weat/preview/ground'
import { numbersOf, type Scope, takesScope } from '@/weat/preview/held'
import { type Tally, GunTrial, NO_TALLY, type Trial } from '@/weat/preview/gunTrial'
import { ALONG } from '@/weat/preview/local'
import { measured, perShotAt } from '@/weat/preview/measure'

const seeded = (seed = 3) => () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32
const TRIAL: Trial = { gun: 'pistol', scope: null, target: 'humanoid', far: 5, many: 1, isComing: false }
function make(trial: Partial<Trial> = {}) {
  let tally: Tally = NO_TALLY
  const trying = new GunTrial((t) => (tally = t), seeded())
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
    const { fire, run, robots } = make({ target: 'demolisher', gun: 'pistol' })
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
    const { trying, fire, tally, local } = make({ gun: 'm82', target: 'board', far: 700 })
    for (let i = 0; i < 5; i++) fire(), local.turn(1)
    expect(tally().holes).toHaveLength(0)
    trying.set({ ...TRIAL, gun: 'm82', target: 'board', far: 700, scope: 4 })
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
  const of = (gun: GunKind, edits = {}, scope: Scope = null) => ({ gun, edits, scope })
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
    const ranges = ([null, 0, 1, 2, 3, 4] as const).map((scope) => numbersOf(of('ar15', {}, scope)).range)
    expect(ranges).toEqual([300, 340, 380, 420, 460, 500])
  })
  test('takes a scope by its numbers as they are edited', () => {
    expect([takesScope(of('ar15')), takesScope(of('pistol')), takesScope(of('shotgun'))]).toEqual([true, false, false])
    expect(takesScope(of('shotgun', { shotgun: { rangeMost: 600 } }))).toBe(true)
    expect(numbersOf(of('shotgun', { shotgun: { rangeMost: 600 } }, 4)).range).toBe(600)
  })
  test('comes to the same each time', () => {
    const once = () => measured(of('shotgun'), 'riot', 6)
    expect(once()).toEqual(once())
  })
})
