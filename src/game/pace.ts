// Frame pacing, the same for every game's scene: while frames come one after another, every `every` of
// them are timed, and over `slow` ms apiece the first of the game's steps that can still be taken is
// (each less work for the GPU: coarser shadows, no ambient occlusion, fewer pixels). It never steps back
// up: a picture going soft and sharp by turns is worse.

export class Pacer {
  private at = 0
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
    this.spent += gap
    if (++this.frames < this.every) return
    if (this.spent / this.frames > this.slow) this.steps.some((step) => step())
    this.frames = this.spent = 0
  }
}
