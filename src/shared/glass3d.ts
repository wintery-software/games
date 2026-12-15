// The 3d glass renderer (app config `glassRenderer`: "3d", src/config/app.ts): the glass of a control that
// lies over a game's 3D scene is drawn by the scene's own renderer, into its picture, on the frame that picture
// goes out. It reads the picture where it lies, on the GPU: nothing is read back, and what shows through the
// glass is never a frame or a snapshot old.
//
// It is the kit's own glass, moved (src/components/liquid-glass): its shaders, and every number they are given.
// The kit's engine works out each glass's frame as ever (springs, the light of a press, pull and all) and hands
// the numbers to its own WebGL context, where they are read as they go in (glassTap.ts). Only what lies behind
// the glass is new: the scene's picture, read where it lies, at the scene's pixel size.
//
// Which glass: every glass of the kit's layers (GlassLayer: buttons, cards, toasts) and the controls of its
// menus (GlassPopup: a menu's or a popover's button, while it is closed) that lies over a scene, in no dialog
// or menu, whatever the game. Its host is marked `data-glass-3d`: the kit then takes no picture of the page
// for it (the one change made to the kit, in glass-layer.tsx and glass-popup.tsx), and its own canvas is
// hidden while the scene draws it. A menu or popover that opens goes back to the kit's own drawing until it
// has closed (over a scene that is paused meanwhile). Glass of the kit's other kinds (a lens, a badge) is the
// kit's, as ever.
//
// A shade the page lays over the scene under the glass (an empty element whose background is a linear
// gradient, as a game darkens its foot with) is in the kit's picture of the page, so the kit's glass is seen
// through it, not under it. Here it is drawn into the scene's picture first and the page's own copy hidden:
// the glass reads it and lies over it, as the kit's does.
//
// The glass is drawn where its canvas is on the frame it goes out: every place is measured in the same
// animation frame as the scene's picture is sent, and kept until anything could have moved it (a resize, a
// change to the page, a transition or an animation running, the kit drawing that glass anew, a scroll).

import type * as THREE from 'three'

import { DEV_PANEL } from './devTools'
import { GLASS_3D, asOwn, frames, glassVersion, kitShaders, onKitFrame, type Frame, type Value } from './glassTap'

/** On a host: its glass is a scene's to draw, and the kit takes no picture of the page for it (glass-layer.tsx). */
const MARK = 'data-glass-3d'
/** The kit's: texels of its picture of the surroundings per CSS px (AROUND_SCALE in engine.ts). */
const AROUND_SCALE = 0.5
/** Glass in these is over the page, not over a scene. */
const LAYERS = '[role=dialog],[role=alertdialog],[role=menu],[role=listbox],[role=tooltip]'

// ── Where things are ────────────────────────────────────────────────────────────────────────────────
//
// Places are read in the animation frame the scene draws in, and only when something may have moved
// them since they were last read: `epoch` goes up with every such change, and while any transition or
// animation runs on the page every frame reads them again.

let epoch = 1
const bump = () => {
  epoch++
}
/** The transitions and animations running now, by element. */
const running = new Map<Element, { names: Set<string>; since: number }>()
/** Past this, a transition or an animation that has said nothing more is taken to have ended (its element went, say). */
const RUNNING_MOST_MS = 4000

function hot(now: number) {
  for (const [el, r] of running) if (!el.isConnected || now - r.since > RUNNING_MOST_MS) running.delete(el)
  return running.size > 0
}

let listening = false
let observer: ResizeObserver | null = null
const observed = new WeakSet<Element>()
/** Elements this file writes to itself (the kit's canvases, the shades): what is done to them moves nothing. */
const ours = new WeakSet<Element>()

function listen() {
  if (listening || typeof window === 'undefined') return
  listening = true
  const start = (e: Event) => {
    const t = e.target as Element
    const name = (e as TransitionEvent).propertyName ?? (e as AnimationEvent).animationName ?? ''
    const r = running.get(t)
    if (r) {
      r.names.add(name)
      r.since = performance.now()
    } else running.set(t, { names: new Set([name]), since: performance.now() })
    bump()
  }
  const end = (e: Event) => {
    const t = e.target as Element
    const name = (e as TransitionEvent).propertyName ?? (e as AnimationEvent).animationName ?? ''
    const r = running.get(t)
    if (r) {
      r.names.delete(name)
      if (!r.names.size) running.delete(t)
    }
    bump()
  }
  for (const type of ['transitionrun', 'animationstart']) document.addEventListener(type, start, true)
  for (const type of ['transitionend', 'transitioncancel', 'animationend', 'animationcancel']) document.addEventListener(type, end, true)
  addEventListener('resize', bump)
  addEventListener('orientationchange', bump)
  addEventListener('scroll', bump, { capture: true, passive: true })
  observer = new ResizeObserver(bump)
  observer.observe(document.documentElement)
  new MutationObserver((list) => {
    for (const m of list)
      if (m.type === 'childList' || !ours.has(m.target as Element)) {
        bump()
        shadesDue = true
        return
      }
  }).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'style', 'hidden', 'aria-expanded', 'data-state'] })
}

/** Watched for a change of size: a host and the box it sits in. */
function watch(el: Element | null) {
  if (!el || !observer || observed.has(el)) return
  observed.add(el)
  observer.observe(el)
}

// ── The scenes ──────────────────────────────────────────────────────────────────────────────────────

type Place = { x: number; y: number; w: number; h: number }

/** One glass as a scene draws it, measured in CSS px from the viewport's top left. */
type Item = {
  cv: HTMLCanvasElement
  host: HTMLElement
  frame: Frame
  /** The kit's canvas on screen. */
  box: Place
  /** Screen px per CSS px of the kit's canvas (its host's scale, and its ancestors'). */
  scale: number
  opacity: number
}

type Scene = {
  renderer: THREE.WebGLRenderer
  canvas: HTMLCanvasElement
  present: () => void
  /** The page's time of the animation frame the scene last sent its picture in (see `frameTime`), and what it held. */
  sentAt: number
  drawn: string
  items: Item[]
  shades: Shade[]
  /** Whether the scene has sent a picture yet (its composer's buffers hold one). */
  sent: boolean
}

const scenes = new Set<Scene>()

/** The page's time of this animation frame: the same for every callback of one frame. */
const frameTime = () => (document.timeline.currentTime as number | null) ?? performance.now()

/** What a glass's canvas was measured as, and at which epoch. */
const measured = new WeakMap<HTMLCanvasElement, { epoch: number; at: number; box: Place; scale: number; opacity: number; seen: boolean }>()
const sceneBoxes = new WeakMap<HTMLCanvasElement, { epoch: number; box: DOMRect }>()

function sceneBox(c: HTMLCanvasElement, fresh: boolean) {
  const m = sceneBoxes.get(c)
  if (m && !fresh && m.epoch === epoch) return m.box
  const box = c.getBoundingClientRect()
  sceneBoxes.set(c, { epoch, box })
  return box
}

/** How much of a host shows: the product of its and its ancestors' opacity; 0 when it is not shown at all. */
function opacityOf(host: HTMLElement) {
  if (host.checkVisibility && !host.checkVisibility({ visibilityProperty: true } as CheckVisibilityOptions)) return 0
  let o = 1
  for (let el: Element | null = host; el && el !== document.body; el = el.parentElement) {
    const v = parseFloat(getComputedStyle(el).opacity)
    if (!Number.isNaN(v)) o *= v
    if (o <= 0) return 0
  }
  return o
}

/** The host of a canvas of the kit's that a scene may draw: a layer's or a menu's control, over the page's own scene. */
function hostOf(cv: HTMLCanvasElement): HTMLElement | null {
  // (The kit's layers and its menus' controls lay their canvas under what they hold: z-index −1.)
  if (cv.style.zIndex !== '-1') return null
  const host = cv.parentElement
  if (!host || !host.hasAttribute('data-glass-host')) return null
  if (host.parentElement?.closest('[data-glass-host]') || host.closest(LAYERS)) return null
  return host
}

/** Whether a frame is one this file can draw: not a menu's control open or opening (its surface is the kit's own). */
function drawable(host: HTMLElement, frame: Frame) {
  if (host.getAttribute('aria-expanded') === 'true') return false
  const blob = frame.u.get('uBlob')
  return !blob || (blob[3] === 0 && blob[4] === 0)
}

let broken = false

/**
 * Sorts every glass of the kit's onto the scene under it, measures what must be measured on this frame, and
 * marks (or lets go of) the hosts. Done once a frame, by whichever scene asks first.
 */
let sortedAt = ''
function sort(now: number) {
  const at = `${now}:${glassVersion()}:${epoch}`
  if (sortedAt === at) return
  sortedAt = at
  const all = hot(performance.now())
  for (const s of scenes) s.items = []
  if (!scenes.size) return
  const list = [...scenes]
  for (const [cv, f] of frames) {
    if (!cv.isConnected) {
      frames.delete(cv)
      continue
    }
    const host = hostOf(cv)
    let scene: Scene | undefined
    let m = measured.get(cv)
    if (host && !broken && !f.cleared && f.frame.u.get('uCssPx') && drawable(host, f.frame)) {
      if (!m || all || m.epoch !== epoch || m.at !== f.at) {
        const C = cv.getBoundingClientRect()
        const css = parseFloat(cv.style.width) || C.width
        m = { epoch, at: f.at, box: { x: C.left, y: C.top, w: C.width, h: C.height }, scale: css > 0 ? C.width / css : 1, opacity: opacityOf(host), seen: C.width > 0 && C.height > 0 }
        measured.set(cv, m)
        watch(host)
        watch(host.parentElement)
      }
      if (m.seen) {
        const cx = m.box.x + m.box.w / 2
        const cy = m.box.y + m.box.h / 2
        scene = list.find((s) => {
          const R = sceneBox(s.canvas, all)
          return cx >= R.left && cx <= R.right && cy >= R.top && cy <= R.bottom
        })
      }
    }
    if (scene && host && m) {
      if (!host.hasAttribute(MARK)) host.setAttribute(MARK, '')
      scene.items.push({ cv, host, frame: f.frame, box: m.box, scale: m.scale, opacity: m.opacity })
    } else let_go(cv, host ?? cv.parentElement)
  }
  if (shadesDue || all) findShades()
  for (const s of scenes) s.shades = shades.filter((d) => d.el.isConnected && overlaps(d, sceneBox(s.canvas, all)))
}

/** A glass the scene no longer draws: the kit's own canvas shows it again, and the kit takes its picture of the page again. */
function let_go(cv: HTMLCanvasElement, host: Element | null) {
  if (cv.style.visibility === 'hidden') cv.style.visibility = ''
  if (host?.hasAttribute(MARK)) {
    host.removeAttribute(MARK)
    host.dispatchEvent(new Event('glass-measure'))
  }
}

// ── The page's shades ───────────────────────────────────────────────────────────────────────────────

type Shade = { el: HTMLElement; box: Place; dir: [number, number]; stops: number[]; at: number[] } | { el: HTMLElement; box: null }
let shades: Shade[] = []
let shadesDue = true

const overlaps = (d: Shade, R: DOMRect) => !!d.box && d.box.x < R.right && d.box.x + d.box.w > R.left && d.box.y < R.bottom && d.box.y + d.box.h > R.top

const probe = typeof document !== 'undefined' ? document.createElement('canvas').getContext('2d', { willReadFrequently: true }) : null
/** A CSS colour as premultiplied RGBA (0–1). */
function rgba(css: string): [number, number, number, number] {
  if (!probe) return [0, 0, 0, 0]
  probe.clearRect(0, 0, 1, 1)
  probe.fillStyle = '#000'
  probe.fillStyle = css
  probe.fillRect(0, 0, 1, 1)
  const d = probe.getImageData(0, 0, 1, 1).data
  const a = d[3] / 255
  return [(d[0] / 255) * a, (d[1] / 255) * a, (d[2] / 255) * a, a]
}
/** Splits at the commas not inside brackets. */
function args(s: string) {
  const out: string[] = []
  let depth = 0
  let from = 0
  for (let i = 0; i < s.length; i++) {
    if (s[i] === '(') depth++
    else if (s[i] === ')') depth--
    else if (s[i] === ',' && !depth) {
      out.push(s.slice(from, i).trim())
      from = i + 1
    }
  }
  out.push(s.slice(from).trim())
  return out
}
const WAYS: Record<string, [number, number]> = { 'to top': [0, 1], 'to bottom': [0, -1], 'to right': [1, 0], 'to left': [-1, 0] }

/** The shades on the page now: empty elements whose only paint is a linear gradient along one side. */
function findShades() {
  shadesDue = false
  const next: Shade[] = []
  for (const el of document.querySelectorAll<HTMLElement>('div:empty')) {
    const cs = getComputedStyle(el)
    const m = /^linear-gradient\((.*)\)$/.exec(cs.backgroundImage)
    if (!m || cs.display === 'none') continue
    if (rgba(cs.backgroundColor)[3] > 0 || cs.boxShadow !== 'none' || parseFloat(cs.borderTopWidth) > 0) continue
    ours.add(el)
    const B = el.getBoundingClientRect()
    const parts = args(m[1])
    // (A way to mix the colours in, "to top in oklab", is not kept: the stops are mixed as the browser shows them, near enough.)
    const dir = WAYS[parts[0].replace(/\s+in\s+.*$/, '')]
    if (!dir || !B.width || !B.height) {
      next.push({ el, box: null })
      continue
    }
    const stops: number[] = []
    const at: number[] = []
    const list = parts.slice(1)
    list.forEach((p, i) => {
      const pm = /^(.*?)(?:\s+(-?[\d.]+)%)?$/.exec(p)!
      stops.push(...rgba(pm[1]))
      at.push(pm[2] !== undefined ? +pm[2] / 100 : i / Math.max(list.length - 1, 1))
    })
    next.push({ el, box: { x: B.left, y: B.top, w: B.width, h: B.height }, dir, stops, at })
  }
  for (const d of shades) if (!next.some((n) => n.el === d.el) && d.el.style.visibility === 'hidden') d.el.style.visibility = ''
  shades = next
}

// ── Drawn in the scene's context ────────────────────────────────────────────────────────────────────

/** A picture on the GPU that can be drawn into, and its size. */
type Picture = { tex: WebGLTexture; fbo: WebGLFramebuffer; w: number; h: number; mips: boolean }

type Gpu = {
  program: WebGLProgram
  locs: Map<string, WebGLUniformLocation | null>
  copy: WebGLProgram
  copyAt: WebGLUniformLocation | null
  copyAlpha: WebGLUniformLocation | null
  shade: WebGLProgram
  shadeLocs: Record<'box' | 'dir' | 'stop' | 'at' | 'count', WebGLUniformLocation | null>
  vao: WebGLVertexArrayObject
  blank: WebGLTexture
  /** Each glass's pictures: what lies behind it, what surrounds it, and its frame. */
  of: Map<HTMLCanvasElement, { back: Picture | null; around: Picture | null; out: Picture | null }>
}

const gpus = new WeakMap<WebGL2RenderingContext, Gpu | null>()

const PLAIN_VERTEX = `#version 300 es
in vec2 a;
void main() { gl_Position = vec4(a, 0.0, 1.0); }
`
/** A glass's frame, put over the scene as the page lays the kit's canvas over it (premultiplied, with its host's opacity). */
const COPY = `#version 300 es
precision highp float;
uniform sampler2D uT;
uniform vec2 uAt;
uniform float uAlpha;
out vec4 o;
void main() { o = texelFetch(uT, ivec2(gl_FragCoord.xy - uAt), 0) * uAlpha; }
`
/** A shade: a linear gradient of up to six stops along one side of its box (premultiplied). */
const SHADE = `#version 300 es
precision highp float;
uniform vec4 uBox;
uniform vec2 uDir;
uniform vec4 uStop[6];
uniform float uAt[6];
uniform int uCount;
out vec4 o;
void main() {
  vec2 p = (gl_FragCoord.xy - uBox.xy) / uBox.zw;
  float t = uDir.x > 0.5 ? p.x : uDir.x < -0.5 ? 1.0 - p.x : uDir.y > 0.5 ? p.y : 1.0 - p.y;
  vec4 c = uStop[0];
  for (int i = 1; i < 6; i++) {
    if (i >= uCount) break;
    if (t >= uAt[i - 1]) c = mix(uStop[i - 1], uStop[i], clamp((t - uAt[i - 1]) / max(uAt[i] - uAt[i - 1], 1e-5), 0.0, 1.0));
  }
  o = c;
}
`

function gpuOf(gl: WebGL2RenderingContext): Gpu | null {
  if (gpus.has(gl)) return gpus.get(gl)!
  const link = (vs: string, fs: string) => {
    const make = (type: number, src: string) => {
      const s = gl.createShader(type)!
      gl.shaderSource(s, src)
      gl.compileShader(s)
      return s
    }
    const v = make(gl.VERTEX_SHADER, vs)
    const f = make(gl.FRAGMENT_SHADER, fs)
    const p = gl.createProgram()!
    gl.attachShader(p, v)
    gl.attachShader(p, f)
    gl.bindAttribLocation(p, 0, 'a')
    gl.linkProgram(p)
    gl.deleteShader(v)
    gl.deleteShader(f)
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
      console.warn('[glass3d] a shader did not link', gl.getProgramInfoLog(p))
      return null
    }
    return p
  }
  const program = kitShaders.fragment ? asOwn(() => link(kitShaders.vertex || PLAIN_VERTEX, kitShaders.fragment)) : null
  const copy = link(PLAIN_VERTEX, COPY)
  const shade = link(PLAIN_VERTEX, SHADE)
  if (!program || !copy || !shade) {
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
  const at = (n: string) => gl.getUniformLocation(shade, n)
  const g: Gpu = {
    program,
    locs: new Map(),
    copy,
    copyAt: gl.getUniformLocation(copy, 'uAt'),
    copyAlpha: gl.getUniformLocation(copy, 'uAlpha'),
    shade,
    shadeLocs: { box: at('uBox'), dir: at('uDir'), stop: at('uStop'), at: at('uAt'), count: at('uCount') },
    vao,
    blank,
    of: new Map(),
  }
  gpus.set(gl, g)
  return g
}

/** A picture of w × h (made again when that changes), with every mip level when `mips`. */
function room(gl: WebGL2RenderingContext, p: Picture | null, w: number, h: number, mips: boolean): Picture {
  if (p && p.w === w && p.h === h) return p
  if (p) drop(gl, p)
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

function drop(gl: WebGL2RenderingContext, p: Picture) {
  gl.deleteTexture(p.tex)
  gl.deleteFramebuffer(p.fbo)
}

/**
 * Puts a part of the scene's picture into `p`: the part from (x, y), w × h device px, top down, scaled to fill
 * it. Rows come bottom up, as the kit's textures do (it uploads its pictures flipped). What lies outside the
 * picture stays empty, as the kit's picture of the page is where there is no page.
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

/** The key of what a scene would draw now: it draws again when this changes. */
function keyOf(s: Scene) {
  let k = ''
  for (const it of s.items) k += `${it.box.x.toFixed(2)},${it.box.y.toFixed(2)},${it.box.w.toFixed(2)},${it.box.h.toFixed(2)},${it.opacity.toFixed(3)},${measured.get(it.cv)?.at ?? 0};`
  k += '|'
  for (const d of s.shades) if (d.box) k += `${d.box.x.toFixed(1)},${d.box.y.toFixed(1)},${d.box.w.toFixed(1)},${d.box.h.toFixed(1)};`
  return k
}

function drawScene(s: Scene) {
  const gl = s.renderer.getContext() as WebGL2RenderingContext
  const now = frameTime()
  sort(now)
  s.sentAt = now
  s.sent = true
  s.drawn = keyOf(s)
  const R = sceneBox(s.canvas, false)
  const bw = gl.drawingBufferWidth
  const bh = gl.drawingBufferHeight
  if (!R.width || !bw) return
  /** Device px of the scene's picture per CSS px: its full pixel ratio. */
  const k = bw / R.width
  if (!s.items.length && !s.shades.length) return
  const g = gpuOf(gl)
  if (!g) {
    // (Nothing can be drawn here: every glass goes back to the kit.)
    broken = true
    for (const it of s.items) let_go(it.cv, it.host)
    for (const d of s.shades) if (d.el.style.visibility === 'hidden') d.el.style.visibility = ''
    return
  }
  s.renderer.resetState()
  gl.disable(gl.SCISSOR_TEST)
  gl.disable(gl.BLEND)
  gl.disable(gl.DEPTH_TEST)
  gl.disable(gl.CULL_FACE)
  gl.colorMask(true, true, true, true)
  gl.bindVertexArray(g.vao)
  // The page's shades into the scene's picture first, the page's own hidden: the glass reads them and lies over them.
  gl.bindFramebuffer(gl.FRAMEBUFFER, null)
  gl.viewport(0, 0, bw, bh)
  gl.enable(gl.BLEND)
  gl.blendEquation(gl.FUNC_ADD)
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
  gl.useProgram(g.shade)
  for (const d of s.shades) {
    if (!d.box) {
      if (d.el.style.visibility === 'hidden') d.el.style.visibility = ''
      continue
    }
    const L = g.shadeLocs
    gl.uniform4f(L.box, (d.box.x - R.left) * k, bh - (d.box.y + d.box.h - R.top) * k, d.box.w * k, d.box.h * k)
    gl.uniform2f(L.dir, ...d.dir)
    const n = Math.min(6, d.at.length)
    gl.uniform4fv(L.stop, new Float32Array([...d.stops.slice(0, n * 4), ...new Array((6 - n) * 4).fill(0)]))
    gl.uniform1fv(L.at, new Float32Array([...d.at.slice(0, n), ...new Array(6 - n).fill(1)]))
    gl.uniform1i(L.count, n)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
    if (d.el.style.visibility !== 'hidden') d.el.style.visibility = 'hidden'
  }
  gl.disable(gl.BLEND)
  type Placed = { it: Item; x: number; y: number; w: number; h: number; px: number; reach: number; aw: number; ah: number; unit: number }
  const placed: Placed[] = []
  for (const it of s.items) {
    const css = it.frame.u.get('uCssPx')!
    const unit = 1 / css[1]
    const reach = (it.frame.u.get('uReach')?.[1] ?? 0) * unit
    placed.push({
      it,
      // Where the page puts the kit's canvas, to the device pixel (Chrome, measured: the next one up).
      x: Math.ceil((it.box.x - R.left) * k - 1e-3),
      y: Math.ceil((it.box.y - R.top) * k - 1e-3),
      w: Math.max(2, Math.round(it.box.w * k)),
      h: Math.max(2, Math.round(it.box.h * k)),
      // Device px of this glass's frame per CSS px of the kit's canvas.
      px: k * it.scale,
      unit,
      reach,
      aw: Math.max(2, Math.ceil((it.box.w / it.scale + 2 * reach) * AROUND_SCALE)),
      ah: Math.max(2, Math.ceil((it.box.h / it.scale + 2 * reach) * AROUND_SCALE)),
    })
  }
  // First what every glass reads, all of it from the scene's picture alone (no glass on it yet).
  for (const p of placed) {
    let own = g.of.get(p.it.cv)
    if (!own) g.of.set(p.it.cv, (own = { back: null, around: null, out: null }))
    own.back = room(gl, own.back, p.w, p.h, true)
    take(gl, own.back, p.x, p.y, p.w, p.h, bh)
    if (p.reach > 0) {
      own.around = room(gl, own.around, p.aw, p.ah, true)
      const r = p.reach * p.px
      take(gl, own.around, Math.round(p.x - r), Math.round(p.y - r), Math.round(p.w + 2 * r), Math.round(p.h + 2 * r), bh)
    }
    own.out = room(gl, own.out, p.w, p.h, false)
  }
  // Then each glass: the kit's program with the kit's numbers, into a picture of its canvas's size (the shader
  // works from the pixel it draws, as on the kit's canvas), then over the scene.
  for (const p of placed) {
    const own = g.of.get(p.it.cv)!
    const u = new Map<string, Value>(p.it.frame.u)
    const unit = p.unit
    // The kit's device px per CSS px, as it drew this frame.
    const kitPx = (u.get('uUnit')?.[1] ?? unit) / unit
    const du = unit * p.px
    u.set('uSize', [2, p.w, p.h, 0, 0])
    u.set('uUnit', [1, du, 0, 0, 0])
    u.set('uDevicePx', [1, 1 / du, 0, 0, 0])
    u.set('uBlurShift', [1, Math.log2(Math.max(du / 2.27, 1e-3)), 0, 0, 0])
    // The picture behind is whole: never smaller (see BACK_SKIP in engine.ts).
    u.set('uBackSkip', [1, 0, 0, 0, 0])
    // The surroundings, as they are around the glass now.
    if (own.around) u.set('uAroundBox', [4, -p.reach / unit, -p.reach / unit, p.aw / AROUND_SCALE / unit, p.ah / AROUND_SCALE / unit])
    // (The frost's own pass is not drawn here: the shader frosts in one pass.)
    u.set('uFrostPass', [4, 0, 1, 0, 0])
    gl.bindFramebuffer(gl.FRAMEBUFFER, own.out!.fbo)
    gl.viewport(0, 0, p.w, p.h)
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
    const f = p.px / kitPx
    const sc = p.it.frame.scissor
    const box = sc ? [Math.floor(sc[0] * f), Math.floor(sc[1] * f), 0, 0] : [0, 0, p.w, p.h]
    if (sc) {
      box[2] = Math.min(p.w, Math.ceil((sc[0] + sc[2]) * f)) - box[0]
      box[3] = Math.min(p.h, Math.ceil((sc[1] + sc[3]) * f)) - box[1]
    }
    gl.enable(gl.SCISSOR_TEST)
    gl.scissor(box[0], box[1], box[2], box[3])
    gl.clearBufferfv(gl.COLOR, 0, [0, 0, 0, 0])
    gl.drawArrays(gl.TRIANGLES, 0, 3)
    // Over the scene, as the page lays the kit's canvas over it.
    const ox = p.x
    const oy = bh - p.y - p.h
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    gl.viewport(ox, oy, p.w, p.h)
    gl.scissor(ox + box[0], oy + box[1], box[2], box[3])
    gl.enable(gl.BLEND)
    gl.blendEquation(gl.FUNC_ADD)
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
    gl.useProgram(g.copy)
    gl.uniform2f(g.copyAt, ox, oy)
    gl.uniform1f(g.copyAlpha, p.it.opacity)
    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D, own.out!.tex)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
    gl.disable(gl.BLEND)
    gl.disable(gl.SCISSOR_TEST)
    if (p.it.cv.style.visibility !== 'hidden') {
      ours.add(p.it.cv)
      p.it.cv.style.visibility = 'hidden'
    }
  }
  // Pictures of glass this scene no longer draws.
  for (const [cv, own] of g.of)
    if (!s.items.some((it) => it.cv === cv)) {
      for (const p of [own.back, own.around, own.out]) if (p) drop(gl, p)
      g.of.delete(cv)
    }
  gl.bindVertexArray(null)
  s.renderer.resetState()
  if (DEV_PANEL) {
    const d = dev()
    d.drawn++
    d.last = placed.map((p) => ({ host: p.it.host, x: p.it.box.x, y: p.it.box.y, w: p.it.box.w, h: p.it.box.h }))
  }
}

/** Development only: what the scenes drew, for the checks in scratch scripts (window.__glass3d). */
type Dev = { drawn: number; last: { host: HTMLElement; x: number; y: number; w: number; h: number }[] }
function dev(): Dev {
  const w = window as unknown as { __glass3d?: Dev }
  return (w.__glass3d ??= { drawn: 0, last: [] })
}

// ── The frames ──────────────────────────────────────────────────────────────────────────────────────
//
// A scene sends its picture when it changed, and when the glass over it changed (`changed`, from Post.present).
// A scene that sends none (paused under a menu, say) still shows its glass as it changes: on a frame where it
// sent nothing, its last picture goes out again with the glass as it is now. And glass the kit draws anew after
// the scene sent its picture on a frame (the kit's engine has frames of its own) goes out on that same frame.

let ticking = false
function tick() {
  if (!scenes.size) {
    ticking = false
    return
  }
  requestAnimationFrame(tick)
  const now = frameTime()
  for (const s of scenes) if (s.sent && s.sentAt !== now && changed(s)) s.present()
}

let lateAsked = false
/** After any of the kit's frames: glass the kit drew anew goes out on this same frame, whether its scene sent its picture before the kit's frame or sends none. */
function late() {
  lateAsked = false
  for (const s of scenes) if (s.sent && changed(s)) s.present()
}

function changed(s: Scene) {
  const now = frameTime()
  sort(now)
  return keyOf(s) !== s.drawn
}

/** What a scene's Post holds of the 3d glass: whether its glass changed since it was drawn, the drawing, and letting go. */
export type SceneGlass = { changed: () => boolean; draw: () => void; release: () => void }

/**
 * The glass over `renderer`'s canvas, drawn by it (see the top of this file). `present` sends the scene's picture
 * as it is, again: it is called when the glass changed and the scene sent nothing on that frame.
 */
export function sceneGlass(renderer: THREE.WebGLRenderer, present: () => void): SceneGlass | null {
  if (!GLASS_3D || typeof window === 'undefined') return null
  listen()
  const s: Scene = { renderer, canvas: renderer.domElement, present, sentAt: -1, drawn: '', items: [], shades: [], sent: false }
  scenes.add(s)
  watch(s.canvas)
  bump()
  return {
    changed: () => changed(s),
    draw: () => {
      drawScene(s)
      // (Started from inside a scene's frame: its frames come after the scene's on every frame.)
      if (!ticking) {
        ticking = true
        requestAnimationFrame(tick)
      }
    },
    release: () => {
      scenes.delete(s)
      for (const it of s.items) let_go(it.cv, it.host)
      if (!scenes.size) for (const d of shades) if (d.el.style.visibility === 'hidden') d.el.style.visibility = ''
      const gl = renderer.getContext() as WebGL2RenderingContext
      const g = gpus.get(gl)
      if (g) {
        for (const own of g.of.values()) for (const p of [own.back, own.around, own.out]) if (p) drop(gl, p)
        g.of.clear()
      }
    },
  }
}

// The kit drew a glass anew (glassTap.ts): once the kit's frame is over, the scenes whose glass changed send their picture again.
onKitFrame.fn = () => {
  if (lateAsked || !scenes.size) return
  lateAsked = true
  queueMicrotask(late)
}
