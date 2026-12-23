// What a code stone's code is written with: the little language of the world (`build`, `me`, `rule`, `world`, `on`,
// `every`, `log`), which runs inside the sandbox before the player's code (`PRELUDE`), the examples a player starts
// from, and the page an AI is given to write one.
//
// The code sees only the view the world gives it each step (`View`), and does things only by asking (`Ask`): the
// world (game.ts) checks every ask, whatever the code is.

import { MATERIALS, PARTS } from './kinds'
import { WEATHERS, type WeatherKind } from './weather'

/** Something a script's eye sees, or `me.owner`. */
export type Seen = { kind: 'player' | 'sheep' | 'machine'; id: string; name: string; x: number; y: number; z: number }

/** What a script knows, each step. */
export type View = {
  /** The world's clock (s, only for how long things take), and whether it is night there (sun.ts). */
  time: number
  isNight: boolean
  weather: WeatherKind
  tablet: { x: number; y: number; z: number }
  owner: { kind: 'player'; id: string; name: string }
  /** What it has built, null before it stands. */
  body: { x: number; y: number; z: number; energy: number; parts: Record<string, number>; holding: Seen | null } | null
  near: Seen[]
  events: { name: string; by?: Seen }[]
}

/** A thing to build: kind, shape, facing, and where from the machine's middle. */
export type PieceAsk = [kind: string, shape: string, facing: number, x: number, y: number, z: number]
export type Point = { x: number; y: number; z: number }

/** What a script asks of the world. */
export type Ask =
  | { do: 'build'; pieces: PieceAsk[] }
  | { do: 'walk'; to: Point | 'random' | string }
  | { do: 'fly'; to: Point }
  | { do: 'stop' }
  | { do: 'say'; text: string }
  | { do: 'fire'; at: Point }
  | { do: 'grab'; id: string }
  | { do: 'drop' }
  | { do: 'dig'; at: Point }
  | { do: 'place'; kind: string; at: Point }
  | { do: 'rule'; name: 'gravity' | 'speed'; value: number }
  | { do: 'log'; text: string }

/** Runs in the sandbox before the player's code, and answers the code's turn: `(view, isLook)`. `send` is the host's, one ask as JSON. */
export const PRELUDE = `(() => {
'use strict'
const send = globalThis.send; delete globalThis.send
const say = (o) => send(JSON.stringify(o))
const SIDES = { front: 0, right: 1, back: 2, left: 3 }
const sideOf = (f) => typeof f === 'number' ? ((f % 4) + 4) % 4 | 0 : SIDES[f] ?? 0
const span = (r, name) => { if (typeof r === 'number') return [r, r]; if (Array.isArray(r) && r.length === 2 && r.every(Number.isFinite)) return r[0] <= r[1] ? r : [r[1], r[0]]; throw new TypeError(name + ' 应为一个数或 [起, 止]') }
let view = { time: 0, isNight: false, weather: 'clear', body: null, near: [], events: [], owner: {}, tablet: { x: 0, y: 0, z: 0 } }
let pieces = [], isFirst = true
const built = new Set()
const put = (kind, x, y, z, o = {}) => { if (![x, y, z].every(Number.isFinite)) throw new TypeError('位置应为三个数：左右、上下、前后'); if (pieces.length >= 400) throw new RangeError('搭得太多了'); pieces.push([String(kind), o.shape ?? 'block', sideOf(o.facing), Math.round(x), Math.round(y), Math.round(z)]) }
const each = (x, y, z, f) => { const [a, b] = span(x, 'x'), [c, d] = span(y, 'y'), [e, g] = span(z, 'z'); if ((b - a + 1) * (d - c + 1) * (g - e + 1) > 1000) throw new RangeError('范围太大'); for (let j = c; j <= d; j++) for (let i = a; i <= b; i++) for (let k = e; k <= g; k++) f(i, j, k, i === a || i === b, k === e || k === g) }
globalThis.build = Object.freeze({
  block: (m, x, y, z, o) => put(m, x, y, z, o),
  slab: (m, x, y, z, o) => put(m, x, y, z, { ...o, shape: 'slab' }),
  pillar: (m, x, y, z, o) => put(m, x, y, z, { ...o, shape: 'pillar' }),
  wall: (m, x, y, z, o) => put(m, x, y, z, { ...o, shape: 'wall' }),
  part: (p, x, y, z, o) => { put(p, x, y, z, o); built.add(String(p)) },
  box: (m, { x, y, z }) => each(x, y, z, (i, j, k) => put(m, i, j, k)),
  floor: (m, { x, z, y = 0 }) => each(x, y, z, (i, j, k) => put(m, i, j, k)),
  walls: (m, { x, z, y }) => each(x, y, z, (i, j, k, a, b) => { if (a || b) put(m, i, j, k) }),
  roof: (m, { x, z, y }) => { const [a, b] = span(x, 'x'), [c, d] = span(z, 'z'), along = b - a >= d - c, n = along ? d - c + 1 : b - a + 1
    each(x, 0, z, (i, _, k) => { const at = along ? k - c : i - a, up = Math.min(at, n - 1 - at), ridge = n % 2 === 1 && at === n >> 1; put(m, i, y + up, k, { shape: ridge ? 'slab' : 'roof', facing: along ? (at < n / 2 ? 2 : 0) : (at < n / 2 ? 3 : 1) }) }) },
})
const pointOf = (a, y) => { if (a && typeof a === 'object') { const p = Array.isArray(a) ? { x: a[0], y: a[1], z: a[2] } : a; if ([p.x, p.y, p.z].every(Number.isFinite)) return { x: p.x, y: p.y, z: p.z } } throw new TypeError('这里需要一个目标，或位置 {x, y, z}') }
const here = () => { const b = view.body ?? view.tablet; return { x: b.x, y: b.y, z: b.z } }
const distance = (a, b = here()) => { a = pointOf(a); b = pointOf(b); return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) }
globalThis.distance = distance
const has = (p) => view.body ? view.body.parts[p] > 0 : built.has(p)
const need = (f, name) => { if (typeof f !== 'function') throw new TypeError(name + ' 需要一个函数'); return f }
const watches = [], timers = [], hears = []
const isExcept = (e, x) => x != null && (Array.isArray(x) ? x.some((q) => isExcept(e, q)) : typeof x === 'object' ? x.id === e.id : x === e.id || x === e.name)
const all = (kind, o = {}) => view.near.filter((e) => (!kind || e.kind === kind) && distance(e) <= (o.range ?? 20) && !isExcept(e, o.except)).sort((a, b) => distance(a) - distance(b))
const eye = Object.freeze({ all, nearest: (kind, o) => all(kind, o)[0], on: (kind, f, o = {}) => { watches.push({ kind, f: need(f, 'me.eye.on'), range: o.range ?? 8, except: o.except, seen: new Set() }) } })
const horn = Object.freeze({ say: (t) => say({ do: 'say', text: String(t) }) })
const cannon = Object.freeze({ fire: (a) => say({ do: 'fire', at: pointOf(a) }) })
const claw = Object.freeze({ get holding() { return view.body?.holding ?? null }, grab: (a) => { if (!a?.id) throw new TypeError('抓手需要一个目标'); say({ do: 'grab', id: a.id }) }, drop: () => say({ do: 'drop' }), dig: (a) => say({ do: 'dig', at: pointOf(a) }), place: (k, a) => say({ do: 'place', kind: String(k), at: pointOf(a) }) })
const part = (p, o) => ({ get: () => has(p) ? o : undefined, enumerable: true })
globalThis.me = Object.freeze(Object.defineProperties({
  distance: (a) => distance(a), walk: (to) => say({ do: 'walk', to: typeof to === 'string' ? to : pointOf(to) }), flyTo: (to) => say({ do: 'fly', to: pointOf(to) }), stop: () => say({ do: 'stop' }),
}, { position: { get: here, enumerable: true }, tablet: { get: () => ({ ...view.tablet }), enumerable: true }, owner: { get: () => view.owner, enumerable: true }, energy: { get: () => view.body?.energy ?? 0, enumerable: true }, eye: part('eye', eye), horn: part('horn', horn), cannon: part('cannon', cannon), claw: part('claw', claw) }))
globalThis.rule = Object.freeze({ gravity: (v) => say({ do: 'rule', name: 'gravity', value: +v }), speed: (v) => say({ do: 'rule', name: 'speed', value: +v }) })
globalThis.world = Object.freeze({ get time() { return view.time }, get isNight() { return view.isNight }, get weather() { return view.weather } })
globalThis.every = (s, f) => { if (!(s > 0)) throw new TypeError('every 的第一个参数是秒数'); if (timers.length >= 20) throw new RangeError('every 太多了'); timers.push({ s, f: need(f, 'every'), at: 0 }) }
globalThis.on = (name, f) => { if (hears.length >= 20) throw new RangeError('on 太多了'); hears.push({ name, f: need(f, 'on') }) }
const show = (v) => typeof v === 'string' ? v : v instanceof Error ? v.message : (() => { try { return JSON.stringify(v) ?? String(v) } catch { return String(v) } })()
globalThis.log = (...a) => say({ do: 'log', text: a.map(show).join(' ') })
globalThis.console = Object.freeze({ log: globalThis.log, warn: globalThis.log, error: globalThis.log })
const flush = () => { if (pieces.length) { const p = pieces; pieces = []; say({ do: 'build', pieces: p }) } }
return (json, isLook) => {
  view = JSON.parse(json)
  if (isLook) return
  if (isFirst) { isFirst = false; return flush() }
  for (const e of view.events) for (const h of hears) if (h.name === e.name) h.f(e.by)
  if (has('eye')) for (const w of watches) { const now = all(w.kind, w); for (const e of now) if (!w.seen.has(e.id)) w.f(e); w.seen = new Set(now.map((e) => e.id)) }
  for (const t of timers) if (view.time >= t.at) { t.at = Math.max(t.at + t.s, view.time); t.f() }
  flush()
}
})()`

export type Example = 'scarecrow' | 'fort' | 'drone' | 'moon'

/** What a player starts from. */
export const EXAMPLES: Record<Example, { name: string; code: string }> = {
  scarecrow: {
    name: '骂人的稻草人',
    code: `// 位置都是：左右、上下、前后
build.pillar('wood', 0, 0, 0)
build.block('iron', 0, 1, 0)
build.part('eye', 0, 2, 0)
build.part('horn', 1, 1, 0)

me.eye.on('player', (p) => {
  me.horn.say(p.name + '，滚出我的麦田！')
})
`,
  },
  fort: {
    name: '会走的堡垒',
    code: `for (const x of [-2, 0, 2])
  for (const z of [-2, 2]) build.part('leg', x, 0, z)

build.floor('wood', { x: [-2, 2], z: [-2, 2], y: 1 })
build.walls('brick', { x: [-2, 2], z: [-1, 1], y: [2, 3] })
build.roof('straw', { x: [-2, 2], z: [-1, 1], y: 4 })
build.part('cannon', -2, 2, 2)
build.part('eye', 2, 2, 2)

every(1, () => {
  // 除了主人，谁靠近就打谁
  const enemy = me.eye.nearest('player', { range: 12, except: me.owner })
  if (enemy) me.cannon.fire(enemy)
  else me.walk('random')
})
`,
  },
  drone: {
    name: '偷羊的无人机',
    code: `build.block('iron', 0, 1, 0)
for (const x of [-1, 1]) build.part('propeller', x, 1, 0)
build.part('eye', 0, 1, 1)
build.part('claw', 0, 0, 0)

const home = me.tablet

every(0.5, () => {
  if (me.claw.holding) {
    if (me.distance(home) > 4) me.flyTo({ x: home.x, y: home.y + 3, z: home.z })
    else me.claw.drop()
    return
  }
  // 找一只还不在家里的羊
  const sheep = me.eye.all('sheep', { range: 30 }).find((s) => distance(s, home) > 6)
  if (!sheep) return
  if (me.distance(sheep) < 3) me.claw.grab(sheep)
  else me.flyTo({ x: sheep.x, y: sheep.y + 1, z: sheep.z })
})
`,
  },
  moon: {
    name: '月球',
    code: `build.block('alloy', 0, 0, 0)
build.part('lamp', 0, 1, 0)

// 改写周围 8 格的规则：重力只有五分之一，走路快一半
rule.gravity(0.2)
rule.speed(1.5)
`,
  },
}

const list = (o: Record<string, { name: string }>) => Object.entries(o).map(([k, v]) => `'${k}' ${v.name}`).join('、')

/** The page for an AI: what the code may use, and what it may not. */
export const GUIDE = `你在为一个多人开放世界游戏写「代码碑」的代码（JavaScript）。代码在沙盒里运行，没有网络、没有定时器，只能用下面这些。

一、搭东西（位置依次为左右、上下、前后，整数，0,0,0 是机器的正中最底层）
build.block(材料, x, y, z, { facing })　build.slab 半块　build.pillar 柱子　build.wall 薄墙
build.part(零件, x, y, z, { facing })
build.box(材料, { x: [起,止], y: [起,止], z: [起,止] })　build.floor(材料, { x, z, y })　build.walls(材料, { x, z, y })　build.roof(材料, { x, z, y })
facing：'front' | 'right' | 'back' | 'left'
材料：${list(MATERIALS)}
零件：${list(Object.fromEntries(Object.entries(PARTS).filter(([k]) => k !== 'tablet')))}
所有东西必须连成一体，最大 12×12×10 格、200 块，材料从主人的背包里扣。

二、机器自己（没装对应的零件，me.eye 等就是 undefined）
me.position　me.tablet（代码碑的位置）　me.owner　me.energy（满 100，每秒恢复 5）　me.distance(目标)
me.walk('random' | 'north' | 'south' | 'east' | 'west' | 目标)：需要机械腿或轮子
me.flyTo(目标)：需要螺旋桨，每 25 块至少一个　me.stop()
me.eye.nearest('player' | 'sheep' | 'machine', { range, except })　me.eye.all(...)　me.eye.on('player', (p) => {}, { range })：看见时触发，最远 30 格
me.horn.say('文字')
me.cannon.fire(目标)：耗 15 能量，间隔 1.5 秒
me.claw.grab(羊或玩家)　me.claw.drop()　me.claw.holding　me.claw.dig(位置)　me.claw.place(材料, 位置)：伸手 4 格以内
目标是看见的东西，或 { x, y, z }；看见的东西有 kind、id、name、x、y、z。

三、规则、时间和天气
rule.gravity(0.1 到 3)　rule.speed(0.3 到 3)：改写代码碑周围 8 格内的重力和走路速度
every(秒, 函数)　on('hit' | 'night' | 'day' | 'weather', 函数)　world.time　world.isNight　distance(a, b)　log(...)
world.weather（与现实天气一致）：${Object.entries(WEATHERS).map(([k, name]) => `'${k}' ${name}`).join('、')}；天气变化时触发 on('weather', 函数)

例子：
${EXAMPLES.drone.code}
只输出代码。我想要的是：`
/** The most characters in a code stone. */
export const CODE_MAX = 8000

export const isExample = (k: unknown): k is Example => typeof k === 'string' && Object.hasOwn(EXAMPLES, k)
