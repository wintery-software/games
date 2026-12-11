// Draws the table, the balls (each a small 3D sphere that rolls), the cue and the aim line.

import type { Ball } from './physics'
import { BALL_COLORS, CUSHION, FRAME, HEAD_X, FOOT_X, L, POCKETS, R, D, W, cushionPolys, isStripe } from './table'

type Mat = Float64Array // 3×3, row-major, body → world

const FELT = '#0b5f8f'
const CUSHION_TOP = '#0a5683'
const RAIL_A = '#1e293b'
const RAIL_B = '#0b1220'

function hexRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

function identity(): Mat {
  return new Float64Array([1, 0, 0, 0, 1, 0, 0, 0, 1])
}

/** Turns m by `angle` about the unit axis (ax, ay, 0), in world space. */
function rotate(m: Mat, ax: number, ay: number, angle: number) {
  const c = Math.cos(angle)
  const s = Math.sin(angle)
  const t = 1 - c
  // Rotation matrix for axis (ax, ay, 0).
  const r00 = t * ax * ax + c
  const r01 = t * ax * ay
  const r02 = s * ay
  const r10 = t * ax * ay
  const r11 = t * ay * ay + c
  const r12 = -s * ax
  const r20 = -s * ay
  const r21 = s * ax
  const r22 = c
  const o = m.slice()
  for (let j = 0; j < 3; j++) {
    m[j] = r00 * o[j] + r01 * o[3 + j] + r02 * o[6 + j]
    m[3 + j] = r10 * o[j] + r11 * o[3 + j] + r12 * o[6 + j]
    m[6 + j] = r20 * o[j] + r21 * o[3 + j] + r22 * o[6 + j]
  }
}

function orthonormalize(m: Mat) {
  // Columns are the body axes in world space.
  let x = [m[0], m[3], m[6]]
  let n = Math.hypot(x[0], x[1], x[2])
  x = x.map((v) => v / n)
  let y = [m[1], m[4], m[7]]
  const d = x[0] * y[0] + x[1] * y[1] + x[2] * y[2]
  y = y.map((v, i) => v - d * x[i])
  n = Math.hypot(y[0], y[1], y[2])
  y = y.map((v) => v / n)
  const z = [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]]
  m[0] = x[0]; m[3] = x[1]; m[6] = x[2]
  m[1] = y[0]; m[4] = y[1]; m[7] = y[2]
  m[2] = z[0]; m[5] = z[1]; m[8] = z[2]
}

type Sprite = { canvas: HTMLCanvasElement; dirty: boolean; m: Mat; turns: number }

/**
 * A ball in a pocket: where it is and how it moves (mm, mm/s), its hole (centre and radius), how far
 * down it has dropped (0 on the felt, 1 at the bottom), and, once down, the way to its pipe.
 */
export type Sinking = { n: number; x: number; y: number; vx: number; vy: number; px: number; py: number; r: number; depth: number; t: number; out: { x: number; y: number } | null }

export type Scene = {
  balls: Ball[]
  sinking: Sinking[]
  aim: number | null
  power: number
  /** Extra pull while the cue strikes, mm; negative is forward. */
  stroke: number
  /** 0–1: the cue fades in and out. */
  cueAlpha: number
  /** Where the cue ball stood when the cue struck it: the cue stays there as it fades. */
  cueAt?: { x: number; y: number } | null
  guide: boolean
  /** With the guide: the object ball's line and the cue ball's line off it. */
  assist?: boolean
  /** Cue ball can be moved: draw a ring. */
  hand: boolean
  /** Placing is limited to behind the head string. */
  kitchen: boolean
  time: number
  /** How the device leans from how it is held, on screen axes (-1..1; see glass-tilt.ts): the lamp seems to move to the side that rose. */
  tilt?: { x: number; y: number }
}

/** The lamp, on screen axes: up and to the left, towards the viewer. Its light on a ball and the ball's shadow move with a tilt. */
const LAMP_X = -0.42
const LAMP_Y = -0.55
const LAMP_Z = 0.72
/** How far a full tilt moves the lamp (on screen axes), and the most it can be moved from straight above. */
const LAMP_MOVE = 0.4
const LAMP_MOST = 0.8
/** The lamp's light on the cloth at a full tilt, at its brightest. */
const SHEEN = 0.12
/** A ball's sprite is this much brighter than its colour, and its shade (`lit`) this much darker: a shade above 1 can then still light it. */
const ALBEDO = 1.1

export class Renderer {
  canvas: HTMLCanvasElement
  ctx: CanvasRenderingContext2D
  dpr = 1
  w = 0
  h = 0
  scale = 1
  rotated = false
  matrix = new DOMMatrix()
  inverse = new DOMMatrix()
  bg: HTMLCanvasElement | null = null
  sprites = new Map<number, Sprite>()
  spriteSize = 0
  shadow: HTMLCanvasElement | null = null
  /**
   * The lamp's light on a ball, the same for every ball (it depends on where the lamp is, not on
   * how the ball has turned): `shade` darkens it away from the lamp (multiplied), `light` adds its
   * highlight and rim. Painted again only when the lamp moves; each ball's own sprite holds just its colours.
   */
  lit: { shade: HTMLCanvasElement; light: HTMLCanvasElement; key: number } | null = null
  /** Where each ball on the table was drawn this frame (device px, x then y), for the layers laid over it. */
  private spots = new Float64Array(64)
  /** A soft patch of light on the cloth, shown as the lamp moves with a tilt. */
  sheen: HTMLCanvasElement | null = null
  pad = 0

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas
    this.ctx = canvas.getContext('2d')!
  }

  resize(w: number, h: number, dpr: number) {
    this.w = w
    this.h = h
    this.dpr = dpr
    this.canvas.width = Math.round(w * dpr)
    this.canvas.height = Math.round(h * dpr)
    const tw = L + FRAME * 2
    const th = W + FRAME * 2
    this.rotated = h > w * 1.08
    const fw = this.rotated ? th : tw
    const fh = this.rotated ? tw : th
    // Room around the table for its shadow.
    const pad = Math.min(w, h) * 0.04
    this.pad = pad
    const s = Math.min((w - pad * 2) / fw, (h - pad * 2) / fh)
    this.scale = s
    const ox = (w - fw * s) / 2
    const oy = (h - fh * s) / 2
    // World → CSS px.
    this.matrix = this.rotated
      ? new DOMMatrix([0, -s, s, 0, ox + FRAME * s, oy + (L + FRAME) * s])
      : new DOMMatrix([s, 0, 0, s, ox + FRAME * s, oy + FRAME * s])
    this.inverse = this.matrix.inverse()
    this.bg = null
    this.spriteSize = 0
  }

  toWorld(cx: number, cy: number) {
    const p = this.inverse.transformPoint(new DOMPoint(cx, cy))
    return { x: p.x, y: p.y }
  }

  toScreen(x: number, y: number) {
    const p = this.matrix.transformPoint(new DOMPoint(x, y))
    return { x: p.x, y: p.y }
  }

  /** A world direction as seen on screen (unit, CSS axes). */
  private screenDir(x: number, y: number): [number, number] {
    return this.rotated ? [y, -x] : [x, y]
  }

  private worldDir(x: number, y: number): [number, number] {
    return this.rotated ? [-y, x] : [x, y]
  }

  /** Where the pockets' pipes lead under the table: below its middle, at the bottom of the screen. */
  drain() {
    return this.rotated ? { x: -FRAME, y: W / 2 } : { x: L / 2, y: W + FRAME }
  }

  private setWorld() {
    const m = this.matrix
    const d = this.dpr
    this.ctx.setTransform(m.a * d, m.b * d, m.c * d, m.d * d, m.e * d, m.f * d)
  }

  private drawTable() {
    const c = document.createElement('canvas')
    c.width = this.canvas.width
    c.height = this.canvas.height
    const g = c.getContext('2d')!
    const m = this.matrix
    const d = this.dpr
    g.setTransform(m.a * d, m.b * d, m.c * d, m.d * d, m.e * d, m.f * d)
    const px = 1 / (this.scale * d)

    // Rail.
    const outer = new Path2D()
    outer.roundRect(-FRAME, -FRAME, L + FRAME * 2, W + FRAME * 2, 70)
    g.save()
    g.shadowColor = 'rgba(2, 6, 23, 0.32)'
    g.shadowBlur = this.pad * 0.7 * d
    g.shadowOffsetY = this.pad * 0.35 * d
    const rail = g.createLinearGradient(0, -FRAME, 0, W + FRAME)
    rail.addColorStop(0, RAIL_A)
    rail.addColorStop(1, RAIL_B)
    g.fillStyle = rail
    g.fill(outer)
    g.restore()
    // A fine light edge around the rail, and an inner bevel.
    g.lineWidth = 2 * px
    g.strokeStyle = 'rgba(148, 163, 184, 0.35)'
    g.stroke(outer)
    const inner = new Path2D()
    inner.roundRect(-CUSHION - 10, -CUSHION - 10, L + (CUSHION + 10) * 2, W + (CUSHION + 10) * 2, 18)
    g.strokeStyle = 'rgba(2, 6, 23, 0.6)'
    g.lineWidth = 6
    g.stroke(inner)

    // Bed.
    g.fillStyle = FELT
    g.fillRect(-CUSHION, -CUSHION, L + CUSHION * 2, W + CUSHION * 2)
    // The lamp over the table: an ellipse of light, darker towards the cushions.
    g.save()
    g.translate(L / 2, W / 2)
    g.scale(1, W / L)
    const lamp = g.createRadialGradient(0, 0, 0, 0, 0, L * 0.62)
    lamp.addColorStop(0, 'rgba(125, 211, 252, 0.13)')
    lamp.addColorStop(0.45, 'rgba(125, 211, 252, 0.04)')
    lamp.addColorStop(0.8, 'rgba(2, 20, 40, 0.22)')
    lamp.addColorStop(1, 'rgba(2, 20, 40, 0.38)')
    g.fillStyle = lamp
    g.fillRect(-L / 2 - CUSHION, -L / 2 - CUSHION, L + CUSHION * 2, L + CUSHION * 2)
    g.restore()
    // Cloth grain.
    const noise = document.createElement('canvas')
    noise.width = noise.height = 96
    const ng = noise.getContext('2d')!
    const img = ng.createImageData(96, 96)
    for (let i = 0; i < img.data.length; i += 4) {
      const v = Math.random() * 255
      img.data[i] = img.data[i + 1] = img.data[i + 2] = v
      img.data[i + 3] = 14
    }
    ng.putImageData(img, 0, 0)
    g.save()
    g.beginPath()
    g.rect(-CUSHION, -CUSHION, L + CUSHION * 2, W + CUSHION * 2)
    g.clip()
    g.setTransform(1, 0, 0, 1, 0, 0)
    g.fillStyle = g.createPattern(noise, 'repeat')!
    g.globalCompositeOperation = 'overlay'
    g.fillRect(0, 0, c.width, c.height)
    g.restore()
    g.setTransform(m.a * d, m.b * d, m.c * d, m.d * d, m.e * d, m.f * d)

    // Head string and spots.
    g.strokeStyle = 'rgba(224, 242, 254, 0.14)'
    g.lineWidth = 1.5 * px
    g.beginPath()
    g.moveTo(HEAD_X, 0)
    g.lineTo(HEAD_X, W)
    g.stroke()
    g.fillStyle = 'rgba(224, 242, 254, 0.35)'
    for (const [x, y] of [
      [HEAD_X, W / 2],
      [FOOT_X, W / 2],
      [L / 2, W / 2],
    ]) {
      g.beginPath()
      g.arc(x, y, 5, 0, Math.PI * 2)
      g.fill()
    }

    // Cushions, each with a lit nose.
    for (const poly of cushionPolys()) {
      g.beginPath()
      poly.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)))
      g.closePath()
      g.fillStyle = CUSHION_TOP
      g.fill()
      g.beginPath()
      g.moveTo(poly[0][0], poly[0][1])
      g.lineTo(poly[1][0], poly[1][1])
      g.strokeStyle = 'rgba(186, 230, 253, 0.28)'
      g.lineWidth = 2.5 * px
      g.stroke()
    }

    // Pockets.
    for (const p of POCKETS) {
      const grad = g.createRadialGradient(p.x, p.y, p.r * 0.2, p.x, p.y, p.r)
      grad.addColorStop(0, '#000000')
      grad.addColorStop(0.75, '#020617')
      grad.addColorStop(1, '#0f172a')
      g.fillStyle = grad
      g.beginPath()
      g.arc(p.x, p.y, p.r, 0, Math.PI * 2)
      g.fill()
      g.strokeStyle = 'rgba(148, 163, 184, 0.22)'
      g.lineWidth = 2 * px
      g.stroke()
    }

    // Sights on the rail.
    g.fillStyle = 'rgba(224, 242, 254, 0.75)'
    const sight = (x: number, y: number) => {
      g.beginPath()
      g.moveTo(x, y - 9)
      g.lineTo(x + 6, y)
      g.lineTo(x, y + 9)
      g.lineTo(x - 6, y)
      g.closePath()
      g.fill()
    }
    const mid = CUSHION + (FRAME - CUSHION) * 0.5
    for (let i = 1; i < 8; i++) {
      if (i === 4) continue
      const x = (L / 8) * i
      sight(x, -mid)
      sight(x, W + mid)
    }
    for (let i = 1; i < 4; i++) {
      const y = (W / 4) * i
      sight(-mid, y)
      sight(L + mid, y)
    }
    this.bg = c
  }

  private ensureSprites() {
    const size = Math.ceil(D * this.scale * this.dpr) + 4
    if (size === this.spriteSize) return
    this.spriteSize = size
    for (const s of this.sprites.values()) {
      s.canvas.width = s.canvas.height = size
      s.dirty = true
    }
    const sh = document.createElement('canvas')
    const ss = size * 2
    sh.width = sh.height = ss
    const g = sh.getContext('2d')!
    const grad = g.createRadialGradient(ss / 2, ss / 2, 0, ss / 2, ss / 2, ss / 2)
    grad.addColorStop(0, 'rgba(2, 6, 23, 0.55)')
    grad.addColorStop(0.45, 'rgba(2, 6, 23, 0.28)')
    grad.addColorStop(1, 'rgba(2, 6, 23, 0)')
    g.fillStyle = grad
    g.fillRect(0, 0, ss, ss)
    this.shadow = sh
    this.lit = null
    // Made again at the new size the first time it is needed (never, without a tilt).
    this.sheen = null
  }

  /** The lamp's light on the cloth. At the size it is drawn, with its strength in it: drawn unscaled and at whole pixels, it is a plain copy. */
  private makeSheen() {
    const sheen = document.createElement('canvas')
    const sw = (this.rotated ? W * 0.84 : L * 0.6) * this.scale * this.dpr
    const shh = (this.rotated ? L * 0.6 : W * 0.84) * this.scale * this.dpr
    sheen.width = Math.ceil(sw)
    sheen.height = Math.ceil(shh)
    const k = sheen.getContext('2d')!
    k.setTransform(sw / 2, 0, 0, shh / 2, sw / 2, shh / 2)
    const glow = k.createRadialGradient(0, 0, 0, 0, 0, 1)
    glow.addColorStop(0, `rgba(186, 230, 253, ${SHEEN})`)
    glow.addColorStop(0.5, `rgba(186, 230, 253, ${SHEEN * 0.4})`)
    glow.addColorStop(1, 'rgba(186, 230, 253, 0)')
    k.fillStyle = glow
    k.fillRect(-1, -1, 2, 2)
    return sheen
  }

  /** Paints the lamp's light on a ball (see `lit`) for a lamp at (lx, ly, lz), screen axes. */
  private paintLit(lx: number, ly: number, lz: number, key: number) {
    const size = this.spriteSize
    const lit = this.lit ?? { shade: document.createElement('canvas'), light: document.createElement('canvas'), key }
    for (const c of [lit.shade, lit.light]) if (c.width !== size) c.width = c.height = size
    const gs = lit.shade.getContext('2d')!
    const gl = lit.light.getContext('2d')!
    const shade = gs.createImageData(size, size)
    const light = gl.createImageData(size, size)
    const sd = shade.data
    const ld = light.data
    const rad = (D * this.scale * this.dpr) / 2
    const mid = size / 2
    const hl = Math.hypot(lx, ly, lz + 1)
    const hx = lx / hl, hy = ly / hl, hz = (lz + 1) / hl
    for (let py = 0; py < size; py++) {
      for (let px = 0; px < size; px++) {
        const sx = (px + 0.5 - mid) / rad
        const sy = (py + 0.5 - mid) / rad
        const r2 = sx * sx + sy * sy
        const r1 = Math.sqrt(r2)
        if (r1 > 1 + 1 / rad) continue
        // Coverage at the edge, as the ball's own sprite has it.
        const a = Math.max(0, Math.min(1, r1 > 1 ? 1 - (r1 - 1) * rad : (1 - r1) * rad + 0.5))
        const nz = Math.sqrt(Math.max(0, 1 - r2))
        const diff = Math.max(0, sx * lx + sy * ly + nz * lz)
        const i = (py * size + px) * 4
        // The sprite's colours are ALBEDO bright, so a shade of 1 at most covers the lit side too.
        const v = Math.min(255, ((0.32 + 0.78 * diff) / ALBEDO) * 255)
        sd[i] = sd[i + 1] = sd[i + 2] = v
        sd[i + 3] = a * 255
        // Light to add, per channel; stored as a colour and the alpha it is added with.
        const spec = Math.pow(Math.max(0, sx * hx + sy * hy + nz * hz), 70) * 0.95
        const rim = Math.pow(1 - nz, 3) * 0.25
        const add = [spec + rim * 0.4, spec + rim * 0.5, spec + rim * 0.7]
        const most = Math.min(1, Math.max(add[0], add[1], add[2]) * a)
        if (most < 1 / 255) continue
        ld[i] = Math.min(255, ((add[0] * a) / most) * 255)
        ld[i + 1] = Math.min(255, ((add[1] * a) / most) * 255)
        ld[i + 2] = Math.min(255, ((add[2] * a) / most) * 255)
        ld[i + 3] = most * 255
      }
    }
    gs.putImageData(shade, 0, 0)
    gl.putImageData(light, 0, 0)
    lit.key = key
    this.lit = lit
  }

  private sprite(n: number): Sprite {
    let s = this.sprites.get(n)
    if (!s) {
      const canvas = document.createElement('canvas')
      canvas.width = canvas.height = this.spriteSize
      const m = identity()
      // Start each ball at a random turn so the numbers do not all face up.
      rotate(m, 1, 0, Math.random() * Math.PI * 2)
      rotate(m, 0, 1, Math.random() * Math.PI * 2)
      s = { canvas, dirty: true, m, turns: 0 }
      this.sprites.set(n, s)
    }
    return s
  }

  /** Where each ball in a pocket was last drawn, so its sprite rolls by how far it went. */
  private sinkAt = new Map<number, { x: number; y: number }>()

  /** Rolls a ball's sprite by a move of (dx, dy) world units. */
  private rollBy(n: number, dx: number, dy: number) {
    const s = this.sprite(n)
    const dist = Math.hypot(dx, dy)
    if (dist < 0.01) return
    rotate(s.m, -dy / dist, dx / dist, dist / R)
    if (++s.turns % 60 === 0) orthonormalize(s.m)
    s.dirty = true
  }

  /** Rolls each ball's sprite by the distance it moved. */
  private roll(b: Ball) {
    const s = this.sprite(b.n)
    const dist = Math.hypot(b.rx, b.ry)
    if (dist < 0.01) return s
    // ω ∝ z × v: the axis lies in the table, square to the motion.
    rotate(s.m, -b.ry / dist, b.rx / dist, dist / R)
    b.rx = b.ry = 0
    if (++s.turns % 60 === 0) orthonormalize(s.m)
    s.dirty = true
    return s
  }

  private paintSprite(n: number, s: Sprite) {
    const size = this.spriteSize
    const g = s.canvas.getContext('2d')!
    const img = g.createImageData(size, size)
    const data = img.data
    const rad = (D * this.scale * this.dpr) / 2
    const c = size / 2
    const base = hexRgb(BALL_COLORS[n])
    const white: [number, number, number] = [246, 246, 240]
    const stripe = isStripe(n)
    const m = s.m
    for (let py = 0; py < size; py++) {
      for (let px = 0; px < size; px++) {
        const sx = (px + 0.5 - c) / rad
        const sy = (py + 0.5 - c) / rad
        const r2 = sx * sx + sy * sy
        if (r2 > 1.0) {
          const edge = (Math.sqrt(r2) - 1) * rad
          if (edge > 1) continue
        }
        const nz = Math.sqrt(Math.max(0, 1 - r2))
        const [wx, wy] = this.worldDir(sx, sy)
        // Body coordinates: mᵀ · n.
        const bx = m[0] * wx + m[3] * wy + m[6] * nz
        const bz = m[2] * wx + m[5] * wy + m[8] * nz
        let col = base
        if (n === 0) col = white
        else if (stripe && Math.abs(bz) > 0.5) col = white
        if (n !== 0 && bx > 0.9) col = white
        // Its colour alone: the lamp's light is laid over it in draw (see `lit`).
        const i = (py * size + px) * 4
        data[i] = Math.min(255, col[0] * ALBEDO)
        data[i + 1] = Math.min(255, col[1] * ALBEDO)
        data[i + 2] = Math.min(255, col[2] * ALBEDO)
        const a = r2 > 1 ? 1 - (Math.sqrt(r2) - 1) * rad : Math.min(1, (1 - Math.sqrt(r2)) * rad + 0.5)
        data[i + 3] = Math.max(0, Math.min(255, a * 255))
      }
    }
    g.putImageData(img, 0, 0)
    // The number, on the face that carries it.
    if (n !== 0) {
      const ax = this.screenDir(m[0], m[3])
      const az = m[6]
      if (az > 0.2) {
        const ey = this.screenDir(m[1], m[4])
        const ez = this.screenDir(m[2], m[5])
        const k = rad * 0.34
        g.save()
        g.beginPath()
        g.arc(c, c, rad, 0, Math.PI * 2)
        g.clip()
        g.setTransform(ey[0] * k, ey[1] * k, ez[0] * k, ez[1] * k, c + ax[0] * rad, c + ax[1] * rad)
        g.globalAlpha = Math.min(1, (az - 0.2) * 2.2)
        g.fillStyle = '#0f172a'
        g.font = `600 ${n >= 10 ? 1.25 : 1.45}px Geist, ui-sans-serif, system-ui, sans-serif`
        g.textAlign = 'center'
        g.textBaseline = 'middle'
        g.fillText(String(n), 0, 0.08)
        g.restore()
      }
    }
    s.dirty = false
  }

  draw(scene: Scene) {
    const ctx = this.ctx
    if (!this.bg) this.drawTable()
    this.ensureSprites()
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height)
    ctx.drawImage(this.bg!, 0, 0)

    const d = this.dpr
    const size = this.spriteSize
    // Where the lamp is, moved by a tilt to the side that rose: a few numbers a frame, nothing repainted.
    const tx = scene.tilt?.x ?? 0
    const ty = scene.tilt?.y ?? 0
    let mx = -tx * LAMP_MOVE
    let my = -ty * LAMP_MOVE
    const lean = Math.hypot(LAMP_X + mx, LAMP_Y + my)
    if (lean > LAMP_MOST) {
      mx = ((LAMP_X + mx) * LAMP_MOST) / lean - LAMP_X
      my = ((LAMP_Y + my) * LAMP_MOST) / lean - LAMP_Y
    }
    const lx = LAMP_X + mx
    const ly = LAMP_Y + my
    // The light on a ball is painted again only when the lamp has moved a step (1/32 on each axis: under half a device pixel of highlight).
    const qx = Math.round(lx * 32)
    const qy = Math.round(ly * 32)
    const key = qx * 1000 + qy
    if (!this.lit || this.lit.key !== key) {
      const ax = qx / 32
      const ay = qy / 32
      this.paintLit(ax, ay, Math.sqrt(Math.max(0, 1 - ax * ax - ay * ay)), key)
    }
    const lit = this.lit!
    // Shadows fall away from the lamp.
    const shadowOff = this.worldDir((0.28 - mx * 0.7) * R, (0.42 - my * 0.7) * R)

    // The lamp's light on the cloth, where it has moved to: only while tilted.
    const moved = Math.hypot(tx, ty)
    if (moved > 0.02) {
      this.sheen ??= this.makeSheen()
      // On the table's own axes, and kept on the cloth.
      const at = this.worldDir(-tx * L * 0.15, -ty * L * 0.15)
      const ox = Math.max(-L * 0.15, Math.min(L * 0.15, at[0]))
      const oy = Math.max(-W * 0.07, Math.min(W * 0.07, at[1]))
      const c = this.toScreen(L / 2 + ox, W / 2 + oy)
      ctx.setTransform(1, 0, 0, 1, 0, 0)
      ctx.globalAlpha = Math.min(1, moved)
      ctx.drawImage(this.sheen, Math.round(c.x * d - this.sheen.width / 2), Math.round(c.y * d - this.sheen.height / 2))
      ctx.globalAlpha = 1
    }

    // Shadows first, then balls.
    this.setWorld()
    for (const b of scene.balls) {
      if (!b.on) continue
      const p = this.toScreen(b.x + shadowOff[0], b.y + shadowOff[1])
      ctx.setTransform(1, 0, 0, 1, 0, 0)
      ctx.globalAlpha = 0.9
      ctx.drawImage(this.shadow!, p.x * d - size, p.y * d - size * 0.95, size * 2, size * 1.9)
      ctx.globalAlpha = 1
    }
    const spots = this.spots
    let n = 0
    for (const b of scene.balls) {
      if (!b.on) continue
      const s = this.roll(b)
      if (s.dirty) this.paintSprite(b.n, s)
      const p = this.toScreen(b.x, b.y)
      const x = (spots[n++] = Math.round(p.x * d - size / 2))
      const y = (spots[n++] = Math.round(p.y * d - size / 2))
      ctx.drawImage(s.canvas, x, y)
    }
    // The lamp's light on each: its shade, then its highlight (one composite switch for each).
    ctx.globalCompositeOperation = 'multiply'
    for (let i = 0; i < n; i += 2) ctx.drawImage(lit.shade, spots[i], spots[i + 1])
    ctx.globalCompositeOperation = 'lighter'
    for (let i = 0; i < n; i += 2) ctx.drawImage(lit.light, spots[i], spots[i + 1])
    ctx.globalCompositeOperation = 'source-over'
    // Balls in a pocket (see Match.sink). Below the felt a ball shows only within the hole, a
    // little smaller for being further down, and darker in the pocket's shadow. Nothing fades.
    for (const k of scene.sinking) {
      // It rolls as it goes, into the pipe as well.
      const was = this.sinkAt.get(k.n)
      if (was) this.rollBy(k.n, k.x - was.x, k.y - was.y)
      this.sinkAt.set(k.n, { x: k.x, y: k.y })
      const s = this.sprite(k.n)
      if (s.dirty) this.paintSprite(k.n, s)
      const p = this.toScreen(k.x, k.y)
      const sc = 1 - 0.2 * k.depth
      ctx.save()
      // Just over the lip it is still at the felt and shows whole; lower, the edge of the hole hides it.
      if (k.depth > 0.3) {
        const c = this.toScreen(k.px, k.py)
        ctx.beginPath()
        ctx.arc(c.x * d, c.y * d, k.r * this.scale * d, 0, Math.PI * 2)
        ctx.clip()
      }
      ctx.drawImage(s.canvas, p.x * d - (size * sc) / 2, p.y * d - (size * sc) / 2, size * sc, size * sc)
      ctx.globalCompositeOperation = 'multiply'
      ctx.drawImage(lit.shade, p.x * d - (size * sc) / 2, p.y * d - (size * sc) / 2, size * sc, size * sc)
      ctx.globalCompositeOperation = 'lighter'
      ctx.drawImage(lit.light, p.x * d - (size * sc) / 2, p.y * d - (size * sc) / 2, size * sc, size * sc)
      ctx.globalCompositeOperation = 'source-over'
      if (k.depth > 0) {
        ctx.fillStyle = `rgba(0, 0, 0, ${0.1 + 0.55 * k.depth})`
        ctx.beginPath()
        ctx.arc(p.x * d, p.y * d, R * this.scale * d * sc + 1, 0, Math.PI * 2)
        ctx.fill()
      }
      ctx.restore()
    }
    for (const n of this.sinkAt.keys()) if (!scene.sinking.some((k) => k.n === n)) this.sinkAt.delete(n)

    const cue = scene.balls.find((b) => b.n === 0)
    if (!cue || !cue.on) return
    this.setWorld()
    const px = 1 / this.scale

    if (scene.hand) {
      const pulse = 0.5 + 0.5 * Math.sin(scene.time * 4)
      ctx.strokeStyle = `rgba(186, 230, 253, ${0.45 + pulse * 0.35})`
      ctx.lineWidth = 2 * px
      ctx.beginPath()
      ctx.arc(cue.x, cue.y, R + 10 + pulse * 6, 0, Math.PI * 2)
      ctx.stroke()
      if (scene.kitchen) {
        ctx.fillStyle = 'rgba(186, 230, 253, 0.05)'
        ctx.fillRect(0, 0, HEAD_X, W)
      }
    }

    if (scene.aim === null) return
    const dx = Math.cos(scene.aim)
    const dy = Math.sin(scene.aim)

    // The guide stays while the cue ball is placed, with the cue lifted off the table.
    if (scene.guide) this.drawGuide(scene, cue, dx, dy, px)
    if (scene.cueAlpha <= 0) return

    // The cue.
    const pull = 18 + scene.power * 260 + scene.stroke
    const from = scene.cueAt ?? cue
    const tipX = from.x - dx * (R + pull)
    const tipY = from.y - dy * (R + pull)
    const len = 1380
    const nx = -dy
    const ny = dx
    const at = (dist: number, half: number): [number, number, number, number] => {
      const x = tipX - dx * dist
      const y = tipY - dy * dist
      return [x + nx * half, y + ny * half, x - nx * half, y - ny * half]
    }
    const width = (dist: number) => 6 + (dist / len) * 9
    const band = (from: number, to: number, fill: string | CanvasGradient) => {
      const a = at(from, width(from))
      const b = at(to, width(to))
      ctx.beginPath()
      ctx.moveTo(a[0], a[1])
      ctx.lineTo(b[0], b[1])
      ctx.lineTo(b[2], b[3])
      ctx.lineTo(a[2], a[3])
      ctx.closePath()
      ctx.fillStyle = fill
      ctx.fill()
    }
    ctx.save()
    ctx.globalAlpha = scene.cueAlpha
    // Its shadow on the cloth.
    ctx.save()
    const so = this.worldDir(10 - mx * 30, 26 - my * 30)
    ctx.translate(so[0], so[1])
    ctx.globalAlpha = scene.cueAlpha * 0.35
    const shade = ctx.createLinearGradient(at(0, 0)[0], at(0, 0)[1], at(len, 0)[0], at(len, 0)[1])
    shade.addColorStop(0, '#020617')
    shade.addColorStop(0.75, '#020617')
    shade.addColorStop(1, 'rgba(2, 6, 23, 0)')
    band(0, len, shade)
    ctx.restore()
    const shaft = ctx.createLinearGradient(at(0, 0)[0], at(0, 0)[1], at(len, 0)[0], at(len, 0)[1])
    shaft.addColorStop(0, '#efe3cc')
    shaft.addColorStop(0.55, '#dcc7a1')
    shaft.addColorStop(0.56, '#e2e8f0')
    shaft.addColorStop(0.575, '#e2e8f0')
    shaft.addColorStop(0.58, '#1e293b')
    shaft.addColorStop(0.78, 'rgba(15, 23, 42, 1)')
    // The butt fades out, so the cue never ends at the canvas edge.
    shaft.addColorStop(1, 'rgba(15, 23, 42, 0)')
    band(0, len, shaft)
    band(0, 9, '#38bdf8')
    band(9, 30, '#f1f5f9')
    band(len * 0.66, len * 0.672, '#0369a1')
    band(len * 0.7, len * 0.705, 'rgba(3, 105, 161, 0.8)')
    // Light along one side.
    const a = at(30, width(30) * 0.35)
    const b = at(len * 0.56, width(len * 0.56) * 0.35)
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)'
    ctx.lineWidth = 2 * px
    ctx.beginPath()
    ctx.moveTo(a[0], a[1])
    ctx.lineTo(b[0], b[1])
    ctx.stroke()
    ctx.restore()
  }

  private drawGuide(scene: Scene, cue: Ball, dx: number, dy: number, px: number) {
    const ctx = this.ctx
    // First thing the cue ball meets along the aim.
    let tHit = Infinity
    let hit: Ball | null = null
    for (const b of scene.balls) {
      if (!b.on || b.n === 0) continue
      const ox = b.x - cue.x
      const oy = b.y - cue.y
      const proj = ox * dx + oy * dy
      if (proj <= 0) continue
      const perp2 = ox * ox + oy * oy - proj * proj
      if (perp2 >= D * D) continue
      const t = proj - Math.sqrt(D * D - perp2)
      if (t < tHit) {
        tHit = t
        hit = b
      }
    }
    // Or the cushion.
    const wall = (lo: number, hi: number, p: number, v: number) => (v > 0 ? (hi - p) / v : v < 0 ? (lo - p) / v : Infinity)
    const tWall = Math.min(wall(R, L - R, cue.x, dx), wall(R, W - R, cue.y, dy))
    if (tWall < tHit) hit = null
    const t = Math.min(tHit, tWall)
    const gx = cue.x + dx * t
    const gy = cue.y + dy * t

    ctx.save()
    ctx.lineCap = 'round'
    ctx.strokeStyle = 'rgba(240, 249, 255, 0.55)'
    ctx.lineWidth = 2 * px
    ctx.setLineDash([10 * px, 9 * px])
    ctx.beginPath()
    ctx.moveTo(cue.x + dx * R, cue.y + dy * R)
    ctx.lineTo(gx - dx * R, gy - dy * R)
    ctx.stroke()
    ctx.setLineDash([])
    ctx.beginPath()
    ctx.arc(gx, gy, R, 0, Math.PI * 2)
    ctx.strokeStyle = 'rgba(240, 249, 255, 0.7)'
    ctx.stroke()
    if (hit && scene.assist !== false) {
      let nx = hit.x - gx
      let ny = hit.y - gy
      const nl = Math.hypot(nx, ny)
      nx /= nl
      ny /= nl
      const cut = nx * dx + ny * dy
      const len = 120 + 360 * cut
      ctx.strokeStyle = 'rgba(240, 249, 255, 0.75)'
      ctx.beginPath()
      ctx.moveTo(hit.x + nx * R, hit.y + ny * R)
      ctx.lineTo(hit.x + nx * (R + len), hit.y + ny * (R + len))
      ctx.stroke()
      // Where the cue ball goes off the contact (stun line).
      let tx = dx - nx * cut
      let ty = dy - ny * cut
      const tl = Math.hypot(tx, ty)
      if (tl > 0.05) {
        tx /= tl
        ty /= tl
        ctx.strokeStyle = 'rgba(240, 249, 255, 0.3)'
        ctx.beginPath()
        ctx.moveTo(gx + tx * R, gy + ty * R)
        ctx.lineTo(gx + tx * (R + 60 + 200 * tl), gy + ty * (R + 60 + 200 * tl))
        ctx.stroke()
      }
    }
    ctx.restore()
  }
}
