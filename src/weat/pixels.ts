// The small pictures of the screen, drawn in squares: a letter to a square (INKS), `.` nothing.

const INKS: Record<string, string> = {
  k: '#17111b',
  h: '#3a3342',
  w: '#f6efe0',
  W: '#c4b69f',
  p: '#ffb3a7',
  r: '#ef4444',
  R: '#a81c2b',
  c: '#dcf5a6',
  g: '#93cf52',
  G: '#558f33',
  l: '#fff3b0',
  y: '#ffd13b',
  Y: '#e2951c',
  i: '#c9ecff',
  b: '#5cb8f5',
  B: '#2b78b8',
  a: '#f2b377',
  o: '#cf7a3c',
  O: '#8f4a22',
  n: '#8d97b5',
  N: '#5f6887',
  s: '#a3afbd',
  S: '#66717f',
}
/** The colour a letter stands for; null: none. */
export const inkOf = (letter: string | undefined): string | null => (letter && INKS[letter]) || null
/** The line round what is drawn, so that it is seen over anything. */
export const LINE = 'k'

/** Its rows, as they are written one under another. */
export const art = (text: string) => text.trim().split(/\s+/)

/** The upper over the lower, laid so many squares right and down. */
export const over = (upper: readonly string[], lower: readonly string[], right = 0, down = 0) =>
  lower.map((row, y) => [...row].map((c, x) => (upper[y - down]?.[x - right] ?? '.').replace('.', c)).join(''))
/** With a line round all that is drawn: a square more on each side. */
export function outlined(rows: readonly string[], line = LINE): string[] {
  const [w, h] = [rows[0].length, rows.length]
  const at = (x: number, y: number) => rows[y]?.[x] ?? '.'
  return Array.from({ length: h + 2 }, (_, j) =>
    Array.from({ length: w + 2 }, (_, i) => {
      const [x, y] = [i - 1, j - 1]
      if (at(x, y) !== '.') return at(x, y)
      return [at(x - 1, y), at(x + 1, y), at(x, y - 1), at(x, y + 1)].some((c) => c !== '.') ? line : '.'
    }).join(''),
  )
}

/** Rows of squares on a canvas, a pixel of it to a square, from its square (x, y). */
export function paintSquares(g: CanvasRenderingContext2D, rows: readonly string[], x = 0, y = 0) {
  for (const [j, row] of rows.entries())
    for (const { 0: run, index: i } of row.matchAll(/([^.])\1*/g)) {
      g.fillStyle = INKS[run[0]]
      g.fillRect(x + i, y + j, run.length, 1)
    }
}

/** Rows of squares, as many of them as each is long, as an image's address: sharp at any size. `ground`: the colour behind them; none: seen through. */
export function pictureOfSquares(rows: readonly string[], ground?: string): string {
  // (Each colour one path: a stretch of it along a row is one box.)
  const paths = new Map<string, string>()
  for (const [y, row] of rows.entries())
    for (const { 0: run, index: x } of row.matchAll(/([^.])\1*/g)) paths.set(run[0], `${paths.get(run[0]) ?? ''}M${x} ${y}h${run.length}v1h-${run.length}z`)
  const [w, h] = [rows[0].length, rows.length]
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" shape-rendering="crispEdges">${ground ? `<path fill="${ground}" d="M0 0h${w}v${h}H0z"/>` : ''}${[...paths].map(([ink, d]) => `<path fill="${INKS[ink]}" d="${d}"/>`).join('')}</svg>`
  return `data:image/svg+xml,${encodeURIComponent(svg)}`
}
