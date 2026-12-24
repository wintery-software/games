import { type KeyboardEvent, useId, useMemo, useRef, useState } from 'react'
import { useForm } from '@tanstack/react-form'
import { Plus, Search } from 'lucide-react'
import * as z from 'zod'

import { PageActions } from '@/components/AdminShell'
import { PageTurner, usePages } from '@/components/Pages'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Dialog, DialogClose, DialogContent, DialogFooter, DialogTitle } from '@/components/ui/dialog'
import { Field, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field'
import { InputGroup, InputGroupAddon, InputGroupInput, InputGroupText, InputGroupTextarea } from '@/components/ui/input-group'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import type { Edit } from '@/components/WeatAdminDraft'
import { Backs, Changed, Part } from '@/components/WeatAdminParts'
import { type Kept, useAskBeforeLeaving, useKeeping } from '@/components/WeatAdminSection'
import { type Translating, WeatAdminTranslation } from '@/components/WeatAdminTranslation'
import { ALL_LOCALES, type Locale, LOCALES, SOURCE_LOCALE } from '@/i18n/locales'
import { PLACE_NAMES, type Place } from '@/weat/auditText'
import { type EditedTips, isSameTip, isTip, OTHER_LOCALES, type OtherLocale, PAGE_TIPS, pageTipOf, type Role, type Said, type SourceTip, TIP_MAX, TIPS_MAX } from '@/weat/tips'

// The survival guide's lines on Weat's admin page (WeatAdmin.tsx), and what those who serve mutter to themselves: a list to look through, in one language at a time, each
// changed in a dialog of its own. What is changed, in any language, is of one draft, and kept all at once.

/** A line in the draft. `was`: as it is kept; null: not there. `isGone`: taken out; once that is kept, one there is by default is still to be found, to be put back. */
type Row = SourceTip & { id: number; was: SourceTip | null; isGone: boolean }
type Rows = Record<Locale, readonly Row[]>
const isChanged = (row: Row) => (row.isGone ? !!row.was : !row.was || !isSameTip(row, row.was))
const editOf = (row: Row): Edit => {
  if (isChanged(row)) return 'unsaved'
  const page = pageTipOf(row)
  return page && !row.isGone && isSameTip(row, page) ? null : 'edited'
}
const here = (rows: readonly Row[]) => rows.filter((row) => !row.isGone)

const each = <T,>(of: (locale: Locale) => T) => Object.fromEntries(ALL_LOCALES.map((l) => [l, of(l)])) as Record<Locale, T>

const TIPS_PAGE = 20
let lastId = 0
const rowsOf = (tips: EditedTips): Rows => {
  const rows = (list: readonly SourceTip[]) => list.map((tip): Row => ({ ...tip, id: ++lastId, was: tip, isGone: false }))
  const bases = new Set(tips.source.map((tip) => tip.base))
  const gone = PAGE_TIPS.source.filter((tip) => !bases.has(tip.text)).map((tip): Row => ({ ...tip, id: ++lastId, was: null, isGone: true }))
  return each((l) => (l === SOURCE_LOCALE ? [...rows(tips.source), ...gone] : rows((tips.own[l] ?? []).map((text) => ({ text, isSynced: false })))))
}
const tipsIn = (rows: Rows): EditedTips => ({
  source: here(rows[SOURCE_LOCALE]).map(({ text, isSynced, by, base }) => ({ text, isSynced, by, base })),
  own: Object.fromEntries(OTHER_LOCALES.map((l) => [l, here(rows[l]).map((row) => row.text)])),
})
/** All as it is kept, what is not kept yet left out. */
const tipsAsKept = (rows: Rows): EditedTips => {
  const kept = (l: Locale) => rows[l].flatMap((row) => row.was ?? [])
  return { source: kept(SOURCE_LOCALE), own: Object.fromEntries(OTHER_LOCALES.map((l) => [l, kept(l).map((tip) => tip.text)])) }
}
/** The draft once `sent` is kept: what was changed since stays changed. */
const afterKeeping = (rows: Rows, sent: Rows): Rows =>
  each((l) => {
    const kept = new Map(sent[l].map((row) => [row.id, row]))
    return rows[l].flatMap((row) => {
      const as = kept.get(row.id)
      if (!as) return row
      const { text, isSynced, by, base } = as
      return !as.isGone ? { ...row, was: { text, isSynced, by, base } } : pageTipOf(as) ? { ...row, ...pageTipOf(as), was: null } : []
    })
  })

type State = 'said' | 'waiting' | 'failed' | 'alone'
/** What another language has is its own, or translated from the Chinese. */
type Origin = 'own' | 'synced'
type Shown = State | Origin | 'all' | 'gone'
const SHOWS: Record<'source' | 'other', readonly { value: Shown; label: string }[]> = {
  source: [
    { value: 'all', label: '全部状态' },
    { value: 'said', label: '已翻译' },
    { value: 'waiting', label: '待翻译' },
    { value: 'failed', label: '翻译失败' },
    { value: 'alone', label: '仅中文' },
    { value: 'gone', label: '已删除' },
  ],
  other: [
    { value: 'all', label: '全部来源' },
    { value: 'synced', label: '同步自中文' },
    { value: 'own', label: '仅此语言' },
  ],
}
const PLACE_ITEMS = (Object.keys(PLACE_NAMES) as Place[]).map((value) => ({ value, label: PLACE_NAMES[value] }))
const SHOWN_PLACES: { value: Place | 'all'; label: string }[] = [{ value: 'all', label: '全部位置' }, ...PLACE_ITEMS]
const placeOf = ({ by }: SourceTip): Place => by ?? 'tip'
const LANGUAGES = ALL_LOCALES.map((l) => ({ value: l, label: LOCALES[l] }))

function StateBadge({ state }: { state: State }) {
  if (state === 'said') return <span className="text-muted-foreground">已翻译</span>
  if (state === 'alone') return <Badge variant="outline">仅中文</Badge>
  return <Badge variant={state === 'failed' ? 'destructive' : 'secondary'}>{state === 'failed' ? '翻译失败' : '待翻译'}</Badge>
}

/** `onStale`: loads them again. */
export function WeatAdminTips({ kept, onStale, translating }: { kept: Kept<EditedTips>; onStale: () => void; translating: Translating }) {
  const { keep, trouble } = useKeeping('tips', kept.version)
  const [rows, setRows] = useState<Rows>(() => rowsOf(kept.value ?? PAGE_TIPS))
  const [isBusy, setIsBusy] = useState(false)
  const [locale, setLocale] = useState<Locale>(SOURCE_LOCALE)
  const [words, setWords] = useState('')
  const [show, setShow] = useState<Shown>('all')
  const [place, setPlace] = useState<Place | 'all'>('all')
  /** The line in the dialog; null: a new one. (It stays there while that closes.) */
  const [edited, setEdited] = useState<Row | null>(null)
  const [isEditing, setIsEditing] = useState(false)
  const changes = ALL_LOCALES.reduce((n, l) => n + rows[l].filter(isChanged).length, 0)
  useAskBeforeLeaving({ isLeft: changes > 0 })

  const { now } = translating
  const troubles = useMemo(() => new Map(now?.waiting.map((w) => [w.text, w.trouble])), [now])
  const isSource = locale === SOURCE_LOCALE
  const stateOf = ({ text, isSynced }: SourceTip): State => (!isSynced ? 'alone' : now?.said[text] ? 'said' : troubles.get(text) ? 'failed' : 'waiting')
  const typed = words.trim().toLowerCase()
  const isFound = (...texts: (string | undefined)[]) => !typed || texts.some((text) => text?.toLowerCase().includes(typed))
  const isAsked = (is: State | Origin, ...texts: (string | undefined)[]) => (show === 'all' || show === is) && isFound(...texts)
  const isPlaced = (row: Row) => place === 'all' || place === placeOf(row)
  const written = rows[locale].filter((row) => isPlaced(row) && (show === 'gone' ? row.isGone && isFound(row.text) : (!row.isGone || row.was) && isAsked(isSource ? stateOf(row) : 'own', row.text)))
  const synced = isSource ? [] : here(rows[SOURCE_LOCALE]).filter((row) => row.isSynced && isPlaced(row) && isAsked('synced', row.text, now?.said[row.text]?.[locale]))
  const count = here(rows[locale]).length + (isSource ? 0 : here(rows[SOURCE_LOCALE]).filter((row) => row.isSynced).length)

  const lines = usePages('tips', [...written, ...synced], TIPS_PAGE, [locale, show, typed].join('/'))
  const texts = here(rows[locale]).map((r) => r.text)

  const change = (id: number, to: Partial<Row>) => setRows((all) => ({ ...all, [locale]: all[locale].map((row) => (row.id === id ? { ...row, ...to } : row)) }))
  const remove = (row: Row) => (row.was ? change(row.id, { ...row.was, isGone: true }) : setRows((all) => ({ ...all, [locale]: all[locale].filter((r) => r.id !== row.id) })))
  const open = (row: Row | null) => (setEdited(row), setIsEditing(true))
  const save = async () => {
    setIsBusy(true)
    if (await keep(tipsIn(rows))) {
      setRows((all) => afterKeeping(all, rows))
      void translating.ask()
    }
    setIsBusy(false)
  }
  const languageSelect = (
    <Select
      items={LANGUAGES}
      value={locale}
      onValueChange={(l) => {
        if (!l) return
        setLocale(l)
        if ((l === SOURCE_LOCALE) !== isSource) setShow('all')
      }}
    >
      <SelectTrigger aria-label="语言" size="sm">
        <SelectValue />
      </SelectTrigger>
      <SelectContent className="shadcn" align="end">
        {LANGUAGES.map(({ value, label }) => (
          <SelectItem key={value} value={value}>
            {label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
  const shows = SHOWS[isSource ? 'source' : 'other']
  return (
    <div className="flex flex-col gap-4 lg:gap-6">
      <PageActions>
        {changes > 0 && (
          <>
            <Button variant="ghost" size="sm" disabled={isBusy} onClick={() => setRows((all) => rowsOf(tipsAsKept(all)))}>
              撤销
            </Button>
            <Button size="sm" disabled={isBusy} onClick={() => void save()}>
              保存 <span className="tabular-nums">{changes}</span> 项
            </Button>
          </>
        )}
      </PageActions>
      {trouble && (
        <FieldError className="flex items-center gap-3">
          {trouble === 'stale' ? '内容已在其他页面修改' : '保存失败'}
          {trouble === 'stale' && (
            <Button variant="outline" size="sm" onClick={onStale}>
              重新加载
            </Button>
          )}
        </FieldError>
      )}
      <div className="grid items-start gap-4 lg:gap-6 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="xl:order-2">
          <WeatAdminTranslation {...translating} />
        </div>
        {/* (Its lines wrap: the table never scrolls sideways, as it would for what a switch can be pressed by past its edge.) */}
        <Part
          className="**:data-[slot=table-container]:overflow-visible"
          name={
            <>
              文案 <span className="font-normal text-muted-foreground tabular-nums">{count}</span>
            </>
          }
          action={
            <div className="flex items-center gap-2">
              {languageSelect}
              <Button size="sm" disabled={here(rows[locale]).length >= TIPS_MAX} onClick={() => open(null)}>
                <Plus data-icon="inline-start" />
                添加
              </Button>
            </div>
          }
        >
          <div className="flex flex-wrap gap-2">
            <InputGroup className="min-w-40 flex-1">
              <InputGroupInput type="search" aria-label="搜索文案" placeholder="搜索文案" autoComplete="off" value={words} onChange={(e) => setWords(e.target.value)} />
              <InputGroupAddon>
                <Search />
              </InputGroupAddon>
            </InputGroup>
            <Select items={SHOWN_PLACES} value={place} onValueChange={(v) => v && setPlace(v)}>
              <SelectTrigger aria-label="位置">
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="shadcn" align="end">
                {SHOWN_PLACES.map(({ value, label }) => (
                  <SelectItem key={value} value={value}>
                    {label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select items={shows} value={show} onValueChange={(v) => v && setShow(v)}>
              <SelectTrigger aria-label={isSource ? '状态' : '来源'}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="shadcn" align="end">
                {shows.map(({ value, label }) => (
                  <SelectItem key={value} value={value}>
                    {label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          {lines.total ? (
            <Table className="max-sm:[&_:is(td,th)]:px-1">
              <TableHeader>
                <TableRow>
                  <TableHead className="pl-0!">文案</TableHead>
                  <TableHead className={isSource ? 'max-sm:hidden' : 'pr-0! text-right max-sm:hidden'}>{isSource ? '状态' : '来源'}</TableHead>
                  {isSource && <TableHead className="pr-0! text-right">同步</TableHead>}
                </TableRow>
              </TableHeader>
              <TableBody>
                {lines.rows.filter((row) => written.includes(row)).map((row) => {
                  const state = stateOf(row)
                  return (
                    <TableRow key={row.id}>
                      <TableCell className="w-full pl-0! whitespace-normal">
                        <span className="flex items-center gap-2">
                          <Changed edit={editOf(row)} />
                          {row.isGone ? (
                            <s className="min-w-0 py-1.5 wrap-anywhere text-muted-foreground">{row.text}</s>
                          ) : (
                            <button type="button" lang={locale} className="min-w-0 flex-1 rounded-md py-1.5 text-left wrap-anywhere outline-none focus-visible:ring-3 focus-visible:ring-ring/50" aria-label={`${row.text}：修改`} onClick={() => open(row)}>
                              {row.text}
                              {row.by && <span className="block text-xs text-muted-foreground">{PLACE_NAMES[row.by]}</span>}
                              {isSource && state !== 'said' && (
                                <span className="mt-1 block sm:hidden">
                                  <StateBadge state={state} />
                                </span>
                              )}
                            </button>
                          )}
                        </span>
                      </TableCell>
                      {row.isGone ? (
                        <TableCell colSpan={2} className="pr-0! text-right">
                          <Button variant="ghost" size="sm" disabled={texts.includes(row.text) || texts.length >= TIPS_MAX} onClick={() => change(row.id, { isGone: false })}>
                            {row.was ? '还原' : '恢复默认'}
                          </Button>
                        </TableCell>
                      ) : isSource ? (
                        <>
                          <TableCell className="max-sm:hidden">
                            <StateBadge state={state} />
                          </TableCell>
                          <TableCell className="pr-0! text-right">
                            <Switch aria-label={`同步至其他语言：${row.text}`} checked={row.isSynced} onCheckedChange={(to) => change(row.id, { isSynced: to })} />
                          </TableCell>
                        </>
                      ) : (
                        <TableCell className="pr-0! text-right max-sm:hidden">
                          <Badge variant="outline">仅此语言</Badge>
                        </TableCell>
                      )}
                    </TableRow>
                  )
                })}
                {lines.rows.filter((row) => synced.includes(row)).map((row) => {
                  const said = now?.said[row.text]?.[locale as OtherLocale]
                  return (
                    <TableRow key={row.id}>
                      <TableCell className="w-full pl-0! whitespace-normal">
                        <span lang={locale} className="block wrap-anywhere">
                          {said ?? <StateBadge state={stateOf(row)} />}
                        </span>
                        <span className="mt-0.5 block text-xs wrap-anywhere text-muted-foreground">
                          <span className="sm:hidden">同步自中文：</span>
                          {row.text}
                          {row.by && ` · ${PLACE_NAMES[row.by]}`}
                        </span>
                      </TableCell>
                      <TableCell className="pr-0! text-right max-sm:hidden">
                        <Badge variant="secondary">同步自中文</Badge>
                      </TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
          ) : (
            <p className="py-6 text-center text-sm text-muted-foreground">无符合条件的文案</p>
          )}
          <PageTurner of={lines} />
        </Part>
      </div>
      <Dialog open={isEditing} onOpenChange={setIsEditing}>
        {/* (High up on a phone, clear of the keyboard.) */}
        <DialogContent showCloseButton={false} className="shadcn max-h-[calc(100%-1rem)] overflow-y-auto max-sm:top-[max(1rem,env(safe-area-inset-top))] max-sm:translate-y-0 landscape-phone:top-2 landscape-phone:translate-y-0">
          <DialogTitle>{edited ? '修改文案' : '添加文案'}</DialogTitle>
          <TipForm
            key={edited?.id ?? 'new'}
            locale={locale}
            tip={edited}
            place={place === 'all' ? 'tip' : place}
            said={edited?.isSynced ? now?.said[edited.text] : undefined}
            others={here(rows[locale]).filter((row) => row.id !== edited?.id).map((row) => row.text)}
            onDone={(tip) => {
              if (edited) change(edited.id, tip)
              else setRows((all) => ({ ...all, [locale]: [{ ...tip, id: ++lastId, was: null, isGone: false }, ...all[locale]] }))
              setIsEditing(false)
            }}
            onRemove={edited && (!isSource || here(rows[locale]).length > 1) ? () => (remove(edited), setIsEditing(false)) : undefined}
          />
        </DialogContent>
      </Dialog>
    </div>
  )
}
const schemaOf = (locale: Locale, others: readonly string[]) =>
  z.object({
    text: z
      .string()
      .trim()
      .min(1, '请输入文案')
      .max(TIP_MAX[locale], `最多 ${TIP_MAX[locale]} 个字符`)
      .refine((text) => !text || text.length > TIP_MAX[locale] || isTip(text, locale), '不能换行')
      .refine((text) => !others.includes(text), '与已有文案重复'),
    isSynced: z.boolean(),
    place: z.custom<Place>(),
  })

/** One line: its text, where it is told and whether it is synced if it is Chinese, and what it is in the other languages, which is not changed here. */
function TipForm({ locale, tip, place, said, others, onDone, onRemove }: { locale: Locale; tip: SourceTip | null; /** A new one's. */ place: Place; said?: Said; others: readonly string[]; onDone: (tip: SourceTip) => void; onRemove?: () => void }) {
  const id = useId()
  const own = useRef<HTMLFormElement>(null)
  const isSource = locale === SOURCE_LOCALE
  const page = tip && pageTipOf(tip)
  const form = useForm({
    defaultValues: { text: tip?.text ?? '', isSynced: tip?.isSynced ?? isSource, place: !isSource ? 'tip' : tip ? placeOf(tip) : place },
    validators: { onSubmit: schemaOf(locale, others) },
    onSubmit: ({ value }) => onDone({ text: value.text.trim(), isSynced: value.isSynced, by: value.place === 'tip' ? undefined : value.place }),
  })
  // (A line is never of two: Enter is done, but for the one that ends a word being composed.)
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key !== 'Enter' || e.nativeEvent.isComposing || e.keyCode === 229) return
    e.preventDefault()
    own.current?.requestSubmit()
  }
  return (
    <form
      ref={own}
      noValidate
      className="flex flex-col gap-6"
      onSubmit={(e) => {
        e.preventDefault()
        void form.handleSubmit()
      }}
    >
      <FieldGroup className="gap-4">
        <form.Field name="text">
          {(field) => {
            const isInvalid = !field.state.meta.isValid
            return (
              <Field data-invalid={isInvalid} className="gap-1.5">
                <FieldLabel htmlFor={`${id}-text`}>{LOCALES[locale]}</FieldLabel>
                <InputGroup>
                  <InputGroupTextarea id={`${id}-text`} name={field.name} lang={locale} rows={2} autoComplete="off" className="min-h-0" aria-invalid={isInvalid} value={field.state.value} onBlur={field.handleBlur} onChange={(e) => field.handleChange(e.target.value)} onKeyDown={onKeyDown} />
                  <InputGroupAddon align="block-end">
                    <InputGroupText className="ml-auto text-xs tabular-nums">
                      {field.state.value.trim().length} / {TIP_MAX[locale]}
                    </InputGroupText>
                  </InputGroupAddon>
                </InputGroup>
                {isInvalid && <FieldError errors={field.state.meta.errors} />}
              </Field>
            )
          }}
        </form.Field>
        {isSource && (
          <form.Field name="place">
            {(field) => (
              <Field orientation="horizontal">
                <FieldLabel htmlFor={`${id}-place`} className="flex-1">
                  位置
                </FieldLabel>
                <Select items={PLACE_ITEMS} value={field.state.value} onValueChange={(v) => v && field.handleChange(v)}>
                  <SelectTrigger id={`${id}-place`}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="shadcn" align="end">
                    {PLACE_ITEMS.map(({ value, label }) => (
                      <SelectItem key={value} value={value}>
                        {label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
            )}
          </form.Field>
        )}
        {isSource && (
          <form.Field name="isSynced">
            {(field) => (
              <Field orientation="horizontal">
                <FieldLabel htmlFor={`${id}-synced`} className="flex-1">
                  同步至其他语言
                </FieldLabel>
                <Switch id={`${id}-synced`} name={field.name} checked={field.state.value} onCheckedChange={(isOn) => field.handleChange(isOn)} />
              </Field>
            )}
          </form.Field>
        )}
        {said && (
          <form.Subscribe selector={(s) => s.values.isSynced && s.values.text.trim() === tip?.text}>
            {(isStill) =>
              isStill && (
                <dl className="flex flex-col gap-2 rounded-xl bg-muted/50 px-3 py-2.5">
                  {OTHER_LOCALES.map((l) => (
                    <div key={l} className="grid grid-cols-[4.5rem_minmax(0,1fr)] gap-3">
                      <dt className="text-muted-foreground">{LOCALES[l]}</dt>
                      <dd lang={l} className="wrap-anywhere">
                        {said[l]}
                      </dd>
                    </div>
                  ))}
                </dl>
              )
            }
          </form.Subscribe>
        )}
      </FieldGroup>
      {page && (
        <form.Subscribe selector={({ values: v }) => isSameTip({ text: v.text.trim(), isSynced: v.isSynced, by: v.place === 'tip' ? undefined : v.place }, page)}>
          {(isPage) => (
            <Backs
              was={null}
              preset={isPage ? null : page.text}
              onUndo={() => form.reset()}
              onRestore={() => {
                form.setFieldValue('text', page.text)
                form.setFieldValue('isSynced', page.isSynced)
                form.setFieldValue('place', placeOf(page))
              }}
            />
          )}
        </form.Subscribe>
      )}
      <DialogFooter className="flex-row justify-end">
        {onRemove && (
          <Button type="button" variant="destructive" className="mr-auto" onClick={onRemove}>
            删除
          </Button>
        )}
        <DialogClose render={<Button type="button" variant="outline" />}>取消</DialogClose>
        <Button type="submit">{tip ? '确定' : '添加'}</Button>
      </DialogFooter>
    </form>
  )
}
