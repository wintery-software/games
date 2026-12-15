import { useEffect } from 'react'

import { askTilt, startTilt } from '@/shared/tilt'

/**
 * Following the device's lean is off for now, and its setting hidden: it made the games stutter and ran the
 * battery down. Off, nothing listens to the sensor and the lean stays 0, which costs the frames nothing.
 */
export const TILT_ENABLED = false

/**
 * Follows the device's lean (src/shared/tilt.ts) while `on`, on a touch screen: every game's 3D camera leans
 * with the phone. iOS asks first, and only from a tap: the first one after this.
 */
export function useTilt(on: boolean) {
  useEffect(() => {
    if (!on || !matchMedia('(pointer: coarse)').matches) return
    let end = () => {}
    let gone = false
    const go = () =>
      void askTilt().then((ok) => {
        if (ok && !gone) end = startTilt()
      })
    const asks = typeof (globalThis.DeviceMotionEvent as { requestPermission?: unknown } | undefined)?.requestPermission === 'function'
    if (asks) addEventListener('touchend', go, { once: true })
    else go()
    return () => {
      gone = true
      removeEventListener('touchend', go)
      end()
    }
  }, [on])
}
