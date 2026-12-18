// How far the player has come in each set of levels (courses.ts), kept in the browser: the levels open to them (each
// one passed opens the next), the level they were last on (to go on from), and the fewest moves each took them.

import { ANYCUBE, type Course } from './courses'

/** anycube's own levels (levels.json, made by scripts/anycube-levels.mjs). */
export const LEVELS = ANYCUBE.levels

export type Progress = { open: number; at: number; best: Record<number, number> }

const FRESH: Progress = { open: 1, at: 0, best: {} }

export function loadProgress(c: Course = ANYCUBE): Progress {
  if (!c.key) return { ...FRESH, open: c.levels.length }
  try {
    const p = JSON.parse(localStorage.getItem(c.key) ?? (c.oldKey && localStorage.getItem(c.oldKey)) ?? '') as Progress
    if (typeof p.open === 'number' && p.best && typeof p.best === 'object') {
      const open = Math.max(1, Math.min(c.levels.length, p.open))
      return { open, at: typeof p.at === 'number' ? Math.max(0, Math.min(open - 1, p.at)) : open - 1, best: p.best }
    }
  } catch {}
  return FRESH
}

function keep(c: Course, p: Progress) {
  try {
    if (c.key) localStorage.setItem(c.key, JSON.stringify(p))
  } catch {}
  return p
}

/** Level `i` (from 0) of `c` begun: the one to go on from. */
export function reached(i: number, c: Course = ANYCUBE) {
  return keep(c, { ...loadProgress(c), at: i })
}

/** Level `i` (from 0) of `c` passed in `moves` moves: the next one opened, the fewest kept. */
export function passed(p: Progress, i: number, moves: number, c: Course = ANYCUBE): Progress {
  const n = c.levels.length
  const best = { ...p.best, [i]: Math.min(p.best[i] ?? Infinity, moves) }
  return keep(c, { open: Math.max(p.open, Math.min(n, i + 2)), at: Math.min(n - 1, i + 1), best })
}

/** Whether every level of `c` has been passed. */
export const isAllPassed = (c: Course = ANYCUBE) => loadProgress(c).best[c.levels.length - 1] !== undefined
