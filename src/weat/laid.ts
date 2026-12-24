// The ground's pieces (fine.ts), each drawn where no other is. A cell's top may be drawn by pieces that reach over the
// cells beside it, and the land is made of parts, each a little over its own edge: two would lie at one height there, and
// flicker through one another as the picture moves. So what comes later is cut away where something lies already.

/** Its corners, x and z by turns; none goes in. */
type Shape = readonly number[]

/** So little (m²) is not cut away: it is narrower than a small pixel. And so little is not drawn: it is none at all. */
const LEAST = 0.0003
const NONE = 1e-7

/** Twice what is in it; over 0, or under it, by which way round its corners go. */
function twiceIn(at: Shape) {
  let sum = 0
  for (let i = 0; i < at.length; i += 2) {
    const j = (i + 2) % at.length
    sum += at[i] * at[j + 1] - at[j] * at[i + 1]
  }
  return sum
}

/** The part of a shape to the left of the way from a to b (`way` 1), or to its right (−1). */
function sideOf(at: Shape, ax: number, az: number, bx: number, bz: number, way: 1 | -1) {
  const out: number[] = []
  const off = (i: number) => ((bx - ax) * (at[i + 1] - az) - (bz - az) * (at[i] - ax)) * way
  for (let i = 0; i < at.length; i += 2) {
    const j = (i + 2) % at.length
    const [p, q] = [off(i), off(j)]
    if (p >= -1e-9) out.push(at[i], at[i + 1])
    if ((p > 1e-9 && q < -1e-9) || (p < -1e-9 && q > 1e-9)) out.push(at[i] + ((at[j] - at[i]) * p) / (p - q), at[i + 1] + ((at[j + 1] - at[i + 1]) * p) / (p - q))
  }
  return out
}

/** What is left of a shape without another that is convex, as shapes that do not lie over one another; the shape itself where they hardly meet. */
function withoutConvex(shape: Shape, other: Shape): Shape[] {
  const way = twiceIn(other) < 0 ? -1 : 1
  const left: Shape[] = []
  let within = shape
  for (let i = 0; i < other.length; i += 2) {
    const j = (i + 2) % other.length
    const edge = [other[i], other[i + 1], other[j], other[j + 1]] as const
    if (edge[0] === edge[2] && edge[1] === edge[3]) continue
    const out = sideOf(within, ...edge, way === 1 ? -1 : 1)
    within = sideOf(within, ...edge, way)
    if (Math.abs(twiceIn(within)) <= 2 * LEAST) return [shape]
    if (Math.abs(twiceIn(out)) > NONE) left.push(out)
  }
  return left
}
function isConvex(at: Shape) {
  const way = twiceIn(at) < 0 ? -1 : 1
  const n = at.length
  for (let i = 0; i < n; i += 2) {
    const [ax, az, bx, bz, cx, cz] = [at[i], at[i + 1], at[(i + 2) % n], at[(i + 3) % n], at[(i + 4) % n], at[(i + 5) % n]]
    if (((bx - ax) * (cz - bz) - (bz - az) * (cx - bx)) * way < -1e-9) return false
  }
  return true
}
/** A shape as it is drawn, corner after corner from its first (chunk.ts): itself, if it is convex; or the threes of it that are seen, those that go round as it does. (A piece's points lie on the file's grid: one along an edge may be a little within it.) */
function drawnAs(at: Shape): Shape[] {
  if (isConvex(at)) return [at]
  const way = Math.sign(twiceIn(at))
  const threes: Shape[] = []
  for (let i = 2; i < at.length - 2; i += 2) {
    const three = [at[0], at[1], at[i], at[i + 1], at[i + 2], at[i + 3]]
    if (twiceIn(three) * way > NONE) threes.push(three)
  }
  return threes
}
/** The same of any two. */
export function without(shape: Shape, other: Shape): Shape[] {
  let left = drawnAs(shape)
  let isCut = false
  for (const part of drawnAs(other))
    left = left.flatMap((s) => {
      const some = withoutConvex(s, part)
      if (some[0] !== s) isCut = true
      return some
    })
  return isCut ? left : [shape]
}

/** Each of these shapes without those before it. */
export function apart(shapes: readonly Shape[]): Shape[][] {
  const laid: Shape[] = []
  return shapes.map((shape) => {
    let left: Shape[] = [shape]
    for (const other of laid) left = left.flatMap((s) => without(s, other))
    laid.push(shape)
    return left
  })
}
