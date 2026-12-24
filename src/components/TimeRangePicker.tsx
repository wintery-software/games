import { useMemo, useState, useSyncExternalStore } from 'react'
import { useForm } from '@tanstack/react-form'
import { ChevronDown } from 'lucide-react'
import * as z from 'zod'

import { Button } from '@/components/ui/button'
import { Field, FieldError, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from '@/components/ui/popover'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { DAY_MS, type Span, SPAN_IDS, SPANS, type Stretch, stretchOf, timeFrom, type TimeRange, timeText } from '@/shared/timeRange'

// Which stretch of time an admin page shows (shared/timeRange.ts): one of a few up to now, or from one moment up to
// another. It is in the address (`?time=3h`), so every page there shows the same, each as near to it as it can: a page
// offers no more than what it goes by is kept for, and nothing finer than that is told.

export type TimeOffer = {
  /** While nothing is chosen: that, or, under this name, what the page shows by itself. */
  first: Span | { name: string }
  /** The finest it can tell. */
  finest?: Span
  /** For how many days there is anything. */
  keptDays?: number
}

/** What is kept for good: all of it is shown, until a time is chosen. */
export const ALL_TIME: TimeOffer = { first: { name: '全部' } }

const NAMES: Record<Span, string> = { '1h': '1 小时', '3h': '3 小时', '12h': '12 小时', '1d': '1 天', '3d': '3 天', '1w': '1 周', '30d': '30 天' }
const CHANGED = 'time-range'
const chosenText = () => new URLSearchParams(location.search).get('time')
const subscribe = (heard: () => void) => {
  for (const e of [CHANGED, 'popstate']) addEventListener(e, heard)
  return () => {
    for (const e of [CHANGED, 'popstate']) removeEventListener(e, heard)
  }
}
function choose(range: TimeRange | null) {
  const url = new URL(location.href)
  if (range) url.searchParams.set('time', timeText(range))
  else url.searchParams.delete('time')
  history.replaceState(history.state, '', url)
  dispatchEvent(new Event(CHANGED))
}

const spansOf = ({ finest = '1h', keptDays = Infinity }: TimeOffer) => SPAN_IDS.filter((s) => SPANS[s] >= SPANS[finest] && SPANS[s] <= keptDays * DAY_MS)
/** What a page that offers so much shows now; null: what it shows by itself. */
export function useTimeRange(offer: TimeOffer): TimeRange | null {
  const text = useSyncExternalStore(subscribe, chosenText, () => null)
  const spans = spansOf(offer)
  const chosen = useMemo(() => timeFrom(text), [text])
  if (!chosen) return typeof offer.first === 'string' ? offer.first : null
  return typeof chosen !== 'string' ? chosen : (spans.find((s) => SPANS[s] >= SPANS[chosen]) ?? spans.at(-1)!)
}

const MOMENT = new Intl.DateTimeFormat('zh-CN', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
const nameOf = (range: TimeRange | null, { first }: TimeOffer) => (range === null ? (first as { name: string }).name : typeof range === 'string' ? NAMES[range] : `${MOMENT.format(range.from)} – ${MOMENT.format(range.to)}`)

const [OWN, CUSTOM] = ['own', 'custom']
/** On a screen wide enough all there is to choose, side by side; on any other behind one button. */
export function TimeRangePicker({ offer }: { offer: TimeOffer }) {
  const range = useTimeRange(offer)
  const [isOpen, setIsOpen] = useState<'wide' | 'narrow' | null>(null)
  const [value, spans] = [range === null ? OWN : typeof range === 'string' ? range : CUSTOM, spansOf(offer)]
  const onValue = ([to]: string[]) => {
    if (!to || to === CUSTOM) return
    choose(to === OWN ? null : (to as Span))
    setIsOpen(null)
  }
  const own = typeof offer.first !== 'string' && <ToggleGroupItem value={OWN}>{offer.first.name}</ToggleGroupItem>
  const items = spans.map((s) => (
    <ToggleGroupItem key={s} value={s} className="tabular-nums">
      {NAMES[s]}
    </ToggleGroupItem>
  ))
  const custom = <Custom key={range === null ? OWN : timeText(range)} range={range ?? spans[0]} keptDays={offer.keptDays} onDone={() => setIsOpen(null)} />
  return (
    <>
      <Popover open={isOpen === 'wide'} onOpenChange={(to) => setIsOpen(to ? 'wide' : null)}>
        <ToggleGroup aria-label="时间范围" value={[value]} onValueChange={onValue} variant="outline" size="sm" spacing={0} className="max-xl:hidden">
          {own}
          {items}
          <PopoverTrigger render={<ToggleGroupItem value={CUSTOM} className="tabular-nums" />}>{value === CUSTOM ? nameOf(range, offer) : '自定义'}</PopoverTrigger>
        </ToggleGroup>
        <PopoverContent align="end" className="shadcn">
          <PopoverTitle>自定义时间范围</PopoverTitle>
          {custom}
        </PopoverContent>
      </Popover>
      <Popover open={isOpen === 'narrow'} onOpenChange={(to) => setIsOpen(to ? 'narrow' : null)}>
        <PopoverTrigger render={<Button variant="outline" size="sm" aria-label={`时间范围：${nameOf(range, offer)}`} className="min-w-0 tabular-nums xl:hidden" />}>
          <span className="truncate">{nameOf(range, offer)}</span>
          <ChevronDown />
        </PopoverTrigger>
        <PopoverContent align="end" className="shadcn max-h-(--available-height) overflow-y-auto">
          <PopoverTitle>时间范围</PopoverTitle>
          <ToggleGroup aria-label="时间范围" value={[value]} onValueChange={onValue} variant="outline" spacing={2} className="grid w-full grid-cols-3">
            {own}
            {items}
          </ToggleGroup>
          {custom}
        </PopoverContent>
      </Popover>
    </>
  )
}

const two = (n: number) => String(n).padStart(2, '0')
/** A moment as such a field has it, by this browser's clock: 2026-12-24T09:30. */
const fieldText = (ms: number) => {
  const t = new Date(ms)
  return `${t.getFullYear()}-${two(t.getMonth() + 1)}-${two(t.getDate())}T${two(t.getHours())}:${two(t.getMinutes())}`
}
const schemaOf = (keptDays: number) => {
  const moment = (name: string) => z.string().min(1, `请选择${name}`)
  return z.object({ from: moment('开始时间'), to: moment('结束时间') }).superRefine(({ from, to }, { addIssue }) => {
    const [begins, ends, now] = [Date.parse(from), Date.parse(to), Date.now()]
    // (To the day: what it begins with may be a little older by now.)
    if (begins < now - (keptDays + 1) * DAY_MS) addIssue({ code: 'custom', path: ['from'], message: `仅保存最近 ${keptDays} 天的数据` })
    else if (begins >= now) addIssue({ code: 'custom', path: ['from'], message: '开始时间不得晚于当前时间' })
    if (begins >= ends) addIssue({ code: 'custom', path: ['to'], message: '结束时间须晚于开始时间' })
  })
}
/** From one moment up to another, `range` to begin with. */
function Custom({ range, keptDays = Infinity, onDone }: { range: TimeRange; keptDays?: number; onDone: () => void }) {
  const [{ from, to }] = useState<Stretch>(() => stretchOf(range, Date.now()))
  const form = useForm({
    defaultValues: { from: fieldText(from), to: fieldText(to) },
    validators: { onSubmit: schemaOf(keptDays) },
    onSubmit: ({ value }) => {
      choose({ from: Date.parse(value.from), to: Date.parse(value.to) })
      onDone()
    },
  })
  return (
    <form
      noValidate
      className="flex flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault()
        void form.handleSubmit()
      }}
    >
      {([['from', '开始时间'], ['to', '结束时间']] as const).map(([name, label]) => (
        <form.Field key={name} name={name}>
          {(field) => (
            <Field data-invalid={!field.state.meta.isValid} className="gap-1.5">
              <FieldLabel htmlFor={`time-${name}`}>{label}</FieldLabel>
              <Input id={`time-${name}`} type="datetime-local" aria-invalid={!field.state.meta.isValid} value={field.state.value} onBlur={field.handleBlur} onChange={(e) => field.handleChange(e.target.value)} />
              {!field.state.meta.isValid && <FieldError errors={field.state.meta.errors} />}
            </Field>
          )}
        </form.Field>
      ))}
      <Button type="submit" className="self-end">
        应用
      </Button>
    </form>
  )
}
