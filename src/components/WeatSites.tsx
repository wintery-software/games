import { useEffect, useRef } from 'react'
import { Coins01Icon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import { cn } from 'cn'

import { ACCENT } from '@/components/accent'
import { GlassButton, GlassCard, GlassDialogClose, GlassDialogContent, GlassDialogFooter, GlassDialogTitle } from '@/components/kit'
import { Picture } from '@/components/WeatPack'
import { QUALITY_TEXT } from '@/components/weatQuality'
import type { Panel, PanelProps } from '@/components/WeatRoom'
import { gearIn } from '@/weat/gear'
import { billsOf } from '@/weat/medical'
import type { SearchShown } from '@/weat/siteActs'

// What is done in the places left behind (weat/siteActs.ts), on the screen: a box searched, beside the controls, while
// the world goes on; and the doctor's bill at the aid station.

const SECOND_MS = 1000

const Coins = ({ n }: { n: number }) => (
  <span className="flex shrink-0 items-center gap-1 tabular-nums">
    <HugeiconsIcon icon={Coins01Icon} className="size-4" aria-label="金币" />
    {n}
  </span>
)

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
    <span role="progressbar" aria-label="搜索" className="bg-foreground/15 my-1.5 block h-1.5 overflow-hidden rounded-full">
      <span ref={bar} className="block h-full origin-left scale-x-0 rounded-full bg-sky-400" />
    </span>
  )
}

/** The box one is at: its name, and, once it is searched, what came of it. */
function SearchView({ fixture, shows, ask, pictureOf }: PanelProps) {
  // (What it showed the last time one was here is no news.)
  const old = useRef(shows)
  const now = shows === old.current ? undefined : (shows as SearchShown | undefined)
  const begun = useRef(0)
  const last = useRef(now)
  if (last.current !== now) (last.current = now), begun.current++
  return (
    <GlassCard className="flex w-48 flex-col gap-1 !rounded-2xl !p-3 text-[14px] leading-5" aria-live="polite">
      <span className="font-semibold">{fixture.name}</span>
      {now?.is === 'begun' && <Searching key={begun.current} s={now.s} onDone={() => ask({ isDone: true })} />}
      {now?.is === 'stopped' && <span className="text-destructive">搜索中断</span>}
      {(now?.is === 'empty' || (now?.is === 'found' && !now.got.length && !now.coins && !now.isLeft)) && <span className="text-muted-foreground">空</span>}
      {now?.is === 'found' && (
        <>
          {now.got.map(({ kind, n, q }, i) => (
            <span key={i} className="flex items-center gap-2">
              <Picture src={pictureOf(kind)} className="size-6" />
              <span className={cn('min-w-0 flex-1 truncate', QUALITY_TEXT[q ?? 0])}>{gearIn({ kind, q }).name}</span>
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
  const bills = billsOf(own.effects, own.health)
  return (
    <GlassDialogContent className="w-[min(92vw,420px)] landscape-phone:max-h-[calc(100dvh-1rem)]">
      <div className="flex items-center justify-between gap-3">
        <GlassDialogTitle>治疗</GlassDialogTitle>
        <Coins n={own.coins} />
      </div>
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
      <GlassDialogFooter>
        <GlassDialogClose>关闭</GlassDialogClose>
      </GlassDialogFooter>
    </GlassDialogContent>
  )
}

export const SITE_PANELS: Record<string, Panel> = {
  search: { is: 'beside', View: SearchView },
  treat: { is: 'dialog', View: TreatView },
}
