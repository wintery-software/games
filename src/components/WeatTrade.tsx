import { MinusSignIcon, PlusSignIcon } from '@hugeicons/core-free-icons'
import { cn } from 'cn'

import { Icon } from '@/components/Icon'
import { ACCENT } from '@/components/accent'
import { GlassButton } from '@/components/kit'
import { t } from '@/i18n'
import { WHOLE } from '@/weat/style'

/** How many of the one picked in a shop, and the button that buys or sells them; or, where none can be (`lack`), why, with all the room there is for it. */
export const TradeRow = ({ n, least = 1, most, onMany, lack, isAsked, onTrade, children }: { n: number; least?: number; most: number; onMany: (n: number) => void; lack: string | null; /** The answer to the last is on its way. */ isAsked: boolean; onTrade: () => void; children: string }) => (
  <div className="flex items-center gap-2">
    {!lack && (
      <>
        <GlassButton size="lg" aria-label={t('weat.shop.fewer')} className="w-12 !px-0" disabled={n <= least} onClick={() => onMany(n - 1)}>
          <Icon icon={MinusSignIcon} />
        </GlassButton>
        <span className="min-w-8 text-center text-[17px] font-semibold tabular-nums" aria-label={t('weat.shop.amount')}>
          {n}
        </span>
        <GlassButton size="lg" aria-label={t('weat.shop.more')} className="w-12 !px-0" disabled={n >= most} onClick={() => onMany(n + 1)}>
          <Icon icon={PlusSignIcon} />
        </GlassButton>
      </>
    )}
    <GlassButton size="lg" material="tinted" className={cn(WHOLE, 'flex-1 !px-2 leading-5', ACCENT)} disabled={!!lack || isAsked} onClick={onTrade}>
      {lack ?? children}
    </GlassButton>
  </div>
)
