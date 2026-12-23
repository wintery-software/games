import { Coins01Icon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import { cn } from 'cn'

/** So many coins: a price, or what one has. */
export const Coins = ({ n, className }: { n: number; className?: string }) => (
  <span className={cn('inline-flex shrink-0 items-center gap-1 tabular-nums', className)} aria-label={`${n} 金币`}>
    <HugeiconsIcon icon={Coins01Icon} className="size-4" />
    {n}
  </span>
)
