import { useEffect } from 'react'

import { account } from '@/components/account'
import { gameAt } from '@/shared/catalog'
import { newClock, type PlayEvent, runClock, WRITE_MS } from '@/shared/playClock'

const INPUTS = ['pointerdown', 'pointermove', 'keydown', 'wheel'] as const

/** The time the game on the screen is played, told to the server (worker/plays.ts) while an account is signed in; `isInRoom`: its room counts it. */
export function usePlayTime(isInRoom: boolean) {
  useEffect(() => {
    const game = gameAt(location.pathname)?.id
    if (isInRoom || !game) return
    let clock = newClock(Date.now())
    const run = (event: PlayEvent) => {
      const now = Date.now()
      const next = runClock(clock, now, event)
      clock = next.clock
      if (!next.span || !account()) return
      const body = JSON.stringify({ game, startedMsAgo: now - next.span.from, endedMsAgo: now - next.span.to })
      // (`keepalive`: the page may be on its way out.)
      void fetch('/api/plays', { method: 'POST', keepalive: true, headers: { 'Content-Type': 'application/json' }, body }).catch(() => {})
    }
    const onInput = () => run({ isInput: true })
    // Out of sight, it is not played till the next input.
    const onVisibility = () => {
      if (!document.hidden) return
      run({ isEnd: true })
      clock.inputAt = 0
    }
    for (const type of INPUTS) addEventListener(type, onInput, { capture: true, passive: true })
    document.addEventListener('visibilitychange', onVisibility)
    const timer = setInterval(run, WRITE_MS, {})
    return () => {
      for (const type of INPUTS) removeEventListener(type, onInput, { capture: true })
      document.removeEventListener('visibilitychange', onVisibility)
      clearInterval(timer)
      run({ isEnd: true })
    }
  }, [isInRoom])
}
