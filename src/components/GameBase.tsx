import type { ReactNode } from 'react'

import DevPanel from '@/components/DevPanel'
import { renderingTuning } from '@/game/rendering'
import type { DevConfig } from '@/game/tunable'

/**
 * The panel: on the dev server, and on a local build made with PUBLIC_DEV_PANEL=1 in .env (to tune on a phone,
 * which the dev server is slow for). Never on the site itself: the deploys are built without .env.
 */
const DEV_PANEL = import.meta.env.DEV || (import.meta.env.PUBLIC_DEV_PANEL === '1' && typeof location !== 'undefined' && location.hostname !== 'games.wintery.io')

/**
 * What every game's screen is set in: the game, and on the dev server the panel (the same for every game),
 * with the settings every game shares first, then the settings and actions the game hands it.
 */
export default function GameBase({ dev, children }: { dev?: DevConfig; children: ReactNode }) {
  return (
    <>
      {children}
      {DEV_PANEL && dev && <DevPanel config={{ ...dev, tunables: [renderingTuning, ...dev.tunables] }} />}
    </>
  )
}
