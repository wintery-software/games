// The signs over the ways in of shops the land has no letters for: a board on the wall with the shop's name on it, lit;
// what hangs unlit on the stores that are shut; and the letters on the land's buildings themselves. Each says what the
// business is called in brands.ts: the land's file has the real names on its walls (weat_block.py, weat_costco.py), which
// are taken off it (`unlettered`).
// They are drawn with the lit ways in (entrances.ts), so the land is not made anew for one: nor for a shop that is given
// another name (shopNames.ts), which its signs then say.

import { Color } from 'three'

import { nameOf } from './brands'
import type { FineSquare } from './fine'
import { CHUNK, cornerOf } from './grid'
import type { Land } from './land'
import type { Builder } from './model'
import { givenName } from './shopNames'

type Point = readonly [number, number]
/** A line of letters: how high its capitals are and how far its foot is over the board's (m), how thick its strokes are and how far they lean (of its height). */
type Line = { text: string; high: number; y: number; thick: number; lean?: number; /** Of a colour of its own. */ letters?: string }
type Sign = {
  /** The wall it is on, from its left end to its right as seen from outside (x, z), and how far along it the board's middle is (m). */
  wall: readonly [Point, Point]
  along: number
  /** The board: how wide and high, and how high over the way in's foot (m); its letters are no wider than it. Without a colour there is none, and the letters stand so far out from the wall by themselves. */
  w: number
  h: number
  y: number
  board?: string
  out?: number
  letters: string
  /** One after another, side by side; `isStacked`: each where its own `y` has it, in the middle. */
  lines: readonly Line[]
  isStacked?: boolean
  /** The shop whose name is on it, and its lines with another name given to it. */
  of?: string
  named?: (name: string) => readonly Line[]
  /** Without light. */
  isDark?: boolean
}

/** What is written on it now. */
export function linesOf(sign: Sign): readonly Line[] {
  const name = sign.of && givenName(sign.of)
  return name ? sign.named!(name) : sign.lines
}

/** A name's first word, and the rest of it in capitals. */
const inTwo = (name: string) => [name.split(' ')[0], name.split(' ').slice(1).join(' ').toUpperCase()]
/** Of a script that fills its square, as Chinese does: written upright, and never small. */
const IS_SQUARE = /[\u1100-\u11ff\u2e80-\u9fff\uac00-\ud7a3\uf900-\ufaff\uff00-\uffef]/
/** The range's: a sight after its first word. (A name of one word has it after it.) */
const rangeLines = (name: string): Line[] => {
  const [first, rest] = inTwo(name)
  return [
    { text: first, high: 0.65, y: 0.15, thick: 0.2, ...(!IS_SQUARE.test(first) && { lean: 0.2 }) },
    { text: '⌖', high: 0.65, y: 0.15, thick: 0.13 },
    ...(rest ? [{ text: rest, high: IS_SQUARE.test(rest) ? 0.65 : 0.44, y: 0.15, thick: 0.2 }] : []),
  ]
}
const bankLine = (name: string): Line[] => [{ text: name, high: 0.62, y: 0.14, thick: 0.2 }]
/** Every branch of the bank has the same. */
const escapeSign = (wall: Sign['wall'], along: number, y: number): Sign => ({ wall, along, w: 4.4, h: 0.95, y, board: '#153e86', letters: '#f4f6fa', lines: [{ text: nameOf('Chase'), high: 0.66, y: 0.15, thick: 0.2 }] })
/** Those of the shops that are open: over their doors. */
export const SIGNS: Readonly<Record<string, Sign>> = {
  reeds: {
    wall: [[-2191.3, -738], [-2204.1, -729.9]],
    along: 7.6,
    w: 13.6,
    h: 0.95,
    y: 2.72,
    board: '#1d2023',
    letters: '#fff1da',
    lines: rangeLines(nameOf('Reeds Indoor Shooting Range')),
    of: 'reeds',
    named: rangeLines,
  },
  // In navy on the grey over its brick.
  bank: { wall: [[604.91, 990.71], [590.94, 987.13]], along: 6.85, w: 9.6, h: 0.9, y: 3.45, board: '#e4e4df', letters: '#1d2f55', lines: bankLine(nameOf('Bank of America')), of: 'bank', named: bankLine },
  'escape-san-fernando': escapeSign([[5249.3, 176.32], [5238, 170.76]], 6.3, 2.55),
  'escape-santa-clara': escapeSign([[4918.6, 328.39], [4922.96, 319.81]], 4.8, 2.8),
  'escape-coleman': escapeSign([[396.95, 509.74], [383.82, 509.43]], 5.46, 3.95),
}
/** Where a shut store's goods are now. */
const closedLines = (at: string, high = 0.2, y = 0.17): Line[] => [
  { text: 'CLOSED', high: 0.56, y: 0.92, thick: 0.22 },
  { text: 'SUPPLIES AT', high: 0.27, y: 0.52, thick: 0.2 },
  { text: at.toUpperCase(), high, y, thick: 0.2 },
]
/**
 * Those of the stores that are shut (`isShut`, rooms/shops.ts), with no light in them; each was left in its own way.
 * Costco was cleared and closed by the alliance, which says on the shutter where its goods are now.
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
      lines: closedLines('WEAT AID STATION'),
      of: 'aid',
      // (Larger than the alliance's own: it may be in a script that small letters cannot be read in.)
      named: (name) => closedLines(name, 0.3, 0.13),
    },
  ],
}

// ── The letters on the land's buildings ──

/** Costco's: slate and orange, not its own two colours, nor the three lines before its second word. */
const [COSTGO, SECOND] = ['#c8662a', '#34495a']
const [LEAN, THICK] = [0.16, 0.23]
/** The store's, in one line; and `high`, over its second word. */
const storeLine = (name: string): Line[] => [{ text: name.toUpperCase(), high: 1.9, y: 0, thick: THICK, lean: LEAN }]
const storeLines = (high: number) => (name: string): Line[] => [
  { text: name.toUpperCase(), high, y: high * 0.58, thick: THICK, lean: LEAN },
  { text: 'WHOLESALE', high: high * 0.42, y: 0, thick: 0.24, lean: LEAN, letters: SECOND },
]
/** The flats': the name's first word. */
const houseLine = (high: number, thick: number) => (name: string): Line[] => [{ text: name.split(' ')[0], high, y: 0, thick }]
/** What a sign says of a business, by any name given to it. */
const says = (of: string, name: string, named: (name: string) => Line[]) => ({ lines: named(name), of, named })
/** The pumps': the first word in the one colour, the others in the other. */
const pumpLines = (name: string): Line[] => name.toUpperCase().split(' ').map((text, j) => ({ text, high: 0.72, y: 0, thick: j ? 0.24 : THICK, lean: LEAN, ...(j ? { letters: SECOND } : {}) }))
/** The four sides of the roof over the pumps, each from its left end as it is seen from outside. */
const ROOF: readonly Point[] = [[199.94, 693.46], [200.66, 655.29], [182.75, 655.05], [182.09, 693.16]]
const STORE_FRONT = [[118, 594.9], [41.9, 594.3]] as const
/** `foot`: how high what its `y` is told from is (y). */
export const WALL_SIGNS: readonly (Sign & { foot: number })[] = [
  { wall: STORE_FRONT, along: 13.4, foot: 14, y: 6, w: 13.2, h: 1.9, out: 0.14, letters: COSTGO, isDark: true, ...says('costco', nameOf('Costco'), storeLine) },
  { wall: STORE_FRONT, along: 29.6, foot: 14, y: 6, w: 19.2, h: 1.9, out: 0.14, letters: SECOND, isDark: true, lines: storeLine('WHOLESALE') },
  ...([[[[159.7, 599.9], [149.6, 589.7]], 7.17, 4.05, 1.8], [[[152.1, 693.8], [152.7, 659]], 17, 5.4, 1.9]] as const).map(([wall, along, y, high]) => ({
    wall, along, foot: 14, y, w: 12.4, h: high * 1.6, out: 0.14, letters: COSTGO, isStacked: true, isDark: true, ...says('costco', nameOf('Costco'), storeLines(high)),
  })),
  ...ROOF.flatMap((a, i) => {
    const b = ROOF[(i + 1) % ROOF.length]
    const long = Math.hypot(b[0] - a[0], b[1] - a[1])
    return (long > 30 ? [0.2, 0.8] : [0.5]).map((k) => ({
      wall: [a, b] as const, along: long * k, foot: 14, y: 4.23, w: 13, h: 0.72, out: 0.07, letters: COSTGO, isDark: true,
      ...says('costco-gas', nameOf('Costco Gasoline'), pumpLines),
    }))
  }),
  // The flats' in brass: standing on the roof over the way in, a darker one behind it; and small beside the corner's doors.
  ...([['#7d5a24', 0.98, true], ['#ffc247', 1.12, false]] as const).map(([letters, out, isDark]) => ({ wall: [[516.5, 501.7], [577, 501.5]] as const, along: 24.87, foot: 12, y: 4.01, w: 4.6, h: 1.45, out, letters, isDark, ...says('orlo', nameOf('ORLO Apartments'), houseLine(1.45, 0.24)) })),
  ...[1.55, 4.75].map((along) => ({ wall: [[577, 401], [571.2, 401.02]] as const, along, foot: 12, y: 1.45, w: 1.4, h: 0.15, out: 0.14, letters: '#dba63f', isDark: true, ...says('orlo', nameOf('ORLO Apartments'), houseLine(0.15, 0.2)) })),
]
/** Where the land's file has letters of a real name: from and to (x, y, z), the middle of each piece of them. */
const LETTERED = [
  [76, 19.6, 594, 112, 22, 595.2],
  [150, 17.9, 590, 159, 21, 599],
  [152.3, 19.2, 670, 152.8, 22.4, 683],
  [181.5, 18.15, 654.5, 201.2, 19, 694],
  [539, 16, 502.4, 544, 17.5, 502.9],
  [571.5, 13.4, 400.8, 576, 13.7, 401],
] as const
const LETTER_TONES = ['#cf2a3c', '#2563a6', '#dba63f', '#7d5a24']

/** The land without them. */
export function unlettered(land: Land): Land {
  const tones = new Set(land.tones.flatMap(({ color }, i) => (LETTER_TONES.includes(`#${new Color().fromArray(color).getHexString()}`) ? [i] : [])))
  const known = new Map<number, FineSquare | null>()
  return {
    ...land,
    fineOf: (c) => {
      const [x0, z0] = cornerOf(c)
      const here = LETTERED.filter(([ax, , az, bx, , bz]) => ax < x0 + CHUNK + 1 && bx > x0 - 1 && az < z0 + CHUNK + 1 && bz > z0 - 1)
      if (!here.length) return land.fineOf(c)
      if (!known.has(c)) {
        const fine = land.fineOf(c)
        const isLetter = ({ tone, at }: FineSquare['slopes'][number]) => {
          if (!tones.has(tone)) return false
          const [x, y, z] = [x0, 0, z0].map((from, j) => from + at.reduce((sum, v, i) => sum + (i % 3 === j ? v : 0), 0) / (at.length / 3))
          return here.some(([ax, ay, az, bx, by, bz]) => x > ax && x < bx && y > ay && y < by && z > az && z < bz)
        }
        // (Not kept while its part of the land has not come.)
        if (!fine) return fine
        known.set(c, { ...fine, slopes: fine.slopes.filter((s) => !isLetter(s)) })
      }
      return known.get(c)!
    },
  }
}

/** A line's gap to the next, and a letter's (of its height), and a space. */
const LINE_GAP = 0.42
const LETTER_GAP = 0.14
const SPACE = 0.5
/** How far the board stands out of the wall and goes into it, and its letters before it (m). */
const [OUT, IN, BEFORE] = [0.18, 0.12, 0.03]
/** Clear at either end of a board (m). */
const EDGE = 0.2
/** Strokes that meet at a sharper turn than this (the cosine) have their corner cut off. */
const SHARP = -0.2

const RING: Point[] = Array.from({ length: 17 }, (_, i) => [0.5 + Math.cos((i * Math.PI) / 8) * 0.34, 0.5 + Math.sin((i * Math.PI) / 8) * 0.34])
const S = (w: number, h: number): Point[] => [[w, h * 0.8], [w * 0.76, h], [w * 0.24, h], [0, h * 0.84], [0, h * 0.66], [w * 0.24, h * 0.52], [w * 0.76, h * 0.48], [w, h * 0.34], [w, h * 0.16], [w * 0.76, 0], [w * 0.24, 0], [0, h * 0.2]]
/** Each letter as strokes in a frame 1 high: how wide it is, and its lines (as in weat_costco.py, and small ones). */
export const GLYPHS: Readonly<Record<string, readonly [number, readonly (readonly Point[])[]]>> = {
  A: [0.72, [[[0, 0], [0, 0.8], [0.18, 1], [0.54, 1], [0.72, 0.8], [0.72, 0]], [[0, 0.4], [0.72, 0.4]]]],
  B: [0.68, [[[0, 0], [0, 1], [0.48, 1], [0.64, 0.86], [0.64, 0.66], [0.48, 0.52], [0, 0.52]], [[0.48, 0.52], [0.68, 0.38], [0.68, 0.14], [0.5, 0], [0, 0]]]],
  C: [0.68, [[[0.68, 0.74], [0.68, 0.82], [0.5, 1], [0.18, 1], [0, 0.82], [0, 0.18], [0.18, 0], [0.5, 0], [0.68, 0.18], [0.68, 0.26]]]],
  D: [0.7, [[[0, 0.5], [0, 1], [0.48, 1], [0.7, 0.8], [0.7, 0.2], [0.48, 0], [0, 0], [0, 0.5]]]],
  E: [0.6, [[[0.6, 1], [0, 1], [0, 0], [0.6, 0]], [[0, 0.5], [0.52, 0.5]]]],
  F: [0.58, [[[0.58, 1], [0, 1], [0, 0]], [[0, 0.5], [0.5, 0.5]]]],
  G: [0.7, [[[0.7, 0.82], [0.52, 1], [0.18, 1], [0, 0.82], [0, 0.18], [0.18, 0], [0.52, 0], [0.7, 0.18], [0.7, 0.42], [0.4, 0.42]]]],
  H: [0.7, [[[0, 0], [0, 1]], [[0.7, 0], [0.7, 1]], [[0, 0.5], [0.7, 0.5]]]],
  I: [0, [[[0, 0], [0, 1]]]],
  J: [0.56, [[[0.56, 1], [0.56, 0.18], [0.38, 0], [0.18, 0], [0, 0.18], [0, 0.26]]]],
  K: [0.68, [[[0, 0], [0, 1]], [[0.66, 1], [0, 0.4]], [[0.22, 0.6], [0.68, 0]]]],
  L: [0.56, [[[0, 1], [0, 0], [0.56, 0]]]],
  M: [0.92, [[[0, 0], [0, 1], [0.46, 0.3], [0.92, 1], [0.92, 0]]]],
  N: [0.72, [[[0, 0], [0, 1], [0.72, 0], [0.72, 1]]]],
  O: [0.72, [[[0.36, 1], [0.18, 1], [0, 0.82], [0, 0.18], [0.18, 0], [0.54, 0], [0.72, 0.18], [0.72, 0.82], [0.54, 1], [0.36, 1]]]],
  P: [0.66, [[[0, 0], [0, 1], [0.48, 1], [0.66, 0.84], [0.66, 0.58], [0.48, 0.42], [0, 0.42]]]],
  Q: [0.72, [[[0.36, 1], [0.18, 1], [0, 0.82], [0, 0.18], [0.18, 0], [0.54, 0], [0.72, 0.18], [0.72, 0.82], [0.54, 1], [0.36, 1]], [[0.44, 0.3], [0.76, 0]]]],
  R: [0.68, [[[0, 0], [0, 1], [0.5, 1], [0.68, 0.84], [0.68, 0.6], [0.5, 0.44], [0, 0.44]], [[0.34, 0.44], [0.68, 0]]]],
  S: [0.66, [S(0.66, 1)]],
  T: [0.7, [[[0, 1], [0.7, 1]], [[0.35, 1], [0.35, 0]]]],
  U: [0.7, [[[0, 1], [0, 0.18], [0.18, 0], [0.52, 0], [0.7, 0.18], [0.7, 1]]]],
  V: [0.74, [[[0, 1], [0.37, 0], [0.74, 1]]]],
  W: [0.94, [[[0, 1], [0.22, 0], [0.47, 0.8], [0.72, 0], [0.94, 1]]]],
  X: [0.7, [[[0, 0], [0.7, 1]], [[0, 1], [0.7, 0]]]],
  Y: [0.72, [[[0, 1], [0.36, 0.5], [0.72, 1]], [[0.36, 0.5], [0.36, 0]]]],
  Z: [0.66, [[[0, 1], [0.66, 1], [0, 0], [0.66, 0]]]],
  a: [0.54, [[[0.06, 0.68], [0.4, 0.68], [0.54, 0.54], [0.54, 0]], [[0.54, 0.38], [0.14, 0.38], [0, 0.27], [0, 0.11], [0.14, 0], [0.54, 0]]]],
  b: [0.54, [[[0, 1], [0, 0], [0.4, 0], [0.54, 0.14], [0.54, 0.54], [0.4, 0.68], [0, 0.68]]]],
  c: [0.5, [[[0.5, 0.68], [0.14, 0.68], [0, 0.54], [0, 0.14], [0.14, 0], [0.5, 0]]]],
  d: [0.54, [[[0.54, 1], [0.54, 0], [0.14, 0], [0, 0.14], [0, 0.54], [0.14, 0.68], [0.54, 0.68]]]],
  e: [0.54, [[[0, 0.36], [0.54, 0.36], [0.54, 0.54], [0.4, 0.68], [0.14, 0.68], [0, 0.54], [0, 0.14], [0.14, 0], [0.5, 0]]]],
  f: [0.36, [[[0.36, 1], [0.24, 1], [0.12, 0.88], [0.12, 0]], [[0, 0.68], [0.34, 0.68]]]],
  g: [0.54, [[[0.54, 0], [0.14, 0], [0, 0.14], [0, 0.54], [0.14, 0.68], [0.54, 0.68], [0.54, -0.12], [0.4, -0.26], [0.06, -0.26]]]],
  h: [0.52, [[[0, 0], [0, 1]], [[0, 0.68], [0.38, 0.68], [0.52, 0.54], [0.52, 0]]]],
  i: [0, [[[0, 0], [0, 0.6]], [[0, 0.97], [0, 1]]]],
  j: [0.2, [[[0.2, 0.6], [0.2, -0.14], [0.08, -0.26], [0, -0.26]], [[0.2, 0.97], [0.2, 1]]]],
  k: [0.5, [[[0, 0], [0, 1]], [[0.48, 0.68], [0, 0.26]], [[0.16, 0.4], [0.5, 0]]]],
  l: [0, [[[0, 0], [0, 1]]]],
  m: [0.84, [[[0, 0], [0, 0.68], [0.3, 0.68], [0.42, 0.56], [0.42, 0]], [[0.42, 0.56], [0.54, 0.68], [0.72, 0.68], [0.84, 0.56], [0.84, 0]]]],
  n: [0.52, [[[0, 0], [0, 0.68], [0.38, 0.68], [0.52, 0.54], [0.52, 0]]]],
  o: [0.54, [[[0.27, 0.68], [0.14, 0.68], [0, 0.54], [0, 0.14], [0.14, 0], [0.4, 0], [0.54, 0.14], [0.54, 0.54], [0.4, 0.68], [0.27, 0.68]]]],
  p: [0.54, [[[0, -0.26], [0, 0.68], [0.4, 0.68], [0.54, 0.54], [0.54, 0.14], [0.4, 0], [0, 0]]]],
  q: [0.54, [[[0.54, -0.26], [0.54, 0.68], [0.14, 0.68], [0, 0.54], [0, 0.14], [0.14, 0], [0.54, 0]]]],
  r: [0.34, [[[0, 0], [0, 0.68], [0.34, 0.68]]]],
  s: [0.5, [S(0.5, 0.68)]],
  t: [0.36, [[[0.12, 0.95], [0.12, 0.12], [0.22, 0], [0.36, 0]], [[0, 0.68], [0.36, 0.68]]]],
  u: [0.52, [[[0, 0.68], [0, 0.14], [0.14, 0], [0.52, 0], [0.52, 0.68]]]],
  v: [0.54, [[[0, 0.68], [0.27, 0], [0.54, 0.68]]]],
  w: [0.8, [[[0, 0.68], [0.2, 0], [0.4, 0.56], [0.6, 0], [0.8, 0.68]]]],
  x: [0.52, [[[0, 0], [0.52, 0.68]], [[0, 0.68], [0.52, 0]]]],
  y: [0.52, [[[0, 0.68], [0.26, 0.02]], [[0.52, 0.68], [0.16, -0.26], [0.02, -0.26]]]],
  z: [0.5, [[[0, 0.68], [0.5, 0.68], [0, 0], [0.5, 0]]]],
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
  '&': [0.72, [[[0.72, 0], [0.12, 0.74], [0.12, 0.88], [0.24, 1], [0.38, 1], [0.48, 0.88], [0.48, 0.76], [0, 0.32], [0, 0.14], [0.14, 0], [0.44, 0], [0.72, 0.36]]]],
  '-': [0.36, [[[0, 0.44], [0.36, 0.44]]]],
  '’': [0.06, [[[0.06, 1], [0, 0.74]]]],
  '⌖': [1, [RING, [[0.5, 1], [0.5, 0.62]], [[0.5, 0.38], [0.5, 0]], [[0, 0.5], [0.38, 0.5]], [[0.62, 0.5], [1, 0.5]]]],
}

/** Draws a sign, the foot of the way in under it being at `foot`. */
export function drawSign(model: Builder, sign: Sign, foot: number) {
  const [[ax, az], [bx, bz]] = sign.wall
  const long = Math.hypot(bx - ax, bz - az)
  const [ux, uz] = [(bx - ax) / long, (bz - az) / long]
  model.in(ax + ux * sign.along, foot + sign.y, az + uz * sign.along, Math.atan2(-uz, ux), () => {
    if (sign.board) model.box(sign.w, sign.h, OUT + IN, sign.board, 0, 0, (OUT - IN) / 2, 0, 0)
    const lines = linesOf(sign)
    const wide = lines.map((l) => widthOf(l) + LINE_GAP)
    // (A name longer than there is room for is written narrower; each line on its own where they are one over another.)
    const room = (long: number) => Math.min(1, (sign.w - EDGE * 2) / (long - LINE_GAP))
    const whole = room(wide.reduce((a, b) => a + b))
    let x = (LINE_GAP - wide.reduce((a, b) => a + b)) / 2
    for (const [i, l] of lines.entries()) {
      if (sign.isStacked) x = (LINE_GAP - wide[i]) / 2
      const k = sign.isStacked ? room(wide[i]) : whole
      const at = trianglesOf(l).flatMap(([u, v]) => [(x + u) * k, l.y + v, sign.board ? OUT + BEFORE : sign.out!])
      model.faces(l.letters ?? sign.letters, at, at.map((_, j) => (j % 3 === 2 ? 1 : 0)), sign.isDark ? 0 : 1)
      x += wide[i]
    }
  })
}

/** A line of letters on something, the middle of its foot at (x, y), just before `z`, toward +z. */
export function write(model: Builder, letters: string, line: Omit<Line, 'y'>, x: number, y: number, z: number) {
  const from = x - widthOf({ ...line, y: 0 }) / 2
  const at = trianglesOf({ ...line, y: 0 }).flatMap(([u, v]) => [from + u, y + v, z + BEFORE])
  model.faces(letters, at, at.map((_, i) => (i % 3 === 2 ? 1 : 0)))
}

const stepOf = (c: string, thick: number) => (c === ' ' ? SPACE : GLYPHS[c] ? GLYPHS[c][0] + thick + LETTER_GAP : printed(c).w + LETTER_GAP)
/** How long a line of letters is (m). */
export const widthOf = ({ text, high, thick }: Line) => ([...text].reduce((sum, c) => sum + stepOf(c, thick), 0) - LETTER_GAP) * high

/** A line's letters as triangles, three corners each, from its left foot (m), turned to who reads them. */
function trianglesOf({ text, high, thick, lean = 0 }: Line): Point[] {
  const all: Point[] = []
  const half = thick / 2
  let x = 0
  for (const c of text) {
    // (The strokes stay within the letter's own height.)
    if (c !== ' ' && !GLYPHS[c]) for (const [u, v] of printed(c).at) all.push([x + u, v])
    for (const line of GLYPHS[c]?.[1] ?? []) stroke(line.map(([u, v]) => [x + half + u, half + v * (1 - thick)]), half, all)
    x += stepOf(c, thick)
  }
  return all.map(([u, v]) => [(u + v * lean) * high, v * high])
}

// ── What there are no strokes for ──
// A name an admin gives may be in any script: such a letter is taken from the page's own font, in squares.

/** How many squares a letter's font is high; how high that is, and how far its foot is under the line's (of a capital's height): of a script that fills its square, and of any other. */
const PRINT_PX = 28
const [SQUARE_SCRIPT, OTHER_SCRIPT] = [{ em: 1.14, foot: 0.13 }, { em: 1.39, foot: 0 }]
type Printed = { w: number; at: readonly Point[] }
const PRINTED = new Map<string, Printed>()
function printed(c: string): Printed {
  const known = PRINTED.get(c)
  if (known) return known
  const { em, foot } = IS_SQUARE.test(c) ? SQUARE_SCRIPT : OTHER_SCRIPT
  if (!inkOf) return { w: SPACE, at: [] }
  const ink = inkOf(c, PRINT_PX)
  const one = em / PRINT_PX
  const made: Printed = { w: ink.w * one, at: squaresOf(ink.rows).flatMap(([i, j, w, h]) => box(i * one, (PRINT_PX - j - h) * one - foot, w * one, h * one)) }
  PRINTED.set(c, made)
  return made
}
/** Two triangles, turned to who reads them. */
const box = (x: number, y: number, w: number, h: number): Point[] => [[x, y], [x + w, y], [x + w, y + h], [x, y], [x + w, y + h], [x, y + h]]
/** A letter in the page's font: how wide it is (squares), and which squares have ink, row by row from the top; the line they stand on is under the row `px` (what hangs under it comes after). */
export type InkOf = (letter: string, px: number) => { w: number; rows: boolean[][] }
let inkOf: InkOf | null = null
/** (The page says how: print.ts.) */
export const printWith = (how: InkOf) => void (inkOf = how)
/** Squares as few boxes: each run of a row, as far down as the rows have the same run. [column, row, how wide, how high] */
export function squaresOf(rows: readonly (readonly boolean[])[]): [number, number, number, number][] {
  const all: [number, number, number, number][] = []
  let open = new Map<string, [number, number, number, number]>()
  for (const [j, row] of rows.entries()) {
    const next: typeof open = new Map()
    for (let i = 0; i < row.length; i++) {
      if (!row[i]) continue
      const from = i
      while (row[i + 1]) i++
      const key = `${from} ${i}`
      const over = open.get(key)
      if (over) over[3]++
      const run = over ?? [from, j, i - from + 1, 1]
      if (!over) all.push(run)
      next.set(key, run)
    }
    open = next
  }
  return all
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
