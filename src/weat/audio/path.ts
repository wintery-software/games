// The way of a sound from where it is to who hears it: to its side, and as loud and as dull as it is from there (mixer.ts
// works that out). All ways turn with who hears, every frame.

import { isDulled, MIDDLE_K, nearness, sideOf, throughAir, type Ear, type Place } from '../mixer'

/** Who hears, as the page has it now; null: before there is anyone. */
let ear: Ear | null = null
export const earNow = () => ear
export const setEar = (now: Ear | null) => void (ear = now)
/** How much stands between them and a place, 0 to 1. */
export const veilOf = (at: Place) => ear?.veilOf?.(at) ?? 0

/** What moves is heard to, so soon (s); and less of a change than this is none. */
export const MOVES_S = 0.04
export const LITTLE = 0.01

/** `heard`: how far (m; none: it grows neither dull nor weak by being far off); `isFading`: it is as loud as it is from there, and not told so already; `mayDull`: it may come to be dull, though it is not yet. */
type What = { at: Place; loud?: number; heard?: number; isFading?: boolean; veil?: number; mayDull?: boolean }
/** Of one sound, or of all that one thing makes: put `into` it, it comes out as it is heard from there. */
export class Path {
  readonly into: GainNode
  private pan: StereoPannerNode
  private dull: BiquadFilterNode | null = null
  private told = new Map<AudioParam, number>()
  at: Place
  veil: number
  constructor(
    readonly c: AudioContext,
    out: AudioNode,
    private what: What,
  ) {
    this.at = what.at
    this.veil = what.veil ?? 0
    const now = this.now()
    this.into = c.createGain()
    this.into.gain.value = now.k
    this.pan = c.createStereoPanner()
    this.pan.pan.value = now.side
    this.told.set(this.into.gain, now.k).set(this.pan.pan, now.side)
    if (what.mayDull || isDulled(now.hz)) {
      this.dull = c.createBiquadFilter()
      this.dull.type = 'lowpass'
      this.dull.frequency.value = now.hz
      this.told.set(this.dull.frequency, now.hz)
      this.into.connect(this.dull).connect(this.pan)
    } else this.into.connect(this.pan)
    this.pan.connect(out)
  }
  private now() {
    const far = ear ? Math.hypot(ear.x - this.at.x, ear.y - this.at.y, ear.z - this.at.z) : 0
    const { loud = 1, heard = Infinity, isFading } = this.what
    const air = throughAir(far / heard, this.veil)
    return { k: MIDDLE_K * loud * air.k * (isFading ? nearness(far, heard) : 1), hz: air.hz, side: ear ? sideOf(ear, this.at) : 0 }
  }
  /** As loud as it comes to the ear. */
  get k() {
    return this.told.get(this.into.gain)! / MIDDLE_K
  }
  /** To `to`, unless it is there: a word to the audio for each of them, each frame, is too many. */
  private turnTo(param: AudioParam, to: number, s: number) {
    const was = this.told.get(param)
    if (was !== undefined && Math.abs(to - was) <= LITTLE * Math.max(Math.abs(was), 0.05)) return
    this.told.set(param, to)
    param.setTargetAtTime(to, this.c.currentTime, s)
  }
  turn(s = MOVES_S) {
    const now = this.now()
    this.turnTo(this.into.gain, now.k, s)
    this.turnTo(this.pan.pan, now.side, s)
    if (this.dull) this.turnTo(this.dull.frequency, now.hz, s)
  }
  /** What still comes this way is gone so soon (s). */
  fade(s: number) {
    this.into.gain.setTargetAtTime(0, this.c.currentTime, s)
  }
  /** Nothing comes this way any more. */
  end() {
    this.pan.disconnect()
  }
}
