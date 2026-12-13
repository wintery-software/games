import { useEffect, useState } from 'react'

/**
 * A phone held sideways: a landscape screen too short for the layout of a computer's (in CSS, the
 * `landscape-phone:` variant, global.css). Every game has its own layout for it, and for a phone held upright.
 */
export const LANDSCAPE_PHONE = '(orientation: landscape) and (max-height: 540px)'

/** Whether the screen is a phone held sideways now. */
export const isLandscapePhone = () => typeof matchMedia !== 'undefined' && matchMedia(LANDSCAPE_PHONE).matches

/** Whether the screen is a phone held sideways, following it as the phone turns. */
export function useLandscapePhone() {
  const [on, setOn] = useState(isLandscapePhone)
  useEffect(() => {
    const q = matchMedia(LANDSCAPE_PHONE)
    const change = () => setOn(q.matches)
    change()
    q.addEventListener('change', change)
    return () => q.removeEventListener('change', change)
  }, [])
  return on
}
