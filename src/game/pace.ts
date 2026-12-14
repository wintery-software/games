// Frame pacing, the same for every game's scene: while frames come one after another, every `every` of
// them are timed, and over the most they may take apiece the first of the game's steps that can still be
// taken is (each less work for the GPU: coarser shadows, no ambient occlusion, fewer pixels). It never
// steps back up: a picture going soft and sharp by turns is worse.
//
// The most a frame may take: 60 a second (FAST ms, with a little to spare) on a screen that has been seen
// to show frames that fast; `slow` ms on one never seen to, a phone saving its battery that shows 30 a
// second however little there is to draw (which no step would help).

/** A frame's most, on a screen that shows 60 or more a second (ms). */
const FAST = 20

export class Pacer {
  private at = 0
  /** The shortest time between two frames seen yet (ms). */
  private best = Infinity
  private frames = 0
  private spent = 0

  /** `steps`, lightest first: each lightens the work if it can, and says whether it did. */
  constructor(
    private steps: (() => boolean)[],
    private every = 20,
    private slow = 36,
  ) {}

  /** A frame was drawn. */
  frame() {
    const now = performance.now()
    const gap = now - this.at
    this.at = now
    if (gap > 100) return
    if (gap > 2) this.best = Math.min(this.best, gap)
    this.spent += gap
    if (++this.frames < this.every) return
    if (this.spent / this.frames > (this.best < FAST ? Math.min(FAST, this.slow) : this.slow)) this.steps.some((step) => step())
    this.frames = this.spent = 0
  }
}
