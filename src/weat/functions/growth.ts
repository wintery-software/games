// Levels, points and what robots are at each, on the admin page.

import { ATTRIBUTES, gainOf, grownBy, levelMost, levelOf, POINTS_MAX, xpAt } from '../attributes'
import { GUARD, guardHits } from '../cordonGuns'
import { HEALTH_MAX } from '../day'
import { gearOf, type Weapon, WEAPON_KINDS } from '../gear'
import { roundOf } from '../horde'
import { numberKeys } from '../numbers'
import { dropsOf, isCounted, ROBOT_KINDS, ROBOT_LEVEL_MAX, robotOf, type RobotKind, shareOf, xpOf } from '../robots'
import { healthMost, melee, rest, staminaMost, straying, reloading, swinging } from '../stats'
import { STAMINA_MAX } from '../stamina'
import { isSteady, leftOf, upFor, ZONE_IDS, zoneOf, ZoneRises, type ZonesKept } from '../zones'
import { type Fact, type GameFunction, HEALTH, type Param, share, until } from './kinds'
import { effectWord, gearWord, pickOf, ROBOT_INPUT, robotWord, WEAPON_INPUT } from './words'

const DAY_MS = 24 * 3600_000
// (The last level is a number that is set, too: asked for as it now is.)
const PLAYER_LEVEL = { key: 'player', name: '玩家等级', first: 5, from: 1, get to() { return levelMost() }, step: 1 }
const PLAYER_AXIS = { name: '等级', from: 1, get to() { return levelMost() }, isWhole: true }
const ROBOT_LEVEL = { key: 'level', name: '智械等级', first: 5, from: 1, to: ROBOT_LEVEL_MAX, step: 1 }
const LEVEL_AXIS = { name: '等级', from: 1, to: ROBOT_LEVEL_MAX, isWhole: true }
const POINTS_AXIS = { name: '点数', from: 0, to: POINTS_MAX, isWhole: true }
/** Those that rise. */
const RISING_ZONES = ZONE_IDS.filter((id) => !isSteady(id))
const riseOf = (id: (typeof ZONE_IDS)[number]) => zoneOf(id).most! - zoneOf(id).to

/** The most health of a player of that level, with so many points on their physique. */
const healthAt = (level: number, physique = 0) => healthMost({ xp: xpAt(level), effects: {}, points: { physique } }).value
/** What one blow of its does (or, of what bursts, that): of a kind at a level. */
const harmBy = (kind: RobotKind, level: number) => robotOf(kind, level).burst?.damage ?? robotOf(kind, level).damage
/** How many of them such a player falls to, with nothing on; null: to none. */
const blowsTo = (kind: RobotKind, robotLevel: number, health: number) => {
  // (The wall's gun fires so many at once.)
  const harm = harmBy(kind, robotLevel) * (kind === 'sentry' ? GUARD.shots : 1)
  return harm > 0 ? Math.ceil(health / harm) : null
}

/** What one killed brings a player of that level, among robots of their own level, each kind as often as it comes. */
function usualXp(level: number) {
  const all = ROBOT_KINDS.map((kind) => ({ often: robotOf(kind).share, xp: xpOf(kind, Math.min(level, ROBOT_LEVEL_MAX), level) }))
  const often = all.reduce((n, k) => n + k.often, 0)
  return often ? all.reduce((n, k) => n + k.often * k.xp, 0) / often : 1
}
/** How many have to be killed from the first level to the last. */
function killsToLast() {
  let n = 0
  for (let l = 1; l < levelMost(); l++) n += levelOf(xpAt(l)).need / usualXp(l)
  return Math.ceil(n)
}

export const GROWTH: readonly GameFunction[] = [
  {
    id: 'levels',
    name: '升级所需经验',
    group: 'growth',
    formula: ['[升至下一级所需经验] = {first} + {more} × ([当前等级] − 1) ^ {power}', '[当前等级] 最高为 {last}'],
    terms: [{ name: '1 级升至满级所需天数', text: '各型智械按出现权重计，智械等级与玩家等级相同，且不高于其最高等级。' }],
    params: { last: { name: '满级', unit: '级' }, first: { name: '升至 2 级所需经验' }, more: { name: '经验增长系数' }, power: { name: '经验增长指数' } },
    curves: [
      { name: '等级与累计经验', x: PLAYER_AXIS, y: { name: '累计经验' }, lines: () => [{ name: '累计经验', of: (level) => xpAt(level) }] },
      { name: '等级与升级所需经验', x: PLAYER_AXIS, y: { name: '经验' }, lines: () => [{ name: '升级所需经验', of: (level) => levelOf(xpAt(level)).need || null }] },
    ],
    trial: {
      inputs: [PLAYER_LEVEL, ROBOT_INPUT, ROBOT_LEVEL, { key: 'kills', name: '每小时击毁数', unit: '台', first: 120, from: 10, to: 600, step: 10 }, { key: 'hours', name: '每日游戏时长', unit: '小时', first: 4, from: 0.5, to: 12, step: 0.5 }],
      facts: ({ player, robot, level, kills, hours }) => {
        const kind = ROBOT_KINDS[robot]
        const { need } = levelOf(xpAt(player))
        const all = killsToLast()
        return [
          { name: '本级所需经验', value: need || null, none: '已满级' },
          { name: '每次击毁的经验', value: xpOf(kind, level, player) },
          { name: '升级所需击毁数', unit: '台', value: need ? Math.ceil(need / xpOf(kind, level, player)) : null, none: '已满级' },
          { name: '1 级升至满级所需击毁数', unit: '台', value: all },
          { name: '1 级升至满级所需时长', unit: '小时', value: all / kills },
          { name: '1 级升至满级所需天数', unit: '天', value: all / kills / hours },
        ]
      },
    },
  },
  {
    id: 'vigour',
    name: `${HEALTH}与体力上限`,
    group: 'growth',
    formula: [
      `[${HEALTH}上限] = ${HEALTH_MAX} + {health} × [等级进度] ^ {power} + [体格] × {physique}`,
      `[体力上限] = ${STAMINA_MAX} + {stamina} × [等级进度] ^ {power}`,
      '[等级进度] = ([等级] − 1) ÷ ({last} − 1)',
    ],
    params: { health: { name: `满级增加的${HEALTH}上限` }, stamina: { name: '满级增加的体力上限' }, power: { name: '成长指数' } },
    others: { physique: { name: `体格：每点${HEALTH}上限`, now: () => ATTRIBUTES.physique.each.health }, last: { name: '满级', unit: '级', now: levelMost } },
    curves: [
      { name: `等级与${HEALTH}上限`, x: PLAYER_AXIS, y: { name: `${HEALTH}上限` }, lines: () => [0, POINTS_MAX / 2, POINTS_MAX].map((physique) => ({ name: `体格 ${physique}`, of: (level) => healthAt(level, physique) })) },
      { name: '等级与体力上限', x: PLAYER_AXIS, y: { name: '体力上限' }, lines: () => [{ name: '体力上限', of: (level) => staminaMost({ xp: xpAt(level) }).value }] },
      {
        name: '等级与同等级智械击倒玩家所需次数（体格 0）',
        x: PLAYER_AXIS,
        y: { name: '次数', unit: '次' },
        lines: () => (['humanoid', 'hound', 'riot', 'demolisher'] as const).map((kind) => ({ name: robotWord(kind), of: (level) => blowsTo(kind, Math.min(level, ROBOT_LEVEL_MAX), healthAt(level)) })),
      },
    ],
    trial: {
      inputs: [PLAYER_LEVEL, { key: 'physique', name: '体格', unit: '点', first: 0, from: 0, to: POINTS_MAX, step: 1 }, ROBOT_LEVEL],
      facts: ({ player, physique, level }) => {
        const health = healthAt(player, physique)
        const next = player < levelMost() ? (what: 'health' | 'stamina') => grownBy(what, player + 1) - grownBy(what, player) : () => null
        return [
          { name: `${HEALTH}上限`, value: health },
          { name: '体力上限', value: staminaMost({ xp: xpAt(player) }).value },
          { name: `升至下一级增加的${HEALTH}上限`, value: next('health'), none: '已满级' },
          { name: '升至下一级增加的体力上限', value: next('stamina'), none: '已满级' },
          ...ROBOT_KINDS.map((kind): Fact => ({ name: `被${robotWord(kind)}击倒所需次数`, unit: '次', value: blowsTo(kind, level, health), none: '不受伤害' })),
        ]
      },
    },
  },
  {
    id: 'attributes',
    name: '属性加成',
    group: 'growth',
    formula: [
      '力量每点：[近战伤害] {melee}，[轻松负重] {load}',
      '敏捷每点：[移动速度] {pace}，[攻击速度] {swing}',
      `体格每点：[${HEALTH}上限] {health}，[体力恢复] {rest}`,
      '射术每点：[散布] {stray}，[装填时间] {reload}',
      '技巧每点：[强化成功率] {craft}',
    ],
    params: {
      melee: { name: '力量：每点近战伤害', ...share },
      load: { name: '力量：每点轻松负重', unit: '千克' },
      pace: { name: '敏捷：每点移动速度', ...share },
      swing: { name: '敏捷：每点攻击速度', ...share },
      health: { name: `体格：每点${HEALTH}上限` },
      rest: { name: '体格：每点体力恢复', ...share },
      stray: { name: '射术：每点散布', ...share },
      reload: { name: '射术：每点装填时间', ...share },
      craft: { name: '技巧：每点强化成功率', ...share },
    },
    curves: [
      { name: '点数与增益', x: POINTS_AXIS, y: { name: '增益', ...share }, lines: () => [{ name: '近战伤害', of: (n) => gainOf({ strength: n }, 'melee') }, { name: '移动速度', of: (n) => gainOf({ agility: n }, 'pace') }, { name: '攻击速度', of: (n) => gainOf({ agility: n }, 'swing') }, { name: '体力恢复', of: (n) => gainOf({ physique: n }, 'rest') }] },
      { name: '射术点数与枪械表现', x: POINTS_AXIS, y: { name: '相对原值', ...share }, lines: () => [{ name: '散布', of: (n) => straying({ points: { marksmanship: n } }).value }, { name: '装填时间', of: (n) => reloading({ points: { marksmanship: n } }).value }] },
    ],
    trial: {
      inputs: [{ key: 'n', name: '每项属性点数', unit: '点', first: POINTS_MAX, from: 0, to: POINTS_MAX, step: 1 }],
      facts: ({ n }) => {
        const points = Object.fromEntries(Object.keys(ATTRIBUTES).map((k) => [k, n]))
        return [
          { name: '近战伤害', ...share, value: melee({ effects: {}, points }, false).value },
          { name: '攻击速度', ...share, value: swinging({ points }, false).value },
          { name: `1 级时的${HEALTH}上限`, value: healthMost({ xp: 0, effects: {}, points }).value },
          { name: '体力恢复倍率', ...share, value: rest({ xp: 0, health: healthMost({ xp: 0, effects: {}, points }).value, effects: {}, points }).value },
          { name: '散布', ...share, value: straying({ points }).value },
          { name: '装填时间', ...share, value: reloading({ points }).value },
          { name: '强化成功率', ...share, value: gainOf(points, 'craft') },
        ]
      },
    },
  },
  {
    id: 'worth',
    name: '等级差与经验',
    group: 'growth',
    formula: [`[经验比例] = max({least}, min(1, 1 − {each} × (min([玩家等级], ${ROBOT_LEVEL_MAX}) − [智械等级] − {evenGap})))`, '[经验比例] 不低于 {countsFrom} 时计入区域升级'],
    params: { evenGap: { name: '不扣减经验的等级差', unit: '级' }, each: { name: '每级扣减比例', ...share }, least: { name: '最低经验比例', ...share }, countsFrom: { name: '计入区域升级的最低经验比例', ...share } },
    curves: [{ name: '等级差与经验比例', x: { name: '玩家高出的等级', from: 0, to: ROBOT_LEVEL_MAX - 1, isWhole: true }, y: { name: '经验比例', ...share }, lines: () => [{ name: '经验比例', of: (gap) => shareOf(gap, 0) }] }],
    trial: {
      inputs: [PLAYER_LEVEL, ROBOT_INPUT, ROBOT_LEVEL],
      facts: ({ player, robot, level }) => {
        const by = shareOf(player, level)
        return [{ name: '经验比例', ...share, value: by }, { name: '获得经验', value: xpOf(ROBOT_KINDS[robot], level, player) }, { name: '计入区域升级', value: isCounted(by) ? '是' : '否' }]
      },
    },
  },
  {
    id: 'zones',
    name: '区域升级',
    group: 'growth',
    formula: ['[升高 n 级所需击毁数] = {first} × [n] + {more} × [n] × ([n] − 1) ÷ 2', '[计入的击毁数] 每 {halfDays} 减半', '每名玩家每日最多计入 {dailyMost}，计入总数最多超出最高级所需 {over}'],
    params: {
      first: { name: '升高第 1 级所需击毁数', unit: '台' },
      more: { name: '每级增加的击毁数', unit: '台' },
      dailyMost: { name: '每名玩家每日计入上限', unit: '台' },
      halfDays: { name: '减半时间', unit: '天' },
      over: { name: '超出最高级的计入上限', unit: '台' },
    },
    curves: [
      { name: '计入的击毁数与升高等级', isStepped: true, x: { name: '击毁数', unit: '台', from: 0, to: 2000 }, y: { name: '升高等级', unit: '级' }, lines: () => [{ name: '升高等级', of: (n) => upFor(n, 5) }] },
      { name: '时间与剩余比例', x: { name: '时间', unit: '天', from: 0, to: 14 }, y: { name: '剩余比例', ...share }, lines: () => [{ name: '剩余比例', of: (days) => leftOf(days * DAY_MS) }] },
    ],
    trial: {
      inputs: [
        pickOf('zone', '区域', RISING_ZONES.map((id) => zoneOf(id).name)),
        { key: 'players', name: '玩家数', unit: '名', first: 5, from: 1, to: 30, step: 1 },
        { key: 'kills', name: '每名玩家每日击毁数', unit: '台', first: 30, from: 1, to: 200, step: 1 },
        { key: 'days', name: '持续天数', unit: '天', first: 7, from: 1, to: 14, step: 1 },
      ],
      facts: ({ zone, players, kills, days }) => {
        const id = RISING_ZONES[zone]
        // (From a midnight on, at noon each day.)
        let now = DAY_MS * 20_000 + 20 * 3600_000
        const kept: ZonesKept = {}
        const rises = new ZoneRises(kept, { now: () => now, keep: () => {}, tell: () => {} })
        let topDay: number | null = null
        for (let day = 1; day <= days; day++, now += DAY_MS) {
          for (let p = 0; p < players; p++) for (let i = 0; i < kills; i++) rises.count(id, `p${p}`)
          if (topDay === null && (rises.now[id] ?? 0) >= riseOf(id)) topDay = day
        }
        now -= DAY_MS
        const { from, to } = zoneOf(id)
        const up = rises.now[id] ?? 0
        const backDays = until(1, 365, () => ((now += DAY_MS), rises.turn(), !rises.now[id]))
        return [
          { name: '智械等级', value: `${from + up} 至 ${to + up}` },
          { name: '升高等级', unit: '级', value: up },
          { name: '升至最高级', value: topDay && `第 ${topDay} 天`, none: '未达到' },
          { name: '停止击毁后恢复原级', unit: '天', value: up ? backDays : null, none: up ? '超过 365 天' : '未升级' },
        ]
      },
    },
  },
]

const each = (name: string): Param => ({ name, ...share })
export const ROBOTS_SHOWN: readonly GameFunction[] = [
  {
    id: 'robotLevels',
    name: '智械等级增幅',
    group: 'robots',
    formula: ['[数值] = [1 级数值] × (1 + [每级增幅] × ([等级] − 1))', `每级增幅：[${HEALTH}] {health}，[伤害] {damage}，[速度] {v}，[经验] {xp}，[掉落概率] {dropChance}，[掉落品质] {luck}`],
    params: { health: each(`每级${HEALTH}`), damage: each('每级伤害'), v: each('每级速度'), xp: each('每级经验'), dropChance: each('每级掉落概率'), luck: each('每级掉落品质') },
    curves: [
      { name: '等级与相对 1 级的数值', x: LEVEL_AXIS, y: { name: '相对 1 级', ...share }, lines: () => (['health', 'damage', 'xp', 'v'] as const).map((what) => ({ name: { health: HEALTH, damage: '伤害', xp: '经验', v: '速度' }[what], of: (level) => robotOf('demolisher', level)[what] / robotOf('demolisher')[what] })) },
    ],
    trial: {
      inputs: [ROBOT_INPUT, ROBOT_LEVEL],
      facts: ({ robot, level }) => {
        const is = robotOf(ROBOT_KINDS[robot], level)
        return [{ name: HEALTH, value: is.health }, { name: '单次伤害', value: is.damage || is.burst?.damage || 0 }, { name: '速度', unit: '米/秒', value: is.v }, { name: '经验', value: is.xp }, { name: '掉落概率', ...share, value: is.dropChance }, { name: '掉落品质系数', value: is.luck ?? 1 }]
      },
    },
  },
  {
    id: 'round',
    name: '周围智械数量',
    group: 'robots',
    formula: ['[数量] = ({first} + ({full} − {first}) × min(1, [存活时间] ÷ {fullS})) × [夜间倍数]', '[夜间倍数] = {night}'],
    params: { first: { name: '初始数量', unit: '台' }, full: { name: '最终数量', unit: '台' }, fullS: { name: '达到最终数量的存活时间', unit: '秒' }, night: { name: '夜间倍数', unit: '倍' } },
    curves: [{ name: '存活时间与智械数量', x: { name: '存活时间', unit: '分钟', from: 0, to: 15 }, y: { name: '数量', unit: '台' }, lines: () => [{ name: '白天', of: (min) => roundOf(min * 60, false) }, { name: '夜间', of: (min) => roundOf(min * 60, true) }] }],
    trial: {
      inputs: [{ key: 'min', name: '存活时间', unit: '分钟', first: 5, from: 0, to: 60, step: 0.5 }],
      facts: ({ min }) => [{ name: '白天数量', unit: '台', value: roundOf(min * 60, false) }, { name: '夜间数量', unit: '台', value: roundOf(min * 60, true) }],
    },
  },
  {
    id: 'cordon',
    name: '封锁线射击',
    group: 'robots',
    formula: [
      '玩家距封锁墙不足 {wallM} 且距哨戒炮不足 {rangeM} 时，瞄准 {aimS} 后连射 {shots}，每发间隔 {shotEveryS}',
      '攻击驻军后 {angryS} 内，距哨戒炮不足 {angryM} 即遭射击',
      '[最大偏角] = {strayDeg}，奔跑时 × {running}',
    ],
    params: {
      wallM: { name: '触发射击的距墙距离', unit: '米' },
      rangeM: { name: '射程', unit: '米' },
      angryS: { name: '报复时间', unit: '秒' },
      angryM: { name: '报复射程', unit: '米' },
      aimS: { name: '瞄准时间', unit: '秒' },
      shots: { name: '每次连射', unit: '发' },
      shotEveryS: { name: '连射间隔', unit: '秒' },
      strayDeg: { name: '最大偏角', unit: '度' },
      running: { name: '奔跑时偏角倍数' },
    },
    curves: [
      {
        name: '距离与命中率',
        x: { name: '距离', unit: '米', from: 1, to: 60 },
        y: { name: '命中率', ...share },
        lines: () => [
          { name: '站立', of: (far) => guardHits(far, false) },
          { name: '奔跑', of: (far) => guardHits(far, true) },
        ],
      },
    ],
    trial: {
      inputs: [{ key: 'far', name: '距离', unit: '米', first: 15, from: 1, to: 60, step: 1 }, ROBOT_LEVEL],
      facts: ({ far, level }) => {
        const { damage, everyS } = robotOf('sentry', level)
        const each = (isRunning: boolean) => guardHits(far, isRunning) * GUARD.shots * damage
        return [
          { name: '站立时每轮预期伤害', value: each(false) },
          { name: '奔跑时每轮预期伤害', value: each(true) },
          { name: `站立时可承受轮数（${HEALTH} ${HEALTH_MAX}）`, unit: '轮', value: each(false) > 0 ? Math.ceil(HEALTH_MAX / each(false)) : null, none: '不受伤害' },
          { name: '每轮间隔', unit: '秒', value: GUARD.aimS + everyS },
        ]
      },
    },
  },
  ...ROBOT_KINDS.map(robotShown),
]

function robotShown(kind: RobotKind): GameFunction {
  const first = robotOf(kind)
  // (What it alone may leave one with; the rest is of the wounds'.)
  const own = numberKeys(`robot-${kind}`)
  const params: Record<string, Param> = {
    health: { name: HEALTH },
    damage: { name: '单次伤害' },
    everyS: { name: '攻击间隔', unit: '秒' },
    reach: { name: '攻击距离', unit: '米' },
    v: { name: '追击速度', unit: '米/秒' },
    strollV: { name: '游荡速度', unit: '米/秒' },
    mass: { name: '质量（人形机为 1）' },
    xp: { name: '经验' },
    share: { name: '出现权重' },
    fromS: { name: '开始出现的存活时间', unit: '秒' },
    dropChance: { name: '掉落概率', ...share },
    luck: { name: '掉落品质系数' },
    ...(first.burst && { burstDamage: { name: '自爆伤害' }, burstR: { name: '自爆半径', unit: '米' } }),
    ...(first.sprayR !== undefined && { sprayR: { name: '喷洒距离', unit: '米' } }),
    ...(first.callR !== undefined && { callR: { name: '警报范围', unit: '米' } }),
    ...(first.byNight !== undefined && { byNight: { name: '夜间出现权重倍数', unit: '倍' } }),
    ...(first.guard !== undefined && { guard: { name: '正面受到的伤害比例', ...share } }),
    ...Object.fromEntries((first.gives ?? []).flatMap(({ effect }) => [[effect, { name: `${effectWord(effect)}概率`, ...share }], [`${effect}S`, { name: `${effectWord(effect)}时间`, unit: '秒' }]]).filter(([key]) => own.includes(key as string))),
  }
  const harmOf = (level: number) => harmBy(kind, level)
  return {
    id: `robot-${kind}`,
    name: robotWord(kind),
    group: 'robots',
    formula: [`[${HEALTH}] = {health} × (1 + [每级增幅] × ([等级] − 1))`, first.burst ? '[自爆伤害] = {burstDamage} × (1 + [每级增幅] × ([等级] − 1))' : '[单次伤害] = {damage} × (1 + [每级增幅] × ([等级] − 1))', '[出现概率] = {share} ÷ [权重总和]'],
    params,
    pages: [{ id: `functions/drops-${kind}`, name: '掉落物品' }],
    curves: [
      { name: `等级与${HEALTH}`, x: LEVEL_AXIS, y: { name: HEALTH }, lines: () => [{ name: HEALTH, of: (level) => robotOf(kind, level).health }] },
      { name: '等级与单次伤害', x: LEVEL_AXIS, y: { name: '单次伤害' }, lines: () => [{ name: '单次伤害', of: harmOf }] },
    ],
    trial: {
      inputs: [ROBOT_LEVEL, WEAPON_INPUT],
      facts: ({ level, weapon }) => {
        const is = robotOf(kind, level)
        const w = gearOf(WEAPON_KINDS[weapon]) as Weapon
        const n = w.damage > 0 ? Math.ceil(is.health / w.damage) : null
        const all = ROBOT_KINDS.reduce((sum, k) => sum + robotOf(k).share, 0)
        return [
          { name: HEALTH, value: is.health },
          { name: '击毁所需攻击次数', unit: '次', value: n, none: '无法击毁' },
          { name: '击毁所需时间', unit: '秒', value: n && (n - 1) * w.everyS, none: '无法击毁' },
          { name: '击倒同等级玩家（体格 0）所需次数', unit: '次', value: blowsTo(kind, level, healthAt(level)), none: '不受伤害' },
          { name: '出现概率', ...share, value: all ? is.share / all : 0 },
        ]
      },
      draw: {
        name: '掉落分布',
        each: '击毁',
        times: 1000,
        of: ({ level }, rnd) => {
          const got = dropsOf(kind, 0, rnd, level)
          return got.length ? [...new Set(got.map((s) => gearWord(s.kind)))] : ['无掉落']
        },
      },
    },
  }
}
