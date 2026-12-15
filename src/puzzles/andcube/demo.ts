// andcube playing itself, for the menu's scene: level after level, each solved in its fewest moves.

import { type Action, readLevel, solve } from './game'
import { LEVELS } from './levels'
import type { Stage } from './stage'

/** The first level shown is one of these on (the first few are too small to look at). */
const FROM = 8

/** Plays `stage` until the returned function is called. `onRest` is to be called by the stage as the head comes to rest. */
export function autoplay(stage: Stage) {
  let i = FROM + Math.floor(Math.random() * (LEVELS.length - FROM))
  let way: Action[] = []
  let timer = 0
  const begin = () => {
    stage.setLevel(LEVELS[i], i)
    way = solve(readLevel(LEVELS[i])) ?? []
  }
  begin()
  return {
    onRest(won: boolean) {
      clearTimeout(timer)
      if (won) {
        i = (i + 1) % LEVELS.length
        if (i < FROM) i = FROM
        return begin()
      }
      timer = window.setTimeout(() => {
        const a = way.shift()
        if (a !== undefined) stage.act(a)
        // (A turn of the view leaves the head at rest: the next move after it.)
        if (a === 'left' || a === 'right') window.setTimeout(() => this.onRest(false), 600)
      }, 520)
    },
    stop() {
      clearTimeout(timer)
    },
  }
}
