import { useCallback, useEffect, useState } from 'react'

import { when } from '@/components/Reports'
import { ALL_TIME, TimeRangePicker, useTimeRange } from '@/components/TimeRangePicker'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Item, ItemContent, ItemDescription, ItemGroup, ItemTitle } from '@/components/ui/item'
import { LOG_PAGE, type LogEntry, RESULTS, TASKS } from '@/shared/adminLog'
import { timeText } from '@/shared/timeRange'

// What admins and the site itself have done (worker/adminLog.ts), newest first, on the admin screen (Admin.tsx).

type State = { entries: LogEntry[]; isMore: boolean } | 'failed' | null

export default function AdminLog() {
  const time = useTimeRange(ALL_TIME)
  const [state, setState] = useState<State>(null)
  const [busy, setBusy] = useState(false)
  const load = useCallback(async (before?: number) => {
    setBusy(true)
    try {
      const res = await fetch(`/api/admin/log?${new URLSearchParams({ ...(time && { time: timeText(time) }), ...(before && { before: `${before}` }) })}`, { cache: 'no-store' })
      if (!res.ok) return setState('failed')
      const { entries } = (await res.json()) as { entries: LogEntry[] }
      setState((s) => ({ entries: [...(before && s && s !== 'failed' ? s.entries : []), ...entries], isMore: entries.length === LOG_PAGE }))
    } catch {
      setState('failed')
    } finally {
      setBusy(false)
    }
  }, [time])
  useEffect(() => {
    void load()
  }, [load])

  if (state === 'failed')
    return (
      <div className="flex flex-col items-start gap-3">
        <p className="text-muted-foreground">加载失败</p>
        <Button variant="outline" onClick={() => void load()}>
          重试
        </Button>
      </div>
    )
  if (!state) return null
  return (
    <div className="flex flex-col gap-4">
      <div className="flex">
        <TimeRangePicker offer={ALL_TIME} />
      </div>
      {state.entries.length === 0 && <p className="text-muted-foreground">暂无记录</p>}
      <ItemGroup className="gap-2">
        {state.entries.map(({ id, user, task, detail, result, createdAt }) => (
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
      {state.isMore && (
        <Button variant="outline" disabled={busy} onClick={() => void load(state.entries[state.entries.length - 1].id)}>
          加载更多
        </Button>
      )}
    </div>
  )
}
