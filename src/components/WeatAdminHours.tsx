import { Pencil } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from '@/components/ui/popover'
import { Slider } from '@/components/ui/slider'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { useDraft } from '@/components/WeatAdminDraft'
import { Changed, DayBar, DraftBacks } from '@/components/WeatAdminParts'
import { HOURS, hourOf } from '@/weat/economy'
import { DAY_NAMES, economyTextOf } from '@/weat/economyFields'
import { ALL_DAY, type Hours, hoursFrom, hoursNumber, isAllDay } from '@/weat/hours'
import { weekdayAt } from '@/weat/sun'

// When a shop is open, each day of the week, on its admin page (WeatAdminShops.tsx): a week of bars, and a day's changed beside it.

/** (Monday first.) */
const WEEK = [1, 2, 3, 4, 5, 6, 0]
const DAY_MIN = 24 * 60
const STEP_MIN = 30
/** A shop may shut in the night after: the slider goes on until noon of the next day. */
const LAST_MIN = 36 * 60
const LEAST: Hours = { from: 9 * 60, to: 21 * 60 }

/** (After midnight, as so many minutes more.) */
const endOf = ({ from, to }: Hours) => (to <= from ? to + DAY_MIN : to)
const hoursTo = ([from, to]: readonly number[]): Hours => {
  const start = Math.min(from, DAY_MIN - STEP_MIN)
  const end = Math.max(start + STEP_MIN, Math.min(to, start + (start ? DAY_MIN - STEP_MIN : DAY_MIN)))
  return { from: start, to: end > DAY_MIN ? end - DAY_MIN : end }
}
const clock = (min: number) => `${`${Math.floor(min / 60) % 24}`.padStart(2, '0')}:${`${min % 60}`.padStart(2, '0')}`

export function WeekHours({ shop, now }: { shop: string; now: number }) {
  const { at, editOf } = useDraft()
  const today = weekdayAt(now)
  return (
    <ul className="flex flex-col divide-y">
      {WEEK.map((day) => (
        <li key={day} className="grid grid-cols-[2.5rem_minmax(0,1fr)_auto] items-center gap-3 py-2 first:pt-0 last:pb-0">
          <span className={day === today ? 'font-medium' : 'text-muted-foreground'}>{DAY_NAMES[day]}</span>
          <DayBar id={shop} day={day} now={day === today ? now : undefined} />
          <Popover>
            <PopoverTrigger render={<Button variant="outline" size="sm" className="w-34 justify-between tabular-nums" aria-label={`${DAY_NAMES[day]}营业时间：修改`} />}>
              <span className="flex items-center gap-1.5">
                <Changed edit={editOf(shop, hourOf(day))} />
                {economyTextOf(hourOf(day), at(shop, hourOf(day)) ?? 0)}
              </span>
              <Pencil className="text-muted-foreground" />
            </PopoverTrigger>
            <PopoverContent align="end" className="shadcn w-80">
              <DayHours {...{ shop, day }} />
            </PopoverContent>
          </Popover>
        </li>
      ))}
    </ul>
  )
}

function DayHours({ shop, day }: { shop: string; day: number }) {
  const { at, set } = useDraft()
  const item = hourOf(day)
  const value = at(shop, item) ?? 0
  const hours = hoursFrom(value)
  const kind = !hours ? 'shut' : isAllDay(hours) ? 'all' : 'some'
  const put = (h: Hours | null) => set(shop, item, hoursNumber(h))
  return (
    <>
      <PopoverTitle>{DAY_NAMES[day]}</PopoverTitle>
      <ToggleGroup
        variant="outline"
        spacing={0}
        className="w-full *:flex-1"
        aria-label="营业方式"
        value={[kind]}
        onValueChange={([to]) => {
          if (to) put(to === 'shut' ? null : to === 'all' ? ALL_DAY : LEAST)
        }}
      >
        <ToggleGroupItem value="all">24 小时</ToggleGroupItem>
        <ToggleGroupItem value="some">指定时间</ToggleGroupItem>
        <ToggleGroupItem value="shut">休息</ToggleGroupItem>
      </ToggleGroup>
      {kind === 'some' && hours && (
        <div className="flex flex-col gap-3">
          <div className="flex items-center justify-between text-lg font-semibold tabular-nums">
            <span>{clock(hours.from)}</span>
            <span>
              {endOf(hours) > DAY_MIN && <span className="mr-1.5 text-sm font-normal text-muted-foreground">次日</span>}
              {hours.to === DAY_MIN ? '24:00' : clock(hours.to)}
            </span>
          </div>
          <Slider aria-label="营业时间" min={0} max={LAST_MIN} step={STEP_MIN} minStepsBetweenValues={1} value={[hours.from, endOf(hours)]} onValueChange={(v) => put(hoursTo(v as number[]))} />
          <div aria-hidden className="relative h-4 text-xs text-muted-foreground tabular-nums">
            {[0, 12, 24, 36].map((h) => (
              <span key={h} className={h === 0 ? 'absolute left-0' : h === 36 ? 'absolute right-0' : 'absolute -translate-x-1/2'} style={h === 12 || h === 24 ? { left: `${(h / 36) * 100}%` } : undefined}>
                {h === 36 ? '次日 12' : h}
              </span>
            ))}
          </div>
        </div>
      )}
      <Button variant="secondary" disabled={HOURS.every((h) => at(shop, h) === value)} onClick={() => HOURS.forEach((h) => set(shop, h, value))}>
        应用至每日
      </Button>
      <DraftBacks place={shop} item={item} />
    </>
  )
}
