import { useCallback, useEffect, useState } from 'react'

import { Button } from '@/components/ui/button'
import { Field, FieldContent, FieldDescription, FieldError, FieldGroup, FieldLabel, FieldLegend, FieldSet } from '@/components/ui/field'
import { Item, ItemActions, ItemContent, ItemDescription, ItemGroup, ItemTitle } from '@/components/ui/item'
import { Switch } from '@/components/ui/switch'
import { NotLoaded } from '@/components/WeatAdminSection'
import { type MarketAct, type MarketRow, monthText, nextValue, SERIES } from '@/weat/market'
import { gearName } from '@/weat/say'

// Which prices follow the real ones, among the prices of Weat's admin page (WeatAdminEconomy.tsx), and those that would
// change by too much at once, to be agreed to here (worker/weatMarket.ts). What is done here is done at once.

const percentText = (share: number) => `${share < 0 ? '−' : '+'}${Math.abs(share * 100).toFixed(1)}%`

/** `onTaken`: a price was changed. */
export function WeatAdminMarket({ onTaken }: { onTaken: () => void }) {
  const [kept, setKept] = useState<{ rows: MarketRow[]; readAt: number | null } | 'failed' | null>(null)
  const [isBusy, setIsBusy] = useState(false)
  const [trouble, setTrouble] = useState('')
  const load = useCallback(async () => {
    const res = await fetch('/api/weat/market', { cache: 'no-store' }).catch(() => null)
    setKept(res?.ok ? await res.json() : 'failed')
  }, [])
  useEffect(() => void load(), [load])
  const act = async (what: MarketAct) => {
    setIsBusy(true)
    const res = await fetch('/api/weat/market', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(what) }).catch(() => null)
    setTrouble(res?.ok ? '' : res?.status === 409 ? '内容已在其他页面修改' : '保存失败')
    await load()
    setIsBusy(false)
    if (res?.ok && what.act === 'take') onTaken()
  }
  if (!kept) return null
  if (kept === 'failed') return <NotLoaded onAgain={() => void load()} />
  if (!kept.rows.length) return <p className="text-muted-foreground">尚未获取物价数据</p>
  const waiting = kept.rows.filter((r) => r.nextMonth !== null && r.value !== null && !r.isHeld)
  return (
    <>
      {trouble && <FieldError>{trouble}</FieldError>}
      {waiting.length > 0 && (
        <FieldSet>
          <FieldLegend variant="label">待确认</FieldLegend>
          <ItemGroup className="gap-2">
            {waiting.map((r) => (
              <Item key={r.item} variant="outline" size="sm" role="listitem">
                <ItemContent>
                  <ItemTitle>{gearName(r.item)}</ItemTitle>
                  <ItemDescription>
                    <span className="text-foreground">
                      {+r.value!.toFixed(2)} → {+nextValue({ ...r, value: r.value! }).toFixed(2)}
                    </span>{' '}
                    金币 <span className="text-foreground">{percentText(r.nextLevel! / r.level - 1)}</span>
                  </ItemDescription>
                </ItemContent>
                <ItemActions>
                  <Button type="button" variant="outline" disabled={isBusy} onClick={() => void act({ act: 'leave', item: r.item, month: r.nextMonth! })}>
                    忽略
                  </Button>
                  <Button type="button" disabled={isBusy} onClick={() => void act({ act: 'take', item: r.item, month: r.nextMonth! })}>
                    采用
                  </Button>
                </ItemActions>
              </Item>
            ))}
          </ItemGroup>
        </FieldSet>
      )}
      <FieldSet>
        <FieldLegend variant="label">跟随实际物价</FieldLegend>
        <FieldGroup className="gap-4">
          {kept.rows.map((r) => (
            <Field key={r.item} orientation="horizontal">
              <FieldContent>
                <FieldLabel htmlFor={`weat-market-${r.item}`}>{gearName(r.item)}</FieldLabel>
                <FieldDescription>
                  {SERIES[r.series]} <span className="text-foreground">{r.level}</span> · {monthText(r.month)}
                </FieldDescription>
              </FieldContent>
              <Switch id={`weat-market-${r.item}`} checked={!r.isHeld} disabled={isBusy || r.value === null} onCheckedChange={(isOn) => void act({ act: isOn ? 'follow' : 'hold', item: r.item })} />
            </Field>
          ))}
        </FieldGroup>
      </FieldSet>
      {/* (The sentence in English is asked for by the terms of whom this is read from: https://www.bls.gov/developers/termsOfService.htm.) */}
      <p className="text-sm text-muted-foreground">
        数据来源：美国劳工统计局（BLS.gov）消费者价格指数，获取于 {new Date(kept.readAt!).toLocaleDateString('zh-CN', { dateStyle: 'long' })}。
        <span lang="en">BLS.gov cannot vouch for the data or analyses derived from these data after the data have been retrieved from BLS.gov.</span>
      </p>
    </>
  )
}
