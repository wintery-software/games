// The skill cards' faces, printed as the playing cards' are (src/cards/art.ts): the same stock, in millimetres.
// A dark card with a picture over its upper half, in the city's night colours: a spell's cyan, a minion's orange, a
// secret's magenta. Its cost is on the picture's top left corner, a minion's health on its top right; a card held
// in a fan shows only its left edge, so its name is written down that edge too, under the cost. Under the picture,
// all on the card's middle: its rarity and kind, its name, and what it does.
//
// The pictures are flat drawings, each by its own painter (PICTURES): the people in them are plain bean figures.

import { CARD_H, CARD_R, CARD_W, letters, rounded } from '../art'
import { FavouriteIcon, FlashIcon } from '@hugeicons/core-free-icons'
import { seeded } from '@/shared/random'
import { KEYWORDS, SKILL_KEYS, TERMS, SKILL_KIND_NAME, SKILLS, type Rarity, type SkillInfo, type SkillKey, type SkillKind } from './skills'

type G = CanvasRenderingContext2D

/** Each kind's ink: a spell's cyan, a minion's orange, a secret's magenta. */
export const SKILL_INK: Record<SkillKind, string> = { spell: '#22d3ee', minion: '#fb923c', secret: '#e879f9' }
/** The sky behind each kind's picture, from its top to the street. */
const SKY: Record<SkillKind, [string, string]> = { spell: ['#07122b', '#0e4a63'], minion: ['#170f2e', '#6b2f3a'], secret: ['#150a2e', '#56207a'] }
const STOCK = '#0b1020'
const WHITE = '#f8fafc'
const INK = '#0b1020'
const YELLOW = '#fde047'
const FONT = '"Noto Sans SC", "PingFang SC", "Microsoft YaHei", sans-serif'
/** Energy's colour, on a card's cost and on the page. */
export const ENERGY_INK = '#fde047'
/** A minion's health. */
export const HEALTH_INK = '#f43f5e'
/** Each rarity's ink, the card's frame and its marks: white, blue, purple, orange. */
export const RARITY_INK: Record<Rarity, string> = { common: '#e2e8f0', rare: '#60a5fa', epic: '#c084fc', legendary: '#fb923c' }

/** The picture's box on the card (mm): its corners rounded, its foot an arch that rises this far at its middle. */
const PICTURE = { x: 4, y: 4, w: 55, h: 48, r: 3, rise: 7.5 }
/** Each picture is drawn in a scene this size (its own units), scaled to the box's height, centred across it; the street's pavement GROUND down it. */
export const SCENE = { w: 43, h: 39 }
const GROUND = 33
/** The cost's and the health's discs, centred this far in from the card's corner (mm), and their size. */
export const BADGE_IN = 8.4
const BADGE_R = 6.2

/** A piece of a card's text that does not break: a character, or a term or keyword printed in bold. */
type Piece = { text: string; style: 'plain' | 'term' | 'keyword' }

/** The card text's size, and the most room it may take below the name: three lines at its size. */
const TEXT_PX = 4.1
const TEXT_LEADING = 1.34
const TEXT_ROOM = 3 * TEXT_PX * TEXT_LEADING
/** The size the text is set at now: smaller for a text too long for three lines (see paintFace). */
let textPx = TEXT_PX
const textFont = (style: Piece['style']) => `${style === 'plain' ? 500 : 800} ${textPx}px ${FONT}`

/** A card's text in pieces: the keyword it opens with (遗言), the terms (TERMS), and every other character alone. */
function pieces(text: string): Piece[] {
  const out: Piece[] = []
  const keyword = KEYWORDS.find((k) => text.startsWith(`${k} `))
  if (keyword) {
    out.push({ text: keyword, style: 'keyword' }, { text: '\u3000', style: 'plain' })
    text = text.slice(keyword.length + 1)
  }
  for (let i = 0; i < text.length; ) {
    const term = TERMS.find((t) => text.startsWith(t, i))
    out.push(term ? { text: term, style: 'term' } : { text: text[i], style: 'plain' })
    i += term ? term.length : 1
  }
  return out
}

function widthOf(g: G, line: Piece[]) {
  let w = 0
  for (const p of line) {
    g.font = textFont(p.style)
    w += g.measureText(p.text).width
  }
  return w
}

/** Pieces broken into lines no wider than `maxW`, no line starting with a stop or a space. */
function broken(g: G, text: Piece[], maxW: number) {
  const lines: Piece[][] = []
  let line: Piece[] = []
  for (const p of text) {
    if (line.length && widthOf(g, [...line, p]) > maxW && !'，。：；、'.includes(p.text)) {
      lines.push(line)
      line = p.text.trim() ? [p] : []
    } else line.push(p)
  }
  if (line.length) lines.push(line)
  return lines
}

/** The same in as few lines, as even as they can be: no word or two left alone on the last. */
function wrap(g: G, text: Piece[], maxW: number) {
  let lines = broken(g, text, maxW)
  for (let w = maxW * 0.96; w > maxW * 0.5; w -= maxW * 0.04) {
    const tighter = broken(g, text, w)
    if (tighter.length > lines.length) break
    lines = tighter
  }
  return lines
}

// The pictures' parts.

function disc(g: G, x: number, y: number, r: number, fill: string) {
  g.beginPath()
  g.arc(x, y, r, 0, Math.PI * 2)
  g.fillStyle = fill
  g.fill()
}

function box(g: G, x: number, y: number, w: number, h: number, r: number, fill: string) {
  rounded(g, x, y, w, h, Math.min(r, w / 2, h / 2))
  g.fillStyle = fill
  g.fill()
}

/** A line through these points, round at its ends and corners. */
function line(g: G, points: number[], width: number, colour: string) {
  g.beginPath()
  g.moveTo(points[0], points[1])
  for (let i = 2; i < points.length; i += 2) g.lineTo(points[i], points[i + 1])
  g.strokeStyle = colour
  g.lineWidth = width
  g.lineCap = 'round'
  g.lineJoin = 'round'
  g.stroke()
}

/** An arc of a circle, round at its ends. */
function arc(g: G, x: number, y: number, r: number, from: number, to: number, width: number, colour: string) {
  g.beginPath()
  g.arc(x, y, r, from, to)
  g.strokeStyle = colour
  g.lineWidth = width
  g.lineCap = 'round'
  g.stroke()
}

function shape(g: G, points: number[], fill: string | CanvasGradient) {
  g.beginPath()
  g.moveTo(points[0], points[1])
  for (let i = 2; i < points.length; i += 2) g.lineTo(points[i], points[i + 1])
  g.closePath()
  g.fillStyle = fill
  g.fill()
}

function word(g: G, text: string, x: number, y: number, size: number, colour: string, weight = 700) {
  g.font = `${weight} ${size}px Inter, ${FONT}`
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.fillStyle = colour
  g.fillText(text, x, y)
}

/** Drawn turned by `deg` round (x, y). */
function turned(g: G, x: number, y: number, deg: number, draw: () => void) {
  g.save()
  g.translate(x, y)
  g.rotate((deg * Math.PI) / 180)
  g.translate(-x, -y)
  draw()
  g.restore()
}

type Eyes = 'open' | 'wide' | 'shut' | 'shades' | 'cross'
type Bean = { eyes?: Eyes; /** Each arm's angle, in degrees down from straight out (none: at its side). */ left?: number; right?: number; arms?: boolean; legs?: boolean; look?: number }

/**
 * A person standing on (x, foot), drawn to grown-up proportions: a small head, a body, long arms and legs, one
 * colour, the far side a shade darker. `h` sets the size (the person stands 1.4 h tall; without legs, sitting
 * behind something, only the body above the hips shows). Its hands' places are given back, to put things in.
 */
function bean(g: G, x: number, foot: number, h: number, colour: string, o: Bean = {}) {
  const H = h * 1.4
  const hasLegs = o.legs !== false
  const top = hasLegs ? foot - H : foot - H * 0.54
  const head = { x: x + (o.look ?? 0) * H * 0.012, y: top + H * 0.09, r: H * 0.085 }
  const shoulder = top + H * 0.22
  const hip = top + H * 0.54
  const limb = H * 0.085
  const hand = (side: 1 | -1, deg: number | undefined) => {
    const a = ((deg ?? 75) * Math.PI) / 180
    const from = { x: x + side * H * 0.13, y: shoulder + limb * 0.5 }
    return { from, to: { x: from.x + side * Math.cos(a) * H * 0.32, y: from.y + Math.sin(a) * H * 0.32 } }
  }
  const l = hand(-1, o.left)
  const r = hand(1, o.right)
  if (hasLegs) {
    line(g, [x - H * 0.065, hip - limb, x - H * 0.075, foot - limb * 0.45], limb * 1.25, colour)
    line(g, [x + H * 0.065, hip - limb, x + H * 0.075, foot - limb * 0.45], limb * 1.25, colour)
  }
  if (o.arms !== false) {
    line(g, [l.from.x, l.from.y, l.to.x, l.to.y], limb, colour)
    line(g, [r.from.x, r.from.y, r.to.x, r.to.y], limb, colour)
  }
  const body = new Path2D()
  body.moveTo(x - H * 0.17, shoulder + H * 0.03)
  body.quadraticCurveTo(x - H * 0.17, shoulder - H * 0.035, x - H * 0.1, shoulder - H * 0.035)
  body.lineTo(x + H * 0.1, shoulder - H * 0.035)
  body.quadraticCurveTo(x + H * 0.17, shoulder - H * 0.035, x + H * 0.17, shoulder + H * 0.03)
  body.lineTo(x + H * 0.13, hip)
  body.quadraticCurveTo(x, hip + H * 0.03, x - H * 0.13, hip)
  body.closePath()
  g.fillStyle = colour
  g.fill(body)
  box(g, x - H * 0.04, head.y, H * 0.08, shoulder - head.y, 0, colour)
  disc(g, head.x, head.y, head.r, colour)
  // The far side, a shade darker: the body and the head are round.
  g.save()
  g.clip(body)
  g.fillStyle = 'rgba(11,16,32,0.2)'
  g.fillRect(x + H * 0.05, shoulder - H * 0.05, H * 0.2, hip - shoulder + H * 0.1)
  g.restore()
  g.save()
  g.beginPath()
  g.arc(head.x, head.y, head.r, 0, Math.PI * 2)
  g.clip()
  disc(g, head.x + head.r * 0.9, head.y, head.r, 'rgba(11,16,32,0.2)')
  g.restore()
  const ey = head.y - head.r * 0.05
  const ex = head.x + (o.look ?? 0) * head.r * 0.3
  const gap = head.r * 0.42
  const eyes = o.eyes ?? 'open'
  if (eyes === 'shades') box(g, ex - head.r * 0.85, ey - head.r * 0.22, head.r * 1.7, head.r * 0.44, head.r * 0.15, INK)
  else if (eyes === 'cross')
    for (const s of [-1, 1]) {
      const cx = ex + s * gap
      const k = head.r * 0.2
      line(g, [cx - k, ey - k, cx + k, ey + k], head.r * 0.12, INK)
      line(g, [cx - k, ey + k, cx + k, ey - k], head.r * 0.12, INK)
    }
  else if (eyes === 'wide')
    for (const s of [-1, 1]) {
      disc(g, ex + s * gap, ey, head.r * 0.26, WHITE)
      disc(g, ex + s * gap, ey, head.r * 0.12, INK)
    }
  else if (eyes === 'shut') for (const s of [-1, 1]) line(g, [ex + s * gap - head.r * 0.16, ey, ex + s * gap + head.r * 0.16, ey], head.r * 0.1, INK)
  else for (const s of [-1, 1]) disc(g, ex + s * gap, ey, head.r * 0.13, INK)
  return { left: l.to, right: r.to, top, w: H * 0.34, head }
}

/** A playing card, small, its corners round. */
function smallCard(g: G, x: number, y: number, w: number, fill = WHITE) {
  box(g, x - w / 2, y - w * 0.7, w, w * 1.4, w * 0.14, fill)
}

/** The street the picture stands in, from x0 across w: the night sky, the city's roofs with a few windows lit, the pavement. */
function street(g: G, kind: SkillKind, rnd: () => number, x0: number, width: number) {
  const [top, low] = SKY[kind]
  const sky = g.createLinearGradient(0, 0, 0, GROUND)
  sky.addColorStop(0, top)
  sky.addColorStop(1, low)
  g.fillStyle = sky
  g.fillRect(x0, 0, width, SCENE.h)
  for (let i = 0; i < 18; i++) disc(g, x0 + rnd() * width, rnd() * 14, 0.12 + rnd() * 0.14, 'rgba(248,250,252,0.5)')
  // The roofs: two rows, the far one fainter.
  for (const [alpha, base, tall] of [
    [0.3, 9, 13],
    [0.55, 5, 9],
  ] as const) {
    let x = x0 - 2
    while (x < x0 + width) {
      const w = 4 + rnd() * 5
      const h = base + rnd() * tall
      g.fillStyle = `rgba(5,8,20,${alpha})`
      g.fillRect(x, GROUND - h, w, h)
      for (let wy = GROUND - h + 1.4; wy < GROUND - 2; wy += 2.2)
        for (let wx = x + 0.9; wx < x + w - 1.2; wx += 1.7) if (rnd() < 0.22) box(g, wx, wy, 0.8, 1, 0.1, `${SKILL_INK[kind]}99`)
      x += w + 0.6
    }
  }
  g.fillStyle = '#080c1c'
  g.fillRect(x0, GROUND, width, SCENE.h - GROUND)
  g.fillStyle = `${SKILL_INK[kind]}55`
  g.fillRect(x0, GROUND, width, 0.35)
}

/** Lines of something moving fast, behind it. */
function speed(g: G, x: number, y: number, len: number, deg: number, colour: string) {
  turned(g, x, y, deg, () => {
    for (const [dy, k] of [
      [-2.2, 0.7],
      [0, 1],
      [2.2, 0.6],
    ])
      line(g, [x - len * k, y + dy, x, y + dy], 0.6, colour)
  })
}

/** A spark: short lines out of a point. */
function spark(g: G, x: number, y: number, r: number, colour: string, n = 8) {
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + 0.3
    line(g, [x + Math.cos(a) * r * 0.45, y + Math.sin(a) * r * 0.45, x + Math.cos(a) * r, y + Math.sin(a) * r], 0.55, colour)
  }
}

/** A round bomb, its fuse lit. */
function bomb(g: G, x: number, y: number, r: number) {
  disc(g, x, y, r, '#111827')
  arc(g, x, y, r * 0.68, 1.15 * Math.PI, 1.5 * Math.PI, r * 0.16, 'rgba(248,250,252,0.55)')
  box(g, x - r * 0.28, y - r * 1.22, r * 0.56, r * 0.4, r * 0.08, '#334155')
  g.beginPath()
  g.moveTo(x, y - r * 1.2)
  g.quadraticCurveTo(x + r * 0.2, y - r * 1.9, x + r * 0.8, y - r * 1.7)
  g.strokeStyle = '#d6d3d1'
  g.lineWidth = r * 0.14
  g.lineCap = 'round'
  g.stroke()
  spark(g, x + r * 0.85, y - r * 1.72, r * 0.6, YELLOW, 7)
  disc(g, x + r * 0.85, y - r * 1.72, r * 0.2, '#fb923c')
}

// The pictures: each in a scene SCENE.w by SCENE.h, the street's pavement GROUND down it.

const ICE = '#a5f3fc'
const ARCANE = '#a78bfa'
const SHADOW = '#312e81'
const FIRE = '#f97316'
const BLOOD = '#ef4444'
const STONE = '#64748b'
const STEEL = '#cbd5e1'

/** A soft glow of a colour round (x, y), fading out by r. */
function glow(g: G, x: number, y: number, r: number, colour: string, strength = 0.7) {
  const k = g.createRadialGradient(x, y, 0, x, y, r)
  k.addColorStop(0, `${colour}${Math.round(strength * 255).toString(16).padStart(2, '0')}`)
  k.addColorStop(1, `${colour}00`)
  g.fillStyle = k
  g.fillRect(x - r, y - r, r * 2, r * 2)
}

/** A bolt of lightning from (x0, y0) to (x1, y1), zigzagging `n` times. */
function bolt(g: G, x0: number, y0: number, x1: number, y1: number, n: number, width: number, colour: string, rnd = seeded(n * 7 + Math.round(x0))) {
  const points = [x0, y0]
  for (let i = 1; i < n; i++) {
    const t = i / n
    points.push(x0 + (x1 - x0) * t + (rnd() - 0.5) * 3.2, y0 + (y1 - y0) * t + (rnd() - 0.5) * 1.2)
  }
  points.push(x1, y1)
  line(g, points, width * 2.4, `${colour}44`)
  line(g, points, width, colour)
}

/** A ring of runes: a circle, a second inside it, marks between, flat on the ground (squashed) or upright. */
function runes(g: G, x: number, y: number, r: number, colour: string, flat = 1) {
  g.save()
  g.translate(x, y)
  g.scale(1, flat)
  arc(g, 0, 0, r, 0, Math.PI * 2, 0.5, colour)
  arc(g, 0, 0, r * 0.78, 0, Math.PI * 2, 0.3, colour)
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2
    const m = r * 0.89
    line(g, [Math.cos(a) * m - 0.4, Math.sin(a) * m, Math.cos(a) * m + 0.4, Math.sin(a) * m + (i % 2 ? 0.5 : -0.5)], 0.3, colour)
  }
  g.restore()
}

/** A ghostly wisp: a rounded head, a wavy tail down to `bottom`. */
function wisp(g: G, x: number, top: number, bottom: number, w: number, fill: string) {
  g.beginPath()
  g.moveTo(x - w / 2, top + w / 2)
  g.arc(x, top + w / 2, w / 2, Math.PI, 0)
  g.lineTo(x + w / 2, bottom)
  const n = 4
  for (let i = 0; i < n; i++) {
    const a = x + w / 2 - (w / n) * i
    g.quadraticCurveTo(a - w / n / 2, bottom - (i % 2 ? -1.4 : 1.4), a - w / n, bottom)
  }
  g.closePath()
  g.fillStyle = fill
  g.fill()
}

/** Glowing eyes, two, a gap apart. */
function eyes(g: G, x: number, y: number, gap: number, r: number, colour: string) {
  for (const s of [-1, 1]) {
    glow(g, x + s * gap, y, r * 3, colour, 0.6)
    disc(g, x + s * gap, y, r, colour)
  }
}

/** A flame, its foot at (x, y), h tall. */
function flame(g: G, x: number, y: number, h: number, outer = FIRE, inner = YELLOW) {
  for (const [k, colour] of [
    [1, outer],
    [0.6, inner],
  ] as const) {
    const w = h * 0.5 * k
    g.beginPath()
    g.moveTo(x, y - h * k)
    g.quadraticCurveTo(x + w * 1.1, y - h * k * 0.45, x + w * 0.6, y)
    g.lineTo(x - w * 0.6, y)
    g.quadraticCurveTo(x - w * 1.1, y - h * k * 0.45, x, y - h * k)
    g.fillStyle = colour
    g.fill()
  }
}


/** A shield: a heater's outline, w wide, its top at y. */
function shield(g: G, x: number, y: number, w: number, fill: string, mark: string) {
  g.beginPath()
  g.moveTo(x - w / 2, y)
  g.lineTo(x + w / 2, y)
  g.lineTo(x + w / 2, y + w * 0.55)
  g.quadraticCurveTo(x + w / 2, y + w * 1.05, x, y + w * 1.25)
  g.quadraticCurveTo(x - w / 2, y + w * 1.05, x - w / 2, y + w * 0.55)
  g.closePath()
  g.fillStyle = fill
  g.fill()
  g.strokeStyle = mark
  g.lineWidth = w * 0.07
  g.stroke()
  line(g, [x, y + w * 0.15, x, y + w * 1.05], w * 0.09, mark)
  line(g, [x - w * 0.32, y + w * 0.45, x + w * 0.32, y + w * 0.45], w * 0.09, mark)
}

/** A number written in blood: dark red, a drip or two running down from it. */
function blood(g: G, n: string, x: number, y: number, size: number) {
  glow(g, x, y, size * 0.9, BLOOD, 0.45)
  word(g, n, x, y, size, '#dc2626', 900)
  line(g, [x - size * 0.12, y + size * 0.3, x - size * 0.12, y + size * 0.75], size * 0.09, '#b91c1c')
  disc(g, x - size * 0.12, y + size * 0.78, size * 0.08, '#b91c1c')
}

/** A hand of bone reaching up out of the ground at x, h tall. */
function claw(g: G, x: number, h: number, lean: number) {
  const y = GROUND
  const top = y - h
  line(g, [x, y, x + lean * 0.5, top + h * 0.35], h * 0.1, '#d6d3d1')
  for (const [dx, k] of [
    [-0.18, 0.9],
    [-0.06, 1],
    [0.06, 0.95],
    [0.18, 0.75],
  ])
    line(g, [x + lean * 0.5 + dx * h * 0.5, top + h * 0.35, x + lean + dx * h, top + h * (1 - k) * 0.6, x + lean * 1.2 + dx * h * 1.1, top], h * 0.045, '#e7e5e4')
}

/** A skull, its middle at (x, y), r round. */
function skull(g: G, x: number, y: number, r: number) {
  disc(g, x, y, r, '#e7e5e4')
  box(g, x - r * 0.55, y + r * 0.5, r * 1.1, r * 0.7, r * 0.2, '#e7e5e4')
  for (const s of [-1, 1]) {
    disc(g, x + s * r * 0.38, y + r * 0.05, r * 0.26, INK)
    disc(g, x + s * r * 0.38, y + r * 0.05, r * 0.08, BLOOD)
  }
  shape(g, [x, y + r * 0.3, x - r * 0.12, y + r * 0.52, x + r * 0.12, y + r * 0.52], INK)
  for (let i = -2; i <= 2; i++) line(g, [x + i * r * 0.18, y + r * 0.82, x + i * r * 0.18, y + r * 1.1], r * 0.05, INK)
}

/** A dagger, point down, its point at (x, tip), `size` its scale. */
function dagger(g: G, x: number, hilt: number, tip: number, size: number) {
  shape(g, [x - size * 0.7, hilt + 1, x + size * 0.7, hilt + 1, x, tip], STEEL)
  line(g, [x, hilt + 1.4, x, tip - 1], 0.25, '#94a3b8')
  line(g, [x - size * 2, hilt + 1, x + size * 2, hilt + 1], size * 0.6, '#78350f')
  line(g, [x, hilt - 3, x, hilt + 1], size * 0.7, '#451a03')
  disc(g, x, hilt - 3.4, size * 0.55, '#ca8a04')
}

/** A candle on the ground, lit. */
function candle(g: G, x: number, foot: number, h: number) {
  box(g, x - h * 0.15, foot - h, h * 0.3, h, h * 0.05, '#e7e5e4')
  glow(g, x, foot - h - h * 0.25, h * 0.9, '#fbbf24', 0.6)
  flame(g, x, foot - h, h * 0.45)
}

/** The victim of a curse on numbers: the numbers over them in blood, bone hands coming up round them. */
function hexed(g: G, numbers: readonly string[], colour: string) {
  g.fillStyle = 'rgba(69,10,10,0.45)'
  g.fillRect(-4, 0, 52, GROUND)
  glow(g, 21.5, 24, 19, BLOOD, 0.45)
  runes(g, 21.5, GROUND - 0.5, 15, '#f87171', 0.3)
  bean(g, 21.5, GROUND, 15, colour, { eyes: 'wide', left: -60, right: -60 })
  claw(g, 9, 9, 2)
  claw(g, 34, 10, -2)
  claw(g, 15, 6, 1)
  claw(g, 28.5, 6.5, -1)
  numbers.forEach((n, i) => {
    const a = Math.PI + 0.35 + (i / (numbers.length - 1)) * (Math.PI - 0.7)
    blood(g, n, 21.5 + Math.cos(a) * 16, 16 + Math.sin(a) * 11, 5.4)
  })
}

/** A blackboard, its top left at (x, y). */
function board(g: G, x: number, y: number, w: number, h: number) {
  box(g, x - 0.8, y - 0.8, w + 1.6, h + 1.6, 0.6, '#78350f')
  box(g, x, y, w, h, 0.3, '#14532d')
}

/** A scientist: a person in a white coat, wild grey hair, round glasses. */
function scientist(g: G, x: number, foot: number, h: number, arms: { left?: number; right?: number } = {}) {
  const b = bean(g, x, foot, h, '#e2e8f0', { eyes: 'open', ...arms })
  const H = h * 1.4
  // The coat's dark collar and the shirt under it.
  shape(g, [x - H * 0.04, b.top + H * 0.17, x + H * 0.04, b.top + H * 0.17, x, b.top + H * 0.33], '#0f172a')
  line(g, [x, b.top + H * 0.33, x, b.top + H * 0.6], 0.25, '#94a3b8')
  // The head: skin, wild hair round it, glasses.
  disc(g, b.head.x, b.head.y, b.head.r, '#fcd9b6')
  for (let i = 0; i < 9; i++) {
    const a = Math.PI * (0.95 + (i / 8) * 1.1)
    line(g, [b.head.x + Math.cos(a) * b.head.r * 0.8, b.head.y + Math.sin(a) * b.head.r * 0.8, b.head.x + Math.cos(a) * b.head.r * 1.55, b.head.y + Math.sin(a) * b.head.r * 1.55], b.head.r * 0.32, '#cbd5e1')
  }
  for (const s of [-1, 1]) {
    arc(g, b.head.x + s * b.head.r * 0.42, b.head.y, b.head.r * 0.3, 0, Math.PI * 2, b.head.r * 0.1, INK)
    disc(g, b.head.x + s * b.head.r * 0.42, b.head.y, b.head.r * 0.1, INK)
  }
  for (const hand of [b.left, b.right]) disc(g, hand.x, hand.y, H * 0.035, '#fcd9b6')
  return b
}

/** A serpent in a ring, its tail in its mouth: the end that is its own beginning. */
function ouroboros(g: G, x: number, y: number, r: number, body: string, belly: string) {
  arc(g, x, y, r, -0.38 * Math.PI, 1.42 * Math.PI, r * 0.28, body)
  arc(g, x, y, r, -0.38 * Math.PI, 1.42 * Math.PI, r * 0.08, belly)
  for (let i = 0; i < 14; i++) {
    const a = -0.38 * Math.PI + (i / 13) * 1.8 * Math.PI
    disc(g, x + Math.cos(a) * r, y + Math.sin(a) * r, r * 0.05, body)
  }
  // The head at the top, its jaws round the tail's tip.
  const hx = x + Math.cos(-0.5 * Math.PI) * r
  const hy = y + Math.sin(-0.5 * Math.PI) * r
  g.beginPath()
  g.ellipse(hx + r * 0.12, hy, r * 0.32, r * 0.22, 0, 0, Math.PI * 2)
  g.fillStyle = body
  g.fill()
  shape(g, [hx + r * 0.35, hy - r * 0.05, hx + r * 0.6, hy - r * 0.2, hx + r * 0.55, hy + r * 0.12], body)
  disc(g, hx + r * 0.2, hy - r * 0.08, r * 0.06, '#fde047')
  line(g, [hx - r * 0.45, hy + r * 0.02, hx - r * 0.2, hy], r * 0.14, body)
}

type Figure = ReturnType<typeof bean>

/** A long robe over a person, from the shoulders to the ground. */
function robe(g: G, b: Figure, fill: string) {
  const { x } = b.head
  const top = b.head.y + b.head.r * 1.4
  const foot = b.top + (b.head.y - b.top) / 0.09
  shape(g, [x - b.w * 0.45, top, x + b.w * 0.45, top, x + b.w * 0.75, foot, x - b.w * 0.75, foot], fill)
}

/** A pointed hood over a person's head, the face in it dark, two eyes burning there. */
function cowl(g: G, b: Figure, fill: string, eye: string) {
  const { x, y, r } = b.head
  g.beginPath()
  g.moveTo(x, y - r * 2.2)
  g.quadraticCurveTo(x + r * 1.9, y - r * 0.6, x + r * 1.7, y + r * 1.9)
  g.lineTo(x - r * 1.7, y + r * 1.9)
  g.quadraticCurveTo(x - r * 1.9, y - r * 0.6, x, y - r * 2.2)
  g.fillStyle = fill
  g.fill()
  g.beginPath()
  g.ellipse(x, y + r * 0.3, r * 0.95, r * 1.15, 0, 0, Math.PI * 2)
  g.fillStyle = '#020617'
  g.fill()
  eyes(g, x, y + r * 0.1, r * 0.4, r * 0.16, eye)
}

const PICTURES: Record<SkillKey, (g: G) => void> = {
  // 过载: lightning pours into a bean, the cards it must take flying in with it.
  overload(g) {
    glow(g, 21.5, 22, 16, '#22d3ee', 0.45)
    bolt(g, 12, -1, 18, 14, 5, 0.7, '#e0f2fe')
    bolt(g, 33, -1, 25, 14, 5, 0.7, '#e0f2fe')
    bolt(g, 4, 12, 15, 20, 4, 0.5, '#67e8f9')
    bolt(g, 40, 10, 28, 19, 4, 0.5, '#67e8f9')
    bean(g, 21.5, GROUND, 16, '#facc15', { eyes: 'cross', left: -60, right: -60 })
    turned(g, 9, 9, -25, () => smallCard(g, 9, 9, 4.6))
    turned(g, 35, 8, 22, () => smallCard(g, 35, 8, 4.6))
    spark(g, 21.5, 13, 4, '#e0f2fe', 10)
  },
  // 暗影转嫁: a shadow carries a cursed card from a grinning bean to the next.
  shadowShift(g) {
    bean(g, 9, GROUND, 14, '#a3e635', { eyes: 'shades', left: -20, right: 40 })
    glow(g, 22, 16, 9, '#7c3aed', 0.55)
    g.beginPath()
    g.moveTo(12, 21)
    g.bezierCurveTo(16, 8, 26, 8, 31, 18)
    g.strokeStyle = '#7c3aed88'
    g.lineWidth = 3.2
    g.lineCap = 'round'
    g.stroke()
    turned(g, 22, 12, 15, () => {
      smallCard(g, 22, 12, 6, '#1e1b4b')
      word(g, '☠', 22, 12.2, 4.4, '#c4b5fd')
    })
    bean(g, 34, GROUND, 14, '#38bdf8', { eyes: 'wide', left: -40, right: -40, look: -1 })
  },
  // 时光倒流: a great clock, its hands and an arrow running backwards round it.
  rewind(g) {
    glow(g, 21.5, 17, 16, '#22d3ee', 0.35)
    disc(g, 21.5, 17, 11.5, '#0e7490')
    disc(g, 21.5, 17, 10.3, '#ecfeff')
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2
      line(g, [21.5 + Math.cos(a) * 8.6, 17 + Math.sin(a) * 8.6, 21.5 + Math.cos(a) * 9.5, 17 + Math.sin(a) * 9.5], i % 3 ? 0.4 : 0.8, '#0e7490')
    }
    line(g, [21.5, 17, 21.5, 10.5], 0.9, INK)
    line(g, [21.5, 17, 17, 19.5], 1.1, INK)
    disc(g, 21.5, 17, 0.9, INK)
    arc(g, 21.5, 17, 14, -0.15 * Math.PI, -0.95 * Math.PI, 1.3, '#67e8f9')
    shape(g, [7.2, 10.8, 5, 16.2, 10.6, 14.6], '#67e8f9')
    for (const x of [3, 40]) line(g, [x, 6, x, 30], 0.3, '#67e8f955')
  },
  // 冰霜新星: a bean frozen solid in a block of ice, frost spikes round it.
  frostNova(g) {
    glow(g, 21.5, 24, 18, '#67e8f9', 0.45)
    for (const [x, h, d] of [
      [4, 7, -20],
      [9, 10, -10],
      [34, 10, 10],
      [39.5, 7, 20],
      [14, 5, -5],
      [29, 5, 5],
    ])
      turned(g, x, GROUND, d, () => shape(g, [x - 1.6, GROUND, x, GROUND - h, x + 1.6, GROUND], ICE))
    bean(g, 21.5, GROUND, 15, '#fb7185', { eyes: 'wide', left: -40, right: -40 })
    shape(g, [13.5, GROUND, 12.5, 18, 15.5, 13.5, 27.5, 13.5, 30.5, 18, 29.5, GROUND], 'rgba(165,243,252,0.55)')
    line(g, [14.5, 16, 17.5, 14.5], 0.5, '#f0f9ff')
    line(g, [14, 19, 14, 24], 0.5, '#f0f9ff')
    for (const [x, y] of [
      [6, 6],
      [37, 4],
      [31, 9],
      [11, 11],
    ])
      spark(g, x, y, 1.6, '#e0f2fe', 6)
  },
  // 法则崩坏: the stone tablet of the rules cracks in two, a bean leaping through.
  lawBreak(g) {
    glow(g, 21.5, 15, 15, '#22d3ee', 0.4)
    turned(g, 14, 17, -10, () => {
      shape(g, [8, 6, 19, 5, 17.5, 13, 19.5, 19, 16.5, 28, 8, 28], STONE)
      word(g, '≥', 13, 12, 6, '#e2e8f0')
    })
    turned(g, 29, 17, 12, () => {
      shape(g, [24, 5, 35, 6, 35, 28, 26.5, 28, 28.5, 19, 26, 13], STONE)
      word(g, '规', 30.5, 12, 4.6, '#e2e8f0')
    })
    for (const [x, y, s] of [
      [21, 4, 1.4],
      [23.5, 9, 1],
      [19.5, 25, 1.2],
    ])
      shape(g, [x, y, x + s, y + s * 0.5, x + s * 0.2, y + s * 1.2], '#94a3b8')
    bean(g, 22, 25, 11, '#f472b6', { eyes: 'shades', left: -70, right: -70, legs: true })
    speed(g, 16, 18, 5, -50, '#e0f2fe')
  },
  // 奥术爆破: a mage throws out a ring of arcane fire; small beans tumble away.
  arcaneBlast(g) {
    glow(g, 21.5, 20, 18, '#8b5cf6', 0.55)
    arc(g, 21.5, 20, 13, 0, Math.PI * 2, 1.2, ARCANE)
    arc(g, 21.5, 20, 9, 0, Math.PI * 2, 0.6, '#ddd6fe')
    const b = bean(g, 21.5, GROUND, 17, '#4c1d95', { left: -55, right: -55 })
    robe(g, b, '#4c1d95')
    cowl(g, b, '#5b21b6', '#c4b5fd')
    for (const hand of [b.left, b.right]) {
      glow(g, hand.x, hand.y, 3, '#c4b5fd', 0.9)
      spark(g, hand.x, hand.y, 2.2, '#ede9fe')
    }
    for (const [x, d] of [
      [3.5, -50],
      [39.5, 50],
    ])
      turned(g, x, 24, d, () => bean(g, x, 29, 8, '#fb923c', { eyes: 'cross', left: -60, right: -60 }))
  },
  // 真视之眼: a great eye opens in the sky; its light finds the trap in the road.
  trueSight(g) {
    g.beginPath()
    g.moveTo(17, 10)
    g.lineTo(7, GROUND)
    g.lineTo(36, GROUND)
    g.lineTo(26, 10)
    g.fillStyle = 'rgba(253,224,71,0.18)'
    g.fill()
    glow(g, 21.5, 9, 12, '#fde047', 0.5)
    g.beginPath()
    g.moveTo(10, 9)
    g.quadraticCurveTo(21.5, -1.5, 33, 9)
    g.quadraticCurveTo(21.5, 19.5, 10, 9)
    g.fillStyle = WHITE
    g.fill()
    disc(g, 21.5, 9, 4.4, '#0ea5e9')
    disc(g, 21.5, 9, 2.2, INK)
    disc(g, 20.3, 7.8, 0.8, WHITE)
    // The trap it shows: a bear trap, its teeth open.
    box(g, 14, GROUND - 1.2, 15, 1.2, 0.4, '#475569')
    for (let x = 15; x < 28.5; x += 1.6) shape(g, [x, GROUND - 1.2, x + 0.8, GROUND - 3.6, x + 1.6, GROUND - 1.2], STEEL)
    for (const x of [11, 32]) spark(g, x, GROUND - 3, 1.8, YELLOW, 6)
  },
  // 混沌漩涡: a whirlpool in the air drags in every hand.
  chaosVortex(g) {
    glow(g, 21.5, 17, 17, '#a855f7', 0.5)
    for (let i = 0; i < 4; i++) {
      g.beginPath()
      for (let t = 0; t < 1; t += 0.02) {
        const a = t * Math.PI * 3.2 + (i * Math.PI) / 2
        const r = 1 + t * 15
        const x = 21.5 + Math.cos(a) * r
        const y = 17 + Math.sin(a) * r * 0.62
        if (t) g.lineTo(x, y)
        else g.moveTo(x, y)
      }
      g.strokeStyle = i % 2 ? '#c084fc' : '#22d3ee'
      g.lineWidth = 0.7
      g.lineCap = 'round'
      g.stroke()
    }
    disc(g, 21.5, 17, 2, '#0b1020')
    for (const [x, y, d] of [
      [7, 10, -30],
      [36, 12, 40],
      [12, 26, 60],
      [31, 25, -50],
      [24, 6, 15],
    ])
      turned(g, x, y, d, () => smallCard(g, x, y, 3.6))
    turned(g, 5, 22, -40, () => bean(g, 5, 28, 7, '#4ade80', { eyes: 'cross', left: -70, right: -70 }))
    turned(g, 38, 6, 50, () => bean(g, 38, 12, 7, '#fbbf24', { eyes: 'cross', left: -70, right: -70 }))
  },
  // 献祭: a hooded figure feeds two cards to the fire on an altar.
  sacrifice(g) {
    glow(g, 28, 20, 14, FIRE, 0.55)
    box(g, 21, 24, 14, 9, 0.6, '#44403c')
    box(g, 20, 22.5, 16, 2, 0.5, '#57534e')
    flame(g, 28, 22.5, 11)
    turned(g, 26, 16, -20, () => smallCard(g, 26, 16, 3.4, '#fde68a'))
    turned(g, 30.5, 14, 25, () => smallCard(g, 30.5, 14, 3.4, '#fde68a'))
    const b = bean(g, 11, GROUND, 18, '#450a0a', { left: -30, right: -10 })
    robe(g, b, '#450a0a')
    cowl(g, b, '#7f1d1d', '#fca5a5')
  },
  // 末日审判: a pillar of fire falls from a red sky; the beans under it are thrown away.
  doomsday(g) {
    g.fillStyle = 'rgba(239,68,68,0.28)'
    g.fillRect(-4, 0, 52, GROUND)
    glow(g, 21.5, 26, 18, BLOOD, 0.6)
    g.beginPath()
    g.moveTo(16, -1)
    g.lineTo(27, -1)
    g.lineTo(25, GROUND)
    g.lineTo(18, GROUND)
    g.fillStyle = '#fed7aa'
    g.fill()
    box(g, 19.5, -1, 4, GROUND + 1, 2, WHITE)
    flame(g, 21.5, GROUND, 9, BLOOD, FIRE)
    for (const [x, y, d, c] of [
      [6, 18, -60, '#38bdf8'],
      [37, 16, 70, '#a3e635'],
      [3, 28, -30, '#f472b6'],
    ] as const)
      turned(g, x, y, d, () => bean(g, x, y + 5, 7, c, { eyes: 'cross', left: -70, right: -70 }))
    for (const [x, y] of [
      [10, 25],
      [33, 24],
      [29, 30],
    ])
      shape(g, [x, y, x + 1.4, y - 0.8, x + 1, y + 0.9], '#78350f')
  },
  // 灵魂互换: two beans; their souls leave them and cross over.
  soulSwap(g) {
    bean(g, 8, GROUND, 13, '#fb923c', { eyes: 'shut' })
    bean(g, 35, GROUND, 13, '#22d3ee', { eyes: 'shut' })
    glow(g, 21.5, 12, 13, '#e0f2fe', 0.35)
    g.globalAlpha = 0.65
    turned(g, 15, 11, 50, () => wisp(g, 15, 6, 16, 5.2, '#fdba74'))
    turned(g, 28, 11, -50, () => wisp(g, 28, 6, 16, 5.2, '#a5f3fc'))
    g.globalAlpha = 1
    arc(g, 21.5, 20, 12, 1.15 * Math.PI, 1.85 * Math.PI, 0.5, '#e0f2fe')
    arc(g, 21.5, 2, 12, 0.15 * Math.PI, 0.85 * Math.PI, 0.5, '#e0f2fe')
    shape(g, [32, 9.6, 33.6, 12.4, 30.4, 12.4], '#e0f2fe')
    shape(g, [11, 12.4, 9.4, 9.6, 12.6, 9.6], '#e0f2fe')
  },
  // 怨灵: a ghost, chains hanging from it, its eyes burning.
  wraith(g) {
    glow(g, 21.5, 15, 15, '#2dd4bf', 0.45)
    g.globalAlpha = 0.9
    wisp(g, 21.5, 4, 29, 14, '#ccfbf1')
    g.globalAlpha = 1
    shape(g, [19, 15, 18.4, 17.5, 20.8, 18.5], INK)
    eyes(g, 21.5, 11.5, 3, 1.1, '#14b8a6')
    g.beginPath()
    g.ellipse(21.5, 17.5, 1.6, 2.2, 0, 0, Math.PI * 2)
    g.fillStyle = INK
    g.fill()
    for (const [x0, y0, x1, y1] of [
      [15, 20, 6, 27],
      [28, 20, 38, 26],
    ]) {
      for (let t = 0; t <= 1; t += 0.2) {
        g.beginPath()
        g.ellipse(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, 0.9, 0.55, Math.atan2(y1 - y0, x1 - x0), 0, Math.PI * 2)
        g.strokeStyle = '#94a3b8'
        g.lineWidth = 0.4
        g.stroke()
      }
    }
  },
  // 铁壁守卫: an armoured bean behind a tower shield; a small one hides behind it.
  ironGuard(g) {
    bean(g, 34, GROUND, 9, '#fde047', { eyes: 'wide', left: 50, right: 70, look: -1 })
    const b = bean(g, 17, GROUND, 18, '#64748b', { eyes: 'shades', left: 20, right: 15 })
    // A helmet over the head, its crest red.
    g.beginPath()
    g.arc(b.head.x, b.head.y, b.head.r * 1.25, Math.PI, 0)
    g.lineTo(b.head.x + b.head.r * 1.25, b.head.y + b.head.r * 0.4)
    g.lineTo(b.head.x - b.head.r * 1.25, b.head.y + b.head.r * 0.4)
    g.fillStyle = STEEL
    g.fill()
    box(g, b.head.x - b.head.r * 0.9, b.head.y - b.head.r * 0.1, b.head.r * 1.8, b.head.r * 0.35, 0.2, INK)
    box(g, b.head.x - 0.4, b.head.y - b.head.r * 2.1, 0.8, b.head.r * 1.1, 0.4, BLOOD)
    shield(g, 25, 13, 11, '#1d4ed8', '#fde047')
    spark(g, 38, 12, 2, YELLOW, 6)
  },
  // 追猎者: a hooded hunter crouched in the dark, its blade drawn.
  stalker(g) {
    glow(g, 20, 22, 12, '#f97316', 0.25)
    const b = bean(g, 18, GROUND, 17, '#1e293b', { left: 40, right: -15 })
    robe(g, b, '#0f172a')
    cowl(g, b, '#0f172a', '#fb923c')
    line(g, [b.right.x - 1, b.right.y + 1, b.right.x + 5, b.right.y - 8], 0.9, STEEL)
    line(g, [b.right.x - 1.6, b.right.y + 0.4, b.right.x + 1, b.right.y + 2.4], 0.9, '#78350f')
    for (const [x, d] of [
      [29, 0],
      [33, 1],
      [37, 0],
    ])
      box(g, x, GROUND - 0.9 + d * 0.4, 1.4, 0.6, 0.3, '#fb923c88')
  },
  // 回声魔像: a stone golem, its runes glowing, its voice coming back in rings.
  echoGolem(g) {
    glow(g, 21.5, 20, 14, '#fb923c', 0.35)
    box(g, 14, 22, 4.5, 11, 1, '#57534e')
    box(g, 24.5, 22, 4.5, 11, 1, '#57534e')
    box(g, 12, 10, 19, 14, 2.5, '#78716c')
    box(g, 8, 12, 4.5, 11, 1.6, '#57534e')
    box(g, 30.5, 12, 4.5, 11, 1.6, '#57534e')
    box(g, 16.5, 4.5, 10, 7, 2, '#78716c')
    eyes(g, 21.5, 8, 2.2, 0.7, '#fdba74')
    for (const [x, y] of [
      [17, 15],
      [21.5, 18],
      [26, 15],
    ])
      word(g, '◆', x, y, 2.6, '#fb923c')
    for (const r of [4, 6.5, 9]) arc(g, 31, 7, r, -0.35 * Math.PI, 0.1 * Math.PI, 0.5, `#fdba74${r > 6 ? '77' : ''}`)
  },
  // 清道夫: a masked scavenger hauls the dropped cards off in a sack.
  scavenger(g) {
    const b = bean(g, 14, GROUND, 18, '#3f6212', { left: 20, right: -20 })
    // A gas mask: its glass eyes and the filter.
    for (const s of [-1, 1]) disc(g, b.head.x + s * b.head.r * 0.42, b.head.y - b.head.r * 0.1, b.head.r * 0.34, '#bef264')
    disc(g, b.head.x, b.head.y + b.head.r * 0.75, b.head.r * 0.45, '#1c1917')
    g.beginPath()
    g.ellipse(30, 26, 7, 6.5, 0, 0, Math.PI * 2)
    g.fillStyle = '#713f12'
    g.fill()
    line(g, [26, 20.5, 34, 20.5], 0.8, '#422006')
    line(g, [b.right.x, b.right.y, 26, 20.5], 0.7, '#422006')
    for (const [x, y, d] of [
      [28, 17, -20],
      [31.5, 16, 15],
      [36, 10, 40],
    ])
      turned(g, x, y, d, () => smallCard(g, x, y, 3.4))
  },
  // 幽影行者: a figure steps out of a pool of shadow, more of it trailing behind.
  shadowWalker(g) {
    g.beginPath()
    g.ellipse(13, GROUND, 9, 2, 0, 0, Math.PI * 2)
    g.fillStyle = '#1e1b4b'
    g.fill()
    glow(g, 13, GROUND, 9, '#6366f1', 0.4)
    for (const [x, a] of [
      [9, 0.18],
      [15, 0.35],
    ]) {
      g.globalAlpha = a
      const ghost = bean(g, x, GROUND, 17, SHADOW, { left: 30, right: 30 })
      robe(g, ghost, SHADOW)
    }
    g.globalAlpha = 1
    const b = bean(g, 25, GROUND, 17, '#312e81', { left: 35, right: -15 })
    robe(g, b, '#1e1b4b')
    cowl(g, b, '#1e1b4b', '#a5b4fc')
    for (const [x, y] of [
      [34, 14],
      [37, 20],
      [32, 9],
    ])
      disc(g, x, y, 0.6, '#a5b4fc')
  },
  // 自爆机甲: a squat robot, its chest a bomb counting down.
  selfDestructMech(g) {
    glow(g, 21.5, 20, 15, BLOOD, 0.35)
    box(g, 15, 26, 4, 7, 0.8, '#475569')
    box(g, 24, 26, 4, 7, 0.8, '#475569')
    box(g, 12, 12, 19, 15, 2.5, '#94a3b8')
    box(g, 8.5, 14, 3.5, 9, 1.4, '#64748b')
    box(g, 31, 14, 3.5, 9, 1.4, '#64748b')
    box(g, 15.5, 5, 12, 7.5, 2, '#94a3b8')
    box(g, 17, 7, 9, 3, 1.2, INK)
    eyes(g, 21.5, 8.5, 2.2, 0.6, BLOOD)
    box(g, 15.5, 15, 12, 8.5, 1.4, INK)
    word(g, '0:03', 21.5, 19.3, 4, BLOOD)
    line(g, [21.5, 5, 21.5, 2], 0.5, '#64748b')
    disc(g, 21.5, 1.6, 1, BLOOD)
    for (const [x, y] of [
      [6, 10],
      [37, 9],
    ])
      spark(g, x, y, 2.2, YELLOW, 7)
  },
  // 诅咒傀儡: a stitched puppet bean hangs from its strings.
  cursedPuppet(g) {
    glow(g, 21.5, 18, 14, '#a855f7', 0.35)
    line(g, [12, 3, 31, 3], 1, '#78350f')
    line(g, [21.5, 1, 21.5, 5], 1, '#78350f')
    const b = bean(g, 21.5, 30, 18, '#e7e5e4', { eyes: 'cross', left: -20, right: 50 })
    for (const [x, y] of [
      [12, 3],
      [31, 3],
      [21.5, 5],
    ])
      line(g, [x, y, x === 21.5 ? 21.5 : x < 21.5 ? b.left.x : b.right.x, x === 21.5 ? b.top : x < 21.5 ? b.left.y : b.right.y], 0.25, '#e9d5ff')
    line(g, [21.5, b.top + 1, 21.5, b.top + 14], 0.35, '#a8a29e')
    for (let y = b.top + 3; y < b.top + 14; y += 2) line(g, [20.6, y, 22.4, y], 0.3, '#a8a29e')
    line(g, [18.5, b.top + 8.5, 24.5, b.top + 8.5], 0.5, '#7c2d12')
  },
  // 深渊领主: a horned lord of the pit rises, crowned, in fire.
  abyssLord(g) {
    g.fillStyle = 'rgba(127,29,29,0.35)'
    g.fillRect(-4, 0, 52, GROUND)
    glow(g, 21.5, 20, 20, BLOOD, 0.55)
    for (const x of [5, 12, 31, 38]) flame(g, x, GROUND, 7 + (x % 3) * 2, BLOOD, FIRE)
    const b = bean(g, 21.5, GROUND, 19, '#7f1d1d', { eyes: 'shut', left: -35, right: -35 })
    const { x, y, r } = b.head
    for (const s of [-1, 1]) {
      g.beginPath()
      g.moveTo(x + s * r * 0.6, y - r * 0.5)
      g.quadraticCurveTo(x + s * r * 2.6, y - r * 1.2, x + s * r * 2.2, y - r * 3.4)
      g.quadraticCurveTo(x + s * r * 1.9, y - r * 1.4, x + s * r * 0.1, y - r * 0.9)
      g.fillStyle = '#e7e5e4'
      g.fill()
    }
    shape(g, [x - r, y - r * 0.8, x - r * 0.9, y - r * 2, x - r * 0.4, y - r * 1.3, x, y - r * 2.3, x + r * 0.4, y - r * 1.3, x + r * 0.9, y - r * 2, x + r, y - r * 0.8], '#fbbf24')
    eyes(g, x, y, r * 0.42, r * 0.18, '#fde047')
    for (const hand of [b.left, b.right]) flame(g, hand.x, hand.y + 0.5, 4, BLOOD, FIRE)
  },
  // 致命狙击: through the scope, the crosshair on a bean; the red dot already on it.
  snipe(g) {
    g.save()
    g.beginPath()
    g.rect(-4, -1, 52, 41)
    g.arc(21.5, 18, 14, 0, Math.PI * 2, true)
    g.fillStyle = 'rgba(2,6,23,0.82)'
    g.fill()
    g.restore()
    bean(g, 21.5, GROUND, 14, '#e879f9', { eyes: 'wide' })
    arc(g, 21.5, 18, 14, 0, Math.PI * 2, 0.9, '#334155')
    line(g, [7.5, 18, 17, 18], 0.4, INK)
    line(g, [26, 18, 35.5, 18], 0.4, INK)
    line(g, [21.5, 4, 21.5, 14], 0.4, INK)
    line(g, [21.5, 22, 21.5, 32], 0.4, INK)
    glow(g, 21.5, 23.5, 2.6, BLOOD, 0.9)
    disc(g, 21.5, 23.5, 0.7, BLOOD)
  },
  // 绝对防御: a dome of light over a bean; the bomb thrown at it bounces off.
  absoluteDefense(g) {
    bean(g, 21.5, GROUND, 12, '#4ade80', { eyes: 'shades', left: 50, right: 50 })
    g.beginPath()
    g.arc(21.5, GROUND, 14, Math.PI, 0)
    g.fillStyle = 'rgba(232,121,249,0.2)'
    g.fill()
    g.strokeStyle = '#f0abfc'
    g.lineWidth = 0.8
    g.stroke()
    for (let i = 1; i < 6; i++) {
      const a = Math.PI + (i / 6) * Math.PI
      line(g, [21.5 + Math.cos(a) * 9, GROUND + Math.sin(a) * 9, 21.5 + Math.cos(a) * 14, GROUND + Math.sin(a) * 14], 0.3, '#f0abfc88')
    }
    arc(g, 21.5, GROUND, 9, Math.PI, 0, 0.3, '#f0abfc88')
    glow(g, 36, 10, 7, '#f0abfc', 0.5)
    disc(g, 36, 10, 3.5, '#f0abfc')
    bomb(g, 36, 10, 3)
    spark(g, 31, 14, 2.6, '#fdf4ff')
    speed(g, 37, 9, 4, 210, '#f0abfc')
  },
  // 镜像反射: a floating mirror turns a beam back the way it came.
  mirror(g) {
    glow(g, 26, 15, 12, '#e879f9', 0.4)
    turned(g, 27, 16, 20, () => {
      box(g, 24.5, 5, 5, 22, 2.5, '#c026d3')
      box(g, 25.3, 5.8, 3.4, 20.4, 1.8, '#f5d0fe')
      line(g, [26, 8, 27.6, 12], 0.4, WHITE)
    })
    line(g, [3, 26, 25, 16], 1.6, '#f472b644')
    line(g, [3, 26, 25, 16], 0.6, '#fce7f3')
    line(g, [25, 16, 6, 6], 1.8, '#e879f944')
    line(g, [25, 16, 6, 6], 0.7, WHITE)
    shape(g, [5, 5.5, 9.3, 6, 7.5, 8.8], WHITE)
    spark(g, 25, 16, 2.6, WHITE)
    bean(g, 36, GROUND, 11, '#22d3ee', { eyes: 'shades', left: -30, right: 60 })
  },
  // 绝命陷阱: a bear trap snaps shut on the last card in a hand.
  deathTrap(g) {
    glow(g, 21.5, 26, 14, BLOOD, 0.35)
    bean(g, 9, GROUND, 13, '#fbbf24', { eyes: 'cross', left: 40, right: 10 })
    box(g, 14, GROUND - 1, 18, 1.2, 0.4, '#475569')
    for (const [s, deg] of [
      [-1, -35],
      [1, 35],
    ])
      turned(g, 23 + s * 2, GROUND - 1, deg, () => {
        arc(g, 23 + s * 2, GROUND - 1, 6, s < 0 ? Math.PI : 1.5 * Math.PI, s < 0 ? 1.5 * Math.PI : 2 * Math.PI, 0.9, STEEL)
        for (let k = 0; k < 4; k++) {
          const a = (s < 0 ? Math.PI : 1.5 * Math.PI) + ((k + 0.5) / 4) * (Math.PI / 2)
          const x = 23 + s * 2 + Math.cos(a) * 6
          const y = GROUND - 1 + Math.sin(a) * 6
          shape(g, [x, y, x - Math.cos(a) * 1.6 - 0.5, y - Math.sin(a) * 1.6, x - Math.cos(a) * 1.6 + 0.5, y - Math.sin(a) * 1.6], STEEL)
        }
      })
    turned(g, 23, 22, 10, () => smallCard(g, 23, 22, 4.4))
    word(g, '!', 35, 10, 10, BLOOD, 900)
  },
  // 奇数诅咒: odd points (A, J, K among them) burn in the air round a figure; hands of bone come up out of the ground for it.
  oddCurse(g) {
    hexed(g, ['A', '3', '7', '9', 'K'], '#fde047')
  },
  // 偶数诅咒: the even numbers, the same.
  evenCurse(g) {
    hexed(g, ['2', '4', '8', '10', 'Q'], '#93c5fd')
  },
  // 质数诅咒: the primes at the points of a star on the ground, a witch in the middle.
  primeCurse(g) {
    glow(g, 21.5, 26, 19, BLOOD, 0.4)
    g.save()
    g.translate(21.5, GROUND - 1)
    g.scale(1, 0.32)
    const star = [0, 1, 2, 3, 4].map((i) => [Math.cos(-Math.PI / 2 + (i * 4 * Math.PI) / 5) * 15, Math.sin(-Math.PI / 2 + (i * 4 * Math.PI) / 5) * 15])
    line(g, [...star.flat(), star[0][0], star[0][1]], 0.9, BLOOD)
    arc(g, 0, 0, 16, 0, Math.PI * 2, 0.8, BLOOD)
    g.restore()
    const b = bean(g, 21.5, GROUND - 1, 17, '#1c1917', { left: -55, right: -55 })
    robe(g, b, '#0c0a09')
    cowl(g, b, '#0c0a09', BLOOD)
    for (const [n, a] of [
      ['2', -2.9],
      ['3', -2.3],
      ['5', -1.6],
      ['7', -0.9],
      ['J', -0.25],
      ['K', 0.3],
    ] as const)
      blood(g, n, 21.5 + Math.cos(a) * 17, 17 + Math.sin(a) * 12, 5)
  },
  // 合数诅咒: the composite numbers caged in iron; a mask cracked in two hangs over them.
  compositeCurse(g) {
    glow(g, 21.5, 18, 17, '#a21caf', 0.4)
    box(g, 9, 9, 25, 22, 1, 'rgba(15,23,42,0.6)')
    ;['4', '6', '8', '9', '10', 'Q'].forEach((n, i) => blood(g, n, 13 + (i % 3) * 8.5, 15 + Math.floor(i / 3) * 9, 5))
    for (let x = 9; x <= 34; x += 3.1) line(g, [x, 8, x, 31], 0.55, '#475569')
    line(g, [8, 8, 35, 8], 1, '#334155')
    line(g, [8, 31, 35, 31], 1, '#334155')
    g.beginPath()
    g.ellipse(21.5, 5, 4, 4.8, 0, 0, Math.PI * 2)
    g.fillStyle = '#e7e5e4'
    g.fill()
    line(g, [21.8, 0.4, 20.6, 3, 22.4, 5.5, 21, 9.7], 0.4, INK)
    shape(g, [18.8, 4, 20.6, 3.6, 20.4, 5, 19, 5], INK)
    shape(g, [24.2, 4, 22.4, 3.6, 22.6, 5, 24, 5], INK)
  },
  // 单数诅咒: one card, nailed to the ground by a dagger, one candle by it.
  singleCurse(g) {
    glow(g, 21.5, 24, 15, BLOOD, 0.45)
    turned(g, 21.5, 24, -8, () => smallCard(g, 21.5, 24, 8, '#e7e5e4'))
    word(g, 'A', 21.5, 24.6, 6, BLOOD, 900)
    dagger(g, 21.5, 13, 27, 1)
    candle(g, 33, GROUND, 6)
    for (const [x, y] of [
      [21, 30],
      [22.6, 31.5],
    ])
      disc(g, x, y, 0.6, BLOOD)
  },
  // 双数诅咒: two dolls on the ground, a pin through each.
  doubleCurse(g) {
    glow(g, 21.5, 24, 17, '#be123c', 0.45)
    for (const [x, deg] of [
      [14, -10],
      [29, 12],
    ])
      turned(g, x, 25, deg, () => {
        const b = bean(g, x, GROUND, 9, '#a8a29e', { eyes: 'cross', left: 10, right: 10 })
        line(g, [x - 2, b.top + 9, x + 2, b.top + 9], 0.35, '#57534e')
        line(g, [x + 2.5, b.top + 4, x - 1.5, b.top + 10], 0.45, STEEL)
        disc(g, x + 2.6, b.top + 3.9, 0.7, BLOOD)
      })
    candle(g, 21.5, GROUND, 5)
  },
  // 人头诅咒: a crowned skull; the court cards before it torn in two.
  royalCurse(g) {
    glow(g, 21.5, 15, 16, '#facc15', 0.3)
    skull(g, 21.5, 15, 7)
    shape(g, [15.5, 9.5, 16, 4.5, 18.8, 7.4, 21.5, 3.6, 24.2, 7.4, 27, 4.5, 27.5, 9.5], '#eab308')
    for (const [x, n, d] of [
      [8, 'J', -18],
      [21.5, 'Q', 4],
      [35, 'K', 20],
    ] as const)
      turned(g, x, 28, d, () => {
        smallCard(g, x - 1, 28, 5.6, '#e7e5e4')
        word(g, n, x - 1.2, 27.6, 4, BLOOD, 900)
        line(g, [x + 1.9, 23.8, x + 1, 26, x + 2.2, 28.4, x + 1.2, 32.2], 0.45, '#0b1020')
      })
  },
  // 连号诅咒: a run of cards bound one to the next in chains, a padlock on them.
  runCurse(g) {
    glow(g, 21.5, 18, 18, '#7e22ce', 0.45)
    ;['5', '6', '7', '8', '9'].forEach((n, i) => {
      const x = 7 + i * 7.2
      const y = 17 + Math.abs(i - 2) * 2
      turned(g, x, y, (i - 2) * 9, () => {
        smallCard(g, x, y, 6, '#e7e5e4')
        word(g, n, x, y, 4.5, BLOOD, 900)
      })
    })
    line(g, [2, 14, 41, 22], 0.6, '#94a3b8')
    line(g, [2, 22, 41, 14], 0.6, '#94a3b8')
    for (let t = 0; t <= 1; t += 0.1) {
      g.beginPath()
      g.ellipse(2 + 39 * t, 14 + 8 * t, 0.8, 0.5, 0.2, 0, Math.PI * 2)
      g.strokeStyle = STEEL
      g.lineWidth = 0.35
      g.stroke()
    }
    box(g, 19.3, 18.5, 4.4, 3.6, 0.6, '#a16207')
    arc(g, 21.5, 18.5, 1.5, Math.PI, 0, 0.6, '#ca8a04')
    disc(g, 21.5, 20.2, 0.5, INK)
  },

  // The paradoxes: a scientist at the edge of what can be.

  // 奇偶悖论: at the blackboard, a scientist proves the odd even.
  parityParadox(g) {
    board(g, 4, 4, 22, 15)
    word(g, '1 = 2', 15, 9.5, 5, '#f8fafc', 600)
    word(g, '∴ 奇 ⇄ 偶', 15, 15, 3.4, '#a5f3fc', 600)
    scientist(g, 33, GROUND, 13, { right: -60, left: 60 })
    line(g, [27.4, 13, 25, 11], 0.5, '#f8fafc')
  },
  // 单双悖论: one card held up comes apart into two the same.
  countParadox(g) {
    glow(g, 15, 12, 9, '#22d3ee', 0.5)
    const b = scientist(g, 29, GROUND, 13, { left: -40 })
    turned(g, 13, 10, -14, () => smallCard(g, 13, 10, 5.4))
    turned(g, 18.5, 11, 12, () => smallCard(g, 18.5, 11, 5.4))
    word(g, '7', 13, 10, 3.6, INK, 800)
    word(g, '7', 18.5, 11, 3.6, INK, 800)
    line(g, [b.left.x, b.left.y, 20, 13], 0.3, '#67e8f9')
    spark(g, 15.8, 10.5, 2.4, '#a5f3fc')
  },
  // 大小悖论: stairs that climb round for ever and come back to their foot.
  orderParadox(g) {
    glow(g, 21.5, 16, 17, '#22d3ee', 0.35)
    const step = (x: number, y: number, w: number, d: number, fill: string) => {
      shape(g, [x, y, x + w, y, x + w + d, y - d * 0.6, x + d, y - d * 0.6], fill)
      shape(g, [x, y, x + w, y, x + w, y + 1.6, x, y + 1.6], '#334155')
    }
    for (let i = 0; i < 4; i++) step(8 + i * 4, 28 - i * 3, 4, 2, '#94a3b8')
    for (let i = 0; i < 3; i++) step(26 - i * 2, 16 - i * 3 + 9, 4, 2, '#cbd5e1')
    arc(g, 22, 18, 13, -0.2 * Math.PI, 1.1 * Math.PI, 0.6, '#67e8f9')
    shape(g, [9.6, 22.5, 8, 19.5, 11.4, 20], '#67e8f9')
    scientist(g, 33, GROUND, 11, { left: -70 })
    word(g, '?', 37, 9, 6, '#f8fafc', 800)
  },
  // 因果悖论: a triangle that cannot be, and a clock whose hands run back into it.
  causeParadox(g) {
    glow(g, 17, 15, 15, '#a78bfa', 0.45)
    ouroboros(g, 16, 15, 9, '#7c3aed', '#c4b5fd')
    disc(g, 34, 9, 4, '#f8fafc')
    arc(g, 34, 9, 4, 0, Math.PI * 2, 0.5, '#7c3aed')
    line(g, [34, 9, 34, 6.4], 0.5, INK)
    line(g, [34, 9, 32.2, 10.2], 0.5, INK)
    arc(g, 34, 9, 6, -0.3 * Math.PI, 0.8 * Math.PI, 0.45, '#c4b5fd')
    scientist(g, 33, GROUND, 10, { left: -60, right: 30 })
  },
  // 万象悖论: the scientist hangs in the air, every paradox turning round them.
  allParadox(g) {
    glow(g, 21.5, 17, 20, '#f59e0b', 0.4)
    arc(g, 21.5, 17, 15, 0, Math.PI * 2, 0.4, '#fcd34d')
    arc(g, 21.5, 17, 11, 0, Math.PI * 2, 0.3, '#fde68a')
    ouroboros(g, 7.5, 9, 4, '#b45309', '#fde68a')
    disc(g, 36, 8, 3, '#f8fafc')
    line(g, [36, 8, 36, 6], 0.4, INK)
    line(g, [36, 8, 37.3, 8.8], 0.4, INK)
    word(g, '1=2', 6.5, 26, 3.4, '#fde68a', 700)
    word(g, '∞', 37, 26, 6, '#fde68a', 700)
    scientist(g, 21.5, 30, 13, { left: -40, right: -40 })
    g.beginPath()
    g.ellipse(21.5, 31.5, 6, 1.2, 0, 0, Math.PI * 2)
    g.fillStyle = 'rgba(252,211,77,0.35)'
    g.fill()
  },
}

/** An icon of the site's set (Hugeicons, drawn on a 24 × 24 grid) as a path, `size` wide, centred on x, y. */
function iconPath(icon: typeof FlashIcon, x: number, y: number, size: number) {
  const path = new Path2D()
  const k = size / 24
  const at = new DOMMatrix().translate(x - size / 2, y - size / 2).scale(k)
  for (const [, attrs] of icon) path.addPath(new Path2D((attrs as { d: string }).d), at)
  return path
}

/** The six corners of an upright hexagon of radius r round x, y. */
function hexagon(x: number, y: number, r: number) {
  const path = new Path2D()
  for (let i = 0; i < 6; i++) {
    const a = (Math.PI / 3) * i - Math.PI / 2
    path[i ? 'lineTo' : 'moveTo'](x + r * Math.cos(a), y + r * Math.sin(a))
  }
  path.closePath()
  return path
}

/** A badge's figure, in the playing cards' index letters, its middle at (x, y). */
function number(g: G, n: number, x: number, y: number, ink: string, size: number, edge: string) {
  const cap = size * 0.74
  g.fillStyle = ink
  letters(g, String(n), x, y + cap / 2, cap, Infinity, { colour: edge, width: size * 0.2 })
}

/** A colour's shades, light to dark, for the faces of a cut stone: [r, g, b]. */
const CRYSTAL = [
  [254, 252, 232],
  [254, 240, 138],
  [253, 224, 71],
  [250, 204, 21],
  [234, 179, 8],
  [202, 138, 4],
]

const rgba = ([r, g, b]: number[], a: number) => `rgba(${r},${g},${b},${a})`

/**
 * The cost: an energy crystal, cut and clear. A hexagon in six facets round a flat top, each facet the lighter the
 * more it faces up and to the left and clear enough to show the picture through it; the facets at the back seen
 * through the stone, its edges catching the light, a glint on its top, the number on it.
 */
function cost(g: G, x: number, y: number, n: number) {
  const r = BADGE_R + 1.2
  const corner = (i: number, k: number, turn = 0) => {
    const a = (Math.PI / 3) * (i + turn) - Math.PI / 2
    return [x + r * k * Math.cos(a), y + r * k * Math.sin(a)]
  }
  g.save()
  g.lineJoin = 'round'
  // A dark ring so the stone reads on any picture.
  g.strokeStyle = 'rgba(2,6,23,0.7)'
  g.lineWidth = 1.4
  g.stroke(hexagon(x, y, r + 0.3))
  g.clip(hexagon(x, y, r))
  // The stone's body, a light within it.
  const body = g.createRadialGradient(x + r * 0.2, y + r * 0.25, 0, x, y, r)
  body.addColorStop(0, rgba(CRYSTAL[1], 0.9))
  body.addColorStop(1, rgba(CRYSTAL[5], 0.9))
  g.fillStyle = body
  g.fill(hexagon(x, y, r))
  // The facets, each the lighter the more it faces the light, darker at its outer edge; the one facing away lit
  // from within, by the light that passed through the stone.
  for (let i = 0; i < 6; i++) {
    const a = (Math.PI / 3) * (i + 0.5) - Math.PI / 2
    const lit = (Math.cos(a - -0.75 * Math.PI) + 1) / 2
    const shade = CRYSTAL[Math.min(5, Math.round((1 - lit) * 5))]
    const [ax, ay] = corner(i, 1)
    const [bx, by] = corner(i + 1, 1)
    const [cx, cy] = corner(i + 1, 0.58)
    const [dx, dy] = corner(i, 0.58)
    const across = g.createLinearGradient(x + r * Math.cos(a), y + r * Math.sin(a), x + r * 0.58 * Math.cos(a), y + r * 0.58 * Math.sin(a))
    if (lit < 0.1) {
      across.addColorStop(0, rgba(CRYSTAL[5], 0.85))
      across.addColorStop(1, rgba(CRYSTAL[0], 0.9))
    } else {
      across.addColorStop(0, rgba(CRYSTAL[Math.min(5, CRYSTAL.indexOf(shade) + 1)], 0.85))
      across.addColorStop(1, rgba(shade, 0.8))
    }
    shape(g, [ax, ay, bx, by, cx, cy, dx, dy], across)
  }
  // The facets at the back, seen through the top: a hexagon turned half a facet, and its spokes.
  g.strokeStyle = rgba(CRYSTAL[0], 0.35)
  g.lineWidth = 0.18
  g.stroke(hexagon(x, y, r * 0.58))
  g.beginPath()
  for (let i = 0; i < 6; i++) {
    const [px, py] = corner(i, 0.42, 0.5)
    const [qx, qy] = corner(i + 3, 0.42, 0.5)
    g.moveTo(px, py)
    g.lineTo(qx, qy)
  }
  g.stroke()
  // The top: the light falling across it, the light coming back up through it from the far side, and a band
  // of the sky in it.
  const top = hexagon(x, y, r * 0.58)
  const across = g.createLinearGradient(x - r * 0.5, y - r * 0.5, x + r * 0.5, y + r * 0.5)
  across.addColorStop(0, rgba(CRYSTAL[1], 0.75))
  across.addColorStop(1, rgba(CRYSTAL[4], 0.55))
  g.fillStyle = across
  g.fill(top)
  const back = g.createRadialGradient(x + r * 0.22, y + r * 0.24, 0, x + r * 0.22, y + r * 0.24, r * 0.5)
  back.addColorStop(0, rgba(CRYSTAL[0], 0.85))
  back.addColorStop(1, rgba(CRYSTAL[0], 0))
  g.fillStyle = back
  g.fill(top)
  g.save()
  g.clip(top)
  g.translate(x, y)
  g.rotate(-Math.PI / 4)
  g.fillStyle = 'rgba(255,255,255,0.4)'
  g.fillRect(-r, -r * 0.34, r * 2, r * 0.16)
  g.fillStyle = 'rgba(255,255,255,0.2)'
  g.fillRect(-r, -r * 0.12, r * 2, r * 0.06)
  g.restore()
  // The edges between facets, catching the light the more they face it.
  g.lineWidth = 0.22
  for (let i = 0; i < 6; i++) {
    const a = (Math.PI / 3) * i - Math.PI / 2
    const lit = (Math.cos(a - -0.75 * Math.PI) + 1) / 2
    const [ax, ay] = corner(i, 1)
    const [dx, dy] = corner(i, 0.58)
    const [ex, ey] = corner(i + 1, 0.58)
    g.strokeStyle = `rgba(255,255,255,${0.25 + lit * 0.65})`
    g.beginPath()
    g.moveTo(ax, ay)
    g.lineTo(dx, dy)
    g.lineTo(ex, ey)
    g.stroke()
  }
  // A glint along the upper left facet, and a star where its edges meet.
  const [gx, gy] = corner(5, 0.8, 0.5)
  g.beginPath()
  g.ellipse(gx, gy, r * 0.26, r * 0.07, -Math.PI / 6, 0, Math.PI * 2)
  g.fillStyle = 'rgba(255,255,255,0.8)'
  g.fill()
  const [sx, sy] = corner(5, 0.58)
  g.fillStyle = WHITE
  g.beginPath()
  for (let i = 0; i < 8; i++) {
    const k = i % 2 ? 0.18 : 1.1
    const a = (Math.PI / 4) * i
    g.lineTo(sx + k * Math.cos(a), sy + k * Math.sin(a))
  }
  g.fill()
  g.restore()
  g.strokeStyle = '#854d0e'
  g.lineWidth = 0.4
  g.stroke(hexagon(x, y, r))
  number(g, n, x, y, WHITE, 8, '#713f12')
}

/** A minion's health: a heart (the site's heart icon, filled), round and glossy, the number on it. */
function health(g: G, x: number, y: number, n: number) {
  const size = BADGE_R * 2.6
  const heart = iconPath(FavouriteIcon, x, y + 0.4, size)
  g.lineJoin = 'round'
  g.strokeStyle = STOCK
  g.lineWidth = 2
  g.stroke(heart)
  const fill = g.createRadialGradient(x - size * 0.18, y - size * 0.2, 0, x, y, size * 0.6)
  fill.addColorStop(0, '#fda4af')
  fill.addColorStop(0.45, HEALTH_INK)
  fill.addColorStop(1, '#881337')
  g.fillStyle = fill
  g.fill(heart)
  g.strokeStyle = '#4c0519'
  g.lineWidth = 0.45
  g.stroke(heart)
  g.beginPath()
  g.ellipse(x - size * 0.19, y - size * 0.15, size * 0.11, size * 0.06, -0.6, 0, Math.PI * 2)
  g.fillStyle = 'rgba(255,255,255,0.75)'
  g.fill()
  number(g, n, x, y - 0.1, WHITE, 7.2, '#4c0519')
}

/** A rounded frame `t` thick, cut like metal: light where it faces up and left, dark down and right. */
function bevel(g: G, x: number, y: number, w: number, h: number, r: number, t: number, light: string, dark: string) {
  const k = g.createLinearGradient(x, y, x + w * 0.4, y + h)
  k.addColorStop(0, light)
  k.addColorStop(1, dark)
  const band = new Path2D()
  band.roundRect(x, y, w, h, r)
  band.roundRect(x + t, y + t, w - t * 2, h - t * 2, Math.max(0.3, r - t))
  g.fillStyle = k
  g.fill(band, 'evenodd')
}

/** The picture's outline, grown by `out` all round: four rounded corners, the foot arched up between the lower two. */
function arched(out = 0) {
  const x = PICTURE.x - out
  const y = PICTURE.y - out
  const w = PICTURE.w + out * 2
  const h = PICTURE.h + out * 2
  const r = Math.max(0.3, PICTURE.r + out)
  const foot = y + h
  const lift = -(PICTURE.rise - out) * 1.33
  const path = new Path2D()
  path.moveTo(x + r, y)
  path.arcTo(x + w, y, x + w, y + r, r)
  path.arcTo(x + w, foot, x + w - r, foot, r)
  path.bezierCurveTo(x + w * 0.7, foot + lift, x + w * 0.3, foot + lift, x + r, foot)
  path.arcTo(x, foot, x, foot - r, r)
  path.arcTo(x, y, x + r, y, r)
  path.closePath()
  return path
}

/** A colour mixed toward another, by k (0: the first, 1: the second); both #rrggbb. */
function mix(a: string, b: string, k: number) {
  const part = (c: string, i: number) => parseInt(c.slice(1 + i * 2, 3 + i * 2), 16)
  return `#${[0, 1, 2].map((i) => Math.round(part(a, i) + (part(b, i) - part(a, i)) * k).toString(16).padStart(2, '0')).join('')}`
}

/** A skill card's face (rounded corners clear), to fit a canvas of w × h px. */
export function paintSkill(g: G, skill: SkillKey, w: number, h: number) {
  paintFace(g, SKILLS[skill], skill, w, h)
}

/** A face for any card (the card editor's): what it says, and whose picture it has. */
export type Face = Pick<SkillInfo, 'kind' | 'name' | 'text' | 'cost' | 'rarity' | 'hp'>

/** A face (rounded corners clear), with the picture of `picture`, to fit a canvas of w × h px. */
export function paintFace(g: G, info: Face, picture: SkillKey, w: number, h: number) {
  const ink = RARITY_INK[info.rarity]
  const mid = CARD_W / 2
  g.save()
  g.clearRect(0, 0, w, h)
  g.scale(w / CARD_W, h / CARD_H)
  rounded(g, 0, 0, CARD_W, CARD_H, CARD_R)
  const stock = g.createLinearGradient(0, 0, 0, CARD_H)
  stock.addColorStop(0, '#172036')
  stock.addColorStop(1, '#060914')
  g.fillStyle = stock
  g.fill()
  // The frame: a band of metal in the rarity's ink, cut so it stands up from the card.
  bevel(g, 0.5, 0.5, CARD_W - 1, CARD_H - 1, CARD_R - 0.2, 1.8, mix(ink, '#ffffff', 0.55), mix(ink, '#000000', 0.55))
  bevel(g, 2.3, 2.3, CARD_W - 4.6, CARD_H - 4.6, CARD_R - 1.2, 0.35, mix(ink, '#000000', 0.7), mix(ink, '#ffffff', 0.3))

  // The picture: its scene scaled to the box's height, centred across it, the street filling it on both sides.
  g.save()
  g.clip(arched())
  const k = PICTURE.h / SCENE.h
  const across = PICTURE.w / k
  g.translate(PICTURE.x, PICTURE.y)
  g.scale(k, k)
  g.translate((across - SCENE.w) / 2, 0)
  street(g, info.kind, seeded(SKILL_KEYS.indexOf(picture) * 13 + 5), -(across - SCENE.w) / 2, across)
  PICTURES[picture](g)
  g.restore()
  // Its frame, cut like the card's.
  const rim = g.createLinearGradient(PICTURE.x, PICTURE.y, PICTURE.x + PICTURE.w * 0.4, PICTURE.y + PICTURE.h)
  rim.addColorStop(0, mix(ink, '#000000', 0.65))
  rim.addColorStop(1, mix(ink, '#ffffff', 0.35))
  const band = arched(0.6)
  band.addPath(arched(-0.3))
  g.fillStyle = rim
  g.fill(band, 'evenodd')

  // On the picture's corners: the cost, and a minion's health.
  cost(g, BADGE_IN, BADGE_IN, info.cost)
  if (info.hp) health(g, CARD_W - BADGE_IN, BADGE_IN, info.hp)
  const name = [...info.name]

  // Under it, on the card's middle: the kind, the name, and what it does.
  g.font = `600 3.4px ${FONT}`
  g.textBaseline = 'middle'
  g.textAlign = 'center'
  g.fillStyle = '#94a3b8'
  g.fillText(SKILL_KIND_NAME[info.kind], mid, PICTURE.y + PICTURE.h - 2.6)
  const size = Math.min(10, 46 / name.length)
  g.font = `800 ${size}px ${FONT}`
  g.lineJoin = 'round'
  g.strokeStyle = '#020617'
  g.lineWidth = 1.2
  g.strokeText(info.name, mid, 60.6)
  const shine = g.createLinearGradient(0, 60.6 - size / 2, 0, 60.6 + size / 2)
  shine.addColorStop(0, WHITE)
  shine.addColorStop(1, mix(ink, '#ffffff', 0.55))
  g.fillStyle = shine
  g.fillText(info.name, mid, 60.6)
  g.fillStyle = ink
  g.fillRect(mid - 7, 66.4, 14, 0.6)
  // What it does: a keyword it opens with (遗言) in bold in the rarity's ink, the terms in bold white.
  // (A text too long for three lines is set smaller, till it fits the same room.)
  textPx = TEXT_PX
  let lines = wrap(g, pieces(info.text), CARD_W - 12)
  while (lines.length * textPx * TEXT_LEADING > TEXT_ROOM + 0.01 && textPx > 2.6) {
    textPx -= 0.1
    lines = wrap(g, pieces(info.text), CARD_W - 12)
  }
  const leading = textPx * TEXT_LEADING
  const top = lines.length > 2 ? 71.6 - (TEXT_PX - textPx) : 73
  const shade = { plain: '#cbd5e1', term: WHITE, keyword: ink }
  g.textAlign = 'left'
  lines.forEach((line, i) => {
    let x = mid - widthOf(g, line) / 2
    for (const p of line) {
      g.font = textFont(p.style)
      g.fillStyle = shade[p.style]
      g.fillText(p.text, x, top + i * leading)
      x += g.measureText(p.text).width
    }
  })
  textPx = TEXT_PX
  g.restore()
}

/** Where a card's picture is on it: its middle under the card's own, and its side as a square (of the card's width). */
export const TILE_ON_CARD = { down: (PICTURE.y + PICTURE.h / 2 - CARD_H / 2) / CARD_W, side: PICTURE.h / CARD_W }

/** A skill card's picture alone, a rounded square `size` px wide, framed in its rarity's ink. */
export function paintTile(g: G, skill: SkillKey, size: number) {
  const info = SKILLS[skill]
  const ink = RARITY_INK[info.rarity]
  const k = size / SCENE.h
  const rim = size * 0.07
  const r = size * 0.24
  g.save()
  g.clearRect(0, 0, size, size)
  g.save()
  rounded(g, 0.5, 0.5, size - 1, size - 1, r)
  g.clip()
  g.scale(k, k)
  g.translate((SCENE.h - SCENE.w) / 2, 0)
  street(g, info.kind, seeded(SKILL_KEYS.indexOf(skill) * 13 + 5), 0, SCENE.w)
  PICTURES[skill](g)
  g.restore()
  bevel(g, 0, 0, size, size, r, rim, mix(ink, '#ffffff', 0.4), mix(ink, '#000000', 0.3))
  g.restore()
}

/** Where the picture's scene is on a card: its middle from the card's own, and how large one of its units is (mm). */
export const PICTURE_ON_CARD = { x: PICTURE.x + PICTURE.w / 2 - CARD_W / 2, y: PICTURE.y + PICTURE.h / 2 - CARD_H / 2, unit: PICTURE.h / SCENE.h }

/** The minions, in the order of SKILL_KEYS: each one's picture alone, its scene filling the canvas (the layers after SKILL_FACES). */
export const MINIONS = SKILL_KEYS.filter((k) => SKILLS[k].kind === 'minion')
export const MINION_ART = MINIONS.map((skill) => (g: G, w: number, h: number) => {
  g.save()
  g.scale(w / SCENE.w, h / SCENE.h)
  street(g, SKILLS[skill].kind, seeded(SKILL_KEYS.indexOf(skill) * 13 + 5), 0, SCENE.w)
  PICTURES[skill](g)
  g.restore()
})

/** Every skill card's face, in the order of SKILL_KEYS: the layers after the playing cards' (src/cards/props.ts, FaceLayers). */
export const SKILL_FACES = SKILL_KEYS.map((skill) => (g: G, w: number, h: number) => paintSkill(g, skill, w, h))

/** The size of the trap's alarm picture, in its own units (16:9). */
const ALARM = { w: 160, h: 90 }

/** Where the photo of the trap for the banner is, once there is one (a clear PNG, the trap and its grass only). */
export const TRAP_ALARM_SRC = '/cards/gandengyan/trap-alarm.png'

/**
 * The banner a sprung trap is announced with, a cut-out on a clear canvas: a steel jaw trap lying open in tufts of
 * grass (`photo`, TRAP_ALARM_SRC once loaded; drawn here till then), and 陷阱！ in white with a thick black edge over
 * its upper left. To fit a canvas of w × h px.
 */
export function paintTrapAlarm(g: G, w: number, h: number, photo?: HTMLImageElement | ImageBitmap) {
  const s = Math.min(w / ALARM.w, h / ALARM.h)
  g.save()
  g.clearRect(0, 0, w, h)
  g.translate((w - ALARM.w * s) / 2, (h - ALARM.h * s) / 2)
  g.scale(s, s)
  if (photo) {
    const k = Math.min(ALARM.w / photo.width, ALARM.h / photo.height)
    g.drawImage(photo, (ALARM.w - photo.width * k) / 2, (ALARM.h - photo.height * k) / 2, photo.width * k, photo.height * k)
  } else drawnTrap(g)
  // The words, over its upper left, whichever it is.
  g.font = `900 30px ${FONT}`
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.lineJoin = 'round'
  g.lineWidth = 5
  g.strokeStyle = '#000000'
  g.strokeText('陷阱！', 64, 34)
  g.fillStyle = WHITE
  g.fillText('陷阱！', 64, 34)
  g.restore()
}

/** The trap and its grass drawn, till there is a photo. */
function drawnTrap(g: G) {
  const cx = 98
  const floor = 58
  // Grass, behind the trap.
  const rnd = seeded(41)
  const tuft = (x: number, y: number, tall: number) => {
    for (let k = 0; k < 7; k++) {
      const lean = (k - 3) * 0.9 + (rnd() - 0.5) * 1.2
      const top = tall * (0.6 + rnd() * 0.4)
      const fill = g.createLinearGradient(0, y, 0, y - top)
      fill.addColorStop(0, '#14532d')
      fill.addColorStop(1, k % 2 ? '#4ade80' : '#22c55e')
      g.fillStyle = fill
      g.beginPath()
      g.moveTo(x + (k - 3) * 0.7 - 0.6, y)
      g.quadraticCurveTo(x + (k - 3) * 0.7 + lean * 0.4, y - top * 0.6, x + (k - 3) * 0.7 + lean, y - top)
      g.quadraticCurveTo(x + (k - 3) * 0.7 + lean * 0.4 + 0.5, y - top * 0.5, x + (k - 3) * 0.7 + 0.6, y)
      g.closePath()
      g.fill()
    }
  }
  tuft(cx - 24, floor - 14, 8)
  tuft(cx + 22, floor - 15, 9)
  tuft(cx + 47, floor - 6, 10)
  const steel = (y0: number, y1: number) => {
    const gr = g.createLinearGradient(0, y0, 0, y1)
    gr.addColorStop(0, '#e2e8f0')
    gr.addColorStop(0.45, '#64748b')
    gr.addColorStop(1, '#1e293b')
    return gr
  }
  // The open jaws lie flat as a ring on the ground, seen from a little above; their teeth stand up all round.
  const rx = 38
  const ry = 15
  const cy = floor
  const teeth = 22
  const tooth = (k: number) => {
    const a = (k / teeth) * Math.PI * 2
    const x = cx + Math.cos(a) * rx
    const y = cy + Math.sin(a) * ry
    const lean = -Math.cos(a) * 0.9
    const fill = g.createLinearGradient(x, y, x, y - 8)
    fill.addColorStop(0, '#64748b')
    fill.addColorStop(0.6, '#cbd5e1')
    fill.addColorStop(1, '#ef4444')
    shape(g, [x - 1.6, y, x + 1.6, y, x + lean, y - 8], fill)
  }
  const back = (k: number) => Math.sin((k / teeth) * Math.PI * 2) < 0
  // The springs, out to each side.
  for (const side of [-1, 1]) {
    const x0 = cx + side * (rx + 2)
    g.fillStyle = steel(cy - 1.6, cy + 1.6)
    g.beginPath()
    g.roundRect(side < 0 ? x0 - 22 : x0, cy - 1.4, 22, 2.8, 1.4)
    g.fill()
    for (let k = 0; k < 6; k++) arc(g, x0 + side * (3 + k * 3), cy, 1.9, 0, Math.PI * 2, 0.6, '#94a3b8')
  }
  // The far half of the ring and its teeth, the pan in the middle, then the near half and its teeth.
  for (let k = 0; k < teeth; k++) if (back(k)) tooth(k)
  g.lineWidth = 2.6
  g.strokeStyle = steel(cy - ry, cy)
  g.beginPath()
  g.ellipse(cx, cy, rx, ry, 0, Math.PI, Math.PI * 2)
  g.stroke()
  g.fillStyle = steel(cy - 3, cy + 2)
  g.beginPath()
  g.ellipse(cx, cy, 10, 3, 0, 0, Math.PI * 2)
  g.fill()
  line(g, [cx - 10, cy, cx - rx, cy], 1, '#475569')
  line(g, [cx + 10, cy, cx + rx, cy], 1, '#475569')
  g.lineWidth = 2.6
  g.strokeStyle = steel(cy, cy + ry)
  g.beginPath()
  g.ellipse(cx, cy, rx, ry, 0, 0, Math.PI)
  g.stroke()
  g.lineWidth = 0.5
  g.strokeStyle = 'rgba(248,250,252,0.6)'
  g.beginPath()
  g.ellipse(cx, cy - 0.8, rx - 0.5, ry - 0.5, 0, 0.15, Math.PI - 0.15)
  g.stroke()
  for (let k = 0; k < teeth; k++) if (!back(k)) tooth(k)
  // Grass in front of it.
  tuft(cx - 41, floor + 8, 8)
  tuft(cx + 4, floor + 17, 7)
  tuft(cx + 39, floor + 13, 9)
}
