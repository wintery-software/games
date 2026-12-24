import { useMemo, useState } from 'react'
import { Area, AreaChart, CartesianGrid, ReferenceLine, XAxis, YAxis } from 'recharts'

import { type ChartConfig, ChartContainer, ChartTooltip } from '@/components/ui/chart'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { HELD_VARIABLES, isFormula, luckAhead, type LuckFacts, luckFormula, type LuckLast, type LuckPolicy } from '@/weat/luck'
import { percentText, ruleName, VARIABLE_NAMES } from '@/weat/luckPolicy'
import { TIME_ZONE } from '@/weat/sun'
import type { Forecast } from '@/weat/weather'

// What luck will be, by rules kept or not kept yet, as the server will reckon it (weat/luck.ts): over a day, or a week;
// and at each time under the finger or the mouse, what of it is each rule's.

export type LuckNews = { facts: LuckFacts; forecast: Forecast; last: LuckLast }

const SPANS = { day: { name: '24 小时', hours: 24, everyMs: 10 * 60_000, tickHours: 4 }, week: { name: '7 天', hours: 168, everyMs: 30 * 60_000, tickHours: 24 } } as const
type Span = keyof typeof SPANS
const CONFIG = { percent: { label: '运气', color: 'var(--highlight)' } } satisfies ChartConfig
const timeIn = (options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('zh-CN', { timeZone: TIME_ZONE, hourCycle: 'h23', ...options })
const HOUR = timeIn({ hour: '2-digit', minute: '2-digit' })
const WEEKDAY = timeIn({ weekday: 'short' })
const MOMENT = timeIn({ month: 'long', day: 'numeric', weekday: 'short', hour: '2-digit', minute: '2-digit' })

/** The lines across it: at whole steps from none, each way as far as it goes; if it goes neither, one each way. */
const STEPS = [5, 10, 20, 25]
const LINES_MOST = 5
function linesFor(values: number[]) {
  const [low, high] = [Math.min(...values), Math.max(...values)]
  const lines = STEPS.map((step) => {
    const [from, to] = low || high ? [Math.min(0, Math.floor(low / step)), Math.max(0, Math.ceil(high / step))] : [-1, 1]
    return Array.from({ length: to - from + 1 }, (_, i) => (from + i) * step + 0)
  })
  return lines.find((l) => l.length <= LINES_MOST) ?? lines.at(-1)!
}

export function LuckChart({ policy, news, manual, className }: { policy: LuckPolicy; news: LuckNews; manual: number | null; className?: string }) {
  const [span, setSpan] = useState<Span>('day')
  const { hours, everyMs, tickHours } = SPANS[span]
  const points = useMemo(() => luckAhead(policy, news.facts, news.forecast, news.last, hours, everyMs).map((p) => ({ ...p, percent: manual ?? Math.round(p.luck * 100) })), [policy, news, manual, hours, everyMs])
  const ticks = useMemo(() => {
    // (On the hours of the clocks there, whatever their distance from UTC.)
    const isTick = (at: number) => Number(HOUR.format(at).slice(0, 2)) % tickHours === 0 && HOUR.format(at).endsWith(':00')
    return points.slice(1).filter((p) => isTick(p.at)).map((p) => p.at)
  }, [points, tickHours])
  const held = manual !== null ? [] : HELD_VARIABLES.filter((v) => policy.rules.some((r) => {
    const formula = r.kind === 'formula' && r.isOn ? luckFormula(r.text) : null
    return formula && isFormula(formula) && formula.names.has(v)
  }))
  const lines = linesFor(points.map((p) => p.percent))
  return (
    <div className="flex flex-col gap-3">
      <ToggleGroup aria-label="预览范围" value={[span]} onValueChange={([to]) => to && setSpan(to as Span)} variant="outline" size="sm" spacing={0} className="self-end">
        {Object.entries(SPANS).map(([key, { name }]) => (
          <ToggleGroupItem key={key} value={key}>
            {name}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
      <ChartContainer config={CONFIG} className={className ?? 'aspect-auto h-56 w-full'}>
        <AreaChart data={points} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
          <CartesianGrid vertical={false} />
          <XAxis dataKey="at" type="number" scale="time" domain={['dataMin', 'dataMax']} ticks={ticks} tickLine={false} axisLine={false} tickMargin={8} minTickGap={16} tickFormatter={(at: number) => (span === 'day' ? HOUR : WEEKDAY).format(at)} />
          <YAxis domain={[lines[0], lines.at(-1)!]} ticks={lines} interval={0} width={44} tickLine={false} axisLine={false} tickMargin={4} tickFormatter={percentText} />
          <ReferenceLine y={0} stroke="var(--muted-foreground)" strokeOpacity={0.6} />
          <ChartTooltip
            isAnimationActive={false}
            content={({ active, payload }) => {
              const point = active ? (payload?.[0]?.payload as (typeof points)[number] | undefined) : undefined
              return point ? <Told point={point} rules={manual === null ? policy.rules : []} /> : null
            }}
          />
          <Area dataKey="percent" type="stepAfter" baseValue={0} stroke="var(--color-percent)" strokeWidth={2} fill="var(--color-percent)" fillOpacity={0.15} isAnimationActive={false} activeDot={{ r: 4 }} />
        </AreaChart>
      </ChartContainer>
      {held.length > 0 && <p className="text-xs text-muted-foreground">{held.map((v) => VARIABLE_NAMES[v]).join('、')}按当前数值计算</p>}
    </div>
  )
}

function Told({ point, rules }: { point: ReturnType<typeof luckAhead>[number] & { percent: number }; rules: LuckPolicy['rules'] }) {
  const did = point.steps.flatMap((s) => (s.gave === null || !s.by ? [] : [{ ...s, name: ruleName(rules.find((r) => r.id === s.id) ?? rules[0]) }]))
  return (
    <div className="grid min-w-36 gap-1.5 rounded-xl bg-popover px-2.5 py-1.5 text-xs text-popover-foreground shadow-lg ring-1 ring-foreground/10">
      <div className="flex justify-between gap-4">
        <span className="text-muted-foreground">{MOMENT.format(point.at)}</span>
        <span className="font-medium tabular-nums">{percentText(point.percent)}</span>
      </div>
      {rules.length > 0 && did.map((s) => (
        <div key={s.id} className="flex justify-between gap-4">
          <span className="text-muted-foreground">{s.name}</span>
          <span className="tabular-nums">{percentText(s.by)}</span>
        </div>
      ))}
    </div>
  )
}
