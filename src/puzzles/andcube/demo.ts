// andcube playing itself, for the menu's scene: level after level, each solved in its fewest moves.

import { solve, readLevel } from './game'
import { LEVELS } from './levels'
import type { Stage } from './stage'

/** The first level shown is one of these on (the first few are too small to look at). */
const FROM = 8

/** Plays `stage` until the returned function is called. `onRest` is to be called by the stage as the cube comes to rest. */
export function autoplay(stage: Stage) {
  let i = FROM + Math.floor(Math.random() * (LEVELS.length - FROM))
  let way: number[] = []
  let timer = 0
  const begin = () => {
    stage.setLevel(LEVELS[i])
    way = solve(readLevel(LEVELS[i])) ?? []
  }
  begin()
  return {
    onRest(won: boolean) {
      clearTimeout(timer)
      timer = window.setTimeout(
        () => {
          if (won) {
            i = (i + 1) % LEVELS.length
            if (i < FROM) i = FROM
            return begin()
          }
          const d = way.shift()
          if (d !== undefined) stage.push(d as 0 | 1 | 2 | 3)
        },
        won ? 900 : 520,
      )
    },
    stop() {
      clearTimeout(timer)
    },
  }
}
