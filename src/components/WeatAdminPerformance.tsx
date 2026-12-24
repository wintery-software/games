import { type ReactNode, useCallback, useEffect, useState } from 'react'
import { cn } from 'cn'

import { PageActions } from '@/components/AdminShell'
import { type TimeOffer, TimeRangePicker, useTimeRange } from '@/components/TimeRangePicker'
import { Badge } from '@/components/ui/badge'
import { LandNow, usePart } from '@/components/WeatAdminLand'
import { Figure, Figures, Leveled, Part, Tells, Unknown, useNow } from '@/components/WeatAdminParts'
import { bytesText, countText, LineOf, msText, percentText } from '@/components/WeatAdminPerformanceChart'
import { Events } from '@/components/WeatAdminPerformanceEvents'
import { WeatAdminRepairs } from '@/components/WeatAdminRepairs'
import { type Cloud, WeatAdminUsage } from '@/components/WeatAdminUsage'
import { NotAdmin, NotLoaded } from '@/components/WeatAdminSection'
import { DAY_MS, timeText } from '@/shared/timeRange'
import { HEAP_MOST, HOURS_KEPT_DAYS, levelOf, type Performance, type Point, STALL_MS, TICK_MS } from '@/weat/performance'

// How the server that runs the world does (worker/weatPerformance.ts), on Weat's admin page (WeatAdmin.tsx): what it
// measured of itself, now and over the last days, and what the Cloudflare account has used of its quotas. What cannot
// be known where the server runs is told to be so.

const TIME: TimeOffer = { first: { name: '实时' }, keptDays: HOURS_KEPT_DAYS }
/** Asked for again so often: as the world goes on, and otherwise. (To ask keeps the world loaded, which counts on Cloudflare.) */
const LIVE_MS = 5000
const ELSE_MS = 60_000
const USAGE_MS = 5 * 60_000

/** Asks for something as the page is opened, then again and again while it is looked at. `after`: how long from one answer to the next. */
function useAsked<T>(url: string, isOpen: boolean, after: (got: T | null) => number) {
  const [got, setGot] = useState<{ url: string; value: T } | null>(null)
  const [trouble, setTrouble] = useState<'failed' | 'stranger' | null>(null)
  const [asks, setAsks] = useState(0)
  useEffect(() => {
    if (!isOpen) return
    let timer = 0
    let isOver = false
    const ask = async () => {
      clearTimeout(timer)
      if (document.hidden) return
      const res = await fetch(url, { cache: 'no-store' }).catch(() => null)
      const value = res?.ok ? ((await res.json()) as T) : null
      if (isOver) return
      setTrouble(value ? null : res?.status === 403 ? 'stranger' : 'failed')
      if (value) setGot({ url, value })
      timer = window.setTimeout(ask, after(value))
    }
    void ask()
    document.addEventListener('visibilitychange', ask)
    return () => {
      isOver = true
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', ask)
    }
  }, [url, isOpen, after, asks])
  return { got, trouble, again: useCallback(() => setAsks((n) => n + 1), []) }
}
const ASK = '/api/weat/performance'
const nextLook = (got: Performance | null) => (got?.isRunning ? LIVE_MS : ELSE_MS)
const seldom = () => ELSE_MS
const nextUsage = () => USAGE_MS

export function WeatAdminPerformance({ isOpen }: { isOpen: boolean }) {
  const range = useTimeRange(TIME)
  const { got, trouble, again } = useAsked<Performance>(range ? `${ASK}?time=${timeText(range)}` : ASK, isOpen, range ? seldom : nextLook)
  const cloud = useAsked<Exclude<Cloud, null>>(`${ASK}/cloudflare`, isOpen, nextUsage).got?.value ?? null
  if (!got) return trouble === 'stranger' ? <NotAdmin /> : trouble && <NotLoaded onAgain={again} />
  return (
    <>
      <PageActions>
        <TimeRangePicker offer={TIME} />
      </PageActions>
      <Shown now={got.value} cloud={cloud} isLost={trouble === 'failed'} />
      {got.value.platform === 'local' && <WeatAdminRepairs isOpen={isOpen} />}
      <WeatAdminUsage cloud={cloud} />
    </>
  )
}

const lastedText = (ms: number) => {
  const min = Math.floor(ms / 60_000)
  const [days, hours] = [Math.floor(min / 1440), Math.floor(min / 60) % 24]
  return days ? `${days} 天 ${hours} 小时` : hours ? `${hours} 小时 ${min % 60} 分` : `${min} 分`
}
const dateText = new Intl.DateTimeFormat('zh-CN', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
const aSecond = (n: number, { s }: Point) => (s ? n / s : 0)
const aMinute = (n: number | null, p: Point) => (n === null ? null : aSecond(n, p) * 60)

function Shown({ now, cloud, isLost }: { now: Performance; cloud: Cloud; isLost: boolean }) {
  const { all, counts, points, platform } = now
  const isOnCloudflare = platform === 'cloudflare'
  const told = cloud && 'world' in cloud ? cloud.world : null
  const over = { points, to: now.to, spanMs: now.to - now.from, stepMs: now.stepMs }
  const memory = isOnCloudflare ? (told?.memory.at(-1)?.max ?? null) : now.heap
  const memoryMost = isOnCloudflare ? (told?.memoryMost ?? HEAP_MOST) : HEAP_MOST
  const isMeasured = points.length > 0
  const [part, setPart] = usePart()
  return (
    <>
      <State now={now} isLost={isLost} />
      <Figures>
        <Figure name="每拍耗时（p95）" note={isMeasured && `中位数 ${msText(all.p50)}`}>
          {isMeasured ? <Leveled level={levelOf.tick(all.p95)}>{msText(all.p95)}</Leveled> : '—'}
        </Figure>
        <Figure name={`超时（> ${TICK_MS} ms）`} note={isMeasured && `最长 ${msText(all.maxMs)}`}>
          {isMeasured ? <Leveled level={levelOf.over(all.over)}>{percentText(all.over)}</Leveled> : '—'}
        </Figure>
        <Figure name={`停顿（≥ ${STALL_MS} ms）`} note={isMeasured && `最长间隔 ${msText(all.gapMs)}`}>
          {isMeasured ? <Leveled level={levelOf.gap(all.gapMs)}>{countText(all.stalls)}</Leveled> : '—'}
        </Figure>
        <Figure name="内存" note={memory !== null && `上限 ${bytesText(memoryMost)}`}>
          {memory === null ? <Unknown /> : <Leveled level={levelOf.heap(memory, memoryMost)}>{bytesText(memory)}</Leveled>}
        </Figure>
        <Figure name="在线玩家" note={isMeasured && `最多 ${all.players}`}>
          {counts.players}
        </Figure>
        <Figure name="发送流量" note={isMeasured && `接收 ${bytesText(aSecond(all.heardBytes, all))}/s`}>
          {isMeasured ? `${bytesText(aSecond(all.sentBytes, all))}/s` : '—'}
        </Figure>
        <Figure name="存档写入" note={isMeasured && `最长 ${msText(all.saveMs)}`}>
          {isMeasured ? `${countText(aMinute(all.rows, all)!)} 行/分` : '—'}
        </Figure>
        <Figure name="错误">
          <Leveled level={levelOf.errors(all.errors)}>{countText(all.errors)}</Leveled>
        </Figure>
      </Figures>
      <LandNow now={now} part={part} onPart={setPart} />
      <div className="grid gap-4 lg:gap-6 xl:grid-cols-2">
        <Part name="每拍耗时">
          <LineOf {...over} text={msText} limit={{ at: TICK_MS, name: '上限' }} lines={[{ name: 'p95', of: (p) => p.p95 }, { name: '中位数', of: (p) => p.p50 }]} />
        </Part>
        <Part name="两拍最长间隔">
          <LineOf {...over} text={msText} limit={{ at: STALL_MS, name: '停顿' }} lines={[{ name: '最长间隔', of: (p) => p.gapMs }]} />
        </Part>
        <Part name={isOnCloudflare ? '内存（24 小时）' : '内存'}>
          {isOnCloudflare ? (
            <LineOf points={told?.memory ?? []} to={now.now} spanMs={DAY_MS} stepMs={15 * 60_000} text={bytesText} limit={{ at: memoryMost, name: '上限' }} lines={[{ name: '最高', of: (p) => p.max }, { name: '中位数', of: (p) => p.p50 }]} />
          ) : (
            <LineOf {...over} text={bytesText} limit={{ at: HEAP_MOST, name: 'Cloudflare 上限' }} lines={[{ name: '内存', of: (p) => p.heap }]} />
          )}
        </Part>
        <Part name="在线玩家">
          <LineOf {...over} text={countText} lines={[{ name: '在线玩家', of: (p) => p.players }]} />
        </Part>
        <Part name="智械与车辆">
          <LineOf {...over} text={countText} lines={[{ name: '智械', of: (p) => p.robots }, { name: '车辆', of: (p) => p.cars }]} />
        </Part>
        <Part name="消息（每秒）">
          <LineOf {...over} text={countText} lines={[{ name: '发送', of: (p) => aSecond(p.sent, p) }, { name: '接收', of: (p) => aSecond(p.heard, p) }]} />
        </Part>
        <Part name="流量（每秒）">
          <LineOf {...over} text={bytesText} lines={[{ name: '发送', of: (p) => aSecond(p.sentBytes, p) }, { name: '接收', of: (p) => aSecond(p.heardBytes, p) }]} />
        </Part>
        <Part name="写入行数（每分钟）">
          {/* (On Cloudflare the database's are among the quotas.) */}
          <LineOf {...over} text={countText} lines={[{ name: '世界存档', of: (p) => aMinute(p.rows, p) }, ...(isOnCloudflare ? [] : [{ name: 'D1', of: (p: Point) => aMinute(p.d1Rows, p) }])]} />
        </Part>
        <Part name="停顿与错误">
          <Events list="events" events={now.events} onPart={setPart} />
        </Part>
        {isOnCloudflare && told && (
          <Part name="Cloudflare 记录（24 小时）">
            <div className="flex flex-col gap-2">
              <Tells name="CPU 时间">{countText(told.cpuMs / 1000)} s</Tells>
              <Tells name="超出内存上限">{countText(told.overMemory)}</Tells>
              <Tells name="超出 CPU 上限">{countText(told.overCpu)}</Tells>
              <Tells name="平台内部错误">{countText(told.failed)}</Tells>
            </div>
          </Part>
        )}
      </div>
    </>
  )
}

/** Where the server runs, whether the world goes on, for how long it has been loaded, and what version it is. */
function State({ now, isLost }: { now: Performance; isLost: boolean }) {
  const at = useNow(LIVE_MS)
  const [version, setVersion] = useState<{ protocol: number; weat: { number: string; commit: string } | null } | null>(null)
  useEffect(() => {
    void fetch('/version.json', { cache: 'no-store' })
      .then(async (res) => res.ok && setVersion(await res.json()))
      .catch(() => {})
  }, [now.startedAt])
  const [name, dot] = isLost ? ['连接中断', 'bg-danger'] : now.isRunning ? ['运行中', 'bg-good'] : ['无人在线', 'bg-muted-foreground']
  const told: [string, ReactNode][] = [
    ['已运行', lastedText(Math.max(0, at - now.startedAt))],
    ['版本', version?.weat?.number ?? '—'],
    ['提交', version?.weat ? <code className="font-mono">{version.weat.commit.slice(0, 8)}</code> : '—'],
    ['协议', version?.protocol ?? '—'],
    ...(now.deployedAt ? [['部署于', dateText.format(new Date(now.deployedAt))] as [string, ReactNode]] : []),
  ]
  return (
    <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm">
      <span className="flex gap-2">
        <Badge variant="secondary">{now.platform === 'cloudflare' ? 'Cloudflare' : '本机'}</Badge>
        <Badge variant="outline">
          <span aria-hidden className={cn('size-1.5 rounded-full', dot)} />
          {name}
        </Badge>
      </span>
      {told.map(([what, value]) => (
        <span key={what} className="whitespace-nowrap tabular-nums">
          <span className="text-muted-foreground">{what}</span> {value}
        </span>
      ))}
    </div>
  )
}
