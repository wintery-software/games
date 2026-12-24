import { type RefObject, useRef, useState } from 'react'
import { revalidateLogic, useForm } from '@tanstack/react-form'
import { X } from 'lucide-react'

import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Field, FieldError, FieldGroup, FieldLabel, FieldLegend, FieldSet } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { LuckChart, type LuckNews } from '@/components/WeatAdminLuckChart'
import { PercentRange, PercentSlider } from '@/components/WeatAdminPercent'
import { FESTIVAL_KEYS, FESTIVALS_THERE, type Festival, festivalOn } from '@/weat/festivals'
import { FUNCTION_NAMES } from '@/weat/formula'
import { isFormula, type Join, JOINS, luckBy, luckFormula, type LuckPolicy, type LuckRule, PERCENT_MOST, RANDOM_HOURS, type RuleKind, stampOf, VARIABLES, variablesNow } from '@/weat/luck'
import { dayText, FESTIVAL_NAMES, formulaErrorText, JOIN_NAMES, KIND_NAMES, percentText, RULE, RULE_NAME_MOST, VARIABLE_NAMES, WEATHER_NAMES, WHEN_NAMES } from '@/weat/luckPolicy'
import { type Clock, clockAt } from '@/weat/sun'
import { WEATHER_KEYS, type WeatherKind } from '@/weat/weather'

// One rule luck goes by, set in a dialog of the luck's section (WeatAdminLuck.tsx): when it holds and what it gives, by
// its kind, and beside it what luck comes to with it. Nothing is kept until the section is.

/** All a rule of any kind may be set to; of which a rule has what its kind does. */
type Draft = { name: string; join: Join; percent: number; festivals: Festival[]; days: number[]; weathers: WeatherKind[]; when: 'day' | 'night' | 'hours'; from: string; to: string; start: string; end: string; low: number; high: number; hours: number; text: string }

const DAY_MS = 24 * 3600_000
const draftOf = (rule: LuckRule | null): Draft => {
  const now = Date.now()
  const start = `${stampOf(clockAt(now)).slice(0, 13)}:00`
  const end = `${stampOf(clockAt(now + DAY_MS)).slice(0, 13)}:00`
  const plain: Draft = { name: '', join: 'add', percent: 10, festivals: [], days: [], weathers: [], when: 'hours', from: '18:00', to: '22:00', start, end, low: -10, high: 10, hours: 6, text: '' }
  if (!rule) return plain
  const { name, join } = rule
  return { ...plain, ...rule, ...(rule.kind === 'event' ? { from: plain.from, to: plain.to, start: rule.from, end: rule.to } : {}), name, join }
}
const ruleOf = (kind: RuleKind, d: Draft, was: Pick<LuckRule, 'id' | 'isOn'> & { seed: number }): LuckRule => {
  const common = { id: was.id, isOn: was.isOn, name: d.name.trim(), join: d.join }
  const { percent } = d
  switch (kind) {
    case 'fixed': return { ...common, kind, percent }
    case 'festival': return { ...common, kind, percent, festivals: d.festivals, days: d.days }
    case 'weather': return { ...common, kind, percent, weathers: d.weathers }
    case 'hours': return { ...common, kind, percent, when: d.when, from: d.from, to: d.to }
    case 'random': return { ...common, kind, low: d.low, high: d.high, hours: d.hours, seed: was.seed }
    case 'formula': return { ...common, kind, text: d.text }
    case 'event': return { ...common, kind, percent, from: d.start.slice(0, 16), to: d.end.slice(0, 16) }
  }
}
/** What is wrong, by the field it is under. */
const wrongIn = (rule: LuckRule) => {
  const fields: Partial<Record<keyof Draft, { message: string }>> = {}
  for (const { path, message } of RULE.safeParse(rule).error?.issues ?? []) {
    const at = String(path[0])
    fields[(rule.kind === 'event' ? ({ from: 'start', to: 'end' }[at] ?? at) : at) as keyof Draft] ??= { message }
  }
  return Object.keys(fields).length ? { fields } : undefined
}

/** `rule`: the one to change; null: a new one of that kind. `policy`: all there are, to show what comes of them with it. */
export function LuckRuleDialog({ kind, rule, policy, news, onDone, onClose }: { kind: RuleKind; rule: LuckRule | null; policy: LuckPolicy; news: LuckNews; onDone: (rule: LuckRule) => void; onClose: () => void }) {
  const [was] = useState(() => ({ id: rule?.id ?? crypto.randomUUID(), isOn: rule?.isOn ?? true, seed: rule?.kind === 'random' ? rule.seed : crypto.getRandomValues(new Uint32Array(1))[0] >>> 1 }))
  const [first] = useState(() => draftOf(rule))
  const formula = useRef<HTMLTextAreaElement>(null)
  /** The rules before this one: what they come to is what a formula finds as `luck`. */
  const at = policy.rules.findIndex((r) => r.id === was.id)
  const before = at < 0 ? policy.rules : policy.rules.slice(0, at)
  const form = useForm({
    defaultValues: first,
    validationLogic: revalidateLogic(),
    validators: { onDynamic: ({ value }) => wrongIn(ruleOf(kind, value, was)) },
    onSubmit: ({ value }) => onDone(ruleOf(kind, value, was)),
  })
  /** The rules with this one as it is typed, on; or as they are, while it is wrong. */
  const withIt = (d: Draft): LuckPolicy => {
    const now = { ...ruleOf(kind, d, was), isOn: true }
    if (wrongIn(now)) return policy
    return { ...policy, rules: rule ? policy.rules.map((r) => (r.id === rule.id ? now : r)) : [...policy.rules, now] }
  }
  return (
    <Dialog open onOpenChange={(isOpen) => !isOpen && onClose()}>
      <DialogContent className="shadcn flex max-h-[calc(100dvh-2rem)] flex-col sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{KIND_NAMES[kind]}</DialogTitle>
        </DialogHeader>
        <form
          noValidate
          className="flex min-h-0 flex-1 flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault()
            void form.handleSubmit()
          }}
        >
          <FieldGroup className="-mx-1 min-h-0 flex-1 gap-5 overflow-y-auto overscroll-contain px-1">
            {kind === 'festival' && (
              <form.Field name="festivals">
                {(field) => (
                  <Field>
                    <Festivals chosen={field.state.value} onChosen={field.handleChange} />
                    {!field.state.meta.isValid && <FieldError errors={field.state.meta.errors} />}
                  </Field>
                )}
              </form.Field>
            )}
            {kind === 'festival' && <form.Field name="days">{(field) => <Days days={field.state.value} onDays={field.handleChange} />}</form.Field>}
            {kind === 'weather' && (
              <form.Field name="weathers">
                {(field) => (
                  <Field>
                    <FieldLabel>天气</FieldLabel>
                    <ToggleGroup aria-label="天气" multiple variant="outline" value={field.state.value} onValueChange={(to) => field.handleChange(WEATHER_KEYS.filter((w) => to.includes(w)))} className="flex-wrap">
                      {WEATHER_KEYS.map((w) => (
                        <ToggleGroupItem key={w} value={w}>
                          {WEATHER_NAMES[w]}
                        </ToggleGroupItem>
                      ))}
                    </ToggleGroup>
                    {!field.state.meta.isValid && <FieldError errors={field.state.meta.errors} />}
                  </Field>
                )}
              </form.Field>
            )}
            {kind === 'hours' && (
              <form.Field name="when">
                {(field) => (
                  <Field>
                    <FieldLabel>时段</FieldLabel>
                    <ToggleGroup aria-label="时段" variant="outline" value={[field.state.value]} onValueChange={([to]) => to && field.handleChange(to as Draft['when'])}>
                      {Object.entries(WHEN_NAMES).map(([when, name]) => (
                        <ToggleGroupItem key={when} value={when}>
                          {name}
                        </ToggleGroupItem>
                      ))}
                    </ToggleGroup>
                  </Field>
                )}
              </form.Field>
            )}
            <form.Subscribe selector={(s) => s.values.when}>
              {(when) =>
                ((kind === 'hours' && when === 'hours') || kind === 'event') && (
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    {(kind === 'event' ? (['start', 'end'] as const) : (['from', 'to'] as const)).map((name, i) => (
                      <form.Field key={name} name={name}>
                        {(field) => (
                          <Field data-invalid={!field.state.meta.isValid}>
                            <FieldLabel htmlFor={`luck-${name}`}>{i ? '结束' : '开始'}</FieldLabel>
                            <Input id={`luck-${name}`} type={kind === 'event' ? 'datetime-local' : 'time'} step={600} aria-invalid={!field.state.meta.isValid} value={field.state.value} onBlur={field.handleBlur} onChange={(e) => field.handleChange(e.target.value)} />
                            {!field.state.meta.isValid && <FieldError errors={field.state.meta.errors} />}
                          </Field>
                        )}
                      </form.Field>
                    ))}
                  </div>
                )
              }
            </form.Subscribe>
            {kind === 'formula' && (
              <form.Field name="text">
                {(field) => <FormulaField ref={formula} text={field.state.value} errors={field.state.meta.isValid ? undefined : field.state.meta.errors} onText={field.handleChange} {...{ before, news }} />}
              </form.Field>
            )}
            {kind === 'random' && (
              <>
                <form.Subscribe selector={(s) => [s.values.low, s.values.high] as const}>
                  {([low, high]) => (
                    <Field>
                      <FieldLabel>范围</FieldLabel>
                      <PercentRange label="范围" {...{ low, high }} most={PERCENT_MOST} onValue={(a, b) => (form.setFieldValue('low', a), form.setFieldValue('high', b))} />
                    </Field>
                  )}
                </form.Subscribe>
                <form.Field name="hours">
                  {(field) => (
                    <Field>
                      <FieldLabel>变化间隔</FieldLabel>
                      <ToggleGroup aria-label="变化间隔" variant="outline" value={[`${field.state.value}`]} onValueChange={([to]) => to && field.handleChange(Number(to))} className="flex-wrap">
                        {RANDOM_HOURS.map((h) => (
                          <ToggleGroupItem key={h} value={`${h}`}>
                            {h} 小时
                          </ToggleGroupItem>
                        ))}
                      </ToggleGroup>
                    </Field>
                  )}
                </form.Field>
              </>
            )}
            {kind !== 'random' && kind !== 'formula' && (
              <form.Field name="percent">
                {(field) => (
                  <Field>
                    <FieldLabel>运气</FieldLabel>
                    <PercentSlider label="运气" value={field.state.value} most={PERCENT_MOST} onValue={field.handleChange} />
                  </Field>
                )}
              </form.Field>
            )}
            <div className="grid grid-cols-2 gap-4">
              <form.Field name="join">
                {(field) => (
                  <Field>
                    <FieldLabel htmlFor="luck-join">叠加方式</FieldLabel>
                    <Select items={JOIN_NAMES} value={field.state.value} onValueChange={(to) => to && field.handleChange(to)}>
                      <SelectTrigger id="luck-join" className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent className="shadcn">
                        {JOINS.map((j) => (
                          <SelectItem key={j} value={j}>
                            {JOIN_NAMES[j]}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </Field>
                )}
              </form.Field>
              <form.Field name="name">
                {(field) => (
                  <Field data-invalid={!field.state.meta.isValid}>
                    <FieldLabel htmlFor="luck-name">名称</FieldLabel>
                    <Input id="luck-name" autoComplete="off" maxLength={RULE_NAME_MOST} placeholder={KIND_NAMES[kind]} value={field.state.value} onBlur={field.handleBlur} onChange={(e) => field.handleChange(e.target.value)} />
                    {!field.state.meta.isValid && <FieldError errors={field.state.meta.errors} />}
                  </Field>
                )}
              </form.Field>
            </div>
            <form.Subscribe selector={(s) => s.values}>{(d) => <LuckChart policy={withIt(d)} news={news} manual={null} className="aspect-auto h-36 w-full" />}</form.Subscribe>
            {kind === 'formula' && <form.Subscribe selector={(s) => s.values.text}>{(text) => <FormulaWords input={formula} onText={(to) => form.setFieldValue('text', to)} {...{ text, before, news }} />}</form.Subscribe>}
          </FieldGroup>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              取消
            </Button>
            <Button type="submit">{rule ? '完成' : '添加'}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

/** When a festival is next, by the calendar there; null: not known. */
const nextDay = (f: Festival, { year, month, day }: Clock) => {
  const now = month * 100 + day
  const on = festivalOn(f, year)
  return on !== null && on >= now ? on : festivalOn(f, year + 1)
}

function Festivals({ chosen, onChosen }: { chosen: Festival[]; onChosen: (all: Festival[]) => void }) {
  const [today] = useState(() => clockAt(Date.now()))
  const there = new Set(FESTIVALS_THERE)
  return [
    { name: '美国节日', all: FESTIVAL_KEYS.filter((f) => there.has(f)) },
    { name: '中国节日', all: FESTIVAL_KEYS.filter((f) => !there.has(f)) },
  ].map(({ name, all }) => (
    <FieldSet key={name} className="gap-2">
      <FieldLegend variant="label">{name}</FieldLegend>
      <ToggleGroup aria-label={name} multiple variant="outline" value={chosen.filter((f) => all.includes(f))} onValueChange={(to) => onChosen(FESTIVAL_KEYS.filter((f) => (all.includes(f) ? to.includes(f) : chosen.includes(f))))} className="grid w-full grid-cols-1 sm:grid-cols-2">
        {all.map((f) => {
          const on = nextDay(f, today)
          return (
            <ToggleGroupItem key={f} value={f} className="justify-between gap-2">
              <span className="truncate">{FESTIVAL_NAMES[f]}</span>
              {on !== null && <span className="text-xs font-normal text-muted-foreground tabular-nums">{dayText(on)}</span>}
            </ToggleGroupItem>
          )
        })}
      </ToggleGroup>
    </FieldSet>
  ))
}

const numbers = (n: number) => Array.from({ length: n }, (_, i) => i + 1)
/** (Of a leap year.) */
const daysIn = (month: number) => new Date(Date.UTC(2028, month, 0)).getUTCDate()
function Days({ days, onDays }: { days: number[]; onDays: (all: number[]) => void }) {
  const [month, setMonth] = useState(1)
  const [day, setDay] = useState(1)
  const picked = month * 100 + Math.min(day, daysIn(month))
  return (
    <FieldSet className="gap-2">
      <FieldLegend variant="label">自定日期（每年）</FieldLegend>
      <div className="flex items-center gap-2">
        {([['月', month, setMonth, 12], ['日', picked % 100, setDay, daysIn(month)]] as const).map(([unit, value, set, most]) => (
          <Select key={unit} items={numbers(most).map((n) => ({ value: n, label: `${n} ${unit}` }))} value={value} onValueChange={(to) => to !== null && set(to)}>
            <SelectTrigger aria-label={unit} className="w-24">
              <SelectValue />
            </SelectTrigger>
            <SelectContent className="shadcn">
              {numbers(most).map((n) => (
                <SelectItem key={n} value={n}>
                  {n} {unit}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        ))}
        <Button type="button" variant="outline" disabled={days.includes(picked)} onClick={() => onDays([...days, picked].sort((a, b) => a - b))}>
          添加日期
        </Button>
      </div>
      {days.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {days.map((d) => (
            <Badge key={d} variant="secondary" render={<button type="button" aria-label={`移除 ${dayText(d)}`} onClick={() => onDays(days.filter((o) => o !== d))} />}>
              {dayText(d)}
              <X data-icon="inline-end" />
            </Badge>
          ))}
        </div>
      )}
    </FieldSet>
  )
}

const shown = (v: number) => `${Math.round(v * 100) / 100}`.replace('-', '−')
function FormulaField({ ref, text, errors, before, news, onText }: { ref: RefObject<HTMLTextAreaElement | null>; text: string; errors?: unknown[]; before: LuckRule[]; news: LuckNews; onText: (text: string) => void }) {
  const formula = text.trim() ? luckFormula(text) : null
  const now = formula && isFormula(formula) ? luckBy({ rules: [...before, { id: 'now', name: '', isOn: true, kind: 'formula', join: 'add', text }], low: -PERCENT_MOST, high: PERCENT_MOST }, news.facts, news.last).steps.at(-1)! : null
  return (
    <Field>
      <Textarea ref={ref} aria-label="公式" rows={2} spellCheck={false} autoCapitalize="off" autoCorrect="off" autoComplete="off" className="font-mono" placeholder="isWeekend ? 10 : 0" aria-invalid={!!errors || (!!formula && !now)} value={text} onChange={(e) => onText(e.target.value)} />
      <div role="status" className="min-h-5 text-sm">
        {now && !now.isOld && (
          <span className="text-muted-foreground">
            当前结果 <span className="font-medium text-foreground tabular-nums">{percentText(now.gave!)}</span>
          </span>
        )}
        {now?.isOld && <span className="text-destructive">当前无法得出数值</span>}
        {formula && !isFormula(formula) && <span className="text-destructive">{formulaErrorText(formula.error)}</span>}
        {!formula && !!errors && <span className="text-destructive">请输入公式</span>}
      </div>
    </Field>
  )
}
/** All a formula may be made of, with what each is now: pressed, it is put where the caret is. */
function FormulaWords({ input, text, before, news, onText }: { input: RefObject<HTMLTextAreaElement | null>; text: string; before: LuckRule[]; news: LuckNews; onText: (text: string) => void }) {
  const values = variablesNow(news.facts, luckBy({ rules: before, low: -PERCENT_MOST, high: PERCENT_MOST }, news.facts, news.last).sum)
  const put = (what: string, back = 0) => {
    const el = input.current!
    const [from, to] = [el.selectionStart, el.selectionEnd]
    onText(text.slice(0, from) + what + text.slice(to))
    const caret = from + what.length - back
    requestAnimationFrame(() => (el.focus(), el.setSelectionRange(caret, caret)))
  }
  const name = 'h-auto min-h-8 w-full justify-start gap-2 px-2 py-1 font-normal'
  return (
    <>
      <FieldSet className="gap-2">
        <FieldLegend variant="label">变量</FieldLegend>
        <div className="grid grid-cols-1 gap-x-4 rounded-2xl border p-1.5 sm:grid-cols-2">
          {VARIABLES.map((v) => (
            <Button key={v} type="button" variant="ghost" className={name} onClick={() => put(v)}>
              <code>{v}</code>
              <span className="truncate text-xs text-muted-foreground">{VARIABLE_NAMES[v]}</span>
              <span className="ml-auto font-mono text-xs">{v === 'weather' ? WEATHER_KEYS[values.weather] : shown(values[v])}</span>
            </Button>
          ))}
        </div>
      </FieldSet>
      <Names name="天气名称" all={WEATHER_KEYS.map((w) => ({ key: w, note: WEATHER_NAMES[w] }))} onName={(w) => put(w)} />
      <Names name="函数" all={FUNCTION_NAMES.map((f) => ({ key: f }))} onName={(f) => put(`${f}()`, 1)} />
    </>
  )
}
const Names = ({ name, all, onName }: { name: string; all: { key: string; note?: string }[]; onName: (key: string) => void }) => (
  <FieldSet className="gap-2">
    <FieldLegend variant="label">{name}</FieldLegend>
    <div className="flex flex-wrap gap-1.5">
      {all.map(({ key, note }) => (
        <Button key={key} type="button" variant="outline" size="sm" className="font-normal" onClick={() => onName(key)}>
          <code>{key}</code>
          {note && <span className="text-xs text-muted-foreground">{note}</span>}
        </Button>
      ))}
    </div>
  </FieldSet>
)
