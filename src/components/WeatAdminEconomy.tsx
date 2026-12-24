import { useCallback, useEffect, useRef, useState } from 'react'
import { revalidateLogic, useForm } from '@tanstack/react-form'
import { RotateCcw } from 'lucide-react'
import * as z from 'zod'

import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Field, FieldError, FieldGroup, FieldLabel, FieldLegend, FieldSet } from '@/components/ui/field'
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput, InputGroupText } from '@/components/ui/input-group'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import { WeatAdminMarket } from '@/components/WeatAdminMarket'
import { NotAdmin, NotLoaded, SectionHead, type Trouble, useAskBeforeLeaving } from '@/components/WeatAdminSection'
import { type EconomyChange, economyFrom, type EconomyItem, type EconomyKept, EVERYWHERE, sellsOf, setEconomy } from '@/weat/economy'
import { ECONOMY_PLACES, economyTextOf, economyValueFrom, fieldOf, isPrice, itemsAt, soldIn } from '@/weat/economyFields'
import type { GearKind } from '@/weat/gear'
import { FOLLOWED } from '@/weat/market'
import { gearName, kindName, placeName } from '@/weat/say'
import { boxOf, SHELVES, shelfOf, shopOf, usualPriceAt } from '@/weat/shops'

// What all costs in Weat, and the terms of its shops, on its admin page (WeatAdmin.tsx): everywhere, and in each shop.
// Only what is typed anew is sent, as a change from what it was seen to be (worker/weatEconomy.ts).

type Key = `${string}/${EconomyItem}`
type Texts = Record<Key, string>
const keyOf = (place: string, item: EconomyItem): Key => `${place}/${item}`
const ALL = ECONOMY_PLACES.flatMap((place) => itemsAt(place).map((item) => ({ place, item, key: keyOf(place, item) })))
/** Beside the places: which of the prices follow the real ones (WeatAdminMarket.tsx). */
const MARKET = 'market'
const PANES = [...ECONOMY_PLACES, MARKET]
const HERE = Object.fromEntries(PANES.map((place) => [place, ALL.filter((a) => a.place === place)]))

const whereName = (pane: string) => (pane === MARKET ? '实际物价' : pane === EVERYWHERE ? '通用价格' : placeName(pane))
/** What of it is shown in a place: in a shop, the prices of what it sells. */
const isShown = (place: string, item: EconomyItem, typed: Texts) => place === EVERYWHERE || !isPrice(item) || typed[keyOf(place, sellsOf(item))] === '1'
const nameOf = (item: EconomyItem) => (isPrice(item) ? gearName(item) + (boxOf(item) > 1 ? ` ×${boxOf(item)}` : '') : fieldOf(item).name!)
/** What is set in a place, in groups: a shop's terms; what is paid and charged; then what things cost, by the shelves. */
const groupsAt = (place: string) =>
  [
    { name: '经营', shelf: null, items: HERE[place].filter(({ item }) => item.startsWith('shop/')) },
    { name: '差事与工作报酬', shelf: null, items: HERE[place].filter(({ item }) => item.startsWith('pay/')) },
    { name: '费用', shelf: null, items: HERE[place].filter(({ item }) => item.startsWith('fee/')) },
    ...SHELVES.map((s) => ({ name: kindName(s), shelf: s, items: HERE[place].filter(({ item }) => isPrice(item) && shelfOf(item) === s) })),
  ].filter((g) => g.items.length)

const boundsText = (item: EconomyItem) => {
  const { min, max, isWhole } = fieldOf(item)
  return `请输入 ${economyTextOf(item, min)} 至 ${economyTextOf(item, max)} 之间的${isWhole ? '整数' : '数值'}`
}
const SCHEMA = z.object({ texts: z.object(Object.fromEntries(ALL.map(({ place, item, key }) => [key, z.string().refine((text) => economyValueFrom(place, item, text) !== undefined, boundsText(item))])) as Record<Key, z.ZodString>) })

type Values = Record<Key, number | null>
const textsOf = (values: Values) => Object.fromEntries(ALL.map(({ item, key }) => [key, values[key] !== null ? economyTextOf(item, values[key]) : fieldOf(item).isSwitch ? '0' : ''])) as Texts

export function WeatAdminEconomy() {
  const [kept, setKept] = useState<{ values: Values; canEdit: boolean } | 'failed' | null>(null)
  // (Loaded again, the form is made anew.)
  const [loads, setLoads] = useState(0)
  const [pane, setPane] = useState(EVERYWHERE)
  const load = useCallback(async () => {
    const res = await fetch('/api/weat/economy', { cache: 'no-store' }).catch(() => null)
    if (!res?.ok) return setKept('failed')
    const { rows, canEdit } = (await res.json()) as { rows: EconomyKept[]; canEdit: boolean }
    const values = new Map(rows.map((r) => [`${r.place}/${r.item}`, r.value]))
    if (canEdit) setEconomy(economyFrom(rows))
    setKept({ values: Object.fromEntries(ALL.map(({ key }) => [key, values.get(key) ?? null])) as Values, canEdit })
    setLoads((n) => n + 1)
  }, [])
  useEffect(() => void load(), [load])
  if (!kept) return null
  if (kept === 'failed') return <NotLoaded onAgain={() => void load()} />
  return kept.canEdit ? <EconomyForm key={loads} values={kept.values} {...{ pane, setPane }} onStale={() => void load()} /> : <NotAdmin />
}

function EconomyForm({ values, pane, setPane, onStale }: { values: Values; pane: string; setPane: (pane: string) => void; onStale: () => void }) {
  const fields = useRef<HTMLDivElement>(null)
  const [trouble, setTrouble] = useState<Trouble>(null)
  /** As they are on the server. */
  const [now, setNow] = useState(values)
  const texts = textsOf(now)
  /** What was typed is something else than there is; what may not be is, too. */
  const changesIn = (typed: Texts) => ALL.flatMap(({ place, item, key }): (Omit<EconomyChange, 'value'> & { value: number | null | undefined; key: Key })[] => (typed[key] === texts[key] || economyValueFrom(place, item, typed[key]) === now[key] ? [] : [{ place, item, value: economyValueFrom(place, item, typed[key]), was: now[key], key }]))
  const form = useForm({
    defaultValues: { texts },
    validationLogic: revalidateLogic(),
    validators: { onDynamic: SCHEMA },
    onSubmitInvalid: ({ value }) => {
      // (What is wrong may be of a place that is not shown.)
      const wrong = changesIn(value.texts).filter((c) => c.value === undefined)
      if (!wrong.some((c) => c.place === pane)) setPane(wrong[0]?.place ?? pane)
      setTimeout(() => fields.current?.querySelector<HTMLElement>('[aria-invalid=true]')?.focus())
    },
    onSubmit: async ({ value, formApi }) => {
      setTrouble(null)
      const changes = changesIn(value.texts).map(({ key, ...c }) => c)
      const next = { ...now, ...Object.fromEntries(changesIn(value.texts).map((c) => [c.key, c.value])) } as Values
      if (changes.length) {
        const res = await fetch('/api/weat/economy', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ changes }) }).catch(() => null)
        if (!res?.ok) return setTrouble(res?.status === 409 ? 'stale' : 'failed')
        setEconomy(economyFrom(ALL.map(({ place, item, key }) => ({ place, item, value: next[key] }))))
        setNow(next)
      }
      formApi.reset({ texts: textsOf(next) })
    },
  })
  useAskBeforeLeaving(form)
  const shop = shopOf(pane)
  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault()
        void form.handleSubmit()
      }}
    >
      <form.Subscribe selector={(s) => ({ typed: s.values.texts, isBusy: s.isSubmitting, isKept: s.isDefaultValue })}>
        {({ typed, isBusy, isKept }) => {
          const changes = changesIn(typed)
          const mark = (p: string) => changes.some((c) => c.place === p) && <span className="my-auto ml-auto size-1.5 shrink-0 rounded-full bg-primary" role="img" aria-label="已修改" />
          return (
            <>
              <SectionHead name="价格" count={pane === MARKET ? Object.keys(FOLLOWED).length : HERE[pane].filter(({ item }) => !soldIn(item) && isShown(pane, item, typed)).length} {...{ trouble, onStale }}>
                <Button type="submit" disabled={isBusy || isKept}>
                  保存
                </Button>
              </SectionHead>
              <div className="flex flex-col gap-4 sm:flex-row sm:gap-6">
                <Select items={PANES.map((p) => ({ value: p, label: whereName(p) }))} value={pane} onValueChange={(p) => p !== null && setPane(p)}>
                  <SelectTrigger aria-label="适用范围" className="w-full sm:hidden">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {PANES.map((p) => (
                      <SelectItem key={p} value={p}>
                        {whereName(p)}
                        {mark(p)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <div className="hidden w-56 shrink-0 flex-col gap-0.5 self-start sm:sticky sm:top-15 sm:flex">
                  {PANES.map((p) => (
                    <Button key={p} type="button" variant={p === pane ? 'secondary' : 'ghost'} aria-pressed={p === pane} className="w-full justify-start" onClick={() => setPane(p)}>
                      <span className="truncate">{whereName(p)}</span>
                      {mark(p)}
                    </Button>
                  ))}
                </div>
                <div key={pane} ref={fields} className="flex min-w-0 flex-1 flex-col gap-6">
                  {pane === MARKET && <WeatAdminMarket onTaken={() => isKept && onStale()} />}
                  {groupsAt(pane).map((group) => (
                    <FieldSet key={group.name} className="gap-2">
                      <div className="flex min-h-8 items-center justify-between gap-3">
                        <FieldLegend variant="label" className="mb-0">
                          {group.name}
                        </FieldLegend>
                        {shop && group.shelf && (
                          <Goods
                            goods={group.items.map(({ item }) => item as GearKind)}
                            isSold={(k) => typed[keyOf(pane, sellsOf(k))] === '1'}
                            onSold={(k, isSold) => {
                              form.setFieldValue(`texts.${keyOf(pane, sellsOf(k))}`, isSold ? '1' : '0')
                              // (What was typed for one that is no longer sold is not kept, right or wrong.)
                              if (!isSold) form.setFieldValue(`texts.${keyOf(pane, k)}`, texts[keyOf(pane, k)])
                            }}
                            name={group.name}
                          />
                        )}
                      </div>
                      <FieldGroup className="grid grid-cols-2 items-start gap-x-3 gap-y-4 empty:hidden">
                        {group.items.filter(({ item }) => isShown(pane, item, typed)).map(({ item, key }) => (
                          <form.Field key={key} name={`texts.${key}`}>
                            {(field) => {
                              const isInvalid = field.state.meta.isTouched && !field.state.meta.isValid
                              const id = `weat-economy-${key}`
                              const isOther = changes.some((c) => c.key === key)
                              if (fieldOf(item).isSwitch) {
                                return (
                                  <Field orientation="horizontal" className="col-span-2">
                                    <FieldLabel htmlFor={id}>{nameOf(item)}</FieldLabel>
                                    <Switch id={id} checked={field.state.value === '1'} onCheckedChange={(isOn) => field.handleChange(isOn ? '1' : '0')} />
                                  </Field>
                                )
                              }
                              return (
                                <Field data-invalid={isInvalid} className="gap-1.5">
                                  <FieldLabel htmlFor={id}>{nameOf(item)}</FieldLabel>
                                  <InputGroup>
                                    <InputGroupInput
                                      id={id}
                                      name={field.name}
                                      inputMode="decimal"
                                      autoComplete="off"
                                      placeholder={shop && isPrice(item) ? economyTextOf(item, usualPriceAt(shop, item)) : undefined}
                                      aria-invalid={isInvalid}
                                      value={field.state.value}
                                      onBlur={field.handleBlur}
                                      onChange={(e) => field.handleChange(e.target.value)}
                                    />
                                    <InputGroupAddon align="inline-end">
                                      <InputGroupText>{fieldOf(item).unit}</InputGroupText>
                                      {isOther && (
                                        <InputGroupButton size="xs" className="font-mono" aria-label={`${nameOf(item)}恢复为 ${texts[key] || '未设定'}`} onClick={() => field.handleChange(texts[key])}>
                                          <RotateCcw />
                                          {texts[key]}
                                        </InputGroupButton>
                                      )}
                                    </InputGroupAddon>
                                  </InputGroup>
                                  {isInvalid && <FieldError errors={field.state.meta.errors} />}
                                </Field>
                              )
                            }}
                          </form.Field>
                        ))}
                      </FieldGroup>
                    </FieldSet>
                  ))}
                </div>
              </div>
            </>
          )
        }}
      </form.Subscribe>
    </form>
  )
}

/** Which of a shelf's things a shop sells. */
function Goods({ name, goods, isSold, onSold }: { name: string; goods: readonly GearKind[]; isSold: (kind: GearKind) => boolean; onSold: (kind: GearKind, isSold: boolean) => void }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button type="button" variant="outline" size="sm" aria-label={`${name}：选择商品`} />}>
        选择商品
        <span className="font-mono text-muted-foreground">
          {goods.filter(isSold).length}/{goods.length}
        </span>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="max-h-80 w-56">
        {goods.map((k) => (
          <DropdownMenuCheckboxItem key={k} checked={isSold(k)} closeOnClick={false} onCheckedChange={(to) => onSold(k, to)}>
            {gearName(k)}
          </DropdownMenuCheckboxItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
