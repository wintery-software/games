import { useEffect, type CSSProperties } from 'react'

import { GlassButton, GlassCard } from '@/components/liquid-glass'
import { CardArt, ChipArt } from '@/components/CardArt'
import { BackButton, Clock, COL } from '@/components/ui'
import { useNav } from '@/components/useNav'
import type { Chip } from '@/cards/blackjack'

/** On the felt: a blackjack (A♠ and K♥) fanned over a short stack of chips. */
function HandArt() {
  const stack: Chip[] = [100, 25, 25, 5]
  return (
    <div className="relative aspect-[16/10] overflow-hidden rounded-[22px] bg-[radial-gradient(120%_100%_at_50%_30%,#17704a,#0a3424)] ring-1 ring-black/10 ring-inset">
      <div className="absolute top-[18%] left-[30%] flex">
        <span className="origin-bottom -rotate-[9deg] drop-shadow-[0_3px_4px_rgba(0,0,0,0.45)]">
          <CardArt card={{ rank: 1, suit: 's', id: 0 }} width={72} className="rounded-[4px]" />
        </span>
        <span className="-ml-9 mt-1 origin-bottom rotate-[7deg] drop-shadow-[0_3px_4px_rgba(0,0,0,0.45)]">
          <CardArt card={{ rank: 13, suit: 'h', id: 1 }} width={72} className="rounded-[4px]" />
        </span>
      </div>
      <div className="absolute right-[12%] bottom-[18%] h-[60px] w-[46px]">
        {stack.map((c, i) => (
          <span key={i} className="absolute drop-shadow-[0_2px_1px_rgba(0,0,0,0.5)]" style={{ bottom: i * 5, left: (i % 2) - 0.5, transform: 'scaleY(0.82)' }}>
            <ChipArt chip={c} size={44} />
          </span>
        ))}
      </div>
    </div>
  )
}

export default function CardRoomMenu() {
  useNav('/')
  useEffect(() => {
    document.querySelector<HTMLElement>('[data-nav]')?.focus({ preventScroll: true })
  }, [])

  return (
    <div className="flex min-h-dvh flex-col">
      <header className={`${COL} flex items-center justify-between gap-4 pt-[max(22px,env(safe-area-inset-top))]`}>
        <div className="flex items-center gap-4">
          <BackButton href="/" label="返回" />
          <h1 className="text-[22px] font-semibold tracking-[-0.02em]">棋牌</h1>
        </div>
        <Clock />
      </header>

      <main className={`${COL} flex flex-1 items-center py-12`}>
        <ul className="flex flex-wrap gap-6">
          <li className="rise" style={{ '--d': '80ms' } as CSSProperties}>
            <GlassCard className="w-[min(340px,calc(100vw-32px))] rounded-[34px] p-3">
              <HandArt />
              <div className="px-3 pt-5 pb-3">
                <h2 className="text-[26px] font-semibold tracking-[-0.02em]">21点</h2>
                <p className="mt-1 text-[14px] text-slate-500 dark:text-slate-400">六副牌 · 庄家 17 点停牌 · Blackjack 赔 3 比 2</p>
                <GlassButton asChild size="lg" material="tinted" className="mt-5 w-full bg-emerald-600 text-white dark:bg-emerald-400 dark:text-emerald-950">
                  <a href="/cards/blackjack/" data-nav>
                    入座
                  </a>
                </GlassButton>
              </div>
            </GlassCard>
          </li>
        </ul>
      </main>

      <footer className={`${COL} pb-[max(28px,env(safe-area-inset-bottom))] text-[13px] text-slate-500 dark:text-slate-400`}>
        <a href="https://wintery.io" className="underline-offset-[3px] hover:text-slate-900 hover:underline dark:hover:text-slate-100">
          wintery.io
        </a>
      </footer>
    </div>
  )
}
