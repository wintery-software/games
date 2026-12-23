// The small pictures of the screen, drawn in squares: a letter to a square (INKS), `.` nothing.

const INKS: Record<string, string> = {
  k: '#17111b',
  h: '#3a3342',
  w: '#f6efe0',
  W: '#c4b69f',
  p: '#ffb3a7',
  r: '#ef4444',
  R: '#a81c2b',
  f: '#ff6054',
  x: '#d62024',
  X: '#800e1a',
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
}

/** Its rows, as they are written one under another. */
export const art = (text: string) => text.trim().split(/\s+/)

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
