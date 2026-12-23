// The 3d glass renderer's ear on the kit (see glass3d.ts): what the kit's engine tells its own WebGL
// context, read as it goes in, so that a scene can draw the same glass with the same numbers. Loaded with
// every page (ui.tsx), before the kit's engine is made; it does nothing unless the glass renderer is "3d"
// (src/config/app.ts). Only the kit's own context is followed: three's contexts are not touched.

import { GLASS_RENDERER } from '@/config/app'

/** The glass of controls over a 3D scene is the scene's to draw (app config `glassRenderer`: "3d"). */
export const GLASS_3D = GLASS_RENDERER === '3d'

/** The kit's fragment shader: the one source with these words in it. */
const KIT_MARK = 'uniform sampler2D uBack, uFront;'

/** A uniform's value: how many numbers it takes (1–4), then them. */
export type Value = [number, number, number, number, number]
/** One frame of one glass: every uniform its program held, and the scissor of its draw (kit device px, bottom up). */
export type Frame = { u: Map<string, Value>; scissor: [number, number, number, number] | null }

/** The last frame the kit drew for each canvas of its glass, and whether it has cleared that canvas since. */
export const frames = new Map<HTMLCanvasElement, { frame: Frame; cleared: boolean; at: number }>()
/** Goes up with every frame the kit draws or clears. */
let version = 0
/** See `version`: a scene draws its glass again when what it drew is older than this. */
export const glassVersion = () => version
/** Told of every frame the kit draws or clears (glass3d.ts listens). */
export const onKitFrame: { fn: (() => void) | null } = { fn: null }
/** The kit's shaders, as the kit gave them to its context (empty until its engine is made). */
export const kitShaders = { vertex: '', fragment: '' }

/** While set, the shaders given are a scene's (glass3d.ts compiling the kit's), not the kit's. */
let own = false
/** Runs `fn` with the shaders it compiles taken as a scene's own, not the kit's. */
export function asOwn<T>(fn: () => T): T {
  own = true
  try {
    return fn()
  } finally {
    own = false
  }
}

/**
 * The kit's canvases whose glass a scene draws, hidden: the kit still works out every frame of theirs (the numbers are
 * what the scene draws from), but is spared drawing it and copying it there, which is the dear part and which nobody sees.
 * What such a canvas holds is old: it is let go of by a frame drawn on it for real (see `handBack`).
 */
const taken = new WeakSet<HTMLCanvasElement>()
export const take = (cv: HTMLCanvasElement) => void taken.add(cv)
export const isTaken = (cv: HTMLCanvasElement) => taken.has(cv)
/** Whether a frame the kit is about to draw on a taken canvas is still the scene's to draw (glass3d.ts answers). */
export const stillTaken: { fn: ((cv: HTMLCanvasElement, frame: Frame) => boolean) | null } = { fn: null }
/** Canvases given back that the kit has not drawn since. */
const owed = new WeakSet<HTMLCanvasElement>()
export const isOwed = (cv: HTMLCanvasElement) => owed.has(cv)
/** A taken canvas back to the kit: its next frame is drawn on it whole, whatever the kit last sent (it draws anew on a canvas that is not the size it gave it). Till then it has what it had. */
export function handBack(cv: HTMLCanvasElement) {
  if (!taken.delete(cv)) return
  owed.add(cv)
  const had = document.createElement('canvas')
  had.width = cv.width
  had.height = cv.height
  had.getContext('2d')?.drawImage(cv, 0, 0)
  cv.width++
  cv.getContext('2d')?.drawImage(had, 0, 0)
}

let kitCanvas: HTMLCanvasElement | OffscreenCanvas | null = null
/** The kit's last draw onto its own canvas, held back until the glass's canvas it is for is known: the kit clears that one next. */
let heldDraw: (() => void) | null = null
const drawHeld = () => {
  const d = heldDraw
  heldDraw = null
  d?.()
}
/** The canvas whose frame was not drawn: what would be copied onto it is not either. */
let spared: HTMLCanvasElement | null = null
/** The frame of the kit's last draw onto its own canvas, until it is copied onto a glass's canvas. */
let pending: Frame | null = null

function tap() {
  const gl2 = WebGL2RenderingContext.prototype
  const source = gl2.shaderSource
  const create = gl2.createShader
  // (Kept as each is made: to ask the context for a shader's type is to wait for all it is compiling, whoever's it is.)
  const vertexShaders = new WeakSet<WebGLShader>()
  gl2.createShader = function (this: WebGL2RenderingContext, type: number) {
    const shader = create.call(this, type)
    if (shader && type === this.VERTEX_SHADER) vertexShaders.add(shader)
    return shader
  }
  const kit = new WeakSet<WebGLShader>()
  const adopted = new WeakSet<WebGL2RenderingContext>()
  /** The last vertex shader each context was given: the kit's comes just before its fragment shader. */
  const vertex = new WeakMap<WebGL2RenderingContext, string>()
  // The kit's context is the one given the kit's fragment shader.
  gl2.shaderSource = function (this: WebGL2RenderingContext, shader: WebGLShader, src: string) {
    if (!own) {
      if (vertexShaders.has(shader)) vertex.set(this, src)
      else if (src.includes(KIT_MARK)) {
        kitShaders.fragment = src
        kitShaders.vertex = vertex.get(this) ?? ''
        kit.add(shader)
        if (!adopted.has(this)) {
          adopted.add(this)
          adopt(this, kit)
        }
      }
    }
    return source.call(this, shader, src)
  }
  // The kit draws each glass on its own canvas, then copies it onto the glass's canvas: that copy says whose frame it was.
  const draw2d = CanvasRenderingContext2D.prototype.drawImage
  const clear2d = CanvasRenderingContext2D.prototype.clearRect
  CanvasRenderingContext2D.prototype.drawImage = function (this: CanvasRenderingContext2D, ...a: unknown[]) {
    if (pending && a[0] === kitCanvas) {
      drawHeld()
      frames.set(this.canvas, { frame: pending, cleared: false, at: performance.now() })
      version++
      onKitFrame.fn?.()
      const spare = spared === this.canvas
      spared = null
      if (spare) return
      owed.delete(this.canvas)
    }
    return (draw2d as (...a: unknown[]) => void).apply(this, a)
  } as typeof draw2d
  CanvasRenderingContext2D.prototype.clearRect = function (this: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) {
    if (heldDraw && pending) {
      // A frame for this canvas: its copy follows.
      if (taken.has(this.canvas) && stillTaken.fn?.(this.canvas, pending)) {
        heldDraw = null
        spared = this.canvas
        return
      }
      taken.delete(this.canvas)
      drawHeld()
      return clear2d.call(this, x, y, w, h)
    }
    const f = frames.get(this.canvas)
    if (f && !f.cleared) {
      f.cleared = true
      owed.delete(this.canvas)
      version++
      onKitFrame.fn?.()
    }
    return clear2d.call(this, x, y, w, h)
  }
}

/** Follows what the kit's context is told: its methods on that one context only. */
function adopt(gl: WebGL2RenderingContext, kit: WeakSet<WebGLShader>) {
  kitCanvas = gl.canvas
  let main: WebGLProgram | null = null
  let current: WebGLProgram | null = null
  let toScreen = true
  let scissorOn = false
  let scissor: [number, number, number, number] = [0, 0, 0, 0]
  const names = new WeakMap<WebGLUniformLocation, string>()
  const held = new Map<string, Value>()
  const o = {
    attachShader: gl.attachShader.bind(gl),
    useProgram: gl.useProgram.bind(gl),
    getUniformLocation: gl.getUniformLocation.bind(gl),
    uniform1f: gl.uniform1f.bind(gl),
    uniform2f: gl.uniform2f.bind(gl),
    uniform3f: gl.uniform3f.bind(gl),
    uniform4f: gl.uniform4f.bind(gl),
    bindFramebuffer: gl.bindFramebuffer.bind(gl),
    enable: gl.enable.bind(gl),
    disable: gl.disable.bind(gl),
    scissor: gl.scissor.bind(gl),
    drawArrays: gl.drawArrays.bind(gl),
  }
  const keep = (loc: WebGLUniformLocation | null, n: number, a: number, b = 0, c = 0, d = 0) => {
    const name = loc && names.get(loc)
    if (name) held.set(name, [n, a, b, c, d])
  }
  Object.assign(gl, {
    attachShader(p: WebGLProgram, s: WebGLShader) {
      if (kit.has(s)) main = p
      o.attachShader(p, s)
    },
    useProgram(p: WebGLProgram | null) {
      drawHeld()
      current = p
      o.useProgram(p)
    },
    getUniformLocation(p: WebGLProgram, name: string) {
      const loc = o.getUniformLocation(p, name)
      if (loc && p === main) names.set(loc, name)
      return loc
    },
    uniform1f(l: WebGLUniformLocation | null, a: number) {
      keep(l, 1, a)
      o.uniform1f(l, a)
    },
    uniform2f(l: WebGLUniformLocation | null, a: number, b: number) {
      keep(l, 2, a, b)
      o.uniform2f(l, a, b)
    },
    uniform3f(l: WebGLUniformLocation | null, a: number, b: number, c: number) {
      keep(l, 3, a, b, c)
      o.uniform3f(l, a, b, c)
    },
    uniform4f(l: WebGLUniformLocation | null, a: number, b: number, c: number, d: number) {
      keep(l, 4, a, b, c, d)
      o.uniform4f(l, a, b, c, d)
    },
    bindFramebuffer(target: number, fb: WebGLFramebuffer | null) {
      drawHeld()
      if (target !== gl.READ_FRAMEBUFFER) toScreen = fb === null
      o.bindFramebuffer(target, fb)
    },
    enable(cap: number) {
      drawHeld()
      if (cap === gl.SCISSOR_TEST) scissorOn = true
      o.enable(cap)
    },
    disable(cap: number) {
      drawHeld()
      if (cap === gl.SCISSOR_TEST) scissorOn = false
      o.disable(cap)
    },
    scissor(x: number, y: number, w: number, h: number) {
      drawHeld()
      scissor = [x, y, w, h]
      o.scissor(x, y, w, h)
    },
    drawArrays(mode: number, first: number, count: number) {
      // A glass's frame: the kit's program drawn onto its own canvas (not into its frost's picture).
      drawHeld()
      if (current === main && toScreen) {
        pending = { u: new Map(held), scissor: scissorOn ? [...scissor] : null }
        heldDraw = () => o.drawArrays(mode, first, count)
      } else o.drawArrays(mode, first, count)
    },
  })
}

if (GLASS_3D && typeof window !== 'undefined' && typeof WebGL2RenderingContext !== 'undefined') tap()
