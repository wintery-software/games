import type { ReactNode } from 'react'

import { ACCENT } from '@/components/accent'
import { GlassCard } from '@/components/liquid-glass'

/** The clear pill's tint (the kit's card: 0.62 over a dark page): more of the table through it, so it reads as glass. */
export const CLEAR_TINT = 0.3
/** The clear pill's light: the card's own has none, so it read as a flat dark pill; with the kit's light on its rim it reads as glass. */
export const CLEAR_OPTICS = { light: 1, cursorLight: false }

/**
 * A word or a number on its own, in a row of the game's status (a total, a side, a result, a clock): a pill of the
 * kit's glass card, 40 px high as the controls' rows are. `lit`, tinted glass: the accent's, or the fill and text
 * classes given; its text all in that one colour: whatever colour a child brings is for the clear glass alone (see
 * `tone`).
 */
export function Pill({ children, lit, className = '', ...rest }: { children: ReactNode; lit?: boolean | string; className?: string } & Omit<React.HTMLAttributes<HTMLDivElement>, 'children' | 'className'>) {
  return (
    <GlassCard material={lit ? 'tinted' : 'clear'} tint={lit ? undefined : CLEAR_TINT} optics={lit ? undefined : CLEAR_OPTICS} className={`flex h-10 shrink-0 items-center gap-2 rounded-full px-4 text-[15px] font-semibold whitespace-nowrap ${lit === true ? ACCENT : lit || ''} ${className}`} {...rest}>
      {children}
    </GlassCard>
  )
}

/** A colour of the text, or a fainter tone of it, on clear glass only: on the accent's tinted glass, none (its own dark text, all of it). */
export const tone = (lit: boolean | string | undefined, colour: string) => (lit ? '' : colour)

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

/** A place as wide as the widest of `widest` (laid out unseen under it), whatever it holds, or nothing. */
export function Kept({ widest, children }: { widest: string[]; children: ReactNode }) {
  return (
    <span className="grid justify-items-center [&>*]:col-start-1 [&>*]:row-start-1">
      {widest.map((w) => (
        <span key={w} className="invisible" aria-hidden>
          {w}
        </span>
      ))}
      {children}
    </span>
  )
}
