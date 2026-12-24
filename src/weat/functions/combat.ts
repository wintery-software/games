// Blows, shots, blasts and what they leave one with, on the admin page.

import { STRIKES } from '../affixes'
import { shotShare } from '../carHarm'
import { POINTS_MAX } from '../attributes'
import { BOMB_BLAST_R, HEALTH_MAX } from '../day'
import { EFFECTS, type EffectKind, effectOf } from '../effectKinds'
import { FISTS, GEAR_KINDS, gearOf, SPOILED, type Weapon, WEAPON_KINDS } from '../gear'
import { AMMO, type AmmoKind, asideOf, type Gun, GUNS, leftAt, leftOnPlayers, mostOf, PIERCE, pierced, SHOT } from '../guns'
import { BLAST, blastAt, gravesOf, varied } from '../harm'
import { BLOWS, sweepAt } from '../horde'
import { climbOf, shakeOf, thrownAfter } from '../recoil'
import { ROBOT_KINDS, ROBOT_LEVEL_MAX, robotOf, woundsBy } from '../robots'
import { STRUCK_R } from '../shot'
import { healthRate, melee, strayAt, strayNow, swinging } from '../stats'
import { BODY_TERM, BODY_TIMES, type Fact, type GameFunction, HEALTH, over, share, until } from './kinds'
import { effectWord, gearWord, GUN_KINDS, gunInput, pickGear, pickNamed, pickOf, ROBOT_INPUT, robotWord, WEAPON_INPUT } from './words'

const AMMO_KINDS = Object.keys(AMMO) as AmmoKind[]
/** Where the numbers that only take health away, second by second, begin with a name. */
const LOSING: readonly EffectKind[] = ['bleeding', 'hemorrhage', 'poison', 'infection']
/** So much health is left a second later. */
const aSecondUnder = (effect: EffectKind, health: number) => health + healthRate({ xp: 0, effects: { [effect]: null }, worn: {}, health }, effect)
const FOODS = GEAR_KINDS.filter((k) => gearOf(k).is === 'food')
const woundsOf = (robot: number, rnd: () => number) => woundsBy(ROBOT_KINDS[robot], rnd).map((g) => effectWord(g.effect))
const LEVEL_INPUT = { key: 'level', name: '智械等级', first: 1, from: 1, to: ROBOT_LEVEL_MAX, step: 1 }

const GRAVE_WORDS = { fall: '坠落', car: '车辆撞击', bomb: '爆炸', gun: '枪击', player: '近战' } as const
const GRAVE_CAUSES = Object.keys(GRAVE_WORDS) as (keyof typeof GRAVE_WORDS)[]
const chanceOf = (by: keyof typeof GRAVE_WORDS, what: EffectKind, damage: number) => gravesOf(by, damage).find(([k]) => k === what)?.[1] ?? 0

const degrees = (rad: number) => (rad * 180) / Math.PI
/** Random numbers that are these, one after the other. */
const given = (...all: number[]) => () => all.shift() ?? 0

export const COMBAT: readonly GameFunction[] = [
  {
    id: 'varied',
    name: '伤害浮动',
    group: 'combat',
    formula: ['[浮动倍率] = {least} + [随机数] × {more}'],
    params: { least: { name: '最低倍率', ...share }, more: { name: '浮动幅度', ...share } },
    curves: [{ name: '随机数与浮动倍率', x: { name: '随机数', from: 0, to: 1 }, y: { name: '浮动倍率', ...share }, lines: () => [{ name: '浮动倍率', of: (r) => varied(() => r) }] }],
    trial: {
      inputs: [{ key: 'damage', name: '基础伤害', first: 100, from: 1, to: 1000, step: 1 }],
      facts: ({ damage }) => [{ name: '最低伤害', value: damage * varied(() => 0) }, { name: '平均伤害', value: damage * varied(() => 0.5) }, { name: '最高伤害', value: damage * varied(() => 1) }],
      draw: { name: '伤害分布', each: '攻击', times: 1000, of: ({ damage }, rnd) => [`${Math.floor((damage * varied(rnd)) / (damage / 20)) * 5}%`], among: () => Array.from({ length: 13 }, (_, i) => `${80 + i * 5}%`) },
    },
  },
  {
    id: 'strikes',
    name: '暴击、流血与眩晕',
    group: 'combat',
    formula: ['[暴击伤害] = [伤害] × {critical}', '[流血伤害] = {bleedHarm} × {bleedS}', '[眩晕时间] = {stunS}'],
    params: { critical: { name: '暴击倍数', unit: '倍' }, stunS: { name: '眩晕时间', unit: '秒' }, bleedHarm: { name: '流血每秒伤害' }, bleedS: { name: '流血时间', unit: '秒' } },
    curves: [{ name: '流血累计伤害', x: { name: '时间', unit: '秒', from: 0, to: 20 }, y: { name: '累计伤害' }, lines: () => [{ name: '累计伤害', of: (s) => STRIKES.bleedHarm * Math.min(s, STRIKES.bleedS) }] }],
    trial: {
      inputs: [WEAPON_INPUT, { key: 'chance', name: '暴击率', ...share, first: 0.2, from: 0, to: 1, step: 0.01 }],
      facts: ({ weapon, chance }) => {
        const { damage } = gearOf(WEAPON_KINDS[weapon]) as Weapon
        return [
          { name: '单次伤害', value: damage },
          { name: '暴击伤害', value: damage * STRIKES.critical },
          { name: '平均伤害', value: damage * (1 + chance * (STRIKES.critical - 1)) },
          { name: '流血总伤害', value: STRIKES.bleedHarm * STRIKES.bleedS },
        ]
      },
    },
  },
  {
    id: 'blows',
    name: '偷袭与横扫',
    group: 'combat',
    formula: ['[偷袭伤害] = [伤害] × {sneak}', '[第 n 个目标所受伤害] = [伤害] × {sweep} ^ ([n] − 1)'],
    params: { sneak: { name: '偷袭倍数', unit: '倍' }, sweep: { name: '横扫逐个保留比例', ...share } },
    curves: [{ name: '横扫各目标所受伤害', x: { name: '目标', from: 1, to: 6, isWhole: true }, y: { name: '伤害比例', ...share }, lines: () => [{ name: '伤害比例', of: (n) => sweepAt(n - 1) }] }],
    trial: {
      inputs: [WEAPON_INPUT, { key: 'n', name: '同时命中目标数', first: 3, from: 1, to: 10, step: 1 }],
      facts: ({ weapon, n }) => {
        const { damage, most } = gearOf(WEAPON_KINDS[weapon]) as Weapon
        const struck = Math.min(n, most)
        return [
          { name: '偷袭伤害', value: damage * BLOWS.sneak },
          { name: '命中目标数', unit: '个', value: struck },
          { name: '最后一个目标所受伤害', value: damage * sweepAt(struck - 1) },
          { name: '总伤害', value: damage * Array.from({ length: struck }, (_, i) => sweepAt(i)).reduce((a, b) => a + b, 0) },
        ]
      },
    },
  },
  {
    id: 'shot',
    name: '枪械伤害与散布',
    group: 'combat',
    formula: [
      '[伤害] = [单发伤害] × [伤害浮动] × [距离系数]',
      '[距离系数] = 1 − max(0, [距离] ÷ [最大射程] − {fallsFrom})',
      '对玩家：× {onPlayers} × min(1, {playersFar} ÷ [距离])',
      '[移动散布倍数]：静止为 1，随 [移动速度] 均匀增大，达到步行速度时为 {strayWalk}，达到奔跑速度时为 {strayRun}',
      '[散布角度] = [枪械散布] × [移动散布倍数] × [射术系数]',
    ],
    params: {
      onPlayers: { name: '对玩家的伤害比例', ...share },
      strayWalk: { name: '步行速度的散布倍数', unit: '倍' },
      strayRun: { name: '奔跑速度的散布倍数', unit: '倍' },
      fallsFrom: { name: '伤害开始衰减的射程比例', ...share },
      playersFar: { name: '对玩家的完整伤害距离', unit: '米' },
    },
    curves: [
      { name: '射程比例与距离系数', x: { name: '距离占最大射程的比例', ...share, from: 0, to: 1 }, y: { name: '距离系数', ...share }, lines: () => [{ name: '距离系数', of: (far) => leftAt({ range: 1, rangeMost: 1 }, far) }] },
      { name: '距离与对玩家的伤害比例', x: { name: '距离', unit: '米', from: 0, to: 400 }, y: { name: '伤害比例', ...share }, lines: () => [{ name: '伤害比例', of: (far) => leftOnPlayers(far) * SHOT.onPlayers }] },
      { name: '移动速度与散布倍数', x: { name: '移动速度', unit: '米/秒', from: 0, to: 8 }, y: { name: '散布倍数', unit: '倍' }, lines: () => [{ name: '散布倍数', of: strayAt }] },
    ],
    trial: {
      inputs: [
        gunInput('ar15'),
        { key: 'far', name: '距离', unit: '米', first: 100, from: 0, to: 800, step: 5 },
        { key: 'v', name: '移动速度', unit: '米/秒', first: 0, from: 0, to: 8, step: 0.1 },
        { key: 'marksmanship', name: '射术', unit: '点', first: 0, from: 0, to: POINTS_MAX, step: 1 },
      ],
      facts: ({ gun, far, v, marksmanship }) => {
        const g: Gun = GUNS[GUN_KINDS[gun]]
        const one = far > mostOf(g) ? 0 : g.damage * leftAt(g, far)
        const spread = g.spreadDeg * strayNow({ points: { marksmanship } }, v)
        return [
          { name: '对智械的单发伤害', value: one },
          { name: '对玩家的单发伤害', value: one * leftOnPlayers(far) * SHOT.onPlayers },
          { name: '对车身的单发伤害', value: one * shotShare('body', PIERCE[g.ammo]) },
          { name: '移动散布倍数', unit: '倍', value: strayAt(v) },
          { name: '散布角度', unit: '度', value: spread },
          { name: '最大偏离', unit: '米', value: far * Math.tan((spread * Math.PI) / 180) },
        ]
      },
    },
  },
  {
    id: 'pierce',
    name: '子弹穿透力',
    group: 'combat',
    formula: ['[穿透后的伤害比例] = [未穿透时的比例] + (1 − [未穿透时的比例]) × [穿透力]', '穿透力为 0 时完全不能穿透，为 100% 时伤害全部保留'],
    params: Object.fromEntries(AMMO_KINDS.map((k) => [k, { name: gearWord(k), ...share }])),
    pages: [{ id: 'functions/carShot', name: '枪击车辆伤害' }],
    bars: [{ name: '各弹种穿透力', y: share, of: () => AMMO_KINDS.map((k) => ({ name: gearWord(k), value: PIERCE[k] })) }],
    trial: {
      inputs: [gunInput('m82'), LEVEL_INPUT],
      facts: ({ gun, level }) => {
        const g: Gun = GUNS[GUN_KINDS[gun]]
        const { health, guard = 1 } = robotOf('riot', level)
        const front = g.damage * g.pellets * pierced(guard, PIERCE[g.ammo])
        return [
          { name: '穿透力', ...share, value: PIERCE[g.ammo] },
          { name: `正面射击${robotWord('riot')}的单发伤害`, value: front },
          { name: `正面击毁${robotWord('riot')}所需发数`, unit: '发', value: front > 0 ? Math.ceil(health / front) : null, none: '无法击毁' },
        ]
      },
    },
  },
  {
    id: 'aside',
    name: '射击偏离',
    group: 'combat',
    formula: [
      '[偏离角度] = [散布角度] × ([随机数] − [随机数])',
      '空中射击：[累计概率] = 1 − (1 − |[随机数] − [随机数]|)² + [空中未命中率]，[偏离角度] = [散布角度] × (1 − √(1 − [累计概率]))',
      '[累计概率] 达到 100% 时：[偏离角度] = {least} + ({most} − {least}) × ([累计概率] − 1) ÷ [空中未命中率]',
    ],
    params: { least: { name: '空中偏离最小角度', unit: '度' }, most: { name: '空中偏离最大角度', unit: '度' } },
    curves: [
      {
        name: `随机数之差与偏离角度（${gearWord('ar15')}）`,
        x: { name: '随机数之差', from: 0, to: 1 },
        y: { name: '偏离角度', unit: '度' },
        lines: () => [{ name: '空中', of: (r) => degrees(asideOf(GUNS.ar15, 1, true, given(r, 0))) }, { name: '地面', of: (r) => degrees(asideOf(GUNS.ar15, 1, false, given(r, 0))) }],
      },
    ],
    pages: [{ id: 'guns', name: '武器' }],
    trial: {
      inputs: [gunInput('ar15'), { key: 'far', name: '距离', unit: '米', first: 20, from: 1, to: 200, step: 1 }, pickOf('air', '位置', ['地面', '空中'], 1)],
      facts: ({ gun, far }) => [
        { name: '空中未命中率', ...share, value: GUNS[GUN_KINDS[gun]].airMiss },
        { name: '命中允许的偏离角度', unit: '度', value: degrees(Math.atan(STRUCK_R / far)) },
      ],
      draw: {
        name: '命中分布',
        each: '射击',
        times: 1000,
        of: ({ gun, far, air }, rnd) => [Math.abs(asideOf(GUNS[GUN_KINDS[gun]], 1, air > 0, rnd)) <= Math.atan(STRUCK_R / far) ? '命中' : '未命中'],
        among: () => ['命中', '未命中'],
      },
    },
  },
  {
    id: 'recoil',
    name: '枪械后坐力',
    group: 'combat',
    formula: ['[画面震动幅度] = {shake} × √[后坐力]', '[t 秒后的震动] = [画面震动幅度] × [衰减振动]，{lastsS} 后剩余 5%', '[枪口上扬力度] = {climb} × √[后坐力]'],
    params: { shake: { name: '1 焦耳后坐力的画面震动幅度（占画面高度）', ...share }, lastsS: { name: '震动持续时间', unit: '秒' }, climb: { name: '1 焦耳后坐力的枪口上扬力度', unit: '倍' } },
    pages: [{ id: 'guns', name: '武器' }],
    curves: [
      { name: '后坐力与画面震动幅度', x: { name: '后坐力', unit: '焦耳', from: 0, to: 60 }, y: { name: '占画面高度', ...share }, lines: () => [{ name: '画面震动幅度', of: (recoil) => shakeOf({ recoil }) }] },
      { name: '后坐力与枪口上扬力度', x: { name: '后坐力', unit: '焦耳', from: 0, to: 60 }, y: { name: '枪口上扬力度', unit: '倍' }, lines: () => [{ name: '枪口上扬力度', of: (recoil) => climbOf({ recoil }) }] },
    ],
    bars: [{ name: '各枪械的画面震动幅度', y: share, of: () => GUN_KINDS.map((k) => ({ name: gearWord(k), value: shakeOf(GUNS[k]) })).sort((a, b) => b.value - a.value) }],
    trial: {
      inputs: [gunInput('m82')],
      facts: ({ gun }) => {
        const g: Gun = GUNS[GUN_KINDS[gun]]
        return [{ name: '后坐力', unit: '焦耳', value: g.recoil }, { name: '画面震动幅度', ...share, value: shakeOf(g) }, { name: '枪口上扬力度', unit: '倍', value: climbOf(g) }]
      },
      curve: ({ gun }) => ({ name: '单发射击后的画面震动', x: { name: '时间', unit: '秒', from: 0, to: 0.6 }, y: { name: '占画面高度', ...share }, lines: () => [{ name: '画面位移', of: (s) => Math.abs(shakeOf(GUNS[GUN_KINDS[gun]]) * thrownAfter(s)) }] }),
    },
  },
  {
    id: 'blast',
    name: '爆炸伤害',
    group: 'combat',
    formula: ['[伤害] = [中心伤害] × [威力] × max(0, 1 − [距离] ÷ ([爆炸半径] + {over}))', `中心伤害：[玩家] {people} × ${BODY_TIMES}，[智械] {robots}，[车辆] {cars}`],
    terms: [BODY_TERM],
    params: { people: { name: '对玩家的中心伤害' }, robots: { name: '对智械的中心伤害' }, cars: { name: '对车辆的中心伤害' }, over: { name: '超出爆炸半径的范围', unit: '米' } },
    curves: [
      {
        name: `距离与伤害（爆炸半径 ${BOMB_BLAST_R} 米）`,
        x: { name: '距离', unit: '米', from: 0, to: 8 },
        y: { name: '伤害' },
        lines: () => [{ name: '玩家', of: (d) => BLAST.people * Math.max(0, blastAt(d, BOMB_BLAST_R)) }, { name: '智械', of: (d) => BLAST.robots * Math.max(0, blastAt(d, BOMB_BLAST_R)) }, { name: '车辆', of: (d) => BLAST.cars * Math.max(0, blastAt(d, BOMB_BLAST_R)) }],
      },
    ],
    trial: {
      inputs: [
        { key: 'd', name: '距离', unit: '米', first: 1.5, from: 0, to: 15, step: 0.1 },
        { key: 'r', name: '爆炸半径', unit: '米', first: BOMB_BLAST_R, from: 0.5, to: 10, step: 0.1 },
        { key: 'force', name: '威力', ...share, first: 1, from: 0.1, to: 2, step: 0.05 },
      ],
      facts: ({ d, r, force }) => {
        const k = Math.max(0, blastAt(d, r, force))
        return [{ name: '对玩家的伤害', value: BLAST.people * k }, { name: '对智械的伤害', value: BLAST.robots * k }, { name: '对车辆的伤害', value: BLAST.cars * k }, { name: '影响范围', unit: '米', value: r + BLAST.over }]
      },
    },
  },
  {
    id: 'wounds',
    name: '受伤概率',
    group: 'combat',
    formula: ['每次被击中时分别判定：[流血] {bleeding}，[大出血] {hemorrhage}，[伤口感染] {infection}，[神经损伤] {nerveDamage}，[内伤] {trauma}', '[至少一次的概率] = 1 − (1 − [概率]) ^ [次数]'],
    params: {
      bleeding: { name: '流血概率', ...share },
      bleedingS: { name: '流血时间', unit: '秒' },
      infection: { name: '伤口感染概率', ...share },
      nerveDamage: { name: '神经损伤概率', ...share },
      trauma: { name: '内伤概率', ...share },
      hemorrhage: { name: '大出血概率', ...share },
    },
    bars: [
      {
        name: '各智械每次击中造成伤势的概率',
        y: share,
        of: () => ROBOT_KINDS.flatMap((k) => (robotOf(k).gives ?? []).map((g) => ({ name: `${robotWord(k)}：${effectWord(g.effect)}`, value: g.chance }))),
      },
    ],
    trial: {
      inputs: [ROBOT_INPUT, { key: 'n', name: '被击中次数', unit: '次', first: 5, from: 1, to: 50, step: 1 }],
      facts: ({ robot, n }) => (robotOf(ROBOT_KINDS[robot]).gives ?? []).map((g): Fact => ({ name: `至少一次${effectWord(g.effect)}`, ...share, value: 1 - (1 - g.chance) ** n })),
      draw: {
        name: '伤势分布',
        each: '被击中',
        times: 1000,
        of: ({ robot }, rnd) => {
          const got = woundsOf(robot, rnd)
          return got.length ? got : ['无']
        },
        among: ({ robot }) => ['无', ...(robotOf(ROBOT_KINDS[robot]).gives ?? []).map((g) => effectWord(g.effect))],
      },
    },
  },
  {
    id: 'grave',
    name: '重击造成的伤势',
    group: 'combat',
    formula: ['[伤害] 低于 {least} 时不造成伤势', '[概率] = [伤害] × [每点伤害的概率] × (1 − [衣物防护])', `坠落、车辆与爆炸的 [伤害] 不乘 ${BODY_TIMES}`, '[坠落骨折] {fallFracture}；[枪击大出血] {gunHemorrhage}；[近战骨折] {playerFracture}', '车辆撞击：[骨折] {carFracture}，[大出血] {carHemorrhage}，[内伤] {carTrauma}', '爆炸：[大出血] {blastHemorrhage}，[骨折] {blastFracture}'],
    params: {
      least: { name: '最低伤害' },
      fallFracture: { name: '坠落：每点伤害骨折概率', ...share },
      carFracture: { name: '车辆撞击：每点伤害骨折概率', ...share },
      carHemorrhage: { name: '车辆撞击：每点伤害大出血概率', ...share },
      carTrauma: { name: '车辆撞击：每点伤害内伤概率', ...share },
      blastFracture: { name: '爆炸：每点伤害骨折概率', ...share },
      blastHemorrhage: { name: '爆炸：每点伤害大出血概率', ...share },
      gunHemorrhage: { name: '枪击：每点伤害大出血概率', ...share },
      playerFracture: { name: '近战：每点伤害骨折概率', ...share },
    },
    curves: [
      {
        name: '伤害与骨折概率',
        x: { name: '伤害', from: 0, to: 100 },
        y: { name: '骨折概率', ...share },
        isStepped: true,
        lines: () => (['fall', 'car', 'bomb', 'player'] as const).map((by) => ({ name: GRAVE_WORDS[by], of: (damage) => chanceOf(by, 'fracture', damage) })),
      },
      {
        name: '伤害与大出血概率',
        x: { name: '伤害', from: 0, to: 100 },
        y: { name: '大出血概率', ...share },
        isStepped: true,
        lines: () => (['gun', 'bomb', 'car'] as const).map((by) => ({ name: GRAVE_WORDS[by], of: (damage) => chanceOf(by, 'hemorrhage', damage) })),
      },
    ],
    trial: {
      inputs: [pickNamed('by', '来源', GRAVE_CAUSES.map((by) => GRAVE_WORDS[by])), { key: 'damage', name: '伤害', first: 40, from: 0, to: 200, step: 1 }, { key: 'cover', name: '衣物防护', ...share, first: 0, from: 0, to: 0.9, step: 0.01 }],
      facts: ({ by, damage, cover }) => {
        const all = gravesOf(GRAVE_CAUSES[by], damage)
        return all.length ? all.map(([k, chance]) => ({ name: `${effectWord(k)}概率`, ...share, value: chance * (k === 'trauma' ? 1 : 1 - cover) })) : [{ name: '伤势', value: null }]
      },
    },
  },
  {
    id: 'effects',
    name: '伤势与状态',
    group: 'combat',
    formula: [
      `每秒${HEALTH}变化：[流血] {bleeding}，[大出血] {hemorrhage}，[中毒] {poison}，[伤口感染] {infection}，[神经损伤] {nerveDamage}，[铁丝网] {wire}，[饱足] {fed}`,
      `${HEALTH}降至下限后不再减少：[大出血] {hemorrhageLeast}，[中毒] {poisonLeast}，[伤口感染] {infectionLeast}，[神经损伤] {nerveDamageLeast}`,
      `除 [饱足] 外，每秒变化与下限均 × ${BODY_TIMES}`,
      '体力恢复：[伤口感染] × {infectionRest}，[内伤] × {trauma}，[神经损伤] × {nerveDamageRest}，[精力充沛] × {energized}',
    ],
    terms: [BODY_TERM],
    params: {
      bleeding: { name: `流血：每秒${HEALTH}` },
      hemorrhage: { name: `大出血：每秒${HEALTH}` },
      hemorrhageLeast: { name: `大出血：${HEALTH}下限` },
      poison: { name: `中毒：每秒${HEALTH}` },
      poisonLeast: { name: `中毒：${HEALTH}下限` },
      infection: { name: `伤口感染：每秒${HEALTH}` },
      infectionLeast: { name: `伤口感染：${HEALTH}下限` },
      infectionRest: { name: '伤口感染：体力恢复倍率', ...share },
      trauma: { name: '内伤：体力恢复倍率', ...share },
      nerveDamage: { name: `神经损伤：每秒${HEALTH}` },
      nerveDamageLeast: { name: `神经损伤：${HEALTH}下限` },
      nerveDamageRest: { name: '神经损伤：体力恢复倍率', ...share },
      wire: { name: `铁丝网：每秒${HEALTH}` },
      wirePace: { name: '铁丝网：速度倍率', ...share },
      energized: { name: '精力充沛：体力恢复倍率', ...share },
      fed: { name: `饱足：每秒${HEALTH}` },
    },
    curves: [
      {
        name: `时间与剩余${HEALTH}`,
        x: { name: '时间', unit: '秒', from: 0, to: 600, isWhole: true },
        y: { name: HEALTH },
        lines: () =>
          LOSING.map((k) => {
            let health = HEALTH_MAX
            return { name: effectWord(k), of: over(1, 600, health, () => (health = Math.max(0, aSecondUnder(k, health)))) }
          }),
      },
    ],
    trial: {
      inputs: [pickNamed('effect', '状态', LOSING.map(effectWord)), { key: 'health', name: HEALTH, first: HEALTH_MAX, from: 1, to: 200, step: 1 }, { key: 's', name: '时间', unit: '秒', first: 60, from: 1, to: 1800, step: 1 }],
      facts: ({ effect, health, s }) => {
        const k = LOSING[effect]
        let left = health
        const diesS = until(1, s, () => (left = aSecondUnder(k, left)) <= 0)
        return [
          { name: `剩余${HEALTH}`, value: Math.max(0, left) },
          { name: '死亡时间', unit: '秒', value: diesS, none: '不致命' },
          { name: '体力恢复倍率', ...share, value: effectOf(k).rest ?? 1 },
          { name: `饱足同时恢复的${HEALTH}`, value: EFFECTS.fed.health * s },
        ]
      },
    },
  },
  {
    id: 'spoiled',
    name: '变质食物',
    group: 'combat',
    formula: ['[恢复量] = [原恢复量] × {gives}', '[中毒概率] {chance}'],
    params: { gives: { name: '恢复量比例', ...share }, chance: { name: '中毒概率', ...share } },
    bars: [{ name: `变质食物恢复的${HEALTH}`, y: {}, of: () => FOODS.map((k) => ({ name: gearWord(k), value: (gearOf(k) as { health: number }).health * SPOILED.gives })).filter((f) => f.value > 0).sort((a, b) => b.value - a.value).slice(0, 12) }],
    trial: {
      inputs: [pickGear('food', '食物', FOODS, 'sandwich'), { key: 'n', name: '食用次数', unit: '次', first: 1, from: 1, to: 20, step: 1 }],
      facts: ({ food, n }) => {
        const { health, stamina } = gearOf(FOODS[food]) as { health: number; stamina: number }
        return [
          { name: `恢复${HEALTH}`, value: health * SPOILED.gives * n },
          { name: '恢复体力', value: stamina * SPOILED.gives * n },
          { name: '中毒概率', ...share, value: 1 - (1 - SPOILED.chance) ** n },
        ]
      },
    },
  },
]

/** A weapon one swings, with its own numbers; and the fists, which weigh nothing and never wear out. */
function swung(id: string, name: string, now: () => Weapon): GameFunction {
  return {
    id,
    name,
    group: 'weapons',
    formula: ['[单次伤害] = {damage} × (1 + [力量加成]) × [伤害浮动]', '[跳劈伤害] = [单次伤害] × (1 + {leap})', '[每秒伤害] = [单次伤害] ÷ {everyS}'],
    params: {
      damage: { name: '单次伤害' },
      leap: { name: '跳劈伤害加成', ...share },
      everyS: { name: '攻击间隔', unit: '秒' },
      arcDeg: { name: '攻击角度', unit: '度' },
      most: { name: '最多命中目标数', unit: '个' },
      push: { name: '击退', unit: '米' },
      ...(now().hits < Infinity && { kg: { name: '重量', unit: '千克' }, hits: { name: '耐久度', unit: '次' } }),
    },
    curves: [{ name: '时间与累计伤害', isStepped: true, x: { name: '时间', unit: '秒', from: 0, to: 10 }, y: { name: '累计伤害' }, lines: () => [{ name: '累计伤害', of: (s) => (Math.floor(s / now().everyS + 1e-9) + 1) * now().damage }] }],
    trial: {
      inputs: [ROBOT_INPUT, LEVEL_INPUT, { key: 'strength', name: '力量', unit: '点', first: 0, from: 0, to: POINTS_MAX, step: 1 }],
      facts: ({ robot, level, strength }) => {
        const harm = now().damage * melee({ effects: {}, points: { strength } }, false).value
        const everyS = now().everyS / swinging({}, false).value
        const { health } = robotOf(ROBOT_KINDS[robot], level)
        const n = harm > 0 ? Math.ceil(health / harm) : null
        return [
          { name: '单次伤害', value: harm },
          { name: '跳劈伤害', value: harm * (1 + now().leap) },
          { name: '每秒伤害', value: harm / everyS },
          { name: `智械${HEALTH}`, value: health },
          { name: '击毁所需次数', unit: '次', value: n, none: '无法击毁' },
          { name: '击毁所需时间', unit: '秒', value: n && (n - 1) * everyS, none: '无法击毁' },
        ]
      },
      draw: {
        name: '击毁所需次数分布',
        each: '交战',
        times: 1000,
        of: ({ robot, level, strength }, rnd) => {
          const harm = now().damage * melee({ effects: {}, points: { strength } }, false).value
          let { health } = robotOf(ROBOT_KINDS[robot], level)
          let n = 0
          while (health > 0 && n < 100) (health -= harm * varied(rnd)), n++
          return [health > 0 ? '100 次以上' : `${n} 次`]
        },
      },
    },
  }
}
export const WEAPONS: readonly GameFunction[] = [swung('fists', '徒手', () => FISTS), ...WEAPON_KINDS.map((kind) => swung(`weapon-${kind}`, gearWord(kind), () => gearOf(kind) as Weapon))]
