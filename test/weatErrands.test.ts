import { describe, expect, test } from 'vitest'
import { afterKill, afterWay, errandAct, wayBack } from '@/weat/errandActs'
import { GIVER_IDS, giverAt, doneOf, type Errand, ERRANDS_EVERY_MS, ERRANDS_MOST, endOf, offersOf, openOffers, renewErrand, roundOf, spotOf, SPOTS, type SpotId, wayOf } from '@/weat/errands'
import { World, type Player } from '@/weat/game'
import { type GearKind, newStack, PACK_SLOTS } from '@/weat/gear'
import { Grid, HEIGHT, isJoined } from '@/weat/grid'
import { Indoors } from '@/weat/indoors'
import { parkPlanes } from '@/weat/parkPlanes'
import { reachableNear } from '@/weat/rising'
import { ROOM_ACTS, type ActHost } from '@/weat/roomActs'
import { placeOfId, planOf } from '@/weat/rooms/all'
import { boxOf, goodsOf, priceAt, SHOPS } from '@/weat/shops'
import { survivorsLand } from '@/weat/shut'
import { solidsOf } from '@/weat/solids'
import { CRATE_COST, cratePay, CRATES_MOST, isIdle } from '@/weat/work'
import './weatEconomy'
import { VILLAGE } from './weatVillage'
import { wholeLand } from './weatWholeLand'

const NOW = Date.UTC(2026, 11, 23, 20)
const ROUNDS = Array.from({ length: 60 }, (_, i) => roundOf(NOW) + i)
const PLAYERS = ['a', 'b', 'c', 'd', 'e']
const EVERY = GIVER_IDS.flatMap((giver) => PLAYERS.flatMap((id) => ROUNDS.map((round) => offersOf(giver, id, round))))

/** Someone with who gives them out, and what is asked there. */
function at(giver = 'aid', p = { id: 'a', coins: 0, pack: Array.from({ length: PACK_SLOTS }, () => null) } as unknown as Player) {
  const [no, marks]: [string[], unknown[]] = [[], []]
  const host = { now: NOW, place: placeOfId(giver)!, fixture: {}, no: (t: string) => no.push(t), mark: (m: unknown) => marks.push(m), earn: (n: number) => void (p.coins += n), spent: () => {}, packNew: () => {}, ownNew: () => {} } as unknown as ActHost
  return { p, no, marks, host, ask: (what: Record<string, unknown>, now = NOW) => errandAct(p, what, { ...host, now }), offers: (now = NOW) => openOffers(giver, p.id, p.errandsTaken, roundOf(now)) }
}
const errand = (is: Errand['is'], giver = 'aid') => {
  const one = EVERY.flat().find((o) => o.is === is && o.giver === giver)!
  return { ...one, done: 0 } as Errand
}

describe('what is asked for', () => {
  test('is the same for whoever asks, another for each player and each half hour', () => {
    const of = (id: string, round: number) => JSON.stringify(offersOf('aid', id, round).map(({ id: _, ...o }) => o))
    expect(of('a', ROUNDS[0])).toBe(of('a', ROUNDS[0]))
    expect(new Set(ROUNDS.map((r) => of('a', r))).size).toBeGreaterThan(40)
    expect(new Set(PLAYERS.map((id) => of(id, ROUNDS[0]))).size).toBeGreaterThan(3)
  })
  test('is all four kinds in turn, each worth a coin or more, and one player’s half hour never a fortune', () => {
    expect(new Set(EVERY.flat().map((o) => o.is))).toEqual(new Set(['gather', 'clear', 'scout', 'carry']))
    for (const o of EVERY.flat()) expect(o.pay, JSON.stringify(o)).toBeGreaterThanOrEqual(5)
    const best = PLAYERS.flatMap((id) => ROUNDS.map((r) => GIVER_IDS.flatMap((b) => offersOf(b, id, r)).map((o) => o.pay).sort((a, b) => b - a).slice(0, ERRANDS_MOST).reduce((a, b) => a + b, 0)))
    expect(Math.max(...best)).toBeLessThan(3000)
  })
  test('never pays more for goods than any shop asks for them', () => {
    for (const o of EVERY.flat()) {
      if (o.is !== 'gather') continue
      const cheapest = Math.min(...SHOPS.filter((s) => goodsOf(s).includes(o.kind)).map((s) => priceAt(s, o.kind) / boxOf(o.kind)))
      expect(o.pay, o.kind).toBeLessThan(cheapest * o.n)
    }
  })
})

test('no one is sent where there is no way to', () => {
  for (const o of EVERY.flat()) {
    if (o.is === 'gather') continue
    expect(isJoined(giverAt(o.giver), o.is === 'carry' ? giverAt(o.to) : spotOf(o.spot)), o.id).toBe(true)
  }
})

describe('with who gives them out', () => {
  test('one is taken at a time, so many in a half hour; one given up does not come again', () => {
    const { p, ask, offers } = at()
    const first = offers()
    expect(first.length).toBeGreaterThan(1)
    for (let i = 0; i < ERRANDS_MOST; i++) {
      const [one] = offers()
      ask({ take: one.id })
      expect(p.errand?.id).toBe(one.id)
      ask({ take: first.find((o) => o.id !== one.id)!.id })
      expect(p.errand?.id).toBe(one.id)
      p.errand = null
      expect(offers().some((o) => o.id === one.id)).toBe(false)
    }
    expect(offers()).toEqual([])
    expect(openOffers('costco-gas', 'a', p.errandsTaken, roundOf(NOW))).toEqual([])
    expect(p.coins).toBe(0)
    expect(offers(NOW + ERRANDS_EVERY_MS).length).toBe(first.length)
  })
  test('one seen before the half hour was over is not to be had after', () => {
    const { p, no, ask, offers } = at()
    ask({ take: offers()[0].id }, NOW + ERRANDS_EVERY_MS)
    expect(p.errand).toBeUndefined()
    expect(no).toEqual(['weat.no.errandNew'])
  })
  test('the way to it is marked as it is taken; what is gathered may be anywhere', () => {
    for (const is of ['gather', 'clear', 'scout', 'carry'] as const) {
      const [id, round] = PLAYERS.flatMap((id) => ROUNDS.map((r) => [id, r] as const)).find(([id, r]) => offersOf('aid', id, r).some((o) => o.is === is))!
      const one = offersOf('aid', id, round).find((o) => o.is === is)!
      const { p, ask, marks } = at('aid', { ...at().p, id } as Player)
      ask({ take: one.id }, round * ERRANDS_EVERY_MS)
      expect(p.errand).toEqual({ ...one, done: 0 })
      expect(marks).toEqual(is === 'gather' ? [] : [wayOf(p.errand!, [], NOW)])
    }
  })
  test('one kept from when there were boards is whose it was', () => {
    const { giver, ...e } = errand('scout')
    expect(renewErrand({ ...e, board: giver } as never)).toEqual({ ...e, giver })
  })
  test('one kept that sends where there is nowhere to go any more is gone', () => {
    expect(renewErrand({ ...errand('scout'), spot: 'lexus' } as never)).toBeNull()
  })
  test('what is gathered is handed in where it was asked for, the plainest of it, and paid once', () => {
    const e = errand('gather') as Extract<Errand, { is: 'gather' }>
    const { p, ask } = at()
    p.errand = e
    p.pack[0] = { ...newStack(e.kind, NOW, 1), q: 2 }
    ask({ isDone: true })
    expect([p.coins, p.errand]).toEqual([0, e])
    p.pack[1] = newStack(e.kind, NOW, e.n)
    at('reeds', p).ask({ isDone: true })
    expect(p.coins).toBe(0)
    ask({ isDone: true })
    ask({ isDone: true })
    expect([p.coins, p.errand, p.pack[0]!.n, p.pack[1]]).toEqual([e.pay, null, 1, null])
  })
  test('what is spoiled does not count', () => {
    const e = { ...errand('gather'), kind: 'jerky' as GearKind, n: 1 } as Errand
    const pack = [newStack('jerky', NOW)]
    expect(doneOf(e, pack, NOW)).toBe(1)
    expect(doneOf(e, pack, pack[0].until! + 1)).toBe(0)
  })
  test('what is carried is handed in where it goes, and nowhere else', () => {
    const e = errand('carry')
    const { p, ask } = at()
    p.errand = e
    ask({ isDone: true })
    expect(p.coins).toBe(0)
    at(endOf(e), p).ask({ isDone: true })
    expect([p.coins, p.errand]).toEqual([e.pay, null])
  })
})

describe('out on one', () => {
  test('only those killed at the place count, until there are enough', () => {
    let e = errand('clear') as Extract<Errand, { is: 'clear' }>
    const spot = spotOf(e.spot)
    const p = () => ({ errand: e }) as Player
    expect(afterKill(p(), { x: spot.x + spot.r + 5, z: spot.z })).toBeNull()
    expect(afterWay(p(), spot)).toBeNull()
    for (let i = 1; i <= e.n; i++) {
      expect(wayBack(e, [], NOW)).toBeNull()
      e = afterKill(p(), spot) as typeof e
      expect(e.done).toBe(i)
    }
    expect(afterKill(p(), spot)).toBeNull()
    expect(wayBack(e, [], NOW)).toEqual(giverAt(e.giver))
  })
  test('a place is scouted by coming to it', () => {
    const e = errand('scout') as Extract<Errand, { is: 'scout' }>
    const spot = spotOf(e.spot)
    expect(afterWay({ errand: e } as Player, { x: spot.x + 60, z: spot.z })).toBeNull()
    expect(afterWay({ errand: e } as Player, spot)).toMatchObject({ done: 1 })
    expect(afterKill({ errand: e } as Player, spot)).toBeNull()
  })
  test('it is kept while one is away; what is carried is lost with one’s life, all else is not', () => {
    const make = () => new World({} as never, VILLAGE, undefined, () => 0.5, () => NOW, undefined, { isBuildable: false, hasRobots: false })
    for (const is of ['carry', 'gather'] as const) {
      const w = make()
      const p = w.join('a', 'a')
      Object.assign(p, { x: 47.5, z: 47.5, y: w.grid.floorUnder(47.5, 47.5, HEIGHT), sparedUntil: 0 })
      p.errand = errand(is)
      const kept = structuredClone(w.playerKept(p))
      expect(make().join('a', 'a', kept).errand).toEqual(p.errand)
      p.health = 1
      w.blast(p.x, p.y, p.z + 1, 3, null, { what: 'bomb', by: null })
      expect(p.isDown).toBe(true)
      expect(!!p.errand).toBe(is === 'gather')
    }
  })
})

describe('crates to be moved', () => {
  const act = (p: Player, does: 'talk' | 'haul' | 'stow', now = NOW, place = 'aid') => {
    const spent: number[] = []
    ROOM_ACTS[does](p, { works: true }, { now, place: { id: place }, packNew: () => {}, ownNew: () => {}, strain: (n: number) => spent.push(n), earn: (n: number) => void (p.coins += n), spent: () => {} } as unknown as ActHost)
    return spent
  }
  const isIdleTo = (p: Player, does: string, place = 'aid') => isIdle({ does }, { job: p.job ?? null, isLoaded: !!p.isLoaded }, place)
  test('only stand there until the work is taken, and at no other place then', () => {
    const { p } = at()
    expect(act(p, 'haul')).toEqual([])
    expect([p.isLoaded, isIdleTo(p, 'haul'), isIdleTo(p, 'stow')]).toEqual([undefined, true, true])
    act(p, 'talk')
    expect([p.job, isIdleTo(p, 'haul'), isIdleTo(p, 'stow'), isIdleTo(p, 'haul', 'costco-gas')]).toEqual(['aid', false, true, true])
    act(p, 'haul', NOW, 'costco-gas')
    expect(p.isLoaded).toBeFalsy()
    act(p, 'haul')
    expect([p.isLoaded, isIdleTo(p, 'haul'), isIdleTo(p, 'stow')]).toEqual([true, false, false])
    // (There is none at the gun shop.)
    const q = at('reeds').p
    act(q, 'talk', NOW, 'reeds')
    expect(q.job).toBeUndefined()
  })
  test('one at a time, each paid for where it is wanted, so many in a half hour; and with the last it is done', () => {
    const { p } = at()
    act(p, 'talk'), act(p, 'stow')
    expect(p.coins).toBe(0)
    for (let i = 0; i < CRATES_MOST; i++) expect(p.job).toBe('aid'), act(p, 'haul'), act(p, 'stow')
    expect([p.coins, p.isLoaded, p.job]).toEqual([CRATES_MOST * cratePay(), false, null])
    act(p, 'talk'), act(p, 'haul')
    expect([p.isLoaded, p.job]).toEqual([false, null])
    const next = NOW + ERRANDS_EVERY_MS
    act(p, 'talk', next)
    expect(act(p, 'haul', next)).toEqual([CRATE_COST])
    act(p, 'stow', next)
    expect(p.coins).toBe((CRATES_MOST + 1) * cratePay())
  })
  test('put back, it is paid for no more', () => {
    const { p } = at()
    act(p, 'talk'), act(p, 'haul'), act(p, 'haul'), act(p, 'stow')
    expect(p.coins).toBe(0)
  })
  test('given up from anywhere, as an errand is, the crate in hand put down; kept while one is away', () => {
    const make = () => new World({} as never, VILLAGE, undefined, () => 0.5, () => NOW, undefined, { isBuildable: false, hasRobots: false })
    const w = make()
    const p = w.join('a', 'a')
    Object.assign(p, { job: 'aid', isLoaded: true, errand: errand('gather') })
    expect(make().join('a', 'a', structuredClone(w.playerKept(p))).job).toBe('aid')
    w.hear('a', { t: 'quit', what: 'work' })
    expect([p.job, p.isLoaded, !!p.errand]).toEqual([null, false, true])
    w.hear('a', { t: 'quit', what: 'errand' })
    expect(p.errand).toBeNull()
  })
  test('bring in less than the least of the errands taken would', () => {
    const errands = EVERY.map((offers) => offers.reduce((sum, o) => sum + o.pay, 0))
    expect(CRATES_MOST * cratePay()).toBeLessThan(errands.reduce((a, b) => a + b, 0) / errands.length)
  })
  test('is put down for anything else done with one’s hands, and is seen meanwhile', () => {
    const w = new World({} as never, VILLAGE, undefined, () => 0.5, () => NOW, undefined, { isBuildable: false, hasRobots: false })
    const p = w.join('a', 'a')
    p.isLoaded = true
    expect(w.infoOf(p).holds).toBe('crate')
    w.hear('a', { t: 'me', x: p.x, y: p.y, z: p.z, facing: 0, isMoving: true, isRunning: true })
    expect([p.isLoaded, p.isRunning]).toEqual([true, false])
    w.hear('a', { t: 'hand', slot: 1 })
    expect(p.isLoaded).toBe(false)
  })
  test('stand wherever there are errands but at the gun shop’s, and where they go, away from them', () => {
    for (const id of GIVER_IDS.filter((b) => b !== 'reeds')) {
      const { fixtures } = planOf(id)
      const [from, to] = (['haul', 'stow'] as const).map((does) => fixtures.find((f) => f.does === does)!)
      expect(Math.hypot(from.x - to.x, from.z - to.z), id).toBeGreaterThan(8)
    }
  })
})

describe('on the land', async () => {
  const land = survivorsLand(parkPlanes(await wholeLand()))
  const grid = new Grid(land.chunk, solidsOf(land))
  const { outsNear } = new Indoors(land, { grid: () => grid } as never)
  const reached = (at: { x: number; z: number }) => {
    const steps = reachableNear(grid, land.roads, outsNear, at)
    for (;;) {
      const { done, value } = steps.next()
      if (done) return value
    }
  }
  test.each(Object.keys(SPOTS) as SpotId[])('%s can be come to, near enough to be there', (id) => {
    const spot = spotOf(id)
    const goal = reached(spot)
    expect(Math.hypot(goal.x - spot.x, goal.z - spot.z)).toBeLessThan(24)
    expect(afterWay({ errand: { is: 'scout', spot: id, n: 1, done: 0 } } as unknown as Player, goal)).not.toBeNull()
  }, 60_000)
  test.each(GIVER_IDS)('the one who gives them out at %s is in a room that is safe, behind a door there is a way to', (id) => {
    const plan = planOf(id)
    expect(plan.isSafe && plan.fixtures.filter((f) => f.giver).length === 1).toBe(true)
    const goal = reached(giverAt(id))
    expect(Math.hypot(goal.x - giverAt(id).x, goal.z - giverAt(id).z)).toBeLessThan(8)
  }, 60_000)
})
