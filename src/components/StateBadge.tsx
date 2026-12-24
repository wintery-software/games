import type { ReactNode } from 'react'
import { cn } from 'cn'

import { Badge } from '@/components/ui/badge'

// How a thing stands, on every admin screen: always a badge, and always in the colour of what it means (styles/colours.css).
// What kind of thing it is, or where it comes from, is no state: that is a plain Badge.

/** `done`: finished, or goes on as it should; `going`: under way; `waiting`: awaits something, or is held up; `failed`: gone wrong, barred, or turned down; `none`: nothing is to be done. */
export type Standing = 'done' | 'going' | 'waiting' | 'failed' | 'none'
const COLOURS: Record<Standing, string> = {
  done: 'bg-state-done/15 text-state-done',
  going: 'bg-state-going/15 text-state-going',
  waiting: 'bg-state-waiting/15 text-state-waiting',
  failed: 'bg-state-failed/15 text-state-failed',
  none: 'bg-state-none/15 text-state-none',
}

export const StateBadge = ({ is, children }: { is: Standing; children: ReactNode }) => (
  <Badge variant="secondary" className={cn('shrink-0', COLOURS[is])}>
    {children}
  </Badge>
)
