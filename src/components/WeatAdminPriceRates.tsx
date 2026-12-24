import { useState } from 'react'
import { cn } from 'cn'

import { PageTurner, usePages } from '@/components/Pages'
import { openPage } from '@/components/AdminShell'
import { Button } from '@/components/ui/button'
import { ItemGroup } from '@/components/ui/item'
import { Slider } from '@/components/ui/slider'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { DraftActions, useDraft, WithDraft } from '@/components/WeatAdminDraft'
import { Good, GroupedRows } from '@/components/WeatAdminGoods'
import { Figure, Figures, Money, Part, useNow, ValueButton } from '@/components/WeatAdminParts'
import { EVERYWHERE, type Rate, RATES } from '@/weat/economy'
import { RATE_NAMES } from '@/weat/economyFields'
import { ERRANDS, GIVER_IDS, offersOf, roundOf } from '@/weat/errands'
import { GEAR_KINDS, type GearKind } from '@/weat/gear'
import { classOf, type PriceClass } from '@/weat/priceRates'
import { gearListed } from '@/weat/say'
import { askedFor, worthOf } from '@/weat/shops'
import { cratePay, WORK } from '@/weat/work'

// How dear the crisis has made things (weat/priceRates.ts), on Weat's admin page (WeatAdmin.tsx): a rate for each class of them,
// drawn along a slider, and beside them what everything of the class picked cost and will cost; and above, what a player
// earns against what they live on.

/** What a slider goes over, finer where it is less. */
const upTo = (from: number, to: number, step: number) => Array.from({ length: Math.round((to - from) / step) + 1 }, (_, i) => +(from + i * step).toFixed(2))
const STOPS = [...upTo(0.1, 0.9, 0.1), ...upTo(1, 9.5, 0.5), ...upTo(10, 19, 1), ...upTo(20, 100, 5)]
const stopOf = (rate: number) => STOPS.reduce((best, v, i) => (Math.abs(v - rate) < Math.abs(STOPS[best] - rate) ? i : best), 0)

/** What one lives on: one of each. */
const NEEDS: readonly GearKind[] = ['water', 'cannedBeans', 'bandage']
const ROUNDS = 48
/** What an errand pays, one with another. */
function errandPay(round: number) {
  const pays = GIVER_IDS.flatMap((g) => Array.from({ length: ROUNDS }, (_, i) => offersOf(g, `${i}`, round + i).map((o) => o.pay)).flat())
  return Math.round(pays.reduce((a, b) => a + b, 0) / pays.length)
}

export const WeatAdminPriceRates = () => <WithDraft>{() => <PriceRates />}</WithDraft>
function PriceRates() {
  const { at } = useDraft()
  const round = roundOf(useNow())
  const [classes] = useState(() => RATES.filter((r): r is PriceClass => r !== 'rate/all' && r !== 'rate/income').sort((a, b) => (at(EVERYWHERE, b) ?? 1) - (at(EVERYWHERE, a) ?? 1)))
  const [picked, setPicked] = useState(() => classes.find((c) => GEAR_KINDS.some((k) => classOf(k) === c && at(EVERYWHERE, k) !== null)) ?? classes[0])
  return (
    <>
      <DraftActions />
      <Figures>
        <Figure name="水、罐头与绷带">
          <Money n={NEEDS.reduce((sum, k) => sum + askedFor(worthOf(k)), 0)} />
        </Figure>
        <Figure name={`每 ${ERRANDS.everyMin} 分钟搬运报酬上限`}>
          <Money n={cratePay() * WORK.most} />
        </Figure>
        <Figure name="每项差事平均报酬">
          <Money n={errandPay(round)} />
        </Figure>
        <Figure name="平均物价系数">{+(classes.reduce((sum, c) => sum + (at(EVERYWHERE, c) ?? 1), 0) / classes.length * (at(EVERYWHERE, 'rate/all') ?? 1)).toFixed(1)} 倍</Figure>
      </Figures>
      <div className="grid items-start gap-4 lg:gap-6 xl:grid-cols-2">
        <div className="flex min-w-0 flex-col gap-4 lg:gap-6">
          <Part
            name="整体"
            action={
              <Button variant="outline" size="sm" onClick={() => openPage('functions/market')}>
                计算公式
              </Button>
            }
          >
            <ItemGroup className="gap-1">
              <RateRow rate="rate/all" />
              <RateRow rate="rate/income" />
            </ItemGroup>
          </Part>
          <Part name="商品类别">
            <ItemGroup className="gap-1">
              {classes.map((c) => (
                <div key={c}>
                  <RateRow rate={c} isPicked={c === picked} onPick={() => setPicked(c)} />
                  {c === picked && (
                    <div className="py-3 xl:hidden">
                      <Goods of={c} />
                    </div>
                  )}
                </div>
              ))}
            </ItemGroup>
          </Part>
        </div>
        <div className="sticky top-0 max-h-svh overflow-y-auto max-xl:hidden">
          <Part name={RATE_NAMES[picked]}>
            <Goods of={picked} />
          </Part>
        </div>
      </div>
    </>
  )
}

/** One rate, drawn along its slider, or typed; `onPick`: its things are shown too. */
function RateRow({ rate, isPicked, onPick }: { rate: Rate; isPicked?: boolean; onPick?: () => void }) {
  const { at, set } = useDraft()
  const value = at(EVERYWHERE, rate) ?? 1
  const name = RATE_NAMES[rate]
  return (
    <div role="listitem" className={cn('-mx-2 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 rounded-xl px-2 py-1.5 sm:grid-cols-[8.5rem_minmax(0,1fr)_6rem]', isPicked && 'bg-muted')}>
      {onPick ? (
        <button type="button" aria-pressed={isPicked} className="truncate rounded-md py-1 text-left font-medium outline-none focus-visible:ring-3 focus-visible:ring-ring/50" onClick={onPick}>
          {name}
        </button>
      ) : (
        <span className="truncate font-medium">{name}</span>
      )}
      <Slider
        aria-label={`${name}：${value} 倍`}
        className="max-sm:order-last max-sm:col-span-2 max-sm:py-2"
        min={0}
        max={STOPS.length - 1}
        value={[stopOf(value)]}
        onValueChange={(v) => {
          onPick?.()
          set(EVERYWHERE, rate, STOPS[(v as number[])[0]])
        }}
      />
      <div className="justify-self-end">
        <ValueButton place={EVERYWHERE} item={rate} name={name} />
      </div>
    </div>
  )
}

const GOODS_PAGE = 10
/** What everything of a class costs: before the crisis, and now; and, changed, what it did until then. */
function Goods({ of }: { of: PriceClass }) {
  const { at, was } = useDraft()
  const all = gearListed(GEAR_KINDS.filter((k) => classOf(k) === of))
  const goods = usePages('class', all, GOODS_PAGE, of)
  const pricedOf = (kind: GearKind) => {
    const costs = (get: typeof at) => askedFor((get(EVERYWHERE, kind) ?? 0) * (get(EVERYWHERE, of) ?? 1) * (get(EVERYWHERE, 'rate/all') ?? 1))
    return { base: at(EVERYWHERE, kind), before: costs(was), now: costs(at) }
  }
  return (
    <>
      <Table className="max-sm:[&_:is(td,th)]:px-1">
        <TableHeader>
          <TableRow>
            <TableHead className="pl-0!">名称</TableHead>
            <TableHead className="text-right">基准价</TableHead>
            <TableHead className="pr-0! text-right">售价</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          <GroupedRows kinds={goods.rows} all={all} span={3}>
            {(kind) => {
              const { base, before, now } = pricedOf(kind)
              return (
                <TableRow key={kind}>
                  <TableCell className="w-full pl-0!">
                    <Good kind={kind} />
                  </TableCell>
                  <TableCell className="text-right text-muted-foreground">{base === null ? '未设定' : <Money n={base} className="align-middle" />}</TableCell>
                  <TableCell className="pr-0! text-right">
                    {base !== null && (
                      <span className="inline-flex flex-wrap items-center justify-end gap-x-2 align-middle">
                        {before !== now && <span className="text-muted-foreground tabular-nums line-through">{before.toLocaleString('zh-CN')}</span>}
                        <Money n={now} className="font-medium" />
                      </span>
                    )}
                  </TableCell>
                </TableRow>
              )
            }}
          </GroupedRows>
        </TableBody>
      </Table>
      <PageTurner of={goods} />
    </>
  )
}
