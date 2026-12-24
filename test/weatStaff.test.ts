import variant from '@jitl/quickjs-ng-wasmfile-release-sync'
import { beforeAll, describe, expect, test } from 'vitest'
import { HEALTH_MAX } from '@/weat/day'
import { outOf, type Door } from '@/weat/doors'
import { type Player, World } from '@/weat/game'
import { type GearKind, gearOf, lastsOf, newStack, NO_SLOT, type Stack } from '@/weat/gear'
import { type GunKind, GUNS } from '@/weat/guns'
import { HEIGHT } from '@/weat/grid'
import type { FromWorld, News } from '@/weat/net'
import type { Quality } from '@/weat/quality'
import { FARS_M, laneAt, PAPER, paperAt, RANGE_D } from '@/weat/range'
import { isFreeIn, originOf, wayToPoint, roomZoneAt } from '@/weat/rooms'
import { planOf, ROOMS } from '@/weat/rooms/all'
import { Sandbox } from '@/weat/sandbox'
import { priceAt, shopOf } from '@/weat/shops'
import { MUZZLE_H } from '@/weat/shot'
import './weatEconomy'
import { through, VILLAGE } from './weatVillage'

let sandbox: Sandbox
beforeAll(async () => {
  sandbox = await Sandbox.make(variant)
})
const seeded = (seed = 3) => () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32
const [X, Z] = [47.5, 47.5]
const PLAN = planOf('reeds')
const DT = 0.1

/** A world whose one door is Reed's, with someone at the counter, a pistol in the first place of their pack, their hands empty. */
function make(seed = 3) {
  let now = 0
  const w = new World(sandbox, VILLAGE, undefined, seeded(seed), () => now, undefined, { isBuildable: false, hasRobots: true })
  const door: Door = { place: 'reeds', x: X, z: Z - 2, y: -1, nx: 0, nz: 1, w: 2, kind: 'pull' }
  w.indoors.doors = [door]
  const news: News[] = []
  const each: FromWorld[] = []
  const run = (s: number, every?: () => void) => {
    for (let t = 0; t < s; t += DT) {
      every?.()
      now += DT * 1000
      w.tick(DT)
      const { all, each: own } = w.drain()
      news.push(...all.news)
      each.push(...own.map((e) => e.msg))
    }
  }
  const join = (id: string) => {
    const p = w.join(id, id)
    Object.assign(p, { ...outOf(w.grid, door), y: w.grid.floorUnder(X, Z - 2, HEIGHT), sparedUntil: 0 })
    p.pack.fill(null)
    Object.assign(p.pack, { 0: { ...newStack('pistol', 0), loaded: 15 }, 1: newStack('knife', 0), 5: newStack('pistolRounds', 0, 60) })
    p.hand = NO_SLOT
    return p
  }
  const p = join('a')
  const enter = (id = 'a') => (w.hear(id, { t: 'enter' }), through(w, w.players.get(id)!), w.hear(id, { t: 'here' }), run(0.3))
  const o = () => originOf(p.inside!.slot)
  /** To a place of the room, from its corner. */
  const at = (x: number, z: number, q = p) => Object.assign(q, { x: o().x + x, z: o().z + z })
  const staff = () => [...w.staff.all.values()].map((s) => s.p)
  const said = () => news.flatMap((n) => (n.t === 'says' ? [n.what] : []))
  const shots = () => news.filter((n) => n.t === 'shoots' && n.id.startsWith('staff')).length
  return { w, p, news, each, run, join, enter, at, staff, said, shots, o, pass: (s: number) => void (now += s * 1000) }
}

describe('who works in a room', () => {
  test('has posts one can stand at, each to be come to from every other', () => {
    for (const plan of Object.values(ROOMS)) {
      for (const a of plan.staff?.posts ?? []) {
        expect(isFreeIn(plan, Math.floor(a.x), Math.floor(a.z)), `${a.x},${a.z}`).toBe(true)
        const o = originOf(2)
        expect(roomZoneAt(plan, 2, { x: o.x + a.x, z: o.z + a.z })).toBe(plan.staff!.zone)
        for (const b of plan.staff!.posts) expect(wayToPoint(plan, 2, { x: o.x + a.x, z: o.z + a.z }, { x: o.x + b.x, z: o.z + b.z }), `${a.x},${a.z} to ${b.x},${b.z}`).not.toBeNull()
      }
    }
  })
  test('is three to five of them, some behind the counter, and never more or fewer while they walk about', () => {
    const many = new Set<number>()
    for (let seed = 1; seed < 9; seed++) {
      const { staff, enter, run, o } = make(seed)
      enter()
      many.add(staff().length)
      expect(staff().length).toBeGreaterThanOrEqual(3)
      expect(staff().length).toBeLessThanOrEqual(5)
      const from = staff().map((s) => [s.x, s.z])
      run(60, () => {
        expect(staff().filter((s) => s.z - o().z < 30).length).toBeGreaterThanOrEqual(1)
        for (const s of staff()) expect(isFreeIn(PLAN, Math.floor(s.x - o().x), Math.floor(s.z - o().z))).toBe(true)
      })
      expect(staff().some((s, i) => Math.hypot(s.x - from[i][0], s.z - from[i][1]) > 1)).toBe(true)
      expect(staff().every((s) => s.hand === NO_SLOT)).toBe(true)
    }
    expect(many.size).toBeGreaterThan(1)
  })
  test('is there only while someone is, and is told of to who comes in', () => {
    const { w, p, staff, enter, run, news, at } = make()
    enter()
    const ids = staff().map((s) => s.id)
    expect(news.filter((n) => n.t === 'came' && n.player.isFolk)).toHaveLength(ids.length)
    at(29, 34)
    w.hear('a', { t: 'leave' })
    through(w, p)
    run(0.3)
    expect(staff()).toHaveLength(0)
    expect(news.filter((n) => n.t === 'went').map((n) => (n as { id: string }).id).sort()).toEqual(ids.sort())
  })
})

describe('a gun in hand in the shop', () => {
  test('is why no goods are shown, by which the window opens, until it is put away', () => {
    const { w, p, enter, at, run, each } = make()
    enter()
    at(9, 32.5), run(1)
    const answers = () => {
      each.length = 0
      w.hear('a', { t: 'act', fixture: 'counter' })
      run(0.1)
      return each.flatMap((m) => (m.t === 'shows' ? ['goods'] : m.t === 'no' ? [m.said[0]] : []))
    }
    expect(answers()).toEqual(['goods'])
    p.hand = 0
    run(0.3)
    expect(answers()).toEqual(['weat.no.staffRefuses'])
    p.hand = NO_SLOT
    run(6)
    expect(answers()).toEqual(['goods'])
  })
  test('is asked to be put away first, and nothing comes of it if it is', () => {
    const { p, enter, at, run, said, shots, staff } = make()
    enter()
    at(9, 32.5), run(1)
    p.hand = 0
    run(1.5)
    expect(said()).toEqual(['putAway'])
    expect(staff().every((s) => s.hand === 0)).toBe(true)
    p.hand = NO_SLOT
    run(6)
    expect(shots()).toBe(0)
    expect(p.health).toBe(100)
    expect(said()).toEqual(['putAway', 'thanks'])
    expect(staff().every((s) => s.hand === NO_SLOT)).toBe(true)
  })
  test('held on to is fired at, and takes some seconds to be the end of one', () => {
    const took: number[] = []
    for (let seed = 1; seed < 7; seed++) {
      const { p, enter, at, run, shots } = make(seed)
      enter()
      at(9, 32.5), run(1)
      p.hand = 0
      let s = 0
      run(40, () => void (p.isDown || (s += DT)))
      expect(p.isDown).toBe(true)
      expect(shots()).toBeGreaterThan(3)
      took.push(s)
    }
    expect(Math.min(...took)).toBeGreaterThan(4.5)
    expect(Math.max(...took)).toBeLessThan(20)
    console.log('fell after', took.map((s) => +s.toFixed(1)).join(' '))
  })
  test('put away under fire ends it', () => {
    const { p, enter, at, run, shots } = make()
    enter()
    at(9, 32.5), run(1)
    p.health = 1e6
    p.hand = 0
    run(8)
    expect(shots()).toBeGreaterThan(0)
    p.hand = NO_SLOT
    run(0.3)
    const n = shots()
    run(10)
    expect(shots()).toBe(n)
  })
  test('is no one’s business in the range, nor between the doors; nor is a knife in the shop', () => {
    const { p, enter, at, run, said } = make()
    enter()
    p.hand = 0
    at(12, 24.8), run(8)
    at(27, 29.5), run(8)
    p.hand = 1
    at(9, 32.5), run(8)
    expect(said()).toEqual([])
  })
  test('who comes in with one has longer', () => {
    const { p, enter, at, run, shots, said } = make()
    p.hand = 0
    enter()
    at(9, 32.5)
    run(3.4)
    expect(said()).toEqual(['putAway'])
    expect(shots()).toBe(0)
  })
  test('a gun just bought is not in one’s hand', () => {
    const { w, p, enter, at, run } = make()
    p.pack.fill(null)
    p.hand = 0
    p.coins = 1e6
    enter()
    at(9, 31.5)
    const buy = (kind: GearKind, q: Quality) => w.hear('a', { t: 'act', fixture: 'counter', ask: { kind, n: 1, q, price: priceAt(shopOf('reeds')!, kind, q) } })
    buy('pistolRounds', 0)
    for (const q of [0, 1, 2, 3, 4] as const) for (const kind of Object.keys(GUNS) as GunKind[]) if (!p.pack.some((s) => s && s.kind in GUNS)) buy(kind, q)
    run(1)
    if (p.pack[0] && p.pack[0].kind in GUNS) expect(p.hand).toBe(NO_SLOT)
    expect(p.pack.some((s) => s && s.kind in GUNS)).toBe(true)
  })
  test('whoever serves is heard to answer: one who comes, one who may not have it, and one who has', () => {
    const { w, p, enter, at, run, news, each } = make()
    p.pack.fill(null)
    p.coins = 0
    enter()
    at(9, 31.5)
    const answers = (ask?: Record<string, unknown>) => {
      news.length = 0
      w.hear('a', { t: 'act', fixture: 'counter', ask })
      run(0.2)
      return news.flatMap((n) => (n.t === 'talks' ? [[n.mood, n.said, n.to]] : []))
    }
    expect(answers()).toEqual([['greets', undefined, 'a']])
    // (The page asks again what a truck has brought.)
    expect(answers({})).toEqual([])
    const [[mood, said]] = answers({ talks: true })
    expect([mood, said]).toEqual(['asks', 'weat.talk.asks'])
    const rounds = { kind: 'pistolRounds', n: 1, q: 0, price: priceAt(shopOf('reeds')!, 'pistolRounds', 0) }
    each.length = 0
    expect(answers(rounds)).toEqual([['refuses', undefined, 'a']])
    expect(each.some((m) => m.t === 'no')).toBe(true)
    p.coins = 1e6
    expect(answers(rounds)).toEqual([['thanks', undefined, 'a']])
    // A shelf by itself has no one to answer.
    at(21.5, 32.5)
    news.length = 0
    w.hear('a', { t: 'act', fixture: 'clothing-vests' })
    run(0.2)
    expect(news.some((n) => n.t === 'talks')).toBe(false)
  })
})

describe('one of them harmed', () => {
  /** No shot takes anything of them, or, `is` false, the next does. */
  const undying = (p: Player, is = true) => Object.defineProperty(p, 'health', is ? { get: () => HEALTH_MAX, set() {}, enumerable: true, configurable: true } : { value: 1, writable: true, enumerable: true, configurable: true })
  /** Fires at the nearest of them until they are down, or for so long. */
  const fireAt = ({ w, p, staff, run }: ReturnType<typeof make>, s = 20) => {
    const [near] = staff().sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z))
    run(s, () => near.isDown || w.hear('a', { t: 'shoot', facing: Math.atan2(near.x - p.x, near.z - p.z) }))
    return near
  }
  test('is never forgiven while one is there, sells nothing, and remembers one who got away', () => {
    const t = make()
    const { w, p, enter, at, run, shots, said, each } = t
    enter()
    at(9, 32.5), run(0.5)
    undying(p)
    p.hand = 0
    expect(fireAt(t).isDown).toBe(true)
    p.hand = NO_SLOT
    const n = shots()
    run(12)
    expect(shots()).toBeGreaterThan(n)
    each.length = 0
    at(9, 31.5)
    w.hear('a', { t: 'act', fixture: 'counter' })
    run(0.2)
    expect(each.some((m) => m.t === 'no')).toBe(true)
    expect(each.some((m) => m.t === 'shows')).toBe(false)
    // Out, and in again.
    at(29, 34)
    w.hear('a', { t: 'leave' })
    through(w, p)
    w.hear('a', { t: 'here' })
    run(12)
    Object.assign(p, outOf(w.grid, w.indoors.doors[0]))
    enter()
    run(5)
    expect(p.inside).not.toBeNull()
    expect(said().at(-1)).toBe('getOut')
    const m = shots()
    run(5)
    expect(shots()).toBeGreaterThan(m)
  })
  test('takes more than a pistol holds, about ten of a carbine’s rounds, and two of the heaviest', () => {
    const hitsOf = (kind: GunKind) => {
      const { w, p, enter, staff } = make()
      enter()
      const [s] = staff()
      const { damage } = GUNS[kind]
      let n = 0
      while (!s.isDown && n < 99) w['struck'](s, p, damage, { x: 0, z: 0 }), n++
      return n
    }
    expect(hitsOf('pistol')).toBeGreaterThan(GUNS.pistol.holds)
    expect(hitsOf('ar15')).toBeGreaterThanOrEqual(10)
    expect(hitsOf('ar15')).toBeLessThanOrEqual(14)
    expect(hitsOf('m82')).toBe(2)
  })
  test('leaves their armour and gun, all worn, and a few rounds; and another comes in their place', () => {
    const t = make()
    const { w, p, enter, at, run, staff, pass } = t
    enter()
    const many = staff().length
    at(9, 32.5), run(0.5)
    undying(p)
    p.hand = 0
    const { id } = fireAt(t)
    const lies = [...w.drops.values()]
    expect(lies.map((d) => d.kind).sort()).toEqual(['ballisticHelmet', 'pistol', 'pistolRounds', 'plateCarrier'])
    for (const { kind, stack } of lies) {
      const lasts = lastsOf(gearOf(kind as GearKind))
      const { left } = stack as Stack
      if (lasts) expect(left! / lasts, kind).toBeGreaterThan(0), expect(left! / lasts, kind).toBeLessThan(0.46)
    }
    // (Whoever did it falls: they are even.)
    undying(p, false)
    run(20)
    expect(p.isDown).toBe(true)
    w.hear('a', { t: 'rise' })
    run(50)
    expect(staff().some((s) => s.id === id)).toBe(false)
    pass(300)
    Object.assign(p, outOf(w.grid, w.indoors.doors[0]))
    p.hand = NO_SLOT
    enter()
    run(1)
    expect(staff().filter((s) => !s.isDown)).toHaveLength(many)
  })
  test('players still do each other no harm there', () => {
    const { w, p, enter, at, join, run, o } = make()
    enter()
    const q = join('b')
    enter('b')
    at(12, 24.8)
    Object.assign(q, { x: o().x + 14, z: o().z + 24.8 })
    p.hand = 0
    run(3, () => w.hear('a', { t: 'shoot', facing: Math.PI / 2 }))
    expect(q.health).toBe(100)
  })
})

describe('the range', () => {
  test('a paper is struck where it is aimed at, at every distance; and is new again', () => {
    const { w, p, enter, at, news, run, o } = make()
    enter()
    p.hand = 0
    Object.assign(p.pack[0]!, { loaded: 15 })
    at(12.2, 24.6)
    const { slot } = p.inside!
    const lane = laneAt(slot, p)
    let holes = 0
    for (const far of FARS_M) {
      w.hear('a', { t: 'act', fixture: 'lanes-9', ask: { far } })
      const paper = paperAt(slot, lane, { far })
      expect(paper.z).toBeCloseTo(o().z + RANGE_D - far)
      const [dx, dz] = [paper.x - p.x, paper.z - p.z]
      // (So many, for a pistol strays.)
      for (let i = 0; i < 5; i++) w.hear('a', { t: 'shoot', facing: Math.atan2(dx, dz), rise: (paper.y - p.y - MUZZLE_H) / Math.hypot(dx, dz) }), run(0.5)
      const last = news.filter((n) => n.t === 'papers').at(-1) as Extract<News, { t: 'papers' }>
      expect(last.papers[0].slice(0, 2)).toEqual([lane, far])
      expect(last.papers[0][2].length).toBeGreaterThan(holes)
      holes = last.papers[0][2].length
      for (const [x, y] of last.papers[0][2]) expect(Math.abs(x) <= PAPER.w / 2 && Math.abs(y) <= PAPER.h / 2).toBe(true)
      Object.assign(p.pack[0]!, { loaded: 15 })
    }
    expect(w.indoors.infoOf(p)!.papers![0][2]).toHaveLength(holes)
    w.hear('a', { t: 'act', fixture: 'lanes-9' })
    expect(w.indoors.infoOf(p)!.papers![0][2]).toHaveLength(0)
  })
  test('nothing fired there goes through the wall into the shop, nor through a shut door', () => {
    const { w, p, enter, at, run, staff, news } = make()
    enter()
    p.hand = 0
    for (const [x, z] of [[12, 24.8], [28, 25.4]]) {
      at(x, z), run(0.5)
      const all = staff().map((s) => s.health)
      for (const s of staff()) w.hear('a', { t: 'shoot', facing: Math.atan2(s.x - p.x, s.z - p.z) }), run(0.5)
      expect(staff().map((s) => s.health)).toEqual(all)
    }
    for (const n of news) if (n.t === 'shoots') for (const [, , ez] of n.ends) expect(ez).toBeLessThan(originOf(p.inside!.slot).z + 28.1)
  })
})
