// anycube's levels (levels.json, made by scripts/anycube-levels.mjs), and how far the player has come,
// kept in the browser: the levels open to them (each one passed opens the next), the level they were last
// on (to go on from), and the fewest moves each took them.

import type { Level } from './game'
import file from './levels.json'

export const LEVELS = file as (Level & { fewest: number })[]

// (Not the first version's 'games:andcube': its levels are gone, and a place in them means nothing in these.)
const KEY = 'games:anycube-progress'
/** Where it was kept while the game was called andcube: read too, so that no one loses their place. */
const OLD_KEY = 'games:andcube-progress'

export type Progress = { open: number; at: number; best: Record<number, number> }

export function loadProgress(): Progress {
  try {
    const p = JSON.parse(localStorage.getItem(KEY) ?? localStorage.getItem(OLD_KEY) ?? '') as Progress
    if (typeof p.open === 'number' && p.best && typeof p.best === 'object') {
      const open = Math.max(1, Math.min(LEVELS.length, p.open))
      return { open, at: typeof p.at === 'number' ? Math.max(0, Math.min(open - 1, p.at)) : open - 1, best: p.best }
    }
  } catch {}
  return { open: 1, at: 0, best: {} }
}

function keep(p: Progress) {
  try {
    localStorage.setItem(KEY, JSON.stringify(p))
  } catch {}
  return p
}

/** Level `i` (from 0) begun: the one to go on from. */
export function reached(i: number) {
  return keep({ ...loadProgress(), at: i })
}

/** Level `i` (from 0) passed in `moves` moves: the next one opened, the fewest kept. */
export function passed(p: Progress, i: number, moves: number): Progress {
  const best = { ...p.best, [i]: Math.min(p.best[i] ?? Infinity, moves) }
  return keep({ open: Math.max(p.open, Math.min(LEVELS.length, i + 2)), at: Math.min(LEVELS.length - 1, i + 1), best })
}
