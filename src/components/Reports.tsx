import { Fragment, useCallback, useEffect, useState } from 'react'

import { SCREENS } from '@/components/nav'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardAction, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { REPORT_KINDS, REPORTS_PAGE, type ReportRead } from '@/shared/report'

// The reports of problems players met in the games (遇到问题, ReportProblem.tsx; worker/reports.ts), newest first,
// on the admin screen (Admin.tsx): each with the player's words and kinds, then key: value lines on the account, the
// device, how smoothly it drew, its network and where in the game they were, and all the page sent, to open. Each may be marked dealt with.

type Shown = 'open' | 'all'
type State = { reports: ReportRead[]; isMore: boolean } | 'failed' | null


const when = (ms: number) => new Date(ms).toLocaleString('zh-CN', { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })

/** A value as shown after its key: a list joined, a table as compact JSON, anything else as it is. */
function shown(v: unknown): string {
  if (Array.isArray(v)) return v.map(shown).join(', ')
  if (typeof v === 'object' && v !== null) return JSON.stringify(v)
  return String(v)
}

/** A table's entries, one a line, leaving out those it has no value for: the keys dimmed in a column of their own,
 * the values beside them, a long one wrapping within its column. */
function Pairs({ of }: { of: Record<string, unknown> }) {
  const entries = Object.entries(of).filter(([, v]) => v !== null && v !== undefined && v !== '')
  if (!entries.length) return <dd className="font-mono text-foreground">—</dd>
  return (
    <dd className="grid min-w-0 grid-cols-[max-content_minmax(0,1fr)] gap-x-3 font-mono">
      {entries.map(([k, v]) => (
        <Fragment key={k}>
          <span className="text-muted-foreground">{k}</span>
          <span className="break-words text-foreground">{shown(v)}</span>
        </Fragment>
      ))}
    </dd>
  )
}

/** The few things on the device that say most of it; all of it is in 详细信息. */
const DEVICE_SHOWN = ['platform', 'platformVersion', 'model', 'browsers', 'screen', 'viewport', 'gpu', 'inputs']

function ReportCard({ report, onDone }: { report: ReportRead; onDone: (isDone: boolean) => Promise<void> }) {
  const [isOpen, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const { facts } = report
  const { screen: _s, name, ...game } = facts.game as { screen?: string; name?: string } & Record<string, unknown>
  const frames = facts.frames
  return (
    <Card size="sm">
      <CardHeader>
        <CardTitle>{name ?? SCREENS[report.screen]?.name ?? report.screen}</CardTitle>
        <CardDescription>{when(report.createdAt)}</CardDescription>
        <CardAction>
          <Button
            variant={report.isDone ? 'outline' : 'default'}
            size="sm"
            disabled={busy}
            onClick={async () => {
              setBusy(true)
              await onDone(!report.isDone).finally(() => setBusy(false))
            }}
          >
            {report.isDone ? '标为未处理' : '标为已处理'}
          </Button>
        </CardAction>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        {(report.isDone || report.kinds.length > 0) && (
          <div className="flex flex-wrap gap-1.5">
            {report.isDone && <Badge variant="outline">已处理</Badge>}
            {report.kinds.map((k) => (
              <Badge key={k} variant="secondary">
                {REPORT_KINDS[k]}
              </Badge>
            ))}
          </div>
        )}
        {report.text && <p className="whitespace-pre-wrap">{report.text}</p>}
        <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm text-muted-foreground">
          <dt>账号</dt>
          <Pairs of={{ name: report.user.name, id: report.user.id }} />
          <dt>设备</dt>
          <Pairs of={Object.fromEntries(DEVICE_SHOWN.map((k) => [k, facts.device[k]]))} />
          <dt>帧时间</dt>
          <Pairs of={frames ?? {}} />
          <dt>网络</dt>
          <Pairs of={{ ip: report.ip, ...report.network }} />
          <dt>游戏</dt>
          <Pairs of={game} />
          {facts.errors.length > 0 && (
            <>
              <dt>错误</dt>
              <dd className="min-w-0 font-mono break-words text-foreground">{facts.errors[facts.errors.length - 1].message}{facts.errors.length > 1 ? `（共 ${facts.errors.length} 条）` : ''}</dd>
            </>
          )}
        </dl>
        {isOpen && <pre className="max-h-96 overflow-auto rounded-md bg-muted p-3 text-xs leading-relaxed">{JSON.stringify(facts, null, 2)}</pre>}
      </CardContent>
      <CardFooter>
        <Button variant="ghost" size="sm" onClick={() => setOpen((o) => !o)}>
          {isOpen ? '收起详细信息' : '详细信息'}
        </Button>
      </CardFooter>
    </Card>
  )
}

/** The reports, newest first, those not dealt with yet or all, REPORTS_PAGE at a time (worker/reports.ts). */
export default function Reports() {
  const [shown, setShown] = useState<Shown>('open')
  const [state, setState] = useState<State>(null)
  const [busy, setBusy] = useState(false)

  const load = useCallback(
    async (before?: number) => {
      setBusy(true)
      try {
        const res = await fetch(`/api/reports?${shown === 'open' ? 'open=1&' : ''}${before ? `before=${before}` : ''}`, { cache: 'no-store' })
        if (!res.ok) return setState('failed')
        const { reports } = (await res.json()) as { reports: ReportRead[] }
        setState((s) => ({ reports: [...(before && s && typeof s === 'object' ? s.reports : []), ...reports], isMore: reports.length === REPORTS_PAGE }))
      } catch {
        setState('failed')
      } finally {
        setBusy(false)
      }
    },
    [shown],
  )
  useEffect(() => {
    void load()
  }, [load])

  const done = async (r: ReportRead, isDone: boolean) => {
    const res = await fetch(`/api/reports/${r.id}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ isDone }) })
    if (!res.ok) return
    setState((s) => (s && typeof s === 'object' ? { ...s, reports: s.reports.map((x) => (x.id === r.id ? { ...x, isDone } : x)) } : s))
  }

  const list = state && typeof state === 'object' ? state : null
  return (
    <div className="flex flex-col gap-4">
      <Tabs value={shown} onValueChange={(v) => setShown(v as Shown)}>
        <TabsList>
          <TabsTrigger value="open">未处理</TabsTrigger>
          <TabsTrigger value="all">全部</TabsTrigger>
        </TabsList>
      </Tabs>
      {state === 'failed' && (
        <div className="flex flex-col items-start gap-3">
          <p className="text-muted-foreground">加载失败</p>
          <Button variant="outline" onClick={() => void load()}>
            重试
          </Button>
        </div>
      )}
      {list && list.reports.length === 0 && <p className="text-muted-foreground">{shown === 'open' ? '没有未处理的反馈' : '暂无反馈'}</p>}
      {list?.reports.map((r) => <ReportCard key={r.id} report={r} onDone={(isDone) => done(r, isDone)} />)}
      {list?.isMore && (
        <Button variant="outline" disabled={busy} onClick={() => void load(list.reports[list.reports.length - 1].id)}>
          加载更多
        </Button>
      )}
    </div>
  )
}
