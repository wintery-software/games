// How Weat is played, a lesson for each thing one does: what it says to one with a keyboard and a mouse, and to one
// with a phone; the keys it shows; and what is done, over and over, on its little stage (lessonPlay.ts).

import type { Channel } from './chat'
import { gearOf, NO_SLOT } from './gear'
import type { Gun } from './guns'
import { type Script, thing } from './lessonPlay'
import { NORTH_TURN } from './map'
import { DRAG_RAD } from './turning'

export type Lesson = {
  key: string
  title: string
  /** How it is done: one thing a line; each key in square brackets (components/WeatKey.tsx). */
  keys: string
  touch: string
  /** The same on a phone held sideways, where that is otherwise. */
  sideways?: string
  /** The keys and the mouse's buttons, row by row as they lie; '': a gap as wide as a key. */
  caps: string[][]
  /** What of the screen is shown over the picture. */
  has: ('bar' | 'bag' | 'stick' | 'jump' | 'attack' | 'map' | 'chat' | 'car')[]
  script: Script
  /** The same where things are used by holding (the settings, `useBy`), where that is otherwise. */
  byHolding?: Partial<Pick<Lesson, 'keys' | 'touch' | 'sideways' | 'script'>>
}

/** Between one round of a lesson and the next (s). */
const AGAIN_S = 1
const SWING_WAIT_S = 0.75
/** How far a drag goes, of the picture's width; and how far two fingers are from their middle. */
const DRAG = 0.24
const FINGERS = 0.1

const move: Script = function* (t) {
  t.place([-1, -1], [0, 1])
  yield 0.5
  for (const [cap, way] of [['W', [0, 1]], ['D', [1, 0]], ['S', [0, -1]], ['A', [-1, 0]]] as const) {
    yield* t.go(way, 1, cap)
    yield 0.12
  }
  yield 0.4
  yield* t.go([1, 0], 0.65, 'D', true)
  yield 0.3
  yield* t.go([-1, 0], 0.65, 'A', true)
  yield AGAIN_S
}

const jump: Script = function* (t) {
  t.place([0, -0.4], [0, -1])
  yield 0.6
  for (let i = 0; i < 2; i++) {
    yield* t.press('空格', 'jump', () => t.jump())
    yield 1
  }
  yield 0.4
}

const attack: Script = function* (t) {
  t.place([-1.5, 0], [1, 0])
  t.carry({ 0: thing('bat') })
  t.haunt([3, 0.6])
  yield 0.5
  if (!t.isTouch) yield* t.move(() => t.target, 0.7)
  for (let i = 0; i < 2; i++) {
    while (t.farOff > 1.7) {
      if (!t.isTouch) yield* t.move(() => t.target, 0)
      yield 0
    }
    yield* t.use(() => t.wield())
    yield SWING_WAIT_S
  }
  yield AGAIN_S
}

const EATEN_S = 2
const items = (isHeld: boolean): Script => function* (t) {
  t.place([0, 0], [0, -1])
  t.carry({ 0: thing('bat'), 1: thing('pistol', 1, (gearOf('pistol') as Gun).holds), 2: thing('apple', 3), 3: thing('bandage', 2) })
  yield 0.8
  for (const slot of [1, 2]) {
    yield* t.press(`${slot + 1}`, `${slot}`, () => t.take(slot))
    yield 0.8
  }
  if (!t.isTouch) yield* t.move(t.middle, 0.5)
  yield* t.consume(EATEN_S, isHeld)
  yield 0.8
  // Put away again.
  yield* t.press('3', '2', () => t.take(NO_SLOT))
  yield AGAIN_S
}

const reload: Script = function* (t) {
  const { holds, reloadS } = gearOf('pistol') as Gun
  t.place([-2, 0], [1, 0])
  t.carry({ 0: thing('pistol', 1, 2), 1: thing('pistolRounds', 30) })
  yield 0.6
  if (!t.isTouch) yield* t.move(t.middle, 0.5)
  for (let i = 0; i < 2; i++) {
    yield* t.use(() => t.wield())
    yield 0.45
  }
  yield 0.5
  yield* t.press('R', 'reload', () => t.fill(reloadS))
  yield reloadS - 0.2
  t.fill(null)
  t.put(0, thing('pistol', 1, holds))
  t.put(1, thing('pistolRounds', 30 - holds))
  yield AGAIN_S
}

const pack: Script = function* (t) {
  t.place([0, 0], [0, -1])
  t.carry({ 0: thing('bat'), 10: thing('fireAxe'), 12: thing('bandage', 4), 15: thing('water', 2), 16: thing('jerky', 3) })
  yield 0.6
  yield* t.press('B', 'bag', () => t.show({ panel: 'pack' }))
  yield 0.5
  // Dragged to its place.
  yield* t.move('10', 0.5)
  t.show({ held: ['左键'], dragged: 10 })
  yield* t.move('1', 0.8, true)
  t.swap(10, 1)
  t.show({ held: [], dragged: null })
  t.point([t.placeOf('1')], false)
  yield 0.6
  if (t.isTouch) {
    yield* t.move('12', 0.5)
    t.show({ dragged: 12 })
    yield* t.move('2', 0.8, true)
    t.swap(12, 2)
    t.show({ dragged: null })
    t.point([t.placeOf('2')], false)
  } else {
    yield* t.move('12', 0.5)
    yield 0.2
    yield* t.press(['Ctrl', '3'], '12', () => t.swap(12, 2))
    // Two picked, and thrown away.
    yield 0.5
    yield* t.move('15', 0.5)
    yield* t.click(() => t.show({ picked: [15] }))
    yield* t.move('16', 0.3)
    yield* t.click(() => t.show({ picked: [15, 16] }), ['Ctrl', '左键'])
    yield 0.4
    yield* t.press('G', '16', () => (t.put(15, null), t.put(16, null), t.show({ picked: [] })))
  }
  yield AGAIN_S
}

const indoors: Script = function* (t) {
  t.indoors(4.2, 2.6, 1.5, 1.5)
  yield 0.7
  const goTo = function* () {
    yield* t.walkTo(1.5, 1.55)
    yield* t.walkTo(1.5, 1.5)
  }
  const open = () => (t.light('fridge'), t.show({ panel: 'store' }))
  if (t.isTouch) {
    // From where they stand: the thing, then what to do with it.
    t.light('fridge')
    yield* t.press([], 'thing', () => t.light('fridge', true))
    yield 0.6
    yield* t.press([], 'doing', () => t.light('fridge'))
    t.point(null)
    yield* goTo()
    open()
  } else {
    yield* goTo()
    t.light('fridge')
    yield 0.8
    yield* t.press('F', 'thing', () => t.light('fridge', true))
    yield 0.8
    yield* t.press('F', 'doing', open)
  }
  yield 1.8
}

/** A car that stands in its lane; and the way it goes along the street, on the picture, and to either side of that. */
const CAR = { x: 0, z: -2.1, facing: -Math.PI / 2, look: 5 }
const ALONG = [-0.85, 0.53] as const
const LEFTWARD = [-0.98, 0.17] as const
const RIGHTWARD = [-0.72, 0.69] as const
const driving: Script = function* (t) {
  t.park(CAR.x, CAR.z, CAR.facing, CAR.look)
  t.place([0.4, -2.2], [0, 1])
  yield 0.5
  yield* t.goToCar()
  yield 0.6
  yield* t.press('F', 'thing', () => t.sit(true))
  yield 0.6
  yield* t.drive(['W'], ALONG, 1.3)
  yield* t.drive(['W', 'A'], LEFTWARD, 0.6)
  yield* t.drive(['W', 'D'], RIGHTWARD, 0.9)
  yield* t.drive(['W', 'A'], ALONG, 0.35)
  yield* t.drive(['W'], ALONG, 0.3)
  yield* t.brake()
  yield 0.4
  yield* t.drive(['S'], [-ALONG[0], -ALONG[1]], 1.1)
  yield* t.brake()
  yield 0.5
  yield* t.press('F', 'getOut', () => t.sit(false))
  yield AGAIN_S
}

const camera: Script = function* (t) {
  t.place([0, 0], [0, -1])
  yield 0.6
  const { x, y, w } = t.size
  const drag = w * DRAG
  if (!t.isTouch) {
    t.point([{ x, y }])
    for (const zoom of [2, 1.1, 1.6]) {
      t.show({ held: ['滚轮'] })
      t.stage.setZoom(zoom)
      yield 0.45
      t.show({ held: [] })
      yield 0.25
    }
    for (const [cap, way] of [['Q', 1], ['E', -1]] as const) {
      t.show({ held: [cap] })
      t.turnKeys = way
      yield 0.4 // no further: past it a building stands before the player
      t.turnKeys = 0
      t.show({ held: [] })
      yield 0.35
    }
    t.show({ held: ['右键'] })
    yield* t.during(0.8, (k) => (t.point([{ x: x - drag * k, y }], true), t.turnTo(NORTH_TURN + drag * k * DRAG_RAD)))
    yield* t.during(0.8, (k) => (t.point([{ x: x - drag * (1 - k), y }], true), t.turnTo(NORTH_TURN + drag * (1 - k) * DRAG_RAD)))
    t.show({ held: [] })
    t.point([{ x, y }])
    yield 0.35
    t.show({ held: ['中键'] })
    yield* t.during(0.8, (k) => (t.point([{ x: x - drag * k, y }], true), t.lookAside(-drag * k)))
    yield* t.during(0.8, (k) => (t.point([{ x: x - drag * (1 - k), y }], true), t.lookAside(-drag * (1 - k))))
    t.show({ held: [] })
    t.point([{ x, y }])
    return yield AGAIN_S
  }
  /** Two fingers, so far from their middle, on a line turned so far (rad), their middle so far aside (px). */
  const fingers = (far: number, turn = 0, aside = 0) => {
    const [a, b] = [Math.cos(turn - 0.6) * far * w, Math.sin(turn - 0.6) * far * w]
    t.point([{ x: x + aside + a, y: y + b }, { x: x + aside - a, y: y - b }], true)
  }
  yield* t.during(0.7, (k) => (fingers(FINGERS * (1 + k)), t.stage.setZoom(1.3 + 0.6 * k)))
  yield* t.during(0.7, (k) => (fingers(FINGERS * (2 - k)), t.stage.setZoom(1.9 - 0.3 * k)))
  yield 0.3
  for (const [from, to] of [[0, 0.8], [0.8, 0]]) yield* t.during(0.8, (k) => (fingers(FINGERS * 1.4, from + (to - from) * k), t.turnTo(NORTH_TURN + from + (to - from) * k)))
  yield 0.3
  for (const [from, to] of [[0, -drag], [-drag, 0]]) yield* t.during(0.8, (k) => (fingers(FINGERS, 0, from + (to - from) * k), t.lookAside(from + (to - from) * k)))
  t.point(null)
  yield AGAIN_S
}

const map: Script = function* (t) {
  t.place([0, 0], [0, -1])
  yield 0.5
  yield* t.press('M', 'map', () => t.show({ panel: 'map' }))
  yield 1.5
  yield* t.press('M', 'close', () => t.show({ panel: null }))
  yield 0.4
  // Turned away, and back to north by the compass.
  yield* t.during(0.6, (k) => t.turnTo(NORTH_TURN + 0.7 * k))
  yield 0.2
  yield* t.move('compass', 0.6)
  yield* t.click(() => t.faceNorth())
  yield AGAIN_S
}

const SAID = '在公园集合'
const chat: Script = function* (t) {
  t.place([0, 0], [0, -1])
  const write = (channel: Channel, text: string | null, said: string | null = null) => t.show({ chat: { channel, text, said } })
  yield 0.6
  yield* t.press('回车', 'chat', () => write('near', ''))
  yield 0.6
  yield* t.press('Tab', 'channel', () => write('city', ''))
  t.point(null)
  yield 0.4
  for (let i = 1; i <= SAID.length; i++) {
    write('city', SAID.slice(0, i))
    yield 0.16
  }
  yield 0.4
  t.show({ held: ['回车'] })
  yield 0.12
  write('city', null, SAID)
  yield 0.2
  t.show({ held: [] })
  yield 1.8
}

export const LESSONS: Lesson[] = [
  { key: 'move', title: '行走', keys: '按 [W] [A] [S] [D] 或 [↑] [←] [↓] [→] 行走\n按住 [Shift] 疾跑', touch: '推动左下角的摇杆行走\n推到边缘疾跑', caps: [['W', ''], ['Shift', 'A', 'S', 'D']], has: ['stick'], script: move },
  { key: 'jump', title: '跳跃', keys: '按 [空格] 跳跃', touch: '点按跳跃按钮', caps: [['空格']], has: ['jump', 'attack'], script: jump },
  { key: 'attack', title: '攻击', keys: '将光标移向目标\n点按 [鼠标左键] 攻击', touch: '点按攻击按钮或目标', caps: [['左键']], has: ['jump', 'attack'], script: attack },
  { key: 'items', title: '道具', keys: '按 [1] 至 [9] 选取道具\n再按一次收起\n点按 [鼠标左键] 使用', touch: '点按道具栏选取道具\n再点按一次收起\n点按攻击按钮使用', sideways: '点按手中道具展开道具栏并选取\n再选取一次收起\n点按攻击按钮使用', caps: [['1', '2', '3', '左键']], has: ['bar', 'attack'], script: items(false), byHolding: { keys: '按 [1] 至 [9] 选取道具\n再按一次收起\n按住 [鼠标左键] 使用', touch: '点按道具栏选取道具\n再点按一次收起\n按住攻击按钮使用', sideways: '点按手中道具展开道具栏并选取\n再选取一次收起\n按住攻击按钮使用', script: items(true) } },
  { key: 'reload', title: '枪械', keys: '将光标移向目标\n点按 [鼠标左键] 射击\n按 [R] 装填', touch: '点按射击按钮向最近的目标射击\n点按目标可指定射击方向\n点按装填按钮装填', caps: [['左键', 'R']], has: ['bar', 'attack'], script: reload },
  { key: 'pack', title: '背包', keys: '按 [B] 打开背包\n拖动道具可移动位置、拖出背包可丢弃\n按 [Ctrl] + [1] 至 [9] 将光标所指道具放入道具栏\n按住 [Ctrl] 或 [Shift] 点按可选取多个道具\n按 [F] 使用、按 [G] 丢弃\n按 [C] 打开人物、按 [J] 打开图鉴', touch: '点按背包按钮打开背包\n拖动道具可移动位置、拖出背包可丢弃\n在背包中点按“人物”打开人物\n点按书本按钮打开图鉴', sideways: '点按背包按钮打开背包\n拖动道具可移动位置、拖出背包可丢弃\n在背包中点按“人物”或“图鉴”将其打开', caps: [['B', '左键', 'Ctrl', 'Shift', '3', 'F', 'G']], has: ['bag'], script: pack },
  { key: 'indoors', title: '室内', keys: '靠近门或室内物品后按 [F]\n也可用 [鼠标右键] 点按', touch: '点按门或室内物品', caps: [['F']], has: [], script: indoors },
  { key: 'drive', title: '驾驶', keys: '靠近空车后按 [F] 上车，再按一次下车\n按 [W] 前进，按 [S] 减速或倒车\n按 [A] 或 [D] 转向\n按 [空格] 刹车', touch: '靠近空车后点按车身上车\n向行驶方向推动摇杆\n按住刹车按钮刹车\n点按下车按钮下车', caps: [['W', ''], ['F', '空格', 'A', 'S', 'D']], has: ['stick', 'car'], script: driving },
  { key: 'camera', title: '镜头', keys: '滚动 [鼠标滚轮] 缩放\n按住 [Q] 或 [E] 旋转镜头\n按住 [鼠标右键] 拖动旋转镜头\n按住 [鼠标中键] 拖动移动镜头', touch: '双指张开或捏合缩放\n双指转动旋转镜头\n双指同向拖动移动镜头', caps: [['滚轮', 'Q', 'E', '右键', '中键']], has: [], script: camera },
  { key: 'map', title: '地图', keys: '按 [M] 打开地图\n点按地点图标或用 [鼠标右键] 放置标记\n点按标记将其删除\n点按指南针使镜头转回正北', touch: '点按小地图打开地图\n点按地点图标或长按地图放置标记\n点按标记将其删除\n点按指南针使镜头转回正北', caps: [['M', '左键']], has: ['map'], script: map },
  { key: 'chat', title: '聊天', keys: '按 [回车] 打开聊天\n再按一次发送\n按 [Tab] 切换队伍、附近、本地频道\n按 [T] 邀请其他玩家组队', touch: '点按聊天按钮打开聊天\n频道分为队伍、附近和本地\n点按左上角的在线人数邀请其他玩家组队', caps: [['回车', 'Tab']], has: ['chat'], script: chat },
]
