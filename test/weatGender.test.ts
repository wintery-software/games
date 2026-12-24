import variant from '@jitl/quickjs-ng-wasmfile-release-sync'
import { beforeAll, describe, expect, test } from 'vitest'
import { doingsOf } from '@/weat/doings'
import { type Player, World } from '@/weat/game'
import { GENDERS, isGender } from '@/weat/gender'
import { feeOf } from '@/weat/economy'
import { SURGERY_S } from '@/weat/medical'
import { genderOf, tonesOf } from '@/weat/model'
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
const TABLE = planOf(AID_ID).fixtures.find((f) => f.does === 'surgery')!

function make() {
  const w = new World(sandbox, VILLAGE, undefined, () => 0.5, () => Date.UTC(2026, 11, 23), undefined, { isBuildable: false, hasZombies: false })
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
    Object.assign(p, { x: X, z: Z, y: w.grid.floorUnder(X, Z, 40), gender, coins })
    w.hear(id, { t: 'enter' })
    through(w, p)
    const { x, z } = originOf(p.inside!.slot)
    Object.assign(p, { x: x + TABLE.x + TABLE.w / 2, z: z + TABLE.z + TABLE.d + 0.4, y: FLOOR_Y })
    told()
    return p
  }
  const lie = (id: string) => w.hear(id, { t: 'act', fixture: TABLE.id })
  return { w, told, pass, patient, lie }
}

describe('the gender one chooses', () => {
  test('is needed to be in the world, however long the page takes', () => {
    const { w, told, pass } = make()
    const p = w.join('a', '甲', null, true)
    expect(w.ownOf(p).gender).toBeNull()
    w.hear('a', { t: 'here' })
    w.hear('a', { t: 'me', x: p.x + 0.2, y: p.y, z: p.z, facing: 0, isMoving: true })
    pass(400)
    expect(p.isComing).toBe(true)
    expect(told().news.some((n) => n.t === 'came')).toBe(false)
    w.hear('a', { t: 'gender', gender: 'female' })
    w.hear('a', { t: 'here' })
    expect(p.isComing).toBe(false)
    expect(told().news.find((n) => n.t === 'came')).toMatchObject({ player: { id: 'a', gender: 'female' } })
  })
  test('is chosen once, and only one there is', () => {
    const { w } = make()
    const p = w.join('a', '甲', null, true)
    w.hear('a', { t: 'gender', gender: 'constructor' as never })
    expect(p.gender).toBeUndefined()
    w.hear('a', { t: 'gender', gender: 'female' })
    w.hear('a', { t: 'gender', gender: 'male' })
    expect(p.gender).toBe('female')
  })
  test('is kept; and who is kept from before there was any chooses as they come back', () => {
    const { w } = make()
    const p = w.join('a', '甲')
    p.xp = 1234
    const old = structuredClone(w.playerKept(p))
    const back = make().w.join('a', '甲', old, true)
    expect(back).toMatchObject({ xp: 1234, isComing: true })
    expect(back.gender).toBeUndefined()
    p.gender = 'female'
    expect(make().w.join('a', '甲', structuredClone(w.playerKept(p)), true).gender).toBe('female')
  })
  test('is seen: no one looks the same as the other, in anything they wear', () => {
    for (const worn of [{}, { body: 'hoodie', legs: 'jeans', head: 'motorHelmet', vest: 'stabVest', back: 'hikingPack' }] as const)
      for (const id of ['a', 'b', 'c']) {
        const [a, b] = GENDERS.map((g) => [...personGeometry(id, worn, g).attributes.position.array].join())
        expect(a).not.toBe(b)
      }
  })
})

describe('one who chooses none', () => {
  test('is a woman or a man all the same, about as many of each, in colours there are', () => {
    const ids = Array.from({ length: 400 }, (_, i) => `driver ${i * 37}`)
    const women = ids.filter((id) => genderOf(id) === 'female').length
    expect(ids.every((id) => isGender(genderOf(id)) && tonesOf(id).every(Boolean))).toBe(true)
    expect(women / ids.length).toBeGreaterThan(0.35)
    expect(women / ids.length).toBeLessThan(0.65)
  })
})

describe('the surgery', () => {
  test('takes its time, and is paid for only once it is done, with the look', () => {
    const { w, told, pass, patient, lie } = make()
    const p = patient('a', SURGERY_COINS + 7)
    lie('a')
    expect(told().to('a')).toContainEqual({ t: 'rests', fixture: TABLE.id, how: 'surgery' })
    pass(SURGERY_S - 1)
    expect(p).toMatchObject({ gender: 'male', coins: SURGERY_COINS + 7 })
    pass(1.5)
    expect(p).toMatchObject({ gender: 'female', coins: 7 })
    const { news, to } = told()
    expect(news).toContainEqual({ t: 'gender', id: 'a', gender: 'female' })
    expect(news).toContainEqual({ t: 'settles', id: 'a', on: null })
    expect(to('a')).toContainEqual({ t: 'gotUp', isRested: false })
    expect(w.ownOf(p).gender).toBe('female')
    // (Nothing goes on by itself.)
    pass(SURGERY_S * 2)
    expect(p.gender).toBe('female')
  })
  test('broken off, it costs nothing and changes nothing', () => {
    const { w, pass, patient, lie } = make()
    const p = patient('a', SURGERY_COINS)
    lie('a')
    pass(SURGERY_S - 2)
    w.hear('a', { t: 'getUp' })
    pass(SURGERY_S)
    expect(p).toMatchObject({ gender: 'male', coins: SURGERY_COINS })
  })
  test('is not begun without the coins', () => {
    const { told, pass, patient, lie } = make()
    const p = patient('a', SURGERY_COINS - 1)
    lie('a')
    expect(told().to('a')).toContainEqual({ t: 'no', said: ['weat.no.coins'] })
    pass(SURGERY_S + 1)
    expect(p).toMatchObject({ gender: 'male', coins: SURGERY_COINS - 1 })
  })
  test('is of one at a time, and those who come in see who lies there', () => {
    const { w, told, pass, patient, lie } = make()
    patient('a', SURGERY_COINS)
    const b = patient('b', SURGERY_COINS, 'female')
    lie('a')
    expect(w.infoOf(w.players.get('a')!).on).toEqual({ fixture: TABLE.id, how: 'surgery' })
    told()
    lie('b')
    expect(told().to('b')).toContainEqual({ t: 'no', said: ['weat.no.tableTaken'] })
    pass(SURGERY_S + 0.5)
    lie('b')
    pass(SURGERY_S + 0.5)
    expect(b).toMatchObject({ gender: 'male', coins: 0 })
  })
  test('tells its price before it begins, and there is a place to lie on the table', () => {
    const plan = planOf(AID_ID)
    expect(doingsOf(TABLE, plan, { pack: [], coins: SURGERY_COINS, isLoaded: false })[0]).toMatchObject({ price: SURGERY_COINS })
    expect(doingsOf(TABLE, plan, { pack: [], coins: SURGERY_COINS, isLoaded: false })[0].isOff).toBeUndefined()
    expect(doingsOf(TABLE, plan, { pack: [], coins: SURGERY_COINS - 1, isLoaded: false })[0].isOff).toBe(true)
    expect(spotsOf(TABLE, { x: 0, z: 0 })).toHaveLength(1)
  })
})
