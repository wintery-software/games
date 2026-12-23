// What a tip tells of a thing or of what the player is under: its name, and what it is in numbers.

import type { ReactNode } from 'react'
import { cn } from 'cn'

import { freePoints } from '@/weat/attributes'
import type { Own } from '@/weat/net'
import { STAMINA_MAX, type Stamina } from '@/weat/stamina'
import { MARK, SMALL } from '@/weat/style'

export type FactRow = readonly [name: string, value: string, className?: string, /** Of its name. */ nameClassName?: string]

export const clockText = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`

/** So much in a second, more or less. */
export const rateText = (v: number) => `${v > 0 ? '+' : '−'}${+Math.abs(v).toFixed(2)}/s`

/** Stamina: what there is of what there can be, and by how much that is less than it was, in the yellow of the bar's stripes. */
export function StaminaText({ left, most }: Pick<Stamina, 'left' | 'most'>) {
  const worn = STAMINA_MAX - Math.round(most)
  return (
    <>
      {Math.round(left)} / {STAMINA_MAX - worn}
      {worn > 0 && <span className="text-amber-400"> (−{worn})</span>}
    </>
  )
}

/** On the corner of a button (`relative`) that leads there: how many points there are to put on one's attributes; none: nothing. */
export function FreePoints({ own, className = '-top-1 -right-1' }: { own: Pick<Own, 'xp' | 'points'>; className?: string }) {
  const n = freePoints(own.xp, own.points)
  return n > 0 && <span className={cn('absolute min-w-4 bg-sky-300 px-1 py-0.5 text-center text-sky-950', MARK, SMALL, className)}>{n}</span>
}

/** `value`: what it comes to, beside its name. */
export function Details({ name, value, facts = [] }: { name: ReactNode; value?: ReactNode; facts?: readonly FactRow[] }) {
  return (
    <div className="flex flex-col gap-1 py-1 text-left">
      <span className="flex justify-between gap-3 text-[15px] leading-5 font-semibold">
        <span>{name}</span>
        {value !== undefined && <span className="font-medium whitespace-nowrap tabular-nums">{value}</span>}
      </span>
      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 text-[13px] leading-[18px] empty:hidden">
        {facts.map(([what, value, className, nameClassName]) => (
          <div key={what} className="contents">
            <dt className={cn('whitespace-nowrap', nameClassName || 'opacity-60')}>{what}</dt>
            <dd className={cn('tabular-nums', className)}>{value}</dd>
          </div>
        ))}
      </dl>
    </div>
  )
}
