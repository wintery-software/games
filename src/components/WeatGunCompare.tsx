import { useEffect, useRef, useState } from 'react'
import { cn } from 'cn'
import { CartesianGrid, Line, LineChart, ReferenceLine, XAxis, YAxis } from 'recharts'

import { type ChartConfig, ChartContainer, ChartTooltip, ChartTooltipContent } from '@/components/ui/chart'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { numbersOf, type Of } from '@/weat/preview/held'
import type { Measured } from '@/weat/preview/measure'
import type { Answer, Ask } from '@/weat/preview/measureWorker'
import { zombieName } from '@/weat/say'
import type { ZombieKind } from '@/weat/zombies'

/** Asked for so long after the last change (ms). */
const REST_MS = 200
/** At so many distances is it told what a shot does. */
const POINTS = 13
const END_M = 0.5

const told = (v: number | null, n = 1) => (v === null ? '无法击杀' : v.toLocaleString('zh-CN', { maximumFractionDigits: n }))
/** What is compared: how it is told, and whether more of it is better. */
const ROWS: readonly { name: string; unit: string; of: (m: Measured) => number | null; n: number }[] = [
  { name: '命中率', unit: '%', of: (m) => m.hitShare * 100, n: 0 },
  { name: '命中一次的伤害', unit: '', of: (m) => m.damage, n: 0 },
  { name: '每秒伤害', unit: '', of: (m) => m.perS, n: 0 },
  { name: '击杀所需发数', unit: '发', of: (m) => m.rounds, n: 1 },
  { name: '击杀用时', unit: '秒', of: (m) => m.killS, n: 1 },
]

/** What two guns, or one with two sets of numbers, come to in the game, fired there many times over: measured aside (weat/preview/measure.ts). */
export function WeatGunCompare({ these, those, name, target, far }: { these: Of; those: Of; /** What `those` are called. */ name: string; target: ZombieKind; far: number }) {
  const worker = useRef<Worker | null>(null)
  const [got, setGot] = useState<(Answer & { fars: readonly number[] }) | null>(null)
  const [isBusy, setIsBusy] = useState(true)
  useEffect(
    () => () => {
      worker.current?.terminate()
      worker.current = null
    },
    [],
  )
  const asked = JSON.stringify({ these: [these.gun, these.scope, these.edits[these.gun]], those: [those.gun, those.scope, those.edits[those.gun]], target, far })
  useEffect(() => {
    setIsBusy(true)
    const timer = setTimeout(() => {
      const w = (worker.current ??= new Worker(new URL('../weat/preview/measureWorker.ts', import.meta.url), { type: 'module' }))
      const ranges = [these, those].map((of) => numbersOf(of).range)
      const most = Math.max(...ranges) * 1.05
      // (And right before and behind where each ends, for there it falls at once.)
      const ends = ranges.flatMap((r) => [r - END_M, r + END_M])
      const fars = [...new Set([...Array.from({ length: POINTS }, (_, i) => 1 + ((most - 1) * i) / (POINTS - 1)), ...ends])].filter((m) => m >= 1 && m <= most).sort((a, b) => a - b)
      w.onmessage = ({ data }: MessageEvent<Answer>) => {
        const isWhole = data.curves[0].length === fars.length
        // (The lines stay as they were until the new ones are whole.)
        setGot((was) => (isWhole || !was ? { ...data, fars } : { ...was, measured: data.measured }))
        if (isWhole) setIsBusy(false)
      }
      w.postMessage({ of: [these, those], target, far, fars } satisfies Ask)
    }, REST_MS)
    return () => clearTimeout(timer)
  }, [asked])

  if (!got) return <div className="h-96" aria-busy="true" />
  const [a, b] = got.measured
  return (
    <div className={cn('flex flex-col gap-5 transition-opacity', isBusy && 'opacity-60')} aria-busy={isBusy}>
      <Table className="table-fixed">
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <TableHead className="w-32 pl-0">
              {zombieName(target)} <span className="font-mono">{far}</span> 米
            </TableHead>
            <TableHead>
              <Key isThis /> 当前
            </TableHead>
            <TableHead className="truncate pr-0">
              <Key /> {name}
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {ROWS.map(({ name: row, unit, of, n }) => {
            const both = [of(a), of(b)]
            const most = Math.max(...both.map((v) => v ?? 0)) || 1
            return (
              <TableRow key={row} className="hover:bg-transparent">
                <TableCell className="pl-0 text-muted-foreground">{row}</TableCell>
                {both.map((v, i) => (
                  <TableCell key={i} className={cn('py-1.5', i && 'pr-0')}>
                    <span className="font-mono">{told(v, n)}</span>
                    {v !== null && unit && <span className="text-muted-foreground"> {unit}</span>}
                    <div className="mt-1 h-1 w-full">
                      <div className={cn('h-full rounded-r-full', i ? 'bg-muted-foreground' : 'bg-chosen')} style={{ width: `${((v ?? 0) / most) * 100}%` }} />
                    </div>
                  </TableCell>
                ))}
              </TableRow>
            )
          })}
        </TableBody>
      </Table>
      <Curve fars={got.fars} curves={got.curves} {...{ far, name }} />
    </div>
  )
}

/** The mark of the one or the other, as its line is drawn. */
const Key = ({ isThis = false }: { isThis?: boolean }) => (
  <svg viewBox="0 0 14 4" className="mr-1 inline-block h-1 w-3.5 align-middle" aria-hidden="true">
    <line x1={1} x2={13} y1={2} y2={2} strokeWidth={2} strokeLinecap="round" strokeDasharray={isThis ? undefined : '3 3.5'} className={isThis ? 'stroke-chosen' : 'stroke-muted-foreground'} />
  </svg>
)

/** What a shot does on the whole at each distance, those that miss counted too. */
function Curve({ fars, curves, far, name }: { fars: readonly number[]; curves: Answer['curves']; far: number; name: string }) {
  const config = { these: { label: '当前', color: 'var(--chosen)' }, those: { label: name, color: 'var(--muted-foreground)' } } satisfies ChartConfig
  const most = Math.ceil(fars.at(-1)!)
  return (
    <figure>
      <figcaption className="mb-2 text-sm">各距离每发平均伤害</figcaption>
      <ChartContainer config={config} className="aspect-auto h-44 w-full">
        <LineChart data={fars.map((m, i) => ({ m, these: Math.round(curves[0][i]), those: Math.round(curves[1][i]) }))} accessibilityLayer margin={{ left: 0, right: 8, top: 4 }}>
          <CartesianGrid vertical={false} />
          <XAxis dataKey="m" type="number" domain={[0, most]} tickLine={false} axisLine={false} tickMargin={8} tickFormatter={(m: number) => `${Math.round(m)} 米`} />
          <YAxis width={36} tickLine={false} axisLine={false} allowDecimals={false} />
          <ChartTooltip content={<ChartTooltipContent labelFormatter={(_, items) => `${Math.round(items[0].payload.m)} 米`} />} />
          {far <= most && <ReferenceLine x={far} stroke="var(--border)" />}
          <Line dataKey="those" type="linear" stroke="var(--color-those)" strokeWidth={2} strokeDasharray="5 5" dot={false} isAnimationActive={false} />
          <Line dataKey="these" type="linear" stroke="var(--color-these)" strokeWidth={2} dot={false} isAnimationActive={false} />
        </LineChart>
      </ChartContainer>
    </figure>
  )
}
