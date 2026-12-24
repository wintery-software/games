import { type ReactNode, useEffect, useId, useMemo, useState } from 'react'
import { useForm } from '@tanstack/react-form'
import { cn } from 'cn'
import { RotateCcw, TriangleAlert, Undo2 } from 'lucide-react'
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from 'recharts'
import * as z from 'zod'

import { useIsPageOpen } from '@/components/AdminShell'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardAction, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { type ChartConfig, ChartContainer, ChartLegend, ChartLegendContent, ChartTooltip, ChartTooltipContent } from '@/components/ui/chart'
import { Field, FieldError, FieldLabel } from '@/components/ui/field'
import { InputGroup, InputGroupAddon, InputGroupInput, InputGroupText } from '@/components/ui/input-group'
import { Item, ItemActions, ItemContent, ItemTitle } from '@/components/ui/item'
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from '@/components/ui/popover'
import { Slider } from '@/components/ui/slider'
import { type TimeOffer, useTimeRange } from '@/components/TimeRangePicker'
import { type AdminShop, type Edit, useDraft } from '@/components/WeatAdminDraft'
import { datesIn } from '@/shared/timeRange'
import { COIN_ICON } from '@/weat/coinIcon'
import { economyDefault, type EconomyItem, hourOf } from '@/weat/economy'
import { economyTextOf, economyValueFrom, fieldOf } from '@/weat/economyFields'
import { hoursFrom, isOpenAt, isSuspended, piecesOf } from '@/weat/hours'
import type { Level } from '@/weat/performance'
import { BOOKS_KEPT_DAYS, type Day, noTrade } from '@/weat/shopBooks'
import { dateAt, minutesAt } from '@/weat/sun'

// What the pages of Weat's admin screen (WeatAdmin.tsx) are made of: figures, charts of days, a shop's day, and a
// number told as a value and changed in a popover.

export const Coin = () => <img src={COIN_ICON} alt="" draggable={false} className="pointer-events-none size-4 shrink-0 [image-rendering:pixelated]" />
export const told = (n: number) => (+n.toFixed(2)).toLocaleString('zh-CN')
/** So many coins, or whatever a number of the economy is told in. */
export const Money = ({ n, className }: { n: number; className?: string }) => (
  <span className={cn('inline-flex items-center gap-1 whitespace-nowrap tabular-nums', className)} aria-label={`${n} 金币`}>
    <Coin />
    {told(n)}
  </span>
)
export function Value({ item, value }: { item: EconomyItem; value: number }) {
  const { unit } = fieldOf(item)
  if (unit === '金币') return <Money n={value} />
  return (
    <span className="whitespace-nowrap tabular-nums">
      {economyTextOf(item, value)}
      {unit === '%' ? '%' : unit && ` ${unit}`}
    </span>
  )
}

/** The time, as it goes on while its page is shown. */
export function useNow(everyMs = 10_000) {
  const [now, setNow] = useState(Date.now)
  const isOpen = useIsPageOpen()
  useEffect(() => {
    if (!isOpen) return
    setNow(Date.now())
    const timer = setInterval(() => setNow(Date.now()), everyMs)
    return () => clearInterval(timer)
  }, [everyMs, isOpen])
  return now
}

/** One number a page begins with. */
export const Figure = ({ name, children, note }: { name: string; children: ReactNode; note?: ReactNode }) => (
  <Card size="sm" className="gap-1">
    <CardHeader>
      <CardTitle className="text-sm font-normal text-muted-foreground">{name}</CardTitle>
    </CardHeader>
    <CardContent className="flex flex-wrap items-baseline justify-between gap-x-3">
      <span className="text-2xl leading-8 font-semibold tabular-nums">{children}</span>
      {note && <span className="text-sm text-muted-foreground tabular-nums">{note}</span>}
    </CardContent>
  </Card>
)
export const Figures = ({ children }: { children: ReactNode }) => <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">{children}</div>
const LEVEL_CLASS: Record<Level, string> = { good: '', warning: 'text-warning', danger: 'text-danger' }
const LEVEL_NAMES: Record<Level, string> = { good: '', warning: '偏高', danger: '过高' }
/** A figure in the colour of how it stands, with a sign. */
export const Leveled = ({ level, children }: { level: Level; children: ReactNode }) => (
  <span className={cn('inline-flex items-center gap-1.5', LEVEL_CLASS[level])}>
    {level !== 'good' && <TriangleAlert role="img" aria-label={LEVEL_NAMES[level]} className="size-[0.8em] shrink-0" />}
    {children}
  </span>
)
/** In place of a figure that cannot be had. */
export const Unknown = () => <span className="font-normal text-muted-foreground">不可用</span>
/** One part of a page, under its name. */
export const Part = ({ name, action, className, children }: { name: ReactNode; action?: ReactNode; className?: string; children: ReactNode }) => (
  <Card className={className}>
    <CardHeader>
      <CardTitle className="self-center">{name}</CardTitle>
      {action && <CardAction>{action}</CardAction>}
    </CardHeader>
    <CardContent className="flex min-w-0 flex-col gap-4">{children}</CardContent>
  </Card>
)

// ── What was traded ──

/** The books of the shops are kept by the day. */
export const TRADE_TIME: TimeOffer = { first: '30d', finest: '1d', keptDays: BOOKS_KEPT_DAYS }
/** The days shown of a page that goes by days, today by the clocks there the last there may be. */
export function useDates(offer: TimeOffer, now: number): readonly string[] {
  const range = useTimeRange(offer)!
  const text = datesIn(range, now, dateAt, offer.keptDays).join()
  return useMemo(() => (text ? text.split(',') : []), [text])
}
const TRADE_CONFIG = { earned: { label: '营业额', color: 'var(--chosen)' }, paid: { label: '收购支出', color: 'var(--muted-foreground)' } } satisfies ChartConfig
export const tradeOn = (shops: readonly AdminShop[], dates: readonly string[]): Day =>
  shops.flatMap(({ books }) => dates.map((date) => books[date])).reduce((sum: Day, day) => (day ? { ...sum, earned: sum.earned + day.earned, paid: sum.paid + day.paid } : sum), noTrade())
export const dayText = (date: string) => `${+date.slice(5, 7)} 月 ${+date.slice(8)} 日`

export const dayTick = (date: string) => `${+date.slice(5, 7)}/${+date.slice(8)}`

/** What shops took in and paid out, day by day. */
export function TradeChart({ shops, dates }: { shops: readonly AdminShop[]; dates: readonly string[] }) {
  const days = useMemo(() => dates.map((date) => ({ date, ...tradeOn(shops, [date]) })), [shops, dates])
  if (!days.some((d) => d.earned || d.paid)) return <p className="flex h-24 items-center justify-center text-sm text-muted-foreground">暂无交易</p>
  return (
    <ChartContainer config={TRADE_CONFIG} className="aspect-auto h-52 w-full">
      <BarChart data={days} accessibilityLayer barGap={2} margin={{ left: 0, right: 0 }}>
        <CartesianGrid vertical={false} />
        <XAxis dataKey="date" tickLine={false} axisLine={false} tickMargin={8} minTickGap={24} tickFormatter={dayTick} />
        <YAxis width={44} tickLine={false} axisLine={false} allowDecimals={false} tickFormatter={(n: number) => n.toLocaleString('zh-CN')} />
        <ChartTooltip content={<ChartTooltipContent labelFormatter={(_, items) => dayText(items[0].payload.date)} />} />
        <ChartLegend content={<ChartLegendContent />} />
        <Bar dataKey="earned" fill="var(--color-earned)" radius={[4, 4, 0, 0]} maxBarSize={20} isAnimationActive={false} />
        <Bar dataKey="paid" fill="var(--color-paid)" radius={[4, 4, 0, 0]} maxBarSize={20} isAnimationActive={false} />
      </BarChart>
    </ChartContainer>
  )
}

// ── When a shop is open ──

export function ShopState({ id, now }: { id: string; now: number }) {
  const [name, dot] = isSuspended(id) ? ['暂停营业', 'bg-warning'] : isOpenAt(id, now) ? ['营业中', 'bg-good'] : ['已打烊', 'bg-muted-foreground']
  return (
    <Badge variant="outline" className="shrink-0">
      <span aria-hidden className={cn('size-1.5 rounded-full', dot)} />
      {name}
    </Badge>
  )
}
const DAY_MIN = 24 * 60
/** A day of a shop's as a bar of 24 hours: when it is open; `isToday`: and how far the day is. */
export function DayBar({ id, day, now, className }: { id: string; day: number; /** The time, if it is that day. */ now?: number; className?: string }) {
  const { at } = useDraft()
  const on = (d: number) => hoursFrom(at(id, hourOf((d + 7) % 7)) ?? 0)
  const share = (min: number) => `${(min / DAY_MIN) * 100}%`
  return (
    <div aria-hidden className={cn('relative h-2 rounded-full bg-muted', className)}>
      {piecesOf(on(day), on(day - 1)).map(({ from, to }) => (
        <div key={from} className="absolute inset-y-0 rounded-full bg-chosen" style={{ left: share(from), width: share(to - from) }} />
      ))}
      {now !== undefined && <div className="absolute -inset-y-1 w-0.5 -translate-x-1/2 rounded-full bg-foreground ring-2 ring-card" style={{ left: share(minutesAt(now)) }} />}
    </div>
  )
}

// ── A number, and its being changed ──

const boundsText = (item: EconomyItem) => {
  const { min, max, isWhole } = fieldOf(item)
  return `请输入 ${economyTextOf(item, min)} 至 ${economyTextOf(item, max)} 之间的${isWhole ? '整数' : '数值'}`
}
/** What is typed is the draft's at once, if it may be so. */
export function NumberEntry({ place, item, name }: { place: string; item: EconomyItem; name: string }) {
  const { at, set } = useDraft()
  const id = useId()
  const value = at(place, item)
  const schema = useMemo(() => z.object({ text: z.string().refine((text) => typeof economyValueFrom(place, item, text) === 'number', boundsText(item)) }), [place, item])
  const form = useForm({ defaultValues: { text: value === null ? '' : economyTextOf(item, value) }, validators: { onChange: schema } })
  // (Changed beside it, by the slider or taken back.)
  useEffect(() => {
    if (value !== null && economyValueFrom(place, item, form.state.values.text) !== value) form.setFieldValue('text', economyTextOf(item, value))
  }, [form, place, item, value])
  return (
    <form noValidate onSubmit={(e) => e.preventDefault()}>
      <form.Field name="text">
        {(field) => {
          const isInvalid = field.state.meta.isTouched && !field.state.meta.isValid
          return (
            <Field data-invalid={isInvalid} className="gap-1.5">
              <FieldLabel htmlFor={id} className="sr-only">
                {name}
              </FieldLabel>
              <InputGroup>
                <InputGroupInput
                  id={id}
                  name={field.name}
                  inputMode="decimal"
                  autoComplete="off"
                  aria-invalid={isInvalid}
                  value={field.state.value}
                  onBlur={field.handleBlur}
                  onChange={(e) => {
                    field.handleChange(e.target.value)
                    const typed = economyValueFrom(place, item, e.target.value)
                    if (typeof typed === 'number') set(place, item, typed)
                  }}
                />
                <InputGroupAddon align="inline-end">
                  <InputGroupText>{fieldOf(item).unit}</InputGroupText>
                </InputGroupAddon>
              </InputGroup>
              {isInvalid && <FieldError errors={field.state.meta.errors} />}
            </Field>
          )
        }}
      </form.Field>
    </form>
  )
}

/** What a slider goes over: the numbers that make sense, not all that may be. (As they are kept.) */
export type Range = { from: number; to: number; step: number }
export const Changed = ({ edit }: { edit: Edit }) => edit && <span className={cn('size-1.5 shrink-0 rounded-full', edit === 'unsaved' ? 'bg-unsaved' : 'bg-edited')} role="img" aria-label={edit === 'unsaved' ? '未保存' : '已修改'} />
/** Under what is being changed: back to what is kept, and to what it is by default. (`was`, `preset`: either, in words; null: it is that already.) */
export function Backs({ was, preset, onUndo, onRestore }: { was: string | null; preset: string | null; onUndo: () => void; onRestore: () => void }) {
  const backs = [
    { name: '撤销', to: was, Icon: Undo2, onGo: onUndo },
    { name: '恢复默认', to: preset, Icon: RotateCcw, onGo: onRestore },
  ].filter(({ to }) => to !== null)
  return (
    backs.length > 0 && (
      <div className="flex flex-wrap gap-2">
        {backs.map(({ name, to, Icon, onGo }) => (
          <Button key={name} type="button" variant="secondary" size="sm" className="min-w-0 flex-1" onClick={onGo}>
            <Icon />
            {name}
            {to && <span className="min-w-0 truncate font-normal text-muted-foreground tabular-nums">{to}</span>}
          </Button>
        ))}
      </div>
    )
  )
}
/** The same of a number of the economy. */
export function DraftBacks({ place, item }: { place: string; item: EconomyItem }) {
  const { at, was, set } = useDraft()
  const [value, kept, preset] = [at(place, item), was(place, item), economyDefault(place, item)]
  const told = (v: number | null) => (v === null ? '' : economyTextOf(item, v))
  return <Backs was={value === kept || kept === preset ? null : told(kept)} preset={value === preset ? null : told(preset)} onUndo={() => set(place, item, kept)} onRestore={() => set(place, item, preset)} />
}

/**
 * A number of the economy, told as a value; pressed, it is changed beside it: with a slider over `range`, by typing it, and back to
 * what it was, or is by default. `tells`: what it comes to in the game. `shown`: what is told in its place where it is not set. `steps`: other ways to change it, under it.
 */
export function ValueButton({ place, item, name, range, shown, steps, tells, children }: { place: string; item: EconomyItem; name: string; range?: Range; shown?: ReactNode; steps?: ReactNode; tells?: ReactNode; children?: ReactNode }) {
  const { at, was, set, editOf } = useDraft()
  const [value, before] = [at(place, item), was(place, item)]
  const most = Math.max(range?.to ?? 0, before ?? 0)
  return (
    <Popover>
      <PopoverTrigger render={<Button variant="outline" size="sm" className="tabular-nums max-sm:px-2 sm:min-w-16" aria-label={`${name}：修改`} />}>
        <Changed edit={editOf(place, item)} />
        {value === null ? (shown ?? '未设定') : <Value {...{ item, value }} />}
      </PopoverTrigger>
      <PopoverContent align="end" className="shadcn">
        <PopoverTitle>{name}</PopoverTitle>
        {children}
        {value !== null && (
          <>
            <NumberEntry {...{ place, item, name }} />
            {range && <Slider aria-label={name} min={range.from} max={most} step={range.step} value={[Math.min(most, Math.max(range.from, value))]} onValueChange={(v) => set(place, item, +(v as number[])[0].toFixed(6))} />}
            {steps}
          </>
        )}
        {tells}
        <DraftBacks {...{ place, item }} />
      </PopoverContent>
    </Popover>
  )
}

/** What a number comes to: such and such, so much. */
export const Tells = ({ name, children }: { name: ReactNode; children: ReactNode }) => (
  <div className="flex items-center justify-between gap-3 text-sm">
    <span className="min-w-0 text-muted-foreground">{name}</span>
    <span className="shrink-0 font-medium">{children}</span>
  </div>
)
/** A number, what it comes to under its name, and what changes it. */
export const Row = ({ name, tells, children }: { name: string; tells?: ReactNode; children: ReactNode }) => (
  <Item size="sm" role="listitem" className="rounded-none border-x-0 border-t-0 border-b-border px-0 last:border-b-0">
    <ItemContent>
      <ItemTitle>{name}</ItemTitle>
      {tells && <div className="*:justify-start">{tells}</div>}
    </ItemContent>
    <ItemActions>{children}</ItemActions>
  </Item>
)
