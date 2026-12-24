import { useEffect, useRef, useState } from 'react'
import { cn } from 'cn'

import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { GUN_DEFAULTS } from '@/weat/gunEdits'
import type { Measured, Of } from '@/weat/preview/measure'
import type { Answer, Ask } from '@/weat/preview/measureWorker'
import { gearName, zombieName } from '@/weat/say'
import type { ZombieKind } from '@/weat/zombies'

/** Asked for so long after the last change (ms). */
const REST_MS = 200
/** At so many distances is it told what a shot does. */
const POINTS = 13

const told = (v: number | null, n = 1) => (v === null ? '无法击杀' : v.toLocaleString('zh-CN', { maximumFractionDigits: n }))
/** What is compared: how it is told, and whether more of it is better. */
const ROWS: readonly { name: string; unit: string; of: (m: Measured) => number | null; n: number }[] = [
  { name: '命中率', unit: '%', of: (m) => m.hitShare * 100, n: 0 },
  { name: '命中一次的伤害', unit: '', of: (m) => m.damage, n: 0 },
  { name: '每秒伤害', unit: '', of: (m) => m.perS, n: 0 },
  { name: '击杀所需发数', unit: '发', of: (m) => m.rounds, n: 1 },
  { name: '击杀用时', unit: '秒', of: (m) => m.killS, n: 1 },
]

const rangeOf = ({ gun, edits }: Of) => edits[gun]?.range ?? GUN_DEFAULTS[gun].range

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
  const asked = JSON.stringify({ these: [these.gun, these.edits[these.gun]], those: [those.gun, those.edits[those.gun]], target, far })
  useEffect(() => {
    setIsBusy(true)
    const timer = setTimeout(() => {
      const w = (worker.current ??= new Worker(new URL('../weat/preview/measureWorker.ts', import.meta.url), { type: 'module' }))
      const most = Math.max(rangeOf(these), rangeOf(those)) * 1.05
      const fars = Array.from({ length: POINTS }, (_, i) => 1 + ((most - 1) * i) / (POINTS - 1))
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
                      <div className={cn('h-full rounded-r-full', i ? 'bg-muted-foreground' : 'bg-highlight')} style={{ width: `${((v ?? 0) / most) * 100}%` }} />
                    </div>
                  </TableCell>
                ))}
              </TableRow>
            )
          })}
        </TableBody>
      </Table>
      <Curve fars={got.fars} curves={got.curves} far={far} names={['当前', name]} label={`${gearName(these.gun)}各距离每发平均伤害`} />
    </div>
  )
}

/** The mark of the one or the other, as its line is drawn. */
const Key = ({ isThis = false }: { isThis?: boolean }) => (
  <svg viewBox="0 0 14 4" className="mr-1 inline-block h-1 w-3.5 align-middle" aria-hidden="true">
    <line x1={1} x2={13} y1={2} y2={2} strokeWidth={2} strokeLinecap="round" strokeDasharray={isThis ? undefined : '3 3.5'} className={isThis ? 'stroke-highlight' : 'stroke-muted-foreground'} />
  </svg>
)

const [H, LEFT, RIGHT, TOP, FOOT] = [150, 34, 8, 8, 20]
/** A round number no less than this. */
const roundUp = (v: number) => {
  const ten = 10 ** Math.floor(Math.log10(v))
  return ([1, 2, 3, 4, 5, 6, 8, 10].find((k) => k * ten >= v) ?? 10) * ten
}

/** What a shot does on the whole at each distance, those that miss counted too. */
function Curve({ fars, curves, far, names, label }: { fars: readonly number[]; curves: Answer['curves']; far: number; names: readonly [string, string]; label: string }) {
  const box = useRef<HTMLDivElement>(null)
  const [w, setW] = useState(320)
  const [at, setAt] = useState<number | null>(null)
  useEffect(() => {
    const ro = new ResizeObserver(([{ contentRect }]) => setW(contentRect.width))
    ro.observe(box.current!)
    return () => ro.disconnect()
  }, [])
  const mostFar = fars.at(-1)!
  const top = roundUp(Math.max(1, ...curves.flat()))
  const x = (m: number) => LEFT + (m / mostFar) * (w - LEFT - RIGHT)
  const y = (v: number) => TOP + (1 - v / top) * (H - TOP - FOOT)
  const step = roundUp(mostFar / 6)
  const ticks = Array.from({ length: Math.floor(mostFar / step) + 1 }, (_, i) => i * step)
  const line = (curve: readonly number[]) => curve.map((v, i) => `${i ? 'L' : 'M'}${x(fars[i]).toFixed(1)} ${y(v).toFixed(1)}`).join('')
  return (
    <figure>
      <figcaption className="mb-1 text-sm">各距离每发平均伤害</figcaption>
      <div
        ref={box}
        className="relative"
        onPointerMove={(e) => {
          const m = ((e.clientX - e.currentTarget.getBoundingClientRect().left - LEFT) / (w - LEFT - RIGHT)) * mostFar
          setAt(fars.reduce((best, f, i) => (Math.abs(f - m) < Math.abs(fars[best] - m) ? i : best), 0))
        }}
        onPointerLeave={() => setAt(null)}
      >
        <svg width={w} height={H} role="img" aria-label={label} className="block">
          {[0, top / 2, top].map((v) => (
            <g key={v}>
              <line x1={LEFT} x2={w - RIGHT} y1={y(v)} y2={y(v)} className="stroke-border" />
              <text x={LEFT - 6} y={y(v)} dy="0.32em" textAnchor="end" className="fill-muted-foreground font-mono text-[11px]">
                {v}
              </text>
            </g>
          ))}
          {ticks.map((m) => (
            <text key={m} x={x(m)} y={H - 5} textAnchor="middle" className="fill-muted-foreground font-mono text-[11px]">
              {m}
            </text>
          ))}
          <line x1={x(far)} x2={x(far)} y1={TOP} y2={H - FOOT} className={cn('stroke-foreground/30', far > mostFar && 'hidden')} />
          <path d={line(curves[1])} fill="none" strokeWidth={2} strokeLinecap="round" strokeDasharray="5 5" className="stroke-muted-foreground" />
          <path d={line(curves[0])} fill="none" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="stroke-highlight" />
          {at !== null && (
            <>
              <line x1={x(fars[at])} x2={x(fars[at])} y1={TOP} y2={H - FOOT} className="stroke-foreground/50" />
              {[1, 0].map((i) => (
                <circle key={i} cx={x(fars[at])} cy={y(curves[i][at])} r={4} strokeWidth={2} className={cn('stroke-background', i ? 'fill-muted-foreground' : 'fill-highlight')} />
              ))}
            </>
          )}
        </svg>
        {at !== null && (
          <dl className="pointer-events-none absolute top-0 rounded-lg border bg-popover px-2.5 py-1.5 text-xs text-popover-foreground" style={x(fars[at]) > w / 2 ? { right: w - x(fars[at]) + 10 } : { left: x(fars[at]) + 10 }}>
            <div className="text-muted-foreground">
              <span className="font-mono">{Math.round(fars[at])}</span> 米
            </div>
            {names.map((name, i) => (
              <div key={i} className="flex items-center gap-2">
                <dt>
                  <Key isThis={!i} /> {name}
                </dt>
                <dd className="ml-auto font-mono">{told(curves[i][at], 0)}</dd>
              </div>
            ))}
          </dl>
        )}
      </div>
    </figure>
  )
}
