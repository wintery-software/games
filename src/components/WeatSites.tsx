import { useEffect, useRef, useState } from 'react'
import { cn } from 'cn'

import { ACCENT } from '@/components/accent'
import { DialogHead } from '@/components/DialogHead'
import { GlassButton, GlassCard, GlassDialogContent } from '@/components/kit'
import { Coins } from '@/components/WeatCoins'
import { Picture } from '@/components/WeatPack'
import { GearName } from '@/components/WeatGearName'
import type { Panel, PanelProps } from '@/components/WeatRoom'
import { billsOf } from '@/weat/medical'
import type { SearchShown } from '@/weat/siteActs'
import { BAR, CONTROL, GROUND, PANEL_SMALL, WHOLE } from '@/weat/style'

// What is done in the places left behind (weat/siteActs.ts), on the screen: a box searched, beside the controls, while
// the world goes on; and the doctor's bill at the aid station.

const SECOND_MS = 1000
/** What came of a search is told for so long (ms). */
const TOLD_MS = 4000

/** How far a search is; over, it asks for what is in the box. */
function Searching({ s, onDone }: { s: number; onDone: () => void }) {
  const bar = useRef<HTMLSpanElement>(null)
  const done = useRef(onDone)
  done.current = onDone
  useEffect(() => {
    bar.current?.animate([{ scale: '0 1' }, { scale: '1 1' }], { duration: s * SECOND_MS, fill: 'forwards' })
    const timer = setTimeout(() => done.current(), s * SECOND_MS)
    return () => clearTimeout(timer)
  }, [s])
  return (
    <span role="progressbar" aria-label="搜索" className={cn(BAR, 'my-1.5 block h-1.5')}>
      <span ref={bar} className="block h-full origin-left scale-x-0 bg-sky-300" />
    </span>
  )
}

/** The box one is at, once it is searched: what came of it. (Its name is over it.) */
function SearchView({ shows, ask, pictureOf }: PanelProps) {
  // (What it showed the last time one was here is no news.)
  const old = useRef(shows)
  const now = shows === old.current ? undefined : (shows as SearchShown | undefined)
  const begun = useRef(0)
  const last = useRef(now)
  if (last.current !== now) (last.current = now), begun.current++
  const [told, setTold] = useState<SearchShown>()
  useEffect(() => {
    if (!now || now.is === 'begun') return
    const timer = setTimeout(() => setTold(now), TOLD_MS)
    return () => clearTimeout(timer)
  }, [now])
  if (!now) return null
  return (
    <GlassCard
      className={cn(CONTROL, GROUND, 'flex flex-col gap-1 !p-3 text-[15px] leading-5 transition-[opacity,visibility] duration-500 ease-out', now.is === 'begun' ? 'w-48' : 'w-fit max-w-56', told === now && 'invisible opacity-0')}
      aria-live="polite"
    >
      {now?.is === 'begun' && <Searching key={begun.current} s={now.s} onDone={() => ask({ isDone: true })} />}
      {now?.is === 'stopped' && <span className="text-destructive">搜索中断</span>}
      {(now?.is === 'empty' || (now?.is === 'found' && !now.got.length && !now.coins && !now.isLeft)) && <span className="text-muted-foreground">空</span>}
      {now?.is === 'found' && (
        <>
          {now.got.map(({ kind, n, q }, i) => (
            <span key={i} className="flex items-center gap-2">
              <Picture src={pictureOf(kind)} className="size-6" />
              <span className={cn(WHOLE, 'flex-1')}>
                <GearName stack={{ kind, q }} />
              </span>
              <span className="tabular-nums">×{n}</span>
            </span>
          ))}
          {!!now.coins && <Coins n={now.coins} />}
          {now.isLeft && <span className="text-destructive">背包已满</span>}
        </>
      )}
    </GlassCard>
  )
}

function TreatView({ own, ask }: PanelProps) {
  const bills = billsOf(own)
  return (
    <GlassDialogContent className={PANEL_SMALL}>
      <DialogHead title="治疗">
        <Coins n={own.coins} />
      </DialogHead>
      {bills.length ? (
        <ul className="flex flex-col gap-2">
          {bills.map(({ what, name, coins }) => (
            <li key={what} className="flex min-h-10 items-center gap-3 text-[15px]">
              <span className="flex-1 font-medium">{name}</span>
              <Coins n={coins} />
              <GlassButton size="md" material="tinted" className={ACCENT} aria-label={`治疗${name}`} disabled={own.coins < coins} onClick={() => ask({ what })}>
                治疗
              </GlassButton>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-muted-foreground text-[15px]">无需治疗</p>
      )}
    </GlassDialogContent>
  )
}

export const SITE_PANELS: Record<string, Panel> = {
  search: { is: 'beside', View: SearchView },
  treat: { is: 'dialog', View: TreatView },
}
