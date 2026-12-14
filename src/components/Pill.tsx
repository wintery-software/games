import type { ReactNode } from 'react'

import { ACCENT } from '@/components/accent'
import { GlassCard } from '@/components/liquid-glass'

/**
 * A word or a number on its own, in a row of the game's status (a total, a side, a result, a clock): a pill of the
 * kit's glass card, 40 px high as the controls' rows are. `lit`, the accent's tinted glass, its text all in the
 * accent's own dark: whatever colour a child brings is for the clear glass alone (see `tone`).
 */
export function Pill({ children, lit, className = '', ...rest }: { children: ReactNode; lit?: boolean; className?: string } & Omit<React.HTMLAttributes<HTMLDivElement>, 'children' | 'className'>) {
  return (
    <GlassCard material={lit ? 'tinted' : 'clear'} className={`flex h-10 shrink-0 items-center gap-2 rounded-full px-4 text-[15px] font-semibold whitespace-nowrap ${lit ? ACCENT : ''} ${className}`} {...rest}>
      {children}
    </GlassCard>
  )
}

/** A colour of the text, or a fainter tone of it, on clear glass only: on the accent's tinted glass, none (its own dark text, all of it). */
export const tone = (lit: boolean | undefined, colour: string) => (lit ? '' : colour)

/**
 * A pill's place kept while it is not shown, as wide and as high, with no glass: a row's others never move.
 * `children`: what it holds when shown, the widest it can.
 */
export function PillPlace({ children }: { children: ReactNode }) {
  return (
    <span className="invisible flex h-10 shrink-0 items-center rounded-full border border-transparent px-4 text-[15px] font-semibold whitespace-nowrap" aria-hidden>
      {children}
    </span>
  )
}
