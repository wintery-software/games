import { lazy, Suspense, useContext, useRef, useState } from 'react'
import { cn } from 'cn'
import { revalidateLogic, useForm } from '@tanstack/react-form'
import { ChevronRight } from 'lucide-react'
import * as z from 'zod'

import { Front } from '@/components/Bar'
import { Button } from '@/components/ui/button'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { FieldGroup, FieldLegend, FieldSet } from '@/components/ui/field'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { type Kept, SectionHead, useAskBeforeLeaving, useKeeping } from '@/components/WeatAdminSection'
import { GunNumber } from '@/components/WeatGunNumber'
import { GUN_DEFAULTS, GUN_FIELD_GROUPS, GUN_FIELD_KEYS, GUN_FIELDS, GUN_KINDS, type GunEdits, type GunFieldKey, type GunNumbers, gunEditsOf, gunNumberFrom, gunTextOf } from '@/weat/gunEdits'
import type { GunKind } from '@/weat/guns'
import { gearName } from '@/weat/say'

/** Each gun's numbers, as they are typed. */
type Texts = Record<GunKind, Record<GunFieldKey, string>>

const eachGun = <T,>(of: (kind: GunKind) => T) => Object.fromEntries(GUN_KINDS.map((k) => [k, of(k)])) as Record<GunKind, T>
const eachField = <T,>(of: (field: GunFieldKey) => T) => Object.fromEntries(GUN_FIELD_KEYS.map((f) => [f, of(f)])) as Record<GunFieldKey, T>
const textsOf = (edits: GunEdits): Texts => eachGun((k) => eachField((f) => gunTextOf(f, edits[k]?.[f] ?? GUN_DEFAULTS[k][f])))
const DEFAULT_TEXTS = textsOf({})
/** What was typed is as it is in the code. */
const isPlain = (kind: GunKind, texts: Texts[GunKind]) => GUN_FIELD_KEYS.every((f) => gunNumberFrom(kind, f, texts[f]) === GUN_DEFAULTS[kind][f])
const isRight = (kind: GunKind, texts: Texts[GunKind]) => GUN_FIELD_KEYS.every((f) => gunNumberFrom(kind, f, texts[f]) !== null)

const boundsText = (field: GunFieldKey) => {
  const { min, max, isWhole } = GUN_FIELDS[field]
  return `请输入 ${gunTextOf(field, min)} 至 ${gunTextOf(field, max)} 之间的${isWhole ? '整数' : '数值'}`
}
const SCHEMA = z.object({ guns: z.object(eachGun((k) => z.object(eachField((f) => z.string().refine((text) => gunNumberFrom(k, f, text) !== null, boundsText(f)))))) })

/** What is typed, as edits; a number that may not be is left as it is in the code. (The same as long as nothing in it changes: what is tried by it begins anew with each other.) */
const editsOf = (texts: Texts) => {
  const edits: GunEdits = {}
  for (const k of GUN_KINDS)
    for (const f of GUN_FIELD_KEYS) {
      const v = gunNumberFrom(k, f, texts[k][f])
      if (v !== null && v !== GUN_DEFAULTS[k][f]) ((edits[k] ??= {}) as Partial<GunNumbers>)[f] = v
    }
  return edits
}
const useEdits = () => {
  const last = useRef({ told: '{}', edits: {} as GunEdits })
  return (texts: Texts) => {
    const edits = editsOf(texts)
    const told = JSON.stringify(edits)
    if (told !== last.current.told) last.current = { told, edits }
    return last.current.edits
  }
}

const NO_EDITS: GunEdits = {}
/** (With all of the game's code.) */
const WeatGunTrial = lazy(() => import('@/components/WeatGunTrial'))
const PICTURE = 'relative h-56 shrink-0 max-@2xl:sticky max-@2xl:top-14 max-@2xl:z-10 @2xl:h-80 landscape-phone:h-44 landscape-phone:@2xl:h-44'
const CHANGED = <span className="my-auto ml-auto size-1.5 shrink-0 rounded-full bg-primary" role="img" aria-label="已修改" />

/** The guns' numbers, all in one form: one gun is shown at a time, and all are kept together. */
export function WeatAdminGuns({ kept, onStale, isOpen }: { kept: Kept<GunEdits>; onStale: () => void; /** Its tab is the one shown. */ isOpen: boolean }) {
  const isFront = useContext(Front)
  const fields = useRef<HTMLDivElement>(null)
  const [kind, setKind] = useState<GunKind>(GUN_KINDS[0])
  const [opened, setOpened] = useState<readonly string[]>([])
  const editsNow = useEdits()
  const { keep, trouble, isEverKept } = useKeeping('guns', kept.version)
  const form = useForm({
    defaultValues: { guns: textsOf(kept.value ?? {}) },
    validationLogic: revalidateLogic(),
    validators: { onDynamic: SCHEMA },
    onSubmitInvalid: ({ value }) => {
      // (What is wrong may be on a gun that is not shown.)
      if (isRight(kind, value.guns[kind])) setKind(GUN_KINDS.find((k) => !isRight(k, value.guns[k])) ?? kind)
      setTimeout(() => fields.current?.querySelector<HTMLElement>('[aria-invalid=true]')?.focus())
    },
    onSubmit: async ({ value, formApi }) => {
      const edits = gunEditsOf(eachGun((k) => eachField((f) => gunNumberFrom(k, f, value.guns[k][f]))))
      if (edits && (await keep(edits))) formApi.reset({ guns: textsOf(edits) })
    },
  })
  useAskBeforeLeaving(form)
  const toDefault = (k: GunKind) => GUN_FIELD_KEYS.forEach((f) => form.setFieldValue(`guns.${k}.${f}`, DEFAULT_TEXTS[k][f]))
  return (
    <form
      noValidate
      className="@container"
      onSubmit={(e) => {
        e.preventDefault()
        void form.handleSubmit()
      }}
    >
      <form.Subscribe selector={(s) => ({ guns: s.values.guns, isBusy: s.isSubmitting, isKept: s.isDefaultValue })}>
        {({ guns, isBusy, isKept }) => {
          const edited = GUN_KINDS.filter((k) => !isPlain(k, guns[k]))
          const mark = (k: GunKind) => edited.includes(k) && CHANGED
          return (
            <>
              <SectionHead name="枪械" count={GUN_KINDS.length} {...{ trouble, onStale }}>
                <Button type="button" variant="outline" disabled={!edited.length} onClick={() => edited.forEach(toDefault)}>
                  全部恢复默认
                </Button>
                <Button type="submit" disabled={isBusy || isKept}>
                  {isKept && isEverKept() ? '已保存' : '保存'}
                </Button>
              </SectionHead>
              <div className="flex flex-col gap-4 @2xl:grid @2xl:grid-cols-[minmax(0,11fr)_minmax(0,9fr)] @2xl:gap-x-8 @5xl:grid-cols-[12.5rem_minmax(0,11fr)_minmax(0,9fr)]">
                <Select items={GUN_KINDS.map((k) => ({ value: k, label: gearName(k) }))} value={kind} onValueChange={(k) => k && setKind(k)}>
                  <SelectTrigger aria-label="枪械" className="w-full @2xl:col-span-2 @5xl:hidden">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {GUN_KINDS.map((k) => (
                      <SelectItem key={k} value={k}>
                        {gearName(k)}
                        {mark(k)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <div className="hidden flex-col gap-0.5 self-start @5xl:flex">
                  {GUN_KINDS.map((k) => (
                    <Button key={k} type="button" variant={k === kind ? 'secondary' : 'ghost'} aria-pressed={k === kind} className="w-full justify-start" onClick={() => setKind(k)}>
                      <span className="truncate">{gearName(k)}</span>
                      {mark(k)}
                    </Button>
                  ))}
                </div>
                {/* (On a phone held upright the picture alone stays, over the numbers as they are changed.) */}
                <div className="contents @2xl:sticky @2xl:top-14 @2xl:flex @2xl:max-h-[calc(100dvh-var(--bar)-4rem)] @2xl:flex-col @2xl:gap-4 @2xl:self-start @2xl:overflow-y-auto @2xl:overscroll-contain @2xl:pb-4">
                  {/* (The page is kept while the game is played: nothing of the graphics card's is.) */}
                  {isFront && isOpen ? (
                    <Suspense fallback={<div className={cn(PICTURE, 'rounded-2xl bg-muted')} />}>
                      <WeatGunTrial {...{ kind, kept: kept.value ?? NO_EDITS }} edits={editsNow(guns)} className={{ picture: PICTURE, rest: 'flex flex-col gap-4' }} />
                    </Suspense>
                  ) : (
                    <div className={cn(PICTURE, 'rounded-2xl bg-muted')} />
                  )}
                </div>
                <div key={kind} ref={fields} className="flex min-w-0 flex-col gap-6">
                  <div className="flex min-h-8 items-center gap-2">
                    <h3 className="mr-auto truncate font-medium">{gearName(kind)}</h3>
                    <Button type="button" variant="outline" disabled={!edited.includes(kind)} onClick={() => toDefault(kind)}>
                      恢复默认
                    </Button>
                  </div>
                  {GUN_FIELD_GROUPS.map((group) => {
                    const own = Object.keys(group.fields) as GunFieldKey[]
                    const rows = (
                      <FieldGroup className="gap-3">
                        {own.map((f) => (
                          <form.Field key={f} name={`guns.${kind}.${f}`}>
                            {(field) => (
                              <GunNumber
                                {...{ kind, f }}
                                name={field.name}
                                text={field.state.value}
                                errors={field.state.meta.isTouched && !field.state.meta.isValid ? field.state.meta.errors : null}
                                onBlur={field.handleBlur}
                                onChange={field.handleChange}
                              />
                            )}
                          </form.Field>
                        ))}
                      </FieldGroup>
                    )
                    if (!('isSeldom' in group))
                      return (
                        <FieldSet key={group.name}>
                          <FieldLegend variant="label">{group.name}</FieldLegend>
                          {rows}
                        </FieldSet>
                      )
                    const isWrong = own.some((f) => gunNumberFrom(kind, f, guns[kind][f]) === null)
                    const isChanged = own.some((f) => gunNumberFrom(kind, f, guns[kind][f]) !== GUN_DEFAULTS[kind][f])
                    return (
                      <Collapsible key={group.name} open={isWrong || opened.includes(group.name)} onOpenChange={(is) => setOpened((was) => (is ? [...was, group.name] : was.filter((name) => name !== group.name)))}>
                        <CollapsibleTrigger render={<Button type="button" variant="ghost" className="group -mx-3 w-[calc(100%+1.5rem)] justify-start" />}>
                          <ChevronRight className="transition-transform group-data-panel-open:rotate-90" />
                          {group.name}
                          {isChanged && CHANGED}
                        </CollapsibleTrigger>
                        <CollapsibleContent className="pt-3">{rows}</CollapsibleContent>
                      </Collapsible>
                    )
                  })}
                </div>
              </div>
            </>
          )
        }}
      </form.Subscribe>
    </form>
  )
}
