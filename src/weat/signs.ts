// The signs over the ways in of shops the land has no letters for: a board on the wall with the shop's name on it, lit;
// and what hangs unlit on the stores that are shut.
// They are drawn with the lit ways in (entrances.ts), so the land is not made anew for one. A sign the land has of its
// own (weat_block.py, weat_costco.py) is lit by entrances.ts.

import type { Builder } from './model'

type Point = readonly [number, number]
/** A line of letters: how high its capitals are and how far its foot is over the board's (m), how thick its strokes are and how far they lean (of its height). */
type Line = { text: string; high: number; y: number; thick: number; lean?: number }
type Sign = {
  /** The wall it is on, from its left end to its right as seen from outside (x, z), and how far along it the board's middle is (m). */
  wall: readonly [Point, Point]
  along: number
  /** The board: how wide and high, and how high over the way in's foot (m). */
  w: number
  h: number
  y: number
  board: string
  letters: string
  /** One after another, side by side; `isStacked`: each where its own `y` has it, in the middle. */
  lines: readonly Line[]
  isStacked?: boolean
  /** Without light; and these of its first line's letters, by their places, have come off. */
  isDark?: boolean
  lost?: readonly number[]
}

/** Those of the shops that are open: over their doors. */
export const SIGNS: Readonly<Record<string, Sign>> = {
  'coleman-guns': {
    wall: [[553.2, 343.5], [554.7, 323.8]],
    along: 11.7,
    w: 11.6,
    h: 1.04,
    y: 2.72,
    board: '#1d2023',
    letters: '#fff1da',
    lines: [
      { text: 'Reed’s', high: 0.74, y: 0.15, thick: 0.2, lean: 0.2 },
      { text: '⌖', high: 0.74, y: 0.15, thick: 0.13 },
      { text: 'INDOOR RANGE', high: 0.5, y: 0.15, thick: 0.2 },
    ],
  },
}
/**
 * Those of the stores that are shut (`isShut`, rooms/shops.ts), with no light in them; each was left in its own way.
 * Costco was cleared and closed by the army, which says on the shutter where its goods are now. Marshalls burnt out.
 */
export const SHUT_SIGNS: Readonly<Record<string, readonly Sign[]>> = {
  costco: [
    {
      wall: [[156.38, 596.2], [152.7, 592.52]],
      along: 2.6,
      w: 3.7,
      h: 1.62,
      y: 0.85,
      board: '#d9d6cb',
      letters: '#2a2c2e',
      isStacked: true,
      isDark: true,
      lines: [
        { text: 'CLOSED', high: 0.56, y: 0.92, thick: 0.22 },
        { text: 'SUPPLIES AT', high: 0.27, y: 0.52, thick: 0.2 },
        { text: 'ARMY AID STATION', high: 0.2, y: 0.17, thick: 0.2 },
      ],
    },
  ],
  'coleman-clothes': [
    {
      wall: [[396.9, 509.7], [389.7, 509.6]],
      along: 5.4,
      w: 8,
      h: 1.56,
      y: 4.74,
      board: '#57524b',
      letters: '#2b3f63',
      isDark: true,
      lost: [3, 7],
      lines: [{ text: 'Marshalls', high: 1.06, y: 0.25, thick: 0.17 }],
    },
  ],
}

/** A line's gap to the next, and a letter's (of its height), and a space. */
const LINE_GAP = 0.42
const LETTER_GAP = 0.14
const SPACE = 0.5
/** How far the board stands out of the wall and goes into it, and its letters before it (m). */
const [OUT, IN, BEFORE] = [0.18, 0.12, 0.03]
/** Strokes that meet at a sharper turn than this (the cosine) have their corner cut off. */
const SHARP = -0.2

const RING: Point[] = Array.from({ length: 17 }, (_, i) => [0.5 + Math.cos((i * Math.PI) / 8) * 0.34, 0.5 + Math.sin((i * Math.PI) / 8) * 0.34])
const S = (w: number, h: number): Point[] => [[w, h * 0.8], [w * 0.76, h], [w * 0.24, h], [0, h * 0.84], [0, h * 0.66], [w * 0.24, h * 0.52], [w * 0.76, h * 0.48], [w, h * 0.34], [w, h * 0.16], [w * 0.76, 0], [w * 0.24, 0], [0, h * 0.2]]
/** Each letter as strokes in a frame 1 high: how wide it is, and its lines (as in weat_costco.py, and small ones). */
export const GLYPHS: Readonly<Record<string, readonly [number, readonly (readonly Point[])[]]>> = {
  A: [0.72, [[[0, 0], [0, 0.8], [0.18, 1], [0.54, 1], [0.72, 0.8], [0.72, 0]], [[0, 0.4], [0.72, 0.4]]]],
  C: [0.68, [[[0.68, 0.74], [0.68, 0.82], [0.5, 1], [0.18, 1], [0, 0.82], [0, 0.18], [0.18, 0], [0.5, 0], [0.68, 0.18], [0.68, 0.26]]]],
  D: [0.7, [[[0, 0.5], [0, 1], [0.48, 1], [0.7, 0.8], [0.7, 0.2], [0.48, 0], [0, 0], [0, 0.5]]]],
  E: [0.6, [[[0.6, 1], [0, 1], [0, 0], [0.6, 0]], [[0, 0.5], [0.52, 0.5]]]],
  G: [0.7, [[[0.7, 0.76], [0.7, 0.82], [0.52, 1], [0.18, 1], [0, 0.82], [0, 0.18], [0.18, 0], [0.52, 0], [0.7, 0.18], [0.7, 0.46], [0.4, 0.46]]]],
  H: [0.7, [[[0, 0], [0, 1]], [[0.7, 0], [0.7, 1]], [[0, 0.5], [0.7, 0.5]]]],
  I: [0, [[[0, 0], [0, 1]]]],
  L: [0.56, [[[0, 1], [0, 0], [0.56, 0]]]],
  M: [0.92, [[[0, 0], [0, 1], [0.46, 0.3], [0.92, 1], [0.92, 0]]]],
  N: [0.72, [[[0, 0], [0, 1], [0.72, 0], [0.72, 1]]]],
  O: [0.72, [[[0.36, 1], [0.18, 1], [0, 0.82], [0, 0.18], [0.18, 0], [0.54, 0], [0.72, 0.18], [0.72, 0.82], [0.54, 1], [0.36, 1]]]],
  P: [0.66, [[[0, 0], [0, 1], [0.48, 1], [0.66, 0.84], [0.66, 0.58], [0.48, 0.42], [0, 0.42]]]],
  R: [0.68, [[[0, 0], [0, 1], [0.5, 1], [0.68, 0.84], [0.68, 0.6], [0.5, 0.44], [0, 0.44]], [[0.34, 0.44], [0.68, 0]]]],
  S: [0.66, [S(0.66, 1)]],
  T: [0.7, [[[0, 1], [0.7, 1]], [[0.35, 1], [0.35, 0]]]],
  U: [0.7, [[[0, 1], [0, 0.18], [0.18, 0], [0.52, 0], [0.7, 0.18], [0.7, 1]]]],
  Y: [0.72, [[[0, 1], [0.36, 0.5], [0.72, 1]], [[0.36, 0.5], [0.36, 0]]]],
  a: [0.54, [[[0.06, 0.68], [0.4, 0.68], [0.54, 0.54], [0.54, 0]], [[0.54, 0.38], [0.14, 0.38], [0, 0.27], [0, 0.11], [0.14, 0], [0.54, 0]]]],
  d: [0.54, [[[0.54, 1], [0.54, 0], [0.14, 0], [0, 0.14], [0, 0.54], [0.14, 0.68], [0.54, 0.68]]]],
  e: [0.54, [[[0, 0.36], [0.54, 0.36], [0.54, 0.54], [0.4, 0.68], [0.14, 0.68], [0, 0.54], [0, 0.14], [0.14, 0], [0.5, 0]]]],
  h: [0.52, [[[0, 0], [0, 1]], [[0, 0.68], [0.38, 0.68], [0.52, 0.54], [0.52, 0]]]],
  l: [0, [[[0, 0], [0, 1]]]],
  r: [0.34, [[[0, 0], [0, 0.68], [0.34, 0.68]]]],
  s: [0.5, [S(0.5, 0.68)]],
  0: [0.64, [[[0.18, 0], [0, 0.18], [0, 0.82], [0.18, 1], [0.46, 1], [0.64, 0.82], [0.64, 0.18], [0.46, 0], [0.18, 0]]]],
  1: [0.24, [[[0, 0.8], [0.24, 1], [0.24, 0]]]],
  2: [0.62, [[[0, 0.8], [0.18, 1], [0.44, 1], [0.62, 0.82], [0.62, 0.62], [0, 0], [0.62, 0]]]],
  3: [0.62, [[[0, 1], [0.62, 1], [0.3, 0.6], [0.44, 0.6], [0.62, 0.42], [0.62, 0.18], [0.44, 0], [0.18, 0], [0, 0.18]]]],
  4: [0.66, [[[0.5, 0], [0.5, 1], [0, 0.3], [0.66, 0.3]]]],
  5: [0.62, [[[0.6, 1], [0.04, 1], [0, 0.55], [0.44, 0.6], [0.62, 0.44], [0.62, 0.18], [0.44, 0], [0.16, 0], [0, 0.14]]]],
  6: [0.62, [[[0.56, 1], [0.24, 0.86], [0, 0.5], [0, 0.18], [0.18, 0], [0.44, 0], [0.62, 0.18], [0.62, 0.38], [0.44, 0.55], [0.06, 0.5]]]],
  7: [0.6, [[[0, 1], [0.6, 1], [0.18, 0]]]],
  8: [0.62, [[[0.18, 0.54], [0.03, 0.68], [0.03, 0.86], [0.18, 1], [0.44, 1], [0.59, 0.86], [0.59, 0.68], [0.44, 0.54], [0.18, 0.54], [0, 0.36], [0, 0.18], [0.18, 0], [0.44, 0], [0.62, 0.18], [0.62, 0.36], [0.44, 0.54]]]],
  9: [0.62, [[[0.06, 0], [0.38, 0.14], [0.62, 0.5], [0.62, 0.82], [0.44, 1], [0.18, 1], [0, 0.82], [0, 0.62], [0.18, 0.45], [0.56, 0.5]]]],
  '’': [0.06, [[[0.06, 1], [0, 0.74]]]],
  '⌖': [1, [RING, [[0.5, 1], [0.5, 0.62]], [[0.5, 0.38], [0.5, 0]], [[0, 0.5], [0.38, 0.5]], [[0.62, 0.5], [1, 0.5]]]],
}

/** Draws a sign, the foot of the way in under it being at `foot`. */
export function drawSign(model: Builder, sign: Sign, foot: number) {
  const [[ax, az], [bx, bz]] = sign.wall
  const long = Math.hypot(bx - ax, bz - az)
  const [ux, uz] = [(bx - ax) / long, (bz - az) / long]
  model.in(ax + ux * sign.along, foot + sign.y, az + uz * sign.along, Math.atan2(-uz, ux), () => {
    model.box(sign.w, sign.h, OUT + IN, sign.board, 0, 0, (OUT - IN) / 2, 0, 0)
    const lines = sign.lines.map((l) => ({ ...l, w: widthOf(l) }))
    let x = -lines.reduce((sum, l) => sum + l.w + LINE_GAP, -LINE_GAP) / 2
    for (const [i, l] of lines.entries()) {
      if (sign.isStacked) x = -l.w / 2
      const at = trianglesOf(l, i ? [] : sign.lost).flatMap(([u, v]) => [x + u, l.y + v, OUT + BEFORE])
      model.faces(sign.letters, at, at.map((_, i) => (i % 3 === 2 ? 1 : 0)), sign.isDark ? 0 : 1)
      x += l.w + LINE_GAP
    }
  })
}

/** A line of letters on something, the middle of its foot at (x, y), just before `z`, toward +z. */
export function write(model: Builder, letters: string, line: Omit<Line, 'y'>, x: number, y: number, z: number) {
  const from = x - widthOf({ ...line, y: 0 }) / 2
  const at = trianglesOf({ ...line, y: 0 }, []).flatMap(([u, v]) => [from + u, y + v, z + BEFORE])
  model.faces(letters, at, at.map((_, i) => (i % 3 === 2 ? 1 : 0)))
}

const stepOf = (c: string, thick: number) => (c === ' ' ? SPACE : GLYPHS[c][0] + thick + LETTER_GAP)
/** How long a line of letters is (m). */
export const widthOf = ({ text, high, thick }: Line) => ([...text].reduce((sum, c) => sum + stepOf(c, thick), 0) - LETTER_GAP) * high

/** A line's letters as triangles, three corners each, from its left foot (m), turned to who reads them; all but the `lost`. */
function trianglesOf({ text, high, thick, lean = 0 }: Line, lost: readonly number[] = []): Point[] {
  const all: Point[] = []
  const half = thick / 2
  let x = 0
  for (const [i, c] of [...text].entries()) {
    // (The strokes stay within the letter's own height.)
    for (const line of c === ' ' || lost.includes(i) ? [] : GLYPHS[c][1]) stroke(line.map(([u, v]) => [x + half + u, half + v * (1 - thick)]), half, all)
    x += stepOf(c, thick)
  }
  return all.map(([u, v]) => [(u + v * lean) * high, v * high])
}

/** A line of points as a stroke, `half` to each side. */
function stroke(line: readonly Point[], half: number, to: Point[]) {
  const sides = line.slice(1).map(([x, y], i): Point => {
    const [dx, dy] = [x - line[i][0], y - line[i][1]]
    const l = Math.hypot(dx, dy)
    return [(-dy / l) * half, (dx / l) * half]
  })
  /** To the left of a point, for the stroke `mine` that meets `other` there. */
  const edge = (mine: Point, other: Point | undefined): Point => {
    if (!other) return mine
    const dot = (mine[0] * other[0] + mine[1] * other[1]) / half ** 2
    return dot < SHARP ? mine : [(mine[0] + other[0]) / (1 + dot), (mine[1] + other[1]) / (1 + dot)]
  }
  sides.forEach((n, i) => {
    // (An end goes on by half the stroke's width.)
    const end = (at: Point, isEnd: boolean, way: number): Point => (isEnd ? [at[0] + n[1] * way, at[1] - n[0] * way] : at)
    const [[ax, ay], [bx, by]] = [end(line[i], !i, -1), end(line[i + 1], i === sides.length - 1, 1)]
    const [p, q] = [edge(n, sides[i - 1]), edge(n, sides[i + 1])]
    const [al, ar, bl, br]: Point[] = [[ax + p[0], ay + p[1]], [ax - p[0], ay - p[1]], [bx + q[0], by + q[1]], [bx - q[0], by - q[1]]]
    to.push(ar, br, bl, ar, bl, al)
    const next = sides[i + 1]
    if (!next || edge(n, next) !== n) return
    // The corner cut off a sharp turn: on the side it turns from.
    const way = n[0] * next[1] - n[1] * next[0] > 0 ? -1 : 1
    const [one, two]: Point[] = [[bx + n[0] * way, by + n[1] * way], [bx + next[0] * way, by + next[1] * way]]
    to.push([bx, by], ...(way > 0 ? [two, one] : [one, two]))
  })
}
