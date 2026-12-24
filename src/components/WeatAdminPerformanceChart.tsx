import { CartesianGrid, Line, LineChart, ReferenceLine, XAxis, YAxis } from 'recharts'

import { type ChartConfig, ChartContainer, ChartLegend, ChartLegendContent, ChartTooltip } from '@/components/ui/chart'

// The lines of the performance page (WeatAdminPerformance.tsx): one or two of a kind over time, broken where the world
// stood still. And how its figures are written.

export const countText = (n: number) => (n > 0 && n < 10 ? +n.toFixed(1) : Math.round(n)).toLocaleString('zh-CN')
export const percentText = (share: number) => `${share > 0 && share < 0.001 ? '< 0.1' : +(share * 100).toFixed(1)}%`
/** (The clock knows whole ones only.) */
export const msText = (ms: number) => (ms < 1 ? '< 1 ms' : ms < 1000 ? `${Math.round(ms)} ms` : `${(ms / 1000).toFixed(1)} s`)
const UNITS = ['B', 'KB', 'MB', 'GB']
export function bytesText(n: number) {
  const unit = n < 1 ? 0 : Math.min(UNITS.length - 1, Math.floor(Math.log2(n) / 10))
  const of = n / 1024 ** unit
  return `${of < 10 && unit ? +of.toFixed(1) : Math.round(of)} ${UNITS[unit]}`
}

const [MINUTE_MS, HOUR_MS] = [60_000, 3_600_000]
/** How far apart the times under a chart are, by how much of it there is (ms). */
const DAY_MS = 24 * HOUR_MS
const TICKS = [2 * MINUTE_MS, 10 * MINUTE_MS, 30 * MINUTE_MS, 2 * HOUR_MS, 4 * HOUR_MS, DAY_MS, 5 * DAY_MS, 15 * DAY_MS]
const TICKS_MOST = 8
const timeIn = (options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('zh-CN', { hourCycle: 'h23', ...options })
const TIME = timeIn({ hour: '2-digit', minute: '2-digit' })
const DAY = timeIn({ month: 'numeric', day: 'numeric' })
const MOMENT = timeIn({ month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit' })

const COLOURS = ['var(--series-1)', 'var(--series-2)']
type Props<P> = {
  points: readonly P[]
  /** The time there is under it: up to when, how much, and how much each point tells of (ms). */
  to: number
  spanMs: number
  stepMs: number
  lines: readonly { name: string; of: (p: P) => number | null }[]
  text: (n: number) => string
  /** What it should stay under. */
  limit?: { at: number; name: string }
}

const LEVELS_MOST = 5
/** The levels a chart is ruled at, from 0 to what holds all of it: round numbers, of bytes round as those are. */
export function levelsTo(most: number, isBytes = false) {
  const [base, steps] = isBytes ? [1024, [1, 2, 4, 8, 16, 32, 64, 128, 256, 512]] : [10, [1, 2, 5]]
  let unit = 1
  for (; ; unit *= base)
    for (const round of steps) {
      const step = round * unit
      if (step * LEVELS_MOST >= most) return Array.from({ length: Math.max(1, Math.ceil(most / step)) + 1 }, (_, i) => i * step)
    }
}

export function LineOf<P extends { at: number }>({ points, to, spanMs, stepMs, lines, text, limit }: Props<P>) {
  const from = to - spanMs
  const rows = points.flatMap((p, i) => {
    const row = { at: p.at, ...Object.fromEntries(lines.map(({ of }, k) => [`line${k}`, of(p)])) }
    const next = points[i + 1]
    return next && next.at - p.at > 2.5 * stepMs ? [row, { at: p.at + stepMs }] : [row]
  })
  const every = TICKS.find((t) => spanMs / t <= TICKS_MOST) ?? spanMs
  // (On the hours of the clocks here.)
  const off = new Date(to).getTimezoneOffset() * MINUTE_MS
  const first = Math.ceil((from - off) / every) * every + off
  const ticks = Array.from({ length: Math.floor((to - first) / every) + 1 }, (_, i) => first + i * every)
  if (!rows.some((r) => lines.some((_, k) => (r as Record<string, unknown>)[`line${k}`] != null))) return <p className="flex h-52 items-center justify-center text-sm text-muted-foreground">{points.length ? '不可用' : '暂无数据'}</p>
  const levels = levelsTo(Math.max(LEVELS_MOST - 1, limit?.at ?? 0, ...points.flatMap((p) => lines.map(({ of }) => of(p) ?? 0))), text === bytesText)
  const config: ChartConfig = Object.fromEntries(lines.map(({ name }, k) => [`line${k}`, { label: name, color: COLOURS[k] }]))
  return (
    <ChartContainer config={config} className="aspect-auto h-52 w-full">
      <LineChart data={rows} accessibilityLayer margin={{ top: 20, right: 8, bottom: 0, left: 0 }}>
        <CartesianGrid vertical={false} />
        <XAxis dataKey="at" type="number" scale="time" domain={[from, to]} allowDataOverflow ticks={ticks} tickLine={false} axisLine={false} tickMargin={8} minTickGap={16} tickFormatter={(at: number) => (every >= DAY_MS ? DAY : TIME).format(at)} />
        <YAxis width={64} tickLine={false} axisLine={false} domain={[0, levels.at(-1)!]} ticks={levels} interval={0} tickFormatter={(n: number) => (n ? text(n) : '0')} />
        {limit && <ReferenceLine y={limit.at} stroke="var(--muted-foreground)" strokeOpacity={0.7} label={{ value: `${limit.name} ${text(limit.at)}`, position: 'insideBottomRight', fill: 'var(--muted-foreground)' }} />}
        <ChartTooltip isAnimationActive={false} content={({ active, payload }) => (active && payload?.length ? <Told at={payload[0].payload.at} all={payload.flatMap(({ dataKey, value }) => (typeof value === 'number' ? [[+String(dataKey).slice(4), value] as const] : []))} {...{ lines, text }} /> : null)} />
        {lines.length > 1 && <ChartLegend content={<ChartLegendContent />} />}
        {lines.map(({ name }, k) => (
          <Line key={name} dataKey={`line${k}`} type="linear" stroke={COLOURS[k]} strokeWidth={2} dot={rows.length < 3 && { r: 3, fill: COLOURS[k], strokeWidth: 0 }} activeDot={{ r: 4 }} isAnimationActive={false} />
        ))}
      </LineChart>
    </ChartContainer>
  )
}

const Told = ({ at, all, lines, text }: { at: number; all: readonly (readonly [line: number, value: number])[]; lines: readonly { name: string }[]; text: (n: number) => string }) => (
  <div className="grid min-w-36 gap-1.5 rounded-xl bg-popover px-2.5 py-1.5 text-xs text-popover-foreground shadow-lg ring-1 ring-foreground/10">
    <span className="text-muted-foreground tabular-nums">{MOMENT.format(at)}</span>
    {all.map(([k, value]) => (
      <span key={k} className="flex items-center gap-2">
        <span aria-hidden className="h-0.5 w-3 rounded-full" style={{ background: COLOURS[k] }} />
        <span className="text-muted-foreground">{lines[k].name}</span>
        <span className="ml-auto font-medium tabular-nums">{text(value)}</span>
      </span>
    ))}
  </div>
)
