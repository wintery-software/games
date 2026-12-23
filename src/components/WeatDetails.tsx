// What a tip tells of a thing or of what the player is under: its name, and what it is in numbers.

import { cn } from 'cn'

export type FactRow = readonly [name: string, value: string, className?: string]

export const clockText = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`

/** `tone`: the colour of its name. */
export function Details({ name, facts, tone }: { name: string; facts: readonly FactRow[]; tone?: string }) {
  return (
    <div className="flex flex-col gap-1 py-1 text-left">
      <span className={cn('text-[15px] leading-5 font-semibold', tone)}>{name}</span>
      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 text-[13px] leading-[18px]">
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
