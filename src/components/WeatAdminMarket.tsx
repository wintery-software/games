import { useCallback, useEffect, useMemo, useState } from 'react'

import { sendAdmin } from '@/components/AuditReason'
import { PageTurner, usePages } from '@/components/Pages'
import { openPage } from '@/components/AdminShell'
import { Button } from '@/components/ui/button'
import { FieldError } from '@/components/ui/field'
import { Switch } from '@/components/ui/switch'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { VerdictButton } from '@/components/VerdictButton'
import { DraftActions, useDraft, WithDraft } from '@/components/WeatAdminDraft'
import { Good, GroupedRows, SWITCH_AT_END } from '@/components/WeatAdminGoods'
import { Figure, Figures, Money, Part } from '@/components/WeatAdminParts'
import { NotLoaded } from '@/components/WeatAdminSection'
import { type MarketAct, type MarketRow, monthText, nextValue, SERIES } from '@/weat/market'
import { gearListed, gearName } from '@/weat/say'

// Which prices follow the real ones, on Weat's admin page (WeatAdmin.tsx), and those that would
// change by too much at once, to be agreed to here (worker/weatMarket.ts). What is done here is done at once.

const MARKET_PAGE = 20
const percentText = (share: number) => `${share < 0 ? '−' : '+'}${Math.abs(share * 100).toFixed(1)}%`

const ToFormula = () => (
  <Button variant="outline" size="sm" onClick={() => openPage('functions/market')}>
    计算公式
  </Button>
)

export const WeatAdminMarket = () => <WithDraft>{() => <Market />}</WithDraft>
function Market() {
  const { refresh } = useDraft()
  const [kept, setKept] = useState<{ rows: MarketRow[]; readAt: number | null } | 'failed' | null>(null)
  const rows = useMemo(() => new Map(kept && kept !== 'failed' ? kept.rows.map((r) => [r.item, r]) : []), [kept])
  const items = useMemo(() => gearListed([...rows.keys()]), [rows])
  const following = usePages('market', items, MARKET_PAGE)
  const [isBusy, setIsBusy] = useState(false)
  const [trouble, setTrouble] = useState('')
  const load = useCallback(async () => {
    const res = await fetch('/api/weat/market', { cache: 'no-store' }).catch(() => null)
    setKept(res?.ok ? await res.json() : 'failed')
  }, [])
  useEffect(() => void load(), [load])
  const act = async (what: MarketAct) => {
    setIsBusy(true)
    const res = await sendAdmin('/api/weat/market', what)
    if (res === undefined) return setIsBusy(false)
    setTrouble(res?.ok ? '' : res?.status === 409 ? '内容已在其他页面修改' : '保存失败')
    await load()
    setIsBusy(false)
    if (res?.ok) refresh()
  }
  if (!kept) return null
  if (kept === 'failed') return <NotLoaded onAgain={() => void load()} />
  if (!kept.rows.length) return <Part name="实际物价" action={<ToFormula />}><p className="py-6 text-center text-muted-foreground">尚未获取物价数据</p></Part>
  const waiting = items.map((k) => rows.get(k)!).filter((r) => r.nextMonth !== null && r.value !== null && !r.isHeld)
  const latest = kept.rows.map((r) => r.month).sort().at(-1)!
  return (
    <>
      <DraftActions />
      <Figures>
        <Figure name="跟随中的商品">
          {kept.rows.filter((r) => !r.isHeld).length} / {kept.rows.length}
        </Figure>
        <Figure name="待确认">{waiting.length}</Figure>
        <Figure name="数据月份">{monthText(latest)}</Figure>
        <Figure name="获取日期">{new Date(kept.readAt!).toLocaleDateString('zh-CN', { month: 'numeric', day: 'numeric' })}</Figure>
      </Figures>
      {trouble && <FieldError>{trouble}</FieldError>}
      {waiting.length > 0 && (
        <Part name="待确认">
          <ul className="flex flex-col divide-y">
            {waiting.map((r) => (
              <li key={r.item} className="flex flex-wrap items-center gap-3 py-3 first:pt-0 last:pb-0">
                <div className="min-w-0 flex-1">
                  <Good kind={r.item} />
                </div>
                <span className="inline-flex items-center gap-2 tabular-nums">
                  <Money n={r.value!} className="text-muted-foreground" /> → <Money n={nextValue({ ...r, value: r.value! })} className="font-medium" />
                  {percentText(r.nextLevel! / r.level - 1)}
                </span>
                <span className="ml-auto flex gap-2">
                  <VerdictButton is="no" size="sm" disabled={isBusy} onClick={() => void act({ act: 'leave', item: r.item, month: r.nextMonth! })}>
                    忽略
                  </VerdictButton>
                  <VerdictButton is="yes" size="sm" disabled={isBusy} onClick={() => void act({ act: 'take', item: r.item, month: r.nextMonth! })}>
                    采用
                  </VerdictButton>
                </span>
              </li>
            ))}
          </ul>
        </Part>
      )}
      <Part
        name="跟随实际物价"
        action={<ToFormula />}
      >
        <Table className="max-sm:[&_:is(td,th)]:px-1">
          <TableHeader>
            <TableRow>
              <TableHead className="pl-0!">商品</TableHead>
              <TableHead className="max-md:text-right">物价指数</TableHead>
              <TableHead className="text-right max-md:hidden">月份</TableHead>
              <TableHead className="text-right">基准价</TableHead>
              <TableHead className="pr-0! text-right">跟随</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            <GroupedRows kinds={following.rows} all={items} span={5}>
              {(k) => {
                const r = rows.get(k)!
                return (
                  <TableRow key={r.item}>
                    <TableCell className="w-full pl-0! md:w-auto">
                      <Good kind={r.item} note={<span className="text-xs text-muted-foreground md:hidden">{SERIES[r.series]}</span>} />
                    </TableCell>
                    {/* (On a phone the series is under the name of the thing, and the month under the level.) */}
                    <TableCell className="max-md:text-right">
                      <span className="text-muted-foreground max-md:hidden">{SERIES[r.series]}</span> <span className="tabular-nums">{r.level}</span>
                      <span className="block text-xs text-muted-foreground tabular-nums md:hidden">{monthText(r.month)}</span>
                    </TableCell>
                    <TableCell className="text-right text-muted-foreground tabular-nums max-md:hidden">{monthText(r.month)}</TableCell>
                    <TableCell className="text-right">{r.value === null ? <span className="text-muted-foreground">未设定</span> : <Money n={r.value} />}</TableCell>
                    <TableCell className="pr-0! text-right">
                      <Switch className={SWITCH_AT_END} aria-label={`${gearName(r.item)}跟随实际物价`} checked={!r.isHeld} disabled={isBusy || r.value === null} onCheckedChange={(isOn) => void act({ act: isOn ? 'follow' : 'hold', item: r.item })} />
                    </TableCell>
                  </TableRow>
                )
              }}
            </GroupedRows>
          </TableBody>
        </Table>
        <PageTurner of={following} />
      </Part>
      {/* (The sentence in English is asked for by the terms of whom this is read from: https://www.bls.gov/developers/termsOfService.htm.) */}
      <p className="text-sm text-muted-foreground">
        数据来源：美国劳工统计局（BLS.gov）消费者价格指数，获取于 {new Date(kept.readAt!).toLocaleDateString('zh-CN', { dateStyle: 'long' })}。
        <span lang="en">BLS.gov cannot vouch for the data or analyses derived from these data after the data have been retrieved from BLS.gov.</span>
      </p>
    </>
  )
}
