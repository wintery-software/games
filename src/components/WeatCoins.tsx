import { cn } from 'cn'

import { COIN_ICON } from '@/weat/coinIcon'

/** So many coins: a price, or what one has. */
export const Coins = ({ n, className }: { n: number; className?: string }) => (
  <span className={cn('inline-flex shrink-0 items-center gap-1 tabular-nums', className)} aria-label={`${n} 金币`}>
    <img src={COIN_ICON} alt="" draggable={false} className="pointer-events-none size-4 [image-rendering:pixelated]" />
    {n}
  </span>
)
