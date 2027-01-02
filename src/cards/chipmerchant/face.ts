// The chip merchant's printed cards, on the card room's own stock (art.ts), in millimetres: the cards for sale, each
// the colour of the chip it gives right through; the nobles; the packs' backs; and the small cards that count what a
// player has bought. What matters is read first: the colour, the points at the corner, the cost along the foot.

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
const GOLD = '#e8b02c'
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

/** What a card is worth, in gold at its corner. */
function worth(g: G, n: number) {
  disc(g, 13.5, 13.5, 12.5, PAPER)
  disc(g, 13.5, 13.5, 11.2, GOLD)
  number(g, n, 13.5, 13.5, 15.2, DARK)
}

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
    panel(g, 0, 0, CARD_W, CARD_H, CARD_R, GROUND[colour])
    // (A thin edge of paper, so that a green card stands off the green baize.)
    if (!isWhite) panel(g, 0.55, 0.55, CARD_W - 1.1, CARD_H - 1.1, CARD_R - 0.5, null, PAPER, 1.1)
    const line = isWhite ? NAVY : GOLD
    panel(g, 4, 4, CARD_W - 8, 64, 2.5, null, line, 1)
    panel(g, 5.8, 5.8, CARD_W - 11.6, 60.4, 1.6, null, line, 0.35)
    g.save()
    g.translate(CARD_W / 2 + 2, 42)
    g.scale(0.76, 0.76)
    MOTIFS[tier](g, { chip: CHIPS[colour], line: isWhite ? NAVY : '#fff3d6', top: chipPicture(colour) }, 0, [0, 3, 5.5][tier])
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
const COURT_SHOWN = 134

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

/** A noble: the picture, the points, and the cards asked for (small cards, as what a player has bought is counted). */
export const nobleFace =
  ({ portrait, needs, points }: Noble): Paint =>
  (g) => {
    panel(g, 0, 0, CARD_W, CARD_H, CARD_R, '#c08a1e')
    panel(g, 1.6, 1.6, CARD_W - 3.2, CARD_H - 3.2, 2, null, '#fbe7b0', 0.5)
    panel(g, 6, 6, CARD_W - 12, 60, 2.5, PAPER)
    const image = courts[portrait]
    if (image) {
      const { isTurned, shift } = COURTS[portrait]
      const k = image.naturalWidth / COURT_W
      const wide = (COURT_SHOWN * (CARD_W - 12)) / 60
      g.save()
      rounded(g, 6, 6, CARD_W - 12, 60, 2.5)
      g.clip()
      if (isTurned) {
        g.translate(CARD_W, 0)
        g.scale(-1, 1)
      }
      g.drawImage(image, (COURT_W / 2 + shift - wide / 2) * k, 2 * k, wide * k, COURT_SHOWN * k, 6, 6, CARD_W - 12, 60)
      g.restore()
    }
    along(needs, 18.5, (c, n, x) => {
      panel(g, x - 8.4, CARD_H - 19.8, 16.8, 18.2, 3, PAPER)
      panel(g, x - 7.6, CARD_H - 19, 15.2, 16.6, 2.4, GROUND[c])
      if (c === WHITE) panel(g, x - 7, CARD_H - 18.4, 14, 15.4, 2, null, NAVY, 1)
      number(g, n, x, CARD_H - 10.7, 11, ON_GROUND[c])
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
