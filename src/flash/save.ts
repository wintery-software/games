import { useCallback, useEffect, useRef, useState } from 'react'

import type { Game, SaveFrame, SaveRule } from './games'
import type { RuffleElement } from './ruffle'
import { ROOT, type Shell, shellIn } from './shell'

// A Flash game's progress, kept for a game that keeps none itself: the game is played in its shell
// (scripts/flash-shell.mjs), which loads it into _level1 and lets the page read and write its variables. While a
// level is played, the level's number and what games.json keeps with it (`save`) are kept in this browser each
// time the level changes; taking it up again follows the game's steps (`resume`), a few frames apart, so each
// frame's own script has run before the next step: the timelines sent to the frames that set the level up, and
// the kept values written back. The first level seen in a visit is never kept: it is where the game starts, or
// the level just taken up again.

/** How often the game is looked at (ms). */
const WATCH_MS = 500
/** Between two steps of taking progress up again (ms): a few of a game's frames. */
const STEP_MS = 150

const frameOf = (frame: SaveFrame, level: number | string) => (typeof frame === 'number' ? frame : Number(level) + frame.plusLevel)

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
 * The game's kept progress (`progress`), kept as it is played, and the way to take it up again (`resume()`), or
 * to start any level afresh (`resume(level)`), while the game is in (`isIn`).
 */
export function useFlashSave(game: Game, player: RuffleElement | null) {
  const [progress, setProgress] = useState<Progress | null>(() => (game.save ? readProgress(game) : null))
  const [isIn, setIn] = useState(false)
  const isResuming = useRef(false)

  useEffect(() => {
    const rule = game.save
    if (!rule) return
    let seen: unknown
    const t = setInterval(() => {
      const shell = shellIn(player)
      const frame = shell?.shellGet(`${ROOT}._currentframe`)
      setIn(typeof frame === 'number')
      if (!shell || isResuming.current) return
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

  const resume = useCallback(
    async (level?: number) => {
      const shell = shellIn(player)
      const from = level === undefined ? progress : { level, values: {} }
      if (!shell || !game.save || !from) return
      isResuming.current = true
      try {
        await resumeIn(shell, game.save, from)
      } finally {
        isResuming.current = false
      }
    },
    [game, player, progress],
  )

  return { progress, isIn, resume }
}

/** Takes `progress` up again in the game, by its steps (`rule.resume`), each a few frames after the last. */
export async function resumeIn(shell: Shell, rule: SaveRule, progress: Progress) {
  for (const step of rule.resume) {
    if ('write' in step) {
      shell.shellSet(`${ROOT}.${rule.level}`, progress.level)
      for (const [name, value] of Object.entries(progress.values)) shell.shellSet(`${ROOT}.${name}`, value)
    } else shell.shellGoto(step.clip ? `${ROOT}.${step.clip}` : ROOT, frameOf(step.goto, progress.level))
    await new Promise((r) => setTimeout(r, STEP_MS))
  }
}

/**
 * Where the player is in the game now, for a report of a problem (GameBase's `report`): the level as the game holds
 * it, the frame its root is at, and the progress kept in this browser.
 */
export function placeIn(game: Game, player: RuffleElement | null, progress: Progress | null) {
  const shell = shellIn(player)
  return {
    flash: game.id,
    level: game.save && shell ? (shell.shellGet(`${ROOT}.${game.save.level}`) ?? null) : null,
    frame: shell?.shellGet(`${ROOT}._currentframe`) ?? null,
    kept: progress,
  }
}
