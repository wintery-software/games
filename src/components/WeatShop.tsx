import { useEffect, useState, type ReactNode } from 'react'
import { MinusSignIcon, PlusSignIcon } from '@hugeicons/core-free-icons'
import { cn } from 'cn'

import { Icon } from '@/components/Icon'
import { ACCENT } from '@/components/accent'
import { DialogHead } from '@/components/DialogHead'
import { GlassButton, GlassButtonGroup, GlassButtonGroupItem, GlassDialogContent, Tip } from '@/components/kit'
import { useNews } from '@/components/useNews'
import { Coins } from '@/components/WeatCoins'
import { GearName } from '@/components/WeatGearName'
import { Facts, Picture } from '@/components/WeatPack'
import { SellView } from '@/components/WeatSell'
import type { PanelProps } from '@/components/WeatRoom'
import { keepNoFocus, placeLook } from '@/components/weatPlace'
import { richOf, t } from '@/i18n'
import { newStack, roomFor, type GearKind } from '@/weat/gear'
import { shelfIn } from '@/weat/rooms/shops'
import { kindName, placeName, thingName } from '@/weat/say'
import { boxOf, BUY_MAX, goodsOf, leftAt, nextTruckAt, priceAt, SHELVES, shelfOf, shopOf, truckOf, type SaleAsk, type Shelf, type Shop, type ShopAsk, type ShopShows, type Stock } from '@/weat/shops'
import { NAME, NOTE, PANEL, PANEL_SMALL, PICKED_FROM, PICKING, VALUE, WHOLE } from '@/weat/style'

// The shelves of a shop (weat/shops.ts), on the screen: what stands on each, what it costs and how much of it is left;
// one picked is bought, so many at once.

const MINUTE_MS = 60_000
const LOOK_AGAIN_MS = 1000

/** The shelf each shop was last looked at: a counter with all its goods opens there again. */
const LAST_SHELF = new Map<string, Shelf>()

/** (What comes by the box: with how many in it.) */
const boxText = (kind: GearKind) => (boxOf(kind) > 1 ? ` ×${boxOf(kind)}` : '')

/** How many are left, on the accent's ground. */
const ON_CHOSEN = (inside: ReactNode) => <span className="text-chosen-foreground">{inside}</span>

/** (Until what is there is known, no more than its name.) */
export const isShopKnown = (shows: unknown) => !!shopOf((shows as Partial<ShopShows> | null)?.shop) && !!(shows as ShopShows).stock
/** How large the window is. (What is in it is laid out by its width.) */
export const SHOP_WINDOW = cn(PANEL, '@container flex h-[min(88dvh,760px)] w-[min(94vw,920px)] flex-col sm:h-[min(82dvh,620px)] landscape-phone:h-[calc(100dvh-1rem)]')

export const ShopPanel = (props: PanelProps) => (
  <GlassDialogContent className={isShopKnown(props.shows) ? SHOP_WINDOW : PANEL_SMALL}>
    <ShopView {...props} />
  </GlassDialogContent>
)

/** What is in the window. (The admin page shows it too, as the players see it: WeatAdminPreview.tsx.) */
export function ShopView({ fixture, own, play, shows, ask, pictureOf }: Omit<PanelProps, 'play'> & { play: Pick<PanelProps['play'], 'heardTrade'> }) {
  const { shop: id, stock, bought, isSale } = (shows ?? {}) as Partial<ShopShows>
  const shop = shopOf(id)
  const [now, setNow] = useState(Date.now)
  const [shelf, setShelf] = useState<Shelf | null>(shelfIn(fixture.id))
  const [picked, setPicked] = useState<GearKind | null>(null)
  /** What it showed as it was asked: until it shows anew, the answer is on its way. */
  const [askedAt, setAskedAt] = useState<unknown>(null)
  const trade = (what: ShopAsk | SaleAsk) => (setAskedAt(shows), ask(what))
  /** At a till (all the shop has) one sells too. */
  const isTill = !shelfIn(fixture.id)
  const [isSelling, setIsSelling] = useState(false)

  const truckAt = nextTruckAt(now)
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), LOOK_AGAIN_MS)
    return () => clearInterval(timer)
  }, [])
  useNews(shows, () => {
    if (bought || isSale) play.heardTrade()
  })

  // (Another truck has come, or is about to by the server's clock: what it brought is asked for until it is told.)
  const isOld = !!stock && stock.truck < truckOf(now)
  useEffect(() => {
    if (isOld) ask({})
  }, [isOld, now])

  if (!shop || !stock) return <DialogHead title={thingName(fixture)} />

  const goods = goodsOf(shop)
  const shelves = SHELVES.filter((s) => goods.some((k) => shelfOf(k) === s))
  /** (None: it sells nothing.) */
  const at = [shelf, LAST_SHELF.get(shop.id)].find((s) => s && shelves.includes(s)) ?? shelves.at(0)
  const here = goods.filter((k) => shelfOf(k) === at)
  const qualityOf = (k: GearKind) => stock.goods[k]?.q ?? 0
  const kind = picked && here.includes(picked) ? picked : (here.find((k) => leftAt(stock, k)) ?? here.at(0))

  return (
    <>
      <DialogHead title={placeName(shop.id)}>
        <Coins n={own.coins} className="text-[15px] font-semibold" />
      </DialogHead>
      {isTill && (
        <GlassButtonGroup size="md" aria-label={t('weat.shop.trade')} className="flex w-full shrink-0">
          {[false, true].map((sells) => (
            <GlassButtonGroupItem key={`${sells}`} aria-pressed={sells === isSelling} className={cn('min-w-0 flex-1 !px-0', placeLook(sells === isSelling))} onMouseDown={keepNoFocus} onClick={() => setIsSelling(sells)}>
              {t(sells ? 'weat.shop.selling' : 'weat.shop.buying')}
            </GlassButtonGroupItem>
          ))}
        </GlassButtonGroup>
      )}
      {isSelling && <SellView shop={shop} cash={stock.cash} pack={own.pack} now={now} isAsked={askedAt === shows} onSell={trade} pictureOf={pictureOf} />}
      {!isSelling && shelves.length > 1 && (
        <GlassButtonGroup size="md" aria-label={t('weat.shop.shelves')} className="flex w-full shrink-0">
          {shelves.map((s) => (
            <GlassButtonGroupItem key={s} aria-pressed={s === at} className={cn('max-sm:pixel-narrow min-w-0 flex-1 !px-0 leading-4 whitespace-normal', placeLook(s === at))} onMouseDown={keepNoFocus} onClick={() => (LAST_SHELF.set(shop.id, s), setShelf(s), setPicked(null))}>
              {kindName(s)}
            </GlassButtonGroupItem>
          ))}
        </GlassButtonGroup>
      )}
      {!isSelling && !kind && <p className="m-auto text-muted-foreground">{t('weat.shop.empty')}</p>}
      {!isSelling && kind && <div className={PICKING}>
        <div role="group" aria-label={kindName(at!)} className={PICKED_FROM}>
          {here.map((k) => {
            const left = leftAt(stock, k)
            const q = qualityOf(k)
            return (
              <GlassButton key={k} size="lg" aria-pressed={k === kind} className={cn('!h-auto min-w-0 flex-col justify-start gap-1 !px-2 py-2.5', placeLook(k === kind))} onMouseDown={keepNoFocus} onClick={() => setPicked(k)}>
                <Picture src={pictureOf(k)} className={cn('size-10', !left && 'grayscale')} />
                <span className={cn(WHOLE, 'max-w-full text-center text-[13px] leading-4')}>
                  <GearName stack={{ kind: k, q }} isPlain={k === kind} />
                  {boxText(k)}
                </span>
                <span className="mt-auto flex max-w-full flex-wrap items-center justify-center gap-x-3 text-[13px] leading-4 font-normal tabular-nums">
                  <Coins n={priceAt(shop, k, q)} />
                  {/* (In the colour of what it is on: the one chosen is light.) */}
                  {left ? <span className="text-current/70">{richOf(['weat.shop.left', { n: left }], k === kind ? ON_CHOSEN : undefined)}</span> : <span className={k === kind ? 'text-chosen-destructive' : 'text-destructive'}>{t('weat.shop.soldOut')}</span>}
                </span>
              </GlassButton>
            )
          })}
        </div>
        <Buying key={kind} {...{ shop, stock, kind, own, now }} isAsked={askedAt === shows} bought={bought} onBuy={trade} />
      </div>}
      {/* (At the foot, clear of the head the window is dragged by. Its tip: the whole time, where the player is and as their device writes one.) */}
      <p className={cn(NOTE, 'shrink-0')}>
        {richOf(['weat.shop.restock', { n: Math.ceil((truckAt - now) / MINUTE_MS) }], (inside) => (
          <Tip content={new Date(truckAt).toLocaleString(undefined, { dateStyle: 'full', timeStyle: 'long' })}>
            <span className={VALUE}>{inside}</span>
          </Tip>
        ))}
      </p>
    </>
  )
}

/** The thing picked, and so many of it bought at once. */
function Buying({ shop, stock, kind, own, now, isAsked, bought, onBuy }: { shop: Shop; stock: Stock; kind: GearKind; own: PanelProps['own']; now: number; isAsked: boolean; bought: ShopShows['bought']; onBuy: (what: ShopAsk) => void }) {
  const [many, setMany] = useState(1)
  const quality = stock.goods[kind]?.q ?? 0
  const price = priceAt(shop, kind, quality)
  const left = leftAt(stock, kind)
  const most = Math.min(BUY_MAX, left, Math.floor(own.coins / price), Math.floor(roomFor(own.pack, kind, quality) / boxOf(kind)))
  const n = Math.max(1, Math.min(many, most))
  const lack = !left ? t('weat.shop.soldOut') : own.coins < price ? t('weat.no.coins') : !most ? t('weat.no.packFull') : null
  // (Bought: one again.)
  useNews(bought, () => bought && setMany(1))
  return (
    <div className="flex shrink-0 flex-col gap-3 @xl:w-72 landscape-phone:w-76 landscape-phone:gap-2">
      <span className={NAME}>
        <GearName stack={{ kind, q: quality }} />
        {boxText(kind)}
      </span>
      <div className="min-h-0 @xl:flex-1 @xl:overflow-y-auto landscape-phone:flex-1 landscape-phone:overflow-y-auto">
        <Facts stack={newStack(kind, now, 1, quality)} className="@xl:grid-cols-2 landscape-phone:grid-cols-3" />
      </div>
      <div className="flex items-center gap-2">
        <GlassButton size="lg" aria-label={t('weat.shop.fewer')} className="w-12 !px-0" disabled={n <= 1} onClick={() => setMany(n - 1)}>
          <Icon icon={MinusSignIcon} />
        </GlassButton>
        <span className="min-w-8 text-center text-[17px] font-semibold tabular-nums" aria-label={t('weat.shop.amount')}>
          {n}
        </span>
        <GlassButton size="lg" aria-label={t('weat.shop.more')} className="w-12 !px-0" disabled={n >= most} onClick={() => setMany(n + 1)}>
          <Icon icon={PlusSignIcon} />
        </GlassButton>
        <GlassButton size="lg" material="tinted" className={cn('min-w-0 flex-1', ACCENT)} disabled={!!lack || isAsked} onClick={() => onBuy({ kind, n, q: quality, price })}>
          {lack ?? t('weat.shop.buy', { price: price * n })}
        </GlassButton>
      </div>
    </div>
  )
}
