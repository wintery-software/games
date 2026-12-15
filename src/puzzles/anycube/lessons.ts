// What a level brings in that none before it had (a kind of column, a hazard, a way to play), each shown once:
// a card before the level begins that says what it does. Which have been shown is kept in the browser.

import type { Action, Level } from './game'

/** A lesson's picture: a little board played by itself, over and over (`way`: what is done on it, in turn). */
export type LessonDemo = { level: Level; way: Action[] }

export type Lesson = { key: string; title: string; text: string; demo: LessonDemo }

const row = (rows: string[], start: [number, number], exit: [number, number], way: Action[], more: Partial<Level> = {}): LessonDemo => ({ level: { rows, start, exit, ...more }, way })

/**
 * A lesson's yard: a small flat floor (its columns' heights, `tiles` on it), walled a step higher on its two far
 * sides only, so that nothing stands between the eye and what it shows; the wormhole out of reach on the far corner.
 * Every lesson plays in one, never on a level's board, and never goes into the wormhole: it shows its one thing and
 * plays again.
 */
function yard(floor: string[], start: [number, number], way: Action[], { tiles, ...more }: Partial<Level> = {}): LessonDemo {
  const wall = String(Math.max(...floor.join('').split('').map(Number)) + 1)
  const w = floor[0].length
  const rows = [...floor.map((r) => r + wall), wall.repeat(w + 1)]
  return row(rows, start, [w, floor.length], way, { ...(tiles ? { tiles: [...tiles.map((t) => t + '.'), '.'.repeat(w + 1)] } : {}), ...more })
}

/** Every lesson, in the order they come. */
export const LESSONS: Lesson[] = [
  { key: 'move', title: '滑动', text: '一路到底！在屏幕上滑动，Cubico 会一直滑行，直到被更高的岩柱挡住。滑进虫洞，跃迁到下一条世界线。', demo: yard(['1111', '1111', '1111'], [0, 1], [0]) },
  { key: 'drop', title: '落下', text: '小心脚下！滑到更低的岩柱上，会落下并停下。滑出边缘会坠落，世界线重启。', demo: yard(['1111', '1100', '1100'], [0, 1], [0]) },
  { key: 'turn', title: '转动视角', text: '换个角度看看！滑动转动条或点击两端，可转动视角。挡住 Cubico 的岩柱会变成半透明。', demo: row(['111', '141', '111'], [2, 2], [0, 2], ['right', 'right', 'left', 'left']) },
  { key: 'arrow', title: '传送带', text: '身不由己！滑到传送带上，会改朝它的方向滑行。', demo: yard(['1111', '1111', '1111'], [0, 0], [0], { tiles: ['..v.', '....', '....'] }) },
  { key: 'cracked', title: '裂缝柱', text: '过河拆桥！离开后，裂缝柱会碎裂，只能经过一次。', demo: yard(['1111', '1111', '1111'], [0, 1], [0], { tiles: ['....', '..c.', '....'] }) },
  { key: 'spring', title: '弹簧', text: '更上一层楼！从弹簧上滑出，可滑到高一层的岩柱上。', demo: yard(['1112', '1111', '1111'], [0, 0], [0], { tiles: ['..j.', '....', '....'] }) },
  { key: 'brittle', title: '碎石柱', text: '硬碰硬！撞向更高的碎石柱，会把它撞到和 Cubico 一样高，随后停下。', demo: yard(['1111', '1112', '1111'], [0, 1], [0], { tiles: ['....', '...x', '....'] }) },
  { key: 'brake', title: '地毯', text: '说停就停！滑到地毯上会立刻停下。', demo: yard(['1111', '1111', '1111'], [0, 1], [0], { tiles: ['....', '..o.', '....'] }) },
  { key: 'lava', title: '岩浆', text: '步步紧逼！每滑行几次，岩浆上涨一层。滑到被淹没的岩柱上会坠落。', demo: yard(['1111', '0000', '1111'], [0, 0], [0], { lava: [0, 1] }) },
  { key: 'switch', title: '开关与闸门', text: '一开一关！滑过开关时，黄色闸门会升起或降下。', demo: yard(['11111', '11111', '11111'], [0, 1], [0], { tiles: ['.....', '..s.g', '.....'] }) },
  { key: 'quake', title: '地震', text: '地动山摇！每滑行几次会发生地震，颜色不同的岩柱随之升起或降下。', demo: yard(['1111', '1111', '1111'], [0, 0], [0], { tiles: ['....', '..Q.', '....'], quake: 1 }) },
  { key: 'portal', title: '传送门', text: '瞬间移动！滑进传送门，会从同色的另一扇传送门出来，方向不变。', demo: yard(['1111', '1111', '1111'], [0, 0], [0], { tiles: ['..a.', '....', '..a.'] }) },
  { key: 'seen', title: '错觉', text: '眼见为实！看起来相连、中间没有遮挡的岩柱，可直接滑过去。转动视角，找出新的路。', demo: row(['....12', '......', '33....'], [0, 2], [5, 0], ['left', 0], { seen: true }) },
  { key: 'timed', title: '岩浆涌升', text: '争分夺秒！岩浆正从深处涌上来。在它漫过岩柱之前，滑进虫洞。', demo: yard(['1111', '1111', '1111'], [0, 1], [0], { seconds: 4 }) },
]

/** What level `i` asks of the player. */
function asks(level: Level, i: number) {
  const tiles = (level.tiles ?? []).join('')
  const has = (chars: string) => [...chars].some((c) => tiles.includes(c))
  const keys = new Set<string>()
  if (i === 0) keys.add('move')
  if (i === 1) keys.add('drop')
  if (i === 2) keys.add('turn')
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

/** The lessons level `i` (of `levels`) brings in, shown or not. */
export function lessonsOf(levels: Level[], i: number): Lesson[] {
  const before = new Set(levels.slice(0, i).flatMap((l, j) => [...asks(l, j)]))
  const fresh = asks(levels[i], i)
  return LESSONS.filter((l) => fresh.has(l.key) && !before.has(l.key))
}

/** The lessons to look at again on level `i`: what it brings in; else what is on it; else the basics. */
export function lessonsAgain(levels: Level[], i: number): Lesson[] {
  const fresh = lessonsOf(levels, i)
  if (fresh.length) return fresh
  const on = asks(levels[i], i)
  const there = LESSONS.filter((l) => on.has(l.key))
  return there.length ? there : LESSONS.filter((l) => BASICS.includes(l.key))
}

/** The lessons of what every level has. */
const BASICS = ['move', 'drop', 'turn']

/** The lessons level `i` (of `levels`) brings in that have not been shown yet. */
export function lessonsFor(levels: Level[], i: number): Lesson[] {
  const shown = taught()
  return lessonsOf(levels, i).filter((l) => !shown.has(l.key))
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
