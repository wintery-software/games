import { useDeferredValue, useId, useMemo, useState } from 'react'
import { Dices } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Field, FieldLabel } from '@/components/ui/field'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { SelectGroups } from '@/components/SelectGroups'
import { Slider } from '@/components/ui/slider'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Part } from '@/components/WeatAdminParts'
import { Bar, CurveChart } from '@/components/WeatAdminFunctionChart'
import { QUALITY_TEXT } from '@/components/weatQuality'
import { chanceFrom } from '@/weat/forgeTry'
import type { Draw, Fact, Given, Input, Trial } from '@/weat/functions/kinds'
import { givenOf, textOf } from '@/weat/functions/kinds'
import { type NumberEdits, withNumbers } from '@/weat/numbers'

// A function of the game tried out on its page (WeatAdminFunctions.tsx): with what is given, what comes of it with the
// numbers as they are now and as in the draft; and what comes by chance, over and over. Nothing of the world is touched.

const TIMES = [100, 1000, 3000, 10_000]
const NUMBER = 'text-right tabular-nums'
const newSeed = () => crypto.getRandomValues(new Uint32Array(1))[0]
const factText = (f: Fact) => (f.value === null ? (f.none ?? '无') : typeof f.value === 'string' ? f.value : textOf(f, f.value))

function InputRow({ input, value, onValue }: { input: Input; value: number; onValue: (v: number) => void }) {
  const id = useId()
  if ('options' in input)
    return (
      <Field className="gap-1.5">
        <FieldLabel htmlFor={id}>{input.name}</FieldLabel>
        <Select items={input.options.map((o) => ({ value: o.value, label: o.name }))} value={value} onValueChange={(v) => v !== null && onValue(v)}>
          <SelectTrigger id={id} className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent className="shadcn">
            <SelectGroups groups={[...Map.groupBy(input.options, (o) => o.group)].map(([name, all]) => ({ name, items: all.map((o) => ({ value: o.value, label: o.name })) }))} />
          </SelectContent>
        </Select>
      </Field>
    )
  return (
    <div className="flex flex-col gap-3">
      <div className="flex justify-between gap-3 text-sm">
        <span className="font-medium">{input.name}</span>
        <span className="tabular-nums">{textOf(input, value)}</span>
      </div>
      <Slider aria-label={input.name} min={input.from} max={input.to} step={input.step} value={[value]} onValueChange={(v) => onValue(+(v as number[])[0].toFixed(4))} />
    </div>
  )
}

export function FunctionTry({ trial, kept, draft }: { trial: Trial; kept: NumberEdits; draft: NumberEdits }) {
  const [set, setSet] = useState<Given>({})
  const given = useMemo(() => givenOf(trial, set), [trial, set])
  const curve = useMemo(() => trial.curve?.(given), [trial, given])
  // (With another thing picked, what first goes by it is that thing's own.)
  const give = (input: Input, v: number) => {
    const isKept = ({ key, first }: Input) => key in set && !('options' in input && typeof first === 'function')
    setSet({ ...Object.fromEntries(trial.inputs.filter(isKept).map(({ key }) => [key, set[key]])), [input.key]: v })
  }
  const [was, now] = useMemo(() => [kept, draft].map((numbers) => withNumbers(numbers, () => trial.facts?.(given) ?? [])), [trial, given, kept, draft])
  const hasChanged = now.some((f, i) => factText(f) !== (was[i] && factText(was[i])))
  return (
    <>
      {(trial.inputs.length > 0 || now.length > 0 || curve) && (
        <Part name="模拟">
          {trial.inputs.length > 0 && (
            <div className="grid gap-x-6 gap-y-4 sm:grid-cols-2">
              {trial.inputs.map((input) => (
                <InputRow key={input.key} input={input} value={given[input.key]} onValue={(v) => give(input, v)} />
              ))}
            </div>
          )}
          {now.length > 0 && (
            <Table>
              {hasChanged && (
                <TableHeader>
                  <TableRow>
                    <TableHead />
                    <TableHead className={NUMBER}>当前</TableHead>
                    <TableHead className={`${NUMBER} pr-0`}>调整后</TableHead>
                  </TableRow>
                </TableHeader>
              )}
              <TableBody>
                {now.map((f, i) => (
                  <TableRow key={f.name}>
                    <TableCell className="pl-0 whitespace-normal text-muted-foreground">{f.name}</TableCell>
                    {hasChanged && <TableCell className={NUMBER}>{was[i] && factText(was[i])}</TableCell>}
                    <TableCell className={`${NUMBER} pr-0 font-medium`}>{factText(f)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
          {curve && <CurveChart {...{ curve, kept, draft }} />}
        </Part>
      )}
      {trial.draw && <DrawTry draw={trial.draw} {...{ given, kept, draft }} />}
    </>
  )
}

/** How often each came, `times` over; the same chance each time from the same seed, so that only the numbers tell two apart. */
function drawn(draw: Draw, given: Given, times: number, seed: number) {
  const came = new Map<string, number>()
  const rnd = chanceFrom(seed)
  for (let i = 0; i < times; i++) for (const name of draw.of(given, rnd)) came.set(name, (came.get(name) ?? 0) + 1)
  return came
}
const isNumbered = (name: string) => /^\d/.test(name)

function DrawTry({ draw, given, kept, draft }: { draw: Draw; given: Given; kept: NumberEdits; draft: NumberEdits }) {
  const [times, setTimes] = useState(draw.times)
  const [seed, setSeed] = useState(newSeed)
  // (Thousands of throws: as a slider goes on, those of its last place are enough.)
  const asked = useDeferredValue(useMemo(() => ({ given, kept, draft, times, seed }), [given, kept, draft, times, seed]))
  const { rows, hasChanged, total } = useMemo(() => {
    const [was, now] = [asked.kept, asked.draft].map((numbers) => withNumbers(numbers, () => drawn(draw, asked.given, asked.times, asked.seed)))
    const among = withNumbers(asked.draft, () => draw.among?.(asked.given) ?? [])
    const others = [...new Set([...now.keys(), ...was.keys()])].filter((name) => !among.includes(name))
    others.sort((a, b) => (isNumbered(a) && isNumbered(b) ? parseFloat(a) - parseFloat(b) : (now.get(b) ?? 0) - (now.get(a) ?? 0)))
    const rows = [...among, ...others].map((name) => ({ name, was: was.get(name) ?? 0, now: now.get(name) ?? 0 }))
    const sum = (of: 'was' | 'now') => rows.reduce((n, r) => n + r[of], 0) || 1
    return { rows, hasChanged: rows.some((r) => r.was !== r.now), total: { was: sum('was'), now: sum('now') } }
  }, [draw, asked])
  const most = Math.max(...rows.map((r) => Math.max(r.was / total.was, r.now / total.now)))
  const cell = (n: number, all: number) => (
    <>
      {n.toLocaleString('zh-CN')} <span className="ml-1 inline-block w-14 text-xs font-normal text-muted-foreground">{textOf({ isShare: true }, +(n / all).toFixed(3))}</span>
    </>
  )
  return (
    <Part
      name={draw.name}
      action={
        <Button type="button" variant="outline" size="sm" onClick={() => setSeed(newSeed())}>
          <Dices data-icon="inline-start" />
          重新抽样
        </Button>
      }
    >
      <div className="flex items-center gap-2 text-sm">
        <span className="text-muted-foreground">{draw.each}</span>
        <Select items={TIMES.map((n) => ({ value: n, label: `${n.toLocaleString('zh-CN')} 次` }))} value={times} onValueChange={(n) => n !== null && setTimes(n)}>
          <SelectTrigger aria-label="次数" size="sm">
            <SelectValue />
          </SelectTrigger>
          <SelectContent className="shadcn">
            {TIMES.map((n) => (
              <SelectItem key={n} value={n}>
                {n.toLocaleString('zh-CN')} 次
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <Table>
        {hasChanged && (
          <TableHeader>
            <TableRow>
              <TableHead />
              <TableHead className={NUMBER}>当前</TableHead>
              <TableHead className={NUMBER}>调整后</TableHead>
              <TableHead />
            </TableRow>
          </TableHeader>
        )}
        <TableBody>
          {rows.map((r) => {
            const q = draw.qualityOf?.(r.name)
            return (
              <TableRow key={r.name}>
                <TableCell className={`pl-0 ${q === undefined ? '' : QUALITY_TEXT[q]}`}>{r.name}</TableCell>
                {hasChanged && <TableCell className={NUMBER}>{cell(r.was, total.was)}</TableCell>}
                <TableCell className={`${NUMBER} font-medium`}>{cell(r.now, total.now)}</TableCell>
                <TableCell className="w-1/3 pr-0 max-sm:hidden">
                  <Bar was={r.was / total.was} now={r.now / total.now} most={most} />
                </TableCell>
              </TableRow>
            )
          })}
        </TableBody>
      </Table>
    </Part>
  )
}
