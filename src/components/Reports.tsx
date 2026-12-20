import { useCallback, useEffect, useState } from 'react'

import { SCREENS } from '@/components/nav'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardAction, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { REPORT_KINDS, REPORTS_PAGE, type ReportRead } from '@/shared/report'

// The reports of problems players met in the games (遇到问题, ReportProblem.tsx; worker/reports.ts), newest first,
// on the admin screen (Admin.tsx): each with the player's words and kinds, a line on the device and how smoothly it drew,
// where in the game they were, and all the page sent, to open. Each may be marked dealt with.

type Shown = 'open' | 'all'
type State = { reports: ReportRead[]; isMore: boolean } | 'failed' | null


const when = (ms: number) => new Date(ms).toLocaleString('zh-CN', { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })

/** A thing the page sent, in a line: a value as it is, a list joined, a table of a few values as key: value. */
function line(v: unknown): string {
  if (v === null || v === undefined) return '—'
  if (Array.isArray(v)) return v.map(line).join(', ')
  if (typeof v === 'object') return Object.entries(v).map(([k, x]) => `${k}: ${line(x)}`).join(', ')
  return String(v)
}

/** The device in a line: its system and model, browser, screen, graphics card. */
function deviceLine(d: Record<string, unknown>) {
  const screen = d.screen as { w: number; h: number; dpr: number } | undefined
  const browser = (d.browsers as string[] | null)?.find((b) => !/Not.?A.?Brand|Chromium/i.test(b))
  return [d.platform, d.platformVersion, d.model, browser, screen && `${screen.w}×${screen.h} @${screen.dpr}x`, d.gpu].filter(Boolean).join(' · ')
}

/** The address and what Cloudflare knew of its network, on one line. */
function networkLine(ip: string | null, n: ReportRead['network']) {
  const place = [n.city, n.region, n.country].filter(Boolean).join(', ')
  const carrier = n.asOrganization ? `${n.asOrganization}${n.asn ? ` (AS${n.asn})` : ''}` : n.asn ? `AS${n.asn}` : ''
  return [ip, carrier, place, n.colo, n.httpProtocol, n.clientTcpRtt ? `RTT ${n.clientTcpRtt} ms` : ''].filter(Boolean).join(' · ') || '—'
}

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
        <CardDescription>
          {report.isDone ? '已处理 · ' : ''}
          {when(report.createdAt)} · {report.user.name}
        </CardDescription>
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
        {report.kinds.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {report.kinds.map((k) => (
              <Badge key={k} variant="secondary">
                {REPORT_KINDS[k]}
              </Badge>
            ))}
          </div>
        )}
        {report.text && <p className="whitespace-pre-wrap">{report.text}</p>}
        <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm text-muted-foreground">
          <dt>设备</dt>
          <dd className="min-w-0 font-mono break-words text-foreground">{deviceLine(facts.device)}</dd>
          <dt>帧时间</dt>
          <dd className="font-mono text-foreground">{frames ? `中位 ${frames.medianMs} ms，95% ${frames.p95Ms} ms，最长 ${frames.worstMs} ms，超过 50 ms ${frames.over50Ms} 帧 / ${frames.count} 帧` : '—'}</dd>
          <dt>网络</dt>
          <dd className="min-w-0 font-mono break-words text-foreground">{networkLine(report.ip, report.network)}</dd>
          <dt>游戏</dt>
          <dd className="min-w-0 font-mono break-words text-foreground">{line(game)}</dd>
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
