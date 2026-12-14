// Development only: the page's frame rate at its top, as the phone shows it, so that it can be read on a
// real one: ten times a second, over the last half second: frames a second, how many came late (over 1.5 × the usual frame) and the
// slowest (ms). Wherever the dev panel is (DEV_PANEL, devTools.ts), shown unless turned off in the panel
// (kept on the device). With `?off=ao,bloom,shadows,msaa,grain` the camera's passes named are left out
// (see post.ts), to see what each costs there. Never on the site.

import { DEV_PANEL } from './devTools'

export const OFF: Set<string> =
  DEV_PANEL && typeof location !== 'undefined' ? new Set((new URLSearchParams(location.search).get('off') ?? '').split(',').filter(Boolean)) : new Set()

const KEY = 'dev.fps'

/** The readout is over the last WINDOW ms, new every SHOW ms. */
const WINDOW = 500
const SHOW = 100

/** Whether the frame rate is shown (the panel's switch; on until turned off). */
export function fpsShown() {
  return DEV_PANEL && typeof localStorage !== 'undefined' && localStorage.getItem(KEY) !== 'off'
}

let box: HTMLDivElement | null = null
let raf = 0

/** Shows the frame rate (if it is to be shown), or stops showing it. */
export function devFps(on = fpsShown()) {
  if (!DEV_PANEL || typeof document === 'undefined') return
  if (!on) {
    cancelAnimationFrame(raf)
    raf = 0
    box?.remove()
    box = null
    return
  }
  if (box) return
  const el = (box = document.createElement('div'))
  el.style.cssText =
    'position:fixed;left:50%;top:calc(env(safe-area-inset-top) + 4px);transform:translateX(-50%);z-index:99999;pointer-events:none;font:600 12px ui-monospace,monospace;color:#fff;background:rgb(0 0 0 / .6);padding:2px 6px;border-radius:6px;white-space:pre'
  document.body.appendChild(el)
  const frames: { at: number; gap: number }[] = []
  let last = 0
  let shown = 0
  const tick = (now: number) => {
    if (last) frames.push({ at: now, gap: now - last })
    last = now
    while (frames.length && frames[0].at < now - WINDOW) frames.shift()
    if (now - shown >= SHOW && frames.length) {
      shown = now
      const gaps = frames.map((f) => f.gap).sort((a, b) => a - b)
      const median = gaps[gaps.length >> 1]
      const late = gaps.filter((g) => g > median * 1.5).length
      const span = Math.min(WINDOW, now - frames[0].at + frames[0].gap)
      el.textContent = `${Math.round((frames.length * 1000) / span)} fps · ${late} dropped · max ${Math.round(gaps[gaps.length - 1])} ms${OFF.size ? ` · off: ${[...OFF].join(',')}` : ''}`
    }
    raf = requestAnimationFrame(tick)
  }
  raf = requestAnimationFrame(tick)
}

/** The panel's switch: shows or hides the frame rate, and keeps the choice on the device. */
export function setFpsShown(on: boolean) {
  localStorage.setItem(KEY, on ? 'on' : 'off')
  devFps(on)
}
