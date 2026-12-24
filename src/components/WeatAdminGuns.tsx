import { useContext, useRef, useState } from 'react'
import { revalidateLogic, useForm } from '@tanstack/react-form'
import { RotateCcw } from 'lucide-react'
import * as z from 'zod'

import { Front } from '@/components/Bar'
import { Button } from '@/components/ui/button'
import { Field, FieldError, FieldGroup, FieldLabel, FieldLegend, FieldSet } from '@/components/ui/field'
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput, InputGroupText } from '@/components/ui/input-group'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { type Kept, SectionHead, useAskBeforeLeaving, useKeeping } from '@/components/WeatAdminSection'
import { WeatGunView } from '@/components/WeatGunView'
import { GUN_DEFAULTS, GUN_FIELD_GROUPS, GUN_FIELD_KEYS, GUN_FIELDS, GUN_KINDS, type GunEdits, type GunFieldKey, gunEditsOf, gunNumberFrom, gunTextOf } from '@/weat/gunEdits'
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

/** The guns' numbers, all in one form: one gun is shown at a time, and all are kept together. */
export function WeatAdminGuns({ kept, onStale, isOpen }: { kept: Kept<GunEdits>; onStale: () => void; /** Its tab is the one shown. */ isOpen: boolean }) {
  const isFront = useContext(Front)
  const fields = useRef<HTMLDivElement>(null)
  const [kind, setKind] = useState<GunKind>(GUN_KINDS[0])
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
      onSubmit={(e) => {
        e.preventDefault()
        void form.handleSubmit()
      }}
    >
      <form.Subscribe selector={(s) => ({ guns: s.values.guns, isBusy: s.isSubmitting, isKept: s.isDefaultValue })}>
        {({ guns, isBusy, isKept }) => {
          const edited = GUN_KINDS.filter((k) => !isPlain(k, guns[k]))
          const mark = (k: GunKind) => edited.includes(k) && <span className="my-auto ml-auto size-1.5 shrink-0 rounded-full bg-primary" role="img" aria-label="已修改" />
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
              <div className="flex flex-col gap-4 sm:flex-row sm:gap-6">
                <Select items={GUN_KINDS.map((k) => ({ value: k, label: gearName(k) }))} value={kind} onValueChange={(k) => k && setKind(k)}>
                  <SelectTrigger aria-label="枪械" className="w-full sm:hidden">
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
                <div className="hidden w-56 shrink-0 flex-col gap-0.5 self-start sm:flex">
                  {GUN_KINDS.map((k) => (
                    <Button key={k} type="button" variant={k === kind ? 'secondary' : 'ghost'} aria-pressed={k === kind} className="w-full justify-start" onClick={() => setKind(k)}>
                      <span className="truncate">{gearName(k)}</span>
                      {mark(k)}
                    </Button>
                  ))}
                </div>
                <div className="flex min-w-0 flex-1 flex-col gap-4">
                  <div className="flex min-h-8 items-center justify-end gap-2">
                    <h3 className="mr-auto font-medium max-sm:sr-only">{gearName(kind)}</h3>
                    <Button type="button" variant="outline" disabled={!edited.includes(kind)} onClick={() => toDefault(kind)}>
                      恢复默认
                    </Button>
                  </div>
                  {/* (The page is kept while the game is played: nothing of the graphics card's is.) */}
                  {isFront && isOpen && <WeatGunView kind={kind} />}
                  <div key={kind} ref={fields} className="mt-2 flex flex-col gap-6">
                    {GUN_FIELD_GROUPS.map((group) => (
                      <FieldSet key={group.name}>
                        <FieldLegend variant="label">{group.name}</FieldLegend>
                        <FieldGroup className="grid grid-cols-2 items-start gap-x-3 gap-y-4">
                          {(Object.keys(group.fields) as GunFieldKey[]).map((f) => (
                            <form.Field key={f} name={`guns.${kind}.${f}`}>
                              {(field) => {
                                const isInvalid = field.state.meta.isTouched && !field.state.meta.isValid
                                const id = `weat-gun-${f}`
                                const was = DEFAULT_TEXTS[kind][f]
                                return (
                                  <Field data-invalid={isInvalid} className="gap-1.5">
                                    <FieldLabel htmlFor={id}>{GUN_FIELDS[f].name}</FieldLabel>
                                    <InputGroup>
                                      <InputGroupInput
                                        id={id}
                                        name={field.name}
                                        inputMode="decimal"
                                        autoComplete="off"
                                        aria-invalid={isInvalid}
                                        value={field.state.value}
                                        onBlur={field.handleBlur}
                                        onChange={(e) => field.handleChange(e.target.value)}
                                      />
                                      <InputGroupAddon align="inline-end">
                                        {GUN_FIELDS[f].unit && <InputGroupText>{GUN_FIELDS[f].unit}</InputGroupText>}
                                        {gunNumberFrom(kind, f, field.state.value) !== GUN_DEFAULTS[kind][f] && (
                                          <InputGroupButton size="xs" className="font-mono" aria-label={`${GUN_FIELDS[f].name}恢复默认值 ${was}`} onClick={() => field.handleChange(was)}>
                                            <RotateCcw />
                                            {was}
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
              </div>
            </>
          )
        }}
      </form.Subscribe>
    </form>
  )
}
