import variant from '@jitl/quickjs-ng-wasmfile-release-sync'
import { beforeAll, describe, expect, test } from 'vitest'
import { doingsOf } from '@/weat/doings'
import { type Player, World } from '@/weat/game'
import { GENDERS, isGender } from '@/weat/gender'
import { feeOf } from '@/weat/economy'
import { genderOf, LOOK_PARTS, LOOKS, lookFrom, lookOf, tonesOf, toneOf, type Look } from '@/weat/look'
import type { FromWorld } from '@/weat/net'
import { personGeometry } from '@/weat/personModel'
import { FLOOR_Y, originOf } from '@/weat/rooms'
import { planOf } from '@/weat/rooms/all'
import { AID_ID } from '@/weat/rooms/sites'
import { Sandbox } from '@/weat/sandbox'
import { spotsOf } from '@/weat/spots'
import './weatEconomy'
import { through, VILLAGE } from './weatVillage'

const SURGERY_COINS = feeOf('fee/surgery')

let sandbox: Sandbox
beforeAll(async () => {
  sandbox = await Sandbox.make(variant)
})
const [X, Z] = [47.5, 45.5]
const LOOK: Look = { cut: 'bob', hair: 'pink', skin: 'brown', cloth: 'teal', trousers: 'denim' }
const TABLE = planOf(AID_ID).fixtures.find((f) => f.does === 'surgery')!

function make() {
  let now = Date.UTC(2026, 11, 23)
  /** The earth's time goes on by so much (ms). */
  const later = (ms: number) => void (now += ms)
  const w = new World(sandbox, VILLAGE, undefined, () => 0.5, () => now, undefined, { isBuildable: false, hasRobots: false })
  w.indoors.doors = [{ place: AID_ID, x: X, z: Z, y: -1, nx: 0, nz: 1, w: 2, kind: 'pull' }]
  /** What is told of since last asked: to all, and to one. */
  const told = () => {
    const { all, each } = w.drain()
    return { news: all.news, to: (id: string) => each.flatMap((e): FromWorld[] => (e.to === id ? [e.msg] : [])) }
  }
  const pass = (s: number) => {
    for (let t = 0; t < s - 1e-6; t += 0.25) w.tick(0.25)
  }
  /** Someone in the aid station, at the table there, with so many coins. */
  const patient = (id: string, coins: number, gender: Player['gender'] = 'male') => {
    const p = w.join(id, id)
    Object.assign(p, { x: X, z: Z, y: w.grid.floorUnder(X, Z, 40), gender, look: LOOK, coins })
    w.hear(id, { t: 'enter' })
    through(w, p)
    const { x, z } = originOf(p.inside!.slot)
    Object.assign(p, { x: x + TABLE.x + TABLE.w / 2, z: z + TABLE.z + TABLE.d + 0.4, y: FLOOR_Y })
    told()
    return p
  }
  const lie = (id: string) => w.hear(id, { t: 'act', fixture: TABLE.id })
  return { w, told, pass, later, patient, lie }
}

describe('who one chooses to be', () => {
  test('is needed to be in the world, however long the page takes', () => {
    const { w, told, pass } = make()
    const p = w.join('a', '甲', null, true)
    expect(w.ownOf(p)).toMatchObject({ gender: null, look: null })
    w.hear('a', { t: 'here' })
    w.hear('a', { t: 'me', x: p.x + 0.2, y: p.y, z: p.z, facing: 0, isMoving: true })
    pass(400)
    expect(p.isComing).toBe(true)
    expect(told().news.some((n) => n.t === 'came')).toBe(false)
    w.hear('a', { t: 'character', gender: 'female', look: LOOK })
    w.hear('a', { t: 'here' })
    expect(p.isComing).toBe(false)
    expect(told().news.find((n) => n.t === 'came')).toMatchObject({ player: { id: 'a', gender: 'female', look: LOOK } })
  })
  test('done, one comes into the world in the light of who gets up, seen by all; and never again', () => {
    const { w, told, pass } = make()
    const p = w.join('a', '甲', null, true)
    // (Gone and back as they choose, and as it loads: never here yet, they are asked where they are, and are new still.)
    const back = () => w.join('a', '甲', structuredClone(w.leave('a')), true)
    expect(w.hello(back()).isNew).toBe(true)
    w.hear('a', { t: 'character', gender: 'female', look: LOOK })
    expect(w.hello(back()).isNew).toBe(true)
    expect(w.hello(w.join('a', '甲', null, true)).isNew).toBe(true)
    // (Asked where they are for as long as they like, the light is not wasted on no one.)
    pass(400)
    expect(told().news.filter((n) => n.t === 'came' || n.t === 'rose')).toEqual([])
    const q = w.players.get('a')!
    expect(q).not.toBe(p)
    w.hear('a', { t: 'here' })
    expect(told().news.filter((n) => n.t === 'came' || n.t === 'rose')).toMatchObject([{ t: 'came', player: { id: 'a' } }, { t: 'rose', id: 'a', x: q.x, z: q.z, isFirst: true }])
    expect(q.effects.proof).toBeDefined()
    // (Another page, or a later day.)
    for (const kept of [null, 'left'] as const) {
      const again = w.join('a', '甲', kept && structuredClone(w.leave('a')), true)
      expect(w.hello(again).isNew).toBe(false)
      w.hear('a', { t: 'here' })
      expect(told().news.flatMap((n) => (n.t === 'came' || n.t === 'rose' ? n.t : []))).toEqual(['came'])
    }
  })
  test('is chosen once, and only one there is', () => {
    const { w } = make()
    const p = w.join('a', '甲', null, true)
    for (const wrong of [{ gender: 'constructor', look: LOOK }, { gender: 'female' }, { gender: 'female', look: { ...LOOK, hair: 'toString' } }, { gender: 'female', look: { ...LOOK, cut: undefined } }]) w.hear('a', { t: 'character', ...wrong } as never)
    expect([p.gender, p.look]).toEqual([undefined, undefined])
    w.hear('a', { t: 'character', gender: 'female', look: { ...LOOK, more: 'x'.repeat(99) } as Look })
    w.hear('a', { t: 'character', gender: 'male', look: { ...LOOK, hair: 'black' } })
    expect([p.gender, p.look]).toEqual(['female', LOOK])
  })
  test('is kept; and who is kept from before there was any chooses as they come back', () => {
    const { w } = make()
    const p = w.join('a', '甲')
    p.xp = 1234
    const old = structuredClone(w.playerKept(p))
    const back = make().w.join('a', '甲', old, true)
    expect(back).toMatchObject({ xp: 1234, isComing: true })
    expect(back.gender).toBeUndefined()
    // (From before there was a look to choose: the look alone, and the gender stays.)
    p.gender = 'female'
    const { w: later } = make()
    const of = later.join('a', '甲', structuredClone(w.playerKept(p)), true)
    later.hear('a', { t: 'here' })
    expect([of.gender, of.isComing]).toEqual(['female', true])
    later.hear('a', { t: 'character', gender: 'male', look: LOOK })
    later.hear('a', { t: 'here' })
    expect([of.gender, of.look, of.isComing]).toEqual(['female', LOOK, false])
    expect(make().w.join('a', '甲', structuredClone(later.playerKept(of)), true)).toMatchObject({ gender: 'female', look: LOOK })
  })
  test('is seen: no one looks the same as the other, in anything they wear', () => {
    for (const worn of [{}, { body: 'hoodie', legs: 'jeans', head: 'motorHelmet', vest: 'stabVest', back: 'hikingPack' }] as const)
      for (const id of ['a', 'b', 'c']) {
        const [a, b] = GENDERS.map((g) => [...personGeometry(id, worn, { gender: g }).attributes.position.array].join())
        expect(a).not.toBe(b)
      }
  })
  test('is seen in every part of it: each cut is a shape of its own, each colour a colour of its own', () => {
    const drawn = (gender: Player['gender'], look: Look) => {
      const { position, color } = personGeometry('a', {}, { gender, look }).attributes
      return `${[...position.array].join()} ${[...color.array].join()}`
    }
    for (const gender of GENDERS)
      for (const part of LOOK_PARTS) expect(new Set(LOOKS[part].map((name) => drawn(gender, { ...LOOK, [part]: name }))).size).toBe(LOOKS[part].length)
    for (const part of LOOK_PARTS) if (part !== 'cut') expect(LOOKS[part].every((name) => /^#[0-9a-f]{6}$/.test(toneOf(part, name)))).toBe(true)
  })
})

describe('one who chooses none', () => {
  test('is a woman or a man all the same, about as many of each, in colours there are', () => {
    const ids = Array.from({ length: 400 }, (_, i) => `driver ${i * 37}`)
    const women = ids.filter((id) => genderOf(id) === 'female').length
    expect(ids.every((id) => isGender(genderOf(id)) && !!lookFrom(lookOf(id)) && !Object.values(tonesOf(lookOf(id))).includes(undefined as never))).toBe(true)
    expect(women / ids.length).toBeGreaterThan(0.35)
    expect(women / ids.length).toBeLessThan(0.65)
  })
})

describe('surgery', () => {
  const MIN_MS = 60_000
  test('is paid for as it begins, broken off by nothing, and over after a minute for each hour of it', () => {
    const { w, told, pass, later, patient, lie } = make()
    const p = patient('a', SURGERY_COINS + 7)
    lie('a')
    expect(p).toMatchObject({ gender: 'male', coins: 7, surgery: { what: 'female', until: Date.UTC(2026, 11, 23) + 6 * MIN_MS } })
    expect(told().to('a')).toContainEqual({ t: 'rests', fixture: TABLE.id, how: 'surgery' })
    const at = { x: p.x, z: p.z }
    lie('a')
    w.hear('a', { t: 'getUp' })
    w.hear('a', { t: 'me', x: p.x + 1, y: p.y, z: p.z, facing: 0, isMoving: true })
    w.hear('a', { t: 'leave' })
    later(6 * MIN_MS - 1)
    pass(1)
    expect(p).toMatchObject({ gender: 'male', coins: 7, ...at })
    expect(w.infoOf(p).on).toEqual({ fixture: TABLE.id, how: 'surgery' })
    told()
    later(1)
    pass(1)
    expect(p).toMatchObject({ gender: 'female', coins: 7, surgery: null, ...at })
    const { news, to } = told()
    expect(news).toContainEqual({ t: 'gender', id: 'a', gender: 'female' })
    expect(to('a')).toContainEqual({ t: 'rests', fixture: expect.stringContaining('cot'), how: 'lie', at: { x: expect.closeTo(at.x, 2), z: expect.closeTo(at.z, 2) } })
    expect(w.ownOf(p)).toMatchObject({ gender: 'female', look: LOOK })
    w.hear('a', { t: 'getUp' })
    expect(w.infoOf(p).on).toBeUndefined()
  })
  test('goes on while the patient is away, and is there still as they come back', () => {
    const { w, pass, later, patient, lie } = make()
    patient('a', SURGERY_COINS)
    lie('a')
    const { until } = w.players.get('a')!.surgery!
    const back = () => w.join('a', 'a', structuredClone(w.leave('a')), true)
    later(2 * MIN_MS)
    const p = back()
    expect(w.ownOf(p)).toMatchObject({ gender: 'male', coins: 0, surgery: { what: 'female', until } })
    w.hear('a', { t: 'here' })
    pass(1)
    expect(w.infoOf(p).on).toEqual({ fixture: TABLE.id, how: 'surgery' })
    const kept = structuredClone(w.leave('a'))
    later(4 * MIN_MS)
    // Over while they were away: they come to in their bed all the same, and on a page opened anew right then.
    const inBed = { fixture: expect.stringContaining('cot'), how: 'lie' }
    for (const again of [() => w.join('a', 'a', kept, true), () => w.join('a', 'a', null, true)]) {
      const here = again()
      expect(w.ownOf(here)).toMatchObject({ gender: 'female', coins: 0, surgery: null })
      expect(w.infoOf(here).on).toEqual(inBed)
      expect(w.drain().each).toContainEqual({ to: 'a', msg: { t: 'rests', ...inBed, at: { x: expect.any(Number), z: expect.any(Number) } } })
    }
    w.hear('a', { t: 'here' })
    pass(1)
    expect(w.infoOf(w.players.get('a')!).on).toEqual(inBed)
  })
  test('is what a doctor does of grave wounds, and nothing harms the patient meanwhile', () => {
    const { w, pass, later, patient } = make()
    const p = patient('a', 5000)
    const doctor = planOf(AID_ID).fixtures.find((f) => f.does === 'treat')!
    const { x, z } = originOf(p.inside!.slot)
    Object.assign(p, { x: x + doctor.x + 2, z: z + doctor.z + 1.5, health: 50, effects: { fracture: null, bleeding: 60 } })
    w.hear('a', { t: 'act', fixture: doctor.id, ask: { what: 'fracture' } })
    expect(p).toMatchObject({ coins: 5000 - feeOf('fee/fracture'), surgery: { what: 'fracture' } })
    pass(30)
    expect(p).toMatchObject({ health: 50, effects: { fracture: null, bleeding: 60 } })
    later(2 * MIN_MS)
    pass(0.25)
    expect(p.surgery).toBeNull()
    expect(p.effects).not.toHaveProperty('fracture')
  })
  test('is not begun without the coins', () => {
    const { told, patient, lie } = make()
    const p = patient('a', SURGERY_COINS - 1)
    lie('a')
    expect(told().to('a')).toContainEqual({ t: 'no', said: ['weat.no.coins'] })
    expect(p).toMatchObject({ gender: 'male', coins: SURGERY_COINS - 1 })
    expect(p.surgery).toBeFalsy()
  })
  test('is had by several at a time, each with a bed of their own', () => {
    const { w, later, pass, patient, lie } = make()
    const [a, b] = [patient('a', SURGERY_COINS), patient('b', SURGERY_COINS, 'female')]
    lie('a')
    lie('b')
    expect(w.infoOf(a).on).toEqual({ fixture: TABLE.id, how: 'surgery' })
    expect(w.infoOf(b).on).toEqual({ fixture: expect.stringContaining('cot'), how: 'surgery' })
    later(9 * MIN_MS)
    pass(1)
    expect([a.gender, b.gender]).toEqual(['female', 'male'])
    expect(w.infoOf(a).on!.fixture).not.toBe(w.infoOf(b).on!.fixture)
  })
  test('tells its price before it begins, and there is a place to lie on the table', () => {
    const plan = planOf(AID_ID)
    expect(doingsOf(TABLE, plan, { pack: [], coins: SURGERY_COINS, isLoaded: false })[0]).toMatchObject({ price: SURGERY_COINS })
    expect(doingsOf(TABLE, plan, { pack: [], coins: SURGERY_COINS, isLoaded: false })[0].isOff).toBeUndefined()
    expect(doingsOf(TABLE, plan, { pack: [], coins: SURGERY_COINS - 1, isLoaded: false })[0].isOff).toBe(true)
    expect(spotsOf(TABLE, { x: 0, z: 0 })).toHaveLength(1)
  })
})
