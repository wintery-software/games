// What a tip tells of a thing or of what the player is under: its name, and what it is in numbers.

import type { ReactNode } from 'react'
import { cn } from 'cn'

import { freePoints } from '@/weat/attributes'
import type { Own } from '@/weat/net'
import type { Stamina } from '@/weat/stamina'
import { healthLost, healthMost } from '@/weat/stats'
import { BETTER, SMALL, WORSE } from '@/weat/style'

/** `drawn`: its name as it is drawn, where it is more than grey words. */
export type FactRow = readonly [name: string, value: ReactNode, className?: string, drawn?: ReactNode]

/** One thing that makes a number more or less by `by`, told as `text`: in the colour of better or worse. `isLessBetter`: of a number that is the better the less it is. */
export const causeFact = (name: string, by: number, text: ReactNode, isLessBetter = false): FactRow => [name, text, by ? (by > 0 === isLessBetter ? WORSE : BETTER) : undefined]

export const clockText = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`

/** So much in a second, more or less. */
export const rateText = (v: number) => {
  const n = +Math.abs(v).toFixed(2)
  return `${n ? (v > 0 ? '+' : '-') : ''}${n}/s`
}

/** What there is of what there can be, and by how much that is less than it was (`lost`), in yellow. */
const LeftText = ({ left, most, lost }: { left: number; most: number; lost: number }) => (
  <>
    {left} / {most}
    {lost > 0 && <span className="text-stamina"> (-{lost})</span>}
  </>
)
export const StaminaText = ({ left, most, full }: Pick<Stamina, 'left' | 'most' | 'full'>) => <LeftText left={Math.round(left)} most={Math.round(most)} lost={full - Math.round(most)} />
export const HealthText = ({ of }: { of: Pick<Own, 'health' | 'effects' | 'points' | 'xp'> }) => <LeftText left={of.health} most={healthMost(of).value} lost={healthLost(of).value} />

/** On the corner of a button (`relative`) that leads there: how many things wait for the player; none: nothing. */
export function Due({ n, className = '-top-1 -right-1' }: { n: number; className?: string }) {
  return n > 0 && <span className={cn('absolute min-w-4 bg-chosen px-1 py-0.5 text-center text-chosen-foreground', SMALL, className)}>{n}</span>
}
/** The points there are to put on one's attributes. */
export const FreePoints = ({ own, className }: { own: Pick<Own, 'xp' | 'points'>; className?: string }) => <Due n={freePoints(own.xp, own.points)} className={className} />

/** Between a thing's own numbers and its affixes; short of the whole width (the user's choice, 2026-12-23). */
export const AffixRule = ({ className }: { className?: string }) => <div aria-hidden className={cn('border-border w-1/2 border-t', className)} />

/** `value`: what it comes to, beside its name. `affixes`: under a line of their own. `isInTwo`: two facts in a line, where it is wide and low. `children`: under its name, before the facts, a line between them. */
export function Details({ name, value, facts = [], affixes = [], isInTwo, children }: { name: ReactNode; value?: ReactNode; facts?: readonly FactRow[]; affixes?: readonly FactRow[]; isInTwo?: boolean; children?: ReactNode }) {
  const row = ([what, value, className, drawn]: FactRow) => (
    <div key={what} className="contents">
      <dt className={cn('whitespace-nowrap', !drawn && 'opacity-60')}>{drawn ?? what}</dt>
      <dd className={cn('tabular-nums', className)}>{value}</dd>
    </div>
  )
  return (
    <div className="flex flex-col gap-1 py-1 text-left">
      <span className="flex justify-between gap-3 text-[15px] leading-5 font-semibold">
        <span>{name}</span>
        {value !== undefined && <span className="font-medium whitespace-nowrap tabular-nums">{value}</span>}
      </span>
      {children}
      {children && facts.length > 0 && <AffixRule className="my-1" />}
      <dl className={cn('pixel-narrow grid gap-x-3 gap-y-0.5 text-[13px] leading-[18px] empty:hidden', isInTwo ? 'grid-cols-[auto_1fr_auto_1fr]' : 'grid-cols-[auto_1fr]')}>
        {facts.map(row)}
        {affixes.length > 0 && <AffixRule className="col-span-full my-1" />}
        {affixes.map(row)}
      </dl>
    </div>
  )
}
