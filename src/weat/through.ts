// One on their way through a door (passage.ts), as the page shows it: how far along they are, and what is heard of it.

import type { Passage } from './passage'
import type { Sound } from './hear'

const SOUNDS = { pull: ['door-open', 'door-shut'], shutter: ['shutter-up', 'shutter-down'] } as const satisfies Record<string, readonly Sound[]>

export class Through {
  /** How long they have been on their way (s). */
  t = 0
  /** The server has said so too. */
  isSure = false
  /** They stand behind it, unseen, till what is on this side of it is there to be seen. */
  isWaiting = false
  /** It has begun to grow dark behind them. */
  isDimmed = false
  private heard = 0

  /** `door`: which of the land's ways in, or the room's own; `outer` and `inner`: how high the ground is before it and in it. */
  constructor(
    readonly passage: Passage,
    readonly door: number | 'room',
    private outer: number,
    private inner = outer,
  ) {}
  /** On by `dt` (s): what is heard of it. */
  step(dt: number): Sound | null {
    this.t += dt
    const { gate, shuts } = this.passage
    if (this.heard > 1 || (this.heard && this.t < shuts)) return null
    return SOUNDS[gate.kind][this.heard++]
  }
  /** Where they are, and the way they face. */
  get at() {
    const { passage, t } = this
    // (Evenly up or down, from as far out as they are to the gate.)
    const [far, from] = passage.isRest ? [passage.beyond(t), passage.beyond(passage.s)] : [-passage.beyond(t), -passage.beyond(0)]
    const k = from > 0 ? 1 - Math.max(0, Math.min(1, far / from)) : 1
    return { ...passage.at(t), y: this.outer + (this.inner - this.outer) * k }
  }
  /** Beyond it, or not yet out of it: not to be seen. */
  get isHidden() {
    return this.isWaiting || (!this.passage.isRest && this.t >= this.passage.s)
  }
  /** In the wall it is in, or beyond that. */
  get isInside() {
    const beyond = this.passage.beyond(this.t)
    return this.isWaiting || (this.passage.isRest ? beyond < 0 : beyond > 0)
  }
  /** They are through. */
  get isThere() {
    return this.t >= this.passage.takes
  }
  get isOver() {
    return this.passage.isOver(this.t)
  }
  get open() {
    return this.passage.open(this.t)
  }
}
