// anycube's sets of levels, each played on its own: anycube (levels.json, no way the view makes), Anycube Mirage
// (mirage.json, the view's ways; open once anycube is passed), and any set made elsewhere (a level from the workshop,
// one level long). Both files are made by scripts/anycube-levels.mjs.

import type { Action, Level } from './game'
import anycubeFile from './levels.json'
import mirageFile from './mirage.json'
import { type World, WORLDS } from './worlds'

export type CourseLevel = Level & { fewest?: number }

export type Course = {
  id: string
  /** Its name, as the menu and the top bar show it. */
  name: string
  levels: CourseLevel[]
  /** Where how far the player has come is kept in the browser (null: nowhere, each time from the first). */
  key: string | null
  /** Where it was kept before, read too. */
  oldKey?: string
  /** Its worlds in turn, each with how many of its levels are set in it (WORLDS' indices, or a world of its own). */
  chapters: { world: number | World; count: number }[]
  /** The first level (from 0) that the view can be turned on. */
  turnFrom: number
  /** Whether the basics (sliding, dropping, turning the view) are known before its first level: else its first levels teach them. */
  isBasicsTaught: boolean
  /** Whether its lessons are shown (none for a level made in the workshop); true if not given. */
  hasLessons?: boolean
  /** Where its way back leads, and where it goes once its last level is passed. */
  back: string
  /** The folder its levels' break-ups are baked into (public/models/anycube/…), or none. */
  baked: string | null
  /**
   * Called as level `i` is passed in `moves` moves, by `way` (each move and turn of the view, in turn, as game.ts's act()
   * takes them), before the next comes in: returns true when it takes over: the game then stays on the won level, going
   * neither on nor back.
   */
  onPassed?: (i: number, moves: number, way: Action[]) => boolean | void
}

const WORLD = Object.fromEntries(WORLDS.map((w, i) => [w.name, i])) as Record<string, number>

/** anycube: a hundred levels, twenty a world. */
export const ANYCUBE: Course = {
  id: 'anycube',
  name: 'Anycube',
  levels: anycubeFile as CourseLevel[],
  key: 'games:anycube-progress',
  oldKey: 'games:andcube-progress',
  chapters: ['石阶', '裂谷', '岩浆', '地震', '视界'].map((name) => ({ world: WORLD[name], count: 20 })),
  turnFrom: 2,
  isBasicsTaught: false,
  back: '/puzzles/',
  baked: '',
}

/** Anycube Mirage: the ways the view makes, among illusions; the last five against the clock. */
export const MIRAGE: Course = {
  id: 'mirage',
  name: 'Anycube Mirage',
  levels: mirageFile as CourseLevel[],
  key: 'games:anycube-mirage-progress',
  chapters: [
    { world: WORLD['错觉'], count: 12 },
    { world: WORLD['视界'], count: 5 },
  ],
  turnFrom: 0,
  isBasicsTaught: true,
  back: '/puzzles/',
  baked: 'mirage',
}

export const COURSES = [ANYCUBE, MIRAGE]

/** The chapter (from 0) level `i` of `c` is in, and where the chapter begins. */
export function chapterOf(c: Course, i: number) {
  let from = 0
  for (const [n, ch] of c.chapters.entries()) {
    if (i < from + ch.count || n === c.chapters.length - 1) return { chapter: n, from }
    from += ch.count
  }
  return { chapter: 0, from: 0 }
}

/** The world level `i` of `c` is set in. */
export const worldIn = (c: Course, i: number): World => worldAt(c.chapters[chapterOf(c, i).chapter]?.world ?? 0)

/** A chapter's world: one of WORLDS (by its index), or its own. */
export const worldAt = (w: number | World): World => (typeof w === 'number' ? WORLDS[w] : w)

/** The set being played, if it is none of COURSES (one made elsewhere: a workshop's level, a random world line). */
let playing: { course: Course } | null = null

/**
 * Says which set is being played (Anycube.tsx, as it begins): placeOf() knows its levels too, until the function it
 * returns is called (and another has not been said since).
 */
export function setPlaying(course: Course) {
  const mine = { course }
  playing = COURSES.includes(course) ? null : mine
  return () => {
    if (playing === mine) playing = null
  }
}

/** The course and place of `level`, if it is one of the sets' own or of the set being played (not a lesson's little board). */
export function placeOf(level: Level) {
  for (const course of playing ? [...COURSES, playing.course] : COURSES) {
    const i = course.levels.indexOf(level)
    if (i >= 0) return { course, i }
  }
  return null
}
