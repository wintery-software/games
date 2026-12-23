import { useSyncExternalStore } from 'react'

// The site run as an app of its own, from the home screen or the dock (Install.tsx): with none of the browser's controls.

const APP_QUERY = '(display-mode: standalone), (display-mode: fullscreen)'

export const isInstalled = () => matchMedia(APP_QUERY).matches || (navigator as { standalone?: boolean }).standalone === true

function onChange(fn: () => void) {
  const query = matchMedia(APP_QUERY)
  query.addEventListener('change', fn)
  return () => query.removeEventListener('change', fn)
}
export const useInstalled = () => useSyncExternalStore(onChange, isInstalled, () => false)
