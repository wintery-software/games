// The card room's printed things, drawn by code onto a canvas: the faces and back of a casino deck,
// the faces and edges of clay chips, the table's printed felt and the floor's carpet. The 3D room
// (props.ts) wraps them round its models; the pages show the same drawings flat.
//
// Everything is drawn in millimetres (each painter scales its canvas to the real size of the
// thing), so it comes out the same at any resolution.

import { isRed, rankLabel, type Card, type Suit } from './deck'
import { seeded } from '@/shared/random'
import type { Chip } from './chips'
import { GLYPHS } from './glyphs'

/** A poker-size casino card (mm), its corners this round. */
export const CARD_W = 63
export const CARD_H = 88
export const CARD_R = 3.2

/** A clay casino chip (mm). */
export const CHIP_D = 39
export const CHIP_T = 3.3

const INK_RED = '#c8102e'
const INK_BLACK = '#16161a'
const PAPER = '#fbfaf5'

type G = CanvasRenderingContext2D

export function rounded(g: G, x: number, y: number, w: number, h: number, r: number) {
  g.beginPath()
  g.moveTo(x + r, y)
  g.arcTo(x + w, y, x + w, y + h, r)
  g.arcTo(x + w, y + h, x, y + h, r)
  g.arcTo(x, y + h, x, y, r)
  g.arcTo(x, y, x + w, y, r)
  g.closePath()
}

/** Each suit's pip, in a box 1000 units tall centred on 0: full and round, like the index's letters. */
const SUIT_PATHS: Record<Suit, string> = {
  s: 'M0,-500 C40,-420 120,-350 220,-270 C340,-175 450,-80 450,110 C450,290 330,390 205,390 C125,390 66,352 36,300 C46,404 112,468 220,500 L-220,500 C-112,468 -46,404 -36,300 C-66,352 -125,390 -205,390 C-330,390 -450,290 -450,110 C-450,-80 -340,-175 -220,-270 C-120,-350 -40,-420 0,-500 Z',
  h: 'M0,-270 C40,-400 140,-480 260,-480 C400,-480 500,-370 500,-220 C500,40 230,250 0,480 C-230,250 -500,40 -500,-220 C-500,-370 -400,-480 -260,-480 C-140,-480 -40,-400 0,-270 Z',
  d: 'M-18,-482 C-8,-497 8,-497 18,-482 C150,-300 290,-150 425,-18 C438,-6 438,6 425,18 C290,150 150,300 18,482 C8,497 -8,497 -18,482 C-150,300 -290,150 -425,18 C-438,6 -438,-6 -425,-18 C-290,-150 -150,-300 -18,-482 Z',
  c: 'M0,-500 C130,-500 235,-395 235,-265 C235,-205 213,-150 176,-108 C200,-116 225,-120 252,-120 C383,-120 490,-13 490,118 C490,249 383,355 252,355 C165,355 89,308 48,238 C56,360 120,450 240,500 L-240,500 C-120,450 -56,360 -48,238 C-89,308 -165,355 -252,355 C-383,355 -490,249 -490,118 C-490,-13 -383,-120 -252,-120 C-225,-120 -200,-116 -176,-108 C-213,-150 -235,-205 -235,-265 C-235,-395 -130,-500 0,-500 Z',
}

const suitPaths = new Map<Suit, Path2D>()

/** A suit's pip as a path, 1 unit tall, centred on 0. */
function pipPath(suit: Suit) {
  let p = suitPaths.get(suit)
  if (!p) {
    p = new Path2D()
    p.addPath(new Path2D(SUIT_PATHS[suit]), new DOMMatrix().scale(1 / 1000))
    suitPaths.set(suit, p)
  }
  return p
}

function fillPip(g: G, suit: Suit, x: number, y: number, size: number, flip = false) {
  g.save()
  if (flip) {
    g.translate(x, y)
    g.rotate(Math.PI)
    g.translate(-x, -y)
  }
  g.translate(x, y)
  g.scale(size, size)
  g.fill(pipPath(suit))
  g.restore()
}

const SERIF = '"Times New Roman", Times, "Liberation Serif", "Noto Serif", Georgia, serif'

/**
 * Text in the index's letters (glyphs.ts), centred on x, its baseline at y, its capitals `cap` mm
 * tall; drawn narrower if it would be wider than `maxW`, and outlined first if given an `edge`.
 */
export function letters(g: G, text: string, x: number, y: number, cap: number, maxW = Infinity, edge?: { colour: string; width: number }) {
  const chars = [...text]
  // Figures side by side sit a little closer, as on a printed index.
  const track = chars.length > 1 ? -0.08 : 0
  const w = chars.reduce((sum, ch) => sum + GLYPHS[ch].w, 0) + track * (chars.length - 1)
  const squeeze = Math.min(1, maxW / (w * cap))
  const draw = (paint: (path: Path2D) => void) => {
    g.save()
    g.translate(x - (w * cap * squeeze) / 2, y)
    g.scale(cap * squeeze, cap)
    for (const ch of chars) {
      paint(new Path2D(GLYPHS[ch].d))
      g.translate(GLYPHS[ch].w + track, 0)
    }
    g.restore()
  }
  if (edge) {
    g.save()
    g.strokeStyle = edge.colour
    g.lineWidth = edge.width / cap
    g.lineJoin = 'round'
    draw((path) => g.stroke(path))
    g.restore()
  }
  draw((path) => g.fill(path))
}

/**
 * The corner: rank above its pip, at the top left (and, turned round, the bottom right). A casino
 * deck's "jumbo" index, twice a home deck's, so the card reads across the table and on the cameras.
 */
function index(g: G, card: Card) {
  if (card.rank >= 14) return jokerIndex(g)
  letters(g, rankLabel(card.rank), 7.8, 16.6, 11, 11)
  fillPip(g, card.suit, 7.8, 25.2, 9)
}

/** A joker's corner: JOKER down the side, a letter under the other. */
function jokerIndex(g: G) {
  ;[...'JOKER'].forEach((ch, i) => letters(g, ch, 6.4, 10.4 + i * 7.2, 5.2))
}

/** Where the pips of 2 to 10 go, in mm on the card; those in the lower half are turned round. */
function pipLayout(r: number): [number, number][] {
  // Clear of the jumbo index in the corners.
  const L = 21.5
  const M = CARD_W / 2
  const R = CARD_W - 21.5
  const top = 16.5
  const bot = CARD_H - 16.5
  const mid = CARD_H / 2
  const q1 = top + (bot - top) / 3
  const q2 = top + ((bot - top) * 2) / 3
  switch (r) {
    case 2: return [[M, top], [M, bot]]
    case 3: return [[M, top], [M, mid], [M, bot]]
    case 4: return [[L, top], [R, top], [L, bot], [R, bot]]
    case 5: return [[L, top], [R, top], [M, mid], [L, bot], [R, bot]]
    case 6: return [[L, top], [R, top], [L, mid], [R, mid], [L, bot], [R, bot]]
    case 7: return [[L, top], [R, top], [M, (top + mid) / 2], [L, mid], [R, mid], [L, bot], [R, bot]]
    case 8: return [[L, top], [R, top], [M, (top + mid) / 2], [L, mid], [R, mid], [M, (mid + bot) / 2], [L, bot], [R, bot]]
    case 9: return [[L, top], [R, top], [L, q1], [R, q1], [M, mid], [L, q2], [R, q2], [L, bot], [R, bot]]
    default: return [[L, top], [R, top], [M, (top + q1) / 2], [L, q1], [R, q1], [L, q2], [R, q2], [M, (q2 + bot) / 2], [L, bot], [R, bot]]
  }
}

/** Paper: off-white, with the faint mottle of a printed sheet. */
export function paper(g: G, rnd: () => number) {
  rounded(g, 0, 0, CARD_W, CARD_H, CARD_R)
  g.fillStyle = PAPER
  g.fill()
  g.save()
  g.clip()
  for (let i = 0; i < 90; i++) {
    const x = rnd() * CARD_W
    const y = rnd() * CARD_H
    const r = 2 + rnd() * 9
    const gr = g.createRadialGradient(x, y, 0, x, y, r)
    const c = rnd() < 0.5 ? '255,255,255' : '120,110,90'
    gr.addColorStop(0, `rgba(${c},${0.015 + rnd() * 0.025})`)
    gr.addColorStop(1, `rgba(${c},0)`)
    g.fillStyle = gr
    g.fillRect(x - r, y - r, r * 2, r * 2)
  }
  g.restore()
}

/**
 * The pictures: the court cards' are Adrian Kennard's classic English-pattern figures (CC0), one SVG
 * each in public/cards/courts, framed, both halves; the jokers' the two sleeping dogs of weat.io, in
 * colour on the red joker (大王) and in black ink on the black (小王), in public/cards/jokers. Drawn
 * once they have loaded; until then the card shows only its corners, and the cards drawn before are
 * drawn again (see `courtsLoaded`).
 */
const COURT_SVG_W = 168
const COURT_SVG_H = 264
/** The picture's size on the card (mm): the source's frame, made smaller to clear the jumbo index. */
const COURT_W = (COURT_SVG_W / 240) * CARD_W * 0.86
const COURT_H = (COURT_SVG_H / COURT_SVG_W) * COURT_W

const courtImages = new Map<string, HTMLImageElement>()
let courtsLoading: Promise<void> | undefined

/** Loads the court pictures (once); resolves when all can be drawn. */
export function courtsLoaded() {
  return (courtsLoading ??= Promise.all(
    (['s', 'h', 'd', 'c'] as Suit[]).flatMap((suit) =>
      (['j', 'q', 'k'] as const).map(async (r) => {
        const img = new Image()
        img.src = `/cards/courts/${suit}${r}.svg`
        await img.decode()
        courtImages.set(`${suit}${r}`, img)
      }),
    ).concat(
      (['red', 'black'] as const).map(async (k) => {
        const img = new Image()
        img.src = `/cards/jokers/${k}.png`
        await img.decode()
        courtImages.set(k, img)
      }),
    ),
  ).then(() => {}))
}

/** Whether a card's picture (a court card's or a joker's) is ready to draw. */
export const courtReady = (card: Card) => card.rank < 11 || courtImages.has(courtKey(card))
const courtKey = (card: Card) => (card.rank === 15 ? 'red' : card.rank === 14 ? 'black' : `${card.suit}${'jqk'[card.rank - 11]}`)

/** The jokers' dogs (mm): as wide as the card between the indexes, once each way up. */
const JOKER_W = 42
const JOKER_GAP = 14

function jokerPicture(g: G, img: HTMLImageElement) {
  const h = (JOKER_W * img.naturalHeight) / img.naturalWidth
  g.drawImage(img, (CARD_W - JOKER_W) / 2, CARD_H / 2 - JOKER_GAP - h / 2, JOKER_W, h)
  g.save()
  g.translate(CARD_W, CARD_H)
  g.rotate(Math.PI)
  g.drawImage(img, (CARD_W - JOKER_W) / 2, CARD_H / 2 - JOKER_GAP - h / 2, JOKER_W, h)
  g.restore()
}

/** A card's face (rounded corners clear), to fit a canvas of w × h px. */
export function paintFace(g: G, card: Card, w: number, h: number) {
  g.save()
  g.clearRect(0, 0, w, h)
  g.scale(w / CARD_W, h / CARD_H)
  paper(g, seeded(card.rank * 7 + card.suit.charCodeAt(0)))
  const ink = isRed(card.suit) ? INK_RED : INK_BLACK
  g.fillStyle = ink
  index(g, card)
  g.save()
  g.translate(CARD_W, CARD_H)
  g.rotate(Math.PI)
  index(g, card)
  g.restore()

  const r = card.rank
  if (r >= 14) {
    const img = courtImages.get(courtKey(card))
    if (img) jokerPicture(g, img)
    else void courtsLoaded()
  } else if (r === 1) {
    // The ace of spades a great pip, the other aces a plain large one.
    fillPip(g, card.suit, CARD_W / 2, CARD_H / 2, card.suit === 's' ? 37 : 20)
  } else if (r <= 10) {
    // A 9 and a 10 a little smaller, to fit their two middle pips.
    const size = r >= 9 ? 12 : 13
    for (const [x, y] of pipLayout(r)) fillPip(g, card.suit, x, y, size, y > CARD_H / 2 + 0.5)
  } else {
    const img = courtImages.get(courtKey(card))
    if (img) g.drawImage(img, (CARD_W - COURT_W) / 2, (CARD_H - COURT_H) / 2, COURT_W, COURT_H)
    else void courtsLoaded()
  }
  g.restore()
}

/** A scroll, stroked: a stem that curls round into a spiral, from (x, y), facing `a`, `s` long; `hand` ±1 the way it curls. */
function scroll(g: G, x: number, y: number, a: number, s: number, hand: number) {
  g.save()
  g.translate(x, y)
  g.rotate(a)
  g.scale(s, s * hand)
  g.beginPath()
  g.moveTo(0, 0)
  g.bezierCurveTo(0.35, -0.05, 0.62, 0.05, 0.72, 0.28)
  g.bezierCurveTo(0.8, 0.48, 0.62, 0.6, 0.5, 0.5)
  g.bezierCurveTo(0.42, 0.42, 0.5, 0.33, 0.58, 0.38)
  g.restore()
  g.stroke()
}

/**
 * The deck's back, in the classic American poker style: a white border round a field of fine red line
 * work — scrolls curling out from every crossing of a lattice — framed by a ribbon of scrollwork, with
 * a rosette in each corner and an oval medallion in the middle. Drawn the same turned round, so it has
 * no up or down. (The pattern is this deck's own.)
 */
export function paintBack(g: G, w: number, h: number, color = '#b3122e') {
  g.save()
  g.clearRect(0, 0, w, h)
  g.scale(w / CARD_W, h / CARD_H)
  paper(g, seeded(3))
  const cx = CARD_W / 2
  const cy = CARD_H / 2
  const m = 4.2
  const x0 = m
  const y0 = m
  const x1 = CARD_W - m
  const y1 = CARD_H - m
  g.lineCap = 'round'
  g.lineJoin = 'round'

  // The field: red, and white line work over it.
  rounded(g, x0, y0, x1 - x0, y1 - y0, 1.2)
  g.fillStyle = color
  g.fill()
  g.save()
  g.clip()
  const white = 'rgba(255, 250, 244, 0.92)'
  g.strokeStyle = white
  const curl = (x: number, y: number, a: number, s: number, hand: number) => scroll(g, x, y, a, s, hand)
  // Every 5 mm a knot of four scrolls, one to each side, and a diamond lattice joining the knots.
  const step = 5
  g.lineWidth = 0.2
  g.beginPath()
  for (let k = -CARD_H; k < CARD_W + CARD_H; k += step) {
    g.moveTo(cx + k - CARD_H, cy - CARD_H)
    g.lineTo(cx + k + CARD_H, cy + CARD_H)
    g.moveTo(cx + k + CARD_H, cy - CARD_H)
    g.lineTo(cx + k - CARD_H, cy + CARD_H)
  }
  g.stroke()
  g.lineWidth = 0.17
  for (let j = -30; j <= 30; j++) {
    for (let i = -30; i <= 30; i++) {
      // The knots sit where the lattice's lines cross: on a grid turned 45°.
      const x = cx + (i + j) * (step / 2)
      const y = cy + (j - i) * (step / 2)
      if (x < x0 - 3 || x > x1 + 3 || y < y0 - 3 || y > y1 + 3) continue
      for (let q = 0; q < 4; q++) {
        const a = (q * Math.PI) / 2
        curl(x, y, a, 2.1, 1)
        curl(x, y, a, 2.1, -1)
      }
      g.beginPath()
      g.arc(x, y, 0.32, 0, Math.PI * 2)
      g.fillStyle = white
      g.fill()
    }
  }
  g.restore()

  // The frame: a red band with a running scroll along it, white rules either side.
  const band = 2.6
  g.lineWidth = band
  g.strokeStyle = color
  rounded(g, x0 + 2.4 + band / 2, y0 + 2.4 + band / 2, x1 - x0 - 4.8 - band, y1 - y0 - 4.8 - band, 1)
  g.stroke()
  g.strokeStyle = white
  g.lineWidth = 0.3
  rounded(g, x0 + 2.4, y0 + 2.4, x1 - x0 - 4.8, y1 - y0 - 4.8, 1.4)
  g.stroke()
  rounded(g, x0 + 2.4 + band, y0 + 2.4 + band, x1 - x0 - 4.8 - band * 2, y1 - y0 - 4.8 - band * 2, 0.8)
  g.stroke()
  g.lineWidth = 0.16
  const run = (ax: number, ay: number, bx: number, by: number) => {
    const len = Math.hypot(bx - ax, by - ay)
    const n = Math.round(len / 2.4)
    const a = Math.atan2(by - ay, bx - ax)
    for (let k = 0; k < n; k++) {
      const t = (k + 0.5) / n
      curl(ax + (bx - ax) * t, ay + (by - ay) * t, a, 1.5, k % 2 ? 1 : -1)
    }
  }
  const r0 = 2.4 + band / 2
  run(x0 + r0 + 3, y0 + r0, x1 - r0 - 3, y0 + r0)
  run(x1 - r0 - 3, y1 - r0, x0 + r0 + 3, y1 - r0)
  run(x1 - r0, y0 + r0 + 3, x1 - r0, y1 - r0 - 3)
  run(x0 + r0, y1 - r0 - 3, x0 + r0, y0 + r0 + 3)
  // A rosette at each corner.
  for (const [x, y] of [[x0 + r0, y0 + r0], [x1 - r0, y0 + r0], [x0 + r0, y1 - r0], [x1 - r0, y1 - r0]]) {
    g.beginPath()
    g.arc(x, y, 2.6, 0, Math.PI * 2)
    g.fillStyle = color
    g.fill()
    g.lineWidth = 0.3
    g.stroke()
    g.lineWidth = 0.18
    for (let k = 0; k < 8; k++) {
      const a = (k * Math.PI) / 4
      g.beginPath()
      g.ellipse(x + Math.cos(a) * 1.25, y + Math.sin(a) * 1.25, 1.05, 0.45, a, 0, Math.PI * 2)
      g.stroke()
    }
    g.beginPath()
    g.arc(x, y, 0.45, 0, Math.PI * 2)
    g.fillStyle = white
    g.fill()
  }

  // The medallion: an oval of red, ringed in white, with a wreath of scrolls and a star of eight points.
  const rx = 10.5
  const ry = 14
  g.beginPath()
  g.ellipse(cx, cy, rx + 1.4, ry + 1.4, 0, 0, Math.PI * 2)
  g.fillStyle = color
  g.fill()
  g.strokeStyle = white
  g.lineWidth = 0.35
  g.stroke()
  g.lineWidth = 0.2
  g.beginPath()
  g.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2)
  g.stroke()
  g.lineWidth = 0.16
  for (let k = 0; k < 28; k++) {
    const a = (k / 28) * Math.PI * 2
    curl(cx + Math.cos(a) * (rx - 1.2), cy + Math.sin(a) * (ry - 1.2), a + Math.PI / 2, 1.6, k % 2 ? 1 : -1)
  }
  g.beginPath()
  for (let k = 0; k < 16; k++) {
    const a = (k / 16) * Math.PI * 2 - Math.PI / 2
    const r = k % 2 ? 2.6 : 7.4
    g.lineTo(cx + Math.cos(a) * r * 0.85, cy + Math.sin(a) * r)
  }
  g.closePath()
  g.fillStyle = white
  g.fill()
  g.beginPath()
  g.ellipse(cx, cy, 2.2, 2.6, 0, 0, Math.PI * 2)
  g.fillStyle = color
  g.fill()
  g.lineWidth = 0.25
  g.stroke()
  g.restore()
}

// Chips.

type ChipLook = { clay: string; spot: string; ink: string; label: string }

/**
 * House colours: white 1, red 5, green 25, black 100, purple 500, gold 1000; then the thousands, gold-spotted, in the
 * order of the stones and metals above them: green 5K, blue 10K, red 50K, black 100K, pink 500K. From a million up the
 * chips are no longer clay (PREMIUM): their entries here are what a flat picture of one shows.
 */
export const CHIP_LOOK: Record<Chip, ChipLook> = {
  1: { clay: '#e9e5d8', spot: '#2a58a6', ink: '#1f3f88', label: '1' },
  5: { clay: '#b11d2a', spot: '#f1eee4', ink: '#a61b27', label: '5' },
  25: { clay: '#127041', spot: '#f1eee4', ink: '#0f5f37', label: '25' },
  100: { clay: '#19191c', spot: '#f1eee4', ink: '#151517', label: '100' },
  500: { clay: '#5b2b84', spot: '#f3c74f', ink: '#4d2272', label: '500' },
  1000: { clay: '#e0a520', spot: '#19191c', ink: '#7a5200', label: '1000' },
  5000: { clay: '#055a37', spot: '#e2b13c', ink: '#075436', label: '5K' },
  10000: { clay: '#163a9c', spot: '#e2b13c', ink: '#17337f', label: '10K' },
  50000: { clay: '#7a0a22', spot: '#e2b13c', ink: '#7c0c24', label: '50K' },
  100000: { clay: '#17151b', spot: '#e2b13c', ink: '#17151b', label: '100K' },
  500000: { clay: '#e48aa8', spot: '#e2b13c', ink: '#9b2950', label: '500K' },
  1000000: { clay: '#03582c', spot: '#03582c', ink: '#f4f1e8', label: '1M' },
  5000000: { clay: '#0b237f', spot: '#0b237f', ink: '#f4f1e8', label: '5M' },
  10000000: { clay: '#7c0419', spot: '#7c0419', ink: '#f4f1e8', label: '10M' },
  50000000: { clay: '#100c16', spot: '#100c16', ink: '#f4f1e8', label: '50M' },
  100000000: { clay: '#868b92', spot: '#868b92', ink: '#1e2227', label: '100M' },
  500000000: { clay: '#f2b29c', spot: '#f2b29c', ink: '#4a2219', label: '500M' },
  1000000000: { clay: '#f5c451', spot: '#f5c451', ink: '#4a3608', label: '1B' },
}

/**
 * The chips from a million up, each one material right through: a stone (cut, clear, coloured by its depth) or a
 * polished metal. For the stones, `glint` the colour light thrown back from inside the stone has (its own colour,
 * clear and bright, over the deep colour of the stone itself), `ior` and `depth` (mm, how far light goes in it
 * before it is the stone's colour).
 */
export type Premium = { kind: 'gem'; color: string; glint: string; ior: number; depth: number } | { kind: 'metal'; color: string; rough: number }
export const PREMIUM: Partial<Record<Chip, Premium>> = {
  1000000: { kind: 'gem', color: '#03582c', glint: '#19d27a', ior: 1.57, depth: 1.6 },
  5000000: { kind: 'gem', color: '#0b237f', glint: '#3f78ff', ior: 1.77, depth: 1.3 },
  10000000: { kind: 'gem', color: '#7c0419', glint: '#ff2a55', ior: 1.77, depth: 1.3 },
  50000000: { kind: 'gem', color: '#100c16', glint: '#9a90b4', ior: 1.49, depth: 0.3 },
  100000000: { kind: 'metal', color: '#868b92', rough: 0.07 },
  500000000: { kind: 'metal', color: '#f2b29c', rough: 0.05 },
  1000000000: { kind: 'metal', color: '#f5c451', rough: 0.04 },
}

/**
 * The value printed straight on a stone or metal chip (ink alone, the material round it): two rings, the value, and
 * the room's name round the top, filling `size` px.
 */
export function paintChipPrint(g: G, chip: Chip, size: number) {
  const look = CHIP_LOOK[chip]
  const r = 11.7
  g.save()
  g.clearRect(0, 0, size, size)
  g.scale(size / (2 * r), size / (2 * r))
  g.translate(r, r)
  g.strokeStyle = look.ink
  g.lineWidth = 0.6
  g.beginPath()
  g.arc(0, 0, r - 0.9, 0, Math.PI * 2)
  g.stroke()
  g.lineWidth = 0.25
  g.beginPath()
  g.arc(0, 0, r - 3.9, 0, Math.PI * 2)
  g.stroke()
  g.fillStyle = look.ink
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  const big = look.label.length >= 4 ? 6.2 : look.label.length === 3 ? 7.4 : 9
  g.font = `700 ${big}px ${SERIF}`
  g.fillText(look.label, 0, 0.5)
  g.font = `700 1.75px Geist, "Helvetica Neue", Arial, sans-serif`
  const word = 'WINTERY · GAMES · '
  for (let i = 0; i < word.length; i++) {
    const a = -Math.PI / 2 + ((i - word.length / 2) / word.length) * Math.PI * 2 * 0.98
    g.save()
    g.rotate(a + Math.PI / 2)
    g.fillText(word[i], 0, -(r - 2.35))
    g.restore()
  }
  g.restore()
}

/** Edge spots round a chip. */
const SPOTS = 6
/** How wide each is, as a fraction of the way round. */
const SPOT_W = 0.045

/**
 * A chip's face, to fit a square canvas of `size` px: clay of the house colour with six edge spots,
 * a ring of moulded marks, and a printed paper inlay in the middle with the value. `rough` paints
 * its roughness instead (the clay matt, the inlay's coating smoother). `isBlank`: nothing printed on it, and clay
 * again inside the inlay's rings: its colour alone.
 */
export function paintChipFace(g: G, chip: Chip, size: number, mode: 'color' | 'rough' | 'height' = 'color', isBlank = false) {
  const look = CHIP_LOOK[chip]
  const R = CHIP_D / 2
  const rnd = seeded(chip * 13)
  g.save()
  g.clearRect(0, 0, size, size)
  g.scale(size / CHIP_D, size / CHIP_D)
  g.translate(R, R)
  if (mode === 'height') {
    // The moulding's heights, for a normal map (props.ts): the face at middle grey, the ring of
    // diamonds raised, a groove inside it, and the inlay set a little below the clay.
    g.fillStyle = 'rgb(128,128,128)'
    g.fillRect(-R, -R, CHIP_D, CHIP_D)
    g.filter = `blur(${(size / CHIP_D) * 0.18}px)`
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2 + Math.PI / 24
      g.save()
      g.rotate(a)
      g.translate(R * 0.69, 0)
      g.beginPath()
      g.moveTo(-1.1, 0)
      g.lineTo(0, -0.7)
      g.lineTo(1.1, 0)
      g.lineTo(0, 0.7)
      g.closePath()
      g.fillStyle = 'rgb(200,200,200)'
      g.fill()
      g.restore()
    }
    g.beginPath()
    g.arc(0, 0, R * 0.745, 0, Math.PI * 2)
    g.strokeStyle = 'rgb(80,80,80)'
    g.lineWidth = 0.35
    g.stroke()
    g.beginPath()
    g.arc(0, 0, R * 0.6, 0, Math.PI * 2)
    g.fillStyle = 'rgb(100,100,100)'
    g.fill()
    g.restore()
    return
  }
  if (mode === 'rough') {
    g.fillStyle = 'rgb(165,165,165)'
    g.fillRect(-R, -R, CHIP_D, CHIP_D)
    g.beginPath()
    g.arc(0, 0, R * 0.6, 0, Math.PI * 2)
    g.fillStyle = 'rgb(96,96,96)'
    g.fill()
    g.restore()
    return
  }
  g.fillStyle = look.clay
  g.fillRect(-R, -R, CHIP_D, CHIP_D)
  // Edge spots: wedges from the rim in.
  g.fillStyle = look.spot
  for (let i = 0; i < SPOTS; i++) {
    const a = (i / SPOTS) * Math.PI * 2
    const da = SPOT_W * Math.PI
    g.beginPath()
    g.arc(0, 0, R + 1, a - da, a + da)
    g.arc(0, 0, R * 0.76, a + da * 0.9, a - da * 0.9, true)
    g.closePath()
    g.fill()
  }
  // The inlay: paper, a ring of the house colour, the value, and the room's name round the top.
  const inlay = R * 0.6
  g.beginPath()
  g.arc(0, 0, inlay, 0, Math.PI * 2)
  g.fillStyle = '#f3eedf'
  g.fill()
  g.beginPath()
  g.arc(0, 0, inlay - 0.9, 0, Math.PI * 2)
  g.strokeStyle = look.ink
  g.lineWidth = 0.7
  g.stroke()
  g.beginPath()
  if (isBlank) {
    g.arc(0, 0, inlay - 2.25, 0, Math.PI * 2)
    g.fillStyle = look.clay
    g.fill()
  } else {
    g.arc(0, 0, inlay - 4.2, 0, Math.PI * 2)
    g.lineWidth = 0.25
    g.stroke()
    g.fillStyle = look.ink
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    const big = look.label.length >= 4 ? 6.2 : look.label.length === 3 ? 7.4 : 9
    g.font = `700 ${big}px ${SERIF}`
    g.fillText(look.label, 0, 0.5)
    g.font = `700 1.75px Geist, "Helvetica Neue", Arial, sans-serif`
    const word = 'WINTERY · GAMES · '
    const around = word.length
    for (let i = 0; i < around; i++) {
      const a = -Math.PI / 2 + ((i - around / 2) / around) * Math.PI * 2 * 0.98
      g.save()
      g.rotate(a + Math.PI / 2)
      g.fillText(word[i], 0, -(inlay - 2.55))
      g.restore()
    }
  }
  // Flecks in the clay, a little paler and darker than it.
  for (let i = 0; i < 160; i++) {
    const a = rnd() * Math.PI * 2
    const d = Math.sqrt(rnd()) * R
    g.fillStyle = rnd() < 0.5 ? `rgba(255,255,255,${0.02 + rnd() * 0.04})` : `rgba(0,0,0,${0.03 + rnd() * 0.05})`
    g.beginPath()
    g.arc(Math.cos(a) * d, Math.sin(a) * d, 0.2 + rnd() * 0.7, 0, Math.PI * 2)
    g.fill()
  }
  g.restore()
}

/**
 * A chip's edge, unrolled (across: round the chip; down: across its thickness): the clay, and the
 * six spots running across it, where the faces' spots meet.
 */
export function paintChipEdge(g: G, chip: Chip, w: number, h: number) {
  const look = CHIP_LOOK[chip]
  const rnd = seeded(chip * 7 + 2)
  g.fillStyle = look.clay
  g.fillRect(0, 0, w, h)
  g.fillStyle = look.spot
  for (let i = 0; i < SPOTS; i++) {
    // The face's spot i is at angle i/SPOTS round; the lathe's u runs the other way from -z.
    const u = (0.25 - i / SPOTS + 2) % 1
    const sw = SPOT_W * w
    for (const off of [-w, 0, w]) g.fillRect(u * w + off - sw / 2, 0, sw, h)
  }
  for (let i = 0; i < 300; i++) {
    g.fillStyle = rnd() < 0.5 ? `rgba(255,255,255,${0.02 + rnd() * 0.05})` : `rgba(0,0,0,${0.03 + rnd() * 0.06})`
    g.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 3, 1 + rnd() * 2)
  }
}

// The table.

/**
 * The table's shape (mm, x across, z towards the player): a chord along the dealer's side at
 * z = TABLE_CHORD, and an arc round the players' side centred at (0, ARC_Z), of radius ARC_R.
 */
export const TABLE_CHORD = -380
export const ARC_Z = -453
export const ARC_R = 833
/** The players' betting circles: on an arc this far out from ARC_Z, at these angles (radians, 0 towards the player). */
export const SEAT_R = 560
export const SEATS = [-63, -42, -21, 0, 21, 42, 63].map((d) => (d * Math.PI) / 180)
/** The insurance line, between these radii. */
export const INSURANCE_R = [418, 446] as const
/** The felt's extent (mm), as painted. */
export const FELT_X = 840
export const FELT_Z0 = TABLE_CHORD
export const FELT_Z1 = ARC_Z + ARC_R

/** A point at angle a (0 towards the player, positive to the player's right) and radius r round the arc's centre. */
export const onArc = (a: number, r: number): [number, number] => [Math.sin(a) * r, ARC_Z + Math.cos(a) * r]

/**
 * Text set along the arc at radius r, centred on angle `at`, upright for the players (each letter's
 * top towards the dealer).
 */
function arcText(g: G, text: string, r: number, at: number, font: string, fill: string, spacing = 0) {
  g.save()
  g.font = font
  g.fillStyle = fill
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  const widths = [...text].map((ch) => g.measureText(ch).width + spacing)
  const total = widths.reduce((a, b) => a + b, 0)
  let a = at - total / r / 2
  for (let i = 0; i < text.length; i++) {
    const mid = a + widths[i] / r / 2
    const [x, z] = onArc(mid, r)
    g.save()
    g.translate(x, z)
    g.rotate(-mid)
    g.fillText(text[i], 0, 0)
    g.restore()
    a += widths[i] / r
  }
  g.restore()
}

const FELT = '#0d5236'
const PRINT = 'rgba(238, 229, 200, 0.9)'
const PRINT_GOLD = 'rgba(226, 182, 82, 0.95)'

/**
 * The printed felt, to fit a canvas of w × h px covering x in ±FELT_X and z from FELT_Z0 to FELT_Z1:
 * the cloth's colour, its nap a little uneven; the betting circles; the rules
 * round the arc in gold and cream; and the insurance line.
 */
export function paintFelt(g: G, w: number, h: number) {
  const sx = w / (FELT_X * 2)
  const sz = h / (FELT_Z1 - FELT_Z0)
  const rnd = seeded(21)
  g.save()
  g.scale(sx, sz)
  g.translate(FELT_X, -FELT_Z0)
  g.fillStyle = FELT
  g.fillRect(-FELT_X, FELT_Z0, FELT_X * 2, FELT_Z1 - FELT_Z0)
  // The nap, uneven: wide soft patches a shade off the cloth's colour.
  for (let i = 0; i < 260; i++) {
    const x = (rnd() - 0.5) * FELT_X * 2
    const z = FELT_Z0 + rnd() * (FELT_Z1 - FELT_Z0)
    const r = 30 + rnd() * 160
    const gr = g.createRadialGradient(x, z, 0, x, z, r)
    const c = rnd() < 0.5 ? '255,255,255' : '0,0,0'
    gr.addColorStop(0, `rgba(${c},${0.012 + rnd() * 0.02})`)
    gr.addColorStop(1, `rgba(${c},0)`)
    g.fillStyle = gr
    g.fillRect(x - r, z - r, r * 2, r * 2)
  }
  // Years of play, in the cloth itself (its colour, not light on it): where forearms and chips are
  // pushed about in front of each seat and the dealer's hands work, the nap is rubbed flat and its dye
  // faded paler; in the circles, the rings stacks of chips leave; and lint, and the odd speck of dirt.
  const fade = (x: number, z: number, rx: number, rz: number, turn: number, alpha: number) => {
    g.save()
    g.translate(x, z)
    g.rotate(turn)
    g.scale(rx, rz)
    const gr = g.createRadialGradient(0, 0, 0, 0, 0, 1)
    gr.addColorStop(0, `rgba(120,150,130,${alpha})`)
    gr.addColorStop(0.6, `rgba(120,150,130,${alpha * 0.45})`)
    gr.addColorStop(1, 'rgba(120,150,130,0)')
    g.fillStyle = gr
    g.fillRect(-1, -1, 2, 2)
    g.restore()
  }
  for (const a of SEATS) {
    const [x, z] = onArc(a, SEAT_R + 120)
    fade(x, z, 150 + rnd() * 40, 75 + rnd() * 20, -a, 0.06 + rnd() * 0.03)
    const [cx, cz] = onArc(a, SEAT_R)
    fade(cx, cz, 60, 60, 0, 0.04)
  }
  fade(0, TABLE_CHORD + 200, 330, 85, 0, 0.06)
  for (const a of SEATS) {
    const [x, z] = onArc(a, SEAT_R)
    for (let k = 0; k < 3; k++) {
      g.beginPath()
      g.arc(x + (rnd() - 0.5) * 18, z + (rnd() - 0.5) * 18, CHIP_D / 2 - 0.5, 0, Math.PI * 2)
      g.strokeStyle = `rgba(150,175,160,${0.03 + rnd() * 0.03})`
      g.lineWidth = 1.2
      g.stroke()
    }
  }
  g.lineCap = 'round'
  for (let i = 0; i < 160; i++) {
    const x = (rnd() - 0.5) * FELT_X * 1.9
    const z = FELT_Z0 + rnd() * (FELT_Z1 - FELT_Z0)
    const dark = rnd() < 0.2
    g.strokeStyle = dark ? `rgba(25,18,12,${0.4 + rnd() * 0.3})` : `rgba(225,220,205,${0.25 + rnd() * 0.3})`
    g.lineWidth = dark ? 0.8 : 0.35
    g.beginPath()
    g.moveTo(x, z)
    // A curl of thread, or a speck.
    const l = dark ? 0.6 : 2 + rnd() * 5
    g.quadraticCurveTo(x + (rnd() - 0.5) * l * 2, z + (rnd() - 0.5) * l * 2, x + (rnd() - 0.5) * l * 2, z + (rnd() - 0.5) * l * 2)
    g.stroke()
  }

  // Betting circles: a bold ring and a fine one inside it.
  for (const a of SEATS) {
    const [x, z] = onArc(a, SEAT_R)
    g.beginPath()
    g.arc(x, z, 47, 0, Math.PI * 2)
    g.strokeStyle = PRINT
    g.lineWidth = 2.4
    g.stroke()
    g.beginPath()
    g.arc(x, z, 42.5, 0, Math.PI * 2)
    g.lineWidth = 0.8
    g.stroke()
  }

  // The insurance line: a band between two gold rules, its words along it.
  const [r0, r1] = INSURANCE_R
  const span = 0.98
  for (const r of [r0, r1]) {
    g.beginPath()
    g.arc(0, ARC_Z, r, Math.PI / 2 - span, Math.PI / 2 + span)
    g.strokeStyle = PRINT_GOLD
    g.lineWidth = 1.6
    g.stroke()
  }
  for (const at of [-0.62, 0, 0.62]) arcText(g, 'INSURANCE PAYS 2 TO 1', (r0 + r1) / 2, at, `600 14px ${SERIF}`, PRINT_GOLD, 1.2)
  arcText(g, 'BLACKJACK PAYS 3 TO 2', 336, 0, `700 30px ${SERIF}`, PRINT_GOLD, 2.5)
  arcText(g, 'Dealer must draw to 16, and stand on all 17s', 380, 0, `italic 400 15px ${SERIF}`, PRINT, 0.4)

  // Fibres: short fine strokes, so close up it reads as cloth.
  g.lineCap = 'round'
  for (let i = 0; i < 9000; i++) {
    const x = (rnd() - 0.5) * FELT_X * 2
    const z = FELT_Z0 + rnd() * (FELT_Z1 - FELT_Z0)
    const a = rnd() * Math.PI
    const l = 1 + rnd() * 3
    g.strokeStyle = rnd() < 0.5 ? `rgba(255,255,255,${0.03 + rnd() * 0.04})` : `rgba(0,0,0,${0.04 + rnd() * 0.05})`
    g.lineWidth = 0.35
    g.beginPath()
    g.moveTo(x, z)
    g.lineTo(x + Math.cos(a) * l, z + Math.sin(a) * l)
    g.stroke()
  }
  g.restore()
}

/** The table's limit sign, `w` × `h` px: a printed card, as a casino prints them. */
export function paintLimitSign(g: G, w: number, h: number) {
  const s = w / 100
  g.save()
  g.scale(s, s)
  g.fillStyle = '#f1ead8'
  g.fillRect(0, 0, 100, 76)
  g.fillStyle = '#0d3b2a'
  g.fillRect(3, 3, 94, 70)
  g.strokeStyle = 'rgba(226, 182, 82, 0.95)'
  g.lineWidth = 0.6
  g.strokeRect(5.5, 5.5, 89, 65)
  g.fillStyle = 'rgba(226, 182, 82, 0.95)'
  g.textAlign = 'center'
  g.font = `700 9px ${SERIF}`
  g.fillText('BLACKJACK', 50, 20)
  g.fillStyle = '#f1ead8'
  g.font = `600 5.2px ${SERIF}`
  g.fillText('TABLE MINIMUM', 50, 33)
  g.font = `700 13px ${SERIF}`
  g.fillText('$1', 50, 46)
  g.font = `600 5.2px ${SERIF}`
  g.fillText('NO MAXIMUM', 50, 58)
  g.font = `italic 400 4px ${SERIF}`
  g.fillStyle = 'rgba(241, 234, 216, 0.75)'
  g.fillText('6 decks · dealer stands on all 17s', 50, 66)
  g.restore()
}

/**
 * A casino's carpet, one tile `size` px square that repeats: deep red ground, a lattice of gold and
 * teal scrolls, and star medallions — busy, as casino carpets are, so dropped chips do not show.
 */
export function paintCarpet(g: G, size: number) {
  const s = size / 100
  g.save()
  g.scale(s, s)
  g.fillStyle = '#2a0910'
  g.fillRect(0, 0, 100, 100)
  const rnd = seeded(31)
  // Ground: a mottle of darker and lighter pile.
  for (let i = 0; i < 400; i++) {
    g.fillStyle = rnd() < 0.5 ? `rgba(0,0,0,${0.05 + rnd() * 0.08})` : `rgba(255,190,150,${0.02 + rnd() * 0.04})`
    g.fillRect(rnd() * 100, rnd() * 100, 0.6 + rnd() * 1.5, 0.6 + rnd() * 1.5)
  }
  const scroll = (x: number, y: number, r: number, turn: number, color: string, w: number) => {
    g.save()
    g.translate(x, y)
    g.rotate(turn)
    g.beginPath()
    for (let t = 0; t <= 1; t += 0.02) {
      const a = t * Math.PI * 2.4
      const rr = r * (1 - t * 0.75)
      const px = Math.cos(a) * rr
      const py = Math.sin(a) * rr
      if (t) g.lineTo(px, py)
      else g.moveTo(px, py)
    }
    g.strokeStyle = color
    g.lineWidth = w
    g.stroke()
    g.restore()
  }
  // Scrolls in the four quarters, mirrored so the tile meets its neighbours.
  for (const [x, y] of [[25, 25], [75, 25], [25, 75], [75, 75]]) {
    for (let k = 0; k < 4; k++) scroll(x, y, 13, (k * Math.PI) / 2, '#8e6a28', 1.4)
    g.beginPath()
    g.arc(x, y, 3.4, 0, Math.PI * 2)
    g.fillStyle = '#17504d'
    g.fill()
  }
  // Star medallions at the corners and the middle.
  const star = (x: number, y: number, r: number) => {
    g.beginPath()
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2
      const rr = i % 2 ? r * 0.45 : r
      g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr)
    }
    g.closePath()
    g.fillStyle = '#a07f34'
    g.fill()
    g.beginPath()
    g.arc(x, y, r * 0.3, 0, Math.PI * 2)
    g.fillStyle = '#7a1424'
    g.fill()
  }
  for (const [x, y] of [[0, 0], [100, 0], [0, 100], [100, 100], [50, 50]]) star(x, y, 9)
  // Teal ribbons along the tile's middles.
  g.strokeStyle = '#17504d'
  g.lineWidth = 1.2
  for (const t of [0, 100]) {
    g.beginPath()
    for (let x = 0; x <= 100; x += 2) g.lineTo(x, t + Math.sin((x / 100) * Math.PI * 4) * 3)
    g.stroke()
    g.beginPath()
    for (let y = 0; y <= 100; y += 2) g.lineTo(t + Math.sin((y / 100) * Math.PI * 4) * 3, y)
    g.stroke()
  }
  g.restore()
}

/** A canvas of w × h drawn by `paint`. */
export function canvas(w: number, h: number, paint: (g: G) => void) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  paint(c.getContext('2d')!)
  return c
}
