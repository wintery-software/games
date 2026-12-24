// Development only: the page's frame rate at its top, as a game's overlay shows it, so that it can be read
// on a real phone: once a second, that second's frames a second, and over the last ten seconds the
// average, the slowest and fastest quarter second, and the 1% low (the rate over the slowest hundredth of the
// frames: what a stutter shows in); beside them what the picture takes: the mean and the longest frame of that second,
// and the triangles and the draw calls of the scene's last picture (devScene). Wherever the dev panel is (DEV_PANEL_ENABLED), shown
// unless turned off in the panel (kept on the device; the panel starts it with the page). With `?off=ao,bloom,shadows,msaa,grain,relight` the
// camera's passes named are left out (see post.ts), to see what each costs there. Never on the site.

import { DEV_PANEL_ENABLED } from './devTools'

export const OFF: Set<string> =
  DEV_PANEL_ENABLED && typeof location !== 'undefined' ? new Set((new URLSearchParams(location.search).get('off') ?? '').split(',').filter(Boolean)) : new Set()

const STORAGE_KEY = 'games:dev-fps'

/**
 * The readout is new every SHOW_INTERVAL_MS. Its average, slowest and fastest, and 1% low are over the last LOOKBACK_WINDOW_MS
 * (at most MAX_FRAMES frames); the slowest and the fastest are of the frame rate taken every SAMPLE_INTERVAL_MS.
 */
const LOOKBACK_WINDOW_MS = 10000
const SAMPLE_INTERVAL_MS = 250
/** The frames of the first WARMUP_MS after the bar comes up (or the page comes back into sight) are not counted: they are the page's loading, as a benchmark's warm-up is. */
const WARMUP_MS = 3000
const MAX_FRAMES = 4096
const SHOW_INTERVAL_MS = 1000

/** Whether the frame rate is shown (the panel's switch; on until turned off). */
export function fpsShown() {
  return DEV_PANEL_ENABLED && typeof localStorage !== 'undefined' && localStorage.getItem(STORAGE_KEY) !== 'off'
}

/** What a scene's last picture took: its triangles and draw calls, and what else it counts, by its label. */
export type SceneLoad = { triangles: number; calls: number } & Record<string, number>

let sceneLoad: (() => SceneLoad) | null = null

/**
 * The scene on the page says what its last picture took, asked once each SHOW_INTERVAL_MS while the readout is shown; what it returns
 * takes that back, as the scene ends.
 */
export function devScene(load: () => SceneLoad) {
  if (!DEV_PANEL_ENABLED) return () => {}
  sceneLoad = load
  return () => {
    if (sceneLoad === load) sceneLoad = null
  }
}

/** A count in three figures or so: 940, 12.3K, 340K, 1.25M. */
export function shortCount(n: number) {
  if (n < 1000) return `${Math.round(n)}`
  const [v, unit] = n < 999_500 ? [n / 1000, 'K'] : [n / 1e6, 'M']
  return `${v.toFixed(v < 9.995 ? 2 : v < 99.95 ? 1 : 0)}${unit}`
}

/** A figure after its label. */
type Figure = [label: string, figure: string]

/** Figures that stay on one line: their labels muted. */
function groupOf(figures: Figure[]) {
  const group = document.createElement('div')
  group.className = 'flex gap-x-2.5 max-sm:portrait:flex-col'
  group.append(
    ...figures.map(([label, figure]) => {
      const part = document.createElement('span')
      const name = document.createElement('span')
      name.textContent = `${label} `
      name.className = 'text-muted-foreground'
      part.append(name, figure)
      return part
    }),
  )
  return group
}

let box: HTMLDivElement | null = null
let raf = 0

/** Shows the frame rate (if it is to be shown), or stops showing it. */
export function devFps(on = fpsShown()) {
  if (!DEV_PANEL_ENABLED || typeof document === 'undefined') return
  if (!on) {
    cancelAnimationFrame(raf)
    raf = 0
    box?.remove()
    box = null
    return
  }
  if (box) return
  const el = (box = document.createElement('div'))
  // (On a phone held upright a line of it is as wide as the screen, over the buttons at its corners: a column there, at the left, clear of the bar.
  // Over the screens, under every dialog, window, menu and tip (z-31 and up): those are read and pressed.
  // A game with things of its own in either place sets it elsewhere, by the variables on the page's root: a narrower line breaks between
  // its groups. On a phone, nor over the chat as one writes in it.)
  el.className =
    'pointer-events-none fixed top-[var(--dev-fps-line-top,calc(env(safe-area-inset-top)+4px))] left-[var(--dev-fps-line-left,50%)] z-30 flex w-max max-w-[var(--dev-fps-line-width,calc(100vw-16px))] translate-x-[var(--dev-fps-line-shift,-50%)] flex-wrap gap-x-2.5 rounded-[8px] bg-popover px-2 py-1 text-[13px] leading-4 font-medium whitespace-pre text-popover-foreground tabular-nums ring-1 ring-foreground/10 max-sm:portrait:top-[var(--dev-fps-column-top,calc(var(--bar)+60px))] max-sm:portrait:left-[max(4vw,20px,env(safe-area-inset-left))] max-sm:portrait:translate-x-0 max-sm:portrait:flex-col max-sm:[body:has([data-chat])_&]:invisible landscape-phone:[body:has([data-chat])_&]:invisible'
  document.body.appendChild(el)
  // Each frame's time and the gap before it, over the last LOOKBACK_WINDOW_MS (a ring, never more than MAX_FRAMES of
  // them), and each second's frame rate over that time.
  const at = new Float64Array(MAX_FRAMES)
  const gap = new Float32Array(MAX_FRAMES)
  let head = 0
  let count = 0
  let samples: number[] = []
  let last = 0
  // When the frames counted began (the bar came up, or the page came back into sight).
  let since = 0
  let second = { at: 0, frames: 0, longest: 0 }
  let sample = { at: 0, frames: 0 }
  const tick = (now: number) => {
    // A page that was out of sight starts again: its frames stopped, and that is no slowness.
    if (last && now - last > 1000) {
      count = 0
      since = 0
      samples = []
      second = { at: 0, frames: 0, longest: 0 }
      sample = { at: 0, frames: 0 }
    } else if (last) {
      at[head] = now
      gap[head] = now - last
      head = (head + 1) % MAX_FRAMES
      count = Math.min(count + 1, MAX_FRAMES)
      second.frames++
      second.longest = Math.max(second.longest, now - last)
      sample.frames++
    }
    last = now
    if (!since) since = now
    // Still warming up: what was counted is thrown away, until the warm-up is over.
    if (now - since < WARMUP_MS) {
      count = 0
      samples = []
      sample = { at: now, frames: 0 }
    }
    if (!second.at) second.at = now
    if (!sample.at) sample.at = now
    // The frame rate every SAMPLE_INTERVAL_MS, for the slowest and the fastest.
    if (now - sample.at >= SAMPLE_INTERVAL_MS) {
      samples.push((sample.frames * 1000) / (now - sample.at))
      if (samples.length > LOOKBACK_WINDOW_MS / SAMPLE_INTERVAL_MS) samples.shift()
      sample = { at: now, frames: 0 }
    }
    if (now - second.at >= SHOW_INTERVAL_MS) {
      const fps = (second.frames * 1000) / (now - second.at)
      const ms = [(now - second.at) / Math.max(1, second.frames), second.longest]
      second = { at: now, frames: 0, longest: 0 }
      const gaps: number[] = []
      for (let k = 1; k <= count; k++) {
        const i = (head - k + MAX_FRAMES) % MAX_FRAMES
        if (at[i] < now - LOOKBACK_WINDOW_MS) break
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
      // Warming up, or not a whole SHOW_INTERVAL_MS counted since (too few frames to say): only this second's.
      const counted = (v: number) => (gaps.length && now - since >= WARMUP_MS + SHOW_INTERVAL_MS ? `${r(v)}` : '–')
      const load = sceneLoad?.()
      const drawn: Figure[] = []
      if (load) {
        const { triangles, calls, ...others } = load
        drawn.push(['tris', shortCount(triangles)], ['calls', `${calls}`], ...Object.entries(others).map(([name, n]): Figure => [name, `${n}`]))
      }
      if (OFF.size) drawn.push(['off', [...OFF].join(',')])
      const groups: Figure[][] = [
        [
          ['fps', `${r(fps)}`],
          ['avg', counted(avg)],
          ['min', counted(min)],
          ['max', counted(max)],
        ],
        [
          ['1% low', counted(low)],
          ['ms', ms.map((v) => v.toFixed(1)).join(' / ')],
        ],
        drawn,
      ]
      el.replaceChildren(...groups.filter((g) => g.length).map(groupOf))
    }
    raf = requestAnimationFrame(tick)
  }
  raf = requestAnimationFrame(tick)
}

/** The panel's switch: shows or hides the frame rate, and keeps the choice on the device. */
export function setFpsShown(on: boolean) {
  localStorage.setItem(STORAGE_KEY, on ? 'on' : 'off')
  devFps(on)
}
