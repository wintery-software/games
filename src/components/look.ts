import { useLayoutEffect, useSyncExternalStore } from 'react'

import { settingsNow, useSettings, watchSettings } from '@/components/useSettings'
import type { Look } from '@/shared/settings'

// How the controls look, the player's choice in the settings (Settings.tsx): the kit's liquid glass, or plain
// shadcn/ui. Every control comes from components/kit.tsx, which draws the one chosen; the rest of the site asks
// here whether there is glass on the page (the 3D scenes keep their pictures for it, and tell it when they change).
// A screen may keep to one look whatever the player chose (useForcedLook): a Flash game, whose picture changes
// too fast for glass over it to read, is always plain; Weat's interface is in squares, `pixel`, a look no other screen
// has and no player chooses: the plain controls, each in the shape styles/pixel.css has for it.

/** How the controls of a screen look: as the player chose, or as the screen has it. */
export type ScreenLook = Look | 'pixel'

/** The look a screen keeps to while it is shown; null for the player's. */
let forced: ScreenLook | null = null
const forcedListeners = new Set<() => void>()
const watchForced = (l: () => void) => {
  forcedListeners.add(l)
  return () => {
    forcedListeners.delete(l)
  }
}

/** Whether the controls are glass now. */
export const glassOn = () => (forced ?? settingsNow().look) === 'glass'

/** How the controls look, and draws again when that changes. */
export function useLook(): ScreenLook {
  const [settings] = useSettings()
  const kept = useSyncExternalStore(
    watchForced,
    () => forced,
    () => null,
  )
  return kept ?? settings.look
}
/** Whether the controls are glass, and draws again when that changes. */
export const useGlass = () => useLook() === 'glass'

/** Keeps the controls to `look` while the screen calling it is shown, whatever the player chose. */
export function useForcedLook(look: ScreenLook) {
  useLayoutEffect(() => {
    forced = look
    dressPage()
    for (const l of forcedListeners) l()
    return () => {
      forced = null
      dressPage()
      for (const l of forcedListeners) l()
    }
  }, [look])
}

/**
 * shadcn/ui's radii and border colours hold only under `.shadcn` (global.css), and its popups are put at the end of
 * the page: with the plain look the whole page carries the class.
 */
export function dressPage() {
  document.documentElement.classList.toggle('shadcn', !glassOn())
}

if (typeof document !== 'undefined') {
  dressPage()
  watchSettings(dressPage)
}
