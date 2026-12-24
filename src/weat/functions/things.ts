// The numbers each thing of the game has of its own (things.json), on the admin page: what is eaten, worn and loaded,
// what a dish takes, what a part does to a weapon, what a robot drops, and how strong those of a zone are.

import { affixAt, isFoodAffix } from '../affixes'
import { CLOTHES, type Clothing, type ClothingKind } from '../clothes'
import type { EffectKind } from '../effectKinds'
import { type Food, GEAR_KINDS, gearIn, gearOf, type GearKind, isGraded, type Medicine, stackOf } from '../gear'
import { numberKeys } from '../numbers'
import type { Quality } from '../quality'
import { RECIPES } from '../recipes'
import { dropsOf, ROBOT_KINDS, robotOf } from '../robots'
import { type Armed, type StatId, statOf, WEAPON_AFFIX_IDS, type WeaponAffixId, partOf, withParts } from '../weaponAffixes'
import { ZONES, type ZoneId, zoneOf } from '../zones'
import { type Fact, type GameFunction, HEALTH, type Param, share, type Told } from './kinds'
import { affixWord, effectWord, gearWord, pickGear, pickOf, QUALITY_WORDS, robotWord, statWord } from './words'

const KG = { unit: '千克' }
const SECONDS = { unit: '秒' }
const DAYS = { unit: '天' }
const WEIGHT: Record<string, Param> = { kg: { name: '重量', ...KG } }
const QUALITY_INPUT = pickOf('q', '品质', QUALITY_WORDS)
const kindsOf = (is: string) => GEAR_KINDS.filter((k) => gearOf(k).is === is)
/** (Those with numbers under that name, of what it has besides: an effect each, for so long.) */
const effectsIn = (id: string, own: Readonly<Record<string, Param>>) => numberKeys(id).filter((key): key is EffectKind => !(key in own))

const EATEN: Record<string, Param> = { health: { name: `恢复${HEALTH}` }, stamina: { name: '恢复体力' }, takesS: { name: '使用时间', ...SECONDS } }
const KEPT: Record<string, Param> = { roomDays: { name: '常温保质期', ...DAYS }, fridgeDays: { name: '冷藏保质期', ...DAYS } }

function remedy(kind: GearKind): GameFunction {
  const isFood = gearOf(kind).is === 'food'
  const id = `${gearOf(kind).is}-${kind}`
  const own = { ...EATEN, ...(isFood && KEPT), ...WEIGHT }
  const effects = effectsIn(id, own)
  const by = isFood && isGraded(kind) ? ' × [品质倍数]' : ''
  return {
    id,
    name: gearWord(kind),
    group: isFood ? 'food' : 'medicine',
    formula: [`[恢复${HEALTH}] = {health}${by}，[恢复体力] = {stamina}${by}`, ...effects.map((e) => `[${effectWord(e)}] {${e}}${by}`), '[使用时间] {takesS}', ...(isFood ? ['[保质期] 常温 {roomDays}，冷藏 {fridgeDays}'] : [])],
    params: { ...own, ...Object.fromEntries(effects.map((e) => [e, { name: `${effectWord(e)}时间`, ...SECONDS }])) },
    ...(by && {
      trial: {
        inputs: [QUALITY_INPUT],
        facts: ({ q }): Fact[] => {
          const { health, stamina, gives = {} } = gearIn({ kind, q: q as Quality }) as Food | Medicine
          return [{ name: `恢复${HEALTH}`, value: health }, { name: '恢复体力', value: stamina }, ...effects.map((e) => ({ name: `${effectWord(e)}时间`, ...SECONDS, value: gives[e] ?? 0 }))]
        },
      },
    }),
  }
}

const WORN: Record<string, Param> = {
  guard: { name: '伤害减免', ...share },
  cover: { name: '伤势防护', ...share },
  pace: { name: '移动速度增减', ...share },
  carryKg: { name: '轻松负重增加', ...KG },
  kg: { name: '重量', ...KG },
}
const clothing = (kind: ClothingKind): GameFunction => {
  const { lasts }: Clothing = CLOTHES[kind]
  return {
    id: `clothes-${kind}`,
    name: gearWord(kind),
    group: 'clothes',
    formula: ['[所受伤害] = [伤害] × (1 − {guard})', '[伤势概率] = [概率] × (1 − {cover})', '[移动速度] 增减 {pace}，[轻松负重] 增加 {carryKg}', ...(lasts ? ['累计承受 {lasts} 伤害后损坏'] : [])],
    params: { ...WORN, ...(lasts && { lasts: { name: '耐久度' } }) },
    trial: {
      inputs: [{ key: 'damage', name: '伤害', first: 20, from: 1, to: 200, step: 1 }],
      facts: ({ damage }) => {
        const { guard, lasts: most }: Clothing = CLOTHES[kind]
        return [{ name: '所受伤害', value: damage * (1 - guard) }, ...(most ? [{ name: '损坏前可承受次数', unit: '次', value: Math.ceil(most / damage) }] : [])]
      },
    },
  }
}

const ammo = (kind: GearKind): GameFunction => ({
  id: `ammo-${kind}`,
  name: gearWord(kind),
  group: 'ammo',
  formula: ['[每盒重量] = {box} × {kg}'],
  params: { kg: { name: '单发重量', ...KG }, box: { name: '每盒数量', unit: '发' } },
  trial: {
    inputs: [{ key: 'n', name: '弹药数', unit: '发', first: 100, from: 1, to: 500, step: 1 }],
    facts: ({ n }) => {
      const { kg } = gearOf(kind)
      return [{ name: '总重量', ...KG, value: n * kg }, { name: '占用格数', unit: '格', value: Math.ceil(n / stackOf(kind)) }]
    },
  },
})
const material = (kind: GearKind): GameFunction => ({ id: `material-${kind}`, name: gearWord(kind), group: 'materials', formula: ['[总重量] = [数量] × {kg}'], params: WEIGHT })

const RECIPES_SHOWN: readonly GameFunction[] = RECIPES.map((r) => ({
  id: `recipe-${r.id}`,
  name: `${gearWord(r.makes)}食谱`,
  group: 'recipes',
  formula: [`${(Object.keys(r.needs) as GearKind[]).map((k) => `[${gearWord(k)}] {${k}}`).join(' + ')} = [${gearWord(r.makes)}] {makes}`],
  params: { makes: { name: '制成数量', unit: '份' }, ...Object.fromEntries((Object.keys(r.needs) as GearKind[]).map((k) => [k, { name: gearWord(k), unit: '件' }])) },
}))

/** How one of these is told: of what is so many in all, in ones; all else as a share. */
const toldOfStat = (stat: string): Told => (statOf(stat as 'damage').is === 'count' ? {} : share)
const STAT_UNITS: Partial<Record<StatId, string>> = { kg: '千克', reach: '米', spread: '度', recoil: '焦耳', reload: '秒', heard: '米' }
function part(id: WeaponAffixId): GameFunction {
  const { effects, fits } = partOf(id)
  const stats = effects.map(([stat]) => stat)
  const on = GEAR_KINDS.filter((k) => ['weapon', 'gun'].includes(gearOf(k).is) && fits(k, gearOf(k) as Armed))
  const is = on.length ? (gearOf(on[0]) as Armed).is : 'weapon'
  return {
    id: `affix-${id}`,
    name: affixWord(id),
    group: 'affixes',
    // (A scope brings a gun nearer to the farthest it is of use: what is set of its range only says how good it is.)
    formula: [...stats.map((s) => `[${statWord(s, is)}增减] = {${s}} 至 {${s}Best}`), ...(id === 'scope' ? ['[射程增减] = ([最大射程] − [机械瞄具射程]) × [品质序号] ÷ 5，仅按上列范围判定品质'] : [])],
    params: Object.fromEntries(stats.flatMap((s) => [[s, { name: `${statWord(s, is)}：最低品质`, ...toldOfStat(s) }], [`${s}Best`, { name: `${statWord(s, is)}：最高品质`, ...toldOfStat(s) }]])),
    ...(on.length && {
      trial: {
        inputs: [pickGear('weapon', '武器', on, on[0]), QUALITY_INPUT],
        facts: ({ weapon, q }): Fact[] => {
          const bare = gearOf(on[weapon]) as Armed
          const now = withParts(bare, [affixAt(id, q as Quality)])
          return stats.flatMap((s) => {
            const { is: how, of } = statOf(s)
            const told = how === 'chance' ? share : { unit: STAT_UNITS[s] }
            const text = (g: Armed) => (Number.isFinite(of(g)) ? of(g) : null)
            return [{ name: `${statWord(s, is)}：原数值`, ...told, value: text(bare), none: '不会损坏' }, { name: `${statWord(s, is)}：安装后`, ...told, value: text(now), none: '不会损坏' }]
          })
        },
      },
    }),
  }
}

const DROPS_SHOWN: readonly GameFunction[] = ROBOT_KINDS.map((kind) => {
  const { things, parts, drops } = robotOf(kind)
  const kinds = Object.keys(drops) as GearKind[]
  const shares = () => {
    const now = Object.entries(robotOf(kind).drops) as [GearKind, number][]
    const all = now.reduce((sum, [, n]) => sum + n, 0)
    return now.map(([k, n]) => ({ name: gearWord(k), value: all ? n / all : 0 })).sort((a, b) => b.value - a.value)
  }
  return {
    id: `drops-${kind}`,
    name: `${robotWord(kind)}掉落物品`,
    group: 'drops',
    formula: ['[某物品的概率] = [该物品权重] ÷ [权重总和]', ...(things ? ['[物品数] = {least} 至 {least} + {more} 之间随机'] : []), ...(parts ? ['[零件数量] = {partsLeast} 至 {partsLeast} + {partsMore} 之间随机'] : [])],
    params: {
      ...(things && { least: { name: '最少物品数', unit: '件' }, more: { name: '随机增加的最多物品数', unit: '件' } }),
      ...(parts && { partsLeast: { name: '最少零件数', unit: '个' }, partsMore: { name: '随机增加的最多零件数', unit: '个' } }),
      ...Object.fromEntries(kinds.map((k) => [k, { name: `${gearWord(k)}权重` }])),
    },
    pages: [{ id: `functions/robot-${kind}`, name: robotWord(kind) }],
    bars: [{ name: '每件掉落物品的概率', y: share, of: shares }],
    trial: {
      inputs: [],
      draw: {
        name: '掉落分布',
        each: '击毁',
        times: 1000,
        of: (_, rnd) => {
          const got = dropsOf(kind, 0, rnd)
          return got.length ? [...new Set(got.map((s) => gearWord(s.kind)))] : ['无掉落']
        },
      },
    },
  }
})

const ZONES_SHOWN: readonly GameFunction[] = (Object.keys(ZONES) as ZoneId[]).map((id) => {
  const { most, kinds = {} } = zoneOf(id)
  return {
    id: `zone-${id}`,
    name: zoneOf(id).name,
    group: 'zones',
    formula: ['[智械等级] = {from} 至 {to} 之间随机', ...(most === undefined ? [] : ['[智械等级上限] 随击毁数升高，最高为 {most}']), ...Object.keys(kinds).map((k) => `[${robotWord(k as 'riot')}出现权重] × {${k}}`)],
    params: { from: { name: '最低等级', unit: '级' }, to: { name: '最高等级', unit: '级' }, ...(most !== undefined && { most: { name: '升高后的最高等级', unit: '级' } }), ...Object.fromEntries(Object.keys(kinds).map((k) => [k, { name: `${robotWord(k as 'riot')}出现权重倍数`, unit: '倍' }])) },
    pages: [{ id: 'functions/zones', name: '区域升级' }],
  }
})

export const THINGS_SHOWN: readonly GameFunction[] = [
  ...kindsOf('food').map(remedy),
  ...kindsOf('medicine').map(remedy),
  ...(Object.keys(CLOTHES) as ClothingKind[]).map(clothing),
  ...kindsOf('ammo').map(ammo),
  ...kindsOf('material').map(material),
  ...RECIPES_SHOWN,
  ...WEAPON_AFFIX_IDS.filter((id) => !isFoodAffix(id)).map(part),
  ...DROPS_SHOWN,
  ...ZONES_SHOWN,
]
