// Driving, and what comes of it, on the admin page.

import { CAR_STANDS, crashShare, driveHealth, healthOf, isEngineAt, leaks, PANES, shotShare, sideShare, throughDoor, throughGlass, unharmed } from '../carHarm'
import { BrakeLamps } from '../brakeLamps'
import { BIKES, BIKE_KINDS, type BikeKind, groundShare, leanOf, RIDES, rideBurnt, rideEffort, rideNoise, rideShare, RIDING } from '../bikes'
import { STANDS, STANDS_SIDE } from '../bikeStands'
import { TAXI_HUNT } from '../driverless'
import { AXLE, isTaxi as isTaxiLook, TAXI_KINDS, taxiLook } from '../cars'
import { STAMINA_MAX } from '../stamina'
import { HEALTH_MAX } from '../day'
import { burnt, crashCost, crashHarm, DRIVE, filled, isShattering, leapHarm, LEAP, paceOn, powerOf, ramHarmTo, ramHarmToRobot, steerMost, weakness } from '../driving'
import { type Gun, GUNS, leftAt, mostOf, PIERCE } from '../guns'
import { DOWN, downBy } from '../traffic'
import { ROBOT_KINDS, robotOf } from '../robots'
import { type Eye, eyeHealth, eyesOf, TAXIS_HAVE } from '../taxiEyes'
import { BODY_TERM, BODY_TIMES, type GameFunction, HEALTH, KMH, over, share, until } from './kinds'
import { bikeWord, GUN_KINDS, gunInput, pickNamed, pickOf, ROBOT_INPUT } from './words'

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
const TAXI_WORDS = TAXI_KINDS.map((k) => ({ driverless: '无人驾驶出租车', twoSeater: '双座无人驾驶出租车' })[k])
/** (An ordinary one; one that goes by electricity; the taxis of the machines.) */
const CAR_LOOKS = [0, 6, ...TAXI_KINDS.map(taxiLook)]
const CAR_INPUT = pickNamed('car', '车辆', ['燃油车', '电动车', ...TAXI_WORDS])
const SIDE_WORDS = ['车头', '车尾', '左侧', '右侧']
const PARTS = [['车身', 'body'], ['车窗', 'pane'], ['轮胎', 'tyre']] as const
const ROLLS = { gas: 0, isBraking: false }
const EYE_WORDS: Record<Eye['is'], string> = { radar: '车顶激光雷达', corner: '补盲雷达', camera: '摄像头' }

/** One that has lost so much of its health on one side. */
const dented = (look: number, side: number, lost: number) => ({ ...wholeCar, health: healthOf(look) * (1 - lost), dents: PANES.map((_, i) => (i === side ? lost : 0)) })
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
        const power = powerOf({ ...wholeCar, health: health * CAR_STANDS.health }, 1, 0)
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
    curves: [{ name: '完好程度与车速比例', isStepped: true, x: { name: '完好程度', ...share, from: 0, to: 1 }, y: { name: '车速比例', ...share }, lines: () => [{ name: '轮胎完好', of: (h) => (h ? weakness(h * CAR_STANDS.health) : 0) }, { name: '轮胎漏气', of: (h) => powerOf({ ...wholeCar, health: h * CAR_STANDS.health, flat: 1 }, 1, 0) }] }],
    trial: {
      inputs: [{ key: 'health', name: '完好程度', ...share, first: 0.4, from: 0.01, to: 1, step: 0.01 }, pickOf('flat', '轮胎', ['完好', '漏气'])],
      facts: ({ health, flat }) => {
        const power = powerOf({ ...wholeCar, health: health * CAR_STANDS.health, flat }, 1, 0)
        return [{ name: '车速比例', ...share, value: power }, { name: '最高车速', unit: '公里/小时', value: DRIVE.v * power * KMH }]
      },
    },
  },
  {
    id: 'carStands',
    name: '车辆耐久与爆炸',
    group: 'cars',
    formula: [
      `[车辆${HEALTH}] = {health}，[车窗${HEALTH}] = {pane}，[驾驶员${HEALTH}] = {driver}`,
      '撞击目标时：[车辆损伤] = [目标所受伤害] × {ram}',
      '近战命中侧面时：[车窗破碎概率] = {smash}，[利器刺破轮胎概率] = {slash}',
      `[车辆${HEALTH}] 降至 0 后燃烧 {burnS} 后爆炸：[范围] = {blastR}，[强度] = {blastForce}`,
    ],
    params: {
      health: { name: `普通汽车${HEALTH}` },
      pane: { name: `车窗${HEALTH}` },
      driver: { name: `驾驶员${HEALTH}` },
      ram: { name: '撞击目标时的损伤比例', ...share },
      smash: { name: '车窗破碎概率', ...share },
      slash: { name: '利器刺破轮胎概率', ...share },
      burnS: { name: '爆炸前的燃烧时间', unit: '秒' },
      blastR: { name: '爆炸范围', unit: '米' },
      blastForce: { name: '爆炸强度', ...share },
    },
    pages: [{ id: 'functions/blast', name: '爆炸伤害' }],
    trial: {
      inputs: [speedInput(40)],
      facts: ({ kmh }) => {
        const cost = ramHarmTo(kmh / KMH) * CAR_STANDS.ram
        return [
          { name: '撞击一名玩家的车辆损伤', value: cost },
          { name: '报废所需撞击次数', unit: '次', value: cost > 0 ? Math.ceil(CAR_STANDS.health / cost) : null, none: '不会报废' },
        ]
      },
    },
  },
  {
    id: 'taxis',
    name: '无人驾驶出租车',
    group: 'cars',
    formula: [
      '[血量]：无人驾驶出租车 {driverless}，双座无人驾驶出租车 {twoSeater}',
      '弱点累计承受的 [枪械伤害] 达到 {radar}（车顶激光雷达）、{corner}（四角补盲雷达）、{camera}（摄像头）时损毁',
      '车顶激光雷达损毁：失去导航，失控行驶 {straysS} 后停止',
      '前摄像头损毁：失去导航，反复急停 {faltersS} 后停止',
      '四角补盲雷达损毁：无法发现该方向 {nearM} 以内的玩家',
    ],
    params: {
      driverless: { name: `无人驾驶出租车${HEALTH}` },
      twoSeater: { name: `双座无人驾驶出租车${HEALTH}` },
      radar: { name: `车顶激光雷达${HEALTH}` },
      corner: { name: `四角补盲雷达${HEALTH}` },
      camera: { name: `摄像头${HEALTH}` },
      nearM: { name: '补盲雷达的探测距离', unit: '米' },
      straysS: { name: '失控行驶时间', unit: '秒' },
      faltersS: { name: '反复急停时间', unit: '秒' },
    },
    bars: [{ name: `车辆${HEALTH}`, y: {}, of: () => [{ name: '普通汽车', value: CAR_STANDS.health }, ...TAXI_KINDS.map((k, i) => ({ name: TAXI_WORDS[i], value: healthOf(taxiLook(k)) }))] }],
    trial: {
      inputs: [gunInput('ar15'), pickNamed('kind', '车辆', TAXI_WORDS)],
      facts: ({ gun, kind }) => {
        const g: Gun = GUNS[GUN_KINDS[gun]]
        const one = g.damage * g.pellets
        const eyes = eyesOf(taxiLook(TAXI_KINDS[kind]))
        const kinds = [...new Map(eyes.map((e): [Eye['is'], Eye] => [e.is, e])).values()]
        return [
          ...kinds.map((e) => ({ name: `损毁${EYE_WORDS[e.is]}所需发数`, unit: '发', value: Math.ceil(eyeHealth(e) / one) })),
          { name: '失去导航后的行驶时间', unit: '秒', value: eyes[0].is === 'radar' ? TAXIS_HAVE.straysS : TAXIS_HAVE.faltersS },
        ]
      },
    },
  },
  {
    id: 'taxiHunt',
    name: '无人驾驶出租车的追击',
    group: 'cars',
    formula: [
      '[每辆新出现的车辆为无人驾驶出租车的概率] = {share}；附近曾有一辆离开后 {goneS} 内、被摧毁后 {destroyedS} 内不再出现',
      '发现 {sees} 以内的玩家后鸣笛，{warnS} 后以 {v} 的速度冲撞；目标超出 {keeps} 时视为丢失',
      '追击满 {mostS} 后停止 {restS}，撞击目标后停止 {restStruckS}',
      '摧毁一辆获得 {xp} 经验',
    ],
    params: {
      share: { name: '出现概率', ...share },
      sees: { name: '发现距离', unit: '米' },
      keeps: { name: '追击距离', unit: '米' },
      warnS: { name: '鸣笛至冲撞的时间', unit: '秒' },
      v: { name: '冲撞速度', unit: '米/秒' },
      mostS: { name: '最长追击时间', unit: '秒' },
      restS: { name: '追击后的停止时间', unit: '秒' },
      restStruckS: { name: '撞击后的停止时间', unit: '秒' },
      goneS: { name: '离开后的间隔时间', unit: '秒' },
      destroyedS: { name: '被摧毁后的间隔时间', unit: '秒' },
      xp: { name: '摧毁获得的经验' },
    },
    trial: {
      inputs: [],
      facts: () => [
        { name: '冲撞速度', unit: '公里/小时', value: TAXI_HUNT.v * KMH },
        { name: '冲撞对玩家的伤害', value: ramHarmTo(TAXI_HUNT.v) },
        { name: '自最远发现距离至命中', unit: '秒', value: TAXI_HUNT.warnS + TAXI_HUNT.sees / TAXI_HUNT.v },
      ],
    },
  },
  {
    id: 'carShot',
    name: '枪击车辆伤害',
    group: 'cars',
    formula: [
      '[车身伤害] = [枪械伤害] × ({body} + ({pierced} − {body}) × [穿透力]) × [受击面倍数]',
      '车窗：[车身伤害] × ({pane} + (1 − {pane}) × [穿透力])，轮胎：[车身伤害] × {tyre}，均不计 [受击面倍数]',
      '[隔完好车窗的乘员伤害] = [枪械伤害] × ({glass} + (1 − {glass}) × [穿透力])',
      '[穿透力] 不低于 {door} 时穿透车门：[乘员伤害] = [枪械伤害] × [穿透力]',
    ],
    params: {
      body: { name: '穿透力为 0 时的车身伤害比例', ...share },
      pierced: { name: '穿透力为 100% 时的车身伤害比例', ...share },
      pane: { name: '命中车窗的伤害比例', ...share },
      tyre: { name: '命中轮胎的伤害比例', ...share },
      glass: { name: '完好车窗后的乘员伤害比例', ...share },
      door: { name: '穿透车门所需穿透力', ...share },
    },
    pages: [{ id: 'functions/pierce', name: '子弹穿透力' }, { id: 'functions/carSides', name: '车辆受击面' }],
    curves: [{ name: '穿透力与车辆伤害比例', x: { name: '穿透力', ...share, from: 0, to: 1 }, y: { name: '伤害比例', ...share }, lines: () => PARTS.map(([name, part]) => ({ name, of: (pierce) => shotShare(part, pierce) })) }],
    trial: {
      inputs: [gunInput('m82'), CAR_INPUT, pickOf('side', '受击面', SIDE_WORDS, 2), { key: 'far', name: '距离', unit: '米', first: 50, from: 0, to: 800, step: 5 }],
      facts: ({ gun, car, side, far }) => {
        const g: Gun = GUNS[GUN_KINDS[gun]]
        const look = CAR_LOOKS[car]
        const isTaxi = isTaxiLook(look)
        const pierce = PIERCE[g.ammo]
        const one = far > mostOf(g) ? 0 : g.damage * g.pellets * leftAt(g, far)
        const shots = (harm: number, health: number) => (harm > 0 ? Math.ceil(health / harm) : null)
        const all = PARTS.map(([name, part]) => ({ name, harm: one * shotShare(isTaxi && part === 'pane' ? 'body' : part, pierce) * (part === 'body' ? sideShare(look, side) : 1) }))
        const door = isEngineAt(look, side) ? 0 : one * throughDoor(pierce)
        return [
          ...all.map(({ name, harm }) => ({ name: `${name}单发伤害`, value: harm })),
          ...all.map(({ name, harm }) => ({ name: `命中${name}击毁所需发数`, unit: '发', value: shots(harm, healthOf(look)), none: '无法击毁' })),
          ...(isTaxi ? [] : [{ name: '隔车窗击毙驾驶员所需发数', unit: '发', value: shots(one * throughGlass(true, pierce), CAR_STANDS.driver), none: '无法击毙' }, { name: '隔车身击毙驾驶员所需发数', unit: '发', value: shots(door, CAR_STANDS.driver), none: '无法穿透' }]),
        ]
      },
    },
  },
  {
    id: 'carSides',
    name: '车辆受击面',
    group: 'cars',
    formula: [
      '[车辆损伤] = [伤害] × [受击面倍数]',
      '燃油车：车头 {engineFront}，车尾 {engineBack}，两侧 {engineSide}',
      '电动车与无人驾驶出租车：车头 {electricFront}，车尾 {electricBack}，两侧 {electricSide}',
      '[动力完好程度] = min([完好程度], 1 − {drive} × [动力所在面的损伤])，发动机位于车头，电动机位于车尾',
      '[燃油或电量损失] = {store} × [储能所在面的损伤]，油箱位于车尾，电池面向两侧',
      '侧面碰撞：[乘员伤害] × {people}',
    ],
    params: {
      engineFront: { name: '燃油车车头损伤倍数', unit: '倍' },
      engineBack: { name: '燃油车车尾损伤倍数', unit: '倍' },
      engineSide: { name: '燃油车侧面损伤倍数', unit: '倍' },
      electricFront: { name: '电动车车头损伤倍数', unit: '倍' },
      electricBack: { name: '电动车车尾损伤倍数', unit: '倍' },
      electricSide: { name: '电动车侧面损伤倍数', unit: '倍' },
      drive: { name: '动力受损倍数', unit: '倍' },
      store: { name: '燃油或电量损失倍数', unit: '倍' },
      people: { name: '侧面碰撞的乘员伤害倍数', unit: '倍' },
    },
    curves: ([['燃油车', 0], ['电动车', 6]] as const).map(([name, look]) => ({ name: `${name}受击面损伤与车速比例`, isStepped: true, x: { name: '该面损伤', ...share, from: 0, to: 0.95 }, y: { name: '车速比例', ...share }, lines: () => SIDE_WORDS.slice(0, 3).map((side, i) => ({ name: i === 2 ? '两侧' : side, of: (lost) => powerOf(dented(look, i, lost), 1, look) })) })),
    trial: {
      inputs: [CAR_INPUT, pickOf('side', '受击面', SIDE_WORDS), speedInput(60)],
      facts: ({ car, side, kmh }) => {
        const look = CAR_LOOKS[car]
        const lost = Math.min(1, (crashCost(kmh / KMH) * sideShare(look, side)) / healthOf(look))
        const harm = dented(look, side, lost)
        return [
          { name: '碰撞损伤占完好程度的比例', ...share, value: lost },
          { name: '动力完好程度', ...share, value: driveHealth(look, harm) / healthOf(look) },
          { name: '碰撞后的最高车速比例', ...share, value: powerOf(harm, 1, look) },
          { name: car ? '电量损失' : '燃油损失', ...share, value: Math.min(1, leaks(look, side, lost)) },
          { name: '乘员伤害', value: crashHarm(kmh / KMH) * crashShare(side) },
        ]
      },
    },
  },
  {
    id: 'crash',
    name: '碰撞伤害',
    group: 'cars',
    formula: ['[车速] 低于 {from} 时无损伤', '[车辆损伤] = {each} × max(0, [车速] − {off})² × [受击面倍数]', `[车速] 高于 {shatterV} 时车窗破碎，[乘员伤害] = max(0, [车速] − {harmOff}) × {harm} × ${BODY_TIMES}`],
    terms: [BODY_TERM],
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
          { name: '损伤占车辆完好程度的比例', ...share, value: cost / CAR_STANDS.health },
          { name: '报废所需碰撞次数', unit: '次', value: cost > 0 ? Math.ceil(CAR_STANDS.health / cost) : null, none: '不会报废' },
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
    formula: ['[车速] 低于 {from} 时无伤害', '[伤害] = {least} + {each} × [车速]²，对玩家不超过 {most}', `对玩家 × ${BODY_TIMES}，对智械 × {robots}，对倒地者 × {lying}`, `[拖行伤害] = [车速] × {drag}，对玩家 × ${BODY_TIMES}`],
    terms: [BODY_TERM],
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
    formula: [`[伤害] = max(0, [车速] − {from}) × {each} × ${BODY_TIMES}`],
    terms: [BODY_TERM],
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
