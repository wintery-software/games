// The alliance's goals (weat/alliance.ts): what an engineer asks for and what it adds, once and only so much a day; what
// each stage does. (In the database: weatAllianceServer.test.ts.)

import { describe, expect, test } from 'vitest'

import { dailyMost, GOAL_IDS, GOALS, NEAR_R, nearR, POWERED, poweredAt, stageAt, stageItem, stagesOf } from '@/weat/alliance'
import { errandAct } from '@/weat/errandActs'
import { type Errand, GIVER_IDS, giverAt, giverOf, offersOf, openOffers, roundOf, spotOf, wayOf } from '@/weat/errands'
import { World } from '@/weat/game'
import { GEAR_KINDS, gearOf, isSupply, newPack, newStack, PACK_SLOTS } from '@/weat/gear'
import { isJoined } from '@/weat/grid'
import { placeOfId } from '@/weat/rooms/all'
import { ALLIANCE_ID } from '@/weat/rooms/sites'
import { goodsOf, SHOPS } from '@/weat/shops'
import { dateAt } from '@/weat/sun'
import { ZONE_IDS } from '@/weat/zones'
import { ECONOMY } from './weatEconomy'
import { VILLAGE } from './weatVillage'

const NOW = Date.UTC(2026, 11, 24, 20)
const DAY = 24 * 3600_000
const NONE = { power: 0, comms: 0, network: 0, training: 0 }
const EVERY = GOAL_IDS.flatMap((goal) => ['a', 'b', 'c', 'd'].flatMap((id) => [0, 1, 2, 3, 4, 5].flatMap((i) => offersOf(giverOf(ALLIANCE_ID, { engineer: goal }), id, roundOf(NOW) + i))))

describe('how far a goal is', () => {
  test('is told by its points and what each stage takes', () => {
    expect([0, 99, 100, 250, 299, 300, 900].map((n) => stageAt('power', n, [100, 200]))).toEqual([
      { stage: 0, done: 0, n: 100 },
      { stage: 0, done: 99, n: 100 },
      { stage: 1, done: 0, n: 200 },
      { stage: 1, done: 150, n: 200 },
      { stage: 1, done: 199, n: 200 },
      { stage: 2, done: 200, n: 200 },
      { stage: 2, done: 200, n: 200 },
    ])
  })
  test('has what every stage takes in the database, and lights every zone once', () => {
    for (const goal of GOAL_IDS) for (let i = 1; i <= GOALS[goal]; i++) expect(ECONOMY[''][stageItem(goal, i)], `${goal} ${i}`).toBeGreaterThan(0)
    expect(POWERED).toHaveLength(GOALS.power)
    expect(POWERED.flat().sort()).toEqual([...ZONE_IDS].sort())
    expect([...poweredAt(1)]).toEqual([...POWERED[0]])
    expect([nearR(0), nearR(2)]).toEqual([NEAR_R, NEAR_R + 500])
  })
})

describe('what the engineers ask for', () => {
  test('is worth points and no coins, may be come by, and is within reach', () => {
    expect(GIVER_IDS).not.toContain(ALLIANCE_ID)
    expect(new Set(EVERY.map((o) => o.is))).toEqual(new Set(['gather', 'clear', 'scout']))
    for (const o of EVERY) {
      expect([o.pay, o.points! > 0], o.id).toEqual([0, true])
      if (o.is === 'gather') expect(isSupply(gearOf(o.kind)), o.kind).toBe(true)
      else if (o.is !== 'carry') expect(isJoined(giverAt(o.giver), spotOf(o.spot)), o.id).toBe(true)
    }
  })
  test('is in no shop', () => {
    for (const kind of GEAR_KINDS.filter((k) => isSupply(gearOf(k)))) expect(SHOPS.filter((s) => goodsOf(s).includes(kind)), kind).toEqual([])
  })
})

/** Someone in a world where all is known, with an engineer. */
function withEngineer(goal: (typeof GOAL_IDS)[number] = 'power', kept?: Record<string, unknown>, time = { now: NOW }) {
  const w = new World({} as never, VILLAGE, kept, () => 0.5, () => time.now, undefined, { isBuildable: false, hasRobots: false })
  w.setEconomy(ECONOMY)
  const p = w.join('a', 'A')
  const no: string[] = []
  const host = () => ({ now: time.now, place: placeOfId(ALLIANCE_ID)!, fixture: { engineer: goal }, no: (t: string) => no.push(t), mark: () => {}, earn: (n: number) => (p.coins += n), packNew: () => {}, ownNew: () => {}, dailyMost: (w as unknown as { dailyMost: number }).dailyMost, contribute: (g: typeof goal, n: number) => (w as unknown as { contribute: (...a: unknown[]) => void }).contribute(p, g, n) }) as never
  const giver = giverOf(ALLIANCE_ID, { engineer: goal })
  return { w, p, no, time, giver, ask: (what: Record<string, unknown>) => errandAct(p, what, host()) }
}
const notes = (w: World) => w.drain().each.flatMap(({ msg }) => (msg.t === 'note' ? [msg.said[0]] : []))

describe('with an engineer', () => {
  test('goods handed in are gone, and add to the goal instead of paying', () => {
    const { w, p, giver, ask } = withEngineer()
    p.pack = Array.from({ length: PACK_SLOTS }, () => null)
    const e = EVERY.find((o) => o.is === 'gather' && o.giver === giver) as Extract<Errand, { is: 'gather' }>
    p.errand = { ...e, done: 0 }
    p.pack[0] = newStack(e.kind, NOW, e.n)
    ask({ isDone: true })
    ask({ isDone: true })
    expect([p.coins, p.errand, p.pack[0], p.gave]).toEqual([0, null, null, { day: dateAt(NOW), today: { power: e.points }, all: { power: e.points } }])
    expect([...w.given.values()]).toEqual([{ id: 'a', goal: 'power', day: dateAt(NOW), points: e.points }])
    expect(w.playerKept(p).gave).toEqual(p.gave)
  })
  test('so much a day, whatever the goals, and again the next', () => {
    const time = { now: NOW }
    const { p, no, giver, ask } = withEngineer('comms', undefined, time)
    p.gave = { day: dateAt(NOW), today: { power: dailyMost(0) - 1 }, all: { power: 500 } }
    const scout = { ...EVERY.find((o) => o.is === 'scout' && o.giver === giver)! } as Errand
    p.errand = { ...scout, done: scout.n }
    ask({ isDone: true })
    expect(p.gave.today).toEqual({ power: dailyMost(0) - 1, comms: 1 })
    const [offer] = openOffers(giver, p.id, p.errandsTaken, roundOf(NOW))
    ask({ take: offer.id })
    expect([p.errand, no]).toEqual([null, ['weat.no.gaveAll']])
    // (Done, but nothing more may be added: it is not lost.)
    p.errand = { ...scout, done: scout.n }
    ask({ isDone: true })
    expect(p.errand).toBeTruthy()
    time.now += DAY
    ask({ isDone: true })
    expect(p.gave).toEqual({ day: dateAt(NOW + DAY), today: { comms: scout.points }, all: { power: 500, comms: 1 + scout.points! } })
  })
  test('may have more added in a day with each stage of the network', () => {
    const { w, p, giver, ask } = withEngineer('network')
    p.gave = { day: dateAt(NOW), today: { power: dailyMost(0) }, all: { power: 500 } }
    const scout = EVERY.find((o) => o.is === 'scout' && o.giver === giver)! as Errand
    p.errand = { ...scout, done: scout.n }
    ask({ isDone: true })
    expect(p.errand).toBeTruthy()
    w.setGoals({ points: { ...NONE, network: stagesOf('network')[0] }, model: 'M' })
    expect(dailyMost(1)).toBeGreaterThan(dailyMost(0))
    ask({ isDone: true })
    expect([p.errand, p.gave.today.network]).toEqual([null, scout.points])
  })
  test('the way there leads to the centre', () => {
    const { p, giver } = withEngineer()
    const scout = EVERY.find((o) => o.is === 'scout' && o.giver === giver)! as Errand
    p.errand = { ...scout, done: scout.n }
    expect(wayOf(p.errand, newPack(NOW), NOW)).toEqual(giverAt(giver))
  })
})

describe('what everyone together has done', () => {
  test('is told to all once a stage is done, and not as the world begins', () => {
    const { w } = withEngineer()
    w.setGoals({ points: { ...NONE, power: stagesOf('power')[0] }, model: 'M' })
    expect([notes(w), w.completed]).toEqual([[], []])
    w.setGoals({ points: { ...NONE, power: stagesOf('power')[0], comms: stagesOf('comms')[0] } })
    expect([notes(w), w.completed]).toEqual([['weat.alliance.done.comms'], [{ goal: 'comms', stage: 1 }]])
    w.setGoals({ model: 'N' })
    w.setEconomy({ ...ECONOMY, '': { ...ECONOMY[''], 'alliance/dailyMost': 50 } })
    expect(notes(w)).toEqual(['weat.alliance.new.model', 'weat.alliance.new.daily'])
    w.setEconomy(ECONOMY)
  })
  test('has what is said near by heard farther off with each stage of the links', () => {
    const { w, p } = withEngineer()
    const b = w.join('b', 'B')
    const hears = () => (w.drain(), w.hear('a', { t: 'chat', channel: 'near', text: '嗨' }), w.drain().each.filter(({ msg }) => msg.t === 'chat').map(({ to }) => to))
    b.x = p.x + NEAR_R + 200
    b.z = p.z
    expect(hears()).toEqual(['a'])
    w.setGoals({ points: { ...NONE, comms: stagesOf('comms')[0] }, model: 'M' })
    expect(hears()).toEqual(['a', 'b'])
  })
  test('is kept until the database has it, what was added meanwhile too', () => {
    const { w, p } = withEngineer()
    const add = (n: number) => (w as unknown as { contribute: (...a: unknown[]) => void }).contribute(p, 'power', n)
    add(10)
    const first = [...w.given.values()]
    add(5)
    w.written(first)
    expect([...w.given.values()].map((c) => c.points)).toEqual([15])
    const kept = Object.fromEntries([...w.given].map(([key, c]) => [`given:${key}`, c]))
    expect(withEngineer('power', kept).w.given).toEqual(w.given)
    w.written([...w.given.values()])
    expect(w.given.size).toBe(0)
  })
})
