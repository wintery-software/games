// The wintery glass renderer's ear on the kit (see wintery.ts): what the kit's engine tells its own WebGL
// context, read as it goes in, so that the scene can draw the same glass with the same numbers. Loaded
// with every page (ui.tsx), before the kit's engine is made; it does nothing unless the renderer is
// wintery (src/config/app.ts).

import { GLASS_RENDERER } from '@/config/app'

export const WINTERY = GLASS_RENDERER === 'wintery'

/** The kit's fragment shader: the one source with these words in it. */
const KIT_MARK = 'uniform sampler2D uBack, uFront;'

// ── The kit's numbers, as they go into its context ─────────────────────────────────────────────────

/** A uniform's value: how many numbers it takes (1–4), then them. */
export type Value = [number, number, number, number, number]
/** One frame of one glass: every uniform its program held, and the scissor of its draw (kit device px, bottom up). */
export type Frame = { u: Map<string, Value>; scissor: [number, number, number, number] | null }

/** The last frame the kit drew for each canvas of its glass, and whether it has cleared it since. */
export const frames = new Map<HTMLCanvasElement, { frame: Frame; cleared: boolean }>()
/** Goes up with every frame the kit draws: a scene draws again when it has drawn glass older than this. */
let version = 0
/** See `version`. */
export const glassVersion = () => version
/** The kit's fragment shader, as the kit gave it to its context. */
export let kitFragment = ''

function tap() {
  const gl2 = WebGL2RenderingContext.prototype
  const source = gl2.shaderSource
  const kitShaders = new WeakSet<WebGLShader>()
  const adopted = new WeakSet<WebGL2RenderingContext>()
  // The kit's context is the one given the kit's fragment shader.
  gl2.shaderSource = function (this: WebGL2RenderingContext, shader: WebGLShader, src: string) {
    if (!own && src.includes(KIT_MARK)) {
      kitFragment = src
      kitShaders.add(shader)
      if (!adopted.has(this)) {
        adopted.add(this)
        adopt(this, kitShaders)
      }
    }
    return source.call(this, shader, src)
  }
  const draw2d = CanvasRenderingContext2D.prototype.drawImage
  const clear2d = CanvasRenderingContext2D.prototype.clearRect
  CanvasRenderingContext2D.prototype.drawImage = function (this: CanvasRenderingContext2D, ...a: unknown[]) {
    if (pending && a[0] === kitCanvas) {
      frames.set(this.canvas, { frame: pending, cleared: false })
      version++
    }
    return (draw2d as (...a: unknown[]) => void).apply(this, a)
  } as typeof draw2d
  CanvasRenderingContext2D.prototype.clearRect = function (this: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) {
    const f = frames.get(this.canvas)
    if (f && !f.cleared) {
      f.cleared = true
      version++
    }
    return clear2d.call(this, x, y, w, h)
  }
}

/** While set, the shaders given are the scene's own (wintery.ts compiling the kit's), not the kit's. */
let own = false
/** Runs `fn` with the shaders it gives a context not taken for the kit's. */
export function asOwn<T>(fn: () => T): T {
  own = true
  try {
    return fn()
  } finally {
    own = false
  }
}

let kitCanvas: HTMLCanvasElement | OffscreenCanvas | null = null
/** The frame of the kit's last draw onto its own canvas, until it is copied onto a glass's canvas. */
let pending: Frame | null = null

/** Follows what the kit's context is told (its methods on that one context only: three's are untouched). */
function adopt(gl: WebGL2RenderingContext, kitShaders: WeakSet<WebGLShader>) {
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
      if (kitShaders.has(s)) main = p
      o.attachShader(p, s)
    },
    useProgram(p: WebGLProgram | null) {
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
      if (target !== gl.READ_FRAMEBUFFER) toScreen = fb === null
      o.bindFramebuffer(target, fb)
    },
    enable(cap: number) {
      if (cap === gl.SCISSOR_TEST) scissorOn = true
      o.enable(cap)
    },
    disable(cap: number) {
      if (cap === gl.SCISSOR_TEST) scissorOn = false
      o.disable(cap)
    },
    scissor(x: number, y: number, w: number, h: number) {
      scissor = [x, y, w, h]
      o.scissor(x, y, w, h)
    },
    drawArrays(mode: number, first: number, count: number) {
      // A glass's frame: the kit's program drawn onto its own canvas (not into its frost's picture).
      if (current === main && toScreen) pending = { u: new Map(held), scissor: scissorOn ? [...scissor] : null }
      o.drawArrays(mode, first, count)
    },
  })
}

if (WINTERY && typeof window !== 'undefined' && typeof WebGL2RenderingContext !== 'undefined') tap()
