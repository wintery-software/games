// anycube playing itself, for the menu's scene: level after level, each solved in its fewest moves.

import { type Action, readLevel, solve } from './game'
import type { LessonDemo } from './lessons'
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

/** How long a finger takes to show what it does before it is done (ms), and the wait after the last of it. */
const CUE_MS = 650
const AGAIN_MS = 1400

/**
 * A lesson's little board played by itself, over and over: each thing done shown by `cue` first (a finger's stroke),
 * then done; once all is done (or the head lost, or won), the board set out again. A timed one's lava wells up as its
 * seconds go, and over all at the end, which sets it out again. `onRest` and `onBegin` are the stage's.
 */
export function lessonPlay(stage: Stage, demo: LessonDemo, index: number, cue: (a: Action) => void) {
  let i = 0
  let timer = 0
  const seconds = demo.level.seconds ?? 0
  let raf = 0
  let end = 0
  const rise = () => {
    const k = 1 - (end - performance.now()) / (seconds * 1000)
    stage.setUrgency(k)
    if (k >= 1) return stage.flood()
    raf = requestAnimationFrame(rise)
  }
  const later = (ms: number, fn: () => void) => {
    clearTimeout(timer)
    timer = window.setTimeout(fn, ms)
  }
  const again = () => {
    i = 0
    stage.setLevel(demo.level, index)
  }
  const next = () => {
    const a = demo.way[i++]
    // (A timed one waits for its lava.)
    if (a === undefined) return seconds ? undefined : later(AGAIN_MS, again)
    cue(a)
    later(CUE_MS, () => {
      stage.act(a)
      // (A turn of the view leaves the head at rest: the next after it.)
      if (a === 'left' || a === 'right') later(700, next)
    })
  }
  again()
  return {
    onBegin() {
      i = 0
      if (!seconds) return
      cancelAnimationFrame(raf)
      end = performance.now() + seconds * 1000
      raf = requestAnimationFrame(rise)
    },
    onRest(won: boolean) {
      if (won) return again()
      later(500, next)
    },
    stop() {
      clearTimeout(timer)
      cancelAnimationFrame(raf)
    },
  }
}
