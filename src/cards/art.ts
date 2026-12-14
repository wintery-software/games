// The card room's printed things, drawn by code onto a canvas: the faces and back of a casino deck,
// the faces and edges of clay chips, the table's printed felt and the floor's carpet. The 3D room
// (props.ts) wraps them round its models; the pages show the same drawings flat.
//
// Everything is drawn in millimetres (each painter scales its canvas to the real size of the
// thing), so it comes out the same at any resolution.

import { isRed, rankLabel, seeded, type Card, type Rank, type Suit } from './deck'
import type { Chip } from './blackjack'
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
const GOLD = '#e2b13c'
const BLUE = '#23408f'

type G = CanvasRenderingContext2D

function rounded(g: G, x: number, y: number, w: number, h: number, r: number) {
  g.beginPath()
  g.moveTo(x + r, y)
  g.arcTo(x + w, y, x + w, y + h, r)
  g.arcTo(x + w, y + h, x, y + h, r)
  g.arcTo(x, y + h, x, y, r)
  g.arcTo(x, y, x + w, y, r)
  g.closePath()
}

/** A suit's pip as a path, `size` mm tall, centred at (x, y). */
export function pip(g: G, suit: Suit, x: number, y: number, size: number) {
  g.save()
  g.translate(x, y)
  g.scale(size, size)
  g.beginPath()
  if (suit === 'h') {
    g.moveTo(0, 0.5)
    g.bezierCurveTo(-0.12, 0.36, -0.5, 0.12, -0.5, -0.16)
    g.bezierCurveTo(-0.5, -0.38, -0.34, -0.5, -0.24, -0.5)
    g.bezierCurveTo(-0.1, -0.5, -0.02, -0.4, 0, -0.29)
    g.bezierCurveTo(0.02, -0.4, 0.1, -0.5, 0.24, -0.5)
    g.bezierCurveTo(0.34, -0.5, 0.5, -0.38, 0.5, -0.16)
    g.bezierCurveTo(0.5, 0.12, 0.12, 0.36, 0, 0.5)
  } else if (suit === 'd') {
    g.moveTo(0, -0.5)
    g.quadraticCurveTo(0.14, -0.2, 0.38, 0)
    g.quadraticCurveTo(0.14, 0.2, 0, 0.5)
    g.quadraticCurveTo(-0.14, 0.2, -0.38, 0)
    g.quadraticCurveTo(-0.14, -0.2, 0, -0.5)
  } else if (suit === 's') {
    g.moveTo(0, -0.5)
    g.bezierCurveTo(0.12, -0.34, 0.5, -0.12, 0.5, 0.11)
    g.bezierCurveTo(0.5, 0.3, 0.36, 0.38, 0.24, 0.38)
    g.bezierCurveTo(0.13, 0.38, 0.06, 0.32, 0.03, 0.25)
    g.quadraticCurveTo(0.05, 0.42, 0.17, 0.5)
    g.lineTo(-0.17, 0.5)
    g.quadraticCurveTo(-0.05, 0.42, -0.03, 0.25)
    g.bezierCurveTo(-0.06, 0.32, -0.13, 0.38, -0.24, 0.38)
    g.bezierCurveTo(-0.36, 0.38, -0.5, 0.3, -0.5, 0.11)
    g.bezierCurveTo(-0.5, -0.12, -0.12, -0.34, 0, -0.5)
  } else {
    // Three leaves and a stem.
    const leaf = (cx: number, cy: number) => {
      g.moveTo(cx + 0.215, cy)
      g.arc(cx, cy, 0.215, 0, Math.PI * 2)
    }
    leaf(0, -0.27)
    leaf(-0.255, 0.07)
    leaf(0.255, 0.07)
    g.moveTo(-0.12, -0.05)
    g.lineTo(0.12, -0.05)
    g.lineTo(0.12, 0.12)
    g.lineTo(-0.12, 0.12)
    g.closePath()
    g.moveTo(0.04, 0.12)
    g.quadraticCurveTo(0.06, 0.42, 0.17, 0.5)
    g.lineTo(-0.17, 0.5)
    g.quadraticCurveTo(-0.06, 0.42, -0.04, 0.12)
    g.closePath()
  }
  g.restore()
}

function fillPip(g: G, suit: Suit, x: number, y: number, size: number, flip = false) {
  g.save()
  if (flip) {
    g.translate(x, y)
    g.rotate(Math.PI)
    g.translate(-x, -y)
  }
  pip(g, suit, x, y, size)
  g.fill()
  g.restore()
}

const SERIF = '"Times New Roman", Times, "Liberation Serif", "Noto Serif", Georgia, serif'

/**
 * Text in the index's letters (glyphs.ts), centred on x, its baseline at y, its capitals `cap` mm
 * tall; drawn narrower if it would be wider than `maxW`.
 */
function letters(g: G, text: string, x: number, y: number, cap: number, maxW = Infinity) {
  const chars = [...text]
  // Figures side by side sit a little closer, as on a printed index.
  const track = chars.length > 1 ? -0.08 : 0
  const w = chars.reduce((sum, ch) => sum + GLYPHS[ch].w, 0) + track * (chars.length - 1)
  const squeeze = Math.min(1, maxW / (w * cap))
  g.save()
  g.translate(x - (w * cap * squeeze) / 2, y)
  g.scale(cap * squeeze, cap)
  for (const ch of chars) {
    g.fill(new Path2D(GLYPHS[ch].d))
    g.translate(GLYPHS[ch].w + track, 0)
  }
  g.restore()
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

/**
 * A joker's picture: a jester, head and shoulders, a golden retriever in a cap of three points with
 * a bell on each, and a ruff of points round the neck. The red joker (大王) in the court's colours; the black (小王) in
 * black ink alone.
 */
function jester(g: G, red: boolean) {
  const cx = CARD_W / 2 + 2
  const ink = red ? INK_RED : INK_BLACK
  const a = red ? INK_RED : INK_BLACK
  const b = red ? BLUE : PAPER
  const c = red ? GOLD : INK_BLACK
  const stroke = (w = 0.35) => {
    g.lineWidth = w
    g.strokeStyle = INK_BLACK
    g.stroke()
  }
  g.save()
  g.lineJoin = 'round'
  // Shoulders, in halves of two colours.
  const sy = 64
  g.beginPath()
  g.moveTo(cx - 22, 82)
  g.quadraticCurveTo(cx - 21, sy, cx, sy - 2)
  g.lineTo(cx, 82)
  g.closePath()
  g.fillStyle = a
  g.fill()
  stroke()
  g.beginPath()
  g.moveTo(cx + 22, 82)
  g.quadraticCurveTo(cx + 21, sy, cx, sy - 2)
  g.lineTo(cx, 82)
  g.closePath()
  g.fillStyle = b
  g.fill()
  stroke()
  // The ruff: a ring of points round the neck, the head over its upper half.
  g.beginPath()
  const n = 14
  for (let i = 0; i < n * 2; i++) {
    const t = (Math.PI * i) / n
    const r = i % 2 ? 9 : 17
    g.lineTo(cx + Math.cos(t) * r * 1.1, 55 + Math.sin(t) * r * 0.5)
  }
  g.closePath()
  g.fillStyle = c
  g.fill()
  stroke()
  // The head: a golden retriever's, grinning, the red joker's golden, the black's in ink.
  retriever(g, cx, 45.6, 1.6, red ? COATS[11] : COAT_INK, true)
  g.lineJoin = 'round'
  // The cap: a band, and three points curling out, the middle one up, a bell at each tip.
  const tips: [number, number, string][] = [
    [cx - 21, 30, a],
    [cx + 1, 12, b],
    [cx + 22, 28, a],
  ]
  for (const [tx, ty, col] of tips) {
    g.beginPath()
    g.moveTo(cx - 8, 37.6)
    g.quadraticCurveTo((cx + tx) / 2 - 2, ty + 12, tx, ty)
    g.quadraticCurveTo((cx + tx) / 2 + 3, ty + 14, cx + 8, 37.6)
    g.closePath()
    g.fillStyle = col
    g.fill()
    stroke()
  }
  for (const [tx, ty] of tips) {
    g.beginPath()
    g.arc(tx, ty, 2.2, 0, Math.PI * 2)
    g.fillStyle = c === INK_BLACK ? INK_BLACK : GOLD
    g.fill()
    stroke(0.3)
  }
  g.beginPath()
  g.moveTo(cx - 8.6, 38.4)
  g.quadraticCurveTo(cx, 34.6, cx + 8.6, 38.4)
  g.lineTo(cx + 8.2, 35.4)
  g.quadraticCurveTo(cx, 31.6, cx - 8.2, 35.4)
  g.closePath()
  g.fillStyle = c
  g.fill()
  stroke()
  g.restore()
  g.fillStyle = ink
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
function paper(g: G, rnd: () => number) {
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

/** A golden retriever's coat, as printed: fur, ears, muzzle, and the fine line drawn in the fur. */
type Coat = { fur: string; ear: string; muzzle: string; line: string }

/** The court's dogs: the king a deep red-gold, grey at the muzzle; the queen pale gold; the jack between. */
const COATS: Record<11 | 12 | 13, Coat> = {
  11: { fur: '#e0a547', ear: '#cf8f35', muzzle: '#f5dfae', line: '#7a4a14' },
  12: { fur: '#ebbf6c', ear: '#dba552', muzzle: '#f9ebcb', line: '#80501a' },
  13: { fur: '#d4963c', ear: '#bf7f2c', muzzle: '#f1e3c4', line: '#6c3e10' },
}

/** The black joker's dog, in black ink alone. */
const COAT_INK: Coat = { fur: PAPER, ear: PAPER, muzzle: PAPER, line: INK_BLACK }

/**
 * A golden retriever's head, face on, `k` times its court size (about 14 mm across the ears) and
 * centred at (x, y) between its eyes: a broad crown of golden fur, long feathered ears falling
 * beside the cheeks, a paler muzzle, a dark nose and eyes, and a friendly mouth, its tongue out if
 * `grin`. Flat colours and line, as printed.
 */
function retriever(g: G, x: number, y: number, k: number, coat: Coat, grin: boolean) {
  g.save()
  g.translate(x, y)
  g.scale(k, k)
  g.lineJoin = 'round'
  g.lineCap = 'round'
  const outline = (w = 0.26) => {
    g.lineWidth = w
    g.strokeStyle = INK_BLACK
    g.stroke()
  }
  const fur = (w = 0.16) => {
    g.lineWidth = w
    g.strokeStyle = coat.line
    g.stroke()
  }
  // The head: a broad dome, full cheeks, and a ruff of fur under the jaw.
  g.beginPath()
  g.moveTo(0, -5.6)
  g.bezierCurveTo(3.3, -5.6, 4.9, -3.9, 4.9, -1.1)
  g.bezierCurveTo(4.9, 1.6, 4.6, 3.4, 3.7, 4.7)
  g.quadraticCurveTo(3.6, 5.7, 2.6, 5.8)
  g.quadraticCurveTo(2.2, 6.7, 1.1, 6.5)
  g.quadraticCurveTo(0, 7.2, -1.1, 6.5)
  g.quadraticCurveTo(-2.2, 6.7, -2.6, 5.8)
  g.quadraticCurveTo(-3.6, 5.7, -3.7, 4.7)
  g.bezierCurveTo(-4.6, 3.4, -4.9, 1.6, -4.9, -1.1)
  g.bezierCurveTo(-4.9, -3.9, -3.3, -5.6, 0, -5.6)
  g.closePath()
  g.fillStyle = coat.fur
  g.fill()
  outline()
  // The furrow up the brow, and the fur's lie over the crown of the head.
  g.beginPath()
  g.moveTo(0, -2.2)
  g.lineTo(0, -3.6)
  g.moveTo(-1.2, -4.6)
  g.quadraticCurveTo(-0.6, -4.1, -0.5, -3.3)
  g.moveTo(1.2, -4.6)
  g.quadraticCurveTo(0.6, -4.1, 0.5, -3.3)
  fur(0.14)
  // The muzzle: narrow between the eyes, broad and round over the mouth.
  g.beginPath()
  g.moveTo(-0.85, -1.9)
  g.quadraticCurveTo(-1.1, 0.1, -2.3, 1.0)
  g.bezierCurveTo(-3.7, 1.9, -3.7, 4.7, -1.8, 5.4)
  g.quadraticCurveTo(0, 6.1, 1.8, 5.4)
  g.bezierCurveTo(3.7, 4.7, 3.7, 1.9, 2.3, 1.0)
  g.quadraticCurveTo(1.1, 0.1, 0.85, -1.9)
  g.closePath()
  g.fillStyle = coat.muzzle
  g.fill()
  fur(0.2)
  // Whisker spots.
  g.fillStyle = coat.line
  for (const s of [-1, 1]) {
    for (const [px, py] of [[1.5, 3.3], [2.2, 3.0], [1.9, 3.8]]) {
      g.beginPath()
      g.arc(s * px, py, 0.13, 0, Math.PI * 2)
      g.fill()
    }
  }
  // The mouth, and the tongue.
  if (grin) {
    g.beginPath()
    g.moveTo(-0.95, 4.0)
    g.bezierCurveTo(-1.05, 5.9, 1.05, 5.9, 0.95, 4.0)
    g.closePath()
    g.fillStyle = coat === COAT_INK ? PAPER : '#e2707c'
    g.fill()
    outline(0.18)
    g.beginPath()
    g.moveTo(0, 4.3)
    g.lineTo(0, 5.0)
    outline(0.12)
  }
  g.beginPath()
  g.moveTo(0, 2.9)
  g.lineTo(0, 3.7)
  g.moveTo(-2.1, 3.5)
  g.quadraticCurveTo(-1.0, 4.6, 0, 3.7)
  g.quadraticCurveTo(1.0, 4.6, 2.1, 3.5)
  outline(0.22)
  // The nose: broad, dark, rounded below.
  g.beginPath()
  g.moveTo(-1.45, 1.15)
  g.quadraticCurveTo(0, 0.6, 1.45, 1.15)
  g.quadraticCurveTo(1.75, 1.6, 1.2, 2.3)
  g.quadraticCurveTo(0.5, 3.0, 0, 3.0)
  g.quadraticCurveTo(-0.5, 3.0, -1.2, 2.3)
  g.quadraticCurveTo(-1.75, 1.6, -1.45, 1.15)
  g.closePath()
  g.fillStyle = '#211510'
  g.fill()
  outline(0.18)
  // Eyes, dark brown and set a little aslant, and the brows' tufts.
  for (const s of [-1, 1]) {
    g.beginPath()
    g.ellipse(s * 2.05, -0.95, 0.8, 0.66, s * 0.18, 0, Math.PI * 2)
    g.fillStyle = coat === COAT_INK ? INK_BLACK : '#3a2010'
    g.fill()
    outline(0.18)
    g.beginPath()
    g.arc(s * 2.05, -0.95, 0.42, 0, Math.PI * 2)
    g.fillStyle = INK_BLACK
    g.fill()
    g.beginPath()
    g.moveTo(s * 1.2, -2.15)
    g.quadraticCurveTo(s * 2.0, -2.75, s * 2.9, -2.25)
    fur(0.2)
  }
  // The ears: soft, folding over at the top of the head and hanging close beside the cheeks to the
  // jaw, their ends feathered.
  for (const s of [-1, 1]) {
    g.save()
    g.scale(s, 1)
    g.beginPath()
    g.moveTo(-2.4, -5.1)
    g.quadraticCurveTo(-5.2, -5.6, -6.0, -3.4)
    g.bezierCurveTo(-6.9, -1.4, -6.9, 1.4, -6.3, 3.0)
    g.quadraticCurveTo(-6.5, 3.9, -5.8, 4.1)
    g.quadraticCurveTo(-5.4, 4.9, -4.6, 4.4)
    g.quadraticCurveTo(-4.0, 4.3, -4.1, 3.4)
    g.bezierCurveTo(-3.8, 1.8, -4.0, -0.2, -4.4, -1.4)
    g.quadraticCurveTo(-4.4, -3.4, -2.4, -5.1)
    g.closePath()
    g.fillStyle = coat.ear
    g.fill()
    outline(0.24)
    // The fur's waves down the ear.
    g.beginPath()
    g.moveTo(-5.0, -3.2)
    g.bezierCurveTo(-5.9, -1.2, -5.9, 1.4, -5.4, 3.4)
    g.moveTo(-4.6, -1.0)
    g.bezierCurveTo(-4.9, 0.6, -4.8, 2.2, -4.6, 3.6)
    fur()
    g.restore()
  }
  g.restore()
}

/**
 * A court figure's upper half, in the frame (x0, y0)–(x1, ym): drawn again turned round for the
 * lower half, as on a real card. Each is a golden retriever in the court's dress. King: crown, ermine
 * and sword; queen: crown, veil and a flower; jack: a feathered cap and a halberd.
 */
function courtHalf(g: G, rank: Rank, suit: Suit, x0: number, y0: number, x1: number, ym: number) {
  const ink = isRed(suit) ? INK_RED : INK_BLACK
  const cx = (x0 + x1) / 2
  const line = (w = 0.28) => {
    g.lineWidth = w
    g.strokeStyle = INK_BLACK
    g.stroke()
  }
  const shape = (pts: [number, number][], fill: string, w = 0.28) => {
    g.beginPath()
    pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)))
    g.closePath()
    g.fillStyle = fill
    g.fill()
    line(w)
  }
  const headY = y0 + 12.4
  // Robe: shoulders out to the frame, in bands of the court's colours.
  const robeTop = headY + 7.4
  shape([[x0, ym], [x0, robeTop + 5], [cx - 8, robeTop], [cx + 8, robeTop], [x1, robeTop + 5], [x1, ym]], rank === 12 ? BLUE : INK_RED)
  // A yellow panel down the middle, with a pattern of the court's colours.
  shape([[cx - 5.5, robeTop + 1], [cx + 5.5, robeTop + 1], [cx + 7.5, ym], [cx - 7.5, ym]], GOLD)
  g.fillStyle = rank === 12 ? INK_RED : BLUE
  for (let y = robeTop + 3.5; y < ym - 1; y += 3.4) {
    g.beginPath()
    g.moveTo(cx, y - 1.2)
    g.lineTo(cx + 1.6, y)
    g.lineTo(cx, y + 1.2)
    g.lineTo(cx - 1.6, y)
    g.closePath()
    g.fill()
    line(0.18)
  }
  // Sleeve trim and a band of black and white at the shoulders.
  shape([[x0, robeTop + 9], [cx - 7.3, robeTop + 4], [cx - 6.6, robeTop + 6.5], [x0, robeTop + 12]], rank === 13 ? BLUE : GOLD, 0.22)
  shape([[x1, robeTop + 9], [cx + 7.3, robeTop + 4], [cx + 6.6, robeTop + 6.5], [x1, robeTop + 12]], rank === 13 ? BLUE : GOLD, 0.22)
  // The queen's veil, falling behind the head to the shoulders.
  if (rank === 12) shape([[cx - 5, headY - 4.6], [cx - 8.8, headY + 4], [cx - 7.2, robeTop + 2.5], [cx + 7.2, robeTop + 2.5], [cx + 8.8, headY + 4], [cx + 5, headY - 4.6]], INK_RED, 0.22)
  // The ruff of fur at the throat, down into the collar.
  const coat = COATS[rank as 11 | 12 | 13]
  g.beginPath()
  g.moveTo(cx - 4, headY + 3)
  g.quadraticCurveTo(cx - 5.2, headY + 6, cx - 5.4, robeTop + 1.6)
  g.lineTo(cx + 5.4, robeTop + 1.6)
  g.quadraticCurveTo(cx + 5.2, headY + 6, cx + 4, headY + 3)
  g.closePath()
  g.fillStyle = coat.fur
  g.fill()
  line(0.22)
  // Collar: the king's of ermine, its black tails on white.
  g.beginPath()
  g.ellipse(cx, robeTop + 0.6, 6.4, 2.4, 0, 0, Math.PI)
  g.fillStyle = rank === 11 ? INK_RED : '#f7f4ea'
  g.fill()
  line(0.24)
  if (rank === 13) {
    g.fillStyle = INK_BLACK
    for (const [dx, dy] of [[-4.2, 1.2], [-1.4, 2.0], [1.4, 2.0], [4.2, 1.2]]) {
      g.beginPath()
      g.moveTo(cx + dx, robeTop + dy - 0.5)
      g.lineTo(cx + dx + 0.35, robeTop + dy + 0.55)
      g.lineTo(cx + dx - 0.35, robeTop + dy + 0.55)
      g.closePath()
      g.fill()
    }
  }
  // The head: a golden retriever's, the jack's grinning.
  retriever(g, cx, headY, 1, coat, rank === 11)
  // Headwear.
  if (rank === 11) {
    // A cap with a band and a feather.
    shape([[cx - 5, headY - 4], [cx - 4.4, headY - 8.4], [cx + 4.8, headY - 9], [cx + 5.4, headY - 4]], INK_RED, 0.26)
    shape([[cx - 5.4, headY - 4.4], [cx + 5.8, headY - 4.4], [cx + 5.8, headY - 3.2], [cx - 5.4, headY - 3.2]], GOLD, 0.2)
    g.beginPath()
    g.moveTo(cx + 3.5, headY - 8.6)
    g.quadraticCurveTo(cx + 9, headY - 11.8, cx + 11.5, headY - 7.3)
    g.quadraticCurveTo(cx + 8, headY - 9.4, cx + 4.6, headY - 7.2)
    g.closePath()
    g.fillStyle = BLUE
    g.fill()
    line(0.2)
  } else {
    const h = rank === 13 ? 6.6 : 5.2
    const base = headY - 4.4
    const pts: [number, number][] = [[cx - 4.8, base]]
    const n = rank === 13 ? 5 : 4
    for (let i = 0; i <= n; i++) {
      const x = cx - 4.8 + (9.6 * i) / n
      pts.push([x, base - h], [x + (i < n ? 4.8 / n : 0), base - h * 0.45])
    }
    pts.pop()
    pts.push([cx + 4.8, base])
    shape(pts, GOLD, 0.24)
    shape([[cx - 4.8, base], [cx + 4.8, base], [cx + 4.8, base + 1.3], [cx - 4.8, base + 1.3]], INK_RED, 0.18)
    g.fillStyle = BLUE
    for (let i = 0; i < 3; i++) {
      g.beginPath()
      g.arc(cx - 2.8 + i * 2.8, base - h * 0.35, 0.55, 0, Math.PI * 2)
      g.fill()
    }
  }
  // What each holds.
  if (rank === 13) {
    // A sword raised behind the head.
    g.save()
    g.translate(x0 + 5, ym - 3)
    g.rotate(-0.32)
    shape([[-0.7, 0], [-0.7, -24], [0, -26], [0.7, -24], [0.7, 0]], '#cfd6e0', 0.2)
    shape([[-2.6, 0], [2.6, 0], [2.6, 1], [-2.6, 1]], GOLD, 0.2)
    g.restore()
  } else if (rank === 12) {
    // A flower held up.
    const fx = x1 - 7.5
    const fy = robeTop - 2
    g.beginPath()
    g.moveTo(fx, fy)
    g.lineTo(fx - 1.5, ym - 3)
    g.strokeStyle = '#2f6b2f'
    g.lineWidth = 0.5
    g.stroke()
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2
      g.beginPath()
      g.ellipse(fx + Math.cos(a) * 1.3, fy + Math.sin(a) * 1.3, 1.2, 0.8, a, 0, Math.PI * 2)
      g.fillStyle = INK_RED
      g.fill()
      line(0.14)
    }
    g.beginPath()
    g.arc(fx, fy, 0.8, 0, Math.PI * 2)
    g.fillStyle = GOLD
    g.fill()
  } else {
    // A halberd.
    g.save()
    g.translate(x1 - 5.5, ym - 2)
    g.rotate(0.18)
    shape([[-0.45, 0], [-0.45, -25], [0.45, -25], [0.45, 0]], '#8a5a2b', 0.18)
    shape([[0.45, -24.5], [3.8, -23], [3.8, -19.5], [0.45, -21]], '#cfd6e0', 0.2)
    shape([[-0.45, -25], [0, -28], [0.45, -25]], '#cfd6e0', 0.2)
    g.restore()
  }
  // The suit beside the head, as on a real court card.
  g.fillStyle = ink
  fillPip(g, suit, x0 + 3.6, y0 + 4.2, 4.6)
}

/**
 * The ace of spades, in the old American manner: a great spade with a white line inside its edge and
 * a fountain of white scrolls up its middle, in an oval wreath of scrolls between two fine rules.
 */
function aceOfSpades(g: G) {
  const cx = CARD_W / 2
  const cy = CARD_H / 2
  g.lineCap = 'round'
  g.strokeStyle = INK_BLACK
  g.lineWidth = 0.3
  for (const [rx, ry] of [[18.6, 22.2], [22.6, 26.2]]) {
    g.beginPath()
    g.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2)
    g.stroke()
  }
  g.lineWidth = 0.2
  const n = 52
  for (let k = 0; k < n; k++) {
    const a = (k / n) * Math.PI * 2
    scroll(g, cx + Math.cos(a) * 20.6, cy + Math.sin(a) * 24.2, a + (k % 2 ? 0.9 : -0.9), 3.4, k % 2 ? 1 : -1)
  }
  g.fillStyle = INK_BLACK
  fillPip(g, 's', cx, cy, 31)
  g.save()
  pip(g, 's', cx, cy, 31)
  g.clip()
  g.strokeStyle = PAPER
  g.lineWidth = 0.4
  pip(g, 's', cx, cy - 0.4, 27.5)
  g.stroke()
  g.lineWidth = 0.32
  for (const hand of [1, -1]) {
    for (let k = 0; k < 4; k++) {
      const y = cy + 7 - k * 4.6
      const s = 8.5 - k * 1.3
      scroll(g, cx, y, -Math.PI / 2 + hand * 1.05, s, -hand)
    }
  }
  g.beginPath()
  g.moveTo(cx, cy + 9)
  g.lineTo(cx, cy - 10)
  g.stroke()
  g.fillStyle = PAPER
  fillPip(g, 's', cx, cy - 12, 3.2)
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
  if (r >= 14) jester(g, r === 15)
  else if (r === 1) {
    // The ace of spades is the deck's own, large and ornate; the other aces a plain large pip.
    if (card.suit === 's') aceOfSpades(g)
    else fillPip(g, card.suit, CARD_W / 2, CARD_H / 2, 20)
  } else if (r <= 10) {
    // A 9 and a 10 a little smaller, to fit their two middle pips.
    const size = r >= 9 ? 12 : 13
    for (const [x, y] of pipLayout(r)) fillPip(g, card.suit, x, y, size, y > CARD_H / 2 + 0.5)
  } else {
    // The court: framed, its upper half and the same turned round.
    // Clear of the jumbo index.
    const x0 = 15.6
    const x1 = CARD_W - 15.6
    const y0 = 8
    const y1 = CARD_H - 8
    const ym = CARD_H / 2
    g.save()
    g.beginPath()
    g.rect(x0, y0, x1 - x0, y1 - y0)
    g.clip()
    g.fillStyle = '#fffdf6'
    g.fillRect(x0, y0, x1 - x0, y1 - y0)
    courtHalf(g, r, card.suit, x0, y0, x1, ym)
    g.translate(CARD_W, CARD_H)
    g.rotate(Math.PI)
    courtHalf(g, r, card.suit, x0, y0, x1, ym)
    g.restore()
    g.strokeStyle = INK_BLACK
    g.lineWidth = 0.35
    g.strokeRect(x0, y0, x1 - x0, y1 - y0)
    g.strokeStyle = BLUE
    g.lineWidth = 0.6
    g.strokeRect(x0 - 0.7, y0 - 0.7, x1 - x0 + 1.4, y1 - y0 + 1.4)
    g.beginPath()
    g.moveTo(x0, ym)
    g.lineTo(x1, ym)
    g.strokeStyle = 'rgba(22,22,26,0.5)'
    g.lineWidth = 0.2
    g.stroke()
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

/** House colours: white 1, red 5, green 25, black 100, purple 500, gold 1000. */
export const CHIP_LOOK: Record<Chip, ChipLook> = {
  1: { clay: '#e9e5d8', spot: '#2a58a6', ink: '#1f3f88', label: '1' },
  5: { clay: '#b11d2a', spot: '#f1eee4', ink: '#a61b27', label: '5' },
  25: { clay: '#127041', spot: '#f1eee4', ink: '#0f5f37', label: '25' },
  100: { clay: '#19191c', spot: '#f1eee4', ink: '#151517', label: '100' },
  500: { clay: '#5b2b84', spot: '#f3c74f', ink: '#4d2272', label: '500' },
  1000: { clay: '#e0a520', spot: '#19191c', ink: '#7a5200', label: '1000' },
}

/** Edge spots round a chip. */
const SPOTS = 6
/** How wide each is, as a fraction of the way round. */
const SPOT_W = 0.045

/**
 * A chip's face, to fit a square canvas of `size` px: clay of the house colour with six edge spots,
 * a ring of moulded marks, and a printed paper inlay in the middle with the value. `rough` paints
 * its roughness instead (the clay matt, the inlay's coating smoother).
 */
export function paintChipFace(g: G, chip: Chip, size: number, mode: 'color' | 'rough' | 'height' = 'color') {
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
  g.fillText('MAXIMUM  $1,000', 50, 58)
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
