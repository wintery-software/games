// The pictures in the middle of the cards, all made of chips, one a tier: a few chips, a chest of them, a castle built
// of them. Flat prints, drawn in millimetres about (0, 0); no light or shade in them.

import { CHIP_LOOK, rounded } from '../art'
import type { Chip } from '../chips'

type G = CanvasRenderingContext2D
/** What a card's picture is drawn with: a chip's colour and spots, the line round it, and its round picture. */
export interface Ink { chip: Chip; line: string; top: HTMLCanvasElement }
const GOLD = '#e0a520'
const DARK = '#16161a'
/** How much a circle lying on the table is flattened, seen from a little above. */
const FLAT = 0.36
const line = (q: G, c: string, w = 0.5) => { q.strokeStyle = c; q.lineWidth = w; q.lineJoin = 'round'; q.stroke() }

/** A chip lying flat, seen from a little above: its top's middle at (x, y), `r` across half, `t` thick. */
function lying(q: G, { chip, line: l, top }: Ink, x: number, y: number, r: number, t: number, turn = 0) {
  const look = CHIP_LOOK[chip], e = (a: number, dy = 0): [number, number] => [x + Math.cos(a) * r, y + Math.sin(a) * r * FLAT + dy]
  const side = (a: number, b: number) => { q.beginPath(); q.ellipse(x, y, r, r * FLAT, 0, a, b); q.lineTo(...e(b, t)); q.ellipse(x, y + t, r, r * FLAT, 0, b, a, true); q.closePath() }
  side(0, Math.PI); q.fillStyle = look.clay; q.fill()
  turn %= Math.PI / 3
  for (let i = -1; i < 5; i++) {
    const a = turn + (i * Math.PI) / 3, lo = Math.max(0, a - 0.17), hi = Math.min(Math.PI, a + 0.17)
    if (lo < hi) { side(lo, hi); q.fillStyle = look.spot; q.fill() }
  }
  side(0, Math.PI); line(q, l)
  q.save(); q.translate(x, y); q.scale(1, FLAT); q.rotate(turn); q.drawImage(top, -r, -r, 2 * r, 2 * r); q.restore()
  q.beginPath(); q.ellipse(x, y, r, r * FLAT, 0, 0, 7); line(q, l)
}
/** `n` of them, one on another, from the foot up; answers where the top of the last is. */
function pile(q: G, k: Ink, x: number, foot: number, n: number, r: number, t: number, slip = 0) {
  for (let j = 0; j < n; j++) lying(q, k, x + slip * Math.sin(j * 2.3 + x), foot - r * FLAT - t * (j + 1), r, t, j * 1.9 + x)
  return foot - r * FLAT - t * n
}
/** A chip standing on its edge, its face to us. */
function standing(q: G, { top, line: l }: Ink, x: number, y: number, r: number, turn = 0) {
  q.save(); q.translate(x, y); q.rotate(turn); q.drawImage(top, -r, -r, 2 * r, 2 * r); q.restore()
  q.beginPath(); q.arc(x, y, r, 0, 7); line(q, l)
}
const shape = (q: G, p: [number, number][], fill: string, l: string, w = 0.5) => { q.beginPath(); p.forEach((a) => q.lineTo(...a)); q.closePath(); q.fillStyle = fill; q.fill(); line(q, l, w) }

/** What a merchant begins with, a few chips in a pile and one against it. */
function few(q: G, k: Ink, x: number, y: number) {
  pile(q, k, x - 4, y + 19, 5, 16, 4.6, 1.4)
  standing(q, k, x + 13.5, y + 9, 10.5, 0.4)
}
/** A chest of them, full to the brim. */
function chest(q: G, k: Ink, x: number, y: number) {
  const look = CHIP_LOOK[k.chip], l = k.line
  // The lid, thrown back.
  q.beginPath(); q.moveTo(x - 20, y - 2); q.lineTo(x - 22, y - 11); q.quadraticCurveTo(x, y - 31, x + 22, y - 11); q.lineTo(x + 20, y - 2); q.closePath()
  q.fillStyle = look.clay; q.fill(); line(q, GOLD, 2.2)
  for (const [a, b, r, t] of [[-10, -4, 8.5, 0.2], [10, -5, 8.5, 0.7], [0, -10, 9, 1.1], [-15, 1, 7, 0.5], [15, 1, 7, 0.1], [-5, 2, 8, 0.9], [6, 2, 8, 0.3]]) standing(q, k, x + a, y + b, r, t)
  // The chest, bound in gold.
  shape(q, [[x - 23, y + 3], [x + 23, y + 3], [x + 20, y + 21], [x - 20, y + 21]], look.clay, l, 0.6)
  for (const s of [-1, 1]) shape(q, [[x + s * 15.5, y + 3], [x + s * 11.5, y + 3], [x + s * 10.5, y + 21], [x + s * 14, y + 21]], GOLD, DARK, 0.35)
  q.fillStyle = GOLD; rounded(q, x - 24, y + 1, 48, 4.4, 1.2); q.fill(); line(q, DARK, 0.35)
  q.fillStyle = GOLD; rounded(q, x - 4.6, y + 3, 9.2, 10, 1.6); q.fill(); line(q, DARK, 0.35)
  q.fillStyle = DARK; q.beginPath(); q.arc(x, y + 7, 1.5, 0, 7); q.fill(); q.fillRect(x - 0.6, y + 7, 1.2, 3.6)
}
/** A castle, its towers chips and its roofs gold. */
function castle(q: G, k: Ink, x: number, y: number) {
  const roof = (a: number, top: number, r: number, h: number) => {
    q.beginPath(); q.moveTo(a, top - h); q.lineTo(a, top - h - 6); line(q, DARK, 0.7)
    shape(q, [[a, top - h - 6.4], [a + 6.4, top - h - 4.2], [a, top - h - 2]], CHIP_LOOK[k.chip].clay, k.line, 0.45)
    q.beginPath(); q.moveTo(a, top - h); q.lineTo(a + r, top); q.ellipse(a, top, r, r * FLAT, 0, 0, Math.PI); q.closePath(); q.fillStyle = GOLD; q.fill(); line(q, DARK, 0.45)
  }
  q.save(); q.translate(x, y); q.scale(0.93, 0.93); q.translate(-x, -y)
  lying(q, k, x, y + 14, 25, 4, 0.3)
  roof(x, pile(q, k, x, y + 14, 8, 9.5, 3.6), 10.8, 13)
  for (const s of [-1, 1]) roof(x + s * 15.5, pile(q, k, x + s * 15.5, y + 18, 6, 7.4, 3.3), 8.6, 10)
  // The gate.
  q.beginPath(); q.moveTo(x - 4, y + 14.4); q.lineTo(x - 4, y + 7); q.arc(x, y + 7, 4, Math.PI, 0); q.lineTo(x + 4, y + 14.4); q.closePath(); q.fillStyle = DARK; q.fill(); line(q, GOLD, 1.1)
  q.restore()
}
/** Each tier's picture. */
export const MOTIFS = [few, chest, castle]
