import { useEffect, useState } from 'react'
import { Coins01Icon, MinusSignIcon, PlusSignIcon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import { cn } from 'cn'

import { ACCENT } from '@/components/accent'
import { GlassButton, GlassButtonGroup, GlassButtonGroupItem, GlassDialogClose, GlassDialogContent, GlassDialogTitle } from '@/components/kit'
import { CHOSEN, Facts, GearName, Picture } from '@/components/WeatPack'
import { QUALITY_TEXT } from '@/components/weatQuality'
import type { PanelProps } from '@/components/WeatRoom'
import { gearIn, newStack, roomFor, type GearKind } from '@/weat/gear'
import type { Quality } from '@/weat/quality'
import { placeOfId } from '@/weat/rooms/all'
import { shelfIn } from '@/weat/rooms/shops'
import { boxOf, BUY_MAX, goodsOf, leftAt, nextTruckAt, priceAt, qualityOf, SHELF_NAMES, SHELVES, shelfOf, shopOf, soldNow, type Shelf, type ShopAsk, type ShopShows } from '@/weat/shops'

// The shelves of a shop (weat/shops.ts), on the screen: what stands on each, what it costs and how much of it is left;
// one picked is bought, so many at once.

const MINUTE_MS = 60_000
const LOOK_AGAIN_MS = 1000

const Coins = ({ n, className }: { n: number; className?: string }) => (
  <span className={cn('inline-flex items-center gap-1 tabular-nums', className)} aria-label={`${n} 金币`}>
    <HugeiconsIcon icon={Coins01Icon} className="size-3.5" />
    {n}
  </span>
)

/** (What comes by the box: with how many in it.) */
const nameOf = (kind: GearKind, q: Quality) => `${gearIn({ kind, q }).name}${boxOf(kind) > 1 ? ` ×${boxOf(kind)}` : ''}`

export function ShopPanel({ fixture, own, play, shows, ask, pictureOf }: PanelProps) {
  const { shop: id, sold: told, bought } = (shows ?? {}) as Partial<ShopShows>
  const shop = shopOf(id)
  const [now, setNow] = useState(Date.now)
  const [shelf, setShelf] = useState<Shelf | null>(shelfIn(fixture.id))
  const [picked, setPicked] = useState<GearKind | null>(null)
  const [many, setMany] = useState(1)
  /** What it showed as it was asked: until it shows anew, the answer is on its way. */
  const [askedAt, setAskedAt] = useState<unknown>(null)
  const buy = (what: ShopAsk) => (setAskedAt(shows), ask(what))

  const truckAt = nextTruckAt(now)
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), LOOK_AGAIN_MS)
    return () => clearInterval(timer)
  }, [])
  useEffect(() => {
    if (!bought) return
    play.heardCoins()
    setMany(1)
  }, [bought])

  if (!shop) return <GlassDialogContent className="w-[min(94vw,400px)]"><GlassDialogTitle>{fixture.name}</GlassDialogTitle></GlassDialogContent>

  const goods = goodsOf(shop.kind)
  const shelves = SHELVES.filter((s) => goods.some((k) => shelfOf(k) === s))
  const at = shelf && shelves.includes(shelf) ? shelf : shelves[0]
  const here = goods.filter((k) => shelfOf(k) === at)
  const sold = soldNow(told, now)
  const kind = picked && here.includes(picked) ? picked : (here.find((k) => leftAt(shop, k, sold)) ?? here[0])
  const quality = qualityOf(shop, kind, sold.truck)
  const price = priceAt(shop.kind, kind, quality)
  const left = leftAt(shop, kind, sold)
  const most = Math.min(BUY_MAX, left, Math.floor(own.coins / price), Math.floor(roomFor(own.pack, kind, quality) / boxOf(kind)))
  const n = Math.max(1, Math.min(many, most))
  const lack = !left ? '售罄' : own.coins < price ? '金币不足' : !most ? '背包已满' : null

  return (
    <GlassDialogContent className="flex h-[min(82dvh,620px)] w-[min(94vw,820px)] flex-col max-sm:px-3 sm:max-w-none landscape-phone:h-[calc(100dvh-1rem)] landscape-phone:gap-2 landscape-phone:py-3">
      <div className="flex shrink-0 items-center gap-3">
        <div className="mr-auto min-w-0">
          <GlassDialogTitle className="truncate">{placeOfId(shop.id)?.name}</GlassDialogTitle>
          <p className="text-muted-foreground text-[13px] tabular-nums">{Math.ceil((truckAt - now) / MINUTE_MS)} 分钟后补货</p>
        </div>
        <Coins n={own.coins} className="text-[15px] font-semibold" />
        <GlassDialogClose>关闭</GlassDialogClose>
      </div>
      {shelves.length > 1 && (
        <GlassButtonGroup size="md" aria-label="货架" className="flex w-full shrink-0">
          {shelves.map((s) => (
            <GlassButtonGroupItem key={s} aria-pressed={s === at} className={cn('min-w-0 flex-1 rounded-xl !px-0', s === at && CHOSEN)} onClick={() => (setShelf(s), setPicked(null), setMany(1))}>
              {SHELF_NAMES[s]}
            </GlassButtonGroupItem>
          ))}
        </GlassButtonGroup>
      )}
      <div className="flex min-h-0 flex-1 flex-col gap-3 sm:flex-row landscape-phone:flex-row">
        <div role="group" aria-label={SHELF_NAMES[at]} className="grid min-h-0 flex-1 auto-rows-min grid-cols-3 gap-2 overflow-y-auto overscroll-contain sm:grid-cols-4 landscape-phone:grid-cols-4">
          {here.map((k) => {
            const isLeft = leftAt(shop, k, sold)
            const q = qualityOf(shop, k, sold.truck)
            return (
              <GlassButton key={k} size="lg" aria-pressed={k === kind} className={cn('!h-auto min-w-0 flex-col gap-0.5 !px-1 py-2', k === kind && CHOSEN)} onClick={() => (setPicked(k), setMany(1))}>
                <Picture src={pictureOf(k)} className={cn('size-10', !isLeft && 'grayscale')} />
                <span className={cn('max-w-full truncate text-[13px] leading-4', k !== kind && QUALITY_TEXT[q])}>{nameOf(k, q)}</span>
                <span className="flex max-w-full items-center gap-1.5 text-[12px] leading-4 font-normal tabular-nums">
                  <Coins n={priceAt(shop.kind, k, q)} />
                  <span className="opacity-70">{isLeft ? `余 ${isLeft}` : '售罄'}</span>
                </span>
              </GlassButton>
            )
          })}
        </div>
        <div className="flex shrink-0 flex-col gap-3 sm:w-72 landscape-phone:w-72 landscape-phone:gap-2">
          <div className="flex items-baseline gap-3">
            <GearName stack={{ kind, q: quality }} name={nameOf(kind, quality)} className="mr-auto" />
            <span className="text-muted-foreground text-[13px] tabular-nums">库存 {left}</span>
          </div>
          <div className="min-h-0 sm:flex-1 landscape-phone:flex-1 landscape-phone:overflow-y-auto">
            <Facts stack={newStack(kind, now, 1, quality)} className="sm:grid-cols-2 landscape-phone:grid-cols-3" />
          </div>
          <div className="flex items-center gap-2">
            <GlassButton size="lg" aria-label="减少" className="w-12 !px-0" disabled={n <= 1} onClick={() => setMany(n - 1)}>
              <HugeiconsIcon icon={MinusSignIcon} />
            </GlassButton>
            <span className="min-w-8 text-center text-[17px] font-semibold tabular-nums" aria-label="数量">
              {n}
            </span>
            <GlassButton size="lg" aria-label="增加" className="w-12 !px-0" disabled={n >= most} onClick={() => setMany(n + 1)}>
              <HugeiconsIcon icon={PlusSignIcon} />
            </GlassButton>
            <GlassButton size="lg" material="tinted" className={cn('min-w-0 flex-1', ACCENT)} disabled={!!lack || askedAt === shows} onClick={() => buy({ kind, n, q: quality })}>
              {lack ?? `购买 ${price * n}`}
            </GlassButton>
          </div>
        </div>
      </div>
    </GlassDialogContent>
  )
}
