import type { ReactNode } from 'react'

import { ItemGroup } from '@/components/ui/item'
import { DraftActions, useDraft, WithDraft } from '@/components/WeatAdminDraft'
import { Money, Part, type Range, Row, Tells, useNow, ValueButton } from '@/components/WeatAdminParts'
import { t, textOf } from '@/i18n'
import { EVERYWHERE, type Fee, FEES, feeOf, type Loss, LOSSES, type Pay, payOf, PAYS } from '@/weat/economy'
import { fieldOf } from '@/weat/economyFields'
import { ERRANDS, errandSaid, GIVER_IDS, offersOf, roundOf } from '@/weat/errands'
import { placeName } from '@/weat/say'
import { WORK } from '@/weat/work'

// What errands and work pay, what is charged for what is done for one, and what wounds take of the most health, on Weat's admin page (WeatAdmin.tsx); beside
// them the errands there are to be had now, as they would then pay.

const LOSS: Range = { from: 0, to: 0.9, step: 0.01 }
const RANGES: Record<Pay | Fee | Loss, Range> = {
  'pay/gather': { from: 0, to: 1, step: 0.01 },
  'pay/kill': { from: 0, to: 100, step: 1 },
  'pay/scout': { from: 0, to: 200, step: 5 },
  'pay/scoutMetre': { from: 0, to: 1, step: 0.01 },
  'pay/carry': { from: 0, to: 200, step: 5 },
  'pay/carryMetre': { from: 0, to: 1, step: 0.01 },
  'pay/level': { from: 0, to: 1, step: 0.01 },
  'pay/crate': { from: 0, to: 100, step: 1 },
  'fee/bleeding': { from: 0, to: 1000, step: 5 },
  'fee/hemorrhage': { from: 0, to: 1000, step: 5 },
  'fee/poison': { from: 0, to: 1000, step: 5 },
  'fee/infection': { from: 0, to: 1000, step: 5 },
  'fee/fracture': { from: 0, to: 1000, step: 5 },
  'fee/trauma': { from: 0, to: 1000, step: 5 },
  'fee/nerveDamage': { from: 0, to: 5000, step: 50 },
  'fee/health': { from: 0, to: 50, step: 1 },
  'fee/surgery': { from: 0, to: 100_000, step: 1000 },
  'fee/point': { from: 0, to: 1000, step: 10 },
  ...(Object.fromEntries(LOSSES.map((l) => [l, LOSS])) as Record<Loss, Range>),
}
/** What some of them come to, for so much of what they are paid or charged for. */
const examplesNow = (): Partial<Record<Pay | Fee | Loss, readonly [name: string, times: number]>> => ({
  'pay/kill': ['4 台智械', 4],
  'pay/scout': ['实际报酬', 1],
  'pay/scoutMetre': ['500 米', 500],
  'pay/carry': ['实际报酬', 1],
  'pay/carryMetre': ['500 米', 500],
  'pay/crate': [`每 ${ERRANDS.everyMin} 分钟上限 ${WORK.most} 箱`, WORK.most],
  'fee/health': ['50 点血量', 50],
  'fee/point': ['10 点属性', 10],
})

export const WeatAdminRates = () => <WithDraft>{() => <Rates />}</WithDraft>
function Rates() {
  useDraft()
  const comesTo = (item: Pay | Fee | Loss) => ((PAYS as readonly string[]).includes(item) ? payOf(item as Pay) : feeOf(item as Fee))
  const tellsOf = (item: Pay | Fee | Loss): ReactNode => {
    const [name, times] = examplesNow()[item] ?? []
    return name && <Tells name={name}><Money n={Math.round(comesTo(item) * times!)} /></Tells>
  }
  const listOf = (items: readonly (Pay | Fee | Loss)[]) => (
    <ItemGroup className="gap-0">
      {items.map((item) => (
        <Row key={item} name={fieldOf(item).name!} tells={tellsOf(item)}>
          <ValueButton place={EVERYWHERE} item={item} name={fieldOf(item).name!} range={RANGES[item]} tells={tellsOf(item)} />
        </Row>
      ))}
    </ItemGroup>
  )
  return (
    <>
      <DraftActions />
      <div className="grid items-start gap-4 lg:gap-6 xl:grid-cols-3">
        <Part name="差事与工作报酬">{listOf(PAYS)}</Part>
        <Part name="费用">{listOf(FEES)}</Part>
        <Part name="伤病降低的血量上限">{listOf(LOSSES)}</Part>
        <OffersNow />
      </div>
    </>
  )
}

/** Whose errands are shown: each player is offered their own. */
const SOMEONE = 'preview'
function OffersNow() {
  const round = roundOf(useNow())
  return (
    <Part name="游戏内差事示例">
      {GIVER_IDS.map((giver) => (
        <section key={giver} className="flex flex-col gap-2">
          <h3 className="text-sm text-muted-foreground">{placeName(giver)}</h3>
          <ul className="flex flex-col gap-2">
            {offersOf(giver, SOMEONE, round).map((o) => (
              <li key={o.id} className="flex items-center justify-between gap-3 rounded-xl bg-muted/50 px-3 py-2">
                <span className="min-w-0">
                  {textOf(errandSaid(o))}
                  {o.is === 'clear' && <span className="block text-xs text-muted-foreground">{t('weat.errand.robots', { n: o.n })}</span>}
                </span>
                <Money n={o.pay} className="font-medium" />
              </li>
            ))}
          </ul>
        </section>
      ))}
    </Part>
  )
}
