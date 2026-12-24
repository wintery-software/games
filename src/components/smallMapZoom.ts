import { useSyncExternalStore } from 'react'

import { ZOOM_FIRST, zoomOf } from '@/weat/mapZoom'

// How near the player has the small map (weat/mapZoom.ts), one for the bar beside it and the key, kept in this browser.

const KEY = 'games:weat-map-zoom'
let current: number | null = null
const listeners = new Set<() => void>()

function kept() {
  try {
    return zoomOf(parseFloat(localStorage.getItem(KEY) ?? `${ZOOM_FIRST}`))
  } catch {
    // (No storage: as the first time.)
    return ZOOM_FIRST
  }
}

export const smallMapZoom = () => (current ??= kept())

export function setSmallMapZoom(to: number) {
  current = zoomOf(to)
  try {
    localStorage.setItem(KEY, `${current}`)
  } catch {
    // (No storage: not kept.)
  }
  for (const l of listeners) l()
}

function watch(l: () => void) {
  listeners.add(l)
  return () => void listeners.delete(l)
}

export const useSmallMapZoom = () => useSyncExternalStore(watch, smallMapZoom, () => ZOOM_FIRST)
