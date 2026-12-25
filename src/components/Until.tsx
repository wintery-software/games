import type { ReactNode } from 'react'

import { useSecondsLeft } from '@/components/countdown'
import { Tip } from '@/components/kit'
import { lastsText, wholeText } from '@/shared/formats'

// How long something still takes, wherever that is shown, tells when that is: the pointer over it, or a finger on it,
// shows the date and the time, by this browser's clock and as the player has them written (shared/formats.ts).

/** What tells how long there is until `at` (ms), however it tells it; null: no such time, and nothing more is shown of it. */
export function Until({ at, side, isTapped, className, children }: { at: number | null; side?: 'top' | 'bottom' | 'left' | 'right'; /** Not on what a tap does something else with. */ isTapped?: boolean; className?: string; children: ReactNode }) {
  if (at === null || !Number.isFinite(at)) return <span className={className}>{children}</span>
  return (
    <Tip side={side} isTapped={isTapped} content={<span className="whitespace-nowrap tabular-nums">{wholeText(at)}</span>}>
      <time dateTime={new Date(at).toISOString()} className={className}>
        {children}
      </time>
    </Tip>
  )
}

/** The time until `at` (ms), counted down each second. `behindMs`: how far this browser's clock is behind the one `at` is by. */
export function Countdown({ at, behindMs = 0, side, className = 'tabular-nums' }: { at: number; behindMs?: number; side?: 'top' | 'bottom' | 'left' | 'right'; className?: string }) {
  const left = useSecondsLeft(at - behindMs)!
  return (
    <Until at={at} side={side} className={className}>
      {lastsText(left)}
    </Until>
  )
}
