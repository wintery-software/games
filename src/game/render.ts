// Fits the table to its canvas, has stage.ts draw it in 3D under the canvas, and draws over it the
// ring round a cue ball in hand and the aim line.

import { hideAmbient } from '@/layouts/ambient'
import { sceneReady } from '@/layouts/curtain'
import type { Ball } from './physics'
import { Stage } from './stage'
import { D, FRAME, HEAD_X, L, POCKETS, R, W } from './table'

/**
 * A ball going down a pocket (see Match.sink): where it is and how fast it goes (mm, mm/s), its pocket's
 * middle and radius; `z` how far it has dropped and `vz` how fast it drops; `speed` how fast it came in;
 * `inside` once it is wholly over the hole; `knocked` once it has hit the pocket; `out` the way it leaves
 * along the pipe at the bottom.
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
    // (Absolute in a page that never scrolls stands where fixed would; glass reads what is fixed
    // last, over everything, but this in its place under the rest, as on screen.)
    if (wide) gl.style.cssText = 'position: absolute; inset: 0; width: 100%; height: 100%; z-index: -1'
    else gl.className = canvas.className
    gl.setAttribute('aria-hidden', 'true')
    gl.style.pointerEvents = 'none'
    try {
      this.stage = new Stage(gl, wide)
      // Over the whole window, it hangs from the body: glass reads the page down through each box
      // that holds a thing, and a box lower down (this canvas's) would hide the hall from the top bar.
      if (wide) document.body.prepend(gl)
      else canvas.before(gl)
      this.glCanvas = gl
      // The page's glow, away while the hall is over it (see layouts/ambient.ts).
      if (wide) this.ambient = hideAmbient()
    } catch {
      this.stage = null
      // (No 3D: nothing will draw, so nothing to wait for.)
      sceneReady(canvas)
    }
  }

  /** Brings the page's glow back (see the constructor). */
  private ambient: (() => void) | null = null

  /** The table is drawn without the graphics card (see Stage.software). */
  get software() {
    return this.stage?.software ?? false
  }

  /** Every ball turned some new way, for a new rack. */
  newRack() {
    this.stage?.newRack()
  }

  dispose() {
    this.stage?.dispose()
    this.glCanvas?.remove()
    this.ambient?.()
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

  /** The window's point (clientX, clientY), on the 3D picture's canvas (CSS px). */
  private onStage(cx: number, cy: number) {
    const r = this.glCanvas!.getBoundingClientRect()
    return { x: cx - r.left, y: cy - r.top }
  }

  /** Takes hold of a thing to play with at the window's point (clientX, clientY), if one is there: whether one was (see props.ts). */
  grab(cx: number, cy: number) {
    if (!this.stage) return false
    const p = this.onStage(cx, cy)
    return this.stage.grab(p.x, p.y)
  }

  /** Moves what is held to the window's point (clientX, clientY). */
  hold(cx: number, cy: number) {
    const p = this.onStage(cx, cy)
    this.stage?.hold(p.x, p.y)
  }

  /** A shot struck from (x, y) at `power`: its faint mark on the cloth (see Stage.mark). */
  mark(x: number, y: number, power: number) {
    this.stage?.mark(x, y, power)
  }

  /** Lets go of what is held. */
  letGo() {
    this.stage?.letGo()
  }

  toWorld(cx: number, cy: number) {
    const p = this.inverse.transformPoint(new DOMPoint(cx, cy))
    return { x: p.x, y: p.y }
  }

  toScreen(x: number, y: number) {
    const p = this.matrix.transformPoint(new DOMPoint(x, y))
    return { x: p.x, y: p.y }
  }


  private setWorld() {
    const m = this.matrix
    const d = this.dpr
    this.ctx.setTransform(m.a * d, m.b * d, m.c * d, m.d * d, m.e * d, m.f * d)
  }

  draw(scene: Scene) {
    const ctx = this.ctx
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height)
    const stage = this.stage
    if (!stage) return this.unsupported()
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

  /** No WebGL, so no table: say so where it would be. */
  private unsupported() {
    const ctx = this.ctx
    const d = this.dpr
    ctx.setTransform(d, 0, 0, d, 0, 0)
    ctx.fillStyle = 'rgba(148, 163, 184, 0.9)'
    ctx.font = '500 15px Geist, ui-sans-serif, sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText('浏览器不支持 WebGL 2', this.w / 2, this.h / 2)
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
