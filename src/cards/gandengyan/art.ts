// The skill cards' faces, printed as the playing cards' are (src/cards/art.ts): the same stock, in millimetres.
// A dark card with a picture over its upper half, in the city's night colours: a spell's cyan, a minion's orange, a
// secret's magenta. Its cost is on the picture's top left corner, a minion's health on its top right; a card held
// in a fan shows only its left edge, so its name is written down that edge too, under the cost. Under the picture,
// all on the card's middle: its rarity and kind, its name, and what it does.
//
// The pictures are flat drawings, each by its own painter (PICTURES): the people in them are plain bean figures.

import { CARD_H, CARD_R, CARD_W, rounded } from '../art'
import { FavouriteIcon, FlashIcon } from '@hugeicons/core-free-icons'
import { seeded } from '@/shared/random'
import { KEYWORDS, RARITY_NAME, SKILL_KEYS, SKILL_KIND_NAME, SKILLS, type Rarity, type SkillKey, type SkillKind } from './skills'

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
export const RARITY_INK: Record<Rarity, string> = { common: '#cbd5e1', rare: '#60a5fa', epic: '#c084fc', legendary: '#fbbf24' }

/** The picture's box on the card (mm). */
const PICTURE = { x: 4, y: 4, w: 55, h: 44, r: 3 }
/** Each picture is drawn in a scene this size (its own units), scaled to the box's height, centred across it; the street's pavement GROUND down it. */
const SCENE = { w: 43, h: 39 }
const GROUND = 33
/** The cost's and the health's discs, centred this far in from the card's corner (mm), and their size. */
export const BADGE_IN = 8.4
const BADGE_R = 6.2

/** Text broken into lines no wider than `maxW`, no line starting with a stop. */
function broken(g: G, text: string, maxW: number) {
  const lines: string[] = []
  let line = ''
  for (const ch of text) {
    if (line && g.measureText(line + ch).width > maxW && !'，。：；、'.includes(ch)) {
      lines.push(line)
      line = ch.trim()
    } else line += ch
  }
  if (line) lines.push(line)
  return lines
}

/** The same in as few lines, as even as they can be: no word or two left alone on the last. */
function wrap(g: G, text: string, maxW: number) {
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

function shape(g: G, points: number[], fill: string) {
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
 * A bean figure standing on (x, foot), `h` tall: a plain round body of one colour, two short legs, two stub arms,
 * two dots for eyes. Its hands' places are given back, to put things in.
 */
function bean(g: G, x: number, foot: number, h: number, colour: string, o: Bean = {}) {
  const w = h * 0.62
  const legs = o.legs === false ? 0 : h * 0.14
  const top = foot - h
  const bottom = foot - legs
  const shoulder = top + h * 0.5
  const hand = (side: 1 | -1, deg: number | undefined) => {
    const a = ((deg ?? 62) * Math.PI) / 180
    const from = { x: x + side * w * 0.42, y: shoulder }
    return { from, to: { x: from.x + side * Math.cos(a) * h * 0.3, y: from.y + Math.sin(a) * h * 0.3 } }
  }
  const l = hand(-1, o.left)
  const r = hand(1, o.right)
  if (legs) {
    line(g, [x - w * 0.2, bottom - 1, x - w * 0.2, foot - h * 0.03], h * 0.13, colour)
    line(g, [x + w * 0.2, bottom - 1, x + w * 0.2, foot - h * 0.03], h * 0.13, colour)
  }
  if (o.arms !== false) {
    line(g, [l.from.x, l.from.y, l.to.x, l.to.y], h * 0.13, colour)
    line(g, [r.from.x, r.from.y, r.to.x, r.to.y], h * 0.13, colour)
  }
  box(g, x - w / 2, top, w, bottom - top, w / 2, colour)
  // Its far side, a shade darker: the body is round.
  g.save()
  rounded(g, x - w / 2, top, w, bottom - top, w / 2)
  g.clip()
  box(g, x + w * 0.2, top - 1, w, h, w / 2, 'rgba(11,16,32,0.16)')
  g.restore()
  const ex = x + (o.look ?? 0) * w * 0.12
  const ey = top + h * 0.3
  const gap = w * 0.19
  const eyes = o.eyes ?? 'open'
  if (eyes === 'shades') {
    box(g, ex - gap - h * 0.09, ey - h * 0.06, gap * 2 + h * 0.18, h * 0.12, h * 0.04, INK)
  } else if (eyes === 'shut') {
    arc(g, ex - gap, ey, h * 0.045, 0.15 * Math.PI, 0.85 * Math.PI, h * 0.03, INK)
    arc(g, ex + gap, ey, h * 0.045, 0.15 * Math.PI, 0.85 * Math.PI, h * 0.03, INK)
  } else if (eyes === 'cross') {
    for (const s of [-1, 1]) {
      const cx = ex + s * gap
      line(g, [cx - h * 0.035, ey - h * 0.035, cx + h * 0.035, ey + h * 0.035], h * 0.028, INK)
      line(g, [cx - h * 0.035, ey + h * 0.035, cx + h * 0.035, ey - h * 0.035], h * 0.028, INK)
    }
  } else if (eyes === 'wide') {
    for (const s of [-1, 1]) {
      disc(g, ex + s * gap, ey, h * 0.065, WHITE)
      disc(g, ex + s * gap, ey, h * 0.03, INK)
    }
  } else {
    disc(g, ex - gap, ey, h * 0.038, INK)
    disc(g, ex + gap, ey, h * 0.038, INK)
  }
  return { left: l.to, right: r.to, top, w }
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

/** A hood over a bean: a pointed cowl from its top, `h` its height. */
function hood(g: G, x: number, top: number, w: number, h: number, fill: string) {
  g.beginPath()
  g.moveTo(x, top - w * 0.45)
  g.quadraticCurveTo(x + w * 0.75, top, x + w * 0.62, top + h)
  g.lineTo(x - w * 0.62, top + h)
  g.quadraticCurveTo(x - w * 0.75, top, x, top - w * 0.45)
  g.fillStyle = fill
  g.fill()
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
    glow(g, 21.5, 22, 18, '#8b5cf6', 0.55)
    arc(g, 21.5, 22, 13, 0, Math.PI * 2, 1.2, ARCANE)
    arc(g, 21.5, 22, 9, 0, Math.PI * 2, 0.6, '#ddd6fe')
    hood(g, 21.5, 14, 9.8, 6.5, '#4c1d95')
    bean(g, 21.5, GROUND, 15, '#c4b5fd', { eyes: 'wide', left: -50, right: -50 })
    hood(g, 21.5, 13.2, 9.8, 4.2, '#5b21b6')
    for (const [x, d] of [
      [4.5, -40],
      [38.5, 40],
    ])
      turned(g, x, 24, d, () => bean(g, x, 28, 7, '#fb923c', { eyes: 'cross', left: -60, right: -60 }))
    spark(g, 14, 12, 2, '#ddd6fe')
    spark(g, 29, 12, 2, '#ddd6fe')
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
    glow(g, 27, 20, 14, FIRE, 0.55)
    box(g, 20, 24, 14, 9, 0.6, '#44403c')
    box(g, 19, 22.5, 16, 2, 0.5, '#57534e')
    flame(g, 27, 22.5, 11)
    turned(g, 25, 16, -20, () => smallCard(g, 25, 16, 3.4, '#fde68a'))
    turned(g, 29.5, 14, 25, () => smallCard(g, 29.5, 14, 3.4, '#fde68a'))
    bean(g, 10, GROUND, 15, '#1e293b', { eyes: 'shut', left: -50, right: -30 })
    hood(g, 10, 18, 10, 9, '#7f1d1d')
    eyes(g, 10, 23, 1.8, 0.55, '#fca5a5')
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
    bean(g, 32, GROUND, 8, '#fde047', { eyes: 'wide', left: -30, right: 40, look: -1 })
    bean(g, 18, GROUND, 18, '#60a5fa', { eyes: 'shades', left: 30, right: 10 })
    box(g, 12.4, 14.2, 11.2, 4, 2, STEEL)
    box(g, 17.4, 11.4, 1.2, 3.6, 0.5, BLOOD)
    shield(g, 25, 15, 11, '#1d4ed8', '#fde047')
    spark(g, 37, 13, 2, YELLOW, 6)
  },
  // 追猎者: a hooded hunter crouched in the dark, its blade drawn.
  stalker(g) {
    glow(g, 20, 22, 12, '#f97316', 0.25)
    bean(g, 20, GROUND, 14, '#334155', { eyes: 'shut', left: 20, right: -20 })
    hood(g, 20, 19, 9.5, 9, '#0f172a')
    eyes(g, 20, 23.5, 1.7, 0.6, '#fb923c')
    line(g, [27, 22, 34, 13], 0.9, STEEL)
    line(g, [26, 21, 28.5, 23.5], 0.9, '#78350f')
    for (const [x, d] of [
      [6, 0],
      [9.5, 1],
      [13, 0],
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
    bean(g, 15, GROUND, 15, '#84cc16', { eyes: 'shades', left: 10, right: -30 })
    box(g, 11, 21.5, 8, 3.6, 1.6, '#334155')
    disc(g, 15, 24.6, 1.4, '#475569')
    g.beginPath()
    g.ellipse(30, 26, 7, 6.5, 0, 0, Math.PI * 2)
    g.fillStyle = '#a16207'
    g.fill()
    line(g, [26, 20.5, 34, 20.5], 0.8, '#713f12')
    for (const [x, y, d] of [
      [28, 17, -20],
      [31.5, 16, 15],
      [36, 10, 40],
    ])
      turned(g, x, y, d, () => smallCard(g, x, y, 3.4))
    line(g, [21, 19, 25, 20.5], 0.7, '#713f12')
  },
  // 幽影行者: a figure steps out of a pool of shadow, more of it trailing behind.
  shadowWalker(g) {
    g.beginPath()
    g.ellipse(14, GROUND, 9, 2, 0, 0, Math.PI * 2)
    g.fillStyle = '#1e1b4b'
    g.fill()
    glow(g, 14, GROUND, 9, '#6366f1', 0.4)
    for (const [x, a] of [
      [10, 0.2],
      [16, 0.4],
    ]) {
      g.globalAlpha = a
      bean(g, x, GROUND, 14, SHADOW, { eyes: 'shut', left: 20, right: 20 })
    }
    g.globalAlpha = 1
    bean(g, 25, GROUND, 14, '#4338ca', { eyes: 'shut', left: 30, right: -10 })
    hood(g, 25, 19, 9.5, 8, '#1e1b4b')
    eyes(g, 25, 23.5, 1.7, 0.6, '#a5b4fc')
    for (const [x, y] of [
      [33, 14],
      [36, 20],
      [31, 9],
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
    for (const x of [6, 13, 30, 37]) flame(g, x, GROUND, 7 + (x % 3) * 2, BLOOD, FIRE)
    const b = bean(g, 21.5, GROUND, 24, '#7f1d1d', { eyes: 'shut', left: -40, right: -40 })
    for (const s of [-1, 1]) {
      g.beginPath()
      g.moveTo(21.5 + s * 4.5, b.top + 2)
      g.quadraticCurveTo(21.5 + s * 11, b.top - 1, 21.5 + s * 9.5, b.top - 7)
      g.quadraticCurveTo(21.5 + s * 8.5, b.top - 1, 21.5 + s * 2, b.top + 3)
      g.fillStyle = '#e7e5e4'
      g.fill()
    }
    shape(g, [16.5, b.top + 0.5, 17, b.top - 3.5, 19.2, b.top - 1.2, 21.5, b.top - 4.5, 23.8, b.top - 1.2, 26, b.top - 3.5, 26.5, b.top + 0.5], '#fbbf24')
    eyes(g, 21.5, b.top + 7, 2.8, 0.9, '#fde047')
    shape(g, [17.5, b.top + 11, 25.5, b.top + 11, 24, b.top + 13, 19, b.top + 13], INK)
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
  // 奇数诅咒: odd numbers turn in a ring of runes round a bean, the curse on it.
  oddCurse(g) {
    glow(g, 21.5, 20, 16, '#d946ef', 0.45)
    runes(g, 21.5, GROUND - 0.5, 14, '#f0abfc', 0.3)
    bean(g, 21.5, GROUND, 13, '#fde047', { eyes: 'cross', left: -50, right: -50 })
    for (const [n, a] of [
      ['1', -2.6],
      ['3', -1.9],
      ['5', -1.2],
      ['7', -0.5],
      ['9', 0.2],
    ] as const) {
      const x = 21.5 + Math.cos(a) * 15
      const y = 16 + Math.sin(a) * 11
      glow(g, x, y, 4, '#e879f9', 0.5)
      word(g, n, x, y, 6, '#fdf4ff', 800)
    }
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

function number(g: G, n: number, x: number, y: number, ink: string, size: number, edge: string) {
  g.font = `800 ${size}px Inter, ${FONT}`
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.lineJoin = 'round'
  g.strokeStyle = edge
  g.lineWidth = size * 0.2
  g.strokeText(String(n), x, y + size * 0.06)
  g.fillStyle = ink
  g.fillText(String(n), x, y + size * 0.06)
}

/** A colour's shades, light to dark, for the faces of a cut stone. */
const CRYSTAL = ['#fefce8', '#fef08a', '#fde047', '#facc15', '#eab308', '#ca8a04']

/**
 * The cost: an energy crystal, cut. A hexagon in six facets round a flat top, each facet the lighter the more it
 * faces up and to the left, a dark rim round it, the number on the top.
 */
function cost(g: G, x: number, y: number, n: number) {
  const r = BADGE_R + 1.2
  g.lineJoin = 'round'
  g.fillStyle = STOCK
  g.fill(hexagon(x, y, r + 0.9))
  const corner = (i: number, k: number) => {
    const a = (Math.PI / 3) * i - Math.PI / 2
    return [x + r * k * Math.cos(a), y + r * k * Math.sin(a)]
  }
  for (let i = 0; i < 6; i++) {
    // How much this facet faces the light, up and to the left: its middle's direction against it.
    const a = (Math.PI / 3) * (i + 0.5) - Math.PI / 2
    const lit = (Math.cos(a - (-0.75 * Math.PI)) + 1) / 2
    const [ax, ay] = corner(i, 1)
    const [bx, by] = corner(i + 1, 1)
    const [cx, cy] = corner(i + 1, 0.58)
    const [dx, dy] = corner(i, 0.58)
    shape(g, [ax, ay, bx, by, cx, cy, dx, dy], CRYSTAL[Math.min(5, Math.round((1 - lit) * 5))])
  }
  const table = g.createLinearGradient(x - r * 0.5, y - r * 0.5, x + r * 0.5, y + r * 0.5)
  table.addColorStop(0, '#fef9c3')
  table.addColorStop(1, '#facc15')
  g.fillStyle = table
  g.fill(hexagon(x, y, r * 0.58))
  g.strokeStyle = '#854d0e'
  g.lineWidth = 0.45
  g.stroke(hexagon(x, y, r))
  g.globalAlpha = 0.35
  g.fillStyle = '#eab308'
  g.fill(iconPath(FlashIcon, x, y, r * 1.25))
  g.globalAlpha = 1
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

/** A colour mixed toward another, by k (0: the first, 1: the second); both #rrggbb. */
function mix(a: string, b: string, k: number) {
  const part = (c: string, i: number) => parseInt(c.slice(1 + i * 2, 3 + i * 2), 16)
  return `#${[0, 1, 2].map((i) => Math.round(part(a, i) + (part(b, i) - part(a, i)) * k).toString(16).padStart(2, '0')).join('')}`
}

/** A skill card's face (rounded corners clear), to fit a canvas of w × h px. */
export function paintSkill(g: G, skill: SkillKey, w: number, h: number) {
  const info = SKILLS[skill]
  const ink = SKILL_INK[info.kind]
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
  // The frame: a band of metal in the kind's ink (a legendary card's in gold), cut so it stands up from the card.
  const metal = info.rarity === 'legendary' ? RARITY_INK.legendary : ink
  bevel(g, 0.5, 0.5, CARD_W - 1, CARD_H - 1, CARD_R - 0.2, 1.8, mix(metal, '#ffffff', 0.55), mix(metal, '#000000', 0.55))
  bevel(g, 2.3, 2.3, CARD_W - 4.6, CARD_H - 4.6, CARD_R - 1.2, 0.35, mix(metal, '#000000', 0.7), mix(metal, '#ffffff', 0.3))

  // The picture: its scene scaled to the box's height, centred across it, the street filling it on both sides.
  g.save()
  rounded(g, PICTURE.x, PICTURE.y, PICTURE.w, PICTURE.h, PICTURE.r)
  g.clip()
  const k = PICTURE.h / SCENE.h
  const across = PICTURE.w / k
  g.translate(PICTURE.x, PICTURE.y)
  g.scale(k, k)
  g.translate((across - SCENE.w) / 2, 0)
  street(g, info.kind, seeded(SKILL_KEYS.indexOf(skill) * 13 + 5), -(across - SCENE.w) / 2, across)
  PICTURES[skill](g)
  g.restore()
  bevel(g, PICTURE.x - 0.6, PICTURE.y - 0.6, PICTURE.w + 1.2, PICTURE.h + 1.2, PICTURE.r + 0.6, 0.9, mix(ink, '#000000', 0.65), mix(ink, '#ffffff', 0.35))

  // On the picture's corners: the cost, and a minion's health.
  cost(g, BADGE_IN, BADGE_IN, info.cost)
  if (info.hp) health(g, CARD_W - BADGE_IN, BADGE_IN, info.hp)
  const name = [...info.name]

  // Under it, on the card's middle: the rarity and the kind, the name, and what it does.
  g.font = `600 3.4px ${FONT}`
  const rarity = RARITY_NAME[info.rarity]
  const kind = SKILL_KIND_NAME[info.kind]
  const gap = 1.6
  const rw = g.measureText(rarity).width
  const kw = g.measureText(kind).width
  const dot = 0.5
  let x = mid - (rw + kw + gap * 2 + dot * 2) / 2
  g.textAlign = 'left'
  g.fillStyle = RARITY_INK[info.rarity]
  g.fillText(rarity, x, 52.6)
  x += rw + gap
  disc(g, x + dot, 52.6, dot, '#475569')
  x += dot * 2 + gap
  g.fillStyle = ink
  g.fillText(kind, x, 52.6)
  g.textAlign = 'center'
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
  // What it does; a keyword it opens with (登场, 遗言) in bold, in the kind's ink.
  g.font = `500 4.1px ${FONT}`
  const keyword = KEYWORDS.find((k) => info.text.startsWith(`${k} `))
  const lines = wrap(g, keyword ? `${keyword}\u3000${info.text.slice(keyword.length + 1)}` : info.text, CARD_W - 12)
  const top = lines.length > 2 ? 71.6 : 73
  lines.forEach((text, i) => {
    const y = top + i * 5.5
    if (i || !keyword) {
      g.fillStyle = '#cbd5e1'
      g.fillText(text, mid, y)
      return
    }
    const rest = text.slice(keyword.length)
    g.font = `800 4.1px ${FONT}`
    const kw = g.measureText(keyword).width
    g.font = `500 4.1px ${FONT}`
    const rw = g.measureText(rest).width
    g.textAlign = 'left'
    g.font = `800 4.1px ${FONT}`
    g.fillStyle = ink
    g.fillText(keyword, mid - (kw + rw) / 2, y)
    g.font = `500 4.1px ${FONT}`
    g.fillStyle = '#cbd5e1'
    g.fillText(rest, mid - (kw + rw) / 2 + kw, y)
    g.textAlign = 'center'
  })
  g.restore()
}

/** Every skill card's face, in the order of SKILL_KEYS: the layers after the playing cards' (src/cards/props.ts, FaceLayers). */
export const SKILL_FACES = SKILL_KEYS.map((skill) => (g: G, w: number, h: number) => paintSkill(g, skill, w, h))
