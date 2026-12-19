import { settingsNow, useSettings, watchSettings } from '@/components/useSettings'

// How the controls look, the player's choice in the settings (Settings.tsx): the kit's liquid glass, or plain
// shadcn/ui. Every control comes from components/kit.tsx, which draws the one chosen; the rest of the site asks
// here whether there is glass on the page (the 3D scenes keep their pictures for it, and tell it when they change).

/** Whether the controls are glass now. */
export const glassOn = () => settingsNow().look === 'glass'

/** Whether the controls are glass, and draws again when that changes. */
export const useGlass = () => useSettings()[0].look === 'glass'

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
