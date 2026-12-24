import { type ReactNode, useState } from 'react'
import { useForm } from '@tanstack/react-form'
import { ChevronRight, Pencil } from 'lucide-react'
import * as z from 'zod'

import { sendAdmin, unlessAsked } from '@/components/AuditReason'
import { openPage, PageActions } from '@/components/AdminShell'
import { TimeRangePicker } from '@/components/TimeRangePicker'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Field, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { ItemGroup } from '@/components/ui/item'
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from '@/components/ui/popover'
import { Switch } from '@/components/ui/switch'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { askAssets } from '@/components/WeatAdminAssets'
import { type AdminPlace, type AdminShop, DraftActions, useDraft, useLive, WithDraft } from '@/components/WeatAdminDraft'
import { ShopGoods } from '@/components/WeatAdminGoods'
import { WeekHours } from '@/components/WeatAdminHours'
import { Backs, Changed, DayBar, Figure, Figures, Money, Part, type Range, Row, ShopState, Tells, told, TRADE_TIME, tradeOn, TradeChart, useDates, useNow, ValueButton } from '@/components/WeatAdminParts'
import { ShopPreview } from '@/components/WeatAdminPreview'
import { touchedByName } from '@/weat/assets'
import { HOURS, type Term } from '@/weat/economy'
import { fieldOf } from '@/weat/economyFields'
import { type GearKind, newStack } from '@/weat/gear'
import { isOpenAt } from '@/weat/hours'
import { gearName, hoursAtDoor, named, placeName } from '@/weat/say'
import { NAME_MOST } from '@/weat/shopNames'
import { broughtTo, cashOf, goodsOf, nextTruckAt, offerFor, priceAt, type Shop, SHOPS, shopOf, truckOf, usualPriceAt, worthOf } from '@/weat/shops'
import { dateAt, minutesAt, weekdayAt } from '@/weat/sun'

// Weat's shops on its admin page (WeatAdmin.tsx): all of them, how each does today; and one, everything of it that may be
// changed, by kind, with how it then looks in the game beside it.

const clock = (ms: number) => `${`${Math.floor(minutesAt(ms) / 60)}`.padStart(2, '0')}:${`${Math.floor(minutesAt(ms) % 60)}`.padStart(2, '0')}`

export const WeatAdminShops = ({ at }: { at: string | null }) => <WithDraft>{() => (shopOf(at) ? <OneShop key={at} id={at!} /> : <AllShops />)}</WithDraft>

const Time = () => (
  <PageActions>
    <TimeRangePicker offer={TRADE_TIME} />
  </PageActions>
)

function AllShops() {
  const { shops, places } = useLive()
  const now = useNow()
  const dates = useDates(TRADE_TIME, now)
  const [all, today] = [tradeOn(shops, dates), tradeOn(shops, [dateAt(now)])]
  return (
    <>
      <Time />
      <DraftActions />
      <Figures>
        <Figure name="营业中">
          {SHOPS.filter((s) => isOpenAt(s.id, now)).length} / {SHOPS.length}
        </Figure>
        <Figure name="营业额" note={`今日 ${told(today.earned)}`}>
          <Money n={all.earned} />
        </Figure>
        <Figure name="收购支出" note={`今日 ${told(today.paid)}`}>
          <Money n={all.paid} />
        </Figure>
        <Figure name="下次补货">{clock(nextTruckAt(now))}</Figure>
      </Figures>
      <ShopCards {...{ shops, now, dates }} />
      <Part name="交易">
        <TradeChart {...{ shops, dates }} />
      </Part>
      <Part name="其他地点">
        <ItemGroup className="gap-0">
          {named(places, (p) => placeName(p.id)).map((p) => (
            <Row key={p.id} name={placeName(p.id)}>
              <NameButton shop={p} />
            </Row>
          ))}
        </ItemGroup>
      </Part>
    </>
  )
}

/** Every shop, to be opened. */
function ShopCards({ shops, now, dates }: { shops: readonly AdminShop[]; now: number; dates: readonly string[] }) {
  const { editIn } = useDraft()
  const day = weekdayAt(now)
  return (
    <div className="grid gap-3 md:grid-cols-2 lg:gap-4">
      {named(shops, (s) => placeName(s.id)).map((s) => {
        const { earned } = tradeOn([s], dates)
        return (
          <button key={s.id} type="button" className="group rounded-[min(var(--radius-4xl),24px)] text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50" onClick={() => openPage(`shops/${s.id}`)}>
            <Card className="h-full transition-colors group-hover:bg-muted/50">
              <CardHeader className="flex items-center gap-2">
                <CardTitle className="truncate">{placeName(s.id)}</CardTitle>
                <Changed edit={editIn((place) => place === s.id)} />
                <ShopState id={s.id} now={now} />
                <ChevronRight aria-hidden className="ml-auto size-4 shrink-0 text-muted-foreground" />
              </CardHeader>
              <CardContent className="flex flex-col gap-4">
                <div className="flex flex-col gap-2">
                  <span className="text-muted-foreground tabular-nums">{hoursAtDoor(s.id, now)}</span>
                  <DayBar id={s.id} day={day} now={now} />
                </div>
                <dl className="grid grid-cols-3 gap-3">
                  {(
                    [
                      ['营业额', <Money n={earned} />],
                      ['在售商品', goodsOf(shopOf(s.id)!).length],
                      ['店内玩家', s.within],
                    ] as [string, ReactNode][]
                  ).map(([name, value]) => (
                    <div key={name} className="flex flex-col gap-0.5">
                      <dt className="text-xs text-muted-foreground">{name}</dt>
                      <dd className="font-medium tabular-nums">{value}</dd>
                    </div>
                  ))}
                </dl>
              </CardContent>
            </Card>
          </button>
        )
      })}
    </div>
  )
}

function OneShop({ id }: { id: string }) {
  const { at, set, editOf, editIn } = useDraft()
  const { shops } = useLive()
  const now = useNow()
  const shop = shopOf(id)!
  const live = shops.find((s) => s.id === id)!
  const dates = useDates(TRADE_TIME, now)
  const [all, today] = [tradeOn([live], dates), tradeOn([live], [dateAt(now)])]
  const isOpen = at(id, 'shop/isOpen') !== 0
  const mark = (is: (item: string) => boolean) => <Changed edit={editIn((place, item) => place === id && is(item))} />
  const preview = <ShopPreview shop={live} now={now} />
  return (
    <>
      <Time />
      <DraftActions />
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <h2 className="min-w-0 truncate text-xl font-semibold">{placeName(id)}</h2>
        <ShopState id={id} now={now} />
        <NameButton shop={live} />
        <label className="ml-auto flex items-center gap-2 text-sm">
          <Changed edit={editOf(id, 'shop/isOpen')} />
          营业
          <Switch checked={isOpen} onCheckedChange={(to) => set(id, 'shop/isOpen', to ? 1 : 0)} />
        </label>
      </div>
      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_406px]">
        <Tabs defaultValue="now" className="min-w-0 gap-4">
          <TabsList className="max-sm:w-full">
            <TabsTrigger value="now" className="sm:px-4">
              概况
            </TabsTrigger>
            <TabsTrigger value="goods" className="sm:px-4">
              商品{mark((i) => !i.startsWith('shop/') && !i.startsWith('hours/'))}
            </TabsTrigger>
            <TabsTrigger value="hours" className="sm:px-4">
              营业时间{mark((i) => (HOURS as readonly string[]).includes(i))}
            </TabsTrigger>
            <TabsTrigger value="terms" className="sm:px-4">
              经营{mark((i) => i.startsWith('shop/') && i !== 'shop/isOpen')}
            </TabsTrigger>
            <TabsTrigger value="preview" className="sm:px-4 xl:hidden">
              预览
            </TabsTrigger>
          </TabsList>
          <TabsContent value="now" className="flex flex-col gap-4">
            <Figures>
              <Figure name="营业额" note={`今日 ${told(today.earned)}`}>
                <Money n={all.earned} />
              </Figure>
              <Figure name="收购支出" note={`今日 ${told(today.paid)}`}>
                <Money n={all.paid} />
              </Figure>
              <Figure name="剩余收购资金">
                <Money n={live.stock.cash} />
              </Figure>
              <Figure name="店内玩家">{live.within}</Figure>
            </Figures>
            <Part name="交易">
              <TradeChart shops={[live]} dates={dates} />
            </Part>
            <BestSold live={live} dates={dates} />
          </TabsContent>
          <TabsContent value="goods">
            <ShopGoods {...{ shop, live }} />
          </TabsContent>
          <TabsContent value="hours">
            <Part name="营业时间">
              <WeekHours shop={id} now={now} />
            </Part>
          </TabsContent>
          <TabsContent value="terms">
            <Terms shop={shop} now={now} />
          </TabsContent>
          <TabsContent value="preview" className="xl:hidden">
            {preview}
          </TabsContent>
        </Tabs>
        <div className="sticky top-0 max-h-svh overflow-y-auto max-xl:hidden">{preview}</div>
      </div>
    </>
  )
}

const BEST_MOST = 5
/** What was sold the most in those days. */
function BestSold({ live, dates }: { live: AdminShop; dates: readonly string[] }) {
  const sold = new Map<string, number>()
  for (const date of dates) for (const [kind, n] of Object.entries(live.books[date]?.sold ?? {})) sold.set(kind, (sold.get(kind) ?? 0) + n)
  const best = [...sold].sort((a, b) => b[1] - a[1]).slice(0, BEST_MOST)
  if (!best.length) return null
  return (
    <Part name="热销商品">
      <ul className="flex flex-col gap-3">
        {best.map(([kind, n]) => (
          <li key={kind} className="grid grid-cols-[minmax(0,8rem)_minmax(0,1fr)_auto] items-center gap-3">
            <span className="truncate">{gearName(kind as Parameters<typeof gearName>[0])}</span>
            <span aria-hidden className="h-2 rounded-r-sm bg-chosen" style={{ width: `${(n / best[0][1]) * 100}%` }} />
            <span className="tabular-nums">{n}</span>
          </li>
        ))}
      </ul>
    </Part>
  )
}

// ── Its name ──

const nameField = z.string().trim().max(NAME_MOST, `不超过 ${NAME_MOST} 个字符`)
const NAME_SCHEMA = z.object({ zh: nameField, other: nameField })
function NameButton({ shop }: { shop: AdminPlace }) {
  const [isOpen, setIsOpen] = useState(false)
  const isEdited = shop.zh !== null || shop.other !== null
  return (
    <Popover open={isOpen} onOpenChange={unlessAsked(setIsOpen)}>
      <PopoverTrigger render={<Button variant="ghost" size={isEdited ? 'sm' : 'icon-sm'} aria-label={`${placeName(shop.id)}：修改名称`} />}>
        <Changed edit={isEdited ? 'edited' : null} />
        <Pencil />
      </PopoverTrigger>
      <PopoverContent align="start" className="shadcn">
        <PopoverTitle>名称</PopoverTitle>
        <NameForm shop={shop} onDone={() => setIsOpen(false)} />
      </PopoverContent>
    </Popover>
  )
}
function NameForm({ shop, onDone }: { shop: AdminPlace; onDone: () => void }) {
  const { reload } = useLive()
  const [trouble, setTrouble] = useState('')
  const was = { zh: shop.zh, other: shop.other }
  const form = useForm({
    defaultValues: { zh: shop.zh ?? '', other: shop.other ?? '' },
    validators: { onChange: NAME_SCHEMA },
    onSubmit: async ({ value }) => {
      setTrouble('')
      const name = { zh: value.zh.trim() || null, other: value.other.trim() || null }
      const res = await sendAdmin(`/api/weat/shops/${shop.id}`, { name, was }, { method: 'PUT' })
      if (res === undefined) return
      if (!res?.ok) return setTrouble(res?.status === 409 ? '名称已在其他页面修改' : '保存失败')
      const before = placeName(shop.id)
      await reload()
      onDone()
      // (What it is called by itself is known only once the page has been drawn anew.)
      const now = name.zh === was.zh ? name.other : name.zh
      askAssets(touchedByName(shop.id), now ? `名称由「${before}」改为「${now}」` : `名称「${before}」恢复为默认名称`)
    },
  })
  return (
    <form
      noValidate
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault()
        void form.handleSubmit()
      }}
    >
      <FieldGroup className="gap-4">
        {(['zh', 'other'] as const).map((of) => (
          <form.Field key={of} name={of}>
            {(field) => (
              <Field data-invalid={!field.state.meta.isValid} className="gap-1.5">
                <FieldLabel htmlFor={`shop-name-${of}`}>{of === 'zh' ? '中文名称' : '其他语言名称'}</FieldLabel>
                <Input id={`shop-name-${of}`} name={field.name} autoComplete="off" placeholder="默认名称" aria-invalid={!field.state.meta.isValid} value={field.state.value} onBlur={field.handleBlur} onChange={(e) => field.handleChange(e.target.value)} />
                {!field.state.meta.isValid && <FieldError errors={field.state.meta.errors} />}
              </Field>
            )}
          </form.Field>
        ))}
      </FieldGroup>
      <form.Subscribe selector={(s) => !!(s.values.zh || s.values.other)}>
        {(isNamed) => (
          <Backs
            was={null}
            preset={isNamed ? '' : null}
            onUndo={() => form.reset()}
            onRestore={() => {
              form.setFieldValue('zh', '')
              form.setFieldValue('other', '')
            }}
          />
        )}
      </form.Subscribe>
      {trouble && <FieldError>{trouble}</FieldError>}
      <form.Subscribe selector={(s) => s.isSubmitting || s.isDefaultValue || !s.canSubmit}>
        {(isIdle) => (
          <Button type="submit" disabled={isIdle}>
            保存
          </Button>
        )}
      </form.Subscribe>
    </form>
  )
}

// ── On what terms it trades ──

const RANGES: Partial<Record<Term, Range>> = {
  'shop/priceRate': { from: 0.1, to: 5, step: 0.1 },
  'shop/stockRate': { from: 0, to: 5, step: 0.1 },
  'shop/cash': { from: 0, to: 10_000, step: 100 },
  'shop/buyRate': { from: 0, to: 1, step: 0.01 },
}
/** What trucks bring is told as so many of them do, one with another. */
const TRUCKS = 48
function Terms({ shop, now }: { shop: Shop; now: number }) {
  const { at, set, editOf } = useDraft()
  const goods = goodsOf(shop)
  const offerOf = (k: GearKind) => offerFor(shop, newStack(k, now), 1, now)
  /** One of what it sells at the usual price, to tell by. */
  const good = goods.find((k) => at(shop.id, k) === null && usualPriceAt(shop, k) >= 5) ?? goods.at(0)
  /** And one of what it buys. */
  const taken = goods.find((k) => offerOf(k) > 0)
  const brought = goods.reduce((n, k) => n + Array.from({ length: TRUCKS }, (_, i) => broughtTo(shop, k, truckOf(now) + 1 + i)).reduce((a, b) => a + b, 0), 0) / TRUCKS
  const rows: [item: Term, tells: ReactNode][] = [
    ['shop/priceRate', good && <Tells name={`${gearName(good)}售价`}><Money n={priceAt(shop, good)} /></Tells>],
    ['shop/stockRate', <Tells name="平均每次补货">{Math.round(brought)} 件</Tells>],
    ['shop/cash', <Tells name="实际金额"><Money n={cashOf(shop)} /></Tells>],
    ['shop/buyRate', taken && <Tells name={`收购${gearName(taken)}`}><Money n={offerOf(taken)} /></Tells>],
  ]
  return (
    <Part name="经营条件">
      <ItemGroup className="gap-0">
        {rows.map(([item, tells]) => (
          <Row key={item} name={fieldOf(item).name!} tells={tells}>
            <ValueButton place={shop.id} item={item} name={fieldOf(item).name!} range={RANGES[item]} tells={tells} />
          </Row>
        ))}
        <Row name="收购所有物品" tells={at(shop.id, 'shop/takesAll') === 1 ? null : <Tells name="仅收购在售商品">{goods.filter((k) => worthOf(k) > 0).length} 种</Tells>}>
          <Changed edit={editOf(shop.id, 'shop/takesAll')} />
          <Switch aria-label="收购所有物品" checked={at(shop.id, 'shop/takesAll') === 1} onCheckedChange={(to) => set(shop.id, 'shop/takesAll', to ? 1 : 0)} />
        </Row>
      </ItemGroup>
    </Part>
  )
}
