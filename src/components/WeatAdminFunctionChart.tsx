import { useMemo } from 'react'
import { cn } from 'cn'
import { CartesianGrid, Line, LineChart, XAxis, YAxis } from 'recharts'

import { type ChartConfig, ChartContainer, ChartTooltip } from '@/components/ui/chart'
import type { Axis, Bars, Curve, Told } from '@/weat/functions/kinds'
import { textOf } from '@/weat/functions/kinds'
import { type NumberEdits, withNumbers } from '@/weat/numbers'

// What is drawn of a function of the game (WeatAdminFunctions.tsx): with the numbers it goes by now, dashed, and with
// those of the draft. Both are the game's own function, called with the one and with the other.

export const COLOURS = ['var(--series-1)', 'var(--series-2)', 'var(--series-3)', 'var(--series-4)']
/** Points across a chart; and across one that goes by steps, for each to be upright. */
const POINTS = 120
const POINTS_STEPPED = 480
type Row = { x: number } & Record<`${'now' | 'was'}${number}`, number | null>

/** Where a line is looked at, along its axis. */
function placesOn({ from, to, isWhole }: Axis, n: number) {
  if (!isWhole || to - from > n) return Array.from({ length: n + 1 }, (_, i) => (isWhole ? Math.round(from + ((to - from) * i) / n) : from + ((to - from) * i) / n))
  return Array.from({ length: to - from + 1 }, (_, i) => from + i)
}
/** Each line at each place, with those numbers. */
const valuesOf = (curve: Curve, places: readonly number[], numbers: NumberEdits) => withNumbers(numbers, () => curve.lines().map(({ name, of }) => ({ name, values: places.map(of) })))
const isSame = (a: ReturnType<typeof valuesOf>, b: ReturnType<typeof valuesOf>) => a.every(({ values }, i) => values.every((v, k) => v === b[i].values[k]))

const STEPS = [1, 2, 2.5, 5, 10]
/** Round numbers from none to what holds all of it, `most` of them or fewer. */
function roundsTo(top: number, most = 5) {
  if (!(top > 0)) return [0, 1]
  const unit = 10 ** Math.floor(Math.log10(top / most))
  const step = STEPS.map((s) => s * unit).find((s) => s * most >= top * (1 - 1e-9))!
  return Array.from({ length: Math.ceil(top / step - 1e-9) + 1 }, (_, i) => +(i * step).toPrecision(6))
}
function ticksOf({ from, to, names, isShare, isWhole }: Axis) {
  if (names || (isWhole && to - from <= 10)) return Array.from({ length: to - from + 1 }, (_, i) => from + i)
  if (from < 0) {
    const [, step] = roundsTo(to - from, 6)
    return Array.from({ length: Math.floor(to / step + 1e-9) - Math.ceil(from / step - 1e-9) + 1 }, (_, i) => +((Math.ceil(from / step - 1e-9) + i) * step).toPrecision(6))
  }
  if (from) return [from, ...roundsTo(to, 6).filter((v) => v > from && v <= to)]
  return roundsTo(to, isShare ? 5 : 6).filter((v) => v <= to)
}
/** What a line across is at: there is no room for long numbers. */
const levelText = ({ isShare }: Curve['y'], v: number) => (!isShare && v >= 10_000 ? textOf({ unit: '万' }, v / 10_000) : textOf({ isShare }, v))
const placeText = (axis: Axis, x: number) => axis.names?.[x - axis.from] ?? textOf(axis, x)

/** A line's name before it: dashed, as it is now; whole, as in the draft. */
const Key = ({ color, isDashed }: { color?: string; isDashed?: boolean }) => <span aria-hidden className={cn('w-4 shrink-0 border-t-2', isDashed && 'border-dashed')} style={{ borderColor: color ?? 'var(--foreground)' }} />

export function CurveChart({ curve, kept, draft, className }: { curve: Curve; kept: NumberEdits; draft: NumberEdits; className?: string }) {
  const { x, y, isStepped } = curve
  const { rows, names, hasChanged, levels } = useMemo(() => {
    const places = placesOn(x, isStepped ? POINTS_STEPPED : POINTS)
    const [was, now] = [kept, draft].map((numbers) => valuesOf(curve, places, numbers))
    const hasChanged = !isSame(was, now)
    const rows = places.map((at, i) => ({ x: at, ...Object.fromEntries(now.flatMap((_, k) => [[`now${k}`, now[k].values[i]], ...(hasChanged ? [[`was${k}`, was[k].values[i]]] : [])])) })) as Row[]
    const top = Math.max(0, ...[...now, ...(hasChanged ? was : [])].flatMap(({ values }) => values.map((v) => v ?? 0)))
    return { rows, hasChanged, names: now.map(({ name }) => name), levels: roundsTo(top) }
  }, [curve, x, isStepped, kept, draft])
  const config: ChartConfig = Object.fromEntries(names.map((name, k) => [`now${k}`, { label: name, color: COLOURS[k] }]))
  const type = isStepped ? 'stepAfter' : 'linear'
  return (
    <figure className="flex flex-col gap-3">
      <figcaption className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
        {y.unit && (
          <span>
            {y.name}（{y.unit}）
          </span>
        )}
        {names.length > 1 && names.map((name, k) => (
          <span key={name} className="flex items-center gap-1.5">
            <Key color={COLOURS[k]} />
            {name}
          </span>
        ))}
        {hasChanged && (
          <span className="ml-auto flex items-center gap-3">
            <span className="flex items-center gap-1.5">
              <Key isDashed />
              当前
            </span>
            <span className="flex items-center gap-1.5">
              <Key />
              调整后
            </span>
          </span>
        )}
      </figcaption>
      <ChartContainer config={config} className={cn('aspect-auto h-56 w-full', className)}>
        <LineChart data={rows} accessibilityLayer margin={{ top: 8, right: 12, bottom: 0, left: 0 }}>
          <CartesianGrid vertical={false} />
          <XAxis dataKey="x" type="number" domain={[x.from, x.to]} ticks={ticksOf(x)} interval="preserveStartEnd" tickLine={false} axisLine={false} tickMargin={8} minTickGap={12} tickFormatter={(at: number) => placeText({ ...x, unit: undefined }, at)} />
          <YAxis width={56} domain={[0, levels.at(-1)!]} ticks={levels} interval={0} tickLine={false} axisLine={false} tickFormatter={(v: number) => levelText(y, v)} />
          <ChartTooltip isAnimationActive={false} content={({ active, payload }) => (active && payload?.length ? <Seen row={payload[0].payload as Row} {...{ x, y, names, hasChanged }} /> : null)} />
          {hasChanged && names.map((name, k) => <Line key={`was ${name}`} dataKey={`was${k}`} type={type} stroke={COLOURS[k]} strokeOpacity={0.7} strokeWidth={2} strokeDasharray="4 4" dot={false} activeDot={false} isAnimationActive={false} />)}
          {names.map((name, k) => (
            <Line key={name} dataKey={`now${k}`} type={type} stroke={COLOURS[k]} strokeWidth={2} dot={rows.length <= 12 && { r: 3, fill: COLOURS[k], strokeWidth: 0 }} activeDot={{ r: 4 }} isAnimationActive={false} />
          ))}
        </LineChart>
      </ChartContainer>
      <div aria-hidden className="-mt-2 text-center text-xs text-muted-foreground">
        {x.name}
        {x.unit && `（${x.unit}）`}
      </div>
    </figure>
  )
}

function Seen({ row, x, y, names, hasChanged }: { row: Row; x: Axis; y: Told & { name: string }; names: readonly string[]; hasChanged: boolean }) {
  const text = (v: number | null) => (v === null ? '无' : textOf(y, v))
  return (
    <div className="grid min-w-36 gap-1.5 rounded-xl bg-popover px-2.5 py-1.5 text-xs text-popover-foreground shadow-lg ring-1 ring-foreground/10">
      <span className="text-muted-foreground tabular-nums">
        {x.name} {placeText(x, row.x)}
      </span>
      {names.map((name, k) => (
        <span key={name} className="flex items-center gap-2">
          <Key color={COLOURS[k]} />
          <span className="text-muted-foreground">{name}</span>
          <span className="ml-auto pl-3 font-medium tabular-nums">
            {hasChanged && <span className="font-normal text-muted-foreground">{text(row[`was${k}`])} → </span>}
            {text(row[`now${k}`])}
          </span>
        </span>
      ))}
    </div>
  )
}

/** A bar, of the most there is; over the one it was, if it was another. */
export const Bar = ({ was, now, most }: { was: number; now: number; most: number }) => (
  <div aria-hidden className="flex w-full flex-col gap-0.5">
    {was !== now && <div className="h-1 rounded-r-sm bg-muted-foreground/60" style={{ width: `${most ? (was / most) * 100 : 0}%` }} />}
    <div className="h-2 rounded-r-sm" style={{ width: `${most ? (now / most) * 100 : 0}%`, background: COLOURS[0] }} />
  </div>
)

export function BarsChart({ bars, kept, draft }: { bars: Bars; kept: NumberEdits; draft: NumberEdits }) {
  const [was, now] = useMemo(() => [kept, draft].map((numbers) => withNumbers(numbers, bars.of)), [bars, kept, draft])
  const names = [...new Set([...now, ...was].map(({ name }) => name))]
  const of = (all: typeof now, name: string) => all.find((b) => b.name === name)?.value ?? 0
  const most = Math.max(...now.map((b) => b.value), ...was.map((b) => b.value))
  return (
    <ul className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1.5 text-sm">
      {names.map((name) => {
        const [before, after] = [of(was, name), of(now, name)]
        return (
          <li key={name} className="contents">
            <span className="text-muted-foreground">{name}</span>
            <Bar was={before} now={after} most={most} />
            <span className="text-right tabular-nums">
              {before !== after && <span className="text-muted-foreground">{textOf(bars.y, before)} → </span>}
              {textOf(bars.y, after)}
            </span>
          </li>
        )
      })}
    </ul>
  )
}

const [SPARK_W, SPARK_H, SPARK_POINTS] = [100, 32, 48]
/** The shape of it alone, small. */
export function Spark({ curve, bars, numbers }: { curve?: Curve; bars?: Bars; numbers: NumberEdits }) {
  const drawn = useMemo(() => {
    if (!curve) {
      const all = bars ? withNumbers(numbers, bars.of) : []
      const most = Math.max(...all.map((b) => b.value))
      const w = SPARK_W / all.length
      return all.map((b, i) => <rect key={b.name} x={i * w + w * 0.15} width={w * 0.7} y={SPARK_H * (1 - b.value / most)} height={(SPARK_H * b.value) / most} fill={COLOURS[0]} />)
    }
    const lines = valuesOf(curve, placesOn(curve.x, SPARK_POINTS), numbers)
    const most = Math.max(...lines.flatMap(({ values }) => values.map((v) => v ?? 0))) || 1
    return lines.map(({ name, values }, k) => {
      const path = values.map((v, i) => (v === null ? '' : `${(values[i - 1] ?? null) === null ? 'M' : 'L'}${((i / (values.length - 1)) * SPARK_W).toFixed(2)} ${(1 + (SPARK_H - 2) * (1 - v / most)).toFixed(2)}`))
      return <path key={name} d={path.join('')} fill="none" stroke={COLOURS[k]} strokeWidth={2} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
    })
  }, [curve, bars, numbers])
  return (
    <svg aria-hidden viewBox={`0 0 ${SPARK_W} ${SPARK_H}`} preserveAspectRatio="none" className="h-12 w-full overflow-visible">
      {drawn}
    </svg>
  )
}
