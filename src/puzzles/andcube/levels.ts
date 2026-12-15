// andcube's levels (levels.json, made by scripts/andcube-levels.mjs), and how far the player has come,
// kept in the browser: the levels open to them (each one passed opens the next) and the fewest moves
// each took them.

import type { Level } from './game'
import file from './levels.json'

export const LEVELS = file as (Level & { fewest: number })[]

const KEY = 'games:andcube'

export type Progress = { open: number; best: Record<number, number> }

export function loadProgress(): Progress {
  try {
    const p = JSON.parse(localStorage.getItem(KEY) ?? '') as Progress
    if (typeof p.open === 'number' && p.best && typeof p.best === 'object') return { open: Math.max(1, Math.min(LEVELS.length, p.open)), best: p.best }
  } catch {}
  return { open: 1, best: {} }
}

/** Level `i` (from 0) passed in `moves` moves: the next one opened, the fewest kept. */
export function passed(p: Progress, i: number, moves: number): Progress {
  const best = { ...p.best, [i]: Math.min(p.best[i] ?? Infinity, moves) }
  const next = { open: Math.max(p.open, Math.min(LEVELS.length, i + 2)), best }
  try {
    localStorage.setItem(KEY, JSON.stringify(next))
  } catch {}
  return next
}
