import type { ReactNode } from 'react'
import { cn } from 'cn'
import { ExternalLink } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Leveled, Part, Tells, Unknown, useNow } from '@/components/WeatAdminParts'
import { countText, percentText } from '@/components/WeatAdminPerformanceChart'
import { type CloudflareUsage, type Level, levelOf, type Quota, QUOTA_IDS, QUOTAS, resetsAt, type Usage, usedUpAt } from '@/weat/performance'

// What the Cloudflare account has used of each of its quotas, and when that is all, if it goes on so
// (worker/cloudflareUsage.ts), on Weat's performance page (WeatAdminPerformance.tsx). It is told on a local server too:
// all the site's games are on the one account.

/** As it was answered; null: not yet. */
export type Cloud = CloudflareUsage | { trouble: 'token' } | null

const NAMES: Record<Quota, string> = {
  requests: 'Workers 请求',
  objectRequests: 'Durable Objects 请求',
  objectDuration: 'Durable Objects 时长',
  objectRowsRead: 'Durable Objects 读取行数',
  objectRowsWritten: 'Durable Objects 写入行数',
  d1RowsRead: 'D1 读取行数',
  d1RowsWritten: 'D1 写入行数',
  objectStorage: 'Durable Objects 存储',
  d1Storage: 'D1 存储',
}
const textOf = (quota: Quota, n: number) => (QUOTAS[quota].isDaily ? `${countText(n)}${quota === 'objectDuration' ? ' GB-s' : ''}` : `${+(n / 1e9).toFixed(2)} GB`)
const TIME = new Intl.DateTimeFormat('zh-CN', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
const FILLS: Record<Level, string> = { good: 'bg-chosen', warning: 'bg-warning', danger: 'bg-danger' }
/** Where the token is made, with the one permission it needs. */
const TOKENS = 'https://dash.cloudflare.com/profile/api-tokens'

export function WeatAdminUsage({ cloud }: { cloud: Cloud }) {
  const now = useNow(60_000)
  if (!cloud) return null
  const isTold = cloud.trouble === null
  return (
    <Part name="Cloudflare 额度（Free 计划）" action={isTold && <span className="text-sm text-muted-foreground tabular-nums">{TIME.format(resetsAt(now))} 重置</span>}>
      {isTold ? (
        <ul className="grid gap-x-8 gap-y-5 md:grid-cols-2 xl:grid-cols-3">
          {QUOTA_IDS.map((id) => (
            <Meter key={id} quota={id} usage={cloud.usage[id]} now={now} />
          ))}
        </ul>
      ) : cloud.trouble === 'failed' ? (
        <Unknown />
      ) : (
        <NoToken isRefused={cloud.trouble === 'refused'} />
      )}
    </Part>
  )
}

function Meter({ quota, usage, now }: { quota: Quota; usage: Usage | null; now: number }) {
  const { most } = QUOTAS[quota]
  const level = usage ? levelOf.usage(quota, usage, now) : 'good'
  const at = usage && usedUpAt(quota, usage, now)
  return (
    <li className="flex flex-col gap-2 text-sm">
      <span className="flex items-baseline justify-between gap-3">
        <span>{NAMES[quota]}</span>
        <span className="font-medium tabular-nums">{usage ? <Leveled level={level}>{percentText(usage.used / most)}</Leveled> : <Unknown />}</span>
      </span>
      <span role="meter" aria-label={NAMES[quota]} aria-valuemin={0} aria-valuemax={most} aria-valuenow={usage?.used ?? 0} className="h-2 overflow-hidden rounded-full bg-muted">
        {usage && <span className={cn('block h-full rounded-full', FILLS[level])} style={{ width: `${Math.min(1, usage.used / most) * 100}%` }} />}
      </span>
      <span className="flex justify-between gap-3 text-muted-foreground tabular-nums">
        <span>
          {usage ? textOf(quota, usage.used) : '—'} / {textOf(quota, most)}
        </span>
        {at !== null && <span>{at <= now ? '已用尽' : `预计 ${TIME.format(at)} 用尽`}</span>}
      </span>
    </li>
  )
}

const Code = ({ children }: { children: ReactNode }) => <code className="font-mono text-xs wrap-anywhere">{children}</code>
/** What there is to do for it to be told. */
const NoToken = ({ isRefused }: { isRefused: boolean }) => (
  <>
    <p className="text-sm text-muted-foreground">{isRefused ? '不可用：令牌无效或权限不足' : '不可用：未设置令牌'}</p>
    <div className="flex flex-col gap-2">
      <Tells name="名称">
        <Code>CLOUDFLARE_ANALYTICS_TOKEN</Code>
      </Tells>
      <Tells name="权限">
        <Code>Account → Account Analytics → Read</Code>
      </Tells>
      <Tells name="本机">
        <Code>.env.local</Code>
      </Tells>
      <Tells name="Cloudflare">
        <Code>npx wrangler secret put</Code>
      </Tells>
    </div>
    <Button variant="outline" size="sm" className="self-start" onClick={() => window.open(TOKENS, '_blank', 'noopener')}>
      <ExternalLink />
      创建令牌
    </Button>
  </>
)
