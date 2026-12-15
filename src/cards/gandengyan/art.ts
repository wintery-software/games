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
import { RARITY_NAME, SKILL_KEYS, SKILL_KIND_NAME, SKILLS, type Rarity, type SkillKey, type SkillKind } from './skills'

type G = CanvasRenderingContext2D

/** Each kind's ink: a spell's cyan, a minion's orange, a secret's magenta. */
export const SKILL_INK: Record<SkillKind, string> = { spell: '#22d3ee', minion: '#fb923c', secret: '#e879f9' }
/** The sky behind each kind's picture, from its top to the street. */
const SKY: Record<SkillKind, [string, string]> = { spell: ['#07122b', '#0e4a63'], minion: ['#170f2e', '#6b2f3a'], secret: ['#150a2e', '#56207a'] }
const STOCK = '#0b1020'
const WHITE = '#f8fafc'
const INK = '#0b1020'
const YELLOW = '#fde047'
const RED = '#fb7185'
const FONT = '"Noto Sans SC", "PingFang SC", "Microsoft YaHei", sans-serif'
/** Energy's colour, on a card's cost and on the page. */
export const ENERGY_INK = '#fde047'
/** The energy crystal's lines and lightning, on ENERGY_INK. */
const ENERGY_DEEP = '#f59e0b'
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

/** A broom: its handle from (x0, y0) down to its head at (x1, y1). */
function broom(g: G, x0: number, y0: number, x1: number, y1: number, size: number) {
  line(g, [x0, y0, x1, y1], size * 0.16, '#d6a45c')
  const deg = (Math.atan2(y1 - y0, x1 - x0) * 180) / Math.PI - 90
  turned(g, x1, y1, deg, () => {
    box(g, x1 - size * 0.55, y1 - size * 0.1, size * 1.1, size * 0.3, size * 0.08, '#b45309')
    shape(g, [x1 - size * 0.55, y1 + size * 0.18, x1 + size * 0.55, y1 + size * 0.18, x1 + size * 0.75, y1 + size, x1 - size * 0.75, y1 + size], YELLOW)
    for (const k of [-0.36, -0.12, 0.12, 0.36]) line(g, [x1 + size * k, y1 + size * 0.35, x1 + size * k * 1.3, y1 + size * 0.9], size * 0.05, '#ca8a04')
  })
}

/** A paper cup with its lid. */
function cup(g: G, x: number, y: number, s: number) {
  shape(g, [x - s * 0.42, y - s, x + s * 0.42, y - s, x + s * 0.32, y, x - s * 0.32, y], WHITE)
  box(g, x - s * 0.5, y - s * 1.14, s, s * 0.2, s * 0.06, '#94a3b8')
  box(g, x - s * 0.37, y - s * 0.66, s * 0.74, s * 0.3, 0, '#b45309')
}

// The pictures: each in a scene SCENE.w by SCENE.h, the street's pavement GROUND down it.

const PICTURES: Record<SkillKey, (g: G) => void> = {
  // 需求变更: still at the desk under the moon, the screen full again.
  scopeCreep(g) {
    disc(g, 34.5, 8, 4, '#fef9c3')
    disc(g, 36.2, 6.8, 3.6, SKY.spell[0])
    bean(g, 14, 30.5, 15, WHITE, { eyes: 'shut', left: 20, right: 20, legs: false })
    box(g, 4, 27.5, 35, 2, 0.6, '#1e293b')
    box(g, 6, 29.5, 1.6, 3.5, 0, '#1e293b')
    box(g, 35.4, 29.5, 1.6, 3.5, 0, '#1e293b')
    box(g, 21, 15.5, 13, 9.5, 1, '#1e293b')
    box(g, 22, 16.5, 11, 7.5, 0.5, '#67e8f9')
    for (const [y, w] of [
      [18.2, 7],
      [20, 9],
      [21.8, 5],
    ])
      line(g, [23.2, y, 23.2 + w, y], 0.5, '#0e7490')
    box(g, 26.6, 25, 1.8, 2.5, 0, '#1e293b')
    for (const y of [26.6, 25.7, 24.8]) box(g, 5.5, y, 5.5, 0.8, 0.15, WHITE)
    cup(g, 18.5, 27.5, 2.6)
  },
  // 甩锅: the wok thrown at the next player.
  blame(g) {
    bean(g, 8.5, GROUND, 14, WHITE, { left: 70, right: -35 })
    speed(g, 21, 15.5, 9, -14, 'rgba(248,250,252,0.7)')
    turned(g, 27, 14, -18, () => {
      g.beginPath()
      g.ellipse(27, 14, 6.2, 4.6, 0, 0, Math.PI)
      g.fillStyle = '#111827'
      g.fill()
      box(g, 20.4, 13.1, 13.2, 1.1, 0.5, '#475569')
      line(g, [33, 13.6, 38.4, 12.6], 1.3, '#111827')
    })
    bean(g, 37, GROUND, 11, '#22d3ee', { eyes: 'wide', left: -50, right: -50, look: -1 })
  },
  // 调头: the sign for a turn back.
  reverse(g) {
    line(g, [13, 31, 13, 15.5], 4.6, WHITE)
    arc(g, 21, 15.5, 8, Math.PI, 0, 4.6, WHITE)
    line(g, [29, 15.5, 29, 22], 4.6, WHITE)
    shape(g, [22.4, 21.2, 35.6, 21.2, 29, 30], WHITE)
    for (const y of [9, 15, 21, 27]) line(g, [39.5, y, 39.5, y + 2.6], 0.7, YELLOW)
  },
  // 已读不回: asleep on the sofa, the message read.
  leftOnRead(g) {
    box(g, 6, 24, 30, 7, 2, '#155e75')
    box(g, 4, 19.5, 5, 11.5, 2, '#0e7490')
    box(g, 33, 19.5, 5, 11.5, 2, '#0e7490')
    box(g, 7.5, 31, 1.6, 2, 0, '#083344')
    box(g, 32.9, 31, 1.6, 2, 0, '#083344')
    box(g, 9.5, 20.5, 6.5, 4, 1.6, WHITE)
    turned(g, 20, 23.5, -90, () => bean(g, 20, 32.5, 17, WHITE, { eyes: 'shut', arms: false, legs: false }))
    box(g, 18.5, 20.2, 14.5, 7.6, 2.2, '#22d3ee')
    box(g, 18.5, 20.2, 3, 7.6, 1.5, '#a5f3fc')
    word(g, 'Z', 13, 14.5, 3.6, WHITE)
    word(g, 'Z', 9, 10.5, 4.6, WHITE)
    word(g, 'Z', 4, 5.8, 5.8, WHITE)
    // The phone, on the arm of the sofa: the message read.
    turned(g, 34, 12, 12, () => {
      box(g, 29.5, 3.5, 9, 16, 1.6, '#1e293b')
      box(g, 30.3, 4.6, 7.4, 13.6, 1, '#0f172a')
      box(g, 30.9, 6.2, 5.6, 3.4, 1, '#e2e8f0')
      box(g, 31.9, 11, 5.2, 3.4, 1, '#22d3ee')
      word(g, '已读', 34.3, 16.6, 2.3, '#94a3b8', 600)
    })
  },
  // 开后门: the barrier lifted, and through.
  backdoor(g) {
    box(g, 6, 20, 4, 13, 0.8, '#334155')
    box(g, 6.6, 21, 2.8, 2.8, 1.4, '#4ade80')
    turned(g, 8, 21.5, -38, () => {
      box(g, 8, 20.3, 30, 2.4, 1.2, WHITE)
      for (let x = 11; x < 37; x += 6.5) box(g, x, 20.3, 3.2, 2.4, 0, RED)
    })
    bean(g, 26, GROUND, 14, WHITE, { left: 30, right: -40, look: 1 })
    speed(g, 16.5, 26.5, 5, 0, 'rgba(248,250,252,0.6)')
  },
  // 降本增效: swept off the street.
  costCutting(g) {
    arc(g, 30, 34, 21, 1.03 * Math.PI, 1.3 * Math.PI, 0.7, 'rgba(248,250,252,0.65)')
    arc(g, 30, 34, 17, 1.03 * Math.PI, 1.26 * Math.PI, 0.7, 'rgba(248,250,252,0.45)')
    broom(g, 38, 4, 26, 24.5, 6.4)
    turned(g, 12, 24, -50, () => bean(g, 12, 28, 9, '#fb923c', { eyes: 'cross', left: -30, right: -30 }))
    turned(g, 6.5, 13.5, 35, () => bean(g, 6.5, 17, 7.5, '#e879f9', { eyes: 'cross', left: -30, right: -30 }))
    for (const [x, y, r] of [
      [18, 30.5, 1.5],
      [15.5, 31.6, 1.1],
      [20.5, 31.8, 0.9],
    ])
      disc(g, x, y, r, 'rgba(248,250,252,0.35)')
  },
  // 实名举报: a secret torn in two.
  report(g) {
    turned(g, 15.5, 19, -12, () => {
      g.save()
      shape(g, [7.5, 7, 21.5, 7, 18.5, 12, 22, 17, 18, 22, 21.5, 27, 19.5, 31, 7.5, 31], '#a21caf')
      g.clip()
      word(g, '?', 21, 19.5, 15, WHITE)
      g.restore()
    })
    turned(g, 28.5, 19, 12, () => {
      g.save()
      shape(g, [24.5, 7, 36.5, 7, 36.5, 31, 22.5, 31, 24.5, 27, 21, 22, 25, 17, 21.5, 12], '#a21caf')
      g.clip()
      word(g, '?', 23.5, 19.5, 15, WHITE)
      g.restore()
    })
    spark(g, 22, 6.5, 3, YELLOW, 6)
    spark(g, 22, 31.5, 2.4, YELLOW, 6)
  },
  // 全员轮岗: everyone's hand to the next, round and round.
  rotation(g) {
    arc(g, 21.5, 19.5, 11.5, 0, Math.PI * 2, 0.7, 'rgba(248,250,252,0.25)')
    for (const [deg, c] of [
      [-90, '#22d3ee'],
      [30, '#fb923c'],
      [150, '#e879f9'],
    ] as const) {
      const a = (deg * Math.PI) / 180
      const x = 21.5 + Math.cos(a) * 11.5
      const y = 19.5 + Math.sin(a) * 11.5
      bean(g, x, y + 5, 10, c, { left: -20, right: -20, legs: false })
      // The cards they hand on, along the ring.
      const b = a + 1.05
      turned(g, 21.5 + Math.cos(b) * 11.5, 19.5 + Math.sin(b) * 11.5, deg + 150, () => smallCard(g, 21.5 + Math.cos(b) * 11.5, 19.5 + Math.sin(b) * 11.5, 3.4))
      const e = a + 1.6
      const ex = 21.5 + Math.cos(e) * 11.5
      const ey = 19.5 + Math.sin(e) * 11.5
      turned(g, ex, ey, deg + 180, () => shape(g, [ex - 1.6, ey - 1.8, ex + 1.6, ey, ex - 1.6, ey + 1.8], WHITE))
    }
  },

  // 断舍离: the lowest cards, into the bin.
  declutter(g) {
    const b = bean(g, 12, GROUND, 18, '#22d3ee', { left: 50, right: -40 })
    shape(g, [27, 21, 38, 21, 37, 33, 28, 33], '#475569')
    box(g, 26.2, 19.6, 12.6, 2, 0.8, '#64748b')
    for (const x of [30, 32.5, 35]) line(g, [x, 23.5, x, 31], 0.4, '#334155')
    for (const [x, y, deg, n] of [
      [22, 11, -20, '3'],
      [28, 9, 15, '4'],
    ] as const)
      turned(g, x, y, deg, () => {
        smallCard(g, x, y, 5.6)
        word(g, n, x, y + 0.3, 4.4, INK)
      })
    arc(g, 27, 21, 9, 1.15 * Math.PI, 1.45 * Math.PI, 0.5, 'rgba(248,250,252,0.6)')
    box(g, b.right.x - 1.4, b.right.y - 1.4, 2.8, 2.8, 1.4, '#22d3ee')
  },
  // 毕业季: the box of things from the desk, and out.
  layoff(g) {
    box(g, 29, 6, 11, 5, 1, '#16a34a')
    word(g, 'EXIT', 34.5, 8.6, 3.2, WHITE, 800)
    box(g, 30, 12, 9, 21, 0.6, '#1e293b')
    box(g, 31, 13, 7, 20, 0.4, '#334155')
    disc(g, 36.6, 23, 0.5, '#94a3b8')
    const b = bean(g, 16, GROUND, 18, '#94a3b8', { eyes: 'shut', left: 5, right: 5 })
    // The box held in front, with a plant and a mug in it.
    line(g, [13, 12, 11.5, 7], 0.7, '#16a34a')
    for (const [x, y, deg] of [
      [10.6, 7.6, -40],
      [12.6, 8.8, 30],
      [11.2, 5.4, 10],
    ] as const)
      turned(g, x, y, deg, () => {
        g.beginPath()
        g.ellipse(x, y, 1.6, 0.8, 0, 0, Math.PI * 2)
        g.fillStyle = '#4ade80'
        g.fill()
      })
    cup(g, 19.5, 13.5, 3)
    box(g, 8, 12.5, 16, 8, 0.6, '#d6a45c')
    line(g, [8, 15, 24, 15], 0.4, '#a16207')
    box(g, b.left.x - 1.4, 17, 2.8, 2.8, 1.4, '#94a3b8')
    box(g, b.right.x - 1.4, 17, 2.8, 2.8, 1.4, '#94a3b8')
  },
  // 跳槽: from one desk to the next, in one jump.
  jobHop(g) {
    for (const x of [2, 32]) {
      box(g, x, 25, 10, 1.4, 0.4, '#475569')
      box(g, x + 1, 26.4, 1.2, 6.6, 0, '#334155')
      box(g, x + 7.8, 26.4, 1.2, 6.6, 0, '#334155')
      box(g, x + 2.5, 18.5, 5, 6.5, 0.6, '#1e293b')
    }
    box(g, 35, 19.5, 4, 4.5, 0.4, '#fde047')
    word(g, '¥', 37, 21.8, 3.4, INK, 800)
    g.setLineDash([0.8, 1.2])
    g.beginPath()
    g.moveTo(9, 17)
    g.quadraticCurveTo(21.5, -6, 35, 15)
    g.strokeStyle = 'rgba(248,250,252,0.55)'
    g.lineWidth = 0.5
    g.stroke()
    g.setLineDash([])
    turned(g, 22, 12, 20, () => bean(g, 22, 19, 13, '#22d3ee', { eyes: 'wide', left: -60, right: -60 }))
  },
  // 00后: the coffee run, already off home.
  zoomer(g) {
    const b = bean(g, 20, GROUND, 17, '#a3e635', { left: 18, right: 18 })
    line(g, [16.6, 21.5, 20, 25.5, 23.4, 21.5], 0.5, '#1e293b')
    box(g, 18.6, 25, 2.8, 3.4, 0.4, WHITE)
    box(g, 19.2, 25.8, 1.6, 0.8, 0.2, '#38bdf8')
    box(g, 26, b.right.y - 0.4, 12, 1.2, 0.5, '#475569')
    for (const x of [28.6, 32, 35.4]) cup(g, x, b.right.y - 0.4, 3.2)
    box(g, 6, 22.5, 6.5, 8, 0.6, '#cbd5e1')
    box(g, 7, 20.5, 6.5, 8, 0.6, WHITE)
    for (const y of [22.3, 24, 25.7]) line(g, [8.2, y, 12.2, y], 0.4, '#94a3b8')
  },
  // 保安大爷: in front of the others.
  guard(g) {
    bean(g, 9, GROUND, 9, '#fde047', { eyes: 'wide', look: 1 })
    const b = bean(g, 22, GROUND, 24, '#60a5fa', { left: 60, right: 5 })
    g.beginPath()
    g.ellipse(22, b.top + 3.6, 7.2, 4.6, 0, Math.PI, 0)
    g.fillStyle = '#1e3a8a'
    g.fill()
    box(g, 14.2, b.top + 3, 15.6, 1.4, 0.4, '#172554')
    box(g, 21.5, b.top + 4, 10, 1.3, 0.6, '#172554')
    disc(g, 22, b.top + 1.4, 1, YELLOW)
    // The shield.
    g.beginPath()
    g.moveTo(27, 17.5)
    g.lineTo(39, 17.5)
    g.lineTo(39, 25)
    g.quadraticCurveTo(39, 30.5, 33, 32.5)
    g.quadraticCurveTo(27, 30.5, 27, 25)
    g.closePath()
    g.fillStyle = WHITE
    g.fill()
    g.save()
    g.clip()
    g.fillStyle = '#60a5fa'
    g.fillRect(32.1, 16, 1.8, 18)
    g.fillRect(26, 22.4, 14, 1.8)
    g.restore()
  },
  // 监工: the stopwatch held out.
  overseer(g) {
    const b = bean(g, 15, GROUND, 21, '#f87171', { eyes: 'shades', left: 62, right: -12 })
    const x = b.right.x + 6
    const y = b.right.y - 4
    box(g, x - 1.2, y - 8.6, 2.4, 2.4, 0.5, '#cbd5e1')
    disc(g, x, y, 6.6, '#cbd5e1')
    disc(g, x, y, 5.6, WHITE)
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2
      line(g, [x + Math.cos(a) * 4.3, y + Math.sin(a) * 4.3, x + Math.cos(a) * 4.9, y + Math.sin(a) * 4.9], 0.35, INK)
    }
    line(g, [x, y, x, y - 4], 0.6, INK)
    line(g, [x, y, x + 2.8, y + 1.2], 0.6, RED)
    disc(g, x, y, 0.6, INK)
    for (const [dx, dy] of [
      [-7.8, -5],
      [7.6, -6.4],
    ])
      line(g, [x + dx, y + dy, x + dx * 1.25, y + dy * 1.25], 0.6, WHITE)
  },
  // 复读机: the same thing, again and again.
  repeater(g) {
    const b = bean(g, 12, GROUND, 19, '#c084fc', { left: 62, right: -12 })
    const x = b.right.x
    const y = b.right.y - 1
    shape(g, [x, y - 1.3, x + 7, y - 4.6, x + 7, y + 4.6, x, y + 1.3], WHITE)
    box(g, x - 1.6, y - 1.3, 2, 2.6, 0.5, '#475569')
    box(g, x + 6.6, y - 5, 1.2, 10, 0.5, '#e2e8f0')
    for (const [r, a] of [
      [4.5, 0.95],
      [8, 0.7],
      [11.5, 0.45],
    ])
      arc(g, x + 6, y, r, -0.28 * Math.PI, 0.28 * Math.PI, 0.9, `rgba(248,250,252,${a})`)
    for (const [bx, by, s, a] of [
      [31, 7, 1, 1],
      [34, 10.5, 0.85, 0.6],
      [36.5, 14, 0.7, 0.35],
    ]) {
      g.globalAlpha = a
      box(g, bx - 5 * s, by - 2.6 * s, 10 * s, 5.2 * s, 1.6 * s, '#c084fc')
      for (const k of [-1, 0, 1]) disc(g, bx + k * 2.4 * s, by, 0.6 * s, WHITE)
      g.globalAlpha = 1
    }
  },
  // 保洁阿姨: a broom and a bucket.
  cleaner(g) {
    const b = bean(g, 18, GROUND, 20, '#2dd4bf', { left: 50, right: 20 })
    broom(g, b.right.x + 1.6, 9, b.right.x + 3.4, 26.5, 5.6)
    box(g, b.right.x - 0.4, b.right.y - 1.3, 3.2, 2.6, 1.3, '#2dd4bf')
    shape(g, [4.5, 26, 12, 26, 11, 33, 5.5, 33], '#38bdf8')
    box(g, 4, 25.2, 8.5, 1.4, 0.6, '#7dd3fc')
    arc(g, 8.25, 25.6, 3.6, Math.PI, 0, 0.5, '#cbd5e1')
    spark(g, 36.5, 9, 2.6, WHITE, 4)
    spark(g, 6, 12.5, 1.8, WHITE, 4)
  },
  // 摸鱼达人: fishing off the pavement's edge.
  slacker(g) {
    const b = bean(g, 12, GROUND, 18, '#fde047', { eyes: 'shut', left: 30, right: -10 })
    line(g, [b.right.x - 1, b.right.y + 1.5, 36, 6], 0.7, '#d6a45c')
    g.beginPath()
    g.moveTo(36, 6)
    g.quadraticCurveTo(40, 14, 35, 22)
    g.strokeStyle = 'rgba(248,250,252,0.7)'
    g.lineWidth = 0.3
    g.stroke()
    // The fish, on the hook.
    turned(g, 34.5, 25.5, 70, () => {
      g.beginPath()
      g.ellipse(34.5, 25.5, 3.6, 1.9, 0, 0, Math.PI * 2)
      g.fillStyle = '#22d3ee'
      g.fill()
      shape(g, [37.6, 25.5, 40, 23.6, 40, 27.4], '#22d3ee')
      disc(g, 32.6, 25, 0.45, INK)
    })
    for (const [x, y] of [
      [31, 27.5],
      [39, 29],
    ])
      arc(g, x, y, 0.9, 0, Math.PI * 2, 0.35, 'rgba(248,250,252,0.5)')
  },
  // 删库程序员: the laptop left burning, and off.
  rogueCoder(g) {
    box(g, 4, 23.5, 15, 1.2, 0.5, '#94a3b8')
    shape(g, [6, 23.5, 17, 23.5, 15.6, 13.5, 7.4, 13.5], '#1e293b')
    box(g, 8, 14.6, 7, 7.6, 0.4, '#0f172a')
    word(g, 'rm -rf', 11.5, 17, 1.9, '#4ade80', 600)
    word(g, '/', 11.5, 19.8, 2.6, '#4ade80', 700)
    for (const [x, h] of [
      [7.5, 7],
      [11.5, 10],
      [15.5, 6.5],
    ]) {
      shape(g, [x - 2.4, 13.6, x, 13.6 - h, x + 2.4, 13.6], '#fb923c')
      shape(g, [x - 1.2, 13.6, x, 13.6 - h * 0.55, x + 1.2, 13.6], YELLOW)
    }
    bean(g, 32, GROUND, 16, '#fb923c', { eyes: 'wide', left: -30, right: 40, look: 1 })
    speed(g, 25.5, 22, 6, 0, 'rgba(248,250,252,0.6)')
  },
  // 甩手掌柜: nothing to pay with, and no hurry.
  handsOff(g) {
    box(g, 5, 28.5, 10, 4.5, 2, '#475569')
    turned(g, 19, 27, -62, () => bean(g, 19, 37, 20, '#94a3b8', { eyes: 'shut', left: -75, right: 80 }))
    // A wallet, open and empty.
    turned(g, 34, 14, 14, () => {
      box(g, 27.5, 9.5, 13, 9, 1.2, '#78350f')
      box(g, 28.6, 10.6, 10.8, 3, 0.6, '#0b1020')
      line(g, [34, 9.5, 34, 18.5], 0.4, '#451a03')
    })
    for (const [x, y] of [
      [29.5, 22],
      [34.5, 24.5],
      [38, 21.5],
    ])
      arc(g, x, y, 1.1, 0, Math.PI * 2, 0.4, 'rgba(248,250,252,0.4)')
  },

  // 董事长: in the big chair, everything paid for.
  chairman(g) {
    box(g, 9.5, 4.5, 24, 24, 6, '#7c2d12')
    box(g, 11, 6, 21, 21, 5, '#9a3412')
    for (const x of [15, 21.5, 28]) for (const y of [10, 16]) disc(g, x, y, 0.6, '#7c2d12')
    box(g, 6, 18, 5.5, 10, 2.4, '#7c2d12')
    box(g, 31.5, 18, 5.5, 10, 2.4, '#7c2d12')
    box(g, 8, 27, 27, 4, 1.6, '#9a3412')
    box(g, 20.5, 31, 2, 2, 0, '#334155')
    bean(g, 21.5, 29, 20, '#fbbf24', { eyes: 'shades', left: 20, right: 20, legs: false })
    for (const [x, y, r] of [
      [5, 8, 2.4],
      [38, 6, 2],
      [39, 14, 1.4],
    ])
      spark(g, x, y, r, YELLOW, 4)
  },
  // 突击检查: caught in the torch's light.
  spotCheck(g) {
    shape(g, [9.5, 8.2, 41, 22, 41, 33, 16, 33], 'rgba(253,224,71,0.28)')
    turned(g, 7, 7, 32, () => {
      box(g, 0.5, 5, 7.5, 4, 1, '#334155')
      shape(g, [8, 5, 11.5, 3.4, 11.5, 10.6, 8, 9], '#64748b')
      box(g, 11.2, 3.2, 1, 7.6, 0.4, YELLOW)
    })
    bean(g, 28, GROUND, 15, '#e879f9', { eyes: 'wide', left: -55, right: -55, look: -1 })
    for (const [x, y] of [
      [20, 16.5],
      [36.5, 16.5],
    ])
      line(g, [x, y, x + (x < 28 ? -1.6 : 1.6), y - 2], 0.6, WHITE)
    line(g, [28, 14.2, 28, 11.8], 0.6, WHITE)
  },
  // 强迫症: one of them is not straight.
  oddity(g) {
    line(g, [3, 11.2, 40, 11.2], 0.3, 'rgba(248,250,252,0.35)')
    line(g, [3, 26.8, 40, 26.8], 0.3, 'rgba(248,250,252,0.35)')
    const cards: [number, string, number][] = [
      [7.5, '3', 0],
      [17, '5', 0],
      [26.5, '7', 13],
      [36, '9', 0],
    ]
    for (const [x, n, deg] of cards)
      turned(g, x, 19, deg, () => {
        smallCard(g, x, 19, 8.2, deg ? '#fbcfe8' : WHITE)
        word(g, n, x, 19.4, 7, deg ? '#be185d' : INK)
      })
    arc(g, 26.5, 19, 8.6, -0.72 * Math.PI, -0.3 * Math.PI, 0.5, '#f472b6')
    shape(g, [31.9, 11.2, 31.4, 13.6, 29.6, 12], '#f472b6')
  },
  // 一票否决: the bomb stamped 否.
  veto(g) {
    bomb(g, 15, 22, 8)
    box(g, 10.4, 19.6, 9.2, 4.8, 0.8, '#0b1020')
    word(g, '0:01', 15, 22.1, 3.2, RED)
    // The stamp, coming down, and its mark.
    turned(g, 29, 21, -12, () => {
      arc(g, 29, 21, 6.4, 0, Math.PI * 2, 1.2, RED)
      word(g, '否', 29, 21.3, 8, RED, 800)
    })
    box(g, 33, 3, 4.4, 7, 1.6, '#7f1d1d')
    box(g, 30.6, 9.6, 9.2, 2.6, 0.8, '#b91c1c')
  },
  // 原样退回: back the way it came.
  returnToSender(g) {
    turned(g, 30, 18, 10, () => {
      box(g, 26.6, 4.5, 6.8, 27, 1.4, '#f5d0fe')
      box(g, 27.6, 5.5, 4.8, 25, 0.9, '#a5f3fc')
      line(g, [28.6, 12, 31.4, 8], 0.5, 'rgba(248,250,252,0.9)')
      line(g, [28.6, 16, 31.4, 12], 0.5, 'rgba(248,250,252,0.9)')
    })
    line(g, [4, 9, 25.6, 17], 1.5, 'rgba(248,250,252,0.45)')
    line(g, [25.6, 17, 8.5, 27.5], 1.5, WHITE)
    shape(g, [4.4, 30, 10.6, 30, 7.6, 24.6], WHITE)
    spark(g, 26, 17, 3.4, YELLOW, 7)
    bean(g, 38.5, GROUND, 10, '#e879f9', { look: -1 })
  },
  // 截胡: the card taken on the hook.
  ambush(g) {
    line(g, [27, -1, 27, 9], 0.5, '#cbd5e1')
    arc(g, 24.4, 9, 2.6, 0, 0.95 * Math.PI, 0.9, '#e2e8f0')
    shape(g, [21, 7.4, 22.9, 9.6, 20.6, 10.4], '#e2e8f0')
    turned(g, 22.5, 18, -14, () => {
      smallCard(g, 22.5, 18.5, 11.5)
      word(g, 'A', 19.4, 13.6, 3.6, INK)
      // A spade.
      disc(g, 20.9, 19.6, 1.9, INK)
      disc(g, 24.1, 19.6, 1.9, INK)
      shape(g, [18.9, 19.2, 22.5, 14.4, 26.1, 19.2], INK)
      shape(g, [22.5, 19.5, 21.4, 23.4, 23.6, 23.4], INK)
    })
    for (const x of [15.5, 22.5, 29.5]) line(g, [x, 29.5, x, 32], 0.6, 'rgba(248,250,252,0.55)')
    bean(g, 7, GROUND, 11, '#22d3ee', { eyes: 'wide', left: -50, right: -50, look: 1 })
    bean(g, 37.5, GROUND, 11, '#fb923c', { eyes: 'wide', left: -50, right: -50, look: -1 })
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

function number(g: G, n: number, x: number, y: number, ink: string, size: number) {
  g.fillStyle = ink
  g.font = `800 ${size}px Inter, ${FONT}`
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.fillText(String(n), x, y + size * 0.06)
}

/** The cost: an energy crystal, a hexagon with the lightning of the energy icon in it, and the number on that. */
function cost(g: G, x: number, y: number, n: number) {
  const r = BADGE_R + 1
  g.lineJoin = 'round'
  g.fillStyle = STOCK
  g.fill(hexagon(x, y, r + 0.9))
  g.fillStyle = ENERGY_INK
  g.fill(hexagon(x, y, r))
  g.strokeStyle = ENERGY_DEEP
  g.lineWidth = 0.5
  g.stroke(hexagon(x, y, r - 1.3))
  g.fillStyle = ENERGY_DEEP
  g.fill(iconPath(FlashIcon, x, y, r * 2.1))
  number(g, n, x, y, INK, 8)
}

/** A minion's health: a heart (the site's heart icon, filled), the number on it. */
function health(g: G, x: number, y: number, n: number) {
  const heart = iconPath(FavouriteIcon, x, y + 0.4, BADGE_R * 2.5)
  g.lineJoin = 'round'
  g.strokeStyle = STOCK
  g.lineWidth = 1.8
  g.stroke(heart)
  g.fillStyle = HEALTH_INK
  g.fill(heart)
  number(g, n, x, y - 0.2, WHITE, 7)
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
  g.fillStyle = STOCK
  g.fill()
  // A line round the face, in the kind's ink; a legendary card's, a second in gold outside it.
  if (info.rarity === 'legendary') {
    rounded(g, 0.9, 0.9, CARD_W - 1.8, CARD_H - 1.8, CARD_R - 0.4)
    g.strokeStyle = RARITY_INK.legendary
    g.lineWidth = 0.6
    g.stroke()
  }
  rounded(g, 1.9, 1.9, CARD_W - 3.8, CARD_H - 3.8, CARD_R - 1)
  g.strokeStyle = ink
  g.lineWidth = 0.6
  g.stroke()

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
  rounded(g, PICTURE.x, PICTURE.y, PICTURE.w, PICTURE.h, PICTURE.r)
  g.strokeStyle = `${ink}88`
  g.lineWidth = 0.5
  g.stroke()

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
  g.fillStyle = WHITE
  const size = Math.min(10, 46 / name.length)
  g.font = `700 ${size}px ${FONT}`
  g.fillText(info.name, mid, 60.6)
  g.fillStyle = ink
  g.fillRect(mid - 7, 66.4, 14, 0.6)
  g.fillStyle = '#cbd5e1'
  g.font = `500 4.1px ${FONT}`
  const lines = wrap(g, info.text, CARD_W - 12)
  const top = lines.length > 2 ? 71.6 : 73
  lines.forEach((text, i) => g.fillText(text, mid, top + i * 5.5))
  g.restore()
}

/** Every skill card's face, in the order of SKILL_KEYS: the layers after the playing cards' (src/cards/props.ts, FaceLayers). */
export const SKILL_FACES = SKILL_KEYS.map((skill) => (g: G, w: number, h: number) => paintSkill(g, skill, w, h))
