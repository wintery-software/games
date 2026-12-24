// Shapes in squares, for what is drawn in them on a screen: rows of letters, a letter to a square, `.` nothing; and
// round things. Each is a path of an SVG whose box is so many squares wide.

/** A square of an interface drawn in them (CSS px). */
export const SQUARE_PX = 2

/** The squares of `rows` that are drawn with `letter`. */
export function pathOfSquares(rows: readonly string[], letter: string) {
  let path = ''
  for (const [y, row] of rows.entries())
    for (let x = 0; x < row.length; x++) {
      const from = x
      while (row[x] === letter) x++
      if (x > from) path += `M${from} ${y}h${x - from}v1h${from - x}z`
    }
  return path
}

/** A disc of squares, `n` of them from side to side; `inset`: so many squares smaller all round, in the same middle. */
export function discPath(n: number, inset = 0) {
  const r = n / 2 - inset
  let path = ''
  for (let y = inset; y < n - inset; y++) {
    const half = Math.sqrt(Math.max(0, r * r - (y + 0.5 - n / 2) ** 2))
    const x = Math.round(n / 2 - half)
    const w = n - 2 * x
    if (w > 0) path += `M${x} ${y}h${w}v1h${-w}z`
  }
  return path
}

/** The squares of a ring, `thick` of them from its rim in. */
export function ringPath(n: number, thick: number) {
  const r = [n / 2, n / 2 - thick]
  let path = ''
  for (let y = 0; y < n; y++) {
    const [out, hole] = r.map((r) => {
      const under = r * r - (y + 0.5 - n / 2) ** 2
      return under > 0 ? Math.round(n / 2 - Math.sqrt(under)) : n / 2
    })
    if (hole >= n / 2) path += `M${out} ${y}h${n - 2 * out}v1h${2 * out - n}z`
    else for (const x of [out, n - hole]) path += `M${x} ${y}h${hole - out}v1h${out - hole}z`
  }
  return path
}

/** A stroke across that disc from its upper left to its lower right, three squares of each row. */
export function slashPath(n: number) {
  let path = ''
  for (let y = 0; y < n; y++) if (Math.SQRT2 * Math.abs(y + 0.5 - n / 2) < n / 2 - 1) path += `M${y - 1} ${y}h3v1h-3z`
  return path
}
