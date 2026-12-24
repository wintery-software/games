import { useState } from 'react'
import { MinusSignIcon, PlusSignIcon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import { cn } from 'cn'

import { ACCENT } from '@/components/accent'
import { GlassButton } from '@/components/kit'
import { Coins } from '@/components/WeatCoins'
import { GearName } from '@/components/WeatGearName'
import { Facts, Picture, type PictureOf } from '@/components/WeatPack'
import { keepNoFocus, placeLook } from '@/components/weatPlace'
import { t } from '@/i18n'
import type { Pack } from '@/weat/gear'
import { cashLeft, offerFor, type SaleAsk, type Shop, type Sold } from '@/weat/shops'
import { BODY, NAME, NOTE, WHOLE } from '@/weat/style'

// What a shop takes (weat/shops.ts `offerFor`), on the screen: all in the pack that it gives anything for; of one picked,
// so many at once.

export function SellView({ shop, sold, pack, now, isAsked, onSell, pictureOf }: { shop: Shop; sold: Sold; pack: Pack; now: number; /** The answer to the last is on its way. */ isAsked: boolean; onSell: (what: SaleAsk) => void; pictureOf: PictureOf }) {
  const [picked, setPicked] = useState<number | null>(null)
  const [many, setMany] = useState(1)
  const cash = cashLeft(shop, sold)
  // (All of a cheap thing may be worth a coin where one is worth none.)
  const here = pack.flatMap((s, at) => (s && offerFor(shop.kind, s, s.n, now) ? [{ s, at }] : []))
  const one = here.find(({ at }) => at === picked) ?? here[0]
  if (!one) return <p className={cn(BODY, 'text-muted-foreground flex min-h-0 flex-1 items-center justify-center')}>{t('weat.shop.nothingToSell')}</p>
  const { s, at } = one
  const least = Array.from({ length: s.n }, (_, i) => i + 1).find((n) => offerFor(shop.kind, s, n, now))!
  // (No more of them than the shop has coins for.)
  const most = Array.from({ length: s.n }, (_, i) => s.n - i).find((n) => offerFor(shop.kind, s, n, now) <= cash) ?? 0
  const n = Math.max(least, Math.min(many, most))
  const coins = offerFor(shop.kind, s, n, now)
  const isShort = coins > cash
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3 sm:flex-row landscape-phone:flex-row">
      <div role="group" aria-label={t('weat.pack.title')} className="grid min-h-0 flex-1 auto-rows-min grid-cols-2 gap-2 overflow-y-auto overscroll-contain sm:grid-cols-3 landscape-phone:grid-cols-3">
        {here.map(({ s: k, at: i }) => (
          <GlassButton key={i} size="lg" aria-pressed={i === at} className={cn('!h-auto min-w-0 flex-col justify-start gap-1 !px-2 py-2.5', placeLook(i === at))} onMouseDown={keepNoFocus} onClick={() => (setPicked(i), setMany(k.n))}>
            <Picture src={pictureOf(k.kind)} className="size-10" />
            <span className={cn(WHOLE, 'max-w-full text-center text-[13px] leading-4')}>
              <GearName stack={k} isPlain={i === at} />
              {k.n > 1 && ` ×${k.n}`}
            </span>
            <Coins n={offerFor(shop.kind, k, k.n, now)} className="mt-auto text-[13px] leading-4 font-normal" />
          </GlassButton>
        ))}
      </div>
      <div className="flex shrink-0 flex-col gap-3 sm:w-72 landscape-phone:w-72 landscape-phone:gap-2">
        <div className="flex items-baseline gap-3">
          <span className={cn(NAME, 'mr-auto')}>
            <GearName stack={s} />
          </span>
          <span className={NOTE}>{t.rich('weat.shop.coins', { n: cash })}</span>
        </div>
        <div className="min-h-0 sm:flex-1 landscape-phone:flex-1 landscape-phone:overflow-y-auto">
          <Facts stack={s} className="sm:grid-cols-2 landscape-phone:grid-cols-3" />
        </div>
        <div className="flex items-center gap-2">
          <GlassButton size="lg" aria-label={t('weat.shop.fewer')} className="w-12 !px-0" disabled={n <= least} onClick={() => setMany(n - 1)}>
            <HugeiconsIcon icon={MinusSignIcon} />
          </GlassButton>
          <span className="min-w-8 text-center text-[17px] font-semibold tabular-nums" aria-label={t('weat.shop.amount')}>
            {n}
          </span>
          <GlassButton size="lg" aria-label={t('weat.shop.more')} className="w-12 !px-0" disabled={n >= most} onClick={() => setMany(n + 1)}>
            <HugeiconsIcon icon={PlusSignIcon} />
          </GlassButton>
          <GlassButton size="lg" material="tinted" className={cn('min-w-0 flex-1', ACCENT)} disabled={isShort || isAsked} onClick={() => onSell({ sells: at, kind: s.kind, n })}>
            {isShort ? t('weat.no.shopCoins') : t('weat.shop.sell', { price: coins })}
          </GlassButton>
        </div>
      </div>
    </div>
  )
}
