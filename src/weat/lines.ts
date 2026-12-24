// Which of many lines on the land (lanes, streets) lie about a place, without looking at each: a whole city has tens of
// thousands. Each is known by the box it is in, and the boxes by the squares they lie in.

/** x and z by turns. */
type Line = { at: readonly number[] }
type Bounds = readonly [x0: number, z0: number, x1: number, z1: number]

/** A square's side (m). */
const SIDE = 64
/** Rows of squares are so far apart in their numbers. */
const ROW = 65536
/** No land is so far across (m). */
const FARTHEST = 1 << 20

const squareOf = (v: number) => Math.floor(v / SIDE)
const farOfBox = (x: number, z: number, [x0, z0, x1, z1]: Bounds) => Math.hypot(Math.max(x0 - x, 0, x - x1), Math.max(z0 - z, 0, z - z1))

export class Lines {
  private boxes: Bounds[]
  private squares = new Map<number, number[]>()

  constructor(lines: readonly Line[]) {
    this.boxes = lines.map(({ at }) => {
      let [x0, z0, x1, z1] = [Infinity, Infinity, -Infinity, -Infinity]
      for (let i = 0; i < at.length; i += 2) {
        x0 = Math.min(x0, at[i])
        x1 = Math.max(x1, at[i])
        z0 = Math.min(z0, at[i + 1])
        z1 = Math.max(z1, at[i + 1])
      }
      return [x0, z0, x1, z1] as const
    })
    this.boxes.forEach(([x0, z0, x1, z1], n) => {
      for (let i = squareOf(x0); i <= squareOf(x1); i++)
        for (let k = squareOf(z0); k <= squareOf(z1); k++) {
          const all = this.squares.get(i * ROW + k)
          if (all) all.push(n)
          else this.squares.set(i * ROW + k, [n])
        }
    })
  }

  /** Those whose boxes come nearer to a place than so much, by their numbers, in order. */
  near(x: number, z: number, r: number): number[] {
    const found = new Set<number>()
    const [i0, i1, k0, k1] = [squareOf(x - r), squareOf(x + r), squareOf(z - r), squareOf(z + r)]
    if ((i1 - i0 + 1) * (k1 - k0 + 1) > this.squares.size) return this.boxes.flatMap((box, n) => (farOfBox(x, z, box) < r ? [n] : []))
    for (let i = i0; i <= i1; i++) for (let k = k0; k <= k1; k++) for (const n of this.squares.get(i * ROW + k) ?? []) if (farOfBox(x, z, this.boxes[n]) < r) found.add(n)
    return [...found].sort((a, b) => a - b)
  }

  /** The least there is of them, by what `farOf` says of each (m, no less than to its box); Infinity: there are none. */
  least(x: number, z: number, farOf: (n: number) => number): number {
    for (let r = SIDE / 2; ; r *= 4) {
      const least = this.near(x, z, r).reduce((far, n) => Math.min(far, farOf(n)), Infinity)
      if (least < r || r > FARTHEST) return least
    }
  }
}

const known = new WeakMap<readonly Line[], Lines>()
/** The same for the same lines, made once. */
export function linesOf(lines: readonly Line[]): Lines {
  const was = known.get(lines)
  if (was) return was
  const all = new Lines(lines)
  known.set(lines, all)
  return all
}
