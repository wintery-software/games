import { type Ref, useEffect, useRef } from 'react'

import { cn } from 'cn'
import { WeatTip } from '@/components/WeatTip'
import { t } from '@/i18n'
import { sceneReady } from '@/layouts/curtain'
import { pixelFontsReady } from '@/shared/pixelText'
import type { Trouble } from '@/weat/play'
import { BODY } from '@/weat/style'

/** How long it takes to go (ms). */
const GO_MS = 450
/** The logo, as large as the page's own has it (Layout.astro). */
const LOGO = { src: '/icons/weat/logo.png', width: 888, height: 687, alt: '', draggable: false }
const LOGO_SIZE = 'h-auto w-[min(72vw,360px)] landscape-phone:w-[260px]'

/**
 * Weat's loading screen, in the place of the page's own (Layout.astro) from the moment the game is there, and as it
 * looks: the logo, dark, filled from the left by as much of the world as is ready (`fill`: its `--loaded` written to, many times a second), and under it a word on
 * being human, another every few seconds, or what keeps the player out (`trouble`). It is what the game shows first (`of`: its canvas), and goes once they are in the world.
 * It waits unseen while the opening is shown (`isAside`: WeatOpening.tsx).
 * It is there again for one who is to be up after a fall (`isAgain`), with that one word alone to its end: never a second line beside it (the user's, 2026-12-24).
 */
export default function Loading({ of, fill, trouble, isAgain, isAside, isOver, onGone }: { of: () => Element; fill: Ref<HTMLDivElement>; trouble: Trouble | null; isAgain: boolean; isAside: boolean; isOver: boolean; onGone: () => void }) {
  const logo = useRef<HTMLImageElement>(null)
  useEffect(() => {
    let raf = 0
    let isLeft = false
    const shown = () => {
      if (!isLeft) raf = requestAnimationFrame(() => (raf = requestAnimationFrame(() => sceneReady(of()))))
    }
    void Promise.allSettled([logo.current!.decode(), pixelFontsReady()]).then(shown)
    return () => ((isLeft = true), cancelAnimationFrame(raf))
  }, [])
  useEffect(() => {
    if (!isOver) return
    const timer = setTimeout(onGone, GO_MS)
    return () => clearTimeout(timer)
  }, [isOver, onGone])
  return (
    <div className={cn('dark fixed inset-0 z-40 grid place-items-center bg-world transition-opacity ease-out', isOver && 'pointer-events-none opacity-0', isAside && 'invisible')} style={{ transitionDuration: `${GO_MS}ms` }}>
      <div className="relative">
        <div ref={fill} role="progressbar" aria-label={t('weat.hud.loading')} aria-valuemin={0} aria-valuemax={100} aria-valuenow={0}>
          <img ref={logo} {...LOGO} className={cn(LOGO_SIZE, 'boot-logo')} />
          {/* (Empty while the page's own is still over it: it is seen to fill from its left edge.) */}
          <img {...LOGO} className={cn(LOGO_SIZE, 'absolute inset-0 transition-[clip-path] duration-300 ease-out [clip-path:inset(0_calc(100%-var(--loaded,0%))_0_0)] in-[:root:has(#boot)]:[clip-path:inset(0_100%_0_0)]')} />
        </div>
        {/* (Out of the way: the logo stays where the page's own is.) */}
        <div className="absolute top-full left-1/2 mt-6 w-[min(88vw,30rem)] -translate-x-1/2 text-center landscape-phone:mt-4">
          {trouble ? <p role="alert" className={cn(BODY, 'text-foreground')}>{t(trouble)}</p> : <WeatTip isOne={isAgain} />}
        </div>
      </div>
    </div>
  )
}
