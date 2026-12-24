import variant from '@jitl/quickjs-ng-wasmfile-release-sync'
import { beforeAll, describe, expect, test } from 'vitest'
import { FUNCTIONS } from '@/weat/functions'
import { givenOf } from '@/weat/functions/kinds'
import { setNumbers } from '@/weat/numbers'
import { ATTRIBUTE_KINDS, type AttributeKind, freePoints, levelMost, levelOf, POINTS_MAX, resetCost, xpMost, xpAt, xpText } from '@/weat/attributes'
import { HEALTH_MAX } from '@/weat/day'
import { type Kept, type Player, World } from '@/weat/game'
import { GEAR, newStack, SWING } from '@/weat/gear'
import { HEIGHT } from '@/weat/grid'
import { Sandbox } from '@/weat/sandbox'
import { healthMost, loadMost, melee, might, pace, reloading, rest, straying, swinging } from '@/weat/stats'
import { ROBOTS } from '@/weat/robots'
import './weatEconomy'
import { VILLAGE } from './weatVillage'

let sandbox: Sandbox
beforeAll(async () => {
  sandbox = await Sandbox.make(variant)
})
const NOON = Date.UTC(2026, 11, 21, 20)
const make = (kept?: Kept) => new World(sandbox, VILLAGE, kept, () => 0.5, () => NOON, undefined, { isBuildable: false, hasRobots: false })
const [X, Z] = [47.5, 47.5]
function put(w: World, kept?: Player) {
  const p = w.join('a', '甲', kept)
  Object.assign(p, { x: X, z: Z, y: w.grid.floorUnder(X, Z, HEIGHT), sparedUntil: 0 })
  w.drain()
  return p
}
const improve = (w: World, attribute: AttributeKind, n = 1) => { for (let i = 0; i < n; i++) w.hear('a', { t: 'improve', attribute }) }

describe('levels', () => {
  test('each begins where the last ends, and takes more; the last has no next', () => {
    expect(levelOf(0)).toEqual({ level: 1, into: 0, need: xpAt(2) })
    for (let l = 2; l <= levelMost(); l++) {
      expect(levelOf(xpAt(l)).level).toBe(l)
      expect(levelOf(xpAt(l) - 1).level).toBe(l - 1)
    }
    expect(levelOf(xpMost())).toEqual({ level: levelMost(), into: xpMost() - xpAt(levelMost() - 1), need: 0 })
    expect(levelOf(xpMost() - 1).level).toBe(levelMost() - 1)
  })
  test('at the last level it stays where it is, with a dash for what the next takes', () => {
    const [, last] = xpText(xpMost() - 1).split(' / ')
    expect([xpText(xpAt(2) + 5), xpText(xpMost())]).toEqual([`5 / ${xpAt(3) - xpAt(2)}`, `${last} / -`])
    const w = make()
    const p = put(w)
    p.xp = xpMost()
    const z = w.horde.add('hound', p.x, p.y, p.z + 1)!
    z.health = 1
    w.hear('a', { t: 'swing', facing: 0 })
    expect(p.life.slain).toBe(1)
    expect(p.xp).toBe(xpMost())
  })
  test('the last level may be set, and the points stay as many as there is where to put them', () => {
    setNumbers({ levels: { last: 60 } })
    expect(levelOf(xpMost()).level).toBe(60)
    expect(freePoints(xpMost(), {})).toBe(ATTRIBUTE_KINDS.length * POINTS_MAX)
    setNumbers({ levels: { last: 10 } })
    expect(levelOf(1e9)).toEqual({ level: 10, into: xpAt(10) - xpAt(9), need: 0 })
    setNumbers({})
    expect(levelMost()).toBe(50)
  })
  test('the last level is months away, at four hours a day and two robots of its own worth a minute', () => {
    const levels = FUNCTIONS.find((f) => f.id === 'levels')!.trial!
    const days = levels.facts!(givenOf(levels, { kills: 120, hours: 4 })).at(-1)!
    expect(days.unit).toBe('天')
    expect(days.value).toBeGreaterThan(80)
  })
  test('by the last level there is a point for all there is to put them on', () => {
    expect(freePoints(xpMost(), {})).toBe(ATTRIBUTE_KINDS.length * POINTS_MAX)
    expect(levelMost()).toBe(50)
  })
})

describe('what points do', () => {
  const full = (kind: AttributeKind) => ({ pack: [], worn: {}, effects: {}, health: 130, points: { [kind]: POINTS_MAX } })
  test('all ten on one', () => {
    expect(melee(full('strength'), false).value).toBeCloseTo(1.2)
    expect(loadMost(full('strength')).value).toBe(20)
    expect(pace(full('agility')).value).toBeCloseTo(1.05)
    expect(swinging(full('agility'), false).value).toBeCloseTo(1.1)
    expect(healthMost(full('physique')).value).toBe(130)
    expect(rest(full('physique')).value).toBeCloseTo(1.4)
    expect(straying(full('marksmanship')).value).toBeCloseTo(0.7)
    expect(reloading(full('marksmanship')).value).toBeCloseTo(0.8)
  })
  test('what makes a number more adds up, what makes it less is taken after', () => {
    expect(rest({ health: 130, effects: { energized: 9, infection: null }, points: { physique: 10 } }, 3).value).toBeCloseTo((1 + 0.4 + 1) * 0.5 * 3)
  })
  test('what a dish gives adds to what the points do', () => {
    const one = { pack: [], worn: {}, effects: { strong: 9, hearty: 9 }, powers: { strong: 0.15, hearty: 6 }, points: { strength: 10 } }
    expect(melee(one, false)).toEqual({ value: expect.closeTo(1.35), parts: [['weat.attribute.strength', 0.2], ['weat.effect.strong', 0.15]] })
    expect(melee(one, true).value).toBeCloseTo(1.35 * SWING.tiredForce)
    expect(loadMost(one).value).toBe(10 + 10 + 6)
    // A gun shoots no harder for a strong arm.
    expect(might(one).value).toBeCloseTo(1.15)
  })
})

describe('in the world', () => {
  test('a robot killed brings experience, and a level a point; a fall takes neither, nor going and coming back', () => {
    const w = make()
    const p = put(w)
    p.xp = xpAt(3) - 1
    const z = w.horde.add('hound', p.x, p.y, p.z + 1)!
    z.health = 1
    w.hear('a', { t: 'swing', facing: 0 })
    expect(p.xp).toBe(xpAt(3) - 1 + ROBOTS.hound.xp)
    improve(w, 'physique', 5)
    expect(p.points).toEqual({ physique: 3 })
    expect(p.health).toBe(HEALTH_MAX + 9)
    const { xp } = p
    p.health = 1
    p.effects = { bleeding: 60 }
    for (let i = 0; i < 40; i++) w.tick(0.1)
    expect(p.isDown).toBe(true)
    expect(p).toMatchObject({ xp, points: { physique: 3 }, health: HEALTH_MAX + 9 })
    const again = make()
    expect(put(again, structuredClone(w.leave('a')!))).toMatchObject({ xp, points: { physique: 3 } })
  })
  test('no more than there are points, nor ten on one, nor on what is none', () => {
    const w = make()
    const p = put(w)
    improve(w, 'strength', 3)
    expect(p.points).toEqual({ strength: 1 })
    p.xp = xpMost()
    improve(w, 'strength', 15)
    improve(w, 'toString' as AttributeKind)
    expect(p.points).toEqual({ strength: POINTS_MAX })
  })
  test('one from before there were any comes with none', () => {
    const w = make()
    put(w)
    const { xp: _xp, points: _points, ...before } = structuredClone(w.leave('a')!)
    expect(put(make(), before)).toMatchObject({ xp: 0, points: {} })
  })
  test('a gun fills sooner, and a blow is harder', () => {
    const w = make()
    const p = put(w)
    p.pack[0] = newStack('pistol', NOON)
    p.pack[1] = newStack('pistolRounds', NOON, 10)
    p.points = { marksmanship: 10 }
    w.hear('a', { t: 'reload' })
    const told = w.drain().all
    expect(JSON.stringify(told)).toContain(`"s":${+(GEAR.pistol.reloadS * 0.8).toFixed(2)}`)
  })
  test('the points come back only at home, for coins', () => {
    const w = make()
    const p = put(w)
    Object.assign(p, { xp: xpAt(5), points: { physique: 5 }, health: 115, coins: 150 })
    w.hear('a', { t: 'resetPoints' })
    expect(p.points).toEqual({ physique: 5 })
    w.indoors.planFor = () => ({ isPrivate: true }) as ReturnType<typeof w.indoors.planFor>
    w.hear('a', { t: 'resetPoints' })
    expect(p).toMatchObject({ points: {}, health: HEALTH_MAX, coins: 150 - resetCost({ physique: 5 }) })
    p.points = { strength: 5 }
    w.hear('a', { t: 'resetPoints' })
    expect(p).toMatchObject({ points: { strength: 5 }, coins: 50 })
  })
})
