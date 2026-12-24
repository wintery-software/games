import { useState } from 'react'

import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Field, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Separator } from '@/components/ui/separator'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { QUALITY_TEXT } from '@/components/weatQuality'
import { POINTS_MAX } from '@/weat/attributes'
import { AFFIX_COST, BENCH_MOST, chanceOf, type Odds } from '@/weat/forge'
import { type Tried, TRIES_MOST, tryForge } from '@/weat/forgeTry'
import { percentText } from '@/weat/luckPolicy'
import { QUALITIES, type Quality } from '@/weat/quality'
import { qualityWord } from '@/weat/say'

// What a luck does at the workbench (weat/forge.ts): how often each affix of a weapon succeeds with it, beside no luck
// at all; and that tried so many times over (weat/forgeTry.ts), in this page alone.

const share = (v: number) => `${(v * 100).toFixed(1)}%`
const whole = (v: number) => `${Math.round(v * 100)}%`
const count = (n: number) => n.toLocaleString('zh-CN')
/** One bar of two on the same scale: with no luck, and with this one. */
const Bar = ({ at, isNow }: { at: number; isNow?: boolean }) => <div className={`h-2 min-w-px rounded-r-sm ${isNow ? 'bg-highlight' : 'bg-muted-foreground/50'}`} style={{ width: `${at * 100}%` }} />
const Bars = ({ was, now }: { was: number; now: number }) => (
  <div aria-hidden="true" className="flex w-full min-w-16 flex-col gap-0.5">
    <Bar at={was} />
    <Bar at={now} isNow />
  </div>
)
const NUMBER = 'text-right tabular-nums'

function Pick<T extends number>({ label, all, value, name, onValue }: { label: string; all: readonly T[]; value: T; name: (v: T) => string; onValue: (v: T) => void }) {
  return (
    <Field className="gap-1.5">
      <FieldLabel>{label}</FieldLabel>
      <Select items={all.map((v) => ({ value: v, label: name(v) }))} value={value} onValueChange={(v) => v !== null && onValue(v)}>
        <SelectTrigger aria-label={label} className="w-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent className="shadcn">
          {all.map((v) => (
            <SelectItem key={v} value={v}>
              {name(v)}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </Field>
  )
}

/** `luck`: a share, kept or not kept yet. */
export function LuckTry({ luck }: { luck: number }) {
  const [parts, setParts] = useState<Quality>(0)
  const [bench, setBench] = useState(1)
  const [craft, setCraft] = useState(0)
  const [nth, setNth] = useState(0)
  const [text, setText] = useState('1000')
  const [tried, setTried] = useState<{ was: Tried; now: Tried; of: string } | null>(null)
  const odds: Odds = { parts, bench, points: { craft }, luck }
  const none: Odds = { ...odds, luck: 0 }
  const n = /^\d+$/.test(text.trim()) ? Number(text) : 0
  const isRight = n >= 1 && n <= TRIES_MOST
  const of = JSON.stringify([odds, nth])
  const luckText = `运气 ${percentText(luck * 100)}`
  const go = () => {
    const seed = crypto.getRandomValues(new Uint32Array(1))[0]
    setTried({ was: tryForge(nth, none, n, seed), now: tryForge(nth, odds, n, seed), of })
  }
  // (What was tried with something else is no answer any more.)
  const shown = tried?.of === of ? tried : null
  const nthName = (i: number) => `第 ${i + 1} 条词条`
  const head = (
    <TableHeader>
      <TableRow>
        <TableHead />
        <TableHead className={NUMBER}>
          <span className="inline-flex items-center gap-1.5">
            <i className="size-2 rounded-xs bg-muted-foreground/50" />
            无运气
          </span>
        </TableHead>
        <TableHead className={NUMBER}>
          <span className="inline-flex items-center gap-1.5">
            <i className="size-2 rounded-xs bg-highlight" />
            {luckText}
          </span>
        </TableHead>
        <TableHead className="w-1/3" />
      </TableRow>
    </TableHeader>
  )
  return (
    <Card>
      <CardHeader>
        <CardTitle>强化成功率</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-5">
        <div className="grid grid-cols-3 gap-3">
          <Pick label="零件品质" all={QUALITIES} value={parts} name={(q) => qualityWord('material', q)} onValue={setParts} />
          <Pick label="工作台等级" all={Array.from({ length: BENCH_MOST }, (_, i) => i + 1)} value={bench} name={String} onValue={setBench} />
          <Pick label="技巧" all={Array.from({ length: POINTS_MAX + 1 }, (_, i) => i)} value={craft} name={String} onValue={setCraft} />
        </div>
        <Table>
          {head}
          <TableBody>
            {AFFIX_COST.map((_, i) => {
              const [was, now] = [chanceOf(i, none), chanceOf(i, odds)]
              return (
                <TableRow key={i}>
                  <TableCell className="pl-0">{nthName(i)}</TableCell>
                  <TableCell className={NUMBER}>{whole(was)}</TableCell>
                  <TableCell className={`${NUMBER} font-medium`}>{whole(now)}</TableCell>
                  <TableCell className="pr-0">
                    <Bars {...{ was, now }} />
                  </TableCell>
                </TableRow>
              )
            })}
          </TableBody>
        </Table>
      </CardContent>
      <Separator />
      <CardHeader>
        <CardTitle>模拟强化</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-5">
        <form
          noValidate
          className="grid grid-cols-[1fr_1fr_auto] items-end gap-3"
          onSubmit={(e) => {
            e.preventDefault()
            if (isRight) go()
          }}
        >
          <Pick label="词条" all={AFFIX_COST.map((_, i) => i)} value={nth} name={nthName} onValue={setNth} />
          <Field data-invalid={!isRight} className="gap-1.5">
            <FieldLabel htmlFor="luck-tries">次数</FieldLabel>
            <Input id="luck-tries" inputMode="numeric" autoComplete="off" className="tabular-nums" aria-invalid={!isRight} value={text} onChange={(e) => setText(e.target.value)} />
          </Field>
          <Button type="submit" disabled={!isRight}>
            模拟
          </Button>
          {!isRight && <p role="alert" className="col-span-3 text-sm text-destructive">请输入 1 至 {count(TRIES_MOST)} 之间的整数</p>}
        </form>
        {shown && (
          <Table>
            {head}
            <TableBody>
              <Row name="成功" was={shown.was.n - shown.was.failed} now={shown.now.n - shown.now.failed} n={shown.now.n} />
              {QUALITIES.map((q) => (
                <Row key={q} name={qualityWord('material', q)} color={QUALITY_TEXT[q]} was={shown.was.came[q]} now={shown.now.came[q]} n={shown.now.n} isIn />
              ))}
              <Row name="失败" was={shown.was.failed} now={shown.now.failed} n={shown.now.n} />
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  )
}

/** `isIn`: a part of the row over it. */
const Row = ({ name, color, was, now, n, isIn }: { name: string; color?: string; was: number; now: number; n: number; isIn?: boolean }) => (
  <TableRow>
    <TableCell className={isIn ? `pl-4 ${color ?? ''}` : 'pl-0 font-medium'}>{name}</TableCell>
    {[was, now].map((v, i) => (
      <TableCell key={i} className={`${NUMBER} ${i ? 'font-medium' : ''}`}>
        {count(v)} <span className="block text-xs font-normal text-muted-foreground sm:ml-1 sm:inline-block sm:w-12">{share(v / n)}</span>
      </TableCell>
    ))}
    <TableCell className="pr-0">
      <Bars was={was / n} now={now / n} />
    </TableCell>
  </TableRow>
)
