// Driving, and what comes of it, on the admin page.

import { CAR_HEALTH, unharmed } from '../carHarm'
import { BrakeLamps } from '../brakeLamps'
import { BIKES, BIKE_KINDS, type BikeKind, groundShare, leanOf, RIDES, rideBurnt, rideEffort, rideNoise, rideShare, RIDING } from '../bikes'
import { STANDS, STANDS_SIDE } from '../bikeStands'
import { AXLE } from '../cars'
import { STAMINA_MAX } from '../stamina'
import { HEALTH_MAX } from '../day'
import { burnt, crashCost, crashHarm, DRIVE, filled, isShattering, leapHarm, LEAP, paceOn, powerOf, ramHarmTo, ramHarmToRobot, steerMost, weakness } from '../driving'
import { DOWN, downBy } from '../traffic'
import { ROBOT_KINDS, robotOf } from '../robots'
import { type GameFunction, HEALTH, KMH, over, share, until } from './kinds'
import { bikeWord, pickOf, ROBOT_INPUT } from './words'

/** As the page moves a car: this often (s). */
const DT = 1 / 60
const SPEED = { name: '车速', unit: '公里/小时', from: 0, to: 120 }
const speedInput = (first: number) => ({ key: 'kmh', name: '车速', unit: '公里/小时', first, from: 0, to: 160, step: 1 })
const wholeCar = unharmed()
/** How fast it goes (km/h) with the pedals held so, from `from` (m/s) on. */
function going(from: number, wheel: { gas: number; isBraking: boolean }, toS: number) {
  let v = from
  const every = 0.1
  return over(every, toS, from * KMH, () => {
    for (let t = 0; t < every - 1e-9; t += DT) v = paceOn(v, wheel, 1, DT)
    return v * KMH
  })
}
/** From one speed to another (m/s): how long it takes, and how far it goes meanwhile. */
function took(from: number, to: number, wheel: { gas: number; isBraking: boolean }, power = 1) {
  let [v, m] = [from, 0]
  const s = until(DT, 300, () => ((v = paceOn(v, wheel, power, DT)), (m += Math.abs(v) * DT), to > from ? v >= to - 1e-6 : v <= to + 1e-6))
  return { s, m }
}
const GO = { gas: 1, isBraking: false }
const STOP = { gas: 0, isBraking: true }
const ROLLS = { gas: 0, isBraking: false }

const DEG = Math.PI / 180
/** The same of one on two wheels: how fast it goes on the level with nothing the matter with its rider, `share` of it. */
const rideMost = (kind: BikeKind, isSoft: boolean, slope: number, left: number, isTired = false) => RIDES[kind].v * groundShare(kind, isSoft, -slope * DEG) * rideShare(kind, 1, left, isTired)
/** What goes on two wheels, each its own numbers. */
const RIDDEN = BIKE_KINDS.map((kind): GameFunction => {
  const { goesBy } = BIKES[kind]
  const now = () => RIDES[kind]
  const store = goesBy === 'fuel' ? '油量' : '电量'
  return {
    id: `ride-${kind}`,
    name: bikeWord(kind),
    group: 'cars',
    formula: [
      '[加速度] = {pull} × (1 − {fades} × ([车速] ÷ [最高车速])²)',
      '[最高车速] = {v} × [地面系数] × [坡度系数] × [骑手系数]，[后退] {backV}',
      '[地面系数]：[铺装路面] 1，[草地与泥土] {soft}；[坡度系数] = 1 − {climb} × sin([上坡角度])',
      '[最大转向角] = {most} ÷ (1 + [车速] ÷ {halfV})',
      ...(goesBy === 'legs' ? ['[每秒体力消耗] = {effort} × ([车速] ÷ {v})^1.5 × [坡度影响] × [负重影响]'] : goesBy === 'battery' ? ['[每秒体力消耗] = {effort} × ([车速] ÷ {v})^1.5 × [坡度影响] × [负重影响]，[有电时] × {helped}', '[每秒电量消耗] = [车速] ÷ {m}，[电量耗尽后的速度系数] = {empty}'] : ['[每秒油量消耗] = [车速] ÷ {m} + 1 ÷ {s}']),
      '[噪音范围] = {noiseR} + {noiseV} × [车速]',
    ],
    params: {
      v: { name: '最高车速', unit: '米/秒' },
      backV: { name: '后退车速', unit: '米/秒' },
      pull: { name: '起步加速度', unit: '米/秒²' },
      fades: { name: '最高车速时的加速度降幅', ...share },
      brake: { name: '制动减速度', unit: '米/秒²' },
      roll: { name: '滑行减速度', unit: '米/秒²' },
      most: { name: '静止时的最大转向角', unit: '弧度' },
      halfV: { name: '转向角减半的车速', unit: '米/秒' },
      soft: { name: '草地与泥土上的速度', ...share },
      climb: { name: '坡度影响' },
      effort: { name: '全速骑行每秒体力消耗' },
      helped: { name: '有电时的体力消耗', ...share },
      empty: { name: '能源耗尽后的速度', ...share },
      m: { name: `满${store}行驶距离`, unit: '米' },
      s: { name: `满${store}怠速时间`, unit: '秒' },
      health: { name: '车辆' + HEALTH },
      noiseR: { name: '静止时的噪音范围', unit: '米' },
      noiseV: { name: '每米/秒车速增加的噪音范围', unit: '米' },
    },
    curves: [
      { name: '坡度与最高车速', x: { name: '上坡角度', unit: '度', from: -10, to: 15 }, y: { name: '最高车速', unit: '公里/小时' }, lines: () => [{ name: '铺装路面', of: (deg) => rideMost(kind, false, deg, 1) * KMH }, { name: '草地与泥土', of: (deg) => rideMost(kind, true, deg, 1) * KMH }] },
      { name: '车速与噪音范围', x: { name: '车速', unit: '公里/小时', from: 0, to: 80 }, y: { name: '噪音范围', unit: '米' }, lines: () => [{ name: '噪音范围', of: (kmh) => rideNoise(kind, kmh / KMH) }] },
    ],
    trial: {
      inputs: [{ key: 'slope', name: '上坡角度', unit: '度', first: 0, from: -10, to: 15, step: 1 }, { key: 'left', name: goesBy === 'legs' ? '体力' : store, ...share, first: 1, from: 0, to: 1, step: 0.01 }],
      facts: ({ slope, left }) => {
        const [isTired, held] = goesBy === 'legs' ? [left <= 0, 1] : [false, left]
        const most = rideMost(kind, false, slope, held, isTired)
        const costs = rideEffort(kind, most, -slope * DEG, held)
        const burns = rideBurnt(kind, most, 1)
        return [
          { name: '铺装路面最高车速', unit: '公里/小时', value: most * KMH },
          { name: '草地与泥土最高车速', unit: '公里/小时', value: rideMost(kind, true, slope, held, isTired) * KMH },
          { name: '全速骑行至体力耗尽', unit: '秒', value: costs > 0 ? STAMINA_MAX / costs : null, none: '不会耗尽' },
          ...(goesBy === 'legs' ? [] : [{ name: `满${store}全速行驶时间`, unit: '秒', value: burns > 0 && held > 0 ? 1 / burns : null, none: '不消耗' }]),
          { name: '最大倾斜角', unit: '度', value: leanOf(kind, most, now().most / (1 + most / now().halfV)) / DEG },
        ]
      },
    },
  }
})

export const CARS: readonly GameFunction[] = [
  ...RIDDEN,
  {
    id: 'riding',
    name: '两轮车辆的摔倒',
    group: 'cars',
    formula: ['[撞击车速] > {throwV}：骑手被甩出，车辆倒地', '[离车车速] > {fallV}：车辆倒地', '[体力耗尽后的骑行速度] = [原速度] × {tired}', '[下坡最高车速] ≤ [平路最高车速] × {downhill}'],
    params: { tired: { name: '体力耗尽后的速度', ...share }, downhill: { name: '下坡最高车速倍率' }, throwV: { name: '甩出骑手的撞击车速', unit: '米/秒' }, fallV: { name: '车辆倒地的离车车速', unit: '米/秒' } },
    trial: {
      inputs: [speedInput(30)],
      facts: ({ kmh }) => {
        const v = kmh / KMH
        return [
          { name: '甩出时骑手受到的伤害', value: v > RIDING.throwV ? leapHarm(v) : null, none: '不会甩出' },
          { name: '离车时受到的伤害', value: v > LEAP.from ? leapHarm(v) : null, none: '不受伤害' },
          { name: '离车时车辆是否倒地', value: v > RIDING.fallV ? 1 : null, none: '不倒地' },
        ]
      },
    },
  },
  {
    id: 'bikeStands',
    name: '街道上的两轮车辆',
    group: 'cars',
    formula: ['[每个区域出现概率] = {chance}', '[某种车辆的占比] = [该车辆权重] ÷ [全部权重之和]', '骑走后 {againMin} 分钟内不再出现'],
    params: {
      chance: { name: '每个区域出现概率', ...share },
      ...Object.fromEntries(BIKE_KINDS.map((kind) => [kind, { name: `${bikeWord(kind)}权重` }])),
      againMin: { name: '再次出现的间隔', unit: '分钟' },
    },
    trial: {
      inputs: [{ key: 'n', name: '区域数', unit: '个', first: 256, from: 1, to: 2000, step: 1 }],
      facts: ({ n }) => {
        const all = BIKE_KINDS.reduce((sum, kind) => sum + STANDS[kind], 0)
        return [{ name: '面积', unit: '平方公里', value: (n * STANDS_SIDE ** 2) / 1e6 }, ...BIKE_KINDS.map((kind) => ({ name: `${bikeWord(kind)}停放处`, unit: '处', value: all ? (n * STANDS.chance * STANDS[kind]) / all : 0 }))]
      },
    },
  },
  {
    id: 'drive',
    name: '汽车加速与制动',
    group: 'cars',
    formula: ['[加速度] = {pull} × (1 − {fades} × ([车速] ÷ [最高车速])²)', '[制动减速度] = {brake}，[滑行减速度] = {roll}', '最高车速：[前进] {v}，[倒车] {backV}'],
    params: {
      v: { name: '前进最高车速', unit: '米/秒' },
      backV: { name: '倒车最高车速', unit: '米/秒' },
      pull: { name: '起步加速度', unit: '米/秒²' },
      fades: { name: '最高车速时的加速度降幅', ...share },
      brake: { name: '制动减速度', unit: '米/秒²' },
      roll: { name: '滑行减速度', unit: '米/秒²' },
    },
    curves: [
      { name: '全力加速', x: { name: '时间', unit: '秒', from: 0, to: 15 }, y: { name: '车速', unit: '公里/小时' }, lines: () => [{ name: '前进', of: going(0, GO, 15) }, { name: '倒车', of: ((of) => (s: number) => -of(s)!)(going(0, { gas: -1, isBraking: false }, 15)) }] },
      { name: '自最高车速减速', x: { name: '时间', unit: '秒', from: 0, to: 15 }, y: { name: '车速', unit: '公里/小时' }, lines: () => [{ name: '制动', of: going(DRIVE.v, STOP, 15) }, { name: '滑行', of: going(DRIVE.v, ROLLS, 15) }] },
    ],
    trial: {
      inputs: [{ key: 'kmh', name: '目标车速', unit: '公里/小时', first: 60, from: 5, to: 160, step: 1 }, { key: 'health', name: '车辆完好程度', ...share, first: 1, from: 0.01, to: 1, step: 0.01 }],
      facts: ({ kmh, health }) => {
        const power = powerOf({ ...wholeCar, health: health * CAR_HEALTH }, 1)
        const top = DRIVE.v * power
        const canReach = kmh / KMH <= top + 1e-6
        const up = canReach ? took(0, kmh / KMH, GO, power) : null
        const down = took(Math.min(top, kmh / KMH), 0, STOP)
        return [
          { name: `0 至 ${kmh} 公里/小时用时`, unit: '秒', value: up?.s ?? null, none: '无法达到' },
          { name: '加速距离', unit: '米', value: up?.s ? up.m : null, none: '无法达到' },
          { name: '最高车速', unit: '公里/小时', value: top * KMH },
          { name: '制动用时', unit: '秒', value: down.s },
          { name: '制动距离', unit: '米', value: down.m },
        ]
      },
    },
  },
  {
    id: 'brakeLamps',
    name: '刹车灯',
    group: 'cars',
    formula: ['[减速度] > {on} 时点亮，< {off} 时熄灭', '制动至静止后保持点亮，直至重新起步'],
    params: { on: { name: '点亮所需减速度', unit: '米/秒²' }, off: { name: '熄灭减速度', unit: '米/秒²' } },
    trial: {
      inputs: [speedInput(50), { key: 'slowing', name: '减速度', unit: '米/秒²', first: 11, from: 0, to: 30, step: 0.1 }],
      facts: ({ kmh, slowing }) => {
        const lamps = new BrakeLamps()
        let v = kmh / KMH
        for (let i = 0; i < 30; i++) lamps.turn(v, 'player', DT)
        const s = slowing > 0 ? until(DT, v / slowing, () => ((v -= slowing * DT), lamps.turn(v, 'player', DT), lamps.isLit)) : null
        return [
          { name: '自开始减速至点亮', unit: '秒', value: s, none: '不点亮' },
          { name: '滑行减速度', unit: '米/秒²', value: DRIVE.roll },
          { name: '全力制动减速度', unit: '米/秒²', value: DRIVE.brake },
        ]
      },
    },
  },
  {
    id: 'steer',
    name: '汽车转向',
    group: 'cars',
    formula: ['[最大转向角] = {most} ÷ (1 + [车速] ÷ {halfV})', '[转向角每秒趋近目标的速率] = {soon}'],
    params: { most: { name: '静止时的最大转向角', unit: '弧度' }, halfV: { name: '转向角减半的车速', unit: '米/秒' }, soon: { name: '转向响应速率', unit: '每秒' } },
    curves: [
      { name: '车速与最大转向角', x: SPEED, y: { name: '最大转向角', unit: '度' }, lines: () => [{ name: '最大转向角', of: (kmh) => (steerMost(kmh / KMH) * 180) / Math.PI }] },
      { name: '车速与最小转弯半径', x: SPEED, y: { name: '转弯半径', unit: '米' }, lines: () => [{ name: '转弯半径', of: (kmh) => (AXLE * 2) / Math.tan(steerMost(kmh / KMH)) }] },
    ],
    trial: {
      inputs: [speedInput(40)],
      facts: ({ kmh }) => {
        const at = steerMost(kmh / KMH)
        const r = (AXLE * 2) / Math.tan(at)
        return [
          { name: '最大转向角', unit: '度', value: (at * 180) / Math.PI },
          { name: '最小转弯半径', unit: '米', value: r },
          { name: '掉头用时', unit: '秒', value: kmh ? (Math.PI * r) / (kmh / KMH) : null, none: '车辆静止' },
        ]
      },
    },
  },
  {
    id: 'carWeak',
    name: '车辆受损与动力',
    group: 'cars',
    formula: ['[完好程度] 低于 {badly}：[最高车速] × {badlyV}', '[完好程度] 低于 {hurt}：[最高车速] × {hurtV}', '轮胎漏气：[最高车速] × {flat}'],
    params: {
      badly: { name: '严重受损的完好程度', ...share },
      badlyV: { name: '严重受损时的车速比例', ...share },
      hurt: { name: '受损的完好程度', ...share },
      hurtV: { name: '受损时的车速比例', ...share },
      flat: { name: '轮胎漏气时的车速比例', ...share },
    },
    curves: [{ name: '完好程度与车速比例', isStepped: true, x: { name: '完好程度', ...share, from: 0, to: 1 }, y: { name: '车速比例', ...share }, lines: () => [{ name: '轮胎完好', of: (h) => (h ? weakness(h * CAR_HEALTH) : 0) }, { name: '轮胎漏气', of: (h) => powerOf({ ...wholeCar, health: h * CAR_HEALTH, flat: 1 }, 1) }] }],
    trial: {
      inputs: [{ key: 'health', name: '完好程度', ...share, first: 0.4, from: 0.01, to: 1, step: 0.01 }, pickOf('flat', '轮胎', ['完好', '漏气'])],
      facts: ({ health, flat }) => {
        const power = powerOf({ ...wholeCar, health: health * CAR_HEALTH, flat }, 1)
        return [{ name: '车速比例', ...share, value: power }, { name: '最高车速', unit: '公里/小时', value: DRIVE.v * power * KMH }]
      },
    },
  },
  {
    id: 'crash',
    name: '碰撞伤害',
    group: 'cars',
    formula: ['[车速] 低于 {from} 时无损伤', '[车辆损伤] = {each} × max(0, [车速] − {off})²', '[车速] 高于 {shatterV} 时车窗破碎，[乘员伤害] = max(0, [车速] − {harmOff}) × {harm}'],
    params: {
      from: { name: '造成损伤的最低车速', unit: '米/秒' },
      off: { name: '车辆损伤的车速扣减', unit: '米/秒' },
      each: { name: '车辆损伤系数' },
      shatterV: { name: '车窗破碎的车速', unit: '米/秒' },
      harmOff: { name: '乘员伤害的车速扣减', unit: '米/秒' },
      harm: { name: '每米/秒的乘员伤害' },
    },
    curves: [{ name: '车速与损伤', x: { ...SPEED, to: 80 }, y: { name: '损伤' }, lines: () => [{ name: '车辆', of: (kmh) => crashCost(kmh / KMH) }, { name: '乘员', of: (kmh) => crashHarm(kmh / KMH) }] }],
    trial: {
      inputs: [speedInput(60)],
      facts: ({ kmh }) => {
        const cost = crashCost(kmh / KMH)
        return [
          { name: '车辆损伤', value: cost },
          { name: '损伤占车辆完好程度的比例', ...share, value: cost / CAR_HEALTH },
          { name: '报废所需碰撞次数', unit: '次', value: cost > 0 ? Math.ceil(CAR_HEALTH / cost) : null, none: '不会报废' },
          { name: '乘员伤害', value: crashHarm(kmh / KMH) },
          { name: '车窗', value: isShattering(kmh / KMH) ? '破碎' : '完好' },
        ]
      },
    },
  },
  {
    id: 'ram',
    name: '车辆撞击伤害',
    group: 'cars',
    formula: ['[车速] 低于 {from} 时无伤害', '[伤害] = {least} + {each} × [车速]²，对玩家不超过 {most}', '对智械 × {robots}，对倒地者 × {lying}', '[拖行伤害] = [车速] × {drag}'],
    params: {
      from: { name: '造成伤害的最低车速', unit: '米/秒' },
      least: { name: '基础伤害' },
      each: { name: '车速平方系数' },
      most: { name: '对玩家的伤害上限' },
      robots: { name: '对智械的伤害倍数', unit: '倍' },
      lying: { name: '对倒地者的伤害比例', ...share },
      drag: { name: '每米/秒的拖行伤害' },
    },
    curves: [{ name: '车速与伤害', x: { ...SPEED, to: 80 }, y: { name: '伤害' }, lines: () => [{ name: '站立的玩家', of: (kmh) => ramHarmTo(kmh / KMH) }, { name: '倒地的玩家', of: (kmh) => ramHarmTo(kmh / KMH, true) }, { name: '智械', of: (kmh) => ramHarmToRobot(kmh / KMH) }] }],
    trial: {
      inputs: [speedInput(40), ROBOT_INPUT],
      facts: ({ kmh, robot }) => {
        const v = kmh / KMH
        const { health } = robotOf(ROBOT_KINDS[robot])
        const harm = ramHarmToRobot(v)
        return [
          { name: '对玩家的伤害', value: ramHarmTo(v) },
          { name: `玩家剩余${HEALTH}`, value: Math.max(0, HEALTH_MAX - ramHarmTo(v)) },
          { name: '对智械的伤害', value: harm },
          { name: '击毁智械所需撞击次数', unit: '次', value: harm > 0 ? Math.ceil(health / harm) : null, none: '无法击毁' },
        ]
      },
    },
  },
  {
    id: 'down',
    name: '撞倒时间',
    group: 'cars',
    formula: ['[车速] ÷ [目标质量] 不低于 {v} 时撞倒', '[倒地时间] = {s} + [车速] × {eachS} + [随机数] × {moreS}'],
    params: { v: { name: '撞倒的最低车速', unit: '米/秒' }, s: { name: '基础倒地时间', unit: '秒' }, eachS: { name: '每米/秒增加的倒地时间', unit: '秒' }, moreS: { name: '随机增加的最长时间', unit: '秒' } },
    curves: [
      {
        name: '车速与倒地时间',
        x: { ...SPEED, to: 80 },
        y: { name: '倒地时间', unit: '秒' },
        lines: () => [{ name: '最短', of: (kmh) => (kmh / KMH >= DOWN.v ? downBy(kmh / KMH, () => 0) : 0) }, { name: '最长', of: (kmh) => (kmh / KMH >= DOWN.v ? downBy(kmh / KMH, () => 1) : 0) }],
      },
    ],
    trial: {
      inputs: [speedInput(40)],
      facts: ({ kmh }) => {
        const isDown = kmh / KMH >= DOWN.v
        return [{ name: '最短倒地时间', unit: '秒', value: isDown ? downBy(kmh / KMH, () => 0) : null, none: '不会撞倒' }, { name: '最长倒地时间', unit: '秒', value: isDown ? downBy(kmh / KMH, () => 1) : null, none: '不会撞倒' }]
      },
    },
  },
  {
    id: 'leap',
    name: '跳车伤害',
    group: 'cars',
    formula: ['[伤害] = max(0, [车速] − {from}) × {each}'],
    params: { from: { name: '安全跳车的最高车速', unit: '米/秒' }, each: { name: '超出部分每米/秒的伤害' } },
    curves: [{ name: '车速与伤害', x: SPEED, y: { name: '伤害' }, lines: () => [{ name: '伤害', of: (kmh) => leapHarm(kmh / KMH) }] }],
    trial: {
      inputs: [speedInput(60)],
      facts: ({ kmh }) => [
        { name: '伤害', value: leapHarm(kmh / KMH) },
        { name: `剩余${HEALTH}`, value: Math.max(0, HEALTH_MAX - leapHarm(kmh / KMH)) },
        { name: '安全跳车的最高车速', unit: '公里/小时', value: LEAP.from * KMH },
      ],
    },
  },
  {
    id: 'fuel',
    name: '燃油消耗',
    group: 'cars',
    formula: ['[每秒消耗] = [车速] ÷ {m} + 1 ÷ {s}', '[加满油箱时间] = {fillS}'],
    params: { m: { name: '每箱燃油的行驶里程', unit: '米' }, s: { name: '每箱燃油的怠速时间', unit: '秒' }, fillS: { name: '加满时间', unit: '秒' } },
    curves: [{ name: '时间与剩余燃油', x: { name: '时间', unit: '分钟', from: 0, to: 60 }, y: { name: '剩余燃油', ...share }, lines: () => [{ name: '怠速', of: (min) => Math.max(0, 1 - burnt(0, min * 60)) }, { name: '最高车速', of: (min) => Math.max(0, 1 - burnt(DRIVE.v, min * 60)) }] }],
    trial: {
      inputs: [speedInput(50), { key: 'left', name: '剩余燃油', ...share, first: 1, from: 0, to: 1, step: 0.01 }],
      facts: ({ kmh, left }) => {
        const s = left / burnt(kmh / KMH, 1)
        return [
          { name: '可行驶时间', unit: '分钟', value: s / 60 },
          { name: '续航里程', unit: '公里', value: (s * kmh) / KMH / 1000 },
          { name: '加满用时', unit: '秒', value: (1 - left) / filled(1) },
        ]
      },
    },
  },
]
