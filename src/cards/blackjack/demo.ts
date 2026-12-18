// The table playing itself, for the lobby: a player at the middle seat betting a few chips and
// playing basic strategy, round after round, at a dealer's pace.

import { advise, Blackjack, type Phase } from './game'
import { CHIPS, type Chip } from '../chips'
import { seeded } from '@/shared/random'
import type { BlackjackRoom } from './room'

export function autoplay(room: BlackjackRoom, still = false) {
  const rnd = seeded(Date.now() % 100000)
  const g = new Blackjack({ bankroll: 2500, rnd })
  room.show(g.snap())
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
  const flush = () => room.play(g.drain())
  const step = () => {
    if (g.phase === 'bet' || g.phase === 'done') {
      if (g.bankroll < 50) {
        g.bankroll = 2500
        room.show(g.snap())
      }
      // A few chips, one by one.
      const chips: Chip[] = []
      let want = [25, 50, 75, 100, 150][Math.floor(rnd() * 5)]
      for (let i = CHIPS.length - 1; i >= 0 && want > 0; i--) {
        while (want >= CHIPS[i] && CHIPS[i] <= 100) {
          chips.push(CHIPS[i])
          want -= CHIPS[i]
        }
      }
      chips.forEach((c) => g.addChip(c))
      flush()
      later(700, () => {
        g.deal()
        flush()
        later(900, step)
      })
      return
    }
    if (g.phase === 'insurance') g.insure(false)
    else if (g.phase === 'play') {
      const h = g.hand!
      const m = advise(h.cards.map((t) => t.card), g.dealer[0].card, { double: g.canDouble(), split: g.canSplit() })
      g[m]()
    }
    flush()
    // A pause to look at the result before the next round; a still page deals one round and stops.
    const over = (g.phase as Phase) === 'done'
    if (over && still) return
    later(over ? 2600 : 1100, step)
  }
  later(600, step)
  return () => {
    stopped = true
    clearTimeout(timer)
  }
}
