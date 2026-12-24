import { type Ref, useEffect, useRef } from 'react'

import { cn } from 'cn'
import { WeatTip } from '@/components/WeatTip'
import { t } from '@/i18n'
import { sceneReady } from '@/layouts/curtain'
import type { Trouble } from '@/weat/play'
import { BAR, BODY, FULL } from '@/weat/style'

/** How long it takes to go (ms). */
const GO_MS = 450

/**
 * Weat's loading screen, in the place of the page's own (Layout.astro) from the moment the game is there, and as it
 * looks: the logo, and under it how much of the world is ready (`bar`: written to, many times a second), and a word on
 * being human, another every few seconds, or what keeps the player out (`trouble`). It is what the game shows first (`of`: its canvas), and goes once they are in the world.
 * It waits unseen while the opening is shown (`isAside`: WeatOpening.tsx).
 * It is there again for one who is to be up after a fall (`isAgain`), with that one word alone to its end: never a second line beside it (the user's, 2026-12-24).
 */
export default function Loading({ of, bar, trouble, isAgain, isAside, isOver, onGone }: { of: () => Element; bar: Ref<HTMLDivElement>; trouble: Trouble | null; isAgain: boolean; isAside: boolean; isOver: boolean; onGone: () => void }) {
  const logo = useRef<HTMLImageElement>(null)
  useEffect(() => {
    let raf = 0
    let isLeft = false
    const shown = () => {
      if (!isLeft) raf = requestAnimationFrame(() => (raf = requestAnimationFrame(() => sceneReady(of()))))
    }
    logo.current!.decode().then(shown, shown)
    return () => ((isLeft = true), cancelAnimationFrame(raf))
  }, [])
  useEffect(() => {
    if (!isOver) return
    const timer = setTimeout(onGone, GO_MS)
    return () => clearTimeout(timer)
  }, [isOver, onGone])
  return (
    <div className={cn('dark fixed inset-0 z-40 grid place-items-center bg-world transition-opacity ease-out', isOver && 'pointer-events-none opacity-0', isAside && 'invisible')} style={{ transitionDuration: `${GO_MS}ms` }}>
      <div className="relative flex flex-col items-center gap-6">
        <img ref={logo} src="/icons/weat/logo.png" width={888} height={687} alt="Weat" draggable={false} className="h-auto w-[min(72vw,360px)] landscape-phone:w-[260px]" />
        <div className={cn(BAR, 'relative h-1.5 w-24')}>
          <div ref={bar} role="progressbar" aria-label={t('weat.hud.loading')} aria-valuemin={0} aria-valuemax={100} aria-valuenow={0} className={cn(FULL, 'h-full -translate-x-full bg-highlight transition-[translate] duration-200 ease-out')} />
        </div>
        {/* (Off the column: the logo and the bar stay where the page's own have them.) */}
        <div className="absolute top-full left-1/2 mt-6 w-[min(88vw,30rem)] -translate-x-1/2 text-center landscape-phone:mt-4">
          {trouble ? <p role="alert" className={cn(BODY, 'text-foreground')}>{t(trouble)}</p> : <WeatTip isOne={isAgain} />}
        </div>
      </div>
    </div>
  )
}
