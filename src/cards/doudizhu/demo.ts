// The table playing itself, for the menu's scene: three robots dealing, bidding and playing out deal
// after deal, at a player's pace.

import { playBot } from './bot'
import type { DoudizhuRoom } from './room'
import { seeded } from '@/shared/random'
import { Table } from './game'

export function autoplay(room: DoudizhuRoom, still = false) {
  const t = new Table({ rnd: seeded(Date.now() % 100000) })
  room.show(t.snap())
  let timer = 0
  let stopped = false
  const later = (ms: number, fn: () => void) => {
    timer = window.setTimeout(() => {
      if (stopped) return
      // Each move waits for the last to have been shown.
      if (room.busy) later(200, fn)
      else fn()
    }, ms)
  }
  const step = () => {
    if (t.phase === 'wait' || t.phase === 'done') t.deal()
    else playBot(t, t.turn)
    room.play(t.drain())
    // A pause to look at the end before the next deal; a still page plays one deal and stops.
    const over = t.phase === 'done'
    if (over && still) return
    later(over ? 3200 : 900, step)
  }
  later(600, step)
  return () => {
    stopped = true
    clearTimeout(timer)
  }
}
