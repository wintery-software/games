import { useEffect, useState } from 'react'

import { openPage, PageActions } from '@/components/AdminShell'
import { Actor, auditPath, togetherOf, whatText } from '@/components/AuditLog'
import { when } from '@/components/Reports'
import { TimeRangePicker } from '@/components/TimeRangePicker'
import { Button } from '@/components/ui/button'
import { useLive, WithDraft } from '@/components/WeatAdminDraft'
import { DayBar, Figure, Figures, Money, Part, ShopState, told, TRADE_TIME, TradeChart, tradeOn, useDates, useNow } from '@/components/WeatAdminParts'
import type { AuditEntry } from '@/shared/audit'
import type { Paged } from '@/shared/paging'
import { hoursAtDoor, named, placeName } from '@/weat/say'
import { isOpenAt } from '@/weat/hours'
import { SHOPS } from '@/weat/shops'
import { dateAt, weekdayAt } from '@/weat/sun'
import { levelsOf, type Rises, ZONE_IDS, zoneOf } from '@/weat/zones'

// What Weat's admin page (WeatAdmin.tsx) opens on: how the world is now.

export const WeatAdminOverview = ({ isOpen }: { isOpen: boolean }) => <WithDraft>{() => <Overview isOpen={isOpen} />}</WithDraft>

const RECENT = 6
function Overview({ isOpen }: { isOpen: boolean }) {
  const { shops, online, rises, at } = useLive()
  const now = useNow()
  const [luck, setLuck] = useState<number | null>(null)
  const [log, setLog] = useState<readonly AuditEntry[][]>([])
  // (With each look at the shops.)
  useEffect(() => {
    if (!isOpen) return
    void fetch('/api/weat/luck', { cache: 'no-store' })
      .then(async (res) => res.ok && setLuck(((await res.json()) as { now: number }).now))
      .catch(() => {})
    void fetch(auditPath(), { cache: 'no-store' })
      .then(async (res) => res.ok && setLog(togetherOf(((await res.json()) as Paged<AuditEntry>).rows).slice(0, RECENT)))
      .catch(() => {})
  }, [isOpen, at])
  const dates = useDates(TRADE_TIME, now)
  const percent = luck === null ? null : Math.round(luck * 100)
  return (
    <>
      <PageActions>
        <TimeRangePicker offer={TRADE_TIME} />
      </PageActions>
      <Figures>
        <Figure name="在线玩家">{online}</Figure>
        <Figure name="营业中的商家">
          {SHOPS.filter((s) => isOpenAt(s.id, now)).length} / {SHOPS.length}
        </Figure>
        <Figure name="营业额" note={`今日 ${told(tradeOn(shops, [dateAt(now)]).earned)}`}>
          <Money n={tradeOn(shops, dates).earned} />
        </Figure>
        <Figure name="当前运气">{percent === null ? '—' : `${percent > 0 ? '+' : percent < 0 ? '−' : ''}${Math.abs(percent)}%`}</Figure>
      </Figures>
      <div className="grid items-start gap-4 lg:gap-6 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <Part name="交易">
          <TradeChart shops={shops} dates={dates} />
        </Part>
        <Part name="商家" action={<More to="shops" />}>
          <ul className="-my-2 flex flex-col divide-y">
            {named(shops, (s) => placeName(s.id)).map((s) => (
              <li key={s.id}>
                <button type="button" className="flex w-full flex-col gap-2 rounded-lg py-3 text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50" onClick={() => openPage(`shops/${s.id}`)}>
                  <span className="flex w-full items-center gap-2">
                    <span className="truncate font-medium">{placeName(s.id)}</span>
                    <ShopState id={s.id} now={now} />
                    <span className="ml-auto shrink-0 text-muted-foreground tabular-nums">{hoursAtDoor(s.id, now)}</span>
                  </span>
                  <DayBar id={s.id} day={weekdayAt(now)} now={now} className="w-full" />
                </button>
              </li>
            ))}
          </ul>
        </Part>
        <Part name="区域智械等级">
          <Zones rises={rises} />
        </Part>
        <Part name="最近更改" action={<More to="log" />}>
          {log.length ? (
            <ul className="-my-2 flex flex-col divide-y">
              {log.map(([e, ...rest]) => (
                <li key={e.id} className="flex flex-col gap-0.5 py-2.5">
                  <span className="flex items-center gap-2">
                    <span className="truncate font-medium">
                      {whatText(e).join(' · ')}
                      {rest.length > 0 && ` 等 ${rest.length + 1} 项`}
                    </span>
                    <span className="ml-auto shrink-0 text-muted-foreground tabular-nums">
                      <Actor actor={e.actor} /> {when(e.at).slice(5, 16)}
                    </span>
                  </span>
                  <span className="line-clamp-2 wrap-anywhere text-muted-foreground">{e.reason}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-muted-foreground">暂无记录</p>
          )}
        </Part>
      </div>
    </>
  )
}
const More = ({ to }: { to: string }) => (
  <Button variant="ghost" size="sm" onClick={() => openPage(to)}>
    查看全部
  </Button>
)

const LEVEL_MOST = Math.max(...ZONE_IDS.map((id) => zoneOf(id).most ?? zoneOf(id).to))
/** How strong the robots of each zone are, from the least to the most there may be anywhere; and how far a zone has risen. */
function Zones({ rises }: { rises: Rises }) {
  const zones = ZONE_IDS.map((id) => ({ id, name: zoneOf(id).name, up: rises[id] ?? 0, ...levelsOf(id, rises) })).sort((a, b) => a.to - b.to)
  return (
    <ul className="flex flex-col gap-2.5">
      {zones.map(({ id, name, up, from, to }) => (
        <li key={id} className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)_5.5rem] items-center gap-3">
          <span className="truncate" title={name}>
            {name}
          </span>
          <span aria-hidden className="relative h-2 rounded-full bg-muted">
            <span className="absolute inset-y-0 rounded-full bg-chosen" style={{ left: `${((from - 1) / LEVEL_MOST) * 100}%`, width: `${((to - from + 1) / LEVEL_MOST) * 100}%` }} />
          </span>
          <span className="text-right tabular-nums">
            {up > 0 && <span className="mr-1.5 text-muted-foreground">+{up}</span>}
            {from}–{to}
          </span>
        </li>
      ))}
    </ul>
  )
}
