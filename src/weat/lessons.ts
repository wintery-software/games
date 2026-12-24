// How Weat is played, a lesson for each thing one does: what it says to one with a keyboard and a mouse, and to one
// with a phone (i18n, weat/lessons.ts); the keys it shows; and what is done, over and over, on its little stage (lessonPlay.ts).

import { t as say } from '@/i18n'
import type { Messages } from '@/i18n/keys'
import type { Channel } from './chat'
import { gearOf, NO_SLOT } from './gear'
import type { Gun } from './guns'
import { type Script, thing } from './lessonPlay'
import { NORTH_TURN } from './map'
import { nextZoom, ZOOM_FIRST, ZOOM_LEAST, ZOOM_MOST } from './mapZoom'
import { DRAG_RAD } from './turning'

export type Lesson = {
  /** What it says is among the messages by this (i18n, `weat.lesson`). */
  key: Exclude<keyof Messages['weat']['lesson'], 'how' | 'player' | 'said' | 'cap'>
  /** The keys and the mouse's buttons, row by row as they lie; '': a gap as wide as a key. */
  caps: string[][]
  /** What of the screen is shown over the picture. */
  has: ('bar' | 'bag' | 'stick' | 'jump' | 'attack' | 'map' | 'chat' | 'car')[]
  script: Script
  /** The same where things are used by holding (the settings, `useBy`), where that is otherwise. */
  scriptByHolding?: Script
}

/** What a lesson says of how it is done: one thing a line; each key in square brackets (components/WeatKey.tsx). `isSideways`: on a phone held so; `isHeld`: where things are used by holding. */
export function lessonText({ key }: Lesson, { isTouch, isSideways, isHeld }: { isTouch: boolean; isSideways: boolean; isHeld: boolean }) {
  const of = `weat.lesson.${key}`
  const ways = isTouch ? (isSideways ? ['sideways', 'touch'] : ['touch']) : ['keys']
  const said = ways.flatMap((way) => (isHeld ? [`${of}.${way}Held`, `${of}.${way}`] : [`${of}.${way}`])).find(say.has)
  return say(said as 'weat.lesson.move.keys')
}
/** What a key or a button of the mouse is called. */
export const capName = (cap: string) => (say.has(`weat.lesson.cap.${cap}`) ? say(`weat.lesson.cap.${cap}` as 'weat.lesson.cap.space') : cap)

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
    yield* t.press('space', 'jump', () => t.jump())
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
  if (!t.isTouch) {
    // The pistol thrown away.
    yield 0.6
    yield* t.press('2', '1', () => t.take(1))
    yield 0.6
    yield* t.press('G', '1', () => t.put(1, null))
  }
  yield AGAIN_S
}

const reload: Script = function* (t) {
  const { holds, reloadS } = gearOf('pistol') as Gun
  t.place([-1.4, 0], [1, 0])
  t.carry({ 0: thing('pistol', 1, 2), 1: thing('pistolRounds', 30) })
  yield 0.6
  if (!t.isTouch) yield* t.move(t.middle, 0.5)
  for (let i = 0; i < 2; i++) {
    yield* t.use(() => t.wield())
    yield 0.45
  }
  yield 0.5
  yield* t.press('R', 'reload', () => t.fill(reloadS))
  yield reloadS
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
  t.show({ held: ['left'], dragged: 10 })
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
    yield* t.click(() => t.show({ picked: [15, 16] }), ['Ctrl', 'left'])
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
  t.place([0, 0], t.isTouch ? [0, -1] : [1, 1])
  yield 0.6
  const { x, y, w } = t.size
  const drag = w * DRAG
  if (!t.isTouch) {
    t.point([{ x, y }])
    for (const zoom of [2, 1.1, 1.6]) {
      t.show({ held: ['wheel'] })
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
    t.show({ held: ['right'] })
    yield* t.during(0.8, (k) => (t.point([{ x: x - drag * k, y }], true), t.turnTo(NORTH_TURN + drag * k * DRAG_RAD)))
    yield* t.during(0.8, (k) => (t.point([{ x: x - drag * (1 - k), y }], true), t.turnTo(NORTH_TURN + drag * (1 - k) * DRAG_RAD)))
    t.show({ held: [] })
    t.point([{ x, y }])
    yield 0.35
    t.show({ held: ['middle'] })
    yield* t.during(0.8, (k) => (t.point([{ x: x - drag * k, y }], true), t.lookAside(-drag * k)))
    yield* t.during(0.8, (k) => (t.point([{ x: x - drag * (1 - k), y }], true), t.lookAside(-drag * (1 - k))))
    t.show({ held: [] })
    t.point([{ x, y }])
    yield 0.35
    t.show({ held: ['V'] })
    yield 0.2
    t.show({ held: [] })
    // (Until the way the player faces is straight up.)
    yield* t.during(0.8, (k) => t.turnTo(NORTH_TURN - (Math.PI / 4) * k * k * (3 - 2 * k)))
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
  t.place([0, 0], [1, 0])
  yield 0.5
  yield* t.press('M', 'map', () => t.show({ panel: 'map' }))
  yield 1.5
  yield* t.press('M', 'close', () => t.show({ panel: null }))
  yield 0.5
  // The small one farther, then nearer, and as it was.
  if (t.isTouch) {
    yield* t.move('zoom', 0.5)
    for (const [from, to] of [[ZOOM_FIRST, ZOOM_LEAST], [ZOOM_LEAST, ZOOM_MOST], [ZOOM_MOST, ZOOM_FIRST]]) yield* t.during(0.35 * Math.abs(to - from) + 0.35, (k) => (t.show({ mapZoom: from + (to - from) * k }), t.point([t.placeOf('zoom')], true)))
    t.point([t.placeOf('zoom')], false)
  } else {
    let zoom = ZOOM_FIRST
    do {
      zoom = nextZoom(zoom)
      yield* t.press('N', 'zoom', () => t.show({ mapZoom: zoom }))
      yield 0.35
    } while (zoom !== ZOOM_FIRST)
  }
  yield 0.4
  // Turned away, and by the compass back to north; and once more, to the way they face.
  yield* t.during(0.6, (k) => t.turnTo(NORTH_TURN + 0.7 * k))
  yield 0.2
  yield* t.move('compass', 0.6)
  yield* t.click(() => t.faceNorth())
  yield 1
  yield* t.click(() => t.faceForward())
  yield AGAIN_S
}

const chat: Script = function* (t) {
  const line = say('weat.lesson.said')
  t.place([0, 0], [0, -1])
  const write = (channel: Channel, text: string | null, said: string | null = null) => t.show({ chat: { channel, text, said } })
  yield 0.6
  yield* t.press('enter', 'chat', () => write('near', ''))
  yield 0.6
  yield* t.press('Tab', 'channel', () => write('city', ''))
  t.point(null)
  yield 0.4
  for (let i = 1; i <= line.length; i++) {
    write('city', line.slice(0, i))
    yield 0.16
  }
  yield 0.4
  t.show({ held: ['enter'] })
  yield 0.12
  write('city', null, line)
  yield 0.2
  t.show({ held: [] })
  yield 1.8
}

export const LESSONS: Lesson[] = [
  { key: 'move', caps: [['W', ''], ['Shift', 'A', 'S', 'D']], has: ['stick'], script: move },
  { key: 'jump', caps: [['space']], has: ['jump', 'attack'], script: jump },
  { key: 'attack', caps: [['left']], has: ['jump', 'attack'], script: attack },
  { key: 'items', caps: [['1', '2', '3', 'left', 'right', 'G']], has: ['bar', 'attack'], script: items(false), scriptByHolding: items(true) },
  { key: 'reload', caps: [['left', 'R', 'Z']], has: ['bar', 'attack'], script: reload },
  { key: 'pack', caps: [['B', 'left', 'Ctrl', 'Shift', '3', 'F', 'right', 'G']], has: ['bag'], script: pack },
  { key: 'indoors', caps: [['F']], has: [], script: indoors },
  { key: 'drive', caps: [['W', ''], ['F', 'space', 'A', 'S', 'D']], has: ['stick', 'car'], script: driving },
  { key: 'camera', caps: [['wheel', 'Q', 'E', 'V', 'right', 'middle']], has: [], script: camera },
  { key: 'map', caps: [['M', 'N', 'left']], has: ['map'], script: map },
  { key: 'chat', caps: [['enter', 'Tab']], has: ['chat'], script: chat },
]
