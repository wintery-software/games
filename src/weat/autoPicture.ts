// How finely the world is drawn where the player leaves it to the game (settings: 自动): as finely as this device draws
// it smoothly. It is judged by the pictures drawn in a second, over some seconds of play, never by the kind of device.

import type { Shadows, Sharpness } from '@/shared/settings'

export type PictureQuality = { sharpness: Sharpness; shadows: Shadows }

/** From the least to the best it picks by itself. (高 sharpness, four times the squares, is the player's own to pick: it costs a phone its battery.) */
export const AUTO_STEPS: readonly PictureQuality[] = [
  { sharpness: 'low', shadows: 'off' },
  { sharpness: 'low', shadows: 'low' },
  { sharpness: 'medium', shadows: 'low' },
  { sharpness: 'medium', shadows: 'high' },
]

/** So long is watched before it is judged (s), and so long after a change nothing is (s). */
const WATCH_S = 3
const SETTLE_S = 1
/** A gap so long is the page out of sight, or something loaded, not a slow picture (s). */
const GAP_S = 0.25
/** Slow: fewer in a second than this, so many times in a row; smooth: at least this, for so long that a better one is tried (s). */
const SLOW_FPS = 50
const SLOW_TIMES = 2
const SMOOTH_FPS = 57
const SMOOTH_S = 45
/** Each time one turns out slow, a better one is tried only after so many times as long. */
const LONGER_TIMES = 4
/** Less is of no help when it makes it no faster than so many times; then it is only tried again once it is so much slower still. */
const HELPS_TIMES = 1.15
const WORSE_TIMES = 0.75

export class AutoPicture {
  private watchedS = 0
  private frames = 0
  private settleS = SETTLE_S
  private slowTimes = 0
  private smoothS = 0
  /** On the way down: where from, and how fast it was there. */
  private from: { step: number; fps: number } | null = null
  private tryAfterS = SMOOTH_S
  private slowFps = SLOW_FPS

  constructor(public step: number) {
    this.step = Math.max(0, Math.min(AUTO_STEPS.length - 1, step))
  }
  get picture() {
    return AUTO_STEPS[this.step]
  }

  /** One more picture, so long after the last (s): whether the step is now another. */
  drew(s: number): boolean {
    if (s > GAP_S) return false
    if (this.settleS > 0) {
      this.settleS -= s
      return false
    }
    this.frames++
    this.watchedS += s
    if (this.watchedS < WATCH_S) return false
    const fps = this.frames / this.watchedS
    this.frames = this.watchedS = 0
    return this.judge(fps)
  }

  private judge(fps: number): boolean {
    if (fps < this.slowFps) {
      this.smoothS = 0
      // (On the way down one look is enough.)
      if (++this.slowTimes < SLOW_TIMES && !this.from) return false
      this.from ??= { step: this.step, fps }
      if (this.step > 0) return this.go(this.step - 1)
      // At the least, and as slow as it was: it is not the picture that is slow (a phone saving its battery draws 30 in a second whatever there is to draw).
      const { step, fps: was } = this.from
      this.from = null
      if (fps >= was * HELPS_TIMES) return false
      this.slowFps = fps * WORSE_TIMES
      return this.go(step)
    }
    if (this.from) this.tryAfterS *= LONGER_TIMES
    this.from = null
    this.slowTimes = 0
    this.smoothS = fps >= SMOOTH_FPS ? this.smoothS + WATCH_S : 0
    return this.smoothS >= this.tryAfterS && this.step < AUTO_STEPS.length - 1 && this.go(this.step + 1)
  }
  private go(step: number) {
    const isOther = step !== this.step
    this.step = step
    this.settleS = SETTLE_S
    this.slowTimes = this.smoothS = 0
    return isOther
  }
}
