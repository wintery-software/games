import { type ReactNode, useCallback, useEffect, useRef, useState } from 'react'
import { cn } from 'cn'

import { sendAdmin } from '@/components/AuditReason'
import { AskedPages, useAskedPages } from '@/components/Pages'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog'
import { FieldError } from '@/components/ui/field'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import { DIALOG } from '@/components/WeatAdminAssets'
import { Part, Tells, useNow } from '@/components/WeatAdminParts'
import { countText, msText } from '@/components/WeatAdminPerformanceChart'
import { Big, Countdown } from '@/components/WeatAdminTranslation'
import { cannotRepair, checksText, mayRepairAct, type Repair, REPAIR_STATES, type RepairAct, type RepairRun, REPAIRS_PAGE, type RepairsNow, type RepairState, STALL_NAMES, type StallOf, USD_A_DAY } from '@/weat/repairs'

// What went wrong on the server and the pages, and its repair at night, on the performance page (WeatAdminPerformance.tsx;
// worker/weatRepairs.ts): when it runs and what it may cost, and of each issue its cause, what was changed for it and how that
// was checked, for an admin to put on the test server or not.

const ASK = '/api/weat/repairs'
const LOOK_MS = 15_000
/** The script asks every minute but while it works: not heard of for longer with nothing in hand, it does not run. */
const SCRIPT_GONE_MS = 5 * 60_000

const usdText = (usd: number) => `$${usd.toFixed(2)}`
const atText = new Intl.DateTimeFormat('zh-CN', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
const wentText = ({ endedAt, found, usd }: RepairRun) => (endedAt === null ? '运行中' : `问题 ${found} 种，费用 ${usdText(usd)}`)

export function WeatAdminRepairs({ isOpen }: { isOpen: boolean }) {
  const all = useAskedPages<RepairsNow>('repairs', ASK, REPAIRS_PAGE, isOpen, LOOK_MS)
  const { answer, reload } = all
  const behind = useRef(0)
  const now = answer && answer !== 'failed' ? answer : null
  useEffect(() => void (now && (behind.current = now.now - Date.now())), [now])
  const [hasFailed, setHasFailed] = useState(false)
  const send = useCallback(
    async (path: string, body: object, method?: 'PUT') => {
      const res = await sendAdmin(`${ASK}${path}`, body, { method })
      if (res === undefined) return
      setHasFailed(!res?.ok)
      await reload()
    },
    [reload],
  )
  const isRunning = !!now?.last && now.last.endedAt === null
  return (
    <Part
      name="自动修复"
      action={
        now && (
          <Button size="sm" variant="outline" disabled={isRunning || now.isAsked} onClick={() => void send('/run', {})}>
            {isRunning ? '运行中' : now.isAsked ? '等待运行' : '立即运行'}
          </Button>
        )
      }
    >
      {hasFailed && <FieldError>操作失败</FieldError>}
      {now && <Plan {...{ now, behind, isRunning, send }} />}
      <AskedPages of={all}>
        {(rows) => (
          <ul className="flex flex-col divide-y border-y">
            {rows.map((r) => (
              <One key={r.id} repair={r} onAct={(act) => send(`/${r.id}`, { act })} />
            ))}
          </ul>
        )}
      </AskedPages>
    </Part>
  )
}

type Send = (path: string, body: object, method?: 'PUT') => Promise<void>
/** When it runs, how it last went, and what it may cost. */
function Plan({ now: { isOn, usdADay, usdToday, nextAt, last, seenAt }, behind, isRunning, send }: { now: RepairsNow; behind: { current: number }; isRunning: boolean; send: Send }) {
  const at = useNow(30_000)
  const set = (to: { isOn?: boolean; usdADay?: number }) => void send('/plan', { isOn, usdADay, ...to }, 'PUT')
  const most = USD_A_DAY.map((n) => ({ value: n as number, label: `$${n}` }))
  return (
    <div className="grid gap-x-8 gap-y-4 md:grid-cols-2">
      <div className="flex flex-col gap-4">
        <dl className="flex flex-wrap gap-x-8 gap-y-3">
          <Big name="距离下一次运行">{nextAt === null ? '已关闭' : <Countdown at={nextAt} behind={behind} />}</Big>
          <Big name="今日费用">
            {usdText(usdToday)} <span className="text-sm font-normal text-muted-foreground">/ ${usdADay}</span>
          </Big>
        </dl>
        {last?.told && <p className="text-sm text-muted-foreground">{last.told}</p>}
      </div>
      <div className="flex flex-col gap-2 text-sm">
        <div className="flex items-center justify-between gap-3">
          <span className="text-muted-foreground">每日夜间运行</span>
          <Switch aria-label="每日夜间运行" checked={isOn} onCheckedChange={(to) => set({ isOn: to })} />
        </div>
        <div className="flex items-center justify-between gap-3">
          <span className="text-muted-foreground">每日费用上限</span>
          <Select value={usdADay} items={most} onValueChange={(to) => to && set({ usdADay: to })}>
            <SelectTrigger aria-label="每日费用上限" size="sm">
              <SelectValue />
            </SelectTrigger>
            <SelectContent className="shadcn" align="end">
              {most.map(({ value, label }) => (
                <SelectItem key={value} value={value}>
                  {label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <Tells name="上次运行">{last ? atText.format(last.begunAt) : '尚未运行'}</Tells>
        {last && <Tells name="上次结果">{wentText(last)}</Tells>}
        <Tells name="修复程序">{isRunning || (seenAt && at - seenAt < SCRIPT_GONE_MS) ? '已连接' : '未连接'}</Tells>
      </div>
    </div>
  )
}

const VARIANTS: Record<RepairState, 'default' | 'secondary' | 'outline'> = { ready: 'default', approved: 'secondary', making: 'secondary', waiting: 'outline', unfixed: 'outline', live: 'outline', dropped: 'outline' }
const ACTS: { act: RepairAct; name: string; variant: 'default' | 'outline' | 'ghost' }[] = [
  { act: 'drop', name: '放弃', variant: 'ghost' },
  { act: 'again', name: '重新修复', variant: 'outline' },
  { act: 'approve', name: '确认更新', variant: 'default' },
]
/** Words with what is of the code between backticks. */
const Said = ({ children }: { children: string }) =>
  children.split(/`([^`\n]+)`/).map((s, i) =>
    i % 2 ? (
      <code key={i} className="rounded bg-muted px-1 py-0.5 font-mono text-xs">
        {s}
      </code>
    ) : (
      s
    ),
  )

function One({ repair: r, onAct }: { repair: Repair; onAct: (act: RepairAct) => Promise<void> }) {
  const [isBusy, setIsBusy] = useState(false)
  const [isShown, setIsShown] = useState(false)
  const { issue } = r
  const isStall = issue.kind === 'stall'
  const rows: [name: string, value: ReactNode][] = [
    ...(r.cause ? [['原因', <Said key="cause">{r.cause}</Said>] as [string, ReactNode]] : []),
    ...(r.change ? [['修改', <Said key="change">{r.change}</Said>] as [string, ReactNode]] : []),
    ...(r.checks ? [['检查', <Checked key="checks" repair={r} />] as [string, ReactNode]] : []),
    ...(r.told ? [['说明', r.told] as [string, ReactNode]] : []),
    ...(r.usd ? [['费用', usdText(r.usd)] as [string, ReactNode]] : []),
  ]
  const acts = ACTS.filter(({ act }) => mayRepairAct(act, r.state) && (act !== 'again' || !cannotRepair(issue)))
  return (
    <li className="flex flex-col gap-2 py-3 text-sm">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <Badge variant={VARIANTS[r.state]}>{REPAIR_STATES[r.state]}</Badge>
        <span className="font-medium">{isStall ? '停顿' : issue.side === 'browser' ? '页面错误' : '服务器错误'}</span>
        {isStall ? <span>{STALL_NAMES[issue.place as StallOf]}</span> : <code className="font-mono text-xs">{issue.place}</code>}
        <span className="text-muted-foreground tabular-nums">
          {countText(issue.n)} 次{isStall && `，最长 ${msText(issue.mostMs)}，累计 ${msText(issue.lostMs)}`}
        </span>
        <span className="ml-auto text-muted-foreground tabular-nums">{atText.format(issue.lastAt)}</span>
      </div>
      {issue.text && <code className="line-clamp-3 font-mono text-xs wrap-anywhere text-muted-foreground">{issue.text}</code>}
      {rows.length > 0 && (
        <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1">
          {rows.map(([name, value]) => (
            <div key={name} className="contents">
              <dt className="text-muted-foreground">{name}</dt>
              <dd className="wrap-anywhere">{value}</dd>
            </div>
          ))}
        </dl>
      )}
      {(acts.length > 0 || r.hasDiff) && (
        <div className="flex flex-wrap gap-2">
          {r.hasDiff && (
            <Button size="sm" variant="outline" onClick={() => setIsShown(true)}>
              查看修改（{r.files.length} 个文件）
            </Button>
          )}
          <div className="ml-auto flex gap-2">
            {acts.map(({ act, name, variant }) => (
              <Button key={act} size="sm" variant={variant} disabled={isBusy} onClick={() => (setIsBusy(true), void onAct(act).finally(() => setIsBusy(false)))}>
                {name}
              </Button>
            ))}
          </div>
        </div>
      )}
      {isShown && <Diff repair={r} onClose={() => setIsShown(false)} />}
    </li>
  )
}
const Checked = ({ repair: { checks } }: { repair: Repair }) => (
  <>
    <span className={cn((!checks!.isTyped || checks!.broken.length > 0) && 'text-danger')}>{checksText(checks!)}</span>
    {checks!.broken.map((t) => (
      <code key={t} className="block font-mono text-xs text-muted-foreground">
        {t}
      </code>
    ))}
  </>
)

/** The change, line by line, a file after another. */
function Diff({ repair: { id, changedAt }, onClose }: { repair: Repair; onClose: () => void }) {
  const [diff, setDiff] = useState<string | null>(null)
  const [hasFailed, setHasFailed] = useState(false)
  useEffect(() => {
    void fetch(`${ASK}/${id}/diff`, { cache: 'no-store' })
      .then(async (res) => (res.ok ? setDiff(await res.text()) : setHasFailed(true)))
      .catch(() => setHasFailed(true))
  }, [id, changedAt])
  return (
    <Dialog open onOpenChange={(is) => !is && onClose()}>
      <DialogContent className={cn(DIALOG, 'sm:max-w-4xl')}>
        <DialogTitle>修改内容</DialogTitle>
        {hasFailed && <FieldError>加载失败</FieldError>}
        {diff && filesIn(diff).map(({ file, lines }) => (
          <section key={file} className="min-w-0">
            <h3 className="mb-1 font-mono text-xs font-medium wrap-anywhere">{file}</h3>
            <pre className="overflow-x-auto rounded-xl bg-muted/50 py-2 font-mono text-xs leading-5">
              <code className="block w-max min-w-full">
                {lines.map((l, i) => (
                  <span key={i} className={cn('block px-3', l.startsWith('+') ? 'bg-good/15' : l.startsWith('-') ? 'bg-danger/15' : l.startsWith('@@') && 'text-muted-foreground')}>
                    {l || ' '}
                  </span>
                ))}
              </code>
            </pre>
          </section>
        ))}
      </DialogContent>
    </Dialog>
  )
}
/** A diff of git's, by its files, without what it says of each but the lines. */
export const filesIn = (diff: string) =>
  diff.split(/^diff --git /m).slice(1).map((one) => {
    const lines = one.replace(/\n$/, '').split('\n')
    const from = lines.findIndex((l) => l.startsWith('@@'))
    return { file: lines[0].replace(/^.* b\//, ''), lines: from < 0 ? [] : lines.slice(from) }
  })
