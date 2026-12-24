import variant from '@jitl/quickjs-ng-wasmfile-release-sync'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeAll, describe, expect, test } from 'vitest'
import { richOf, textOf } from '@/i18n'
import { affixName } from '@/weat/say'
import { affixCategory, affixesMost, affixFrom, affixQuality, STRIKES, rollFoodAffixes, rollWeaponAffix, type Affix } from '@/weat/affixes'
import { type Effects, give, type Powers } from '@/weat/effectKinds'
import { AFFIX_COST, BENCH_MOST, benchCost, chanceOf, lookOf, partsFor, partsIn, scrapOf, type ForgeShows } from '@/weat/forge'
import { type Player, World } from '@/weat/game'
import { addTo, GEAR_KINDS, gearIn, gearOf, kgOf, newStack, PACK_SLOTS, swingCost, type Food, type Pack, type Stack, type Weapon } from '@/weat/gear'
import { gainOf, toldOf } from '@/weat/gains'
import { HEIGHT } from '@/weat/grid'
import { GUNS, type Gun, mostOf, RANGE_CAP } from '@/weat/guns'
import type { CookShows } from '@/weat/home'
import type { FromWorld, News } from '@/weat/net'
import { renewAffixes } from '@/weat/oldAffixes'
import { FIRST_POLICY, luckBy, type LuckPolicy } from '@/weat/luck'
import { FAIR } from '@/weat/weather'
import { QUALITIES, type Quality } from '@/weat/quality'
import { INGREDIENTS, RECIPES } from '@/weat/recipes'
import { FLOOR_Y, originOf } from '@/weat/rooms'
import { PLACES, planOf } from '@/weat/rooms/all'
import { Sandbox } from '@/weat/sandbox'
import { effort, guard, loadMost, might, pace } from '@/weat/stats'
import { hasSight, openTo, partOf, statOf, WEAPON_AFFIX_IDS, type WeaponAffixId } from '@/weat/weaponAffixes'
import { robotOf } from '@/weat/robots'
import { through, VILLAGE } from './weatVillage'

const words = ({ does }: ReturnType<typeof toldOf>[number]) => renderToStaticMarkup(richOf(does)).replace(/<[^>]*>/g, '')

let sandbox: Sandbox
beforeAll(async () => {
  sandbox = await Sandbox.make(variant)
})
const NOW = Date.UTC(2026, 11, 21, 20)
const [X, Z] = [47.5, 47.5]
const seeded = (seed = 3) => () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32
const empty = (): Pack => Array<null>(PACK_SLOTS).fill(null)
const withOne = (kind: Stack['kind'], id: Affix['id'], by: number, q: Stack['q'] = 0) => newStack(kind, NOW, 1, q, [{ id, by }])
const ARMS = GEAR_KINDS.filter((k) => ['weapon', 'gun'].includes(gearOf(k).is))

describe('an affix', () => {
  test('does all it says, good and bad, over what the quality does', () => {
    const [bat, pistol] = [gearOf('bat') as Weapon, gearOf('pistol') as Gun]
    const weapon = (id: Affix['id'], by: number, q?: Stack['q']) => gearIn(withOne('bat', id, by, q)) as Weapon
    const gun = (id: Affix['id'], by: number) => gearIn(withOne('pistol', id, by)) as Gun
    expect(weapon('thickFace', 0.18)).toMatchObject({ damage: 32, push: 1.56, kg: 1.05 })
    expect(1 / weapon('thickFace', 0.18).everyS).toBeCloseTo(1 / bat.everyS - 0.05)
    expect(weapon('forwardWeight', 0.12, 4).damage).toBe(Math.round(bat.damage * 1.8) + 6)
    expect(weapon('rustproof', 0.5).hits).toBe(bat.hits * 1.5)
    expect(swingCost(weapon('dampedGrip', -0.3))).toBeCloseTo(swingCost(bat) - 0.12)
    // The drum: at its best and at its worst.
    expect(gun('drum', 1)).toMatchObject({ holds: 30, kg: 0.8, spreadDeg: 1.725, reloadS: 1.96 })
    expect(gun('drum', 0.6)).toMatchObject({ holds: 24, kg: 0.9, spreadDeg: 1.875 })
    expect(gun('suppressor', -0.5).heard).toBe(pistol.heard / 2)
    expect((gearIn(withOne('ak47', 'piercing', 0.2)) as Gun).through).toBe(3)
    // What it does to the weight is in what one carries.
    expect(kgOf([withOne('ak47', 'drum', 0.6)])).toBeCloseTo(GUNS.ak47.kg * 1.35)
  })
  test('is told as what each thing it does comes to, and whether that is for the worse', () => {
    const told = (kind: Stack['kind'], id: Affix['id'], by: number, q?: Stack['q']) => toldOf(id, by, withOne(kind, id, by, q)).map((t) => `${words(t)}${t.gain && ` (${t.gain})`}${t.isWorse ? ' !' : ''}`)
    expect(told('ar15', 'drum', 1)).toEqual(['装弹量 +100% (+30)', '重量 +20% (+0.65) !', '散布 +15% (+0.03°) !', '装填时间 +15% (+0.3) !'])
    expect(told('shotgun', 'hotLoad', 0.18)[0]).toBe('伤害 +18% (+6\u00a0×\u00a08)')
    expect(told('pistol', 'matchTrigger', 0.12)).toEqual(['射速 +12% (+0.8)', '暴击几率 +6%'])
    expect(told('ak47', 'piercing', 0.1)).toEqual(['射程 +10% (+30)', '穿透 +1', '击退 -30% (-0.27) !'])
    expect(told('pistol', 'redDot', -0.15)).toEqual(['显示弹道', '散布 -15% (-0.225°)', '射速 +6% (+0.4)'])
    // What is never worn is not worn the sooner.
    expect(told('katana', 'honedEdge', 0.15, 3)).toHaveLength(2)
    expect(told('katana', 'honedEdge', 0.15, 4)).toEqual(['伤害 +15% (+12)'])
    expect(words(toldOf('strong', 0.15)[0])).toBe('伤害 +15%，5 分钟')
    expect(words(toldOf('hearty', 7.5)[0])).toBe('负重上限 +7.5 kg，8 分钟')
    expect(words(toldOf('refreshing', 0)[0])).toBe('免疫中毒，5 分钟')
    expect(words(toldOf('filling')[0])).toBe('饱足时间 +50~100%')
    expect(toldOf('filling', 0.5, withOne('pizza', 'filling', 0.5))[0].gain).toMatch(/^\+\d+:\d\d$/)
  })
  test('a scope brings a gun nearer to its farthest with each quality, and only the best all the way', () => {
    for (const kind of ARMS) {
      const g = gearOf(kind) as Gun
      if (g.is !== 'gun' || !openTo(kind, g, 0, []).includes('scope')) continue
      const ranges = [0.15, 0.18, 0.21, 0.24, 0.27, 0.3].map((by) => (gearIn(withOne(kind, 'scope', by)) as Gun).range)
      const step = (mostOf(g) - g.range) / 5
      expect(ranges.map((r) => Math.round((r - g.range) / step)), kind).toEqual([1, 2, 3, 4, 5, 5])
      expect(ranges[3], kind).toBeLessThan(mostOf(g))
      expect(ranges[5], kind).toBeCloseTo(mostOf(g))
    }
    // With a long barrel besides, both are farther; and nothing goes past what there is.
    const both = gearIn(newStack('ar15', NOW, 1, 4, [{ id: 'scope', by: 0.3 }, { id: 'longBarrel', by: 0.3 }])) as Gun
    expect([both.range, mostOf(both)]).toEqual([590, 590])
    expect((gearIn(newStack('m82', NOW, 1, 4, [{ id: 'scope', by: 0.3 }, { id: 'longBarrel', by: 0.3 }])) as Gun).range).toBe(RANGE_CAP)
    expect(words(toldOf('scope', 0.3, withOne('ar15', 'scope', 0.3))[1])).toBe('射程 +67%')
    expect(toldOf('scope', 0.3, withOne('ar15', 'scope', 0.3))[1].gain).toBe('+200')
  })
  test('shows where a gun would shoot, if it is something to aim by', () => {
    expect(WEAPON_AFFIX_IDS.filter((id) => hasSight([{ id }]))).toEqual(['redDot', 'scope', 'laser'])
    expect(hasSight(withOne('ak47', 'drum', 0.6).affixes)).toBe(false)
    expect(hasSight(newStack('huntingRifle', NOW).affixes)).toBe(false)
    // Every gun may have one.
    for (const kind of ARMS) if (gearOf(kind).is === 'gun') expect(openTo(kind, gearOf(kind) as Gun, 0, []), kind).toContain('redDot')
  })
  test('goes on a place of the weapon that has none yet, as many as its quality lets it', () => {
    const rnd = seeded()
    for (const kind of ARMS)
      for (const q of QUALITIES)
        for (let i = 0; i < 20; i++) {
          const got: Affix[] = []
          while (got.length < affixesMost(gearOf(kind).is, q)) got.push(rollWeaponAffix(kind, q, got, rnd))
          expect(got).toHaveLength(q + 1)
          expect(new Set(got.map((a) => affixCategory(a.id))).size, kind).toBe(q + 1)
          if (q === 4) for (const { id } of got) expect(partOf(id as WeaponAffixId).isWornOnly).toBeFalsy()
        }
    const open = (kind: Stack['kind']) => openTo(kind, gearOf(kind) as Weapon | Gun, 0, [])
    for (const [kind, not] of [['revolver', ['drum', 'suppressor', 'extendedMagazine']], ['shotgun', ['drum', 'scope', 'piercing']], ['katana', ['drum', 'thickFace', 'longShaft']], ['bat', ['honedEdge', 'groovedBlade', 'electrodes']]] as const) for (const id of not) expect(open(kind), kind).not.toContain(id)
  })
  test('does some good first of all, the more the better it is, and never less harm the worse it is', () => {
    for (const id of WEAPON_AFFIX_IDS) {
      const { effects } = partOf(id)
      const good = ([stat, , to]: (typeof effects)[number]) => to > 0 !== !!statOf(stat).isLess
      expect(good(effects[0]), id).toBe(true)
      for (const e of effects) expect(good(e) ? Math.abs(e[2]) >= Math.abs(e[1]) : Math.abs(e[2]) < Math.abs(e[1]), `${id} ${e[0]}`).toBe(true)
      expect(ARMS.some((k) => partOf(id).fits(k, gearOf(k) as Weapon | Gun)), id).toBe(true)
    }
    expect(new Set(WEAPON_AFFIX_IDS.map(affixName)).size).toBe(WEAPON_AFFIX_IDS.length)
  })
  test('with the best there is in every place, still leaves some of all that is taken off', () => {
    for (const kind of ARMS) {
      const g = gearOf(kind) as Weapon | Gun
      const least: Partial<Record<string, Record<string, number>>> = {}
      for (const id of openTo(kind, g, 0, [])) for (const [stat, from, to] of partOf(id).effects) if (statOf(stat).is === 'share') ((least[stat] ??= {})[partOf(id).category] = Math.min(least[stat]![partOf(id).category] ?? 0, from, to))
      for (const [stat, by] of Object.entries(least)) expect(Object.values(by!).reduce((a, b) => a + b, 0), `${kind} ${stat}`).toBeGreaterThanOrEqual(-0.8)
    }
  })
  test('is of a quality by how much of it there is, the better the rarer', () => {
    expect([0.08, 0.1, 0.11, 0.13, 0.15].map((by) => affixQuality({ id: 'honedEdge', by }))).toEqual([0, 1, 2, 3, 4])
    expect([-0.3, -0.34, -0.38, -0.42, -0.5].map((by) => affixQuality({ id: 'suppressor', by }))).toEqual([0, 1, 2, 3, 4])
    expect([5, 6, 7, 8, 10].map((by) => affixQuality({ id: 'hearty', by }))).toEqual([0, 1, 2, 3, 4])
    expect(affixQuality({ id: 'refreshing', by: 0 })).toBe(1)
    const rnd = seeded()
    const came = new Map<string, Set<number>>()
    for (let i = 0; i < 100000; i++) {
      const a = rollWeaponAffix(ARMS[i % ARMS.length], 0, [], rnd)
      const [, from, to] = partOf(a.id as WeaponAffixId).effects[0]
      expect(a.by).toBeGreaterThanOrEqual(Math.min(from, to))
      expect(a.by).toBeLessThanOrEqual(Math.max(from, to))
      came.set(a.id, (came.get(a.id) ?? new Set()).add(affixQuality(a)))
    }
    // Every one there is comes, and of every quality.
    expect(came.size).toBe(WEAPON_AFFIX_IDS.length)
    for (const [id, all] of came) expect([...all].sort(), id).toEqual([...QUALITIES])
  })
  test('is as good on a weapon of any quality: a plain one may have the best, the best a plain one', () => {
    const rnd = seeded()
    const TIMES = 20000
    for (const kind of ['katana', 'pistol'] as const)
      for (const q of QUALITIES) {
        const many = QUALITIES.map(() => 0)
        for (let i = 0; i < TIMES; i++) many[affixQuality(rollWeaponAffix(kind, q, [], rnd))]++
        for (const [i, share] of [0.468, 0.243, 0.169, 0.082, 0.037].entries()) expect(Math.abs(many[i] / TIMES - share), `${kind} ${q}: ${i}`).toBeLessThan(0.015)
      }
  })
  test('adds up with the others: what each is told to do comes to what is told of the weapon', () => {
    const all: Affix[] = [{ id: 'honedEdge', by: 0.15 }, { id: 'forwardWeight', by: 0.12 }, { id: 'thickBlade', by: 0.12 }, { id: 'slickCoating', by: 0.12 }, { id: 'longGrip', by: 0.2 }]
    const katana = newStack('katana', NOW, 1, 4, all)
    expect(all.slice(0, 3).map((a) => toldOf(a.id, a.by, katana)[0].gain)).toEqual(['+12', '+9', '+9'])
    expect(gainOf(katana, 'damage')).toEqual({ gain: '+30', isWorse: false })
    expect((gearIn(katana) as Weapon).damage - (gearIn({ kind: 'katana', q: 4 }) as Weapon).damage).toBe(30)
    expect(gainOf(katana, 'kg')).toEqual({ gain: '+0.18', isWorse: true })
    expect(gainOf(katana, 'hits').gain).toBe('')
    expect(gainOf(katana, 'push').isWorse).toBe(false)
  })
  test('is told apart in the pack', () => {
    const pack = empty()
    const dish = (by: number) => newStack('burger', NOW, 1, 0, [{ id: 'strong', by }])
    for (const s of [dish(0.1), dish(0.1), dish(0.2), newStack('burger', NOW)]) addTo(pack, s)
    expect(pack.flatMap((s) => (s ? [s.n] : []))).toEqual([2, 1, 1])
  })
})

describe('the affixes of before', () => {
  const old = (kind: Stack['kind'], q: Stack['q'], affixes: Record<string, number>, more: Partial<Stack> = {}) => ({ ...newStack(kind, NOW, 1, q), ...more, affixes: Object.entries(affixes).map(([id, by]) => ({ id, by })) }) as unknown as Stack
  test('are made into parts that do the same, as good as they were, wherever they are kept', () => {
    const pack = [old('katana', 4, { sharp: 0.15, critical: 0.15, rending: 0.3, quick: 0.12, long: 0.2 }), null, old('pistol', 3, { sharp: 0.15, roomy: 0.4, deft: 0.3, critical: 0.15 }, { loaded: 14 }), old('machete', 2, { sturdy: 0.6, stunning: 0.2 }, { left: 150 })]
    const kept = { pack, store: { box: [old('bat', 0, { silent: 0.3 }), newStack('burger', NOW, 1, 0, [{ id: 'strong', by: 0.2 }])] }, chunk: new Uint8Array(9) }
    renewAffixes(kept)
    const names = (s: Stack | null) => s!.affixes!.map((a) => affixName(a.id))
    expect(names(pack[0])).toEqual(['精磨刃口', '平衡配重', '血槽刃身', '低摩擦涂层', '加长握柄'])
    expect(names(pack[2])).toEqual(['高压弹', '扩容弹匣', '防滑握把', '激光指示器'])
    expect(names(pack[3])).toEqual(['防锈涂层', '带刺护手'])
    for (const s of pack) for (const a of s?.affixes ?? []) expect(affixQuality(a), a.id).toBe(4)
    expect(pack[2]!.loaded).toBe(14)
    // Worn by half before, and by half now.
    expect(pack[3]!.left! / (gearIn(pack[3]!) as Weapon).hits).toBeCloseTo(150 / (Math.round(120 * 1.6) * 1.6), 2)
    expect(names(kept.store.box[0])).toHaveLength(1)
    expect(kept.store.box[1].affixes).toEqual([{ id: 'strong', by: 0.2 }])
    const once = structuredClone(kept)
    renewAffixes(kept)
    expect(kept).toEqual(once)
  })
  test('of any weapon lose none', () => {
    const IDS = { melee: ['sharp', 'quick', 'critical', 'bounty', 'rending', 'stunning', 'long', 'easy'], gun: ['sharp', 'quick', 'critical', 'bounty', 'steady', 'deft', 'roomy', 'silent'] }
    const rnd = seeded()
    for (const kind of ARMS)
      for (let i = 0; i < 100; i++) {
        const ids = [...IDS[gearOf(kind).is === 'gun' ? 'gun' : 'melee']].sort(() => rnd() - 0.5).slice(0, 5)
        const s = old(kind, 4, Object.fromEntries(ids.map((id) => [id, 0.2])))
        renewAffixes([s])
        expect(new Set(s.affixes!.map((a) => affixCategory(a.id))).size, `${kind} ${ids}`).toBe(5)
        for (const { by } of s.affixes!) expect(by).not.toBeNaN()
      }
  })
  test('are made so as someone comes back with them', () => {
    const w = new World(sandbox, VILLAGE, undefined, seeded(), () => NOW, undefined, { isBuildable: false, hasRobots: false })
    w.join('a', 'a').pack[0] = old('katana', 4, { sharp: 0.15 })
    const kept = structuredClone(w.leave('a')!)
    expect(w.join('a', 'a', kept).pack[0]!.affixes).toEqual([{ id: 'honedEdge', by: 0.15 }])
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
    const self = { health: 100, xp: 0, pack: [newStack('sledgehammer', NOW), newStack('sledgehammer', NOW), newStack('shovel', NOW)], worn: { vest: 'stabVest' as const }, effects, powers }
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
  const w = new World(sandbox, VILLAGE, undefined, rnd, () => NOW, undefined, { isBuildable: false, hasRobots: false })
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
  const seen = { bench: 1, luck: luckBy(FIRST_POLICY, { at: NOW, weather: FAIR, online: 1, killsToday: 0 }).luck }
  /** One more affix, or its `nth` made another, with parts of that quality, at the chance there is. */
  const add = (p: Player, parts: Quality = 0) => ({ ...at(p), do: 'add', parts, chance: chanceOf(p.pack[0]!.affixes?.length ?? 0, { points: p.points, bench: p.bench ?? 1, parts, luck: seen.luck }) })
  const reset = (p: Player, nth: number) => ({ ...add(p), do: 'reset', nth, chance: chanceOf(nth, { points: p.points, bench: p.bench ?? 1, parts: 0, luck: seen.luck }) })
  /** All goes well: the chance is always met. */
  const lucky = () => {
    const rnd = seeded()
    return () => rnd() * 0.05
  }
  test('gives a weapon one affix after another, each for its parts, and makes one of them another', () => {
    const { p, ask } = atHome(lucky())
    p.pack[0] = { ...newStack('bat', NOW, 1, 2), left: 88 }
    p.pack[1] = newStack('parts', NOW, 100)
    let parts = 100
    expect(ask('forge').shows).toEqual(seen)
    for (const [i, cost] of AFFIX_COST.slice(0, 3).entries()) {
      const asked = add(p)
      const came = ask('forge', asked).shows as ForgeShows
      expect(p.pack[0]!.affixes).toHaveLength(i + 1)
      expect(p.pack[0]!.affixes![i]).toEqual(came.affix)
      expect(partsIn(p.pack)).toBe((parts -= cost))
      // The same press come twice does it once.
      expect(ask('forge', asked).shows).toEqual(seen)
      expect(partsIn(p.pack)).toBe(parts)
    }
    // As worn as it was: half of what it lasts.
    expect(p.pack[0]!.left! / (gearIn(p.pack[0]!) as Weapon).hits).toBeCloseTo(0.5, 1)
    // No more than its quality lets it have.
    expect(ask('forge', add(p)).shows).toEqual(seen)
    const [a, b, c] = p.pack[0]!.affixes!
    expect(ask('forge', reset(p, 1)).shows).toMatchObject({ nth: 1 })
    expect(partsIn(p.pack)).toBe((parts -= 10))
    const now = p.pack[0]!.affixes!
    expect([now[0], now[2]]).toEqual([a, c])
    expect(now[1]).not.toBe(b)
    expect(new Set(now.map((o) => o.id)).size).toBe(3)
  })
  test('where it fails, takes the parts and nothing else', () => {
    const { p, ask } = atHome(() => 0.999)
    p.pack[0] = newStack('bat', NOW, 1, 2, [{ id: 'spikedGuard', by: 0.2 }])
    p.pack[1] = newStack('parts', NOW, 100)
    const was = structuredClone(p.pack[0])
    expect(ask('forge', add(p)).shows).toEqual({ ...seen, hasFailed: true, nth: 1 })
    expect(ask('forge', reset(p, 0)).shows).toEqual({ ...seen, hasFailed: true, nth: 0 })
    expect(p.pack[0]).toEqual(was)
    expect(partsIn(p.pack)).toBe(100 - 10 - 5)
  })
  test('succeeds as often as it says', () => {
    const { p, ask } = atHome()
    const TIMES = 3000
    let n = 0
    let chance = 0
    for (let i = 0; i < TIMES; i++) {
      p.pack[0] = newStack('bat', NOW, 1, 4, [{ id: 'spikedGuard', by: 0.2 }])
      p.pack[1] = newStack('parts', NOW, 10)
      const asked = add(p)
      chance = asked.chance
      if (!(ask('forge', asked).shows as ForgeShows).hasFailed) n++
    }
    expect(Math.abs(n / TIMES - chance)).toBeLessThan(0.03)
  })
  test('is likelier to succeed the more craft, the better the bench and the parts, and the more luck there is', () => {
    const plain = { bench: 1, parts: 0 as Quality, luck: 0 }
    expect([0, 1, 2, 3, 4].map((nth) => chanceOf(nth, plain))).toEqual([0.9, 0.75, 0.6, 0.45, 0.3])
    expect(chanceOf(4, { ...plain, points: { craft: 10 } })).toBe(0.5)
    expect([1, 2, 3, 4, 5].map((bench) => chanceOf(4, { ...plain, bench }))).toEqual([0.3, 0.35, 0.4, 0.45, 0.5])
    expect(QUALITIES.map((parts) => chanceOf(4, { ...plain, parts }))).toEqual([0.3, 0.35, 0.4, 0.45, 0.55])
    expect([-0.5, -0.1, 0.1].map((luck) => chanceOf(4, { ...plain, luck }))).toEqual([0.05, 0.2, 0.4])
    expect(chanceOf(0, { ...plain, bench: 5 })).toBe(1)
  })
  test('goes by the luck there is then, and never at another chance than was seen', () => {
    const { w, p, ask } = atHome(lucky())
    p.pack[0] = newStack('bat', NOW)
    p.pack[1] = newStack('parts', NOW, 100)
    const asked = add(p)
    w.luckSet = 0.5
    expect(ask('forge', asked)).toEqual({ no: ['成功概率已变化'], shows: { bench: 1, luck: 0.5 } })
    expect(partsIn(p.pack)).toBe(100)
    expect(ask('forge', { ...asked, chance: 1 }).shows).toMatchObject({ nth: 0, luck: 0.5 })
  })
  test('uses the parts of the quality asked for, and no others', () => {
    const { p, ask } = atHome(lucky())
    p.pack[0] = newStack('bat', NOW, 1, 1)
    p.pack[1] = newStack('parts', NOW, 100)
    p.pack[2] = newStack('parts', NOW, 6, 3)
    expect(partsFor(p.pack, 5)).toBe(0)
    ask('forge', add(p, 3))
    expect([partsIn(p.pack, 0), partsIn(p.pack, 3)]).toEqual([100, 1])
    expect(ask('forge', add(p, 3)).no).toEqual(['零件不足'])
  })
  test('is itself made better for parts, the plainest first, as far as it goes, and stays so', () => {
    const { w, p, ask } = atHome()
    p.pack[0] = newStack('parts', NOW, 30, 2)
    p.pack[1] = newStack('parts', NOW, 15)
    expect(ask('forge', { do: 'bench', bench: 1 }).shows).toEqual({ ...seen, bench: 2 })
    expect([partsIn(p.pack, 0), partsIn(p.pack, 2)]).toEqual([0, 25])
    // The same press come twice does it once; the next takes more than there is.
    expect(ask('forge', { do: 'bench', bench: 1 })).toEqual({ no: [], shows: { ...seen, bench: 2 } })
    expect(ask('forge', { do: 'bench', bench: 2 }).no).toEqual(['零件不足'])
    for (let bench = 2; bench < BENCH_MOST; bench++) {
      p.pack[0] = newStack('parts', NOW, benchCost(bench)!)
      ask('forge', { do: 'bench', bench })
    }
    expect(p.bench).toBe(BENCH_MOST)
    p.pack[0] = newStack('parts', NOW, 100)
    ask('forge', { do: 'bench', bench: BENCH_MOST })
    expect([p.bench, partsIn(p.pack, 0)]).toEqual([BENCH_MOST, 100])
    expect(w.join('b', 'b', { ...structuredClone(w.leave('a')!), id: 'b' }).bench).toBe(BENCH_MOST)
  })
  test('does nothing without the parts, or to what is no weapon', () => {
    const { p, ask } = atHome()
    p.pack[0] = newStack('bat', NOW)
    p.pack[1] = newStack('parts', NOW, 4)
    p.pack[2] = newStack('apple', NOW)
    expect(ask('forge', add(p)).no).toEqual(['零件不足'])
    for (const asked of [{ ...at(p, 1), do: 'scrap' }, { ...add(p), ...at(p, 2) }, reset(p, 0), { ...at(p), do: 'melt' }, { ...add(p), parts: 7 }, { slot: 'x', do: 'add' }, { slot: 0, look: 'other', do: 'scrap' }]) expect(ask('forge', asked)).toEqual({ no: [], shows: seen })
    expect(p.pack.slice(0, 3).map((s) => [s?.kind, s?.n, s?.affixes])).toEqual([['bat', 1, undefined], ['parts', 4, undefined], ['apple', 1, undefined]])
  })
  test('gives back what a gun no longer holds', () => {
    const { p, ask } = atHome()
    p.pack[0] = { ...newStack('ar15', NOW, 1, 0, [{ id: 'drum', by: 1 }]), loaded: 60 }
    p.pack[1] = newStack('parts', NOW, 100)
    while (p.pack[0]!.affixes![0].id === 'drum') ask('forge', reset(p, 0))
    const { holds } = gearIn(p.pack[0]!) as Gun
    expect(p.pack[0]!.loaded).toBe(holds)
    expect(p.pack.find((s) => s?.kind === 'carbineRounds')!.n).toBe(60 - holds)
  })
  test('takes a weapon apart: the better, the more parts, and as good as it was; what was loaded comes back', () => {
    const { p, ask } = atHome()
    p.pack[0] = { ...newStack('pistol', NOW, 1, 3), loaded: 7 }
    expect(QUALITIES.map((q) => scrapOf(newStack('bat', NOW, 1, q)))).toEqual([2, 5, 10, 20, 40])
    expect(ask('forge', { ...at(p), do: 'scrap' }).shows).toEqual({ ...seen, parts: 20, q: 3 })
    expect(p.pack.filter(Boolean)).toEqual([{ kind: 'parts', n: 20, q: 3 }, { kind: 'pistolRounds', n: 7 }])
    // With no room for both, nothing is taken apart.
    p.pack.fill(newStack('bat', NOW))
    p.pack[3] = { ...newStack('pistol', NOW), loaded: 1 }
    expect(ask('forge', { ...at(p, 3), do: 'scrap' }).no).toEqual(['背包已满'])
    expect(p.pack[3]?.kind).toBe('pistol')
  })
})

describe('the luck of a world', () => {
  const policy = (text: string): LuckPolicy => ({ rules: [{ id: 'f', name: '', isOn: true, join: 'add', kind: 'formula', text }], low: -50, high: 50 })
  let now = NOW
  const made = (kept?: Record<string, unknown>) => new World(sandbox, VILLAGE, kept, seeded(), () => now, undefined, { isBuildable: false, hasRobots: false })
  test('is as it was set, or by its rules, as kept', () => {
    now = NOW
    const first = made().luck
    expect(first).toBe(luckBy(FIRST_POLICY, { at: NOW, weather: FAIR, online: 0, killsToday: 0 }).luck)
    expect([made({ luck: 0.2 }).luck, made({ luck: 7 }).luck, made({ luckPolicy: policy('7') }).luck, made({ luck: 0.2, luckPolicy: policy('7') }).luck, made({ luckPolicy: policy('x') }).luck]).toEqual([0.2, first, 0.07, 0.2, first])
  })
  test('is reckoned every ten minutes, and stays at what a formula last came to', () => {
    now = Math.ceil(NOW / 600_000) * 600_000
    const w = made({ luckPolicy: policy('12 / online') })
    w.join('p1', '甲')
    expect([w.luck, w.save().luckLast]).toEqual([0.12, { f: 12 }])
    w.join('p2', '乙')
    now += 599_000
    expect(w.luck).toBe(0.12)
    now += 1000
    expect(w.luck).toBe(0.06)
    w.leave('p1')
    w.leave('p2')
    now += 600_000
    expect(w.luck).toBe(0.06)
    expect(made({ luckPolicy: policy('12 / online'), luckLast: { f: 6 } }).luck).toBe(0.06)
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
  function fight(held: Stack, rnd: () => number, kind: 'humanoid' | 'hound' = 'humanoid') {
    let chance = () => 0.5
    const w = new World(sandbox, VILLAGE, undefined, () => chance(), () => NOW, undefined, { isBuildable: false, hasRobots: true })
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
    return { w, p, z, go, told, hurts: () => told.news.filter((n) => n.t === 'robotHurt') }
  }
  const [always, never] = [() => 0.01, () => 0.99]
  test('a critical blow does twice the harm, and says so', () => {
    const harm = (id: 'balancedWeight' | 'killNotches', rnd: () => number) => fight(withOne('knife', id, 0.1), rnd).hurts()[0]
    expect(harm('balancedWeight', always)).toMatchObject({ is: 'critical' })
    expect(harm('balancedWeight', always).damage / harm('killNotches', always).damage).toBeCloseTo(2, 0)
    expect(harm('balancedWeight', never)).not.toHaveProperty('is')
    const shot = fight({ ...withOne('pistol', 'laser', 0.1), loaded: 3 }, always)
    expect(shot.hurts()[0]).toMatchObject({ is: 'critical' })
  })
  test('one bleeding goes on losing health, and is then theirs who struck it', () => {
    const f = fight(withOne('knife', 'groovedBlade', 0.2), always)
    const was = f.z.health
    f.go(STRIKES.bleedS + 2)
    expect(was - f.z.health).toBeCloseTo(STRIKES.bleedS * STRIKES.bleedHarm)
    expect(f.hurts().filter((n) => n.t === 'robotHurt' && n.is === 'bleeding')).toHaveLength(STRIKES.bleedS)
    const g = fight(withOne('knife', 'groovedBlade', 0.2), always)
    g.z.health = 2
    expect(g.go(2).news.some((n) => n.t === 'robotDied' && n.by === 'a')).toBe(true)
  })
  test('a hollow round leaves one bleeding too', () => {
    const f = fight({ ...withOne('rimfireRifle', 'hollowPoint', 0.12), loaded: 3 }, always)
    expect(f.go(2).news.some((n) => n.t === 'robotHurt' && n.is === 'bleeding')).toBe(true)
  })
  test('one stunned stands, its blow broken off', () => {
    const f = fight(withOne('knife', 'spikedGuard', 0.2), always)
    expect(f.hurts()[0]).toMatchObject({ isStunned: true })
    expect(f.z.stunS).toBeGreaterThan(0.8)
    expect(fight(withOne('knife', 'spikedGuard', 0.2), never).z.stunS).toBeLessThan(0.5)
  })
  test('one killed with what counts kills teaches more, and never brings coins', () => {
    const got = (s: Stack) => {
      const f = fight(s, never)
      f.z.health = 1
      f.w.time += 5
      f.w.hear('a', { t: 'swing', facing: 0 })
      return [f.p.xp, f.p.coins]
    }
    const [xp, coins] = got(newStack('sledgehammer', NOW))
    expect(coins).toBe(0)
    expect(xp).toBe(robotOf('humanoid').xp)
    expect(got(withOne('sledgehammer', 'killNotches', 0.4))).toEqual([Math.round(xp * 1.4), coins])
  })
  test('the strong strike harder', () => {
    const w = fight(newStack('bat', NOW), never)
    const first = w.hurts()[0].damage
    Object.assign(w.p, { effects: { strong: 60 }, powers: { strong: 0.2 } })
    Object.assign(w.z, { x: X, z: Z + 1, health: 100 })
    w.w.time += 5
    w.w.hear('a', { t: 'swing', facing: 0 })
    const again = w.w.drain().all.news.find((n) => n.t === 'robotHurt')!
    expect((again as { damage: number }).damage).toBeGreaterThan(first * 0.95)
  })
})
