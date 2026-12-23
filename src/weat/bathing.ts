// Someone has a shower: in over the edge, the curtain drawn all round, the water on for a while, and out again. Only to
// be seen: nothing about them is changed by it, and it is broken off at once as they go. Each thing in it is drawn to
// where it is to be from the place and the speed it has: broken off halfway, none of them jumps.

/** When each begins (s), once they are on their way in; and all of it is over so long after they are on their way out. */
const CURTAIN_S = 0.55
const WATER_S = 1.3
const OFF_S = 6.4
const OPEN_S = 7.1
const OUT_S = 7.5
const OVER_S = 1.2
/** How soon each is there (1/s). */
const IN_K = 7
const CURTAIN_K = 5
const WATER_K = 6
const STEAM_K = 1.3
/** The edge they step over (m), and how high they stand in it. */
const EDGE_H = 0.56
const FLOOR_H = 0.2

/** Drawn to what it is to be, no faster than it can: at rest at both ends. */
class Drawn {
  v = 0
  private speed = 0
  step(to: number, k: number, dt: number) {
    const [off, e] = [this.v - to, Math.exp(-k * dt)]
    const pull = this.speed + k * off
    this.v = to + (off + pull * dt) * e
    this.speed = (this.speed - k * pull * dt) * e
  }
}

export class Bathing {
  private s = 0
  /** Since when they are on their way out (s); null: not yet. */
  private outS: number | null = null
  private body = new Drawn()
  private cloth = new Drawn()
  private flow = new Drawn()
  private mist = new Drawn()

  step(dt: number) {
    this.s += dt
    if (this.outS !== null) this.outS += dt
    else if (this.s > OUT_S) this.outS = 0
    const isOn = (from: number, to: number) => (this.outS === null && this.s > from && this.s < to ? 1 : 0)
    this.body.step(isOn(0, OUT_S), IN_K, dt)
    this.cloth.step(isOn(CURTAIN_S, OPEN_S), CURTAIN_K, dt)
    this.flow.step(isOn(WATER_S, OFF_S), WATER_K, dt)
    this.mist.step(isOn(WATER_S, OFF_S), STEAM_K, dt)
  }
  /** Out of it now. */
  leave() {
    this.outS ??= 0
  }
  get isLeaving() {
    return this.outS !== null
  }
  get isOver() {
    return (this.outS ?? 0) > OVER_S
  }
  /** How far they are in it, how far the curtain is drawn, how hard the water runs, and how much steam there is, 0 to 1 each. */
  get inside() {
    return Math.min(1, Math.max(0, this.body.v))
  }
  get curtain() {
    return Math.min(1, Math.max(0, this.cloth.v))
  }
  get water() {
    return Math.min(1, Math.max(0, this.flow.v))
  }
  get steam() {
    return Math.min(1, Math.max(0, this.mist.v))
  }
  /** How high their feet are over the floor: over the edge, and down in it (m). */
  get up() {
    const k = this.inside
    return FLOOR_H * k + (EDGE_H - FLOOR_H / 2 + 0.06) * Math.sin(Math.PI * k)
  }
}
