// The pictures in the middle of the cards: a merchant's rise, a picture of its own for each tier and colour. First what
// is played with at the tables (dice, a hand of cards, a lucky clover, a roulette wheel, a slot machine), then what a
// winner buys (a sports car, a yacht, champagne, a top hat, a jewel), then the houses they come to own (a pagoda, a
// domed palace, a pyramid, towers, a great wheel). Flat prints about (0, 0), half a millimetre a unit, 92 by 64 of
// them; no light or shade in them.

import { letters } from '../art'

type G = CanvasRenderingContext2D
/** What a picture is drawn with: the card's colour, and the line round everything. */
export type Ink = { fill: string; line: string }

const GOLD = '#e0a520'
const PALE = '#fffdf6'
const DARK = '#1b1b20'
const TURN = Math.PI * 2

/** A shape, by its SVG path: filled, and with a line round it. */
function shape(g: G, d: string, fill: string | null, line: string | null = null, width = 1.5) {
  const path = new Path2D(d)
  if (fill) {
    g.fillStyle = fill
    g.fill(path)
  }
  if (line) {
    g.strokeStyle = line
    g.lineWidth = width
    g.lineJoin = g.lineCap = 'round'
    g.stroke(path)
  }
}

const round = (x: number, y: number, rx: number, ry = rx) => `M${x - rx} ${y}a${rx} ${ry} 0 1 0 ${2 * rx} 0a${rx} ${ry} 0 1 0 ${-2 * rx} 0Z`
const box = (x: number, y: number, w: number, h: number, r = 0) =>
  `M${x + r} ${y}h${w - 2 * r}a${r} ${r} 0 0 1 ${r} ${r}v${h - 2 * r}a${r} ${r} 0 0 1 ${-r} ${r}h${2 * r - w}a${r} ${r} 0 0 1 ${-r} ${-r}v${2 * r - h}a${r} ${r} 0 0 1 ${r} ${-r}Z`

/** What `draw` draws, moved and turned (and, `k`, made larger or smaller). */
function put(g: G, x: number, y: number, turn: number, draw: () => void, k = 1) {
  g.save()
  g.translate(x, y)
  g.rotate(turn)
  g.scale(k, k)
  draw()
  g.restore()
}

const sparkle = (g: G, x: number, y: number, r: number) => shape(g, `M${x} ${y - r}Q${x} ${y} ${x + r} ${y}Q${x} ${y} ${x} ${y + r}Q${x} ${y} ${x - r} ${y}Q${x} ${y} ${x} ${y - r}Z`, GOLD)

/** One die, seen from a corner: how many on its top, its left and its right. */
function die(g: G, x: number, y: number, s: number, turn: number, [top, left, right]: [number, number, number], fill: string) {
  const c = 0.866 * s
  const h = s / 2
  const PIPS: Record<number, [number, number][]> = {
    1: [[0.5, 0.5]],
    2: [[0.27, 0.27], [0.73, 0.73]],
    3: [[0.24, 0.24], [0.5, 0.5], [0.76, 0.76]],
    5: [[0.25, 0.25], [0.75, 0.25], [0.5, 0.5], [0.25, 0.75], [0.75, 0.75]],
    6: [[0.27, 0.22], [0.27, 0.5], [0.27, 0.78], [0.73, 0.22], [0.73, 0.5], [0.73, 0.78]],
  }
  const side = (n: number, ox: number, oy: number, ax: number, ay: number, bx: number, by: number) => {
    shape(g, `M${ox} ${oy}l${ax} ${ay}l${bx} ${by}l${-ax} ${-ay}Z`, fill, PALE, 1.8)
    g.save()
    g.transform(ax, ay, bx, by, ox, oy)
    for (const [u, v] of PIPS[n]) shape(g, round(u, v, n === 1 ? 0.15 : 0.1), PALE)
    g.restore()
  }
  put(g, x, y, turn, () => {
    shape(g, `M0 ${-s}L${c} ${-h}V${h}L0 ${s}L${-c} ${h}V${-h}Z`, fill, DARK, 4)
    side(top, 0, -s, c, h, -c, h)
    side(left, -c, -h, c, h, 0, s)
    side(right, 0, 0, c, -h, 0, s)
  })
}

const HEART = 'M0 10C-3 5 -11 2 -11 -4C-11 -9.5 -3.5 -11 0 -5C3.5 -11 11 -9.5 11 -4C11 2 3 5 0 10Z'
const SPADE = 'M0 -11C3 -6 11 -3 11 3C11 8 4 9 1.5 5Q2 9 4.5 11H-4.5Q-2 9 -1.5 5C-4 9 -11 8 -11 3C-11 -3 -3 -6 0 -11Z'
const DIAMOND = 'M0 -11L8 0L0 11L-8 0Z'

const dice = (g: G, { fill }: Ink) => {
  die(g, -18, 5, 20, -0.14, [5, 3, 1], fill)
  die(g, 22, -3, 17, 0.2, [6, 2, 5], fill)
}

const hand = (g: G, { line }: Ink) => {
  const suits: [string, string][] = [[DIAMOND, '#b11d2a'], [HEART, '#b11d2a'], [SPADE, line]]
  suits.forEach(([d, colour], i) =>
    put(g, (i - 1) * 8, 40, (i - 1) * 0.36, () => {
      shape(g, box(-17, -68, 34, 48, 4), PALE, line, 1.8)
      put(g, -10.5, -60, 0, () => shape(g, d, colour), 0.34)
      put(g, i === 2 ? 3 : 0, -43, 0, () => shape(g, d, colour), i === 2 ? 1.05 : 0.95)
    }),
  )
}

const clover = (g: G, { fill }: Ink) => {
  shape(g, 'M2 2C6 14 12 20 22 29', null, DARK, 6)
  shape(g, 'M2 2C6 14 12 20 22 29', null, fill, 3.4)
  for (let i = 0; i < 4; i++)
    put(g, 0, -2, (i * TURN) / 4 + TURN / 8 - 0.1, () => {
      shape(g, 'M0 -1C-5 -6 -17 -9 -15.5 -19C-14 -28.5 -3.5 -28 0 -20.5C3.5 -28 14 -28.5 15.5 -19C17 -9 5 -6 0 -1Z', fill, DARK)
      shape(g, 'M0 -5V-15', null, PALE, 1.5)
    })
  sparkle(g, -36, -18, 6)
  sparkle(g, 36, -4, 8)
  sparkle(g, -31, 20, 4)
}

const roulette = (g: G, { fill }: Ink) => {
  shape(g, round(0, 0, 31.5), GOLD, DARK)
  const n = 16
  for (let i = 0; i < n; i++) {
    const [a, b] = [(i * TURN) / n, ((i + 1) * TURN) / n]
    const at = (t: number) => `${Math.cos(t) * 28} ${Math.sin(t) * 28}`
    shape(g, `M0 0L${at(a)}A28 28 0 0 1 ${at(b)}Z`, i === 4 ? '#127041' : i % 2 ? PALE : fill, DARK, 0.9)
  }
  shape(g, round(0, 0, 17.5), fill, GOLD, 2)
  for (let i = 0; i < 4; i++) put(g, 0, 0, (i * TURN) / 4 + 0.4, () => (shape(g, 'M0 0V-11', null, GOLD, 3), shape(g, round(0, -12, 2.6), GOLD)))
  shape(g, round(0, 0, 4.6), GOLD, DARK, 1)
  shape(g, round(20.5, -11, 3.5), PALE, DARK, 1.2)
}

const slots = (g: G, { fill }: Ink) => {
  shape(g, 'M23 8H31V-12', null, DARK, 5.5)
  shape(g, 'M23 8H31V-12', null, GOLD, 3)
  shape(g, round(31, -16, 5.5), GOLD, DARK)
  shape(g, 'M-29 30V-14Q-29 -31 -3 -31Q23 -31 23 -14V30Z', fill, DARK)
  shape(g, 'M-20 -15Q-18 -25 -3 -25Q12 -25 14 -15Z', GOLD, DARK, 1)
  shape(g, box(-25, -11, 44, 23, 3), PALE, GOLD, 2.4)
  for (const i of [0, 1, 2]) {
    if (i) shape(g, `M${-25 + i * 14.67} -10V11`, null, DARK, 1)
    g.fillStyle = fill
    letters(g, '7', -17.7 + i * 14.67, 8, 15)
  }
  shape(g, box(-19, 18, 32, 7, 3), DARK, GOLD, 1.6)
}

const car = (g: G, { fill }: Ink) => {
  shape(g, 'M-46 21H46', null, DARK, 1.5)
  shape(g, 'M30 -6L32 -14H43L41 -5Z', fill, DARK)
  shape(g, 'M-45 13C-45 4 -38 1 -25 -1L-9 -13C-4 -16.5 11 -16.5 17 -13L29 -5C38 -5 44 -2 44 4L43 14H-43Z', fill, DARK)
  shape(g, 'M-17 -2L-6 -10.5C-3 -12.5 2 -12.6 5 -12.6V-3Z', PALE, DARK, 1.2)
  shape(g, 'M9 -12.5C13 -12.3 15 -11 24 -4L9 -3.2Z', PALE, DARK, 1.2)
  shape(g, 'M-42 5L-33 3L-35 8H-43Z', GOLD, DARK, 1)
  shape(g, 'M-18 8H16', null, PALE, 1.6)
  for (const x of [-26, 27]) {
    shape(g, round(x, 13, 9), DARK, PALE, 1.2)
    shape(g, round(x, 13, 4.6), GOLD)
  }
}

const yacht = (g: G, { line }: Ink) => {
  shape(g, 'M8 -16V-30', null, line, 1.6)
  shape(g, 'M8 -30L21 -26L8 -22Z', GOLD, line, 1)
  shape(g, 'M-6 -7L0 -17H24L30 -7Z', PALE, line)
  shape(g, 'M-24 5L-14 -7H34L38 5Z', PALE, line)
  shape(g, 'M-45 5H44L35 21H-26Q-38 18 -45 5Z', PALE, line)
  shape(g, 'M-1 -9.5L2.5 -14.5H21L24 -9.5Z', line)
  shape(g, 'M-15 2L-9 -4H30L31 2Z', line)
  shape(g, 'M-40 10.5H41', null, GOLD, 2.4)
  for (const x of [-14, -3, 8, 19]) shape(g, round(x, 15.5, 1.8), line)
  shape(g, 'M-46 24q5.75 -5 11.5 0t11.5 0t11.5 0t11.5 0t11.5 0t11.5 0t11.5 0t11.5 0', null, line, 2)
  shape(g, 'M-34 29.5q5.75 -5 11.5 0t11.5 0t11.5 0t11.5 0t11.5 0t11.5 0', null, line, 1.4)
}

const champagne = (g: G, { fill }: Ink) => {
  put(g, -13, 3, -0.42, () => {
    shape(g, 'M-10.5 29V-1C-10.5 -10 -4.4 -11 -4.4 -20V-31H4.4V-20C4.4 -11 10.5 -10 10.5 -1V29Z', fill, DARK)
    shape(g, 'M-4.4 -19V-31H4.4V-19Q0 -15.5 -4.4 -19Z', GOLD, DARK, 1)
    shape(g, box(-10.5, 4, 21, 15), PALE, DARK, 1)
    sparkle(g, 0, 11.5, 5.5)
    // (The cork away, and what comes after it.)
    shape(g, 'M-3.6 -46H3.6L2.6 -39H-2.6Z', GOLD, DARK, 1)
    for (const [x, y, r] of [[-7, -36, 1.8], [8, -38, 2.2], [11, -30, 1.4], [-11, -42, 1.3]]) shape(g, round(x, y, r), GOLD)
  })
  for (const [x, turn] of [[17, -0.09], [34, 0.12]])
    put(g, x, 4, turn, () => {
      shape(g, 'M0 8V24M-7 25H7', null, DARK, 1.8)
      shape(g, 'M-7 -20H7Q8 8 0 9Q-8 8 -7 -20Z', PALE, DARK)
      shape(g, 'M-6.5 -10H6.5Q6.2 6.8 0 7.6Q-6.2 6.8 -6.5 -10Z', GOLD)
      for (const [a, b] of [[-2, -5], [2, 0], [-1, 3]]) shape(g, round(a, b, 0.9), PALE)
    })
}

const hat = (g: G, { fill }: Ink) => {
  shape(g, 'M-38 27L36 -20', null, DARK, 5.4)
  shape(g, 'M-38 27L-32 23.2', null, GOLD, 5)
  shape(g, round(38, -21.5, 5.2), GOLD, DARK)
  shape(g, round(0, 19, 36, 8), fill, PALE, 1.4)
  shape(g, 'M-20 17C-18 4 -24 -12 -25 -24A25 5.5 0 0 1 25 -24C24 -12 18 4 20 17A20 5 0 0 1 -20 17Z', fill, PALE, 1.4)
  shape(g, 'M-19.4 7.5Q0 14.5 19.4 7.5L20 17A20 5 0 0 1 -20 17Z', GOLD, DARK, 1)
  shape(g, 'M-25 -24A25 5.5 0 0 0 25 -24', null, PALE, 1.4)
}

const jewel = (g: G, { fill }: Ink) => {
  shape(g, 'M-32 -8L-19 -25H19L32 -8L0 29Z', fill, DARK)
  shape(g, 'M-32 -8H32M-19 -25L-11 -8L0 29L11 -8L19 -25M-11 -8L0 -25L11 -8', null, PALE, 1.6)
  sparkle(g, -38, -22, 7)
  sparkle(g, 38, 8, 8)
  sparkle(g, -30, 18, 5)
  sparkle(g, 36, -25, 4.5)
}

const pagoda = (g: G, { fill }: Ink) => {
  shape(g, 'M0 -24V-33', null, GOLD, 2.4)
  const roof = (w: number, y: number) =>
    shape(g, `M${-w} ${y}Q${-w * 0.66} ${y} ${-w * 0.46} ${y - 10}H${w * 0.46}Q${w * 0.66} ${y} ${w} ${y}Q${w * 0.86} ${y + 5} ${w * 0.72} ${y + 4.4}H${-w * 0.72}Q${-w * 0.86} ${y + 5} ${-w} ${y}Z`, fill, DARK)
  const storey = (w: number, y: number, h: number, posts: number) => {
    shape(g, box(-w, y, 2 * w, h), PALE, DARK, 1)
    for (let i = 0; i < posts; i++) shape(g, box(-w + 1.5 + (i * (2 * w - 7)) / (posts - 1), y, 4, h), fill)
  }
  storey(11, -12, 8, 3)
  storey(17, 4, 8, 4)
  storey(24, 19, 10, 6)
  shape(g, box(-5, 20, 10, 9), GOLD, DARK, 1)
  roof(22, -16)
  roof(31, -0.5)
  roof(41, 15)
  for (const [w, y] of [[22, -16], [31, -0.5], [41, 15]]) shape(g, `M${-w * 0.46} ${y - 10}H${w * 0.46}`, null, GOLD, 2.6)
  shape(g, box(-34, 28, 68, 3.5, 1), GOLD, DARK, 1)
}

const palace = (g: G, { line }: Ink) => {
  shape(g, 'M0 -24V-33', null, GOLD, 2.4)
  shape(g, 'M-17 -4C-17 -19 -8 -24 0 -25C8 -24 17 -19 17 -4Z', PALE, line)
  shape(g, 'M-8.5 -4C-8.5 -16 -4 -22 0 -25C4 -22 8.5 -16 8.5 -4M0 -25V-4', null, line, 1.1)
  shape(g, box(-20, -5, 40, 5), GOLD, line, 1)
  for (const s of [-1, 1]) {
    shape(g, box(s * 32 - 10, 4, 20, 22), PALE, line)
    shape(g, `M${s * 32 - 10} 4a10 9 0 0 1 20 0Z`, GOLD, line, 1)
    for (const x of [-5, 2]) shape(g, `M${s * 32 + x} 21V13a1.9 1.9 0 0 1 3.8 0V21Z`, line)
  }
  shape(g, 'M-24 8L0 -1L24 8Z', PALE, line)
  shape(g, box(-22, 8, 44, 18), line)
  for (let i = 0; i < 5; i++) shape(g, box(-20.5 + i * 9.25, 8, 4, 18), PALE, line, 0.8)
  shape(g, box(-44, 26, 88, 4.5, 1), PALE, line)
}

const pyramid = (g: G, { fill }: Ink) => {
  shape(g, 'M0 -26L31 26H-31Z', fill, DARK)
  shape(g, 'M-7.2 -14H7.2M-13.7 -3H13.7M-20.3 8H20.3M-26.8 19H26.8M0 -14V-3M-7 -3V8M7 -3V8M-14 8V19M14 8V19M-20 19V26M20 19V26', null, PALE, 1.3)
  shape(g, 'M0 -26L7.2 -14H-7.2Z', GOLD, DARK, 1.2)
  shape(g, 'M-5.5 26V17L0 11L5.5 17V26Z', GOLD, DARK, 1.2)
  for (const [x, y, k] of [[-36, 27, 1], [37, 27, 0.84]])
    put(g, x, y, 0, () => {
      shape(g, 'M0 0Q3 -12 0 -23', null, DARK, 4.6)
      shape(g, 'M0 0Q3 -12 0 -23', null, GOLD, 2.6)
      for (const a of [-1.75, -0.95, -0.2, 0.55, 1.3, 2]) put(g, 0, -23, a, () => shape(g, 'M0 0Q-5 -8 0 -16Q5 -8 0 0Z', fill, DARK, 0.9))
    }, k)
  shape(g, 'M-46 27.5H46', null, DARK, 1.8)
}

const towers = (g: G, { fill }: Ink) => {
  shape(g, 'M0 -22V-33', null, DARK, 1.8)
  shape(g, round(0, -33, 1.8), GOLD)
  const tower = (x: number, y: number, w: number) => {
    shape(g, `M${x} 29V${y}H${x + w}V29Z`, fill, PALE, 1.2)
    for (let a = x + 3.4; a < x + w - 3; a += 5.4) for (let b = y + 4; b < 24; b += 6.4) if (Math.sin(a * 12.9 + b * 78.2) > -0.35) shape(g, box(a, b, 3, 3.8), GOLD)
  }
  tower(-41, 1, 17)
  tower(25, -5, 17)
  tower(-25, -13, 16)
  tower(10, -17, 15)
  shape(g, 'M-10 -14L0 -25L10 -14Z', GOLD, DARK, 1.2)
  tower(-10, -14, 20)
  shape(g, 'M-46 29.5H46', null, DARK, 1.8)
}

const wheel = (g: G, { fill }: Ink) => {
  shape(g, 'M0 -4L-17 29M0 -4L17 29', null, DARK, 5.4)
  shape(g, 'M0 -4L-17 29M0 -4L17 29', null, GOLD, 3)
  shape(g, round(0, -5, 23), null, DARK, 5.2)
  shape(g, round(0, -5, 23), null, fill, 3.4)
  shape(g, round(0, -5, 15), null, fill, 1.5)
  for (let i = 0; i < 10; i++) {
    const a = (i * TURN) / 10 + 0.15
    const [x, y] = [Math.cos(a), Math.sin(a)]
    shape(g, `M0 -5L${x * 22} ${y * 22 - 5}`, null, fill, 1.3)
    put(g, x * 23, y * 23 - 5, 0, () => {
      shape(g, 'M-4.4 0.5A4.4 4.4 0 0 1 4.4 0.5Z', i % 2 ? GOLD : fill, DARK, 1)
      shape(g, 'M-4.4 0.5H4.4L3.2 5H-3.2Z', PALE, DARK, 1)
    })
  }
  shape(g, round(0, -5, 4.6), GOLD, DARK)
  shape(g, box(-27, 27.5, 54, 4, 1), fill, DARK)
}

/** By tier, then by colour. */
export const MOTIFS: ((g: G, ink: Ink) => void)[][] = [
  [dice, hand, clover, roulette, slots],
  [car, yacht, champagne, hat, jewel],
  [pagoda, palace, pyramid, towers, wheel],
]
