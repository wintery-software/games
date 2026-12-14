// The wintery glass renderer (app config `glassRenderer`: src/config/app.ts): the glass of a control
// that lies over a game's 3D scene, drawn by the scene's own renderer, inside its picture, on the frame
// the picture is made. It reads the picture where it already is, on the GPU: nothing is read back, and
// what lies behind the glass is never a frame or a snapshot old.
//
// The kit (src/components/liquid-glass) is not changed, and its glass is not drawn again here by other
// means: this is the kit's own glass, moved.
//
//   - The shaders are the kit's, as written in engine.ts (taken from its source at build time, below).
//   - Every number the shaders are given is the kit's: its engine works out each glass's frame as ever,
//     springs, light of a press, pull and all, and hands the numbers to its own WebGL context. They are
//     read there as they go in (tap.ts), the last set drawn for each glass kept.
//   - Only what is behind the glass is new: the scene's picture, read where it lies (`drawGlass`), in
//     place of the kit's picture of the page. And the size of a device pixel: the scene's (its full
//     pixel ratio), where the kit draws at 2× at most.
//
// The kit's own canvas for that glass is hidden while this draws it. Only glass whose host says so
// (`data-wintery`) and lies wholly over a scene that draws glass (`new Post(…, glass)`) is taken.
//
// Not yet: glass partly over the scene and partly over the page, popovers and menus, glass melted into a
// neighbour (COHESION), frosted glass large enough for the kit's frost pass, and the rim's fade from one
// picture of the surroundings to the next (its picture here is always the frame's own). What the rim
// mirrors is the scene alone, not the page's own things around the glass. And the kit still takes its own
// picture of the page for that glass, on its own times, though nothing shows it.

import type * as THREE from 'three'

import engineSource from '@/components/liquid-glass/engine.ts?raw'
import { WINTERY, asOwn, frames, glassVersion, kitFragment, type Frame } from './tap'

/** A shader of the kit's, as engine.ts writes it (a template literal with nothing put into it). */
function kitShader(name: string) {
  const m = new RegExp(`\\nconst ${name} = \`([^\`]*)\``).exec(engineSource)
  if (!m) throw new Error(`[wintery] no ${name} in the kit's engine.ts`)
  return m[1]
}
const VERTEX = kitShader('VERTEX')
const FRAGMENT = kitShader('FRAGMENT')
if (kitFragment && kitFragment !== FRAGMENT) console.warn('[wintery] the fragment shader taken from engine.ts is not the one the kit draws with')

/** The kit's: texels of its picture of the surroundings per CSS px (AROUND_SCALE in engine.ts). */
const AROUND_SCALE = 0.5

// ── Drawn in the scene's context ────────────────────────────────────────────────────────────────────

/** A picture on the GPU that can be drawn into, and its size. */
type Picture = { tex: WebGLTexture; fbo: WebGLFramebuffer; w: number; h: number; mips: boolean }

type Gpu = {
  program: WebGLProgram
  locs: Map<string, WebGLUniformLocation | null>
  copy: WebGLProgram
  copyAt: WebGLUniformLocation | null
  vao: WebGLVertexArrayObject
  blank: WebGLTexture
  /** Each glass's pictures: what lies behind it, what surrounds it, and its frame. */
  of: Map<HTMLCanvasElement, { back: Picture | null; around: Picture | null; out: Picture | null }>
}

const gpus = new WeakMap<WebGL2RenderingContext, Gpu | null>()
/** The version of the kit's frames each scene last drew (see `glassChanged`). */
const drawnAt = new WeakMap<WebGL2RenderingContext, number>()

const COPY = `#version 300 es
precision highp float;
uniform sampler2D uT;
uniform vec2 uAt;
out vec4 o;
void main() { o = texelFetch(uT, ivec2(gl_FragCoord.xy - uAt), 0); }
`

function gpuOf(gl: WebGL2RenderingContext): Gpu | null {
  if (gpus.has(gl)) return gpus.get(gl)!
  const link = (fs: string) => {
    const make = (type: number, src: string) => {
      const s = gl.createShader(type)!
      gl.shaderSource(s, src)
      gl.compileShader(s)
      return s
    }
    const vs = make(gl.VERTEX_SHADER, VERTEX)
    const f = make(gl.FRAGMENT_SHADER, fs)
    const p = gl.createProgram()!
    gl.attachShader(p, vs)
    gl.attachShader(p, f)
    gl.bindAttribLocation(p, 0, 'a')
    gl.linkProgram(p)
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
      console.warn('[wintery] shader failed', gl.getShaderInfoLog(f), gl.getProgramInfoLog(p))
      return null
    }
    return p
  }
  const program = asOwn(() => link(FRAGMENT))
  const copy = link(COPY)
  if (!program || !copy) {
    gpus.set(gl, null)
    return null
  }
  const vao = gl.createVertexArray()!
  gl.bindVertexArray(vao)
  const buf = gl.createBuffer()
  gl.bindBuffer(gl.ARRAY_BUFFER, buf)
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
  gl.enableVertexAttribArray(0)
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)
  gl.bindVertexArray(null)
  const blank = gl.createTexture()!
  gl.bindTexture(gl.TEXTURE_2D, blank)
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4))
  gl.useProgram(program)
  // The kit's texture units (engine.ts).
  gl.uniform1i(gl.getUniformLocation(program, 'uBack'), 0)
  gl.uniform1i(gl.getUniformLocation(program, 'uFront'), 1)
  gl.uniform1i(gl.getUniformLocation(program, 'uAround'), 2)
  gl.uniform1i(gl.getUniformLocation(program, 'uFrostPic'), 3)
  gl.useProgram(copy)
  gl.uniform1i(gl.getUniformLocation(copy, 'uT'), 0)
  const g: Gpu = { program, locs: new Map(), copy, copyAt: gl.getUniformLocation(copy, 'uAt'), vao, blank, of: new Map() }
  gpus.set(gl, g)
  return g
}

/** A picture of at least w × h (it only grows; made again when it must), with every mip level when `mips`. */
function room(gl: WebGL2RenderingContext, p: Picture | null, w: number, h: number, mips: boolean): Picture {
  if (p && p.w === w && p.h === h) return p
  if (p) {
    gl.deleteTexture(p.tex)
    gl.deleteFramebuffer(p.fbo)
  }
  const tex = gl.createTexture()!
  gl.bindTexture(gl.TEXTURE_2D, tex)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mips ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR)
  gl.texStorage2D(gl.TEXTURE_2D, mips ? Math.floor(Math.log2(Math.max(w, h))) + 1 : 1, gl.RGBA8, w, h)
  const fbo = gl.createFramebuffer()!
  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo)
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0)
  return { tex, fbo, w, h, mips }
}

/**
 * Puts a part of the scene's picture into `p`: the part from (x, y), w × h device px, top down, scaled to
 * fill it. Rows come bottom up, as the kit's textures do (it uploads its pictures flipped). What lies
 * outside the picture stays empty, as the kit's picture of the page is where there is no page.
 */
function take(gl: WebGL2RenderingContext, p: Picture, x: number, y: number, w: number, h: number, bh: number) {
  gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, p.fbo)
  gl.clearBufferfv(gl.COLOR, 0, [0, 0, 0, 0])
  gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null)
  const exact = w === p.w && h === p.h
  gl.blitFramebuffer(x, bh - y - h, x + w, bh - y, 0, 0, p.w, p.h, gl.COLOR_BUFFER_BIT, exact ? gl.NEAREST : gl.LINEAR)
  if (p.mips) {
    gl.bindTexture(gl.TEXTURE_2D, p.tex)
    gl.generateMipmap(gl.TEXTURE_2D)
  }
}

/** Whether the kit has drawn glass since this scene last drew it: the scene's picture goes out again then. */
export function glassChanged(renderer: THREE.WebGLRenderer) {
  return WINTERY && drawnAt.get(renderer.getContext() as WebGL2RenderingContext) !== glassVersion()
}

/**
 * Draws the glass that lies over this scene into its picture, just made (on the screen's buffer): each
 * glass reads the picture under and around it first, then all are drawn over it. Three's state is
 * given back as it was.
 */
export function drawGlass(renderer: THREE.WebGLRenderer) {
  if (!WINTERY) return
  const gl = renderer.getContext() as WebGL2RenderingContext
  drawnAt.set(gl, glassVersion())
  const scene = renderer.domElement
  const R = scene.getBoundingClientRect()
  const bw = gl.drawingBufferWidth
  const bh = gl.drawingBufferHeight
  if (!R.width || !bw) return
  /** Device px of the scene's picture per CSS px: its full pixel ratio. */
  const s = bw / R.width
  type Item = { cv: HTMLCanvasElement; frame: Frame; x: number; y: number; w: number; h: number; unit: number; reach: number; aw: number; ah: number }
  const items: Item[] = []
  for (const [cv, f] of frames) {
    if (!cv.isConnected) {
      frames.delete(cv)
      continue
    }
    if (!cv.parentElement?.hasAttribute('data-wintery')) continue
    const C = cv.getBoundingClientRect()
    const over = C.width > 0 && C.left >= R.left - 0.5 && C.top >= R.top - 0.5 && C.right <= R.right + 0.5 && C.bottom <= R.bottom + 0.5
    const css = f.frame.u.get('uCssPx')
    if (!over || f.cleared || !css) {
      // Not wholly over this scene: the kit's own canvas shows it, as ever.
      if (cv.style.visibility === 'hidden') cv.style.visibility = ''
      continue
    }
    const unit = 1 / css[1]
    const reach = (f.frame.u.get('uReach')?.[1] ?? 0) * unit
    items.push({
      cv,
      frame: f.frame,
      // Where the page puts the kit's canvas, to the device pixel (Chrome, measured: the next one up).
      x: Math.ceil((C.left - R.left) * s - 1e-3),
      y: Math.ceil((C.top - R.top) * s - 1e-3),
      w: Math.max(2, Math.round(C.width * s)),
      h: Math.max(2, Math.round(C.height * s)),
      unit,
      reach,
      aw: Math.max(2, Math.ceil((C.width + 2 * reach) * AROUND_SCALE)),
      ah: Math.max(2, Math.ceil((C.height + 2 * reach) * AROUND_SCALE)),
    })
  }
  if (!items.length) return
  const g = gpuOf(gl)
  if (!g) return
  renderer.resetState()
  gl.disable(gl.SCISSOR_TEST)
  gl.disable(gl.BLEND)
  gl.disable(gl.DEPTH_TEST)
  gl.disable(gl.CULL_FACE)
  gl.colorMask(true, true, true, true)
  // First what every glass reads, all of it from the scene's picture alone (no glass on it yet).
  for (const it of items) {
    let own = g.of.get(it.cv)
    if (!own) g.of.set(it.cv, (own = { back: null, around: null, out: null }))
    own.back = room(gl, own.back, it.w, it.h, true)
    take(gl, own.back, it.x, it.y, it.w, it.h, bh)
    if (it.reach > 0) {
      own.around = room(gl, own.around, it.aw, it.ah, true)
      const ax = Math.round((it.x / s - it.reach) * s)
      const ay = Math.round((it.y / s - it.reach) * s)
      take(gl, own.around, ax, ay, Math.round((it.aw / AROUND_SCALE) * s), Math.round((it.ah / AROUND_SCALE) * s), bh)
    }
    own.out = room(gl, own.out, it.w, it.h, false)
  }
  // Then each glass: the kit's program with the kit's numbers, into a picture of its own canvas's size
  // (the shader works from the pixel it draws, as on the kit's canvas), then over the scene.
  gl.bindVertexArray(g.vao)
  for (const it of items) {
    const own = g.of.get(it.cv)!
    const u = new Map(it.frame.u)
    const unit = it.unit
    // The size of a device pixel: the scene's.
    const kitPx = (u.get('uUnit')?.[1] ?? unit) / unit
    u.set('uSize', [2, it.w, it.h, 0, 0])
    u.set('uUnit', [1, unit * s, 0, 0, 0])
    u.set('uDevicePx', [1, 1 / (unit * s), 0, 0, 0])
    u.set('uBlurShift', [1, Math.log2(Math.max((unit * s) / 2.27, 1e-3)), 0, 0, 0])
    // The picture behind is whole: never smaller (see BACK_SKIP in engine.ts).
    u.set('uBackSkip', [1, 0, 0, 0, 0])
    // The surroundings, as they are around the glass now.
    if (own.around) u.set('uAroundBox', [4, -it.reach / unit, -it.reach / unit, it.aw / AROUND_SCALE / unit, it.ah / AROUND_SCALE / unit])
    // (The frost's own pass is not here: such glass is not taken.)
    u.set('uFrostPass', [4, 0, 1, 0, 0])
    gl.bindFramebuffer(gl.FRAMEBUFFER, own.out!.fbo)
    gl.viewport(0, 0, it.w, it.h)
    gl.useProgram(g.program)
    for (const [name, v] of u) {
      let loc = g.locs.get(name)
      if (loc === undefined) g.locs.set(name, (loc = gl.getUniformLocation(g.program, name)))
      if (!loc) continue
      if (v[0] === 1) gl.uniform1f(loc, v[1])
      else if (v[0] === 2) gl.uniform2f(loc, v[1], v[2])
      else if (v[0] === 3) gl.uniform3f(loc, v[1], v[2], v[3])
      else gl.uniform4f(loc, v[1], v[2], v[3], v[4])
    }
    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D, own.back!.tex)
    gl.activeTexture(gl.TEXTURE1)
    gl.bindTexture(gl.TEXTURE_2D, g.blank)
    gl.activeTexture(gl.TEXTURE2)
    gl.bindTexture(gl.TEXTURE_2D, own.around?.tex ?? g.blank)
    gl.activeTexture(gl.TEXTURE3)
    gl.bindTexture(gl.TEXTURE_2D, g.blank)
    // Only where the kit's frame is anything but empty (its scissor), at this pixel size.
    const k = s / kitPx
    const sc = it.frame.scissor
    const box = sc ? [Math.floor(sc[0] * k), Math.floor(sc[1] * k), 0, 0] : [0, 0, it.w, it.h]
    if (sc) {
      box[2] = Math.min(it.w, Math.ceil((sc[0] + sc[2]) * k)) - box[0]
      box[3] = Math.min(it.h, Math.ceil((sc[1] + sc[3]) * k)) - box[1]
    }
    gl.enable(gl.SCISSOR_TEST)
    gl.scissor(box[0], box[1], box[2], box[3])
    gl.drawArrays(gl.TRIANGLES, 0, 3)
    // Over the scene, as the page puts the kit's canvas over it (premultiplied).
    const ox = it.x
    const oy = bh - it.y - it.h
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    gl.viewport(ox, oy, it.w, it.h)
    gl.scissor(ox + box[0], oy + box[1], box[2], box[3])
    gl.enable(gl.BLEND)
    gl.blendEquation(gl.FUNC_ADD)
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
    gl.useProgram(g.copy)
    gl.uniform2f(g.copyAt, ox, oy)
    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D, own.out!.tex)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
    gl.disable(gl.BLEND)
    gl.disable(gl.SCISSOR_TEST)
    if (it.cv.style.visibility !== 'hidden') it.cv.style.visibility = 'hidden'
  }
  gl.bindVertexArray(null)
  renderer.resetState()
}

/** The scene is gone: the kit's own canvases show its glass again. */
export function releaseGlass(renderer: THREE.WebGLRenderer) {
  if (!WINTERY) return
  const gl = renderer.getContext() as WebGL2RenderingContext
  const g = gpus.get(gl)
  if (!g) return
  for (const cv of g.of.keys()) cv.style.visibility = ''
  g.of.clear()
}
