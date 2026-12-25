import { useSyncExternalStore } from 'react'

import { type Formats, readFormats } from '@/shared/formats'
import { DEFAULTS, loadSettings, saveSettings, type Settings } from '@/shared/settings'

// The player's settings (src/shared/settings.ts), one copy for the page: the menu GameBase shows and the
// game's own items in it change the same settings, and every game reads them from here.

let current: Settings | null = null
const listeners = new Set<() => void>()

function get() {
  return (current ??= loadSettings())
}

/** The settings now, for code outside React. */
export const settingsNow = get
if (typeof localStorage !== 'undefined') readFormats(() => get().formats)

/** Changes the settings, and keeps them in this browser. */
export function changeSettings(p: Partial<Settings>) {
  current = { ...get(), ...p }
  saveSettings(current)
  for (const l of listeners) l()
}

/** Hears every change of the settings; undone by what it returns. */
export function watchSettings(l: () => void) {
  listeners.add(l)
  return () => {
    listeners.delete(l)
  }
}

/** The settings, and the way to change them. */
export function useSettings(): [Settings, typeof changeSettings] {
  const s = useSyncExternalStore(
    watchSettings,
    get,
    () => DEFAULTS,
  )
  return [s, changeSettings]
}

/** How dates, times, numbers and money are written, and draws again when that changes. */
export const useFormats = (): Formats =>
  useSyncExternalStore(
    watchSettings,
    () => get().formats,
    () => DEFAULTS.formats,
  )
