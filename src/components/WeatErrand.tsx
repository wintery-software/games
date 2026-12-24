import { cn } from 'cn'

import { Coins } from '@/components/WeatCoins'
import { textOf, t } from '@/i18n'
import { backSaid, doneOf, errandSaid, type Errand } from '@/weat/errands'
import type { Pack } from '@/weat/gear'
import { CORNER, LABEL, NOTE, VALUE, WHOLE } from '@/weat/style'

// The errand the player is on (weat/errands.ts), in the corner at the top left, under the team: what it is and how much
// of it is done; all done, where to hand it in. Both ways what it brings in.

export function ErrandNow({ errand, pack, className }: { errand: Errand; pack: Pack; className?: string }) {
  const done = doneOf(errand, pack, Date.now())
  const isDone = done >= errand.n
  return (
    <div role="status" aria-label={t('weat.thing.errands')} className={cn(LABEL, CORNER, 'flex w-max flex-col gap-1', className)}>
      <span className={WHOLE}>{textOf(isDone ? backSaid(errand) : errandSaid(errand))}</span>
      <span className="flex items-center gap-3">
        <Coins n={errand.pay} />
        {!isDone && errand.n > 1 && (
          <span className={cn(NOTE, VALUE)}>
            {done} / {errand.n}
          </span>
        )}
      </span>
    </div>
  )
}
