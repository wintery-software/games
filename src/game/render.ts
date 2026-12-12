// Draws the table, the balls (each a small 3D sphere that rolls), the cue and the aim line.

import type { Ball } from './physics'
import { Stage } from './stage'
import { BALL_COLORS, CUSHION, FRAME, HEAD_X, FOOT_X, L, POCKETS, R, D, W, cushionPolys, isStripe } from './table'

type Mat = Float64Array // 3×3, row-major, body → world

const FELT = '#0b5f8f'
const CUSHION_TOP = '#0a5683'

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

/** A tile of grey noise, `alpha` of 255, for laying over the cloth. */
function noiseTile(size: number, alpha: number, rnd: () => number) {
  const c = document.createElement('canvas')
  c.width = c.height = size
  const g = c.getContext('2d')!
  const img = g.createImageData(size, size)
  for (let i = 0; i < img.data.length; i += 4) {
    const v = rnd() * 255
    img.data[i] = img.data[i + 1] = img.data[i + 2] = v
    img.data[i + 3] = alpha
  }
  g.putImageData(img, 0, 0)
  return c
}

/** Ebony: near black, with long fine streaks of grain along x, wavering a little. Tiles along x. */
function woodGrain(rnd: () => number) {
  const c = document.createElement('canvas')
  c.width = 1024
  c.height = 128
  const g = c.getContext('2d')!
  g.fillStyle = '#1a1511'
  g.fillRect(0, 0, c.width, c.height)
  for (let i = 0; i < 160; i++) {
    const y = rnd() * c.height
    const light = rnd() < 0.5
    g.strokeStyle = light ? `rgba(120, 96, 78, ${0.05 + rnd() * 0.12})` : `rgba(0, 0, 0, ${0.15 + rnd() * 0.3})`
    g.lineWidth = 0.4 + rnd() * 1.6
    const amp = rnd() * 3
    const waves = 1 + Math.floor(rnd() * 3)
    const phase = rnd() * Math.PI * 2
    g.beginPath()
    for (let x = 0; x <= c.width; x += 16) {
      const yy = y + Math.sin((x / c.width) * Math.PI * 2 * waves + phase) * amp
      if (x) g.lineTo(x, yy)
      else g.moveTo(x, yy)
    }
    g.stroke()
  }
  return c
}

type Sprite = { canvas: HTMLCanvasElement; dirty: boolean; m: Mat; turns: number }

/** The lamp's light on a ball from one direction: `shade` darkens it away from the lamp (multiplied), `light` adds its highlight and rim. */
type Lit = { shade: HTMLCanvasElement; light: HTMLCanvasElement }

/**
 * A ball in a pocket: where it is and how it moves (mm, mm/s), its hole (centre and radius), how far
 * down it has dropped (0 on the felt, 1 at the bottom), and, once down, the way to its pipe.
 */
/**
 * A ball going down a pocket (see Match.sink): where it is and how fast it goes (mm, mm/s), its pocket's
 * middle and radius; `z` how far it has dropped and `vz` how fast it drops; `depth` the same as 0 to 1,
 * for the flat drawing; `speed` how fast it came in; `inside` once it is wholly over the hole; `knocked`
 * once it has hit the pocket; `out` the way it leaves along the pipe at the bottom.
 */
export type Sinking = {
  n: number
  x: number
  y: number
  vx: number
  vy: number
  px: number
  py: number
  r: number
  z: number
  vz: number
  depth: number
  speed: number
  inside: boolean
  knocked: boolean
  t: number
  out: { x: number; y: number } | null
}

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
  /** How the device leans from how it is held, on screen axes (-1..1; see tilt.ts): the 3D camera leans with it (see Stage). */
  tilt?: { x: number; y: number }
}

/**
 * The lamp: one point of light over the middle of the table, this high above the balls' centres
 * (mm). Each ball is lit from where it stands, and its shadow falls straight away from the lamp,
 * longer the further out it is.
 */
const LAMP_H = 900
/** How high the cue lies over the cloth, for its shadow (mm). */
const CUE_H = 34
/** A ball's light is painted for directions this many steps apart (per unit, on screen): finer than a device pixel of highlight. */
const LIT_STEPS = 24
/** At most this many lights are painted in one frame (a ball waiting for its own keeps the one it had), and this many are kept. */
const LIT_PER_FRAME = 6
const LIT_KEEP = 160
/** The cue's length (mm) and its half thickness along it: thin at the tip, thick at the butt; CUE_HALF holds it with room. */
const CUE_LEN = 1380
const cueHalf = (x: number) => 6 + (x / CUE_LEN) * 9
const CUE_HALF = 16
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
   * The lamp's light on a ball depends on where the ball stands, not on how it has turned: one is
   * painted for each direction the lamp is seen from (in steps, see LIT_STEPS) and shared by every
   * ball there. Each ball's own sprite holds just its colours. Oldest first, for dropping.
   */
  private lits = new Map<number, Lit>()
  /** The light each ball was last drawn with, for a frame that has painted its share already. */
  private ballLit = new Map<number, Lit>()
  private painted = 0
  /** Where each ball on the table was drawn this frame (device px, x then y), and its light. */
  private spots = new Float64Array(64)
  private spotLit: Lit[] = []
  /** The cue, drawn once at this size (makeCue), and its shadow's fill. */
  private cueImg: HTMLCanvasElement | null = null
  private cueShadow: CanvasGradient | null = null
  pad = 0

  /** The table, balls and cue in 3D, on a canvas under this one; this one then draws only the marks over them. Null where WebGL is missing. */
  private stage: Stage | null = null
  private glCanvas: HTMLCanvasElement | null = null
  /**
   * The 3D picture over the whole window, under everything on the page (the cue reaches well past the
   * table, and is drawn whole); else just over this canvas, as in the small table on the home page.
   */
  private wide: boolean
  /** Where this canvas was on the window, and the window's size, when the 3D picture was lined up with it (CSS px). */
  private placed = { x: NaN, y: NaN, w: 0, h: 0 }

  constructor(canvas: HTMLCanvasElement, wide = false) {
    this.canvas = canvas
    this.ctx = canvas.getContext('2d')!
    this.wide = wide
    const gl = document.createElement('canvas')
    if (wide) gl.style.cssText = 'position: fixed; inset: 0; width: 100%; height: 100%; z-index: -1'
    else gl.className = canvas.className
    gl.setAttribute('aria-hidden', 'true')
    gl.style.pointerEvents = 'none'
    try {
      this.stage = new Stage(gl)
      canvas.before(gl)
      this.glCanvas = gl
    } catch {
      this.stage = null
    }
  }

  /** Every ball turned some new way, for a new rack. */
  newRack() {
    this.sprites.clear()
    this.stage?.newRack()
  }

  dispose() {
    this.stage?.dispose()
    this.glCanvas?.remove()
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
    this.placeStage()
  }

  /** Lines the 3D picture up with this canvas: the same world at the same place on the screen. */
  private placeStage() {
    const stage = this.stage
    if (!stage) return
    if (!this.wide || !this.glCanvas) {
      const c = this.toWorld(this.w / 2, this.h / 2)
      stage.resize(this.w, this.h, this.dpr, this.scale, c.x, c.y, this.rotated)
      return
    }
    const r = this.canvas.getBoundingClientRect()
    const w = this.glCanvas.clientWidth
    const h = this.glCanvas.clientHeight
    this.placed = { x: r.left, y: r.top, w, h }
    // The window's middle, in this canvas's CSS px.
    const c = this.toWorld(w / 2 - r.left, h / 2 - r.top)
    stage.resize(w, h, this.dpr, this.scale, c.x, c.y, this.rotated)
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

    const C = CUSHION
    const F = FRAME
    let seed = 7
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)

    // Rail: ebony under lacquer, the grain running along each rail (mitred at the corners).
    const outer = new Path2D()
    outer.roundRect(-F, -F, L + F * 2, W + F * 2, 70)
    g.save()
    g.shadowColor = 'rgba(0, 0, 0, 0.55)'
    g.shadowBlur = this.pad * 0.8 * d
    g.shadowOffsetY = this.pad * 0.35 * d
    g.fillStyle = '#15110e'
    g.fill(outer)
    g.restore()
    const grain = woodGrain(rnd)
    const rails: { poly: [number, number][]; along: 'x' | 'y'; out: [number, number, number, number] }[] = [
      { poly: [[-F, -F], [L + F, -F], [L + C, -C], [-C, -C]], along: 'x', out: [0, -F, 0, -C] },
      { poly: [[-F, W + F], [L + F, W + F], [L + C, W + C], [-C, W + C]], along: 'x', out: [0, W + F, 0, W + C] },
      { poly: [[-F, -F], [-C, -C], [-C, W + C], [-F, W + F]], along: 'y', out: [-F, 0, -C, 0] },
      { poly: [[L + F, -F], [L + C, -C], [L + C, W + C], [L + F, W + F]], along: 'y', out: [L + F, 0, L + C, 0] },
    ]
    g.save()
    g.clip(outer)
    for (const r of rails) {
      const path = new Path2D()
      r.poly.forEach(([x, y], i) => (i ? path.lineTo(x, y) : path.moveTo(x, y)))
      path.closePath()
      const pat = g.createPattern(grain, 'repeat')!
      // The grain's canvas: 1024 px along the wood (3 m), 128 across (150 mm).
      const sx = 3000 / grain.width
      const sy = 150 / grain.height
      pat.setTransform(r.along === 'x' ? new DOMMatrix([sx, 0, 0, sy, -F, r.out[1] < 0 ? -F : W + C]) : new DOMMatrix([0, sx, sy, 0, r.out[0] < 0 ? -F : L + C, -F]))
      g.fillStyle = pat
      g.fill(path)
      // Lacquer over a rounded top: dark at the outer edge, a broad glow and a bright line where
      // it turns towards the lamp, dark again where it meets the cushion.
      const [x0, y0, x1, y1] = r.out
      const lac = g.createLinearGradient(x0, y0, x1, y1)
      lac.addColorStop(0, 'rgba(0, 0, 0, 0.5)')
      lac.addColorStop(0.07, 'rgba(255, 255, 255, 0.06)')
      lac.addColorStop(0.25, 'rgba(0, 0, 0, 0.05)')
      lac.addColorStop(0.62, 'rgba(226, 238, 255, 0.07)')
      lac.addColorStop(0.75, 'rgba(226, 238, 255, 0.16)')
      lac.addColorStop(0.81, 'rgba(226, 238, 255, 0.03)')
      lac.addColorStop(1, 'rgba(0, 0, 0, 0.45)')
      g.fillStyle = lac
      g.fill(path)
    }
    // The lamp seen in the lacquer: a long soft reflection in the middle of each rail.
    const glare = (x: number, y: number, rx: number, ry: number) => {
      g.save()
      g.translate(x, y)
      g.scale(rx, ry)
      const gr = g.createRadialGradient(0, 0, 0, 0, 0, 1)
      gr.addColorStop(0, 'rgba(214, 232, 255, 0.16)')
      gr.addColorStop(0.5, 'rgba(214, 232, 255, 0.05)')
      gr.addColorStop(1, 'rgba(214, 232, 255, 0)')
      g.fillStyle = gr
      g.fillRect(-1, -1, 2, 2)
      g.restore()
    }
    const lip = C + (F - C) * 0.3
    glare(L * 0.27, -lip, L * 0.2, 22)
    glare(L * 0.73, -lip, L * 0.2, 22)
    glare(L * 0.27, W + lip, L * 0.2, 22)
    glare(L * 0.73, W + lip, L * 0.2, 22)
    glare(-lip, W / 2, 22, W * 0.32)
    glare(L + lip, W / 2, 22, W * 0.32)
    g.restore()
    g.lineWidth = 1.5 * px
    g.strokeStyle = 'rgba(203, 213, 225, 0.22)'
    g.stroke(outer)

    // Bed: the cloth, the lamp's pool of light on it, and its weave.
    g.fillStyle = FELT
    g.fillRect(-C, -C, L + C * 2, W + C * 2)
    g.save()
    g.translate(L / 2, W / 2)
    g.scale(1, W / L)
    const lamp = g.createRadialGradient(0, 0, 0, 0, 0, L * 0.62)
    lamp.addColorStop(0, 'rgba(125, 211, 252, 0.14)')
    lamp.addColorStop(0.45, 'rgba(125, 211, 252, 0.04)')
    lamp.addColorStop(0.8, 'rgba(2, 20, 40, 0.24)')
    lamp.addColorStop(1, 'rgba(2, 20, 40, 0.42)')
    g.fillStyle = lamp
    g.fillRect(-L / 2 - C, -L / 2 - C, L + C * 2, L + C * 2)
    g.restore()
    g.save()
    g.beginPath()
    g.rect(-C, -C, L + C * 2, W + C * 2)
    g.clip()
    g.setTransform(1, 0, 0, 1, 0, 0)
    g.globalCompositeOperation = 'overlay'
    // Fibres, a device pixel each, and a soft mottle a few millimetres across.
    g.fillStyle = g.createPattern(noiseTile(128, 22, rnd), 'repeat')!
    g.fillRect(0, 0, c.width, c.height)
    const mottle = g.createPattern(noiseTile(48, 12, rnd), 'repeat')!
    const ms = Math.max(2, 6 * this.scale * d)
    mottle.setTransform(new DOMMatrix([ms, 0, 0, ms, 0, 0]))
    g.fillStyle = mottle
    g.fillRect(0, 0, c.width, c.height)
    g.restore()
    g.setTransform(m.a * d, m.b * d, m.c * d, m.d * d, m.e * d, m.f * d)
    // Where the cloth runs under the cushions' noses, the lamp reaches less of it.
    const under = (x0: number, y0: number, x1: number, y1: number, rx: number, ry: number, rw: number, rh: number) => {
      const gr = g.createLinearGradient(x0, y0, x1, y1)
      gr.addColorStop(0, 'rgba(0, 10, 25, 0.32)')
      gr.addColorStop(1, 'rgba(0, 10, 25, 0)')
      g.fillStyle = gr
      g.fillRect(rx, ry, rw, rh)
    }
    under(0, 0, 0, 22, 0, 0, L, 22)
    under(0, W, 0, W - 22, 0, W - 22, L, 22)
    under(0, 0, 22, 0, 0, 0, 22, W)
    under(L, 0, L - 22, 0, L - 22, 0, 22, W)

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

    // Cushions: cloth over rubber, sloping up from a lit nose to where they meet the rail.
    for (const poly of cushionPolys()) {
      g.beginPath()
      poly.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)))
      g.closePath()
      // Straight out from the nose, C deep: the same all along the cushion.
      const nx = (poly[0][0] + poly[1][0]) / 2
      const ny = (poly[0][1] + poly[1][1]) / 2
      const ex = poly[1][0] - poly[0][0]
      const ey = poly[1][1] - poly[0][1]
      const el = Math.hypot(ex, ey)
      const out = ey * (poly[3][0] - poly[0][0]) - ex * (poly[3][1] - poly[0][1]) > 0 ? 1 : -1
      const slope = g.createLinearGradient(nx, ny, nx + ((ey * out) / el) * C, ny - ((ex * out) / el) * C)
      slope.addColorStop(0, '#1782bd')
      slope.addColorStop(0.12, '#0c6a9d')
      slope.addColorStop(0.55, CUSHION_TOP)
      slope.addColorStop(1, '#053251')
      g.fillStyle = slope
      g.fill()
      g.beginPath()
      g.moveTo(poly[0][0], poly[0][1])
      g.lineTo(poly[1][0], poly[1][1])
      g.strokeStyle = 'rgba(186, 230, 253, 0.42)'
      g.lineWidth = 2 * px
      g.stroke()
    }
    // The rail's edge over the cushions.
    g.strokeStyle = 'rgba(0, 0, 0, 0.55)'
    g.lineWidth = 3
    g.strokeRect(-C, -C, L + C * 2, W + C * 2)

    // Castings: brushed steel over the rail at each pocket.
    g.save()
    const ring = new Path2D()
    ring.addPath(outer)
    ring.rect(-C, -C, L + C * 2, W + C * 2)
    g.clip(ring, 'evenodd')
    const steel = (x0: number, y0: number, x1: number, y1: number) => {
      const gr = g.createLinearGradient(x0, y0, x1, y1)
      gr.addColorStop(0, '#232a33')
      gr.addColorStop(0.24, '#77818e')
      gr.addColorStop(0.42, '#38414c')
      gr.addColorStop(0.6, '#97a1ad')
      gr.addColorStop(0.8, '#363f4a')
      gr.addColorStop(1, '#5a6573')
      return gr
    }
    const cast = (path: Path2D, fill: CanvasGradient) => {
      g.fillStyle = fill
      g.fill(path)
      g.save()
      g.clip(path)
      // Brushed: fine lines across it.
      g.globalAlpha = 0.07
      g.strokeStyle = '#ffffff'
      g.lineWidth = 0.6
      for (let i = 0; i < 70; i++) {
        const t = rnd()
        g.beginPath()
        g.moveTo(-F - 40 + t * (L + F * 2 + 80), -F - 40)
        g.lineTo(-F - 40 + t * (L + F * 2 + 80) + 30, W + F + 40)
        g.stroke()
      }
      g.restore()
      g.strokeStyle = 'rgba(2, 6, 23, 0.7)'
      g.lineWidth = 2 * px
      g.stroke(path)
    }
    const CAP = 104
    for (const [cx, cy, sx, sy] of [
      [0, 0, 1, 1],
      [L, 0, -1, 1],
      [0, W, 1, -1],
      [L, W, -1, -1],
    ]) {
      const path = new Path2D()
      const x = sx > 0 ? -F : cx - CAP
      const y = sy > 0 ? -F : cy - CAP
      const radii = [sx > 0 && sy > 0 ? 70 : 14, sx < 0 && sy > 0 ? 70 : 14, sx < 0 && sy < 0 ? 70 : 14, sx > 0 && sy < 0 ? 70 : 14]
      path.roundRect(x, y, F + CAP, F + CAP, radii)
      cast(path, steel(cx - sx * F, cy - sy * F, cx + sx * CAP, cy + sy * CAP))
    }
    for (const [y, h] of [
      [-F, F - C],
      [W + C, F - C],
    ]) {
      const path = new Path2D()
      path.roundRect(L / 2 - 105, y, 210, h, 14)
      cast(path, steel(L / 2 - 105, y, L / 2 + 105, y + h))
    }
    g.restore()

    // Pockets: leather-lined holes; the wall away from the lamp catches its light.
    for (const p of POCKETS) {
      const grad = g.createRadialGradient(p.x, p.y, p.r * 0.15, p.x, p.y, p.r)
      grad.addColorStop(0, '#000000')
      grad.addColorStop(0.7, '#020306')
      grad.addColorStop(0.86, '#15110d')
      grad.addColorStop(0.95, '#2b221b')
      grad.addColorStop(1, '#0a0b0f')
      g.fillStyle = grad
      g.beginPath()
      g.arc(p.x, p.y, p.r, 0, Math.PI * 2)
      g.fill()
      const away = Math.atan2(p.y - W / 2, p.x - L / 2)
      g.strokeStyle = 'rgba(255, 236, 214, 0.16)'
      g.lineWidth = 4
      g.beginPath()
      g.arc(p.x, p.y, p.r - 6, away - 0.9, away + 0.9)
      g.stroke()
      g.strokeStyle = 'rgba(2, 6, 23, 0.8)'
      g.lineWidth = 2 * px
      g.beginPath()
      g.arc(p.x, p.y, p.r, 0, Math.PI * 2)
      g.stroke()
    }

    // Sights: mother-of-pearl, set into the rail.
    const sight = (x: number, y: number) => {
      const path = new Path2D()
      path.moveTo(x, y - 11)
      path.lineTo(x + 7, y)
      path.lineTo(x, y + 11)
      path.lineTo(x - 7, y)
      path.closePath()
      const pearl = g.createLinearGradient(x - 7, y - 11, x + 7, y + 11)
      pearl.addColorStop(0, '#f8fafc')
      pearl.addColorStop(0.35, '#dbeafe')
      pearl.addColorStop(0.55, '#ede9fe')
      pearl.addColorStop(0.75, '#e0f2fe')
      pearl.addColorStop(1, '#cbd5e1')
      g.fillStyle = pearl
      g.fill(path)
      g.strokeStyle = 'rgba(0, 0, 0, 0.6)'
      g.lineWidth = 1.5 * px
      g.stroke(path)
    }
    const mid = C + (F - C) * 0.5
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
    this.lits.clear()
    this.ballLit.clear()
    this.cueImg = null
  }

  /** The light on ball `n` from a lamp (vx, vy, vz) mm away from it, in world axes. */
  private litFor(n: number, vx: number, vy: number, vz: number): Lit {
    const l = Math.hypot(vx, vy, vz)
    const [sx, sy] = this.screenDir(vx / l, vy / l)
    const qx = Math.round(sx * LIT_STEPS)
    const qy = Math.round(sy * LIT_STEPS)
    const key = qx * 1000 + qy
    let lit = this.lits.get(key)
    if (lit) {
      this.lits.delete(key)
    } else {
      const had = this.ballLit.get(n)
      if (this.painted >= LIT_PER_FRAME && had) return had
      this.painted++
      const ax = qx / LIT_STEPS
      const ay = qy / LIT_STEPS
      lit = this.paintLit(ax, ay, Math.sqrt(Math.max(0, 1 - ax * ax - ay * ay)))
      if (this.lits.size >= LIT_KEEP) this.lits.delete(this.lits.keys().next().value!)
    }
    this.lits.set(key, lit)
    this.ballLit.set(n, lit)
    return lit
  }

  /** Paints the lamp's light on a ball (see `lits`) for a lamp in the direction (lx, ly, lz), screen axes. */
  private paintLit(lx: number, ly: number, lz: number): Lit {
    const size = this.spriteSize
    const lit: Lit = { shade: document.createElement('canvas'), light: document.createElement('canvas') }
    for (const c of [lit.shade, lit.light]) c.width = c.height = size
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
    return lit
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
    if (this.stage) return this.draw3d(this.stage, scene)
    const ctx = this.ctx
    if (!this.bg) this.drawTable()
    this.ensureSprites()
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height)
    ctx.drawImage(this.bg!, 0, 0)

    const d = this.dpr
    const size = this.spriteSize
    // The lamp, over the middle of the table.
    const lampX = L / 2
    const lampY = W / 2
    this.painted = 0

    // Shadows first, then balls. Each falls straight away from the lamp: its centre's shadow lands
    // R / LAMP_H of the way further out (the centre is R over the cloth), and the further out, the
    // lower the light comes in and the longer the shadow, and the fainter for being spread.
    for (const b of scene.balls) {
      if (!b.on) continue
      const ox = b.x - lampX
      const oy = b.y - lampY
      const dist = Math.hypot(ox, oy)
      const [ux, uy] = dist > 1 ? this.screenDir(ox / dist, oy / dist) : [1, 0]
      const stretch = Math.sqrt(1 + (dist / LAMP_H) ** 2)
      const p = this.toScreen(b.x + (ox * R) / LAMP_H, b.y + (oy * R) / LAMP_H)
      ctx.setTransform(ux * stretch, uy * stretch, -uy, ux, p.x * d, p.y * d)
      ctx.globalAlpha = 0.95 / Math.sqrt(stretch)
      ctx.drawImage(this.shadow!, -size, -size * 0.95, size * 2, size * 1.9)
    }
    // Where each touches the cloth, a small dark patch the lamp cannot reach.
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.globalAlpha = 0.75
    for (const b of scene.balls) {
      if (!b.on) continue
      const p = this.toScreen(b.x, b.y)
      ctx.drawImage(this.shadow!, p.x * d - size * 0.55, p.y * d - size * 0.55, size * 1.1, size * 1.1)
    }
    ctx.globalAlpha = 1
    const spots = this.spots
    const spotLit = this.spotLit
    let n = 0
    for (const b of scene.balls) {
      if (!b.on) continue
      const s = this.roll(b)
      if (s.dirty) this.paintSprite(b.n, s)
      const p = this.toScreen(b.x, b.y)
      spotLit[n >> 1] = this.litFor(b.n, lampX - b.x, lampY - b.y, LAMP_H)
      const x = (spots[n++] = Math.round(p.x * d - size / 2))
      const y = (spots[n++] = Math.round(p.y * d - size / 2))
      ctx.drawImage(s.canvas, x, y)
    }
    // The lamp's light on each: its shade, then its highlight (one composite switch for each).
    ctx.globalCompositeOperation = 'multiply'
    for (let i = 0; i < n; i += 2) ctx.drawImage(spotLit[i >> 1].shade, spots[i], spots[i + 1])
    ctx.globalCompositeOperation = 'lighter'
    for (let i = 0; i < n; i += 2) ctx.drawImage(spotLit[i >> 1].light, spots[i], spots[i + 1])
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
      const lit = this.litFor(k.n, lampX - k.x, lampY - k.y, LAMP_H)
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
    this.marks(scene, cue)
    if (scene.aim === null || scene.cueAlpha <= 0) return
    const dx = Math.cos(scene.aim)
    const dy = Math.sin(scene.aim)

    // The cue: drawn once (makeCue), turned to the aim. Its lit side faces the lamp.
    const pull = 18 + scene.power * 260 + scene.stroke
    const from = scene.cueAt ?? cue
    const tipX = from.x - dx * (R + pull)
    const tipY = from.y - dy * (R + pull)
    this.cueImg ??= this.makeCue()
    const midX = tipX - dx * CUE_LEN * 0.3
    const midY = tipY - dy * CUE_LEN * 0.3
    // Which side of the cue the lamp is on: +1 on (-dy, dx), the side the drawing's light (its -y) lands on once turned.
    const side = -dy * (lampX - midX) + dx * (lampY - midY) >= 0 ? 1 : -1
    const angle = Math.atan2(-dy, -dx)
    ctx.save()
    // Its shadow on the cloth, away from the lamp as the balls' are.
    const k = CUE_H / LAMP_H
    ctx.translate((midX - lampX) * k, (midY - lampY) * k)
    ctx.translate(tipX, tipY)
    ctx.rotate(angle)
    ctx.globalAlpha = scene.cueAlpha * 0.4
    ctx.fillStyle = this.cueShadow ??= (() => {
      const g = ctx.createLinearGradient(0, 0, CUE_LEN, 0)
      g.addColorStop(0, '#020617')
      g.addColorStop(0.72, '#020617')
      g.addColorStop(1, 'rgba(2, 6, 23, 0)')
      return g
    })()
    ctx.beginPath()
    ctx.moveTo(0, -cueHalf(0) - 2)
    ctx.lineTo(CUE_LEN, -cueHalf(CUE_LEN) - 2)
    ctx.lineTo(CUE_LEN, cueHalf(CUE_LEN) + 2)
    ctx.lineTo(0, cueHalf(0) + 2)
    ctx.closePath()
    ctx.fill()
    ctx.restore()
    ctx.save()
    ctx.translate(tipX, tipY)
    ctx.rotate(angle)
    ctx.scale(1, side)
    ctx.globalAlpha = scene.cueAlpha
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(this.cueImg, 0, -CUE_HALF, CUE_LEN, CUE_HALF * 2)
    ctx.restore()
  }

  /** The table in 3D (stage.ts), then over it the ring round a cue ball in hand and the aim's guide. */
  private draw3d(stage: Stage, scene: Scene) {
    const ctx = this.ctx
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height)
    const cue = scene.balls.find((b) => b.n === 0)
    let stick = null
    if (cue && cue.on && scene.aim !== null && scene.cueAlpha > 0) {
      const dx = Math.cos(scene.aim)
      const dy = Math.sin(scene.aim)
      const pull = 18 + scene.power * 260 + scene.stroke
      const from = scene.cueAt ?? cue
      stick = { tipX: from.x - dx * (R + pull), tipY: from.y - dy * (R + pull), dx, dy }
    }
    if (this.wide && this.glCanvas) {
      // This canvas can move on the window, or the window change size, without this canvas changing its own.
      const r = this.canvas.getBoundingClientRect()
      const p = this.placed
      if (r.left !== p.x || r.top !== p.y || this.glCanvas.clientWidth !== p.w || this.glCanvas.clientHeight !== p.h) this.placeStage()
    }
    stage.render(scene, stick)
    if (cue && cue.on) this.marks(scene, cue)
  }

  /** The ring round a cue ball in hand (and the head's area, when it must go there), and the aim's guide. */
  private marks(scene: Scene, cue: Ball) {
    const ctx = this.ctx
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
        // The kitchen, but not over the pockets' holes.
        ctx.save()
        ctx.beginPath()
        ctx.rect(0, 0, HEAD_X, W)
        ctx.clip()
        for (const p of POCKETS) {
          ctx.moveTo(p.x + p.r, p.y)
          ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2)
        }
        ctx.fillStyle = 'rgba(186, 230, 253, 0.05)'
        ctx.fill('evenodd')
        ctx.restore()
      }
    }
    // The guide stays while the cue ball is placed, with the cue lifted off the table.
    if (scene.aim !== null && scene.guide) this.drawGuide(scene, cue, Math.cos(scene.aim), Math.sin(scene.aim), px)
  }

  /**
   * The cue, lying along +x from its tip at 0, its light side up (-y), at the canvas's own
   * resolution: leather tip, ivory ferrule, maple shaft, a steel joint, an ebony forearm with
   * inlaid points, a linen wrap and an ebony butt that fades out (the cue never ends at the edge).
   * Then each of its slices is shaded as the round thing it is.
   */
  private makeCue() {
    const k = this.scale * this.dpr
    const c = document.createElement('canvas')
    c.width = Math.ceil(CUE_LEN * k)
    c.height = Math.ceil(CUE_HALF * 2 * k)
    const g = c.getContext('2d')!
    g.setTransform(k, 0, 0, k, 0, CUE_HALF * k)
    const outline = () => {
      g.beginPath()
      g.moveTo(1.5, -cueHalf(0) + 0.6)
      g.quadraticCurveTo(0, 0, 1.5, cueHalf(0) - 0.6)
      for (const x of [CUE_LEN]) g.lineTo(x, cueHalf(x))
      g.lineTo(CUE_LEN, -cueHalf(CUE_LEN))
      g.closePath()
    }
    outline()
    g.save()
    g.clip()
    const at = (f: number) => f * CUE_LEN
    const part = (from: number, to: number, fill: string | CanvasGradient) => {
      g.fillStyle = fill
      g.fillRect(from, -CUE_HALF, to - from, CUE_HALF * 2)
    }
    // Maple: pale, a little warmer towards the joint, with a few long faint grain lines.
    const maple = g.createLinearGradient(0, 0, at(0.56), 0)
    maple.addColorStop(0, '#f3e7cf')
    maple.addColorStop(1, '#dfc699')
    part(0, at(0.56), maple)
    g.strokeStyle = 'rgba(146, 108, 60, 0.16)'
    g.lineWidth = 0.35
    let seed = 11
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
    for (let i = 0; i < 9; i++) {
      const y = (rnd() - 0.5) * 2 * cueHalf(at(0.3))
      g.beginPath()
      g.moveTo(30, y * 0.6)
      g.bezierCurveTo(at(0.2), y + rnd() - 0.5, at(0.4), y * 1.1, at(0.56), y * (cueHalf(at(0.56)) / cueHalf(at(0.3))))
      g.stroke()
    }
    // Tip and ferrule.
    part(0, 9, '#1e4f9c')
    part(9, 30, '#f4efe4')
    // Steel joint.
    const steel = g.createLinearGradient(at(0.56), 0, at(0.58), 0)
    steel.addColorStop(0, '#94a3b8')
    steel.addColorStop(0.3, '#f1f5f9')
    steel.addColorStop(0.55, '#64748b')
    steel.addColorStop(1, '#cbd5e1')
    part(at(0.56), at(0.58), steel)
    // Ebony from there to the butt, with grain.
    part(at(0.58), CUE_LEN, '#17120f')
    g.strokeStyle = 'rgba(120, 96, 80, 0.18)'
    g.lineWidth = 0.4
    for (let i = 0; i < 7; i++) {
      const y = (rnd() - 0.5) * 2 * cueHalf(at(0.8))
      g.beginPath()
      g.moveTo(at(0.58), y * 0.8)
      g.bezierCurveTo(at(0.7), y + rnd() - 0.5, at(0.85), y, CUE_LEN, y * 1.05)
      g.stroke()
    }
    // Inlaid points: long sharp prongs of pale wood reaching from the wrap towards the tip, each
    // with a fine veneer of the accent around it.
    for (const [y, inset] of [[-0.55, 0], [0, 0.02], [0.55, 0]] as const) {
      const base = at(0.66)
      const top = at(0.59 + inset)
      const half = cueHalf(base)
      for (const [fill, grow] of [['#0369a1', 1.4], ['#efe3cc', 0]] as const) {
        g.beginPath()
        g.moveTo(base, (y - 0.3) * half - grow * 0.4)
        g.lineTo(top - grow * 2, y * cueHalf(top))
        g.lineTo(base, (y + 0.3) * half + grow * 0.4)
        g.closePath()
        g.fillStyle = fill
        g.fill()
      }
    }
    // Rings either side of the wrap, and the wrap: dark linen, wound.
    part(at(0.66), at(0.672), '#0369a1')
    part(at(0.672), at(0.676), '#e2e8f0')
    part(at(0.676), at(0.86), '#1b2333')
    g.strokeStyle = 'rgba(148, 163, 184, 0.14)'
    g.lineWidth = 0.5
    for (let x = at(0.676); x < at(0.86); x += 2.2) {
      g.beginPath()
      g.moveTo(x, -CUE_HALF)
      g.lineTo(x + 3, CUE_HALF)
      g.stroke()
    }
    part(at(0.86), at(0.864), '#e2e8f0')
    part(at(0.864), at(0.872), '#0369a1')
    // Round: each slice lit from above (-y), with a sharp highlight, a soft one, and dark edges.
    g.globalCompositeOperation = 'source-atop'
    const slices = 48
    for (let i = 0; i < slices; i++) {
      const x0 = (CUE_LEN / slices) * i
      const x1 = x0 + CUE_LEN / slices + 0.5
      const h = cueHalf((x0 + x1) / 2)
      const shade = g.createLinearGradient(0, -h, 0, h)
      shade.addColorStop(0, 'rgba(2, 6, 23, 0.55)')
      shade.addColorStop(0.12, 'rgba(255, 255, 255, 0.05)')
      shade.addColorStop(0.24, 'rgba(255, 255, 255, 0.6)')
      shade.addColorStop(0.32, 'rgba(255, 255, 255, 0.12)')
      shade.addColorStop(0.62, 'rgba(2, 6, 23, 0.08)')
      shade.addColorStop(0.86, 'rgba(2, 6, 23, 0.35)')
      shade.addColorStop(1, 'rgba(2, 6, 23, 0.7)')
      g.fillStyle = shade
      g.fillRect(x0, -h, x1 - x0, h * 2)
    }
    // Chalk on the tip: a dusting.
    g.globalCompositeOperation = 'source-atop'
    for (let i = 0; i < 40; i++) {
      g.fillStyle = `rgba(147, 197, 253, ${0.15 + rnd() * 0.25})`
      g.fillRect(rnd() * 8, (rnd() - 0.5) * 2 * cueHalf(4), 0.6, 0.6)
    }
    g.restore()
    // The butt fades out.
    g.globalCompositeOperation = 'destination-in'
    const fade = g.createLinearGradient(0, 0, CUE_LEN, 0)
    fade.addColorStop(0, '#000')
    fade.addColorStop(0.8, '#000')
    fade.addColorStop(1, 'rgba(0, 0, 0, 0)')
    g.fillStyle = fade
    g.fillRect(0, -CUE_HALF, CUE_LEN, CUE_HALF * 2)
    return c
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
