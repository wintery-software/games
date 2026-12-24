import { useState } from 'react'

import { PageActions } from '@/components/AdminShell'
import { AskedPages, useAskedPages } from '@/components/Pages'
import { when } from '@/components/Reports'
import { ALL_TIME, TimeRangePicker, useTimeRange } from '@/components/TimeRangePicker'
import { Badge } from '@/components/ui/badge'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Part } from '@/components/WeatAdminParts'
import { LOG_PAGE, type LogEntry, RESULTS, type Task, TASKS } from '@/shared/adminLog'
import type { Paged } from '@/shared/paging'
import { type TimeRange, timeText } from '@/shared/timeRange'

// What was done to Weat by its admins and by the site itself (worker/adminLog.ts), on its admin page (WeatAdmin.tsx), newest first.

export const Done = ({ result }: Pick<LogEntry, 'result'>) => result !== 'ok' && <Badge variant={result === null ? 'outline' : 'destructive'}>{result === null ? '未完成' : (RESULTS[result] ?? result)}</Badge>
export const By = ({ user }: Pick<LogEntry, 'user'>) => <span title={user.username ? `@${user.username}` : user.id}>{user.name ?? '已删除的账号'}</span>
/** Where the log is asked for. `time`: only what was done then. `about`: only what was done to that account. */
export const logPath = (task: Task | 'all', { time, about }: { time?: TimeRange | null; about?: string } = {}) =>
  `/api/admin/log?${new URLSearchParams({ ...(task !== 'all' && { task }), ...(time && { time: timeText(time) }), ...(about && { about }) })}`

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
  const log = useAskedPages<Paged<LogEntry>>('log', logPath(task, { time }), LOG_PAGE, isOpen)
  if (!log.answer) return null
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
        <AskedPages of={log}>{(entries) => <LogTable entries={entries} />}</AskedPages>
      </Part>
    </>
  )
}
