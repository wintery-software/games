import { useEffect, useState } from 'react'

/**
 * A phone held sideways: a landscape screen too short for the layout of a computer's (in CSS, the
 * `landscape-phone:` variant, global.css). Every game has its own layout for it, and for a phone held upright.
 */
export const LANDSCAPE_PHONE_QUERY = '(orientation: landscape) and (max-height: 540px)'

/** Whether the screen is a phone held sideways now. */
export const isLandscapePhone = () => typeof matchMedia !== 'undefined' && matchMedia(LANDSCAPE_PHONE_QUERY).matches

/** A screen narrower than Tailwind's `sm` (640 px): a phone held upright (in CSS, `max-sm:`). */
export const NARROW = '(max-width: 639.98px)'

/** Whether a media query holds, following it as the screen changes. */
export function useMedia(query: string) {
  const [on, setOn] = useState(() => typeof matchMedia !== 'undefined' && matchMedia(query).matches)
  useEffect(() => {
    const q = matchMedia(query)
    const change = () => setOn(q.matches)
    change()
    q.addEventListener('change', change)
    return () => q.removeEventListener('change', change)
  }, [query])
  return on
}

/** Whether the screen is a phone held sideways, following it as the phone turns. */
export function useLandscapePhone() {
  return useMedia(LANDSCAPE_PHONE_QUERY)
}

/** Whether the screen is narrower than `sm` (NARROW), following it as it changes. */
export function useNarrow() {
  return useMedia(NARROW)
}

/** Whether the screen is a phone held upright, following it as the phone turns. (Both hooks each time: one left out as the phone turns would take the whole game down.) */
export function useUprightPhone() {
  const isNarrow = useNarrow()
  const isSideways = useLandscapePhone()
  return isNarrow && !isSideways
}

/** A CSS length (`var(--side)`, `env(safe-area-inset-bottom)` …) in CSS px, as the page has it now. */
export function cssPx(length: string) {
  if (typeof document === 'undefined') return 0
  const probe = document.createElement('div')
  probe.style.cssText = `position: fixed; visibility: hidden; pointer-events: none; width: 0; height: ${length}`
  document.body.append(probe)
  const v = probe.getBoundingClientRect().height
  probe.remove()
  return v
}
