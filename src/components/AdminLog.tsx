import { AskedPages, useAskedPages } from '@/components/Pages'
import { when } from '@/components/Reports'
import { ALL_TIME, TimeRangePicker, useTimeRange } from '@/components/TimeRangePicker'
import { Badge } from '@/components/ui/badge'
import { Item, ItemContent, ItemDescription, ItemGroup, ItemTitle } from '@/components/ui/item'
import { LOG_PAGE, type LogEntry, RESULTS, TASKS } from '@/shared/adminLog'
import type { Paged } from '@/shared/paging'
import { timeText } from '@/shared/timeRange'

// What admins and the site itself have done (worker/adminLog.ts), newest first, on the admin screen (Admin.tsx).

export default function AdminLog() {
  const time = useTimeRange(ALL_TIME)
  const log = useAskedPages<Paged<LogEntry>>('log', `/api/admin/log?${new URLSearchParams({ ...(time && { time: timeText(time) }) })}`, LOG_PAGE, true)
  return (
    <div className="flex flex-col gap-4">
      <div className="flex">
        <TimeRangePicker offer={ALL_TIME} />
      </div>
      <AskedPages of={log}>
        {(entries) => (
          <ItemGroup className="gap-2">
            {entries.map(({ id, user, task, detail, result, createdAt }) => (
              <Item key={id} variant="outline" size="sm">
                <ItemContent>
                  <ItemTitle>
                    {TASKS[task] ?? task}
                    {result !== 'ok' && <Badge variant={result === null ? 'outline' : 'destructive'}>{result === null ? '未完成' : (RESULTS[result] ?? result)}</Badge>}
                  </ItemTitle>
                  <p className="break-words">{detail}</p>
                  <ItemDescription className="line-clamp-none">
                    {user.name ?? '已删除的账号'} <span className="font-mono">{user.username ? `@${user.username}` : user.id}</span>
                    <span className="block font-mono">{when(createdAt)}</span>
                  </ItemDescription>
                </ItemContent>
              </Item>
            ))}
          </ItemGroup>
        )}
      </AskedPages>
    </div>
  )
}
