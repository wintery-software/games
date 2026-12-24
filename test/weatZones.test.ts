import variant from '@jitl/quickjs-ng-wasmfile-release-sync'
import { beforeAll, describe, expect, test } from 'vitest'
import { levelMost, xpAt } from '@/weat/attributes'
import { HEALTH_MAX } from '@/weat/day'
import { PLAN, wayDowntown } from '@/weat/downtown'
import { World } from '@/weat/game'
import { HEIGHT, LAND_PARTS, PART_SIZE } from '@/weat/grid'
import LAND from '@/weat/land.json'
import { LANDMARKS } from '@/weat/landmarks'
import { Sandbox } from '@/weat/sandbox'
import { wayIn } from '@/weat/spot'
import { STAMINA } from '@/weat/stamina'
import { pace } from '@/weat/stats'
import { WALK } from '@/weat/walk'
import { shareOf, ROBOT_KINDS, ROBOT_LEVEL_MAX, robotOf } from '@/weat/robots'
import { RISING, isSteady, killsFor, levelIn, levelsOf, type Rises, ZONE_IDS, zoneAt, zoneOf, ZoneRises, type ZonesKept } from '@/weat/zones'
import { VILLAGE } from './weatVillage'

const DAY_MS = 24 * 3600_000
const NOON = Date.UTC(2026, 11, 21, 20)

describe('the zones', () => {
  test('cover all of the land', () => {
    const bare: string[] = []
    for (const [x0, z0] of LAND_PARTS) for (let x = 8; x < PART_SIZE; x += 16) for (let z = 8; z < PART_SIZE; z += 16) if (!zoneAt(x0 + x, z0 + z)) bare.push(`${x0 + x} ${z0 + z}`)
    expect(bare).toEqual([])
  })
  test('hold the places they are named for, and where each tells its levels', () => {
    const at = (id: string) => { const { to } = LANDMARKS.find((l) => l.id === id)!; return zoneAt(to.x, to.z) }
    for (const id of ['orlo', 'alba', 'aid']) expect(at(id), id).toBe('gateway')
    expect([at('police'), at('reeds'), at('costco-gas'), at('station')]).toEqual(['police', 'duane', 'crossroads', 'station'])
    for (const id of ZONE_IDS) expect(zoneAt(...(zoneOf(id).at as [number, number])), id).toBe(id)
  })
  test('where one lives, and comes in, is among the lowest and stands still', () => {
    const roads = LAND.parts.flatMap((p) => p.roads) as [number, number][]
    const isBegun = (road: number | null) => { const zone = zoneAt(...roads[road!])!; return isSteady(zone) && zoneOf(zone).to <= 2 }
    for (let i = 0; i < 50; i++) expect(isBegun(wayDowntown(roads))).toBe(true)
    // (Amid the airport, and by Reed's: the nearest street where one can begin.)
    for (const [x, z] of [[-500, -600], [-2200, -700], [5400, 100], [4700, 100]]) expect(isBegun(wayIn(roads, { x, z }))).toBe(true)
    expect(PLAN.places.length).toBeGreaterThan(8)
  })
  test('no robot of one is ever over its most, nor under its least', () => {
    for (const id of ZONE_IDS) {
      const { from, to, most = to } = zoneOf(id)
      expect(most).toBeLessThanOrEqual(ROBOT_LEVEL_MAX)
      expect(from).toBeLessThanOrEqual(to)
      expect([levelIn(id, {}, () => 0), levelIn(id, {}, () => 0.999)]).toEqual([from, to])
    }
  })
})

describe('how a zone rises', () => {
  const make = (kept: ZonesKept = {}) => {
    const at = { now: NOON }
    const told: Rises[] = []
    const rises = new ZoneRises(kept, { now: () => at.now, keep: () => {}, tell: (r) => void told.push(r) })
    const kill = (n: number, by: string, zone: (typeof ZONE_IDS)[number] = 'reed') => { for (let i = 0; i < n; i++) rises.count(zone, by) }
    return { at, told, rises, kill }
  }
  test('by what all have killed there, told once each time', () => {
    const { rises, told, kill } = make()
    kill(RISING.dailyMost, 'a')
    expect(rises.now).toEqual({})
    kill(RISING.dailyMost, 'b')
    expect(rises.now).toEqual({ reed: 1 })
    expect(levelsOf('reed', rises.now)).toEqual({ from: 6, to: 8 })
    expect(told).toHaveLength(1)
  })
  test('one player counts for so much a day, and alone never brings it up by more than one', () => {
    const { rises, at, kill } = make()
    let most = 0
    for (let day = 0; day < 60; day++) kill(500, 'a'), (most = Math.max(most, rises.now.reed ?? 0)), (at.now += DAY_MS)
    expect(most).toBe(1)
  })
  test('to its most and no farther, and comes down again with no one at it; one where levels stand still never', () => {
    const { rises, at, kill } = make()
    for (let i = 0; i < 60; i++) kill(RISING.dailyMost, `p${i}`), kill(RISING.dailyMost, `p${i}`, 'gateway')
    expect(rises.now).toEqual({ reed: 5 })
    at.now += RISING.halfDays * 24 * 3600_000
    rises.turn()
    expect(rises.now.reed).toBeLessThan(5)
    at.now += RISING.halfDays * 24 * 3600_000 * 8
    rises.turn()
    expect(rises.now).toEqual({})
  })
  test('kept, it goes on from where it was, what each has had counted that day too', () => {
    const one = make()
    one.kill(RISING.dailyMost, 'a'), one.kill(RISING.dailyMost, 'b')
    const two = make(structuredClone(one.rises.save()))
    expect(two.rises.now).toEqual({ reed: 1 })
    two.kill(500, 'a')
    expect(two.rises.save().reed!.kills).toBe(killsFor(1))
  })
})

describe('a robot of a higher level', () => {
  test('has more of all, but is no quicker than a survivor who runs, and kills none unhurt at a blow', () => {
    for (const kind of ROBOT_KINDS) {
      const [first, last] = [robotOf(kind), robotOf(kind, ROBOT_LEVEL_MAX)]
      expect(last.health).toBeGreaterThan(first.health * 2)
      // (What holds the wall round the land is no way to grow: it gives nothing.)
      if (kind === 'sentry') expect(last.xp).toBe(0)
      else expect(last.xp).toBeGreaterThan(first.xp * 2)
      // (Money is earned, not taken off the dead.)
      expect(last.dropChance).toBeLessThanOrEqual(1)
      expect(Math.max(last.damage, last.burst?.damage ?? 0) * 1.15).toBeLessThan(HEALTH_MAX)
      expect(last.v).toBeLessThan(pace({ pack: [], kg: 10, health: HEALTH_MAX, xp: 0, worn: {}, effects: {} }, STAMINA.mostMin).value * WALK.v * WALK.runTimes)
    }
  })
  test('one far under the player brings next to nothing', () => {
    expect([shareOf(1, 14), shareOf(5, 2), shareOf(20, 20)]).toEqual([1, 1, 1])
    expect(shareOf(7, 2)).toBeCloseTo(0.6)
    expect(shareOf(20, 2)).toBe(0.1)
    // Those of the last level are worth all they bring to any player.
    expect(shareOf(levelMost(), ROBOT_LEVEL_MAX)).toBe(1)
  })
})

describe('in the world', () => {
  let sandbox: Sandbox
  beforeAll(async () => void (sandbox = await Sandbox.make(variant)))
  const [X, Z] = [47.5, 47.5]
  const make = (kept?: ConstructorParameters<typeof World>[2]) => {
    const w = new World(sandbox, VILLAGE, kept, () => 0.5, () => NOON, undefined, { isBuildable: false, hasRobots: false })
    const p = w.join('a', '甲')
    Object.assign(p, { x: X, z: Z, y: w.grid.floorUnder(X, Z, HEIGHT), sparedUntil: 0 })
    const slay = (level: number) => w.horde.knock(w.horde.add('humanoid', X, p.y, Z + 1, { level, zone: 'airport' }), 9999, { x: 0, z: 0 }, 0, 'a')
    return { w, p, slay }
  }
  test('a kill brings what its level is worth, counts for its zone, and is kept', () => {
    const { w, p, slay } = make()
    slay(9)
    expect([p.xp, p.coins]).toEqual([robotOf('humanoid', 9).xp, 0])
    expect((w.save().zones as ZonesKept).airport!.kills).toBe(1)
    p.xp = xpAt(20)
    slay(9)
    expect(w.save().zones).toBeUndefined()
    const again = make({ zones: { airport: { kills: killsFor(2), at: NOON, day: 0, by: {} } } })
    expect(again.w.hello(again.p).rises).toEqual({ airport: 2 })
  })
})
