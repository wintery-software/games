// Two fingers on the world: what they do to the camera. They zoom it as they come apart or together, turn it as they go
// round, and move it as they go along together. Each begins only once they have plainly done that, so none comes of
// another by chance; and what they went before it began is not made up for.

type Point = { x: number; y: number }

/** How far they go before they zoom, turn or move (px, each finger along its own way), and how many times that once they do another of them. */
const BEGIN_PX = { zoom: 5, turn: 14, move: 14 }
const BEGIN_ALSO = 1.8

export class Fingers {
  private last: { far: number; way: number; x: number; y: number }
  private gone = { zoom: 0, turn: 0, x: 0, y: 0 }
  private does = { zoom: false, turn: false, move: false }

  constructor(a: Point, b: Point) {
    this.last = lie(a, b)
  }

  /** They have moved: how many times nearer that brings the world, how far round it turns it (rad, clockwise), and how far along (px). */
  move(a: Point, b: Point): { zoom: number; turn: number; x: number; y: number } {
    const [was, is] = [this.last, (this.last = lie(a, b))]
    const step = { zoom: Math.log(is.far / was.far), turn: Math.atan2(Math.sin(is.way - was.way), Math.cos(is.way - was.way)), x: is.x - was.x, y: is.y - was.y }
    const { does, gone } = this
    for (const k of ['zoom', 'turn', 'x', 'y'] as const) gone[k] += step[k]
    const did = { ...does }
    const need = (k: keyof typeof does) => BEGIN_PX[k] * (Object.entries(did).some(([q, isOn]) => isOn && q !== k) ? BEGIN_ALSO : 1)
    const px = { zoom: (Math.abs(gone.zoom) * is.far) / 2, turn: (Math.abs(gone.turn) * is.far) / 2, move: Math.hypot(gone.x, gone.y) }
    for (const k of ['zoom', 'turn', 'move'] as const) does[k] ||= px[k] > need(k)
    return { zoom: did.zoom ? Math.exp(step.zoom) : 1, turn: did.turn ? step.turn : 0, x: did.move ? step.x : 0, y: did.move ? step.y : 0 }
  }
}

/** How two points lie: how far apart (never 0), which way, and their middle. */
const lie = (a: Point, b: Point) => ({ far: Math.max(1, Math.hypot(b.x - a.x, b.y - a.y)), way: Math.atan2(b.y - a.y, b.x - a.x), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 })
