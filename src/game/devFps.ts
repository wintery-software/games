// Development only: the page's frame rate at its top, as the phone shows it, so that it can be read on a
// real one: over the last second, frames a second, the median and the slowest frame (ms), and how many
// frames came late (over 1.5 × the screen's own frame). Wherever the dev panel is (DEV_PANEL, devTools.ts), shown unless turned off in the panel
// (kept on the device). With `?off=ao,bloom,shadows,msaa,grain` the camera's passes named are left out
// (see post.ts), to see what each costs there. Never on the site.

import { DEV_PANEL } from './devTools'

export const OFF: Set<string> =
  DEV_PANEL && typeof location !== 'undefined' ? new Set((new URLSearchParams(location.search).get('off') ?? '').split(',').filter(Boolean)) : new Set()

const KEY = 'dev.fps'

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
  let last = 0
  let gaps: number[] = []
  let since = performance.now()
  const tick = (now: number) => {
    if (last) gaps.push(now - last)
    last = now
    if (now - since >= 1000 && gaps.length) {
      const sorted = [...gaps].sort((a, b) => a - b)
      const median = sorted[sorted.length >> 1]
      const late = gaps.filter((g) => g > median * 1.5).length
      el.textContent = `${Math.round((gaps.length * 1000) / (now - since))} fps  ${median.toFixed(1)} / ${sorted[sorted.length - 1].toFixed(1)} ms  迟 ${late}${OFF.size ? `  关 ${[...OFF].join(',')}` : ''}`
      gaps = []
      since = now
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
