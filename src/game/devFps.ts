// Development only: the page's frame rate at its top, as a game's overlay shows it, so that it can be read
// on a real phone: once a second, that second's frames a second, and since the bar came up (or the page
// came back into sight) the average, the slowest and fastest second, and the 1% low (the rate over the
// slowest hundredth of the frames: what a stutter shows in). Wherever the dev panel is (DEV_PANEL), shown
// unless turned off in the panel (kept on the device). With `?off=ao,bloom,shadows,msaa,grain` the
// camera's passes named are left out (see post.ts), to see what each costs there. Never on the site.

import { DEV_PANEL } from './devTools'

export const OFF: Set<string> =
  DEV_PANEL && typeof location !== 'undefined' ? new Set((new URLSearchParams(location.search).get('off') ?? '').split(',').filter(Boolean)) : new Set()

const KEY = 'dev.fps'

/** The readout is new every SHOW ms. Frame gaps are counted in BIN ms bins up to BINS × BIN. */
const BIN = 0.25
/** The readout's words (slate-400); its figures are white. */
const MUTED = '#94a3b8'
const BINS = 1000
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
  // Every frame's gap since the bar came up, counted in BIN ms bins (one for all those over BINS × BIN,
  // with their sum), so that the readout costs the same after an hour; and each second's frame rate.
  const bins = new Uint32Array(BINS + 1)
  let over = 0
  let frames = 0
  let total = 0
  let last = 0
  let second = { at: 0, frames: 0 }
  let min = Infinity
  let max = 0
  const tick = (now: number) => {
    // A page that was out of sight starts again: its frames stopped, and that is no slowness.
    if (last && now - last > 1000) {
      bins.fill(0)
      over = frames = total = 0
      second = { at: 0, frames: 0 }
      min = Infinity
      max = 0
    } else if (last) {
      const gap = now - last
      const i = Math.floor(gap / BIN)
      if (i < BINS) bins[i]++
      else {
        bins[BINS]++
        over += gap
      }
      frames++
      total += gap
      second.frames++
    }
    last = now
    if (!second.at) second.at = now
    if (now - second.at >= SHOW && frames) {
      const fps = (second.frames * 1000) / (now - second.at)
      min = Math.min(min, fps)
      max = Math.max(max, fps)
      second = { at: now, frames: 0 }
      // The 1% low: the frame rate over the slowest hundredth of the frames.
      const want = Math.max(1, Math.floor(frames / 100))
      let n = Math.min(want, bins[BINS])
      let ms = bins[BINS] ? (over / bins[BINS]) * n : 0
      for (let i = BINS - 1; i >= 0 && n < want; i--) {
        const k = Math.min(bins[i], want - n)
        n += k
        ms += k * (i + 0.5) * BIN
      }
      const r = Math.round
      // Each figure after its label: the figures white, the labels and dots muted.
      const parts: [string, string][] = [
        ['fps ', `${r(fps)}`],
        [' · avg ', `${r((frames * 1000) / total)}`],
        [' · min ', `${r(min)}`],
        [' · max ', `${r(max)}`],
        [' · 1% low ', `${r((1000 * n) / ms)}`],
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
