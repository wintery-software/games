import { type ReactNode, useCallback, useEffect, useRef, useState } from 'react'

import { PageActions } from '@/components/AdminShell'
import { when } from '@/components/Reports'
import { ALL_TIME, TimeRangePicker, useTimeRange } from '@/components/TimeRangePicker'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Part } from '@/components/WeatAdminParts'
import { NotLoaded } from '@/components/WeatAdminSection'
import { LOG_PAGE, type LogEntry, RESULTS, type Task, TASKS } from '@/shared/adminLog'
import { type TimeRange, timeText } from '@/shared/timeRange'

// What was done to Weat by its admins and by the site itself (worker/adminLog.ts), on its admin page (WeatAdmin.tsx), newest first.

export const Done = ({ result }: Pick<LogEntry, 'result'>) => result !== 'ok' && <Badge variant={result === null ? 'outline' : 'destructive'}>{result === null ? '未完成' : (RESULTS[result] ?? result)}</Badge>
export const By = ({ user }: Pick<LogEntry, 'user'>) => <span title={user.username ? `@${user.username}` : user.id}>{user.name ?? '已删除的账号'}</span>
/** `time`: only what was done then. `about`: only what was done to that account. */
export const askLog = async (task: Task | 'all', { time, before, about }: { time?: TimeRange | null; before?: number; about?: string } = {}) => {
  const asked = new URLSearchParams({ ...(task !== 'all' && { task }), ...(time && { time: timeText(time) }), ...(before && { before: `${before}` }), ...(about && { about }) })
  const res = await fetch(`/api/admin/log?${asked}`, { cache: 'no-store' }).catch(() => null)
  return res?.ok ? ((await res.json()) as { entries: LogEntry[] }).entries : null
}

type Paged<T> = { all: readonly T[]; isMore: boolean } | 'failed' | null
/** What is asked for so many at a time, newest first: anew each time it is come to. `ask`: from before that one on; null: it failed. */
export function usePages<T>(ask: (before?: T) => Promise<T[] | null>, size: number, isOpen: boolean) {
  const [paged, setPaged] = useState<Paged<T>>(null)
  const [isBusy, setIsBusy] = useState(false)
  const asks = useRef(0)
  const load = useCallback(
    async (before?: T) => {
      const no = ++asks.current
      setIsBusy(true)
      const got = await ask(before)
      // (Something else has been asked for since.)
      if (no !== asks.current) return
      setPaged((was) => (got ? { all: [...(before && was && was !== 'failed' ? was.all : []), ...got], isMore: got.length === size } : 'failed'))
      setIsBusy(false)
    },
    [ask, size],
  )
  useEffect(() => {
    if (isOpen) void load()
  }, [isOpen, load])
  return { paged, isBusy, load }
}
/** Such pages: `children`, all that has come of them, and the way to more. */
export function Pages<T>({ of: { paged, isBusy, load }, children }: { of: ReturnType<typeof usePages<T>>; children: (all: readonly T[]) => ReactNode }) {
  if (paged === 'failed') return <NotLoaded onAgain={() => void load()} />
  if (!paged) return null
  return (
    <>
      {paged.all.length ? children(paged.all) : <p className="py-6 text-center text-sm text-muted-foreground">暂无记录</p>}
      {paged.isMore && (
        <Button variant="outline" className="self-center" disabled={isBusy} onClick={() => void load(paged.all.at(-1))}>
          加载更多
        </Button>
      )}
    </>
  )
}

/** A table that is, on a phone, one thing under the other. */
export const STACKED = 'align-top max-md:flex max-md:flex-wrap max-md:items-center max-md:gap-x-3 max-md:py-2 max-md:*:p-0'
export const LogTable = ({ entries }: { entries: readonly LogEntry[] }) => (
  <Table>
    <TableHeader className="max-md:hidden">
      <TableRow>
        <TableHead className="pl-0">时间</TableHead>
        <TableHead>账号</TableHead>
        <TableHead>操作</TableHead>
        <TableHead className="w-full pr-0">内容</TableHead>
      </TableRow>
    </TableHeader>
    <TableBody>
      {entries.map((e) => (
        <TableRow key={e.id} className={STACKED}>
          <TableCell className="pl-0 text-muted-foreground tabular-nums max-md:order-3">{when(e.createdAt).slice(0, 16)}</TableCell>
          <TableCell className="max-md:order-2">
            <By user={e.user} />
          </TableCell>
          <TableCell className="font-medium max-md:order-1">
            <span className="inline-flex items-center gap-2">
              {TASKS[e.task] ?? e.task} <Done result={e.result} />
            </span>
          </TableCell>
          <TableCell className="pr-0 wrap-anywhere whitespace-normal max-md:order-4 max-md:basis-full">{e.detail}</TableCell>
        </TableRow>
      ))}
    </TableBody>
  </Table>
)

const CHOICES = [{ value: 'all', label: '全部操作' }, ...Object.entries(TASKS).map(([value, label]) => ({ value, label }))]
export function WeatAdminLog({ isOpen }: { isOpen: boolean }) {
  const [task, setTask] = useState<Task | 'all'>('all')
  const time = useTimeRange(ALL_TIME)
  const log = usePages(useCallback((before?: LogEntry) => askLog(task, { time, before: before?.id }), [task, time]), LOG_PAGE, isOpen)
  if (!log.paged) return null
  return (
    <>
      <PageActions>
        <TimeRangePicker offer={ALL_TIME} />
      </PageActions>
      <Part
        name="操作记录"
        action={
          <Select items={CHOICES} value={task} onValueChange={(v) => v && setTask(v as Task | 'all')}>
            <SelectTrigger aria-label="操作" size="sm">
              <SelectValue />
            </SelectTrigger>
            <SelectContent className="shadcn" align="end">
              {CHOICES.map(({ value, label }) => (
                <SelectItem key={value} value={value}>
                  {label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        }
      >
        <Pages of={log}>{(entries) => <LogTable entries={entries} />}</Pages>
      </Part>
    </>
  )
}
