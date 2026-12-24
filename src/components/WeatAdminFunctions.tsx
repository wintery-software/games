import { Fragment, type ReactNode, useEffect, useId, useMemo, useState } from 'react'
import { useForm } from '@tanstack/react-form'
import { ChevronRight, RotateCcw } from 'lucide-react'
import * as z from 'zod'

import { openPage, PageActions } from '@/components/AdminShell'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Field, FieldError, FieldLabel } from '@/components/ui/field'
import { InputGroup, InputGroupAddon, InputGroupInput, InputGroupText } from '@/components/ui/input-group'
import { Slider } from '@/components/ui/slider'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { BarsChart, CurveChart, Spark } from '@/components/WeatAdminFunctionChart'
import { type Edit, editOfAll, editOfValue } from '@/components/WeatAdminDraft'
import { FunctionTry } from '@/components/WeatAdminFunctionTry'
import { Changed, Part } from '@/components/WeatAdminParts'
import { type Kept, TroubleNote, useAskBeforeLeaving, useKeeping } from '@/components/WeatAdminSection'
import { functionOf, FUNCTIONS, GROUP_NAMES, KINDS_SHOWN } from '@/weat/functions'
import { type GameFunction, type Param, textOf, toldOf } from '@/weat/functions/kinds'
import { named } from '@/weat/say'
import { boundsOf, firstOf, mayBe, type NumberEdits, numberEditsOf, numberKeys, setNumbers } from '@/weat/numbers'

// The functions the game goes by, on Weat's admin page (WeatAdmin.tsx): each is written out, drawn, and tried, with the
// numbers it goes by now and with those of the draft, by calling the game's own (weat/functions/). Only its numbers may be
// set, each within its bounds (weat/numbers.ts); all that is set is kept at once (worker/weatFunctions.ts).

const NONE: NumberEdits = {}
const valueIn = (edits: NumberEdits, id: string, key: string) => edits[id]?.[key] ?? firstOf(id, key)
/** (By what is set, not by how it is written.) */
const isSame = (a: NumberEdits, b: NumberEdits, id: string) => numberKeys(id).every((key) => valueIn(a, id, key) === valueIn(b, id, key))
const isPreset = (edits: NumberEdits, id: string) => isSame(edits, NONE, id)
const editOf = (base: NumberEdits, draft: NumberEdits, id: string, key: string) => editOfValue(valueIn(draft, id, key), valueIn(base, id, key), firstOf(id, key))
const editOfFunction = (base: NumberEdits, draft: NumberEdits, id: string) => editOfAll(numberKeys(id).map((key) => editOf(base, draft, id, key)))
const withNumber = (edits: NumberEdits, id: string, key: string, v: number) => numberEditsOf({ ...edits, [id]: { ...edits[id], [key]: v } }, true)!

/** What is set on pages of its own. */
const ELSEWHERE = [
  { id: 'luck', name: '运气' },
  { id: 'guns', name: '武器' },
  { id: 'goods', name: '商品价格' },
  { id: 'price-rates', name: '物价系数' },
  { id: 'rates', name: '报酬与费用' },
  { id: 'market', name: '实际物价' },
]

export const FunctionName = ({ id }: { id: string }) => functionOf(id)?.name ?? '函数'

export function WeatAdminFunctions({ kept, onStale, at }: { kept: Kept<NumberEdits>; onStale: () => void; at: string | null }) {
  /** As it is kept, and in force. */
  const [base, setBase] = useState<NumberEdits>(kept.value ?? NONE)
  const [draft, setDraft] = useState(base)
  const [isBusy, setIsBusy] = useState(false)
  const { keep, trouble } = useKeeping('functions', kept.version)
  const isKept = FUNCTIONS.every((f) => isSame(base, draft, f.id))
  useAskBeforeLeaving({ isLeft: !isKept })
  const save = async () => {
    setIsBusy(true)
    if (await keep(draft)) setBase(draft), setNumbers(draft)
    setIsBusy(false)
  }
  const shown = functionOf(at)
  /** Which of them are listed: at first, those the one that is open is among. */
  const [listed, setListed] = useState(() => (KINDS_SHOWN.find((k) => shown && k.groups.includes(shown.group)) ?? KINDS_SHOWN[0]).id)
  return (
    <div className="@container flex flex-col gap-4 lg:gap-6">
      <PageActions>
        {!shown && (
          <Button variant="ghost" size="sm" disabled={isBusy || !FUNCTIONS.some((f) => !isPreset(draft, f.id))} onClick={() => setDraft(NONE)}>
            全部恢复默认
          </Button>
        )}
        {!isKept && (
          <>
            <Button variant="outline" size="sm" disabled={isBusy} onClick={() => setDraft(base)}>
              撤销
            </Button>
            <Button size="sm" disabled={isBusy} onClick={() => void save()}>
              保存
            </Button>
          </>
        )}
      </PageActions>
      <TroubleNote {...{ trouble, onStale }} />
      {shown ? <OneFunction key={shown.id} f={shown} {...{ base, draft }} onNumber={(key, v) => setDraft((d) => withNumber(d, shown.id, key, v))} onReset={() => setDraft((d) => Object.fromEntries(Object.entries(d).filter(([id]) => id !== shown.id)))} /> : <AllFunctions {...{ base, draft }} {...{ listed, setListed }} />}
    </div>
  )
}

const Pages = ({ pages }: { pages: NonNullable<GameFunction['pages']> }) => (
  <div className="flex flex-wrap gap-2">
    {pages.map(({ id, name }) => (
      <Button key={id} variant="outline" size="sm" onClick={() => openPage(id)}>
        {name}
        <ChevronRight data-icon="inline-end" />
      </Button>
    ))}
  </div>
)

function AllFunctions({ base, draft, listed, setListed }: { base: NumberEdits; draft: NumberEdits; listed: string; setListed: (id: string) => void }) {
  const editIn = (groups: readonly GameFunction['group'][]) => editOfAll(FUNCTIONS.filter((f) => groups.includes(f.group)).map((f) => editOfFunction(base, draft, f.id)))
  const { groups } = KINDS_SHOWN.find((k) => k.id === listed)!
  return (
    <>
      <Tabs value={listed} onValueChange={(to) => setListed(to as string)}>
        <TabsList aria-label="分类">
          {KINDS_SHOWN.map((k) => (
            <TabsTrigger key={k.id} value={k.id} className="px-3">
              {k.name}
              <Changed edit={editIn(k.groups)} />
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>
      {groups.map((group) => (
        <section key={group} className="flex flex-col gap-3">
          <h2 className="font-medium">{GROUP_NAMES[group]}</h2>
          <div className="grid grid-cols-2 gap-3 @2xl:grid-cols-3 @4xl:grid-cols-4 @6xl:grid-cols-5">
            {named(FUNCTIONS.filter((f) => f.group === group), (f) => f.name).map((f) => (
              <button key={f.id} type="button" className="rounded-2xl text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50" onClick={() => openPage(`functions/${f.id}`)}>
                <Card size="sm" className="h-full transition-colors hover:bg-accent">
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2 text-sm">
                      <span className="truncate">{f.name}</span>
                      <Changed edit={editOfFunction(base, draft, f.id)} />
                    </CardTitle>
                  </CardHeader>
                  {(f.curves ?? f.bars) && (
                    <CardContent className="mt-auto">
                      <Spark curve={f.curves?.[0]} bars={f.bars?.[0]} numbers={draft} />
                    </CardContent>
                  )}
                </Card>
              </button>
            ))}
          </div>
        </section>
      ))}
      {listed === KINDS_SHOWN[0].id && (
        <section className="flex flex-col gap-3">
          <h2 className="font-medium">其他设置页面</h2>
          <Pages pages={ELSEWHERE} />
        </section>
      )}
    </>
  )
}

/** A line of the formula: what varies by its name, and its numbers in their places. */
function Formula({ line, params, valueOf, editOf }: { line: string; params: Readonly<Record<string, Param>>; valueOf: (key: string) => number; editOf: (key: string) => Edit }) {
  return (
    <p className="leading-8 wrap-anywhere">
      {line.split(/(\[[^\]]+\]|\{\w+\})/).map((part, i) => {
        if (i % 2 === 0) return <Fragment key={i}>{part}</Fragment>
        const key = part.slice(1, -1)
        if (part[0] === '[')
          return (
            <Badge key={i} variant="outline" className="h-6 align-middle text-sm font-normal">
              {key}
            </Badge>
          )
        return (
          <Badge key={i} variant="secondary" title={params[key].name} className="h-6 align-middle text-sm tabular-nums">
            <Changed edit={editOf(key)} />
            {textOf(params[key], valueOf(key))}
          </Badge>
        )
      })}
    </p>
  )
}

function OneFunction({ f, base, draft, onNumber, onReset }: { f: GameFunction; base: NumberEdits; draft: NumberEdits; onNumber: (key: string, v: number) => void; onReset: () => void }) {
  const [first, ...others]: { name: string; view: ReactNode }[] = [
    ...(f.curves ?? []).map((curve) => ({ name: curve.name, view: <CurveChart {...{ curve, draft }} kept={base} className="landscape-phone:h-40 max-sm:h-44" /> })),
    ...(f.bars ?? []).map((bars) => ({ name: bars.name, view: <BarsChart {...{ bars, draft }} kept={base} /> })),
  ]
  // (On a phone held upright the first chart stays over the numbers as they are changed; the bars, as long as they are, do not.)
  const isStaying = !!f.curves?.length
  return (
    <>
      <Card>
        <CardContent className="flex flex-col gap-1">
          {f.formula.map((line) => (
            <Formula key={line} {...{ line }} params={{ ...f.params, ...f.others }} valueOf={(key) => f.others?.[key]?.now() ?? valueIn(draft, f.id, key)} editOf={(key) => (key in f.params ? editOf(base, draft, f.id, key) : null)} />
          ))}
        </CardContent>
        {f.terms && (
          <CardContent className="border-t pt-4">
            <dl className="grid gap-x-6 gap-y-3 text-sm @2xl:grid-cols-2 @5xl:grid-cols-3">
              {f.terms.map(({ name, text }) => (
                <div key={name}>
                  <dt>
                    <Badge variant="outline" className="h-6 text-sm font-normal">
                      {name}
                    </Badge>
                  </dt>
                  <dd className="mt-1.5 text-muted-foreground">{text}</dd>
                </div>
              ))}
            </dl>
          </CardContent>
        )}
        {f.pages && (
          <CardContent>
            <Pages pages={f.pages} />
          </CardContent>
        )}
      </Card>
      <div className="flex flex-col gap-4 lg:gap-6 @4xl:grid @4xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] @4xl:items-start">
        <div className="contents @4xl:flex @4xl:min-w-0 @4xl:flex-col @4xl:gap-6">
          {first && (
            <Part name={first.name} className={isStaying ? '@max-4xl:sticky @max-4xl:top-0 @max-4xl:z-10 landscape-phone:static' : undefined}>
              {first.view}
            </Part>
          )}
          {others.map(({ name, view }) => (
            <Part key={name} name={name} className="@max-4xl:order-1">
              {view}
            </Part>
          ))}
          {f.trial && (
            <div className="flex min-w-0 flex-col gap-4 lg:gap-6 @max-4xl:order-1">
              <FunctionTry trial={f.trial} kept={base} draft={draft} />
            </div>
          )}
        </div>
        {numberKeys(f.id).length > 0 && (
          <Part
            name="参数"
            action={
              <Button variant="ghost" size="sm" disabled={isPreset(draft, f.id)} onClick={onReset}>
                恢复默认
              </Button>
            }
          >
            <div className="flex flex-col gap-6">
              {numberKeys(f.id).map((key) => (
                <NumberRow key={key} id={f.id} name={key} param={f.params[key]} value={valueIn(draft, f.id, key)} kept={valueIn(base, f.id, key)} onValue={(v) => onNumber(key, v)} />
              ))}
            </div>
          </Part>
        )}
      </div>
    </>
  )
}

const STEPS = [1, 2, 5, 10]
/** What the slider of a number goes over: all it may be, or, where that is far more than it is, about what it is; round, and with all there is in it. */
function spanOf(id: string, key: string, holds: number) {
  const { min, max, isWhole } = boundsOf(id, key)
  const first = firstOf(id, key)
  const size = Math.max(Math.abs(first), Math.abs(holds))
  const [low, high] = max - min <= size * 5 || !size ? [min, size || max - min <= 1 ? max : Math.min(max, min + (max - min) / 5)] : [Math.max(min, first < 0 ? -size * 3 : 0), Math.min(max, first < 0 ? 0 : size * 3)]
  const unit = 10 ** Math.floor(Math.log10((high - low) / 100))
  const step = Math.max(isWhole ? 1 : 0, STEPS.map((s) => s * unit).find((s) => (high - low) / s <= 100.001)!)
  return { from: low, to: Math.min(max, +(low + Math.ceil((high - low) / step - 1e-9) * step).toFixed(6)), step }
}
const typedText = (param: Param, v: number) => `${toldOf(param, v)}`
/** What is typed, as the number it stands for; what is told is told rounded: untouched, it stays all it is. */
function numberFrom(param: Param, text: string, value: number, first: number) {
  const typed = text.trim().replace('−', '-')
  if (typed === typedText(param, value)) return value
  if (typed === typedText(param, first)) return first
  if (!/^-?\d*\.?\d+$/.test(typed)) return NaN
  return param.isShare ? +(+typed / 100).toFixed(8) : +typed
}

function NumberRow({ id, name: key, param, value, kept, onValue }: { id: string; name: string; param: Param; value: number; kept: number; onValue: (v: number) => void }) {
  const input = useId()
  const first = firstOf(id, key)
  const { min, max, isWhole } = boundsOf(id, key)
  const { from, to, step } = useMemo(() => spanOf(id, key, kept), [id, key, kept])
  const schema = useMemo(
    () => z.object({ text: z.string().refine((text) => mayBe(id, key, numberFrom(param, text, value, first)), `请输入 ${textOf(param, min)} 至 ${textOf(param, max)} 之间的${isWhole ? '整数' : '数值'}`) }),
    [id, key, param, value, first, min, max, isWhole],
  )
  const form = useForm({ defaultValues: { text: typedText(param, value) }, validators: { onChange: schema } })
  // (Changed beside it, by the slider or taken back.)
  useEffect(() => {
    if (numberFrom(param, form.state.values.text, value, first) !== value) form.setFieldValue('text', typedText(param, value))
  }, [form, param, value, first])
  return (
    <form noValidate className="flex flex-col gap-3" onSubmit={(e) => e.preventDefault()}>
      <form.Field name="text">
        {(field) => {
          const isInvalid = !field.state.meta.isValid
          return (
            <Field data-invalid={isInvalid} className="gap-1.5">
              <div className="flex min-h-8 items-center gap-2">
                <FieldLabel htmlFor={input} className="min-w-0 flex-1">
                  {param.name}
                  <Changed edit={editOfValue(value, kept, first)} />
                </FieldLabel>
                {value !== first && (
                  <Button type="button" variant="ghost" size="sm" className="text-muted-foreground tabular-nums" aria-label={`${param.name}：恢复默认`} onClick={() => onValue(first)}>
                    <RotateCcw data-icon="inline-start" />
                    {textOf(param, first)}
                  </Button>
                )}
                <InputGroup className="w-32 shrink-0">
                  <InputGroupInput
                    id={input}
                    name={field.name}
                    inputMode={min < 0 ? 'text' : 'decimal'}
                    autoComplete="off"
                    className="text-right tabular-nums"
                    aria-invalid={isInvalid}
                    value={field.state.value}
                    onBlur={() => {
                      field.handleBlur()
                      // (What may not be is not kept: it is told as it is.)
                      if (isInvalid) field.handleChange(typedText(param, value))
                    }}
                    onChange={(e) => {
                      field.handleChange(e.target.value)
                      const typed = numberFrom(param, e.target.value, value, first)
                      if (mayBe(id, key, typed)) onValue(typed)
                    }}
                  />
                  {(param.unit || param.isShare) && (
                    <InputGroupAddon align="inline-end">
                      <InputGroupText>{param.isShare ? '%' : param.unit}</InputGroupText>
                    </InputGroupAddon>
                  )}
                </InputGroup>
              </div>
              {isInvalid && <FieldError errors={field.state.meta.errors} />}
            </Field>
          )
        }}
      </form.Field>
      <Slider aria-label={param.name} min={from} max={to} step={step} value={[Math.min(to, Math.max(from, value))]} onValueChange={(v) => onValue(Math.min(max, Math.max(min, +(v as number[])[0].toFixed(6))))} />
    </form>
  )
}
