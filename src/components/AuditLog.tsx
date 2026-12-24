import { type ReactNode, useEffect, useState } from 'react'
import { ArrowRight, ChevronsUpDown } from 'lucide-react'

import { AskedPages, useAskedPages } from '@/components/Pages'
import { when } from '@/components/Reports'
import { ALL_TIME, useTimeRange } from '@/components/TimeRangePicker'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { ACTIONS, AUDIT_PAGE, type AuditAsked, type AuditChoice, type AuditChoices, type AuditEntry, type AuditFilter, SOURCES, TASK_NAMES } from '@/shared/audit'
import type { Paged } from '@/shared/paging'
import { type TimeRange, timeText } from '@/shared/timeRange'
import { named } from '@/weat/say'
import { attributeText, objectText, typeText, valueText } from '@/weat/auditText'

// The audit log (worker/audit.ts), newest first, on the admin screens: what was changed at once stands together, with who
// changed it, when and why, and under it each attribute as it was and as it is.

/** Where it is asked for (Paged<AuditEntry>); `choices`: what there is to filter it by. */
export const auditPath = (asked: AuditAsked = {}, time: TimeRange | null = null, of: '' | '/choices' = '') => `/api/admin/log${of}?${new URLSearchParams({ ...asked, ...(time && { time: timeText(time) }) })}`
/** What was changed at once, one after another. */
export const togetherOf = (entries: readonly AuditEntry[]) =>
  entries.reduce<AuditEntry[][]>((all, e) => {
    const last = all.at(-1)
    if (last?.[0].request === e.request) last.push(e)
    else all.push([e])
    return all
  }, [])

export const Actor = ({ actor: { id, username, name } }: Pick<AuditEntry, 'actor'>) => <span title={username ? `@${username}` : id}>{name ?? TASK_NAMES[id] ?? '已删除的账号'}</span>
/** Which thing, and what of it. */
export const whatText = ({ type, object, objectName, attribute }: AuditEntry) => [[typeText(type), objectText(type, object, objectName)].filter(Boolean).join('：'), attributeText(type, attribute, object)] as const

type Chosen = Partial<Record<AuditFilter, AuditChoice>>
/** The filters of the page, each with what there is of it, given the others. */
const FILTERS: readonly { of: AuditFilter; name: string; label: (choice: AuditChoice, chosen: Chosen) => string }[] = [
  { of: 'actor', name: '操作者', label: ({ value, name }) => name ?? TASK_NAMES[value] ?? value },
  { of: 'type', name: '类型', label: ({ value }) => typeText(value) },
  { of: 'object', name: '对象', label: ({ value, type, name }) => objectText(type, value, name) },
  { of: 'attribute', name: '属性', label: ({ value, type }, { object }) => attributeText(type, value, object?.value) },
  { of: 'version', name: '版本', label: ({ value }) => value },
]
const askedBy = (chosen: Chosen): AuditAsked => Object.fromEntries(Object.entries(chosen).map(([of, { value }]) => [of, value]))

function Filter({ of, name, label, chosen, time, onChoose }: (typeof FILTERS)[number] & { chosen: Chosen; time: TimeRange | null; onChoose: (to: AuditChoice | null) => void }) {
  const [isOpen, setIsOpen] = useState(false)
  const [choices, setChoices] = useState<readonly AuditChoice[] | null>(null)
  useEffect(() => {
    if (!isOpen) return
    let isWanted = true
    setChoices(null)
    void fetch(auditPath(askedBy(chosen), time, '/choices'), { cache: 'no-store' })
      .then(async (res) => (res.ok ? ((await res.json()) as AuditChoices)[of] : []))
      .catch(() => [])
      .then((all) => isWanted && setChoices(all))
    return () => void (isWanted = false)
  }, [isOpen, of, chosen, time])
  const now = chosen[of]
  // (The versions are the newest first, as they come; the objects are under their types.)
  const inOrder = of === 'version' ? (choices ?? []) : named(choices ?? [], (c) => label(c, chosen))
  const byType = Map.groupBy(inOrder, (c) => (of === 'object' && !chosen.type ? typeText(c.type) : undefined))
  const listed = named([...byType], ([type]) => type ?? '')
  const choose = (to: AuditChoice | null) => (setIsOpen(false), onChoose(to))
  return (
    <Popover open={isOpen} onOpenChange={setIsOpen}>
      <PopoverTrigger render={<Button variant="outline" size="sm" className="max-w-60 font-normal" />}>
        <span className="text-muted-foreground">{name}</span>
        <span className="truncate">{now ? label(now, chosen) : '全部'}</span>
        <ChevronsUpDown className="text-muted-foreground" />
      </PopoverTrigger>
      <PopoverContent align="start" className="shadcn w-72 p-1">
        <Command>
          <CommandInput placeholder={`搜索${name}`} aria-label={`搜索${name}`} />
          <CommandList className="overscroll-contain">
            {choices && <CommandEmpty>无符合条件的{name}</CommandEmpty>}
            <CommandItem value="*" keywords={['全部']} data-checked={!now} onSelect={() => choose(null)}>
              全部
            </CommandItem>
            {listed.map(([type, all]) => (
              <CommandGroup key={type} heading={type} className="p-0">
                {all.map((c) => (
                  <CommandItem key={c.value} value={c.value} keywords={[label(c, chosen)]} data-checked={c.value === now?.value} onSelect={() => choose(c)}>
                    <span className="truncate">{label(c, chosen)}</span>
                  </CommandItem>
                ))}
              </CommandGroup>
            ))}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  )
}

/** `only`: of that alone, with no filters. `frame`: what it all stands in, given the filters. */
export function AuditLog({ isOpen = true, only, frame = (_, log) => log }: { isOpen?: boolean; only?: AuditAsked; frame?: (filters: ReactNode, log: ReactNode) => ReactNode }) {
  const time = useTimeRange(ALL_TIME)
  const [chosen, setChosen] = useState<Chosen>({})
  const log = useAskedPages<Paged<AuditEntry>>('log', auditPath(only ?? askedBy(chosen), time), AUDIT_PAGE, isOpen)
  const filters = (
    <div className="flex flex-wrap gap-2">
      {FILTERS.map((f) => (
        <Filter key={f.of} {...f} {...{ chosen, time }} onChoose={(to) => setChosen(({ [f.of]: _, ...rest }) => (to ? { ...rest, [f.of]: to } : rest))} />
      ))}
    </div>
  )
  return frame(filters, <AskedPages of={log}>{(entries) => <Changes entries={entries} />}</AskedPages>)
}
const Changes = ({ entries }: { entries: readonly AuditEntry[] }) => (
  <ul className="flex flex-col divide-y">
    {togetherOf(entries).map((all) => (
      <Change key={all[0].id} all={all} />
    ))}
  </ul>
)

const ROWS_SHOWN = 8
function Change({ all }: { all: readonly AuditEntry[] }) {
  const [isAll, setIsAll] = useState(false)
  const [{ at, actor, source, version, commit, reason }] = all
  return (
    <li className="flex flex-col gap-2 py-3 text-sm first:pt-0 last:pb-0">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="font-medium">
          <Actor actor={actor} />
        </span>
        {source !== 'page' && <Badge variant="outline">{SOURCES[source]}</Badge>}
        <span className="text-muted-foreground tabular-nums">{when(at).slice(0, 19)}</span>
        {(version || commit) && (
          <span className="ml-auto text-muted-foreground tabular-nums">
            {version} {commit && <code className="font-mono">{commit.slice(0, 8)}</code>}
          </span>
        )}
        <span className="basis-full wrap-anywhere">
          <span className="text-muted-foreground">原因：</span>
          {reason}
        </span>
      </div>
      <ul className="flex flex-col gap-x-4 gap-y-1.5 rounded-xl bg-muted/50 px-3 py-2.5 md:grid md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_auto_minmax(0,1fr)_auto]">
        {(isAll ? all : all.slice(0, ROWS_SHOWN)).map((e) => (
          <OneChange key={e.id} entry={e} />
        ))}
      </ul>
      {all.length > ROWS_SHOWN && !isAll && (
        <Button variant="ghost" size="sm" className="self-center" onClick={() => setIsAll(true)}>
          显示全部 {all.length} 项
        </Button>
      )}
    </li>
  )
}
function OneChange({ entry }: { entry: AuditEntry }) {
  const { type, object, attribute, before, after, action } = entry
  const [thing, of] = whatText(entry)
  return (
    <li className="contents max-md:flex max-md:flex-wrap max-md:items-start max-md:gap-x-2 max-md:not-last:border-b max-md:not-last:pb-1.5">
      <span className="wrap-anywhere max-md:basis-full">
        <span className="text-muted-foreground">{thing}</span> {of}
      </span>
      <Was className="text-muted-foreground max-md:max-w-[45%]" text={valueText(type, attribute, before, object)} />
      <ArrowRight aria-hidden className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
      <Was className="max-md:max-w-[45%]" text={valueText(type, attribute, after, object)} />
      <span className="text-muted-foreground max-md:ml-auto">{ACTIONS[action]}</span>
    </li>
  )
}
/** A value; a long one is shown whole when it is pressed. */
const LONG = 90
function Was({ text, className }: { text: string | null; className: string }) {
  const [isWhole, setIsWhole] = useState(false)
  const shown = `wrap-anywhere whitespace-pre-wrap tabular-nums ${className}`
  if (text === null) return <span className={`${shown} text-muted-foreground`}>—</span>
  if (text.length <= LONG && !text.includes('\n')) return <span className={shown}>{text}</span>
  return (
    <button type="button" aria-expanded={isWhole} className={`${shown} rounded-sm text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50 ${isWhole ? '' : 'line-clamp-3'}`} onClick={() => setIsWhole(!isWhole)}>
      {text}
    </button>
  )
}
