// What a tip tells of a thing or of what the player is under: its name, and what it is in numbers.

import type { ReactNode } from 'react'
import { cn } from 'cn'

import { STAMINA_MAX, type Stamina } from '@/weat/stamina'

export type FactRow = readonly [name: string, value: string, className?: string]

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

/** `value`: what it comes to, beside its name; `tone`: the colour of its name. */
export function Details({ name, value, facts = [], tone }: { name: string; tone?: string; value?: ReactNode; facts?: readonly FactRow[] }) {
  return (
    <div className="flex flex-col gap-1 py-1 text-left">
      <span className="flex justify-between gap-3 text-[15px] leading-5 font-semibold">
        <span className={tone}>{name}</span>
        {value !== undefined && <span className="font-medium whitespace-nowrap tabular-nums">{value}</span>}
      </span>
      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 text-[13px] leading-[18px] empty:hidden">
        {facts.map(([what, value, className]) => (
          <div key={what} className="contents">
            <dt className="whitespace-nowrap opacity-60">{what}</dt>
            <dd className={cn('tabular-nums', className)}>{value}</dd>
          </div>
        ))}
      </dl>
    </div>
  )
}
