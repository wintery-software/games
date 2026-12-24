import { useCallback, useEffect, useState } from 'react'

import { when } from '@/components/Reports'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Part } from '@/components/WeatAdminParts'
import { NotLoaded } from '@/components/WeatAdminSection'
import { LOG_PAGE, type LogEntry, RESULTS, type Task, TASKS } from '@/shared/adminLog'

// What was done to Weat by its admins and by the site itself (worker/adminLog.ts), on its admin page (WeatAdmin.tsx), newest first.

export const Done = ({ result }: Pick<LogEntry, 'result'>) => result !== 'ok' && <Badge variant={result === null ? 'outline' : 'destructive'}>{result === null ? '未完成' : (RESULTS[result] ?? result)}</Badge>
export const By = ({ user }: Pick<LogEntry, 'user'>) => <span title={user.username ? `@${user.username}` : user.id}>{user.name ?? '已删除的账号'}</span>
export const askLog = async (task: Task | 'all', before?: number) => {
  const asked = new URLSearchParams({ ...(task !== 'all' && { task }), ...(before && { before: `${before}` }) })
  const res = await fetch(`/api/admin/log?${asked}`, { cache: 'no-store' }).catch(() => null)
  return res?.ok ? ((await res.json()) as { entries: LogEntry[] }).entries : null
}

const CHOICES = [{ value: 'all', label: '全部操作' }, ...Object.entries(TASKS).map(([value, label]) => ({ value, label }))]
export function WeatAdminLog({ isOpen }: { isOpen: boolean }) {
  const [task, setTask] = useState<Task | 'all'>('all')
  const [log, setLog] = useState<{ entries: readonly LogEntry[]; isMore: boolean } | 'failed' | null>(null)
  const [isBusy, setIsBusy] = useState(false)
  const load = useCallback(
    async (before?: number) => {
      setIsBusy(true)
      const got = await askLog(task, before)
      setLog((was) => (got ? { entries: [...(before && was && was !== 'failed' ? was.entries : []), ...got], isMore: got.length === LOG_PAGE } : 'failed'))
      setIsBusy(false)
    },
    [task],
  )
  // (Asked for anew each time it is come to: what was done on the other pages is in it.)
  useEffect(() => {
    if (isOpen) void load()
  }, [isOpen, load])
  if (log === 'failed') return <NotLoaded onAgain={() => void load()} />
  if (!log) return null
  return (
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
      {log.entries.length ? (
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
            {log.entries.map((e) => (
              // (On a phone, one under the other.)
              <TableRow key={e.id} className="align-top max-md:flex max-md:flex-wrap max-md:items-center max-md:gap-x-3 max-md:py-2 max-md:*:p-0">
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
      ) : (
        <p className="py-6 text-center text-sm text-muted-foreground">暂无记录</p>
      )}
      {log.isMore && (
        <Button variant="outline" className="self-center" disabled={isBusy} onClick={() => void load(log.entries.at(-1)!.id)}>
          加载更多
        </Button>
      )}
    </Part>
  )
}
