import variant from '@jitl/quickjs-ng-wasmfile-release-sync'
import { beforeAll, describe, expect, test } from 'vitest'
import { gearName, namePartsOf, stackName } from '@/weat/say'
import { World } from '@/weat/game'
import { nameOf } from '@/weat/brands'
import { addTo, GEAR_KINDS, gearIn, gearOf, isGraded, move, newStack, type Food, type Pack, PACK_SLOTS, roomFor, STACKS, type Weapon } from '@/weat/gear'
import { HEIGHT } from '@/weat/grid'
import { lootOf } from '@/weat/loot'
import type { News } from '@/weat/net'
import { PRICE_TIMES, QUALITIES, rollQuality, type Quality } from '@/weat/quality'
import { Sandbox } from '@/weat/sandbox'
import { priceRateOf } from '@/weat/priceRates'
import { broughtTo, goodsOf, priceAt, qualityOf, SHOPS, truckOf } from '@/weat/shops'
import './weatEconomy'
import { dropsOf } from '@/weat/robots'
import { VILLAGE } from './weatVillage'

let sandbox: Sandbox
beforeAll(async () => {
  sandbox = await Sandbox.make(variant)
})
const NOW = Date.UTC(2026, 11, 22, 20)
const seeded = (seed = 3) => () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32
const empty = (): Pack => Array<null>(PACK_SLOTS).fill(null)

describe('a quality', () => {
  test('names a thing, food in its own words', () => {
    const names = (kind: Parameters<typeof gearOf>[0]) => QUALITIES.map((q) => stackName({ kind, q }))
    expect(names('duckNeck')).toEqual(['鸭脖', '美味鸭脖', '招牌鸭脖', '极品鸭脖', '绝味鸭脖'])
    expect(names('katana')).toEqual(['武士刀', '稀有武士刀', '罕见武士刀', '传说武士刀', '不朽武士刀'])
    expect(stackName({ kind: 'pistol', q: 3 })).toBe(`传说 ${nameOf('Glock')} 19 手枪`)
    expect(QUALITIES.map((q) => stackName({ kind: 'parts', q }))).toEqual(['零件', '稀有零件', '罕见零件', '传说零件', '不朽零件'])
    // (The word alone is coloured.)
    expect(namePartsOf({ kind: 'duckNeck', q: 4 })).toEqual(['', '绝味', '鸭脖'])
    expect(namePartsOf({ kind: 'pistol', q: 3 })).toEqual(['', '传说', ` ${nameOf('Glock')} 19 手枪`])
    expect(namePartsOf({ kind: 'bat' })).toEqual(['', '', '棒球棍'])
    expect(namePartsOf({ kind: 'bandage' })).toEqual(['', '', gearName('bandage')])
  })
  test('makes a thing do more at each step, and changes nothing else of it', () => {
    for (const kind of GEAR_KINDS.filter(isGraded))
      for (const q of [1, 2, 3, 4] as const) {
        const [less, more] = [gearIn({ kind, q: (q - 1) as Quality }), gearIn({ kind, q })]
        if (more.is === 'food') {
          expect(more.health, kind).toBeGreaterThanOrEqual((less as Food).health)
          expect(more.stamina, kind).toBeGreaterThan((less as Food).stamina - (more.stamina < 10 ? 1 : 0))
          // (Raw, it makes one no more ill.)
          expect(more.gives?.poison, kind).toBe((gearOf(kind) as Food).gives?.poison)
          expect([more.roomDays, more.cures, more.kg]).toEqual([(less as Food).roomDays, (less as Food).cures, less.kg])
        } else if (more.is === 'material') expect({ ...more, name: '' }).toEqual({ ...less, name: '' })
        else {
          expect((more as Weapon).damage, kind).toBeGreaterThan((less as Weapon).damage)
          expect((more as Weapon).hits, kind).toBeGreaterThan((less as Weapon).hits)
          expect([(more as Weapon).everyS, more.kg]).toEqual([(less as Weapon).everyS, less.kg])
        }
      }
  })
  test('is had by weapons, guns, their parts and food alone', () => {
    for (const kind of ['bandage', 'cap', 'shells', 'water'] as const) expect(newStack(kind, NOW, 1, 4)).toEqual(newStack(kind, NOW, 1))
    expect(newStack('bat', NOW)).not.toHaveProperty('q')
    // What was kept before there was any is of the plainest.
    expect(gearIn({ kind: 'bat' })).toBe(gearOf('bat'))
  })
  test('comes the rarer the better it is, and the better with luck', () => {
    const share = (luck: number) => {
      const rnd = seeded()
      const n = [0, 0, 0, 0, 0]
      for (let i = 0; i < 40_000; i++) n[rollQuality(luck, rnd)]++
      return n.map((k) => k / 40_000)
    }
    const [plain, lucky] = [share(1), share(2)]
    expect(plain).toEqual([...plain].sort((a, b) => b - a))
    expect(plain[0]).toBeGreaterThan(0.68)
    expect(plain[4]).toBeGreaterThan(0)
    expect(plain[4]).toBeLessThan(0.01)
    for (const q of [1, 2, 3, 4]) expect(lucky[q]).toBeGreaterThan(plain[q])
  })
})

describe('in the pack', () => {
  test('only what is as good goes together', () => {
    const pack = empty()
    addTo(pack, newStack('jerky', NOW, 2))
    addTo(pack, newStack('jerky', NOW, 3, 2))
    addTo(pack, newStack('jerky', NOW, 1, 2))
    expect(pack.slice(0, 3).map((s) => s && [s.n, s.q ?? 0])).toEqual([[2, 0], [4, 2], null])
    move(pack, 0, 1)
    expect(pack.slice(0, 2).map((s) => [s!.n, s!.q ?? 0])).toEqual([[4, 2], [2, 0]])
    const full = Array.from({ length: PACK_SLOTS }, () => newStack('bat', NOW)) as Pack
    full[0] = newStack('jerky', NOW, STACKS.n - 6, 2)
    expect([roomFor(full, 'jerky', 2), roomFor(full, 'jerky')]).toEqual([6, 0])
  })
})

describe('in the world', () => {
  const [X, Z] = [47.5, 47.5]
  function make() {
    const w = new World(sandbox, VILLAGE, undefined, seeded(), () => NOW, undefined, { isBuildable: false, hasRobots: false })
    const p = w.join('a', '甲')
    Object.assign(p, { x: X, z: Z, y: w.grid.floorUnder(X, Z, HEIGHT), sparedUntil: 0, hand: 0 })
    p.pack.fill(null)
    w.drain()
    return { w, p, robot: () => w.horde.add('demolisher', X, p.y, Z + 1) }
  }
  test('a better weapon strikes harder; the best is never worn', () => {
    const lost = QUALITIES.map((q) => {
      const { w, p, robot } = make()
      p.pack[0] = newStack('bat', NOW, 1, q)
      const was = p.pack[0].left
      const z = robot()
      const { health } = z
      w.hear('a', { t: 'swing', facing: 0 })
      expect(p.pack[0]?.left).toBe(q === 4 ? undefined : was! - 1)
      return health - z.health
    })
    expect(lost[0]).toBeGreaterThan(0)
    expect(lost).toEqual([...new Set(lost)].sort((a, b) => a - b))
  })
  test('better food gives more', () => {
    const { w, p } = make()
    p.health = 10
    p.pack[0] = newStack('cheese', NOW, 1, 4)
    w.hear('a', { t: 'use', slot: 0 })
    for (let i = 0; i < 100; i++) w.tick(0.1)
    expect(p.health).toBeCloseTo(10 + (gearIn({ kind: 'cheese', q: 4 }) as Food).health, 0)
  })
  test('what is laid down is seen as it is, kept so, and taken up so', () => {
    const { w, p } = make()
    p.pack[0] = newStack('duckNeck', NOW, 2, 4)
    w.hear('a', { t: 'discard', slot: 0 })
    const { all } = w.drain()
    expect(all.news.find((n): n is Extract<News, { t: 'drop' }> => n.t === 'drop')?.drop).toMatchObject({ kind: 'duckNeck', n: 2, q: 4 })
    expect(w.hello(p).drops[0]).toMatchObject({ kind: 'duckNeck', q: 4 })
    p.x += 3
    for (let i = 0; i < 20; i++) w.tick(0.1)
    p.x -= 3
    p.pack[1] = newStack('duckNeck', NOW)
    p.z += 0.8
    for (let i = 0; i < 20; i++) w.tick(0.1)
    expect(p.pack.filter(Boolean).map((s) => [s!.n, s!.q ?? 0])).toEqual([[2, 4], [1, 0]])
  })
})

describe('what is come by', () => {
  test('is now and then better than plain, and never worn from the start past its own', () => {
    const rnd = seeded(5)
    const all = Array.from({ length: 1500 }, () => [...dropsOf('demolisher', NOW, rnd), ...lootOf('equipment', NOW, rnd), ...lootOf('shelf', NOW, rnd)]).flat()
    expect(new Set(all.map((s) => s.q ?? 0))).toEqual(new Set(QUALITIES))
    for (const s of all) {
      const gear = gearIn(s)
      if (gear.is !== 'weapon') continue
      if (s.q === 4) expect(s).not.toHaveProperty('left')
      else expect(s.left! > 0 && s.left! <= gear.hits, s.kind).toBe(true)
    }
  })
  test('in a shop it is one quality a truck, dearer and fewer the better it is', () => {
    const [shop] = SHOPS
    const seen = new Set<Quality>()
    for (const good of goodsOf(shop))
      for (let i = 0; i < 40; i++) {
        const truck = truckOf(NOW) + i
        const q = qualityOf(shop, good, truck)
        seen.add(q)
        if (!isGraded(good)) expect(q).toBe(0)
        expect(priceAt(shop, good, q) / priceAt(shop, good)).toBeCloseTo(PRICE_TIMES[q], 0)
        // (So much worth of a thing a truck brings goes by its price before the crisis: dearer times make nothing scarcer.)
        const before = priceAt(shop, good, q) / priceRateOf(good)
        if (q === 4) expect(broughtTo(shop, good, truck) * before).toBeLessThan(Math.max(1000, before + 1))
      }
    expect(seen).toEqual(new Set(QUALITIES))
  })
})
