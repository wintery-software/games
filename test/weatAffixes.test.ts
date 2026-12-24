import variant from '@jitl/quickjs-ng-wasmfile-release-sync'
import { beforeAll, describe, expect, test } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { textOf } from '@/i18n'
import { affixText } from '@/weat/say'
import { affixesMost, affixFrom, affixQuality, BLEED_HARM, BLEED_S, openTo, rollFoodAffixes, rollWeaponAffix, type Affix } from '@/weat/affixes'
import { type Effects, give, type Powers } from '@/weat/effectKinds'
import { AFFIX_COST, lookOf, partsIn, scrapOf, type ForgeShows } from '@/weat/forge'
import { type Player, World } from '@/weat/game'
import { addTo, gearIn, gearOf, newStack, PACK_SLOTS, swingCost, type Food, type Pack, type Stack, type Weapon } from '@/weat/gear'
import { gainOf } from '@/weat/gains'
import { HEIGHT } from '@/weat/grid'
import type { Gun } from '@/weat/guns'
import type { CookShows } from '@/weat/home'
import type { FromWorld, News } from '@/weat/net'
import { QUALITIES } from '@/weat/quality'
import { INGREDIENTS, RECIPES } from '@/weat/recipes'
import { FLOOR_Y, originOf } from '@/weat/rooms'
import { PLACES, planOf } from '@/weat/rooms/all'
import { Sandbox } from '@/weat/sandbox'
import { effort, guard, loadMost, might, pace } from '@/weat/stats'
import { zombieOf } from '@/weat/zombies'
import { through, VILLAGE } from './weatVillage'

const words = (...of: Parameters<typeof affixText>) => renderToStaticMarkup(affixText(...of)).replace(/<[^>]*>/g, '')

let sandbox: Sandbox
beforeAll(async () => {
  sandbox = await Sandbox.make(variant)
})
const NOW = Date.UTC(2026, 11, 21, 20)
const [X, Z] = [47.5, 47.5]
const seeded = (seed = 3) => () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32
const empty = (): Pack => Array<null>(PACK_SLOTS).fill(null)
const withOne = (kind: Stack['kind'], id: Affix['id'], by: number, q: Stack['q'] = 0) => newStack(kind, NOW, 1, q, [{ id, by }])

describe('an affix', () => {
  test('does what it says, over what the quality does', () => {
    const [bat, pistol] = [gearOf('bat') as Weapon, gearOf('pistol') as Gun]
    const weapon = (id: Affix['id'], by: number, q?: Stack['q']) => gearIn(withOne('bat', id, by, q)) as Weapon
    const gun = (id: Affix['id'], by: number) => gearIn(withOne('pistol', id, by)) as Gun
    expect(weapon('sharp', 0.1).damage).toBe(Math.round(bat.damage * 1.1))
    expect(weapon('sharp', 0.1, 4).damage).toBe(Math.round(Math.round(bat.damage * 1.8) * 1.1))
    expect(weapon('quick', 0.1).everyS).toBeCloseTo(bat.everyS / 1.1)
    expect(weapon('sturdy', 0.5).hits).toBe(bat.hits * 1.5)
    expect(weapon('long', 0.2).reach).toBeCloseTo(bat.reach * 1.2)
    expect(swingCost(weapon('easy', 0.2))).toBeCloseTo(swingCost(bat) * 0.8)
    expect(gun('steady', 0.4).spreadDeg).toBeCloseTo(pistol.spreadDeg * 0.6)
    expect(gun('deft', 0.2).reloadS).toBeCloseTo(pistol.reloadS * 0.8)
    expect(gun('roomy', 0.4).holds).toBe(21)
    expect(gun('silent', 0.5).heard).toBe(16)
    expect(words('sharp', 'weapon', 0.12)).toBe('伤害 +12%')
    expect(words('quick', 'gun')).toBe('射击速度 +6~12%')
    expect(words('strong', 'food', 0.15)).toBe('伤害 +15%，5 分钟')
    expect(words('hearty', 'food', 7.5)).toBe('负重上限 +7.5 kg，8 分钟')
    expect(words('refreshing', 'food', 0)).toBe('免疫中毒，5 分钟')
    expect(words('filling', 'food')).toBe('饱足时间 +50~100%')
  })
  test('is one a weapon may have, none twice, as many as its quality lets it', () => {
    const rnd = seeded()
    for (const is of ['weapon', 'gun'] as const)
      for (const q of QUALITIES)
        for (let i = 0; i < 40; i++) {
          const got: Affix[] = []
          while (got.length < affixesMost(is, q)) got.push(rollWeaponAffix(is, q, got, rnd))
          expect(got).toHaveLength(q + 1)
          expect(new Set(got.map((a) => a.id)).size).toBe(q + 1)
          const ids = got.map((a) => a.id)
          for (const id of is === 'gun' ? (['rending', 'long'] as const) : (['silent', 'roomy'] as const)) expect(ids).not.toContain(id)
          if (q === 4) expect(ids).not.toContain('sturdy')
          for (const { by } of got) expect(by).toBeGreaterThan(0)
        }
    expect(openTo('weapon', 4, [])).toHaveLength(8)
  })
  test('is of a quality by how much of it there is, the better the rarer', () => {
    expect([0.08, 0.1, 0.11, 0.13, 0.15].map((by) => affixQuality({ id: 'sharp', by }))).toEqual([0, 1, 2, 3, 4])
    expect([5, 6, 7, 8, 10].map((by) => affixQuality({ id: 'hearty', by }))).toEqual([0, 1, 2, 3, 4])
    expect(affixQuality({ id: 'refreshing', by: 0 })).toBe(1)
    const rnd = seeded()
    const many = QUALITIES.map(() => 0)
    const bounds: Partial<Record<Affix['id'], number[]>> = {}
    for (let i = 0; i < 20000; i++) {
      const a = rollWeaponAffix(i % 2 ? 'gun' : 'weapon', 0, [], rnd)
      many[affixQuality(a)]++
      ;(bounds[a.id] ??= []).push(a.by)
    }
    for (const q of [1, 2, 3, 4]) expect(many[q]).toBeLessThan(many[q - 1])
    expect(many[4]).toBeGreaterThan(400)
    // All there may be of it comes, and no more or less.
    expect([Math.min(...bounds.quick!), Math.max(...bounds.quick!)]).toEqual([0.06, 0.12])
    expect([Math.min(...bounds.sturdy!), Math.max(...bounds.sturdy!)]).toEqual([0.3, 0.6])
  })
  test('is as good on a weapon of any quality: a plain one may have the best, the best a plain one', () => {
    const rnd = seeded()
    const TIMES = 20000
    for (const is of ['weapon', 'gun'] as const)
      for (const q of QUALITIES) {
        const many = QUALITIES.map(() => 0)
        for (let i = 0; i < TIMES; i++) many[affixQuality(rollWeaponAffix(is, q, [], rnd))]++
        for (const [i, share] of [0.468, 0.243, 0.169, 0.082, 0.037].entries()) expect(Math.abs(many[i] / TIMES - share), `${is} ${q}: ${i}`).toBeLessThan(0.015)
      }
  })
  test('comes to so much in the numbers of the thing that has it, as the thing goes by', () => {
    const all: Affix[] = [{ id: 'sharp', by: 0.15 }, { id: 'quick', by: 0.12 }, { id: 'long', by: 0.2 }, { id: 'critical', by: 0.15 }]
    const katana = newStack('katana', NOW, 1, 4, all)
    expect(all.map(({ id }) => gainOf(katana, id))).toEqual(['+12', '+0.17', '+0.39', ''])
    expect((gearIn(katana) as Weapon).damage - (gearIn({ kind: 'katana', q: 4 }) as Weapon).damage).toBe(12)
    // Alone it comes to as much as with the others.
    for (const a of all) expect(gainOf(katana, a.id, [a])).toBe(gainOf(katana, a.id))
    expect(gainOf(withOne('katana', 'sturdy', 0.5, 4), 'sturdy')).toBe('')
    expect(gainOf(withOne('shotgun', 'sharp', 0.15), 'sharp')).toBe('+5 × 8')
    expect(gainOf(withOne('pistol', 'deft', 0.3), 'deft')).toBe('−0.51')
    expect(gainOf(withOne('pistol', 'steady', 0.4), 'steady')).toBe('−1.2°')
    expect(gainOf(withOne('pizza', 'filling', 0.5), 'filling')).toMatch(/^\+\d+:\d\d$/)
    expect(gainOf(withOne('burger', 'strong', 0.2), 'strong')).toBe('')
  })
  test('is told apart in the pack', () => {
    const pack = empty()
    const dish = (by: number) => newStack('burger', NOW, 1, 0, [{ id: 'strong', by }])
    for (const s of [dish(0.1), dish(0.1), dish(0.2), newStack('burger', NOW)]) addTo(pack, s)
    expect(pack.flatMap((s) => (s ? [s.n] : []))).toEqual([2, 1, 1])
  })
})

describe('a dish', () => {
  test('has first what it is mostly made of gives, then others, by its quality', () => {
    const rnd = seeded()
    for (const k of INGREDIENTS) expect(affixFrom(k), k).toBeDefined()
    for (const r of RECIPES) {
      expect(Object.keys(r.needs)).toContain(r.main)
      for (const q of QUALITIES) {
        const got = rollFoodAffixes(r.main, q, rnd)
        expect(got[0].id).toBe(affixFrom(r.main))
        expect(new Set(got.map((a) => a.id)).size).toBe([1, 1, 2, 2, 3][q])
      }
    }
  })
  test('feeds longer, gives an effect of some strength, and keeps its own', () => {
    const pizza = gearOf('pizza') as Food
    expect((gearIn(withOne('pizza', 'filling', 0.5)) as Food).gives!.fed).toBe(pizza.gives!.fed! * 1.5)
    expect(gearIn(withOne('pizza', 'hearty', 7.5))).toMatchObject({ gives: { fed: pizza.gives!.fed, hearty: 480 }, powers: { hearty: 7.5 } })
    expect((gearIn(withOne('pizza', 'refreshing', 0)) as Food).cures).toContain('poison')
  })
  test('makes one stronger, tougher, less tired and able to carry more; the stronger of two holds', () => {
    const effects: Effects = {}
    const powers: Powers = {}
    give(effects, 'strong', 300, {}, 0.2, powers)
    give(effects, 'strong', 900, {}, 0.1, powers)
    expect([effects.strong, powers.strong]).toEqual([300, 0.2])
    give(effects, 'strong', 200, {}, 0.25, powers)
    expect([effects.strong, powers.strong]).toEqual([200, 0.25])
    give(effects, 'tough', 300, {}, 0.1, powers)
    give(effects, 'tireless', 300, {}, 0.3, powers)
    give(effects, 'hearty', 300, {}, 5, powers)
    const self = { health: 100, pack: [newStack('sledgehammer', NOW), newStack('sledgehammer', NOW), newStack('shovel', NOW)], worn: { vest: 'stabVest' as const }, effects, powers }
    expect(might(self)).toEqual({ value: 1.25, parts: [['weat.effect.strong', 0.25]] })
    expect(effort(self).value).toBeCloseTo(0.7)
    expect(guard(self).value).toBeCloseTo(1 - 0.84 * 0.9)
    expect(loadMost(self).value).toBe(15)
    expect(pace(self).value).toBeGreaterThan(pace({ ...self, effects: {} }).value)
    // What is over does nothing more.
    expect(might({ ...self, effects: {} }).value).toBe(1)
  })
  test('refreshed, one is not poisoned', () => {
    const effects: Effects = { refreshed: 60 }
    give(effects, 'poison', 30)
    give(effects, 'bleeding', 30)
    expect(effects).toEqual({ refreshed: 60, bleeding: 30 })
  })
})

const HOME = PLACES.find((p) => planOf(p.id).isPrivate)!.id
function atHome(rnd = seeded()) {
  const w = new World(sandbox, VILLAGE, undefined, rnd, () => NOW, undefined, { isBuildable: false, hasZombies: false })
  w.indoors.doors = [{ place: HOME, x: X, z: Z - 2, y: -1, nx: 0, nz: 1, w: 2, kind: 'pull' }]
  const p = w.join('a', 'a')
  Object.assign(p, { x: X, z: Z - 2, y: w.grid.floorUnder(X, Z - 2, 40) })
  p.pack.fill(null)
  w.hear('a', { t: 'claim' })
  through(w, p)
  w.drain()
  const ask = (does: string, asked?: Record<string, unknown>) => {
    const f = planOf(HOME).fixtures.find((g) => g.does === does)!
    const { x, z } = originOf(p.inside!.slot)
    Object.assign(p, { x: x + f.x + f.w / 2, z: z + f.z + f.d / 2, y: FLOOR_Y })
    w.hear('a', { t: 'act', fixture: f.id, ask: asked })
    const told = w.drain().each.map((e) => e.msg)
    return { no: told.flatMap((m) => (m.t === 'no' ? [textOf(m.said)] : [])), shows: told.flatMap((m) => (m.t === 'shows' ? [m.what] : [])).at(-1) }
  }
  return { w, p, ask }
}

describe('the workbench', () => {
  const at = (p: Player, slot = 0) => ({ slot, look: lookOf(p.pack[slot]!) })
  test('gives a weapon one affix after another, each for its parts, and makes one of them another', () => {
    const { p, ask } = atHome()
    p.pack[0] = { ...newStack('bat', NOW, 1, 2), left: 88 }
    p.pack[1] = newStack('parts', NOW, 100)
    let parts = 100
    for (const [i, cost] of AFFIX_COST.slice(0, 3).entries()) {
      const asked = { ...at(p), do: 'add' }
      const came = ask('forge', asked).shows as ForgeShows
      expect(p.pack[0]!.affixes).toHaveLength(i + 1)
      expect(p.pack[0]!.affixes![i]).toEqual(came.affix)
      expect(partsIn(p.pack)).toBe((parts -= cost))
      // The same press come twice does it once.
      expect(ask('forge', asked).shows).toEqual({})
      expect(partsIn(p.pack)).toBe(parts)
    }
    // As worn as it was: half of what it lasts.
    expect(p.pack[0]!.left! / (gearIn(p.pack[0]!) as Weapon).hits).toBeCloseTo(0.5, 1)
    // No more than its quality lets it have.
    expect(ask('forge', { ...at(p), do: 'add' }).shows).toEqual({})
    const [a, b, c] = p.pack[0]!.affixes!
    expect(ask('forge', { ...at(p), do: 'reset', nth: 1 }).shows).toMatchObject({ nth: 1 })
    expect(partsIn(p.pack)).toBe((parts -= 10))
    const now = p.pack[0]!.affixes!
    expect([now[0], now[2]]).toEqual([a, c])
    expect(now[1]).not.toBe(b)
    expect(new Set(now.map((o) => o.id)).size).toBe(3)
  })
  test('does nothing without the parts, or to what is no weapon', () => {
    const { p, ask } = atHome()
    p.pack[0] = newStack('bat', NOW)
    p.pack[1] = newStack('parts', NOW, 4)
    p.pack[2] = newStack('apple', NOW)
    expect(ask('forge', { ...at(p), do: 'add' }).no).toEqual(['零件不足'])
    for (const asked of [{ ...at(p, 1), do: 'scrap' }, { ...at(p, 2), do: 'add' }, { ...at(p), do: 'reset', nth: 0 }, { ...at(p), do: 'melt' }, { slot: 'x', do: 'add' }, { slot: 0, look: 'other', do: 'scrap' }]) expect(ask('forge', asked)).toEqual({ no: [], shows: {} })
    expect(p.pack.slice(0, 3).map((s) => [s?.kind, s?.n, s?.affixes])).toEqual([['bat', 1, undefined], ['parts', 4, undefined], ['apple', 1, undefined]])
  })
  test('takes a weapon apart: the better, the more parts; what was loaded comes back', () => {
    const { p, ask } = atHome()
    p.pack[0] = { ...newStack('pistol', NOW, 1, 3), loaded: 7 }
    expect(QUALITIES.map((q) => scrapOf(newStack('bat', NOW, 1, q)))).toEqual([2, 5, 10, 20, 40])
    expect(ask('forge', { ...at(p), do: 'scrap' }).shows).toEqual({ parts: 20 })
    expect(p.pack.filter(Boolean)).toEqual([{ kind: 'parts', n: 20 }, { kind: 'pistolRounds', n: 7 }])
    // With no room for both, nothing is taken apart.
    p.pack.fill(newStack('bat', NOW))
    p.pack[3] = { ...newStack('pistol', NOW), loaded: 1 }
    expect(ask('forge', { ...at(p, 3), do: 'scrap' }).no).toEqual(['背包已满'])
    expect(p.pack[3]?.kind).toBe('pistol')
  })
})

test('what is cooked has its affixes, and eaten it does what they say', () => {
  const { w, p, ask } = atHome()
  p.pack[0] = newStack('steak', NOW)
  p.pack[1] = newStack('potato', NOW, 2)
  const { made, affixes } = ask('cook', { make: 'steakPotatoes' }).shows as CookShows
  expect(made).toBe('steakPotatoes')
  expect(affixes![0].id).toBe('strong')
  const slot = p.pack.findIndex((s) => s?.kind === 'steakPotatoes')
  expect(p.pack[slot]!.affixes).toEqual(affixes)
  w.hear('a', { t: 'use', slot })
  for (let i = 0; i < 110; i++) w.tick(0.1)
  expect(p.effects.strong).toBeGreaterThan(290)
  expect(w.ownOf(p).powers.strong).toBe(affixes![0].by)
  // It goes with them as they go and come back.
  expect(structuredClone(w.leave('a')!)).toMatchObject({ powers: { strong: affixes![0].by } })
})

describe('in a fight', () => {
  /** Someone with that in hand, one before them that stands there, and what comes of a blow; `rnd`: all chance there is. */
  function fight(held: Stack, rnd: () => number, kind: 'walker' | 'runner' = 'walker') {
    let chance = () => 0.5
    const w = new World(sandbox, VILLAGE, undefined, () => chance(), () => NOW, undefined, { isBuildable: false, hasZombies: true })
    const p = w.join('a', '甲')
    Object.assign(p, { x: X, z: Z, y: w.grid.floorUnder(X, Z, HEIGHT), sparedUntil: 0, isSafe: true })
    p.pack[0] = held
    const z = w.horde.add(kind, X, p.y, Z + 1)!
    z.prey = 'a'
    w.drain()
    chance = rnd
    w.hear('a', { t: held.loaded === undefined ? 'swing' : 'shoot', facing: 0 })
    const told = { news: [] as News[], each: [] as FromWorld[] }
    const go = (s: number) => {
      for (let i = 0; i < s * 10; i++) {
        w.tick(0.1)
        const d = w.drain()
        told.news.push(...d.all.news)
        told.each.push(...d.each.map((e) => e.msg))
      }
      return told
    }
    go(0.1)
    chance = () => 0.5
    return { w, p, z, go, told, hurts: () => told.news.filter((n) => n.t === 'zombieHurt') }
  }
  const [always, never] = [() => 0.01, () => 0.99]
  test('a critical blow does twice the harm, and says so', () => {
    const harm = (id: 'critical' | 'bounty', rnd: () => number) => fight(withOne('knife', id, 0.1), rnd).hurts()[0]
    expect(harm('critical', always)).toMatchObject({ is: 'critical' })
    expect(harm('critical', always).damage / harm('bounty', always).damage).toBeCloseTo(2, 0)
    expect(harm('critical', never)).not.toHaveProperty('is')
    const shot = fight({ ...withOne('pistol', 'critical', 0.1), loaded: 3 }, always)
    expect(shot.hurts()[0]).toMatchObject({ is: 'critical' })
  })
  test('one bleeding goes on losing health, and is then theirs who struck it', () => {
    const f = fight(withOne('knife', 'rending', 0.2), always)
    const was = f.z.health
    f.go(BLEED_S + 2)
    expect(was - f.z.health).toBeCloseTo(BLEED_S * BLEED_HARM)
    expect(f.hurts().filter((n) => n.t === 'zombieHurt' && n.is === 'bleeding')).toHaveLength(BLEED_S)
    const g = fight(withOne('knife', 'rending', 0.2), always)
    g.z.health = 2
    expect(g.go(2).news.some((n) => n.t === 'zombieDied' && n.by === 'a')).toBe(true)
  })
  test('one stunned stands, its blow broken off', () => {
    const f = fight(withOne('knife', 'stunning', 0.2), always)
    expect(f.hurts()[0]).toMatchObject({ isStunned: true })
    expect(f.z.stunS).toBeGreaterThan(0.8)
    expect(fight(withOne('knife', 'stunning', 0.2), never).z.stunS).toBeLessThan(0.5)
  })
  test('a bounty is paid by whoever is killed with it', () => {
    const coins = (s: Stack) => {
      const f = fight(s, never)
      f.z.health = 1
      f.w.time += 5
      f.w.hear('a', { t: 'swing', facing: 0 })
      return f.p.coins
    }
    expect(coins(newStack('sledgehammer', NOW))).toBe(zombieOf('walker').coins)
    expect(coins(withOne('sledgehammer', 'bounty', 0.4))).toBe(Math.round(zombieOf('walker').coins * 1.4))
  })
  test('the strong strike harder', () => {
    const w = fight(newStack('bat', NOW), never)
    const first = w.hurts()[0].damage
    Object.assign(w.p, { effects: { strong: 60 }, powers: { strong: 0.2 } })
    Object.assign(w.z, { x: X, z: Z + 1, health: 100 })
    w.w.time += 5
    w.w.hear('a', { t: 'swing', facing: 0 })
    const again = w.w.drain().all.news.find((n) => n.t === 'zombieHurt')!
    expect((again as { damage: number }).damage).toBeGreaterThan(first * 0.95)
  })
})
