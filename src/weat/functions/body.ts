// Going, tiring and falling, on the admin page.

import { POINTS_MAX } from '../attributes'
import { HEALTH_MAX } from '../day'
import { gearOf, LOAD, SWING, swingCost, type Weapon, WEAPON_KINDS } from '../gear'
import { addStamina, canRun, isRested, rested, resumed, sitOn, sleepOn, spend, STAMINA, STAMINA_MAX, type Stamina, strain } from '../stamina'
import { loadMost, melee, overload, pace, rest, type Self, stepEffort, swinging } from '../stats'
import { fallHarm, jumpHigh, WALK } from '../walk'
import { BODY_TERM, BODY_TIMES, type GameFunction, HEALTH, over, share, times, until } from './kinds'
import { gearWord, WEAPON_INPUT } from './words'

const someone = (more: Partial<Omit<Self, 'xp'>> = {}): Self => ({ pack: [], kg: 0, health: HEALTH_MAX, worn: {}, effects: {}, xp: 0, ...more })
const weaponOf = (i: number) => gearOf(WEAPON_KINDS[i]) as Weapon
/** Worn down so far, and out of breath. */
const spent = (most = STAMINA_MAX): Stamina => ({ ...resumed(rested()), left: 0, most, isTired: true })

const LOAD_INPUT = { key: 'kg', name: '负重', unit: '千克', first: 10, from: 0, to: 60, step: 0.5 }
const STRENGTH_INPUT = { key: 'strength', name: '力量', unit: '点', first: 0, from: 0, to: POINTS_MAX, step: 1 }

const EVERY_S = 1
/** Someone who runs as long as they can, and walks till they can again. */
function running(toS: number, effort = 1) {
  const s = rested()
  const all: Stamina[] = [{ ...s }]
  for (let i = 0; i < toS; i++) spend(s, canRun(s) ? 'run' : 'walk', EVERY_S, 1, effort), all.push({ ...s })
  return (at: number) => all[Math.min(all.length - 1, Math.round(at))]
}
function standing(toS: number) {
  const s = spent()
  return over(EVERY_S, toS, 0, () => (spend(s, 'stand', EVERY_S), s.left))
}

export const BODY: readonly GameFunction[] = [
  {
    id: 'fall',
    name: '坠落伤害',
    group: 'body',
    formula: [`[伤害] = max(0, [高度] × [重力] − {safe}) × {each} × ${BODY_TIMES}`],
    terms: [BODY_TERM],
    params: { safe: { name: '安全高度', unit: '米' }, each: { name: '超出部分每米伤害' } },
    curves: [{ name: '高度与伤害', x: { name: '高度', unit: '米', from: 0, to: 20 }, y: { name: '伤害' }, lines: () => [{ name: '伤害', of: (h) => fallHarm(h, 1) }] }],
    trial: {
      inputs: [
        { key: 'h', name: '高度', unit: '米', first: 6, from: 0, to: 40, step: 0.5 },
        { key: 'gravity', name: '重力', unit: '倍', first: 1, from: 0.1, to: 3, step: 0.1 },
        { key: 'health', name: HEALTH, first: HEALTH_MAX, from: 1, to: 200, step: 1 },
      ],
      facts: ({ h, gravity, health }) => {
        const harm = Math.round(fallHarm(h, gravity))
        const deadly = until(0.1, 200, ((at) => () => Math.round(fallHarm((at += 0.1), gravity)) >= health)(0))
        return [
          { name: '伤害', value: harm },
          { name: `剩余${HEALTH}`, value: Math.max(0, health - harm) },
          { name: '致命高度', unit: '米', value: deadly, none: '不致命' },
        ]
      },
    },
  },
  {
    id: 'walk',
    name: '移动与跳跃',
    group: 'body',
    formula: ['[步行速度] = {v} × [速度倍率]', '[奔跑速度] = {v} × {runTimes} × [速度倍率]', '[跳跃高度] = {jumpV}² ÷ (2 × 9.8)'],
    params: { v: { name: '步行速度', unit: '米/秒' }, runTimes: { name: '奔跑倍数', unit: '倍' }, jumpV: { name: '起跳速度', unit: '米/秒' } },
    curves: [{ name: '时间与距离', x: { name: '时间', unit: '秒', from: 0, to: 60 }, y: { name: '距离', unit: '米' }, lines: () => [{ name: '步行', of: (s) => WALK.v * s }, { name: '奔跑', of: (s) => WALK.v * WALK.runTimes * s }] }],
    trial: {
      inputs: [{ key: 'm', name: '距离', unit: '米', first: 100, from: 1, to: 1000, step: 1 }, LOAD_INPUT],
      facts: ({ m, kg }) => {
        const v = WALK.v * pace(someone({ kg })).value
        return [
          { name: '步行用时', unit: '秒', value: m / v },
          { name: '奔跑用时', unit: '秒', value: m / (v * WALK.runTimes) },
          { name: '奔跑速度', unit: '米/秒', value: v * WALK.runTimes },
          { name: '跳跃高度', unit: '米', value: jumpHigh() },
        ]
      },
    },
  },
  {
    id: 'load',
    name: '负重与速度',
    group: 'body',
    formula: ['[轻松负重] = {lightKg} + [加成]', '[速度倍率] = 1 ÷ (1 + {slows} × ([负重] ÷ [轻松负重]) ^ {power})', '[超载程度] = ([负重] ÷ [轻松负重] − 1) ÷ ({heavyTimes} − 1)'],
    params: { lightKg: { name: '基础轻松负重', unit: '千克' }, slows: { name: '达到轻松负重时的减速系数' }, power: { name: '减速指数' }, heavyTimes: { name: '完全超载倍数', unit: '倍' } },
    curves: [
      { name: '负重与速度倍率', x: { name: '负重', unit: '千克', from: 0, to: 50 }, y: { name: '速度倍率', ...share }, lines: () => [{ name: '速度倍率', of: (kg) => pace(someone({ kg })).value }] },
      { name: '负重与超载程度', x: { name: '负重', unit: '千克', from: 0, to: 50 }, y: { name: '超载程度', ...share }, lines: () => [{ name: '超载程度', of: (kg) => overload(someone({ kg })) }] },
    ],
    trial: {
      inputs: [LOAD_INPUT, STRENGTH_INPUT],
      facts: ({ kg, strength }) => {
        const self = someone({ kg, points: { strength } })
        return [
          { name: '轻松负重', unit: '千克', value: loadMost(self).value },
          { name: '速度倍率', ...share, value: pace(self).value },
          { name: '奔跑速度', unit: '米/秒', value: WALK.v * WALK.runTimes * pace(self).value },
          { name: '超载程度', ...share, value: overload(self) },
          { name: '完全超载的负重', unit: '千克', value: loadMost(self).value * LOAD.heavyTimes },
        ]
      },
    },
  },
  {
    id: 'hurt',
    name: '伤势与疲劳',
    group: 'body',
    formula: [`[速度倍率] = (1 − {slows} × [失去${HEALTH}比例]²) × (1 − {wearySlows} × [失去体力比例]²)`, `[体力恢复倍率] = 1 − {rests} × [失去${HEALTH}比例]²`],
    params: { slows: { name: '伤势最大减速', ...share }, wearySlows: { name: '疲劳最大减速', ...share }, rests: { name: '伤势最大体力恢复降幅', ...share } },
    curves: [
      {
        name: '剩余比例与速度倍率',
        x: { name: '剩余比例', ...share, from: 0, to: 1 },
        y: { name: '速度倍率', ...share },
        lines: () => [{ name: HEALTH, of: (left) => pace(someone({ health: left * HEALTH_MAX })).value }, { name: '体力', of: (left) => pace(someone(), left * STAMINA_MAX).value }],
      },
      { name: `剩余${HEALTH}与体力恢复倍率`, x: { name: `剩余${HEALTH}`, ...share, from: 0, to: 1 }, y: { name: '体力恢复倍率', ...share }, lines: () => [{ name: '体力恢复倍率', of: (left) => rest(someone({ health: left * HEALTH_MAX })).value }] },
    ],
    trial: {
      inputs: [
        { key: 'health', name: HEALTH, first: 40, from: 1, to: HEALTH_MAX, step: 1 },
        { key: 'stamina', name: '体力', first: 40, from: 0, to: STAMINA_MAX, step: 1 },
      ],
      facts: ({ health, stamina }) => [
        { name: '速度倍率', ...share, value: pace(someone({ health }), stamina).value },
        { name: '奔跑速度', unit: '米/秒', value: WALK.v * WALK.runTimes * pace(someone({ health }), stamina).value },
        { name: '体力恢复倍率', ...share, value: rest(someone({ health })).value },
      ],
    },
  },
  {
    id: 'stamina',
    name: '体力消耗与恢复',
    group: 'body',
    formula: [
      '[奔跑消耗] = {run} × [步伐消耗倍率]',
      '[步行消耗] = {walk} × [步伐消耗倍率]',
      '[站立恢复] = {rest} × [体力恢复倍率]',
      '[体力上限损失] = [消耗] × ({wear} + ({wearMost} − {wear}) × [上限已损失比例]) × [体力上限倍数]，[上限] 不低于 {mostMin} × [体力上限倍数]',
      '力竭后恢复至 min({tiredUntil}, [上限] × {tiredShare}) 方可奔跑',
    ],
    terms: [{ name: '体力上限倍数', text: `玩家休息充分时的体力上限 ÷ ${STAMINA_MAX}。各等级玩家的外出时长相同。` }],
    params: {
      run: { name: '奔跑消耗', unit: '每秒' },
      walk: { name: '步行消耗', unit: '每秒' },
      rest: { name: '站立恢复', unit: '每秒' },
      wear: { name: '上限损失比例（上限完好时）', ...share },
      wearMost: { name: '上限损失比例（上限耗尽时）', ...share },
      mostMin: { name: '体力上限最低值' },
      tiredUntil: { name: '力竭后可奔跑的体力' },
      tiredShare: { name: '力竭后可奔跑的上限比例', ...share },
      breathS: { name: '攻击后停止恢复的时间', unit: '秒' },
    },
    curves: [
      {
        name: '持续奔跑',
        x: { name: '时间', unit: '秒', from: 0, to: 1200, isWhole: true },
        y: { name: '体力' },
        lines: () => {
          const at = running(1200)
          return [{ name: '体力', of: (s) => at(s).left }, { name: '体力上限', of: (s) => at(s).most }]
        },
      },
      { name: '站立恢复', x: { name: '时间', unit: '秒', from: 0, to: 120, isWhole: true }, y: { name: '体力' }, lines: () => [{ name: '体力', of: standing(120) }] },
    ],
    trial: {
      inputs: [LOAD_INPUT],
      facts: ({ kg }) => {
        const self = someone({ kg })
        const effort = stepEffort(self).value
        const s = rested()
        let far = 0
        const runS = until(1, 36_000, () => ((far += WALK.v * WALK.runTimes * pace(self, s.left).value), spend(s, 'run', 1, 1, effort), !canRun(s)))
        const most = s.most
        const againS = until(1, 36_000, () => (spend(s, 'stand', 1), canRun(s)))
        const fullS = until(1, 36_000, () => (spend(s, 'stand', 1), s.left >= s.most))
        return [
          { name: '可持续奔跑', unit: '秒', value: runS, none: '不会力竭' },
          { name: '奔跑距离', unit: '米', value: runS === null ? null : far, none: '不限' },
          { name: '力竭时的体力上限', value: most },
          { name: '恢复至可奔跑', unit: '秒', value: againS, none: '无法恢复' },
          { name: '恢复至上限', unit: '秒', value: againS === null || fullS === null ? null : againS + fullS, none: '无法恢复' },
        ]
      },
    },
  },
  {
    id: 'step',
    name: '步伐消耗',
    group: 'body',
    formula: ['[步伐消耗倍率] = 1 + [负重] ÷ {bodyKg}'],
    params: { bodyKg: { name: '体重', unit: '千克' } },
    curves: [{ name: '负重与步伐消耗倍率', x: { name: '负重', unit: '千克', from: 0, to: 60 }, y: { name: '步伐消耗倍率', ...times }, lines: () => [{ name: '步伐消耗倍率', of: (kg) => stepEffort(someone({ kg })).value }] }],
    trial: {
      inputs: [LOAD_INPUT],
      facts: ({ kg }) => {
        const by = stepEffort(someone({ kg })).value
        return [{ name: '步伐消耗倍率', ...times, value: by }, { name: '奔跑消耗', unit: '每秒', value: STAMINA.run * by }, { name: '步行消耗', unit: '每秒', value: STAMINA.walk * by }]
      },
    },
  },
  {
    id: 'swing',
    name: '近战体力消耗',
    group: 'body',
    formula: ['[每次攻击消耗] = {least} + [武器重量] × {eachKg}', '力竭时：[攻击间隔] × {tiredTimes}，[伤害] × {tiredForce}', '跳劈：[消耗] × {leapCost}，未命中时停顿 {leapStaggerS}'],
    params: {
      least: { name: '基础消耗' },
      eachKg: { name: '每千克消耗' },
      tiredTimes: { name: '力竭时的攻击间隔倍数', unit: '倍' },
      tiredForce: { name: '力竭时的伤害比例', ...share },
      leapCost: { name: '跳劈消耗倍数', unit: '倍' },
      leapStaggerS: { name: '跳劈未命中时的停顿时间', unit: '秒' },
    },
    bars: [{ name: '各武器每次攻击消耗', y: {}, of: () => WEAPON_KINDS.map((k) => ({ name: gearWord(k), value: swingCost(gearOf(k) as Weapon) })) }],
    trial: {
      inputs: [WEAPON_INPUT],
      facts: ({ weapon }) => {
        const w = weaponOf(weapon)
        const s = rested()
        const cost = swingCost(w)
        let n = 0
        while (!s.isTired && n < 10_000 && cost > 0) strain(s, cost), n++
        const isEver = s.isTired
        return [
          { name: '每次攻击消耗', value: cost },
          { name: '每次跳劈消耗', value: cost * SWING.leapCost },
          { name: '力竭前的攻击次数', unit: '次', value: isEver ? n : null, none: '不会力竭' },
          { name: '力竭时的单次伤害', value: w.damage * melee(someone(), true).value },
          { name: '力竭时的攻击间隔', unit: '秒', value: w.everyS / swinging(someone(), true).value },
          { name: '每秒伤害', value: w.damage / w.everyS },
          { name: '力竭时的每秒伤害', value: (w.damage * SWING.tiredForce) / (w.everyS * SWING.tiredTimes) },
        ]
      },
    },
  },
  {
    id: 'sleep',
    name: '睡眠与静坐',
    group: 'body',
    formula: ['睡眠：入睡 {dozeS} 后开始恢复，体力上限全部损失时共需 {sleepS}', '静坐：[体力上限恢复速度] = [睡眠恢复速度] ÷ {sitTimes}'],
    params: { dozeS: { name: '入睡时间', unit: '秒' }, sleepS: { name: '完整睡眠时间', unit: '秒' }, sitTimes: { name: '静坐相对睡眠的倍数', unit: '倍' } },
    curves: [
      {
        name: '体力上限恢复',
        x: { name: '时间', unit: '秒', from: 0, to: 120, isWhole: true },
        y: { name: '体力上限' },
        lines: () => {
          const [asleep, seated] = [spent(STAMINA.mostMin), spent(STAMINA.mostMin)]
          return [{ name: '睡眠', of: over(1, 120, asleep.most, (s) => (sleepOn(asleep, s - 1, 1), asleep.most)) }, { name: '静坐', of: over(1, 120, seated.most, () => (sitOn(seated, 1), seated.most)) }]
        },
      },
    ],
    trial: {
      inputs: [{ key: 'most', name: '初始体力上限', first: 40, from: 5, to: STAMINA_MAX, step: 1 }],
      facts: ({ most }) => {
        const [asleep, seated] = [spent(most), spent(most)]
        let s = 0
        return [
          { name: '睡眠至完全恢复', unit: '秒', value: until(0.1, 36_000, () => (sleepOn(asleep, s, 0.1), (s += 0.1), isRested(asleep))), none: '无法恢复' },
          { name: '静坐至上限恢复', unit: '秒', value: until(1, 36_000, () => (sitOn(seated, 1), addStamina(seated, 0), seated.most >= STAMINA_MAX)), none: '无法恢复' },
        ]
      },
    },
  },
]
