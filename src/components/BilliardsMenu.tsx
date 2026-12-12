import { useEffect } from 'react'

import { GlassButton, GlassCard } from '@/components/liquid-glass'
import { BackButton, BallIcon, Clock, COL } from '@/components/ui'
import { useNav } from '@/components/useNav'
import { rackOrder } from '@/game/table'

// A fixed rack for the card, so it looks the same on every visit.
const RACK = (() => {
  let seed = 7
  return rackOrder(() => ((seed = (seed * 16807) % 2147483647) / 2147483647))
})()

function RackArt() {
  // Hex packing, in units of one ball: the apex on the left, rows opening to the right.
  const balls: { n: number; x: number; y: number }[] = [{ n: 0, x: -4.2, y: 0 }]
  let k = 0
  for (let row = 0; row < 5; row++) {
    for (let j = 0; j <= row; j++) balls.push({ n: RACK[k++], x: row * 0.87, y: j - row / 2 })
  }
  const size = 9 // % of the art's width per ball
  return (
    <div className="relative aspect-[16/10] overflow-hidden rounded-[22px] bg-[radial-gradient(120%_100%_at_50%_30%,#1b7347,#0a3a22)] ring-1 ring-black/10 ring-inset">
      {balls.map((b) => (
        <span
          key={b.n}
          className="absolute"
          style={{ width: `${size}%`, left: `${58 + (b.x - 0.5) * size}%`, top: `${50 + ((b.y - 0.5) * size * 16) / 10}%` }}
        >
          <BallIcon n={b.n} number size={64} className="block h-auto w-full drop-shadow-[0_2px_2px_rgba(2,6,23,0.35)]" />
        </span>
      ))}
    </div>
  )
}

export default function BilliardsMenu() {
  useNav('/')
  useEffect(() => {
    document.querySelector<HTMLElement>('[data-nav]')?.focus({ preventScroll: true })
  }, [])

  return (
    <div className="flex min-h-dvh flex-col">
      <header className={`${COL} flex items-center justify-between gap-4 pt-[max(22px,env(safe-area-inset-top))]`}>
        <div className="flex items-center gap-4">
          <BackButton href="/" label="返回" size="lg" />
          <h1 className="text-[22px] font-semibold tracking-[-0.02em]">台球</h1>
        </div>
        <Clock />
      </header>

      <main className={`${COL} flex flex-1 items-center py-12`}>
        <ul className="flex flex-wrap gap-6">
          <li className="rise" style={{ '--d': '80ms' } as React.CSSProperties}>
            <GlassCard className="w-[min(340px,calc(100vw-32px))] rounded-[34px] p-3">
              <RackArt />
              <div className="px-3 pt-5 pb-3">
                <h2 className="text-[26px] font-semibold tracking-[-0.02em]">中式八球</h2>
                <GlassButton asChild size="lg" material="tinted" className="mt-5 w-full bg-sky-700 text-white dark:bg-sky-400 dark:text-sky-950">
                  <a href="/billiards/eight-ball/?vs=online" data-nav>
                    在线对战
                  </a>
                </GlassButton>
                <div className="mt-3 flex gap-3">
                  <GlassButton asChild size="lg" material="clear" className="flex-1">
                    <a href="/billiards/eight-ball/?vs=ai" data-nav>
                      人机对战
                    </a>
                  </GlassButton>
                  <GlassButton asChild size="lg" material="clear" className="flex-1">
                    <a href="/billiards/eight-ball/?vs=duo" data-nav>
                      双人对战
                    </a>
                  </GlassButton>
                </div>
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
