// Development only: the page's frame rate at its top, as a game's overlay shows it, so that it can be read
// on a real phone: once a second, that second's frames a second, and over the last ten seconds the
// average, the slowest and fastest quarter second, and the 1% low (the rate over the slowest hundredth of the
// frames: what a stutter shows in). Wherever the dev panel is (DEV_PANEL), shown
// unless turned off in the panel (kept on the device). With `?off=ao,bloom,shadows,msaa,grain` the
// camera's passes named are left out (see post.ts), to see what each costs there. Never on the site.

import { DEV_PANEL } from './devTools'

export const OFF: Set<string> =
  DEV_PANEL && typeof location !== 'undefined' ? new Set((new URLSearchParams(location.search).get('off') ?? '').split(',').filter(Boolean)) : new Set()

const KEY = 'dev.fps'

/**
 * The readout is new every SHOW ms. Its average, slowest and fastest, and 1% low are over the last WINDOW
 * ms (at most RING frames); the slowest and the fastest are of the frame rate taken every SAMPLE ms.
 */
const WINDOW = 10000
const SAMPLE = 250
const RING = 4096
/** The readout's words (slate-400); its figures are white. */
const MUTED = '#94a3b8'
const SHOW = 1000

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
  // Each frame's time and the gap before it, over the last WINDOW ms (a ring, never more than RING of
  // them), and each second's frame rate over that time.
  const at = new Float64Array(RING)
  const gap = new Float32Array(RING)
  let head = 0
  let count = 0
  let samples: number[] = []
  let last = 0
  let second = { at: 0, frames: 0 }
  let sample = { at: 0, frames: 0 }
  const tick = (now: number) => {
    // A page that was out of sight starts again: its frames stopped, and that is no slowness.
    if (last && now - last > 1000) {
      count = 0
      samples = []
      second = { at: 0, frames: 0 }
      sample = { at: 0, frames: 0 }
    } else if (last) {
      at[head] = now
      gap[head] = now - last
      head = (head + 1) % RING
      count = Math.min(count + 1, RING)
      second.frames++
      sample.frames++
    }
    last = now
    if (!second.at) second.at = now
    if (!sample.at) sample.at = now
    // The frame rate every SAMPLE ms, for the slowest and the fastest.
    if (now - sample.at >= SAMPLE) {
      samples.push((sample.frames * 1000) / (now - sample.at))
      if (samples.length > WINDOW / SAMPLE) samples.shift()
      sample = { at: now, frames: 0 }
    }
    if (now - second.at >= SHOW && count) {
      const fps = (second.frames * 1000) / (now - second.at)
      second = { at: now, frames: 0 }
      const gaps: number[] = []
      for (let k = 1; k <= count; k++) {
        const i = (head - k + RING) % RING
        if (at[i] < now - WINDOW) break
        gaps.push(gap[i])
      }
      const total = gaps.reduce((a, b) => a + b, 0)
      // The 1% low: the frame rate over the slowest hundredth of the frames.
      const slow = gaps.sort((a, b) => b - a).slice(0, Math.max(1, Math.floor(gaps.length / 100)))
      const low = 1000 / (slow.reduce((a, b) => a + b, 0) / slow.length)
      const r = Math.round
      const avg = (gaps.length * 1000) / total
      const min = samples.length ? Math.min(...samples) : fps
      const max = samples.length ? Math.max(...samples) : fps
      // Each figure after its label: the figures white, the labels and dots muted.
      const parts: [string, string][] = [
        ['fps ', `${r(fps)}`],
        [' · avg ', `${r(avg)}`],
        [' · min ', `${r(min)}`],
        [' · max ', `${r(max)}`],
        [' · 1% low ', `${r(low)}`],
      ]
      if (OFF.size) parts.push([' · off ', [...OFF].join(',')])
      el.replaceChildren(
        ...parts.flatMap(([words, figure]) => {
          const w = document.createElement('span')
          w.textContent = words
          w.style.color = MUTED
          const f = document.createElement('span')
          f.textContent = figure
          return [w, f]
        }),
      )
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
