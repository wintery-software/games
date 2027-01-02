// The chip merchant's printed cards, on the card room's own stock (art.ts), in millimetres: the cards for sale, each
// with a band of the colour of the chip it gives; the nobles; the packs' backs; and the small cards that count what a
// player has bought. What matters is read first: the colour, the cash at the corner, the cost along the foot.

import { CARD_H, CARD_R, CARD_W, CHIP_LOOK, letters, paintBack, paintChipFace, paper, rounded } from '../art'
import type { Chip } from '../chips'
import { seeded } from '@/shared/random'
import type { Five, MerchantCard, Noble } from './deck'
import { MOTIFS } from './motifs'

type G = CanvasRenderingContext2D
export type Paint = (g: G) => void

/** The card room's chips that are the five colours (red, white, green, black, purple), then gold. */
export const CHIPS: Chip[] = [5, 1, 25, 100, 500, 1_000_000_000]

const PAPER = '#fbfaf5'
const DARK = '#16161a'
const NAVY = '#1f3f88'
const WHITE = 1
/** Each colour as a card's ground, and what is written on it. */
const GROUND = ['#b11d2a', '#fffdf6', '#127041', '#19191c', '#6b32a0']
const ON_GROUND = ['#fff', NAVY, '#fff', '#fff', '#fff']
/** A pack's back, by its tier. */
const BACKS = ['#56697c', '#1f6f78', '#8a5a2b']

const pictures: HTMLCanvasElement[] = []
/** A chip's face, flat and round, as it is printed on the cards. */
export function chipPicture(colour: number) {
  return (pictures[colour] ??= (() => {
    const size = 256
    const c = document.createElement('canvas')
    c.width = c.height = size
    const g = c.getContext('2d')!
    g.arc(size / 2, size / 2, size / 2, 0, 7)
    g.clip()
    paintChipFace(g, CHIPS[colour], size, 'color', true)
    return c
  })())
}

const shape = (g: G, d: string, fill: string) => {
  g.fillStyle = fill
  g.fill(new Path2D(d))
}

const number = (g: G, n: number, x: number, y: number, cap: number, colour: string) => {
  g.fillStyle = colour
  letters(g, String(n), x, y + cap / 2, cap)
}

function disc(g: G, x: number, y: number, r: number, fill: string) {
  g.beginPath()
  g.arc(x, y, r, 0, 7)
  g.fillStyle = fill
  g.fill()
}

function panel(g: G, x: number, y: number, w: number, h: number, r: number, fill: string | null, line?: string, width = 1) {
  rounded(g, x, y, w, h, r)
  if (fill) {
    g.fillStyle = fill
    g.fill()
  }
  if (line) {
    g.strokeStyle = line
    g.lineWidth = width
    g.stroke()
  }
}

/** A banknote's paper, and what is printed on it. */
const NOTE = '#e3edcf'
const NOTE_INK = '#14532d'

/** What a card is worth, in cash at its corner: one banknote, or a few together for more, the sum on the top one. */
function worth(g: G, n: number) {
  const [w, h] = [31, 19.5]
  const under = Math.min(2, Math.floor((n - 1) / 2))
  for (let i = under; i >= 0; i--) {
    g.save()
    g.translate(2.8 + w / 2 + i * 1.3, 3.2 + h / 2 + i * 1.5)
    g.rotate(i * 0.05)
    panel(g, -w / 2, -h / 2, w, h, 1.6, NOTE, NOTE_INK, 0.7)
    if (!i) {
      panel(g, -w / 2 + 1.5, -h / 2 + 1.5, w - 3, h - 3, 0.9, null, NOTE_INK, 0.45)
      // (The dollar sign: an S and a stroke through it.)
      g.strokeStyle = NOTE_INK
      g.lineCap = 'round'
      g.lineWidth = 1.9
      g.stroke(new Path2D('M-3.4 -3.4C-4.4 -5.4 -10.2 -5.4 -10.2 -2.4C-10.2 0.6 -3.2 -0.6 -3.2 2.5C-3.2 5.5 -9.6 5.5 -10.6 3.3'))
      g.lineWidth = 1.3
      g.stroke(new Path2D('M-6.8 -6.9V6.9'))
      number(g, n, 5.2, 0, 13, NOTE_INK)
    }
    g.restore()
  }
}

/** A card's head: a band of its colour, paper under it, and a frame for the picture. */
function head(g: G, rnd: () => number, band: string, frame: string, ground: string | null = null) {
  paper(g, rnd)
  g.save()
  rounded(g, 0, 0, CARD_W, CARD_H, CARD_R)
  g.clip()
  g.fillStyle = band
  g.fillRect(0, 0, CARD_W, 27)
  g.restore()
  panel(g, FRAME.x, FRAME.y, FRAME.w, FRAME.h, 2, ground, frame, 1)
}
const FRAME = { x: 5, y: 30.5, w: CARD_W - 10, h: 37 }

/** So many of each colour, in the middle along the foot. */
const along = (five: Five, step: number, draw: (colour: number, n: number, x: number) => void) => {
  const some = five.map((n, colour) => [colour, n]).filter(([, n]) => n)
  some.forEach(([colour, n], i) => draw(colour, n, CARD_W / 2 + (i - (some.length - 1) / 2) * step))
}

/** A card for sale. */
export const cardFace =
  ({ tier, colour, points, cost }: MerchantCard): Paint =>
  (g) => {
    const isWhite = colour === WHITE
    head(g, seeded(tier * 7 + colour), isWhite ? '#cfdaec' : GROUND[colour], isWhite ? NAVY : GROUND[colour], isWhite ? '#eef2f8' : null)
    disc(g, CARD_W - 13.5, 13.5, 11, PAPER)
    g.drawImage(chipPicture(colour), CARD_W - 23.9, 3.1, 20.8, 20.8)
    g.save()
    g.translate(CARD_W / 2, FRAME.y + FRAME.h / 2)
    g.scale(0.5, 0.5)
    MOTIFS[tier][colour](g, { fill: GROUND[colour], line: isWhite ? NAVY : DARK })
    g.restore()
    if (points) worth(g, points)
    along(cost, 15.1, (c, n, x) => {
      const [y, r] = [CARD_H - 10, 6.8]
      disc(g, x, y, r + 0.75, PAPER)
      g.drawImage(chipPicture(c), x - r, y - r, 2 * r, 2 * r)
      disc(g, x, y, r * 0.75, CHIP_LOOK[CHIPS[c]].clay)
      if (c === WHITE) {
        g.beginPath()
        g.arc(x, y, r - 0.2, 0, 7)
        g.strokeStyle = NAVY
        g.lineWidth = 0.4
        g.stroke()
      }
      number(g, n, x, y, r * 1.06, ON_GROUND[c])
    })
  }

/**
 * The nobles' pictures: five of the card room's court cards (public/cards/courts), all made to look the same way
 * (`isTurned`: drawn the other way round), each moved over by `shift` of its own units, clear of the points.
 */
const COURTS = [
  { file: 'sj', isTurned: false, shift: 0 },
  { file: 'dq', isTurned: false, shift: -13 },
  { file: 'sk', isTurned: false, shift: -2 },
  { file: 'cq', isTurned: false, shift: -15 },
  { file: 'dk', isTurned: true, shift: 6 },
]
/** A court picture's own width, and how much of its height is shown: one figure of its two. */
const COURT_W = 168
const COURT_SHOWN = 92

const courts: HTMLImageElement[] = []
let courtsLoading: Promise<void> | undefined

/** Loads the nobles' pictures (once), without the suits at their corners and the lines round them. */
export const noblesLoaded = () =>
  (courtsLoading ??= Promise.all(
    COURTS.map(async ({ file }, i) => {
      const svg = (await (await fetch(`/cards/courts/${file}.svg`)).text()).replace(/<use[^>]*(y="-132.16"|#a8")[^>]*>/g, '')
      const image = new Image()
      image.src = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }))
      await image.decode()
      courts[i] = image
    }),
  ).then(() => {}))

/** A noble's band, and the crown on it, where another card has its chip. */
const NOBLE = '#b9821a'
const CROWN = 'M39.5 8.5L44.6 13L49.5 5L54.4 13L59.5 8.5L57.3 19.6H41.7ZM41.7 21H57.3V23H41.7Z'

/** A noble: the picture, the points, and the cards asked for (small cards, as what a player has bought is counted). */
export const nobleFace =
  ({ portrait, needs, points }: Noble): Paint =>
  (g) => {
    head(g, seeded(portrait + 40), NOBLE, NOBLE, '#fff')
    shape(g, CROWN, PAPER)
    const image = courts[portrait]
    if (image) {
      const { isTurned, shift } = COURTS[portrait]
      const k = image.naturalWidth / COURT_W
      g.save()
      rounded(g, FRAME.x + 0.5, FRAME.y + 0.5, FRAME.w - 1, FRAME.h - 1, 1.5)
      g.clip()
      if (isTurned) {
        g.translate(CARD_W, 0)
        g.scale(-1, 1)
      }
      const wide = (COURT_SHOWN * FRAME.w) / FRAME.h
      g.drawImage(image, (COURT_W / 2 + shift - wide / 2) * k, 2 * k, wide * k, COURT_SHOWN * k, FRAME.x, FRAME.y, FRAME.w, FRAME.h)
      g.restore()
    }
    along(needs, 18.5, (c, n, x) => {
      panel(g, x - 7.6, CARD_H - 17.4, 15.2, 14.6, 2.4, GROUND[c])
      if (c === WHITE) panel(g, x - 7, CARD_H - 16.8, 14, 13.4, 2, null, NAVY, 1)
      number(g, n, x, CARD_H - 10.1, 10.2, ON_GROUND[c])
    })
    worth(g, points)
  }

/** A pack's back; with `left`, how many are left in it and its tier, in the middle. */
export const backFace =
  (tier: number, left?: number): Paint =>
  (g) => {
    paintBack(g, CARD_W, CARD_H, BACKS[tier])
    if (left === undefined) return
    panel(g, 10, 24, CARD_W - 20, 40, 5, BACKS[tier])
    number(g, left, CARD_W / 2, 39, 19, '#fff')
    for (let i = 0; i <= tier; i++) disc(g, CARD_W / 2 + (i - tier / 2) * 9, 56.5, 2.7, '#fff')
  }

/** How many cards of a colour a player has bought. */
export const countFace =
  (colour: number, n: number): Paint =>
  (g) => {
    paper(g, seeded(colour + 1))
    panel(g, 4, 4, CARD_W - 8, CARD_H - 8, 3, GROUND[colour])
    if (colour === WHITE) panel(g, 5.5, 5.5, CARD_W - 11, CARD_H - 11, 2.5, null, NAVY, 3)
    number(g, n, CARD_W / 2, CARD_H / 2, 46, ON_GROUND[colour])
  }

/** A face drawn on a canvas, `density` px a millimetre. */
export function drawn(paint: Paint, density: number) {
  const c = document.createElement('canvas')
  c.width = Math.round(CARD_W * density)
  c.height = Math.round(CARD_H * density)
  const g = c.getContext('2d')!
  g.scale(c.width / CARD_W, c.height / CARD_H)
  paint(g)
  return c
}
