// How long a player plays: from one input to the next, and no longer than IDLE_MS after the last (the account service's rule, the same on
// every site). Run by the server for its rooms (worker/plays.ts) and by the page for what is played in it (components/usePlayTime.ts).

export const IDLE_MS = 5 * 60_000
/** Time played is written down once there is so much of it, or the player goes. */
export const WRITE_MS = 60_000

/** Up to when the time is written down, and the last input (epoch ms). */
export type PlayClock = { countedAt: number; inputAt: number }
/**
 * What has happened by now: an input; the player gone; or nothing, but the game has asked nothing of the player since the clock was
 * last run (the other's turn, both of them here), which is playing too.
 */
export type PlayEvent = { isInput?: boolean; isEnd?: boolean; isWaiting?: boolean }

export const newClock = (now: number): PlayClock => ({ countedAt: now, inputAt: now })

/** The clock run up to `now`, and the time to write down, if any. */
export function runClock({ countedAt, inputAt }: PlayClock, now: number, { isInput, isEnd, isWaiting }: PlayEvent) {
  const to = isWaiting ? now : Math.min(now, inputAt + IDLE_MS)
  const isDue = isEnd || to < now || to - countedAt >= WRITE_MS
  return {
    clock: { countedAt: isDue ? now : countedAt, inputAt: isInput || isWaiting ? now : inputAt },
    span: isDue && to > countedAt ? { from: countedAt, to } : null,
  }
}
