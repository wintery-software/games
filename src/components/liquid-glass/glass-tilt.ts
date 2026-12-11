// Glass that follows the device's lean: the motion sensor's pull of gravity, on the screen's own
// axes, less a slow average of it (how the device is held). What is left is how it leans or
// shakes right now, and the engine turns every glass's light and bend with it (GlassEngine.tilt).
// iOS asks the person first, and only on a press and over https: call `askGlassTilt` from one.

import { getGlassEngine } from './engine'

type Asking = { requestPermission?: () => Promise<'granted' | 'denied'> }

/** A lean of this much gravity on the screen counts in full. */
const FULL = 0.35
/** Seconds the reading and the way it is held take to follow the sensor. */
const QUICK = 0.06
const HELD = 1.6

let stop: (() => void) | null = null

/** The lean the glass is drawn with now (as GlassEngine.tilt takes it), for anything else on the page lit by the same light to read each frame. */
export const glassTilt = { x: 0, y: 0 }

/** Asks for the motion sensor where the browser wants that (iOS), from a press. True once it may be read. */
export async function askGlassTilt(): Promise<boolean> {
  const ask = (globalThis.DeviceMotionEvent as Asking | undefined)?.requestPermission
  if (!ask) return typeof DeviceMotionEvent !== 'undefined'
  try {
    return (await ask()) === 'granted'
  } catch {
    return false
  }
}

/** Starts following the device's lean; the function returned stops it and puts the glass back. */
export function startGlassTilt(): () => void {
  stop?.()
  const engine = getGlassEngine()
  if (!engine || typeof DeviceMotionEvent === 'undefined' || matchMedia('(prefers-reduced-motion: reduce)').matches) return () => {}
  let fx = 0
  let fy = 0
  let hx = 0
  let hy = 0
  let last = 0
  let raf = 0
  const motion = (e: DeviceMotionEvent) => {
    const a = e.accelerationIncludingGravity
    if (a?.x == null || a.y == null) return
    // Gravity on the device's axes (x right, y up: the sensor reads the push against it), turned to the screen's (y down).
    const angle = ((screen.orientation?.angle ?? 0) * Math.PI) / 180
    const gx = -a.x / 9.81
    const gy = a.y / 9.81
    const sx = gx * Math.cos(angle) + gy * Math.sin(angle)
    const sy = -gx * Math.sin(angle) + gy * Math.cos(angle)
    const now = e.timeStamp / 1000
    const dt = last ? Math.min(now - last, 0.2) : 0
    if (!last) {
      fx = hx = sx
      fy = hy = sy
    }
    last = now
    fx += (sx - fx) * Math.min(1, dt / QUICK)
    fy += (sy - fy) * Math.min(1, dt / QUICK)
    hx += (fx - hx) * Math.min(1, dt / HELD)
    hy += (fy - hy) * Math.min(1, dt / HELD)
    if (!raf)
      raf = requestAnimationFrame(() => {
        raf = 0
        glassTilt.x = Math.max(-1, Math.min(1, (fx - hx) / FULL))
        glassTilt.y = Math.max(-1, Math.min(1, (fy - hy) / FULL))
        engine.tilt(glassTilt.x, glassTilt.y)
      })
  }
  addEventListener('devicemotion', motion)
  const end = () => {
    removeEventListener('devicemotion', motion)
    cancelAnimationFrame(raf)
    glassTilt.x = glassTilt.y = 0
    engine.tilt(0, 0)
    if (stop === end) stop = null
  }
  stop = end
  return end
}
