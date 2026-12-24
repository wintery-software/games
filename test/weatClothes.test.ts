import variant from '@jitl/quickjs-ng-wasmfile-release-sync'
import { beforeAll, describe, expect, test } from 'vitest'
import { textOf } from '@/i18n'
import { carryOf, CLOTHES, coverOf, guardOf, paceOf, WEAR_PLACES } from '@/weat/clothes'
import { HEALTH_MAX } from '@/weat/day'
import { type Player, World } from '@/weat/game'
import { gearOf, HAND_SLOTS, isSpoiled, lastsOf, newStack, PACK_SLOTS, roomFor, stackOf } from '@/weat/gear'
import { GROCERIES } from '@/weat/groceries'
import type { FromWorld } from '@/weat/net'
import { Sandbox } from '@/weat/sandbox'
import { healthMost } from '@/weat/stats'
import './weatEconomy'
import { VILLAGE } from './weatVillage'

let sandbox: Sandbox
beforeAll(async () => {
  sandbox = await Sandbox.make(variant)
})
const NOON = Date.UTC(2026, 11, 21, 20)
const DAY_MS = 86_400_000
function make(rnd = () => 0.5) {
  const w = new World(sandbox, VILLAGE, undefined, rnd, () => NOON, undefined, { isBuildable: false, hasRobots: false })
  return { w, p: w.join('a', '甲') }
}
const refusals = (w: World) => w.drain().each.flatMap((e) => (e.msg.t === 'no' ? [textOf((e.msg as Extract<FromWorld, { t: 'no' }>).said)] : []))

describe('clothes', () => {
  test('put on, they leave the pack; another in their place sends them back to it', () => {
    const { w, p } = make()
    p.pack[4] = newStack('hoodie', NOON)
    p.pack[5] = newStack('leatherJacket', NOON)
    w.hear('a', { t: 'wear', slot: 4 })
    expect(p.worn).toEqual({ body: 'hoodie' })
    expect(p.pack[4]).toBeNull()
    expect(w.drain().all.news).toContainEqual({ t: 'wears', id: 'a', worn: { body: 'hoodie' } })
    w.hear('a', { t: 'use', slot: 5 })
    expect(p.worn).toEqual({ body: 'leatherJacket' })
    expect(p.pack[5]?.kind).toBe('hoodie')
  })
  test('taken off, they go to the pack, or stay on where it is full', () => {
    const { w, p } = make()
    p.worn = { head: 'cap' }
    p.pack.fill(newStack('bat', NOON))
    w.hear('a', { t: 'undress', place: 'head' })
    expect(p.worn).toEqual({ head: 'cap' })
    expect(refusals(w)).toEqual(['背包已满'])
    p.pack[7] = null
    w.hear('a', { t: 'undress', place: 'head' })
    expect(p.worn).toEqual({})
    expect(p.pack[7]).toMatchObject({ kind: 'cap' })
  })
  test('taken off into a place of the pack, they go there if it is empty, or change with their like', () => {
    const { w, p } = make()
    p.worn = { head: 'cap', body: 'tee', feet: 'sneakers' }
    p.pack.fill(null)
    p.pack[3] = newStack('beanie', NOON)
    p.pack[4] = newStack('bat', NOON)
    w.hear('a', { t: 'undress', place: 'body', slot: 9 })
    expect(p.pack[9]?.kind).toBe('tee')
    w.hear('a', { t: 'undress', place: 'head', slot: 3 })
    expect(p.pack[3]?.kind).toBe('cap')
    w.hear('a', { t: 'undress', place: 'feet', slot: 4 })
    expect(p.pack[4]?.kind).toBe('bat')
    expect(p.pack[HAND_SLOTS + 1]?.kind).toBe('sneakers')
    expect(p.worn).toEqual({ head: 'beanie' })
  })
  test('what is not worn is not put on, nor from nowhere', () => {
    const { w, p } = make()
    p.pack[0] = newStack('bat', NOON)
    for (const slot of [0, 3, -1, PACK_SLOTS, 0.5]) w.hear('a', { t: 'wear', slot })
    w.hear('a', { t: 'undress', place: 'tail' as never })
    expect(p.worn).toEqual({})
    expect(p.pack[0]?.kind).toBe('bat')
  })
  test('whoever falls leaves them there with the rest', () => {
    const { w, p } = make()
    p.worn = { body: 'hoodie', feet: 'sneakers' }
    p.effects = { bleeding: 999 }
    p.health = 0.01
    p.sparedUntil = 0
    for (let i = 0; i < 100 && !p.isDown; i++) w.tick(0.05)
    expect(p.isDown).toBe(true)
    expect(p.worn).toEqual({})
    expect([...w.drops.values()].map((d) => d.kind)).toEqual(expect.arrayContaining(['hoodie', 'sneakers']))
  })
  test('they are kept with their wearer', () => {
    const { w, p } = make()
    p.worn = { feet: 'sneakers' }
    const again = make().w.join('b', '乙', structuredClone(w.playerKept(p)) as Player)
    expect(again.worn).toEqual({ feet: 'sneakers' })
  })
  test('they take off some of a blow and some of its wounds, never all', () => {
    const best = Object.fromEntries(WEAR_PLACES.map((place) => [place, (Object.keys(CLOTHES) as (keyof typeof CLOTHES)[]).filter((k) => CLOTHES[k].place === place && !lastsOf(CLOTHES[k])).sort((a, b) => CLOTHES[b].guard - CLOTHES[a].guard)[0]]))
    expect(guardOf({})).toBe(0)
    expect(guardOf(best)).toBeGreaterThan(0.25)
    expect(guardOf(best)).toBeLessThan(0.5)
    expect(coverOf(best)).toBeLessThan(0.75)
    const { w, p } = make(() => 0)
    p.worn = best
    p.health = 100
    p.sparedUntil = 0
    w.horde['host'].hurt('a', 20, { what: 'robot', by: null, kind: 'humanoid' }, p)
    expect(p.health).toBeCloseTo(100 - 20 * (1 - guardOf(best)))
    w.horde['host'].give('a', 'bleeding', 5)
    expect(p.effects).toEqual({})
    w.horde['host'].give('a', 'poison', 5)
    expect(p.effects).toHaveProperty('poison')
  })
  test('armour takes off most of a blow and is the worse for it, keeps what it has left wherever it goes, and breaks', () => {
    const { w, p } = make()
    const { lasts } = CLOTHES.plateCarrier
    const blow = (damage: number) => w.horde['host'].hurt('a', damage, { what: 'robot', by: null, kind: 'humanoid' }, p)
    p.sparedUntil = 0
    p.pack[4] = { ...newStack('plateCarrier', NOON), left: 300 }
    w.hear('a', { t: 'wear', slot: 4 })
    blow(100)
    expect(p.health).toBeCloseTo(100 - 100 * (1 - CLOTHES.plateCarrier.guard))
    expect(p.wornLeft).toEqual({ vest: 200 })
    expect(w.ownOf(p).wornLeft).toEqual({ vest: 200 })
    const again = make().w.join('b', '乙', structuredClone(w.playerKept(p)) as Player)
    expect(again.wornLeft).toEqual({ vest: 200 })
    // Changed for a new one, and back.
    p.pack[5] = newStack('plateCarrier', NOON)
    expect(p.pack[5].left).toBe(lasts)
    w.hear('a', { t: 'wear', slot: 5 })
    expect(p.pack[5]).toMatchObject({ kind: 'plateCarrier', left: 200 })
    w.hear('a', { t: 'undress', place: 'vest', slot: 9 })
    expect(p.pack[9]).toMatchObject({ kind: 'plateCarrier', left: lasts })
    expect(p.wornLeft?.vest).toBeUndefined()
    w.hear('a', { t: 'wear', slot: 5 })
    w.drain()
    // Nothing harms who is safe, nor what they wear.
    p.isSafe = true
    blow(50)
    expect(p.wornLeft).toEqual({ vest: 200 })
    p.isSafe = false
    p.health = 100
    blow(250)
    expect(p.isDown).toBe(false)
    expect(p.worn).toEqual({})
    expect(refusals(w)).toEqual(['IV 级防弹衣已损坏'])
  })
  test('shoes are quicker, and a pack on the back carries more with ease', () => {
    expect(paceOf({})).toBe(1)
    expect(paceOf({ feet: 'sneakers' })).toBeGreaterThan(1)
    expect(carryOf({ back: 'hikingPack' })).toBeGreaterThan(carryOf({ back: 'daypack' }))
  })
})

describe('groceries', () => {
  test('each keeps as long as it does, and then is spoiled', () => {
    for (const kind of Object.keys(GROCERIES) as (keyof typeof GROCERIES)[]) {
      const { roomDays: days } = GROCERIES[kind]
      const s = newStack(kind, NOON)
      expect(isSpoiled(s, NOON + (days - 0.1) * DAY_MS), kind).toBe(false)
      expect(isSpoiled(s, NOON + (days + 0.1) * DAY_MS), kind).toBe(true)
    }
  })
  test('meat eaten raw poisons', () => {
    const { w, p } = make()
    p.pack[2] = newStack('chicken', NOON)
    p.health = 50
    w.tick(0.1)
    w.hear('a', { t: 'use', slot: 2 })
    // (Eating takes its time.)
    for (let s = 0; s < 15; s += 0.1) w.tick(0.1)
    expect(p.effects).toHaveProperty('poison')
  })
  test('there is room for what fills up the stacks and the empty places', () => {
    const pack = Array.from({ length: PACK_SLOTS }, () => newStack('bat', NOON)) as (ReturnType<typeof newStack> | null)[]
    expect(roomFor(pack, 'milk')).toBe(0)
    pack[0] = null
    pack[1] = { ...newStack('milk', NOON), n: 1 }
    expect(roomFor(pack, 'milk')).toBe(2 * stackOf('milk') - 1)
    expect(gearOf('milk').kg).toBeGreaterThan(0)
  })
})

describe('the most health, once what lowered it is gone', () => {
  const wounds = () => ({ hemorrhage: null, fracture: null, poison: null })
  const most = (p: Player) => healthMost({ effects: p.effects, points: p.points ?? {}, xp: p.xp ?? 0 }).value
  test('one who fell gravely wounded has all of it again, and nothing ails them', () => {
    const { w, p } = make()
    p.effects = wounds()
    expect(most(p)).toBeLessThan(HEALTH_MAX)
    p.health = 1
    ;(p as Player & { fallFrom: number }).fallFrom = p.y + 30
    w.hear('a', { t: 'me', x: p.x, y: p.y, z: p.z, facing: 0, isMoving: false })
    expect([p.effects, p.health]).toEqual([{}, HEALTH_MAX])
  })
  test('so has one the dev panel fills', () => {
    const { w, p } = make()
    Object.assign(p, { effects: wounds(), health: 20 })
    w.dev('a', { do: 'fill' })
    expect([p.effects, p.health]).toEqual([{}, HEALTH_MAX])
  })
  test('what a remedy gives is up to what one can have when it has cured', () => {
    const { w, p } = make()
    p.effects = wounds()
    p.health = most(p)
    p.pack[2] = newStack('firstAidKit', NOON)
    w.hear('a', { t: 'use', slot: 2 })
    for (let i = 0; i < 400 && p.pack[2]; i++) w.tick(0.05)
    expect(p.effects).toEqual({ fracture: null })
    expect(p.health).toBe(most(p))
  })
})
