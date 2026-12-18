// What a level brings in that none before it had (a kind of column, a hazard, a way to play), each shown once:
// a card before the level begins that says what it does. Which have been shown is kept in the browser.

import type { Course } from './courses'
import type { Action, Level } from './game'

/** A lesson's picture: a little board played by itself, over and over (`way`: what is done on it, in turn). */
export type LessonDemo = { level: Level; way: Action[] }

export type Lesson = { key: string; title: string; text: string; demo: LessonDemo }

const row = (rows: string[], start: [number, number], exit: [number, number], way: Action[], more: Partial<Level> = {}): LessonDemo => ({ level: { rows, start, exit, ...more }, way })

/** Every lesson, in the order they come. */
export const LESSONS: Lesson[] = [
  { key: 'move', title: '滑动', text: '一路到底！在屏幕上滑动，Cubico 会一直滑行，直到被更高的岩柱挡住。滑出边缘会坠落，世界线重启。滑进虫洞，跃迁到下一条世界线。', demo: row(['112', '..1'], [0, 0], [2, 1], [0]) },
  { key: 'drop', title: '落下', text: '小心脚下！滑到更低的岩柱上，会落下并停下。', demo: row(['011', '1..'], [2, 0], [0, 1], [2]) },
  { key: 'turn', title: '转动视角', text: '换个角度看看！滑动转动条或点击两端，可转动视角。Cubico 被岩柱挡住时，会透出它的轮廓。', demo: row(['4.', '.1', '.1'], [1, 1], [1, 2], ['right', 'right', 'left', 'left']) },
  { key: 'arrow', title: '传送带', text: '身不由己！滑到传送带上，会改朝它的方向滑行。', demo: row(['11', '.1', '.2'], [0, 0], [1, 2], [0], { tiles: ['.v', '..', '..'] }) },
  { key: 'cracked', title: '裂缝柱', text: '过河拆桥！离开后，裂缝柱会碎裂，只能经过一次。', demo: row(['1112'], [0, 0], [3, 0], [0], { tiles: ['.c..'] }) },
  { key: 'spring', title: '弹簧', text: '更上一层楼！从弹簧上滑出会跳起一层，能跳上高一层的岩柱。落到哪根岩柱上，就在哪里停下。', demo: row(['1123'], [0, 0], [3, 0], [0], { tiles: ['.j..'] }) },
  { key: 'brittle', title: '碎石柱', text: '硬碰硬！滑向更高的碎石柱，会立刻把它撞到和 Cubico 一样高。Cubico 停在它前面，再滑一次才能过去。', demo: row(['1', '3', '2'], [0, 0], [0, 2], [1, 1], { tiles: ['.', 'x', '.'] }) },
  { key: 'brake', title: '地毯', text: '说停就停！滑到地毯上会立刻停下。', demo: row(['111', '..1'], [0, 0], [2, 1], [0], { tiles: ['.o.', '...'] }) },
  { key: 'lava', title: '岩浆', text: '步步紧逼！每滑行几次，岩浆上涨一层。滑到被淹没的岩柱上会坠落。', demo: row(['112', '00.'], [0, 0], [2, 0], [0], { lava: [0, 1] }) },
  { key: 'switch', title: '开关与闸门', text: '一开一关！滑过开关时，黄色闸门会升起或降下。', demo: row(['111', '..1'], [0, 0], [2, 1], [0], { tiles: ['.sg', '...'] }) },
  { key: 'quake', title: '地震', text: '地动山摇！每滑行几次会发生地震，颜色不同的岩柱随之升起或降下。', demo: row(['112', '.1.'], [0, 0], [2, 0], [0], { tiles: ['...', '.Q.'], quake: 1 }) },
  { key: 'portal', title: '传送门', text: '瞬间移动！滑进传送门，会从同色的另一扇传送门出来，方向不变。', demo: row(['11', '..', '12'], [0, 0], [1, 2], [0], { tiles: ['.a', '..', 'a.'] }) },
  { key: 'seen', title: '错觉', text: '眼见为实！只要中间没有遮挡，看起来相连的岩柱可直接滑过去，看起来就在下方的可直接落上去。转动视角，找出新的路。', demo: row(['..12', '2...'], [0, 1], [3, 0], ['left', 0], { seen: true }) },
  { key: 'timed', title: '岩浆涌升', text: '争分夺秒！岩浆正从深处涌上来。在它漫过岩柱之前，滑进虫洞。', demo: row(['112'], [0, 0], [2, 0], [0], { seconds: 4 }) },
]

/** What level `i` of `c` asks of the player (the basics on its first levels, where it teaches them). */
function asks(c: Course, i: number) {
  const level = c.levels[i]
  const tiles = (level.tiles ?? []).join('')
  const has = (chars: string) => [...chars].some((c) => tiles.includes(c))
  const keys = new Set<string>()
  if (!c.isBasicsTaught && i === 0) keys.add('move')
  if (!c.isBasicsTaught && i === 1) keys.add('drop')
  if (!c.isBasicsTaught && i === c.turnFrom) keys.add('turn')
  if (has('<>^v')) keys.add('arrow')
  if (has('c')) keys.add('cracked')
  if (has('x')) keys.add('brittle')
  if (has('j')) keys.add('spring')
  if (has('o')) keys.add('brake')
  if (level.lava) keys.add('lava')
  if (has('sgG')) keys.add('switch')
  if (level.quake) keys.add('quake')
  if (has('ab')) keys.add('portal')
  if (level.seen) keys.add('seen')
  if (level.seconds) keys.add('timed')
  return keys
}

const KEY = 'games:anycube-taught'
/** Where it was kept while the game was called andcube: read too. */
const OLD_KEY = 'games:andcube-taught'

function taught(): Set<string> {
  try {
    return new Set(JSON.parse(localStorage.getItem(KEY) ?? localStorage.getItem(OLD_KEY) ?? '[]') as string[])
  } catch {
    return new Set()
  }
}

/** Every level of `c` before level `i`, by its index. */
const before = (c: Course, i: number) => Array.from({ length: i }, (_, j) => j)

/** The lessons level `i` of `c` brings in, shown or not. */
export function lessonsOf(c: Course, i: number): Lesson[] {
  const earlier = new Set(before(c, i).flatMap((j) => [...asks(c, j)]))
  const fresh = asks(c, i)
  return LESSONS.filter((l) => fresh.has(l.key) && !earlier.has(l.key))
}

/** The lessons to look at again on level `i` of `c`: what it brings in; else what is on it; else the basics. */
export function lessonsAgain(c: Course, i: number): Lesson[] {
  const fresh = lessonsOf(c, i)
  if (fresh.length) return fresh
  const on = asks(c, i)
  const there = LESSONS.filter((l) => on.has(l.key))
  return there.length ? there : LESSONS.filter((l) => BASICS.includes(l.key))
}

/** The lessons of what every level has. */
const BASICS = ['move', 'drop', 'turn']

/**
 * The lessons not shown yet of what level `i` of `c` has, and of the basics up to it (none, where the set knows
 * them): so a level opened before those that bring its things in still teaches them first.
 */
export function lessonsFor(c: Course, i: number): Lesson[] {
  const shown = taught()
  // (A set that knows the basics, as Anycube Mirage and a workshop level, teaches only its own things.)
  const basics = c.isBasicsTaught ? [] : before(c, i).flatMap((j) => [...asks(c, j)].filter((k) => BASICS.includes(k)))
  const on = new Set([...asks(c, i), ...basics])
  return LESSONS.filter((l) => on.has(l.key) && !shown.has(l.key))
}

/** Lesson `key` shown: not again. */
export function learned(key: string) {
  const shown = taught()
  shown.add(key)
  localStorage.setItem(KEY, JSON.stringify([...shown]))
}

/** Every lesson to be shown again, as each comes in (the settings' 重置教学). */
export function forgetLessons() {
  localStorage.removeItem(KEY)
  localStorage.removeItem(OLD_KEY)
}
