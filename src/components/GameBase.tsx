import { type ReactNode, type RefObject, useEffect, useState } from 'react'

import DevPanel from '@/components/DevPanel'
import { GlassToast, GlassToaster, GlassToastTitle } from '@/components/liquid-glass/glass-toast'
import { renderingTuning } from '@/game/rendering'
import type { DevConfig } from '@/game/tunable'

/**
 * The panel: on the dev server, and on a local build made with PUBLIC_DEV_PANEL=1 in .env (to tune on a phone,
 * which the dev server is slow for). Never on the site itself: the deploys are built without .env.
 */
const DEV_PANEL = import.meta.env.DEV || (import.meta.env.PUBLIC_DEV_PANEL === '1' && typeof location !== 'undefined' && location.hostname !== 'games.wintery.io')

/** Between the game's top row and the status under it (px). */
const STATUS_GAP = 12

/**
 * What every game's screen is set in: the game; its status, in toasts, the same in every game (see
 * status.ts), at the top in the middle, just under `statusBelow` (the game's own top row; under the bar
 * without one); and on the dev server the panel (the same for every game), with the settings every game
 * shares first, then the settings and actions the game hands it.
 */
export default function GameBase({ dev, statusBelow, children }: { dev?: DevConfig; statusBelow?: RefObject<HTMLElement | null>; children: ReactNode }) {
  const [at, setAt] = useState(16)
  useEffect(() => {
    const fit = () => {
      const el = statusBelow?.current
      const bar = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--bar')) || 0
      setAt(Math.round((el ? el.getBoundingClientRect().bottom : bar) + STATUS_GAP))
    }
    fit()
    const ro = new ResizeObserver(fit)
    ro.observe(document.documentElement)
    if (statusBelow?.current) ro.observe(statusBelow.current)
    return () => ro.disconnect()
  }, [statusBelow])
  return (
    <>
      <GlassToaster side="top" align="center" offset={at} maxVisible={1} labels={{ less: '收起', clear: '清除' }} gather={false} className="pointer-events-none">
        {() => (
          <GlassToast className="pointer-events-none [&>button[aria-label=Close]]:hidden">
            <GlassToastTitle />
          </GlassToast>
        )}
      </GlassToaster>
      {children}
      {DEV_PANEL && dev && <DevPanel config={{ ...dev, tunables: [renderingTuning, ...dev.tunables] }} />}
    </>
  )
}
