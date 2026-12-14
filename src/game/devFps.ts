// Development only (`?fps` in the address): the page's frame rate in its corner, as the phone shows it,
// so that it can be read on a real one: over the last second, frames a second, the median and the
// slowest frame (ms), and how many frames came late (over 1.5 × the screen's own frame). Not in the site's build (see devTools.ts).
// With `?off=ao,bloom,shadows,msaa,grain` the camera's passes named are left out (see post.ts), to see
// what each costs there.

import { DEV_TOOLS } from './devTools'

export const OFF: Set<string> =
  DEV_TOOLS && typeof location !== 'undefined' ? new Set((new URLSearchParams(location.search).get('off') ?? '').split(',').filter(Boolean)) : new Set()

let started = false

export function devFps() {
  if (started || !DEV_TOOLS || typeof location === 'undefined' || !new URLSearchParams(location.search).has('fps')) return
  started = true
  const box = document.createElement('div')
  box.style.cssText =
    'position:fixed;left:50%;top:calc(env(safe-area-inset-top) + 4px);transform:translateX(-50%);z-index:99999;pointer-events:none;font:600 12px ui-monospace,monospace;color:#fff;background:rgb(0 0 0 / .6);padding:2px 6px;border-radius:6px;white-space:pre'
  document.body.appendChild(box)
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
      box.textContent = `${Math.round((gaps.length * 1000) / (now - since))} fps  ${median.toFixed(1)} / ${sorted[sorted.length - 1].toFixed(1)} ms  迟 ${late}${OFF.size ? `  关 ${[...OFF].join(',')}` : ''}`
      gaps = []
      since = now
    }
    requestAnimationFrame(tick)
  }
  requestAnimationFrame(tick)
}
