import { useCallback, useEffect, useState } from 'react'

import type { Game, SaveFrame } from './games'
import type { RuffleElement } from './ruffle'

// A Flash game's progress, kept for a game that keeps none itself: the game is played in its shell
// (scripts/flash-shell.mjs), which loads it into _level1 and lets the page read and write its variables. While a
// level is played, the level's number and what games.json keeps with it (`save`) are kept in this browser each
// time the level changes; taking it up again follows the game's steps (`resume`), a few frames apart, so each
// frame's own script has run before the next step: the timelines sent to the frames that set the level up, and
// the kept values written back. The first level seen in a visit is never kept: it is where the game starts, or
// the level just taken up again.

/** The game's root, where its shell loads it. */
const ROOT = '_level1'
/** How often the game is looked at (ms). */
const WATCH_MS = 500
/** Between two steps of taking progress up again (ms): a few of a game's frames. */
const STEP_MS = 150

const frameOf = (frame: SaveFrame, level: number | string) => (typeof frame === 'number' ? frame : Number(level) + frame.plusLevel)

/** The shell's calls, on the player once the shell runs. */
type Shell = {
  shellGet: (path: string) => unknown
  shellSet: (path: string, value: unknown) => void
  shellGoto: (path: string, frame: number) => void
}
const shellIn = (player: RuffleElement | null) => (player && 'shellGet' in player ? (player as RuffleElement & Shell) : null)

/** What is kept: the level, and the values kept with it, by their names in games.json. */
export type Progress = { level: number | string; values: Record<string, unknown> }

const keyOf = (game: Game) => `games:flash:${game.id}`

function readProgress(game: Game): Progress | null {
  try {
    const kept = JSON.parse(localStorage.getItem(keyOf(game)) ?? 'null') as Progress | null
    return kept && (typeof kept.level === 'number' || typeof kept.level === 'string') ? kept : null
  } catch {
    return null
  }
}

/**
 * The game's kept progress (`progress`), kept as it is played, and the way to take it up again (`resume`, while
 * `canResume`: the game is in).
 */
export function useFlashSave(game: Game, player: RuffleElement | null) {
  const [progress, setProgress] = useState<Progress | null>(() => (game.save ? readProgress(game) : null))
  const [isIn, setIn] = useState(false)

  useEffect(() => {
    const rule = game.save
    if (!rule) return
    let seen: unknown
    const t = setInterval(() => {
      const shell = shellIn(player)
      const frame = shell?.shellGet(`${ROOT}._currentframe`)
      setIn(typeof frame === 'number')
      if (!shell) return
      const level = shell.shellGet(`${ROOT}.${rule.level}`)
      if (level === seen || (typeof level !== 'number' && typeof level !== 'string') || frame !== frameOf(rule.playing, level)) return
      const isFirst = seen === undefined
      seen = level
      if (isFirst) return
      const kept: Progress = { level, values: Object.fromEntries(rule.values.map((v) => [v, shell.shellGet(`${ROOT}.${v}`)])) }
      localStorage.setItem(keyOf(game), JSON.stringify(kept))
      setProgress(kept)
    }, WATCH_MS)
    return () => clearInterval(t)
  }, [game, player])

  const resume = useCallback(async () => {
    const shell = shellIn(player)
    const rule = game.save
    if (!shell || !rule || !progress) return
    for (const step of rule.resume) {
      if ('write' in step) {
        shell.shellSet(`${ROOT}.${rule.level}`, progress.level)
        for (const [name, value] of Object.entries(progress.values)) shell.shellSet(`${ROOT}.${name}`, value)
      } else shell.shellGoto(step.clip ? `${ROOT}.${step.clip}` : ROOT, frameOf(step.goto, progress.level))
      await new Promise((r) => setTimeout(r, STEP_MS))
    }
  }, [game, player, progress])

  return { progress, canResume: isIn && progress !== null, resume }
}
