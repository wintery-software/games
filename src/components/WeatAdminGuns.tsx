import { lazy, Suspense, useContext, useRef, useState } from 'react'
import { cn } from 'cn'
import { revalidateLogic, useForm } from '@tanstack/react-form'
import { ChevronRight } from 'lucide-react'
import * as z from 'zod'

import { PageActions } from '@/components/AdminShell'
import { Front } from '@/components/Bar'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from '@/components/ui/select'
import { askAssets, soundsListed } from '@/components/WeatAdminAssets'
import { type Kept, TroubleNote, useAskBeforeLeaving, useKeeping } from '@/components/WeatAdminSection'
import { editOfAll, editOfValue } from '@/components/WeatAdminDraft'
import { Changed, Part } from '@/components/WeatAdminParts'
import { dropsPart, WeatArmFit } from '@/components/WeatArmFit'
import { GunNumber } from '@/components/WeatGunNumber'
import { touchedByGuns, WISH_MOST } from '@/weat/assets'
import { GUN_DEFAULTS, GUN_FIELD_GROUPS, GUN_FIELD_KEYS, GUN_FIELDS, GUN_KINDS, type GunEdits, type GunFieldKey, type GunNumbers, gunEditsOf, gunNumberFrom, gunTextOf } from '@/weat/gunEdits'
import type { GearKind } from '@/weat/gear'
import type { GunKind } from '@/weat/guns'
import { GUN_SOUNDS } from '@/weat/gunSounds'
import { type Fit, fitFor, fitted, isGunKind, MELEE_KINDS, PLAIN } from '@/weat/preview/held'
import type { Quality } from '@/weat/quality'
import { gearName } from '@/weat/say'

/** Each gun's numbers, as they are typed. */
type Texts = Record<GunKind, Record<GunFieldKey, string>>

const eachGun = <T,>(of: (kind: GunKind) => T) => Object.fromEntries(GUN_KINDS.map((k) => [k, of(k)])) as Record<GunKind, T>
const eachField = <T,>(of: (field: GunFieldKey) => T) => Object.fromEntries(GUN_FIELD_KEYS.map((f) => [f, of(f)])) as Record<GunFieldKey, T>
const textsOf = (edits: GunEdits): Texts => eachGun((k) => eachField((f) => gunTextOf(f, edits[k]?.[f] ?? GUN_DEFAULTS[k][f])))
const DEFAULT_TEXTS = textsOf({})
/** What was typed is as it is in the code. */
const isPlain = (kind: GunKind, texts: Texts[GunKind]) => GUN_FIELD_KEYS.every((f) => gunNumberFrom(kind, f, texts[f]) === GUN_DEFAULTS[kind][f])
const keptOf = (edits: GunEdits, k: GunKind, f: GunFieldKey) => edits[k]?.[f] ?? GUN_DEFAULTS[k][f]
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

/** What there is to be made anew by, in words. */
const changedTold = (was: GunEdits, now: GunEdits) =>
  GUN_KINDS.flatMap((k) =>
    (['holds', 'reloadS'] as const).flatMap((f) => {
      const [before, after] = [was, now].map((e) => gunTextOf(f, e[k]?.[f] ?? GUN_DEFAULTS[k][f]))
      return before === after ? [] : [`${gearName(k)}的${GUN_FIELDS[f].name}由 ${before} ${GUN_FIELDS[f].unit}改为 ${after} ${GUN_FIELDS[f].unit}`]
    }),
  ).join('；')

const NO_EDITS: GunEdits = {}
/** (With all of the game's code.) */
const WeatArmTrial = lazy(() => import('@/components/WeatArmTrial'))
const PICTURE = 'relative h-56 shrink-0 bg-background @max-2xl:sticky @max-2xl:top-0 @max-2xl:z-10 @2xl:h-80 landscape-phone:h-44 landscape-phone:@2xl:h-44'
const FORM = 'weat-guns'
const KINDS: readonly { name: string; kinds: readonly GearKind[] }[] = [
  { name: '枪械', kinds: GUN_KINDS },
  { name: '近战武器', kinds: MELEE_KINDS },
]
const KIND_ITEMS = KINDS.flatMap(({ kinds }) => kinds.map((k) => ({ value: k, label: gearName(k) })))

/** All weapons, one shown at a time, each to be tried in the game itself with any parts; and the guns' numbers, all in one form and kept together. */
export function WeatAdminGuns({ kept, onStale, isOpen }: { kept: Kept<GunEdits>; onStale: () => void; /** Its tab is the one shown. */ isOpen: boolean }) {
  const isFront = useContext(Front)
  const fields = useRef<HTMLDivElement>(null)
  const [kind, setKind] = useState<GearKind>(GUN_KINDS[0])
  const [fit, setFit] = useState<Fit>(PLAIN)
  const [partsQ, setPartsQ] = useState<Quality>(4)
  const [opened, setOpened] = useState<readonly string[]>([])
  const editsNow = useEdits()
  /** As they were last kept. */
  const [last, setLast] = useState<GunEdits>(kept.value ?? NO_EDITS)
  const { keep, trouble, isEverKept } = useKeeping('guns', kept.version)
  const form = useForm({
    defaultValues: { guns: textsOf(kept.value ?? {}) },
    validationLogic: revalidateLogic(),
    validators: { onDynamic: SCHEMA },
    onSubmitInvalid: ({ value }) => {
      // (What is wrong may be on a gun that is not shown.)
      if (!isGunKind(kind) || isRight(kind, value.guns[kind])) setKind(GUN_KINDS.find((k) => !isRight(k, value.guns[k])) ?? GUN_KINDS[0])
      setTimeout(() => fields.current?.querySelector<HTMLElement>('[aria-invalid=true]')?.focus())
    },
    onSubmit: async ({ value, formApi }) => {
      const edits = gunEditsOf(eachGun((k) => eachField((f) => gunNumberFrom(k, f, value.guns[k][f]))))
      if (!edits || !(await keep(edits))) return
      setLast(edits)
      formApi.reset({ guns: textsOf(edits) })
      const sounds = await soundsListed()
      const touched = touchedByGuns(last, edits, GUN_DEFAULTS, GUN_SOUNDS, (s) => sounds[s]?.seconds ?? 0)
      askAssets(touched, changedTold(last, edits).slice(0, WISH_MOST))
    },
  })
  useAskBeforeLeaving(form)
  const toDefault = (k: GunKind) => GUN_FIELD_KEYS.forEach((f) => form.setFieldValue(`guns.${k}.${f}`, DEFAULT_TEXTS[k][f]))
  return (
    <form
      id={FORM}
      noValidate
      className="@container flex flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault()
        void form.handleSubmit()
      }}
    >
      <form.Subscribe selector={(s) => ({ guns: s.values.guns, isBusy: s.isSubmitting, isKept: s.isDefaultValue })}>
        {({ guns, isBusy, isKept }) => {
          const edited = GUN_KINDS.filter((k) => !isPlain(k, guns[k]))
          const editIn = (k: GunKind, of: readonly GunFieldKey[]) => editOfAll(of.map((f) => editOfValue(gunNumberFrom(k, f, guns[k][f]), keptOf(last, k, f), GUN_DEFAULTS[k][f])))
          const edits = editsNow(guns)
          const mark = (k: GearKind) => isGunKind(k) && (
            <span className="my-auto ml-auto flex">
              <Changed edit={editIn(k, GUN_FIELD_KEYS)} />
            </span>
          )
          return (
            <>
              <PageActions>
                <Button type="button" variant="outline" disabled={!edited.length} onClick={() => edited.forEach(toDefault)}>
                  全部恢复默认
                </Button>
                <Button type="submit" form={FORM} disabled={isBusy || isKept}>
                  {isKept && isEverKept() ? '已保存' : '保存'}
                </Button>
              </PageActions>
              <TroubleNote {...{ trouble, onStale }} />
              <div className="flex flex-col gap-4 @2xl:grid @2xl:grid-cols-[minmax(0,11fr)_minmax(0,9fr)] @2xl:gap-x-6 @5xl:grid-cols-[12.5rem_minmax(0,11fr)_minmax(0,9fr)]">
                <Select items={KIND_ITEMS} value={kind} onValueChange={(k) => k && setKind(k)}>
                  <SelectTrigger aria-label="武器" className="w-full @2xl:col-span-2 @5xl:hidden">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {KINDS.map(({ name, kinds }) => (
                      <SelectGroup key={name}>
                        <SelectLabel>{name}</SelectLabel>
                        {kinds.map((k) => (
                          <SelectItem key={k} value={k}>
                            {gearName(k)}
                            {mark(k)}
                          </SelectItem>
                        ))}
                      </SelectGroup>
                    ))}
                  </SelectContent>
                </Select>
                <div className="hidden flex-col gap-0.5 self-start @5xl:flex">
                  {KINDS.map(({ name, kinds }) => (
                    <div key={name} role="group" aria-label={name} className="mb-3 flex flex-col gap-0.5">
                      <span className="px-3 py-1 text-xs text-muted-foreground">{name}</span>
                      {kinds.map((k) => (
                        <Button key={k} type="button" variant={k === kind ? 'secondary' : 'ghost'} aria-pressed={k === kind} className="w-full justify-start" onClick={() => setKind(k)}>
                          <span className="truncate">{gearName(k)}</span>
                          {mark(k)}
                        </Button>
                      ))}
                    </div>
                  ))}
                </div>
                {/* (On a phone held upright the picture alone stays, over the numbers as they are changed.) */}
                <div className="contents @2xl:sticky @2xl:top-4 @2xl:-mx-1 @2xl:flex @2xl:max-h-[calc(100dvh-5.25rem)] @2xl:flex-col @2xl:gap-4 @2xl:self-start @2xl:overflow-y-auto @2xl:overscroll-contain @2xl:px-1 @2xl:[scrollbar-width:thin] @2xl:pb-1">
                  {/* (The page is kept while the game is played: nothing of the graphics card's is.) */}
                  {isFront && isOpen ? (
                    <Suspense fallback={<div className={cn(PICTURE, 'rounded-2xl bg-muted')} />}>
                      <WeatArmTrial
                        {...{ kind, edits, fit, kept: kept.value ?? NO_EDITS }}
                        drops={dropsPart((id) => {
                          const of = { kind, edits, fit }
                          const to = fitted({ ...of, fit: fitFor(of) }, id, partsQ)
                          if (to) setFit(to)
                        })}
                        className={PICTURE}
                      />
                    </Suspense>
                  ) : (
                    <div className={cn(PICTURE, 'rounded-2xl bg-muted')} />
                  )}
                </div>
                <div className="flex min-w-0 flex-col gap-4">
                  <WeatArmFit {...{ kind, edits, fit, partsQ }} onPartsQ={setPartsQ} onFit={setFit} />
                  {isGunKind(kind) && (
                    <div key={kind} ref={fields} className="flex min-w-0 flex-col gap-4">
                      <div className="flex min-h-8 items-center gap-2">
                        <h3 className="mr-auto truncate font-medium">{gearName(kind)}</h3>
                        <Button type="button" variant="outline" disabled={!edited.includes(kind)} onClick={() => toDefault(kind)}>
                          恢复默认
                        </Button>
                      </div>
                      {GUN_FIELD_GROUPS.map((group) => {
                        const own = Object.keys(group.fields) as GunFieldKey[]
                        const rows = (
                          <div className="flex flex-col gap-2">
                            {own.map((f) => (
                              <form.Field key={f} name={`guns.${kind}.${f}`}>
                                {(field) => (
                                  <GunNumber
                                    {...{ kind, f }}
                                    kept={keptOf(last, kind, f)}
                                    name={field.name}
                                    text={field.state.value}
                                    errors={field.state.meta.isTouched && !field.state.meta.isValid ? field.state.meta.errors : null}
                                    onBlur={field.handleBlur}
                                    onChange={field.handleChange}
                                  />
                                )}
                              </form.Field>
                            ))}
                          </div>
                        )
                        if (!('isSeldom' in group))
                          return (
                            <Part key={group.name} name={group.name}>
                              {rows}
                            </Part>
                          )
                        const isWrong = own.some((f) => gunNumberFrom(kind, f, guns[kind][f]) === null)
                        return (
                          <Collapsible key={group.name} open={isWrong || opened.includes(group.name)} onOpenChange={(is) => setOpened((was) => (is ? [...was, group.name] : was.filter((name) => name !== group.name)))}>
                            <Card>
                              <CollapsibleTrigger render={<Button type="button" variant="ghost" className="group -my-1.5 mx-3 justify-start gap-2 text-base" />}>
                                {group.name}
                                <Changed edit={editIn(kind, own)} />
                                <ChevronRight className="ml-auto transition-transform group-data-panel-open:rotate-90" />
                              </CollapsibleTrigger>
                              <CollapsibleContent className="px-(--card-spacing)">{rows}</CollapsibleContent>
                            </Card>
                          </Collapsible>
                        )
                      })}
                    </div>
                  )}
                </div>
              </div>
            </>
          )
        }}
      </form.Subscribe>
    </form>
  )
}
