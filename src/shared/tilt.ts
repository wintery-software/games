// The device's lean: the motion sensor's pull of gravity, on the screen's own axes, less a slow
// average of it (how the device is held). What is left is how it leans right now; the 3D camera
// leans with it (stage.ts), and nothing else does. iOS asks the person first, and only on a press and over
// https: call `askTilt` from one.

type Asking = { requestPermission?: () => Promise<'granted' | 'denied'> }

/** A lean of this much gravity on the screen counts in full. */
const FULL = 0.25
/** Seconds the reading and the way it is held take to follow the sensor (slow enough that a shaking hand does not shake the camera). */
const QUICK_S = 0.2
const HELD_S = 1.6

let stop: (() => void) | null = null

/** The lean now, on screen axes, -1..1 each (0, 0: as held), to read each frame. */
export const tilt = { x: 0, y: 0 }

/** Asks for the motion sensor where the browser wants that (iOS), from a press. True once it may be read. */
export async function askTilt(): Promise<boolean> {
  const ask = (globalThis.DeviceMotionEvent as Asking | undefined)?.requestPermission
  if (!ask) return typeof DeviceMotionEvent !== 'undefined'
  try {
    return (await ask()) === 'granted'
  } catch {
    return false
  }
}

/** Starts following the device's lean; the function returned stops it and sets it back to none. */
export function startTilt(): () => void {
  stop?.()
  if (typeof DeviceMotionEvent === 'undefined' || matchMedia('(prefers-reduced-motion: reduce)').matches) return () => {}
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
    fx += (sx - fx) * Math.min(1, dt / QUICK_S)
    fy += (sy - fy) * Math.min(1, dt / QUICK_S)
    hx += (fx - hx) * Math.min(1, dt / HELD_S)
    hy += (fy - hy) * Math.min(1, dt / HELD_S)
    if (!raf)
      raf = requestAnimationFrame(() => {
        raf = 0
        tilt.x = Math.max(-1, Math.min(1, (fx - hx) / FULL))
        tilt.y = Math.max(-1, Math.min(1, (fy - hy) / FULL))
      })
  }
  addEventListener('devicemotion', motion)
  const end = () => {
    removeEventListener('devicemotion', motion)
    cancelAnimationFrame(raf)
    tilt.x = tilt.y = 0
    if (stop === end) stop = null
  }
  stop = end
  return end
}
