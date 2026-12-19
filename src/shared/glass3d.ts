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
// Which glass: every clear glass of the kit's layers (GlassLayer: buttons, cards, toasts) and the controls of
// its menus (GlassPopup: a menu's or a popover's button, while it is closed) that lies over a scene, in no
// dialog or menu, whatever the game. Its host is marked `data-glass-3d`, and the kit's own canvas for it is
// hidden while the scene draws it. A menu or popover that opens goes back to the kit's own drawing until it has
// closed (over a scene that is paused meanwhile). Tinted glass shows nothing through it, so nothing in it can be
// old: it stays the kit's, as does glass of the kit's other kinds (a lens, a badge).
//
// The rim of clear glass mirrors what is around it. Round the kit's that is the page: the scene, the other glass
// and the controls beside it. Here it is the same: the scene's picture, the other glass this file draws, and the
// page over it, painted by the kit's own painter (`drawAround`) when the page changes.
//
// The kit is not changed, and still works out every frame of the glass it no longer shows, its picture of the page
// included; only drawing it, unseen, is spared (see `taken` in glassTap.ts). Glass that goes back to the kit stays
// the scene's until the kit has drawn it again. Copying the scene's canvas into that picture is the dear part, a read of the GPU's picture:
// while no glass of the kit's own needs it, the canvas carries the kit's `data-glass-skip`, and is left out.
//
// The glass is drawn where its canvas is on the frame it goes out: every place is measured in the same
// animation frame as the scene's picture is sent, and kept until anything could have moved it (a resize, a
// change to the page, a transition or an animation running, the kit drawing that glass anew, a scroll).

import type * as THREE from 'three'
import { LinearMipmapLinearFilter, Vector2, WebGLRenderTarget } from 'three'

import { drawAround } from '@/components/liquid-glass/dom-snapshot'
import { glassOn } from '@/components/look'

import { DEV_PANEL_ENABLED } from './devTools'
import { GLASS_3D, asOwn, frames, glassVersion, handBack, isOwed, isTaken, kitShaders, onKitFrame, stillTaken, take, type Frame, type Value } from './glassTap'

/** On a host: its glass is a scene's to draw. */
const MARK = 'data-glass-3d'
/** The kit's: texels of its picture of the surroundings per CSS px (AROUND_SCALE in engine.ts). */
const AROUND_SCALE = 0.5
/** The kit's: what carries it is left out of its pictures of the page. */
const SKIP = 'data-glass-skip'
/** Glass in these is over the page, not over a scene. */
const LAYERS = '[role=dialog],[role=alertdialog],[role=menu],[role=listbox],[role=tooltip]'

// ── Where things are ────────────────────────────────────────────────────────────────────────────────
//
// Places are read in the animation frame the scene draws in, and only when something may have moved
// them since they were last read: `epoch` goes up with every such change, and while any transition or
// animation runs on the page every frame reads them again.

let epoch = 1
/** Goes up with every change to what the page shows, one that moves nothing (a number in a button) included: the page's picture goes by it (see paintPage). */
let looks = 1
let lookedAt = 0
const relook = () => {
  looks++
  lookedAt = performance.now()
}
/** What holds a control whose inside changed (its words, say), so perhaps its size, and where those beside it are: their glass alone is measured again. */
const nudged = new Set<Element>()
let nudges = 0
const bump = () => {
  epoch++
  relook()
}
/** A control over a scene was moved by script, in the frame the scene is about to draw in: its place is read again for it. */
export const glassMoved = bump
/** Transitions and animations that only paint (no thing's place, size or opacity goes with them): the page is measured as if they were not there. */
const PAINTS = /color|shadow|background|fill|stroke|filter|decoration|think/
/** Those that go with the element they run on, and what it holds, alone: anything else may move the whole page. */
const ITS_OWN = /^(transform|translate|rotate|scale|opacity)$/
/** The transitions and animations running now, by element. */
const running = new Map<Element, { names: Set<string>; since: number; /** All of them its own (see ITS_OWN). */ own: boolean }>()
/** Past this, a transition or an animation that has said nothing more is taken to have ended (its element went, say). */
const RUNNING_MOST_MS = 4000

function hot(now: number) {
  for (const [el, r] of running) if (!el.isConnected || now - r.since > RUNNING_MOST_MS) running.delete(el)
  return running.size > 0
}
/** Whether what runs now may be moving `host`. */
function moving(host: Element) {
  for (const [el, r] of running) if (!r.own || el.contains(host)) return true
  return false
}

let listening = false
let observer: ResizeObserver | null = null
const observed = new WeakSet<Element>()
/** Elements this file writes to itself (the kit's canvases): what is done to them moves nothing. */
const ours = new WeakSet<Element>()

function listen() {
  if (listening || typeof window === 'undefined') return
  listening = true
  const start = (e: Event) => {
    const t = e.target as Element
    const name = (e as TransitionEvent).propertyName ?? (e as AnimationEvent).animationName ?? ''
    bump()
    if (PAINTS.test(name)) return
    // (The site's keyframes and the kit's move or fade what they run on.)
    const own = e.type === 'animationstart' || ITS_OWN.test(name)
    const r = running.get(t)
    if (r) {
      r.names.add(name)
      r.since = performance.now()
      r.own &&= own
    } else running.set(t, { names: new Set([name]), since: performance.now(), own })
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
  // (Told after the frame's layout and before it is painted: a size no change above told of still goes out on this frame.)
  observer = new ResizeObserver(() => {
    bump()
    late()
  })
  observer.observe(document.documentElement)
  new MutationObserver((list) => {
    let inside = false
    for (const m of list) {
      if (m.type === 'attributes' && ours.has(m.target as Element)) continue
      // What a control holds moves no glass but its own, and that of those in a row with it.
      const at = m.target instanceof Element ? m.target : m.target.parentElement
      const host = at?.closest('[data-glass-3d]')
      if (host && (host !== at || m.type === 'childList')) {
        inside = true
        if (host.parentElement) nudged.add(host.parentElement)
        continue
      }
      bump()
      // (At once: a menu or dialog just opened is drawn by the kit on the next frame, and shows the scene.)
      for (const s of scenes) keepOrSkip(s)
      return
    }
    if (!inside) return
    nudges++
    relook()
  }).observe(document.body, { childList: true, characterData: true, subtree: true, attributes: true, attributeFilter: ['class', 'style', 'hidden', 'aria-expanded', 'data-state'] })
}

/** Watched for a change of size: a host and the box it sits in. */
function watch(el: Element | null) {
  if (!el || !observer || observed.has(el)) return
  observed.add(el)
  observer.observe(el)
}

// ── The scenes ──────────────────────────────────────────────────────────────────────────────────────

/** The edges of a box (CSS px of the viewport). */
type Edges = { left: number; top: number; right: number; bottom: number }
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
  /** What its ancestors let show of it. */
  clip: Edges | null
}

type Scene = {
  renderer: THREE.WebGLRenderer
  canvas: HTMLCanvasElement
  present: () => void
  time: (draw: () => void) => void
  /** The page's time of the animation frame the scene last sent its picture in (see `frameTime`), and what it held. */
  sentAt: number
  drawn: string
  items: Item[]
  /** Whether the scene has sent a picture yet (its composer's buffers hold one). */
  sent: boolean
  /** The scene's picture with no glass on it, and whether it holds the last one sent. */
  under: THREE.WebGLRenderTarget | null
  whole: boolean
  /** Its picture of this frame is made, and goes out with the glass at the end of the frame (see tick). */
  waiting: boolean
  page: Page | null
}

const scenes = new Set<Scene>()

/** The page's time of this animation frame: the same for every callback of one frame. */
const frameTime = () => (document.timeline.currentTime as number | null) ?? performance.now()

/** What a glass's canvas was measured as, and at which epoch. */
const measured = new WeakMap<HTMLCanvasElement, { epoch: number; at: number; box: Place; scale: number; opacity: number; clip: Edges | null; seen: boolean }>()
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

/** What a host's ancestors let show (`overflow`, an `inset()` clip); null = all. A control kept for screen readers alone shows nothing. */
function clipOf(host: HTMLElement): Edges | null {
  let c: Edges | null = null
  const cut = (left: number, top: number, right: number, bottom: number) => {
    c = c ? { left: Math.max(c.left, left), top: Math.max(c.top, top), right: Math.min(c.right, right), bottom: Math.min(c.bottom, bottom) } : { left, top, right, bottom }
  }
  let fixed = getComputedStyle(host).position === 'fixed'
  for (let el = host.parentElement; el && el !== document.body; el = el.parentElement) {
    const cs = getComputedStyle(el)
    // (What is pinned to the viewport is not cut by the boxes round it.)
    if (!fixed && cs.overflow !== 'visible') {
      const b = el.getBoundingClientRect()
      cut(b.left, b.top, b.right, b.bottom)
    }
    const inset = /^inset\(([\d.]+)%\)$/.exec(cs.clipPath)
    if (inset) {
      const b = el.getBoundingClientRect()
      const k = +inset[1] / 100
      cut(b.left + b.width * k, b.top + b.height * k, b.right - b.width * k, b.bottom - b.height * k)
    }
    if (cs.position === 'fixed') fixed = true
  }
  return c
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

/** Whether a frame is one this file draws: clear glass (tinted shows nothing through it), and not a menu's control open or opening (its surface is the kit's own). */
function drawable(host: HTMLElement, frame: Frame) {
  if (host.getAttribute('aria-expanded') === 'true') return false
  if (frame.u.get('uTextured')?.[1] !== 1) return false
  const blob = frame.u.get('uBlob')
  return !blob || (blob[3] === 0 && blob[4] === 0)
}

let broken = false

/** Glass on its way back to the kit (see letGo): the scene and what it last drew of it, shown until the kit's own frame is there, or `HANDING_MOST_MS` at most. */
const handing = new Map<HTMLCanvasElement, { scene: Scene; item: Item; since: number }>()
const HANDING_MOST_MS = 250
/** The scene a glass was last sorted onto, and as what. */
const lastOn = new WeakMap<HTMLCanvasElement, { scene: Scene; item: Item }>()

/**
 * Sorts every glass of the kit's onto the scene under it, measures what must be measured on this frame, and
 * marks (or lets go of) the hosts. Done once a frame, by whichever scene asks first.
 */
let sortedAt = ''
/** What `keepOrSkip` was last worked out for. */
let skipFor = ''
function sort(now: number) {
  const at = `${now}:${glassVersion()}:${epoch}:${nudges}`
  if (sortedAt === at) return
  sortedAt = at
  const all = hot(performance.now())
  for (const s of scenes) s.items = []
  if (!scenes.size) return
  const list = [...scenes]
  for (const [cv, f] of frames) {
    if (!cv.isConnected) {
      frames.delete(cv)
      handing.delete(cv)
      continue
    }
    const host = hostOf(cv)
    let scene: Scene | undefined
    let m = measured.get(cv)
    if (host && !broken && !f.cleared && f.frame.u.get('uCssPx') && drawable(host, f.frame)) {
      const moved = !m || m.epoch !== epoch || (all && moving(host))
      if (!m || moved || m.at !== f.at || (nudged.size && nudged.has(host.parentElement!))) {
        const C = cv.getBoundingClientRect()
        const css = parseFloat(cv.style.width) || C.width
        // (Drawn anew by the kit, or with other words in it, its canvas may have changed, not what holds it.)
        const clip = m && !moved ? m.clip : clipOf(host)
        const shows = !clip || (clip.right > Math.max(clip.left, C.left) && clip.bottom > Math.max(clip.top, C.top) && clip.left < C.right && clip.top < C.bottom)
        m = { epoch, at: f.at, box: { x: C.left, y: C.top, w: C.width, h: C.height }, scale: css > 0 ? C.width / css : 1, opacity: m && !moved ? m.opacity : opacityOf(host), clip, seen: shows && C.width > 0 && C.height > 0 }
        measured.set(cv, m)
        watch(host)
        watch(host.parentElement)
      }
      if (m.seen) {
        const cx = m.box.x + m.box.w / 2
        const cy = m.box.y + m.box.h / 2
        scene = list.find((s) => {
          const R = sceneBox(s.canvas, all)
          // (A scene in a dialog lies over the page: the page's glass under it is not on it.)
          const dialog = s.canvas.closest('[role=dialog]')
          return cx >= R.left && cx <= R.right && cy >= R.top && cy <= R.bottom && (!dialog || dialog.contains(host))
        })
      }
    }
    if (scene && host && m) {
      handing.delete(cv)
      if (!host.hasAttribute(MARK)) host.setAttribute(MARK, '')
      const item = { cv, host, frame: f.frame, box: m.box, scale: m.scale, opacity: m.opacity, clip: m.clip }
      scene.items.push(item)
      lastOn.set(cv, { scene, item })
    } else letGo(cv, host ?? cv.parentElement)
  }
  nudged.clear()
  const state = `${glassVersion()}:${epoch}:${scenes.size}`
  if (state !== skipFor) {
    skipFor = state
    for (const s of scenes) keepOrSkip(s)
  }
}

/** A glass the scene no longer draws: the kit's own canvas shows it again, its picture of the page taken anew. */
function letGo(cv: HTMLCanvasElement, host: Element | null) {
  const was = lastOn.get(cv)
  if (isTaken(cv)) {
    // What the kit last drew there is old: the scene goes on drawing it as it was, until the kit has drawn it.
    handBack(cv)
    if (was && scenes.has(was.scene) && !broken && !frames.get(cv)?.cleared) handing.set(cv, { ...was, since: performance.now() })
  }
  if (host?.hasAttribute(MARK)) {
    host.removeAttribute(MARK)
    host.dispatchEvent(new Event('glass-measure'))
  }
  const h = handing.get(cv)
  if (h && scenes.has(h.scene) && isOwed(cv) && performance.now() - h.since < HANDING_MOST_MS) {
    h.scene.items.push(h.item)
    return
  }
  handing.delete(cv)
  if (cv.style.visibility === 'hidden') cv.style.visibility = ''
}

/** Leaves the scene's canvas out of the kit's pictures of the page, while no glass the kit shows needs it there. */
function keepOrSkip(s: Scene) {
  const R = sceneBox(s.canvas, false)
  let needed = broken || !s.sent || !!document.querySelector(`${LAYERS},[data-glass-popup],[data-glass-host][aria-expanded=true]`)
  if (!needed)
    for (const cv of document.querySelectorAll<HTMLCanvasElement>('[data-glass-host] > canvas')) {
      const host = cv.parentElement!
      const f = frames.get(cv)
      // (Glass with no frame yet is about to be the scene's, or tinted; a lens, laid over what it holds, may show at any time.)
      if (host.hasAttribute(MARK) || measured.get(cv)?.seen === false || (cv.style.zIndex === '-1' && (!f || f.cleared || f.frame.u.get('uTextured')?.[1] !== 1))) continue
      const b = host.getBoundingClientRect()
      if (b.width > 1 && b.right > R.left && b.left < R.right && b.bottom > R.top && b.top < R.bottom && (!('checkVisibility' in host) || host.checkVisibility())) {
        needed = true
        break
      }
    }
  if (needed === s.canvas.hasAttribute(SKIP)) s.canvas.toggleAttribute(SKIP, !needed)
}

// ── The page over the scene ─────────────────────────────────────────────────────────────────────────
//
// What the rims mirror besides the scene and the other glass: the page's own things over it (words, icons, the
// glass the kit still draws), painted by the kit's painter into one picture for all the glass over a scene, when
// the page has changed and is still again.

/** As often as the kit takes its own picture of the surroundings, at most (AROUND_EVERY in engine.ts). */
const PAGE_EVERY_MS = 400
/** Painted once the page has been as it is for this long, so never while it is busy changing; after `PAGE_LATEST_MS` in any case. */
const PAGE_STILL_MS = 150
const PAGE_LATEST_MS = 2000
type Page = { canvas: HTMLCanvasElement; looks: number; at: number; /** Painted and not yet handed to the GPU. */ fresh: boolean }

/** Whether the page over a scene is to be painted anew now: it changed since, and is still. */
function pageDue(s: Scene) {
  // (Glass that mirrors nothing, a slider's thumb, needs none.)
  if (!s.items.some((it) => it.frame.u.get('uReach')?.[1])) return false
  const p = s.page
  if (!p) return true
  if (p.looks === looks || running.size) return false
  const now = performance.now()
  return now - p.at >= PAGE_EVERY_MS && (now - lookedAt >= PAGE_STILL_MS || now - p.at >= PAGE_LATEST_MS)
}

/** The page's own things over a scene: every element beside its canvas and beside what holds it. */
function pageOver(canvas: HTMLCanvasElement) {
  const out: Element[] = []
  const go = (el: Element) => {
    for (const c of el.children)
      if (c !== canvas) {
        if (c.contains(canvas)) go(c)
        else out.push(c)
      }
  }
  go(document.body)
  return out
}

/** The page over a scene, without the scene, painted by the kit's painter at the scale of the kit's surroundings. */
function paintPage(s: Scene, R: DOMRect) {
  const p = (s.page ??= { canvas: document.createElement('canvas'), looks: 0, at: 0, fresh: false })
  p.looks = looks
  p.at = performance.now()
  p.fresh = true
  p.canvas.width = Math.max(1, Math.round(R.width * AROUND_SCALE))
  p.canvas.height = Math.max(1, Math.round(R.height * AROUND_SCALE))
  const ctx = p.canvas.getContext('2d')!
  ctx.setTransform(p.canvas.width / R.width, 0, 0, p.canvas.height / R.height, 0, 0)
  for (const el of pageOver(s.canvas))
    drawAround(ctx, el, { left: R.left, top: R.top, width: R.width, height: R.height }, 0, {
      skip: (e) => e.hasAttribute(SKIP) || e.tagName === 'SCRIPT' || e.tagName === 'STYLE',
    })
}

// ── Drawn in the scene's context ────────────────────────────────────────────────────────────────────
//
// A phone's GPU draws each picture whole in its own small memory, and pays for every change from one picture to
// another: so however many glasses there are, a frame of them is five of those and no more. The scene's picture goes
// into one of its own (`under`, with its mip levels, which every glass's blur reads); what surrounds each glass goes
// into one picture of them all, side by side (`rings`), and so does each glass (`glasses`); then the scene's picture
// and the glass on it go onto the page's canvas together. Where the scene is as it was, only the glass that changed
// is drawn again, and the scene's picture is not made again for it.

/** A picture on the GPU that can be drawn into, and its size. */
type Picture = { tex: WebGLTexture; fbo: WebGLFramebuffer; w: number; h: number }
/** A part of a picture, in its px from its bottom left. */
type Part = { x: number; y: number; w: number; h: number }

type Gpu = {
  program: WebGLProgram
  locs: Map<string, WebGLUniformLocation | null>
  /** What the program's uniforms hold: only what differs is sent. */
  held: Map<string, Value>
  copy: WebGLProgram
  copyAt: WebGLUniformLocation | null
  copyAlpha: WebGLUniformLocation | null
  lay: WebGLProgram
  layLocs: Record<'box' | 'from' | 'taps' | 'lod' | 'alpha', WebGLUniformLocation | null>
  vao: WebGLVertexArrayObject
  blank: WebGLTexture
  /** The page over the scene (see paintPage). */
  page: WebGLTexture | null
  rings: Picture | null
  glasses: Picture | null
  /** Each glass as `glasses` holds it: where, and what it was drawn from. */
  of: Map<HTMLCanvasElement, { at: Part; ring: Part | null; key: string; opacity: number; x: number; y: number }>
}

const gpus = new WeakMap<WebGL2RenderingContext, Gpu | null>()

const PLAIN_VERTEX = `#version 300 es
in vec2 a;
void main() { gl_Position = vec4(a, 0.0, 1.0); }
`
/** A picture as it is, pixel for pixel: the scene's, then each glass over it as the page lays the kit's canvas there (premultiplied, with its host's opacity). */
const COPY = `#version 300 es
precision highp float;
uniform sampler2D uT;
uniform vec2 uAt;
uniform float uAlpha;
out vec4 o;
void main() { o = texelFetch(uT, ivec2(gl_FragCoord.xy - uAt), 0) * uAlpha; }
`
/**
 * A part of a picture (`uFrom`, in its px) laid into a box of another, made smaller evenly: every texel of it counts
 * (from its mip level `uLod`, as many taps as it takes, each reading four). Premultiplied.
 */
const LAY = `#version 300 es
precision highp float;
uniform sampler2D uT;
uniform vec4 uBox, uFrom;
uniform int uTaps;
uniform float uLod, uAlpha;
out vec4 o;
void main() {
  vec2 size = vec2(textureSize(uT, 0));
  vec4 sum = vec4(0.0);
  for (int y = 0; y < uTaps; y++)
    for (int x = 0; x < uTaps; x++) {
      vec2 p = (gl_FragCoord.xy - 0.5 + (vec2(x, y) + 0.5) / float(uTaps) - uBox.xy) / uBox.zw;
      if (p.x >= 0.0 && p.y >= 0.0 && p.x <= 1.0 && p.y <= 1.0)
        sum += textureLod(uT, (uFrom.xy + clamp(p * uFrom.zw, vec2(0.5), uFrom.zw - 0.5)) / size, uLod);
    }
  o = sum / float(uTaps * uTaps) * uAlpha;
}
`
/**
 * The kit's shader, reading its three pictures where they lie in the scene's: the glass's own place in `glasses`
 * (uPlace), what is behind it in the scene's picture (uBehind: where its box starts, and its size, 0–1) and what is
 * around it in `rings` (uRing, the same). Null if the kit's shader is not as it was when this was written.
 */
function placed(src: string) {
  let ok = true
  const swap = (from: string, to: string) => {
    if (!src.includes(from)) ok = false
    src = src.replaceAll(from, to)
  }
  swap('uniform sampler2D uBack, uFront;', 'uniform sampler2D uBack, uFront;\nuniform vec2 uPlace;\nuniform vec4 uBehind, uRing;')
  swap('textureLod(uBack, st,', 'textureLod(uBack, uBehind.xy + st * uBehind.zw,')
  swap('textureLod(uAround, vec2(st.x, 1.0 - st.y),', 'textureLod(uAround, uRing.xy + vec2(st.x, 1.0 - st.y) * uRing.zw,')
  swap('gl_FragCoord.xy', '(gl_FragCoord.xy - uPlace)')
  return ok && kitShaders.fragment ? src : null
}

/** The kit's numbers that are this file's to give: they go by where the picture is, and how large. */
const OURS = new Set(['uSize', 'uUnit', 'uDevicePx', 'uBlurShift', 'uBackSkip', 'uFrostPass', 'uAroundBox'])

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
  const kit = placed(kitShaders.fragment)
  if (!kit) console.warn('[glass3d] not the kit\'s shader as it is known here')
  const program = kit ? asOwn(() => link(kitShaders.vertex || PLAIN_VERTEX, kit)) : null
  const copy = link(PLAIN_VERTEX, COPY)
  const lay = link(PLAIN_VERTEX, LAY)
  if (!program || !copy || !lay) {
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
  gl.useProgram(lay)
  gl.uniform1i(gl.getUniformLocation(lay, 'uT'), 0)
  const at = (name: string) => gl.getUniformLocation(lay, name)
  const g: Gpu = {
    program,
    locs: new Map(),
    held: new Map(),
    copy,
    copyAt: gl.getUniformLocation(copy, 'uAt'),
    copyAlpha: gl.getUniformLocation(copy, 'uAlpha'),
    lay,
    layLocs: { box: at('uBox'), from: at('uFrom'), taps: at('uTaps'), lod: at('uLod'), alpha: at('uAlpha') },
    vao,
    blank,
    page: null,
    rings: null,
    glasses: null,
    of: new Map(),
  }
  gpus.set(gl, g)
  return g
}

/** A picture at least w × h (made again, and empty, when the one there is smaller), with mip levels when `mips`. */
function room(gl: WebGL2RenderingContext, p: Picture | null, w: number, h: number, mips: boolean): Picture {
  if (p && p.w >= w && p.h >= h) return p
  // (In steps, so that a glass that grows does not make it again on every frame.)
  w = Math.max(p?.w ?? 0, Math.ceil(w / 256) * 256)
  h = Math.max(p?.h ?? 0, Math.ceil(h / 256) * 256)
  if (p) drop(gl, p)
  const tex = gl.createTexture()!
  gl.bindTexture(gl.TEXTURE_2D, tex)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mips ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR)
  gl.texStorage2D(gl.TEXTURE_2D, mips ? RING_LEVELS + 1 : 1, gl.RGBA8, w, h)
  const fbo = gl.createFramebuffer()!
  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo)
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0)
  return { tex, fbo, w, h }
}

function drop(gl: WebGL2RenderingContext, p: Picture) {
  gl.deleteTexture(p.tex)
  gl.deleteFramebuffer(p.fbo)
}

/** The mip levels of what surrounds the glass, and the room round each one's, so that none reads its neighbour's. */
const RING_LEVELS = 4
const RING_PAD = 16

/** Boxes of these sizes set side by side in rows, on a grid of `step` px, `pad` px round each: where each lies, and how large it all is. */
function pack(sizes: [number, number][], width: number, step: number, pad: number) {
  const up = (n: number) => Math.ceil((n + 2 * pad) / step) * step
  const order = sizes.map((_, i) => i).sort((a, b) => up(sizes[b][1]) - up(sizes[a][1]) || a - b)
  const wide = Math.max(width, ...sizes.map((s) => up(s[0])))
  const at: Part[] = []
  let [x, y, row] = [0, 0, 0]
  for (const i of order) {
    const [w, h] = sizes[i]
    if (x + up(w) > wide) {
      y += row
      x = row = 0
    }
    at[i] = { x: x + pad, y: y + pad, w, h }
    x += up(w)
    row = Math.max(row, up(h))
  }
  return { at, w: wide, h: y + row }
}

/** Where a scene draws one glass, in device px of its picture (top down), and the sizes of its pictures. */
type Placed = {
  it: Item
  key: string
  x: number
  y: number
  w: number
  h: number
  /** Device px of this glass's frame per CSS px of the kit's canvas; the kit's design units per CSS px; how far past its box its rim mirrors (CSS px). */
  px: number
  unit: number
  reach: number
  /** Its place in `glasses`, and what of that is drawn (from its bottom left). */
  at: Part
  shown: [number, number, number, number]
  /** Its place in `rings`. */
  ring: Part | null
}

/** What surrounds every glass, for their rims: the scene's picture, the other glass over it (as last drawn), and the page over it. */
function surround(gl: WebGL2RenderingContext, g: Gpu, s: Scene, all: Placed[], under: WebGLTexture, bw: number, bh: number) {
  const rings = all.filter((p) => p.reach > 0)
  for (const p of all) p.ring = null
  if (!rings.length) return
  const { at, w, h } = pack(
    rings.map((p) => [Math.max(2, Math.ceil((p.w / p.px + 2 * p.reach) * AROUND_SCALE)), Math.max(2, Math.ceil((p.h / p.px + 2 * p.reach) * AROUND_SCALE))]),
    512,
    RING_PAD,
    RING_PAD / 2,
  )
  g.rings = room(gl, g.rings, w, h, true)
  const page = s.page
  if (page && (page.fresh || !g.page)) {
    page.fresh = false
    g.page ??= gl.createTexture()!
    gl.bindTexture(gl.TEXTURE_2D, g.page)
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true)
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, page.canvas)
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false)
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
  }
  gl.bindFramebuffer(gl.FRAMEBUFFER, g.rings.fbo)
  gl.viewport(0, 0, g.rings.w, g.rings.h)
  gl.disable(gl.SCISSOR_TEST)
  gl.clearBufferfv(gl.COLOR, 0, [0, 0, 0, 0])
  gl.enable(gl.SCISSOR_TEST)
  gl.enable(gl.BLEND)
  gl.useProgram(g.lay)
  gl.activeTexture(gl.TEXTURE0)
  let bound: WebGLTexture | null = null
  /** Lays a part of `tex` over a box of the picture; `d`: how many of its px go to one there. */
  const lay = (tex: WebGLTexture, from: Part, box: Part, d: number, mips: boolean, alpha: number) => {
    if (tex !== bound) gl.bindTexture(gl.TEXTURE_2D, (bound = tex))
    const lod = mips ? Math.max(0, Math.floor(Math.log2(d)) - 1) : 0
    gl.uniform4f(g.layLocs.box, box.x, box.y, box.w, box.h)
    gl.uniform4f(g.layLocs.from, from.x, from.y, from.w, from.h)
    gl.uniform1i(g.layLocs.taps, Math.min(4, Math.max(1, Math.ceil(d / 2 ** lod / 2))))
    gl.uniform1f(g.layLocs.lod, lod)
    gl.uniform1f(g.layLocs.alpha, alpha)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
  }
  rings.forEach((p, i) => {
    const t = (p.ring = at[i])
    /** Device px of the scene's picture per texel here, and where this part of it starts (from its bottom left). */
    const d = p.px / AROUND_SCALE
    const x0 = p.x - p.reach * p.px
    const y0 = bh - (p.y - p.reach * p.px + t.h * d)
    const box = (x: number, y: number, w: number, h: number): Part => ({ x: t.x + (x - x0) / d, y: t.y + (y - y0) / d, w: w / d, h: h / d })
    gl.scissor(t.x - RING_PAD / 2, t.y - RING_PAD / 2, t.w + RING_PAD, t.h + RING_PAD)
    lay(under, { x: 0, y: 0, w: bw, h: bh }, box(0, 0, bw, bh), d, true, 1)
    if (g.glasses)
      for (const [cv, q] of g.of) {
        if (cv === p.it.cv) continue
        const b = box(q.x, q.y, q.at.w, q.at.h)
        if (b.x > t.x + t.w || b.x + b.w < t.x || b.y > t.y + t.h || b.y + b.h < t.y) continue
        lay(g.glasses.tex, q.at, b, d, false, q.opacity)
      }
    if (page && g.page) lay(g.page, { x: 0, y: 0, w: page.canvas.width, h: page.canvas.height }, box(0, 0, bw, bh), (d * page.canvas.width) / bw, false, 1)
  })
  gl.disable(gl.BLEND)
  gl.disable(gl.SCISSOR_TEST)
  gl.bindTexture(gl.TEXTURE_2D, g.rings.tex)
  gl.generateMipmap(gl.TEXTURE_2D)
}

/** What a glass is drawn from, the scene aside: it is drawn again when this changes. */
const keyOfItem = (it: Item) => `${it.box.x.toFixed(2)},${it.box.y.toFixed(2)},${it.box.w.toFixed(2)},${it.box.h.toFixed(2)},${measured.get(it.cv)?.at ?? 0}`
/** The key of what a scene would draw now: it draws again when this changes. */
function keyOf(s: Scene) {
  let k = pageDue(s) ? `page${frameTime()};` : ''
  for (const it of s.items) k += `${keyOfItem(it)},${it.opacity.toFixed(3)};`
  return k
}

/** Whether there is glass for the scene to draw on the picture it is about to send (then it goes into `under`, not onto the canvas). */
function due(s: Scene) {
  sort(frameTime())
  if (!s.items.length) return false
  if (gpuOf(s.renderer.getContext() as WebGL2RenderingContext)) return true
  // (Nothing can be drawn here: every glass goes back to the kit.)
  broken = true
  for (const it of s.items) letGo(it.cv, it.host)
  s.items = []
  return false
}

/** The scene's picture (`fresh`: just made, else as it last was) and the glass on it, onto the canvas; with no glass, the canvas has its picture already. */
function drawScene(s: Scene, fresh: boolean) {
  const gl = s.renderer.getContext() as WebGL2RenderingContext
  const twice = s.sentAt === frameTime()
  s.sentAt = frameTime()
  s.sent = true
  const R = sceneBox(s.canvas, false)
  const bw = gl.drawingBufferWidth
  const bh = gl.drawingBufferHeight
  const g = gpus.get(gl)
  const paint = s.items.length > 0 && pageDue(s)
  if (paint) paintPage(s, R)
  s.drawn = keyOf(s)
  if (!s.items.length || !s.under || !g || !R.width || !bw) return
  const under = (s.renderer.properties.get(s.under.texture) as { __webglTexture: WebGLTexture }).__webglTexture
  /** Device px of the scene's picture per CSS px: its full pixel ratio. */
  const k = bw / R.width
  s.renderer.resetState()
  gl.disable(gl.SCISSOR_TEST)
  gl.disable(gl.BLEND)
  gl.disable(gl.DEPTH_TEST)
  gl.disable(gl.CULL_FACE)
  gl.colorMask(true, true, true, true)
  gl.blendEquation(gl.FUNC_ADD)
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
  gl.bindVertexArray(g.vao)
  const all: Placed[] = s.items.map((it) => {
    const unit = 1 / it.frame.u.get('uCssPx')![1]
    const x = Math.round((it.box.x - R.left) * k)
    const y = Math.round((it.box.y - R.top) * k)
    return {
      it,
      key: keyOfItem(it),
      // Where the page puts the kit's canvas: its edges on the nearest device pixels, as a browser lays out a picture.
      x,
      y,
      w: Math.max(2, Math.round((it.box.x + it.box.w - R.left) * k) - x),
      h: Math.max(2, Math.round((it.box.y + it.box.h - R.top) * k) - y),
      px: k * it.scale,
      unit,
      reach: (it.frame.u.get('uReach')?.[1] ?? 0) * unit,
      at: { x: 0, y: 0, w: 0, h: 0 },
      shown: [0, 0, 0, 0],
      ring: null,
    }
  })
  const packed = pack(
    all.map((p) => [p.w, p.h]),
    bw,
    32,
    0,
  )
  // First what every glass reads: the scene's picture with no glass on it, and round each, the glass as it last was.
  const again = fresh || paint || !g.rings
  if (again) surround(gl, g, s, all, under, bw, bh)
  const had = g.glasses
  g.glasses = room(gl, g.glasses, packed.w, packed.h, false)
  if (g.glasses !== had) g.of.clear()
  // Then each glass that is not as it was: the kit's program with the kit's numbers, at its place among them (the
  // shader works from the pixel it draws, counted from there, as on the kit's canvas).
  gl.bindFramebuffer(gl.FRAMEBUFFER, g.glasses.fbo)
  gl.useProgram(g.program)
  gl.activeTexture(gl.TEXTURE1)
  gl.bindTexture(gl.TEXTURE_2D, g.blank)
  gl.activeTexture(gl.TEXTURE2)
  gl.bindTexture(gl.TEXTURE_2D, g.rings?.tex ?? g.blank)
  gl.activeTexture(gl.TEXTURE3)
  gl.bindTexture(gl.TEXTURE_2D, g.blank)
  gl.activeTexture(gl.TEXTURE0)
  gl.bindTexture(gl.TEXTURE_2D, under)
  gl.enable(gl.SCISSOR_TEST)
  const set = (name: string, n: number, a: number, b = 0, c = 0, d = 0) => {
    const was = g.held.get(name)
    if (was && was[1] === a && was[2] === b && was[3] === c && was[4] === d) return
    let loc = g.locs.get(name)
    if (loc === undefined) g.locs.set(name, (loc = gl.getUniformLocation(g.program, name)))
    if (!loc) return
    if (was) [was[1], was[2], was[3], was[4]] = [a, b, c, d]
    else g.held.set(name, [n, a, b, c, d])
    if (n === 1) gl.uniform1f(loc, a)
    else if (n === 2) gl.uniform2f(loc, a, b)
    else if (n === 3) gl.uniform3f(loc, a, b, c)
    else gl.uniform4f(loc, a, b, c, d)
  }
  const [rw, rh] = [g.rings?.w ?? 1, g.rings?.h ?? 1]
  all.forEach((p, i) => {
    const at = (p.at = packed.at[i])
    const u = p.it.frame.u
    const unit = p.unit
    // The kit's device px per CSS px, as it drew this frame, and how many of this picture's go to one.
    const f = p.px / ((u.get('uUnit')?.[1] ?? unit) / unit)
    // Only where the kit's frame is anything but empty (its scissor), at this pixel size.
    const sc = p.it.frame.scissor
    const box: Placed['shown'] = sc ? [Math.floor(sc[0] * f), Math.floor(sc[1] * f), 0, 0] : [0, 0, p.w, p.h]
    if (sc) {
      box[2] = Math.max(0, Math.min(p.w, Math.ceil((sc[0] + sc[2]) * f)) - box[0])
      box[3] = Math.max(0, Math.min(p.h, Math.ceil((sc[1] + sc[3]) * f)) - box[1])
    }
    p.shown = box
    const was = g.of.get(p.it.cv)
    if (!again && was && was.key === p.key && was.at.x === at.x && was.at.y === at.y) return
    // What surrounds it, as it was last laid (where it is drawn again alone; new since: nothing yet, till the page is painted).
    const r = again ? p.ring : was?.ring
    for (const [name, v] of u) if (!OURS.has(name)) set(name, v[0], v[1], v[2], v[3], v[4])
    const du = unit * p.px
    set('uSize', 2, p.w, p.h)
    set('uUnit', 1, du)
    set('uDevicePx', 1, 1 / du)
    set('uBlurShift', 1, Math.log2(Math.max(du / 2.27, 1e-3)))
    // The picture behind is whole: never smaller (see BACK_SKIP in engine.ts).
    set('uBackSkip', 1, 0)
    // (The frost's own pass is not drawn here: the shader frosts in one pass.)
    set('uFrostPass', 4, 0, 1, 0, 0)
    set('uPlace', 2, at.x, at.y)
    set('uBehind', 4, p.x / bw, (bh - p.y - p.h) / bh, p.w / bw, p.h / bh)
    if (r) {
      set('uAroundBox', 4, -p.reach / unit, -p.reach / unit, r.w / AROUND_SCALE / unit, r.h / AROUND_SCALE / unit)
      set('uRing', 4, r.x / rw, r.y / rh, r.w / rw, r.h / rh)
    }
    gl.viewport(at.x, at.y, p.w, p.h)
    gl.scissor(at.x + box[0], at.y + box[1], box[2], box[3])
    gl.drawArrays(gl.TRIANGLES, 0, 3)
    g.of.set(p.it.cv, { at, ring: r ?? null, key: p.key, opacity: p.it.opacity, x: p.x, y: bh - p.y - p.h })
    if (DEV_PANEL_ENABLED) dev().glasses++
  })
  // Last the scene's picture and all the glass on it, as the page lays the kit's canvases over it.
  gl.bindFramebuffer(gl.FRAMEBUFFER, null)
  gl.viewport(0, 0, bw, bh)
  gl.disable(gl.SCISSOR_TEST)
  gl.useProgram(g.copy)
  gl.uniform2f(g.copyAt, 0, 0)
  gl.uniform1f(g.copyAlpha, 1)
  gl.drawArrays(gl.TRIANGLES, 0, 3)
  gl.bindTexture(gl.TEXTURE_2D, g.glasses.tex)
  gl.enable(gl.SCISSOR_TEST)
  gl.enable(gl.BLEND)
  for (const p of all) {
    const box = p.shown
    const ox = p.x
    const oy = bh - p.y - p.h
    let [x0, y0, x1, y1] = [ox + box[0], oy + box[1], ox + box[0] + box[2], oy + box[1] + box[3]]
    const c = p.it.clip
    if (c) {
      x0 = Math.max(x0, Math.round((c.left - R.left) * k))
      x1 = Math.min(x1, Math.round((c.right - R.left) * k))
      y0 = Math.max(y0, bh - Math.round((c.bottom - R.top) * k))
      y1 = Math.min(y1, bh - Math.round((c.top - R.top) * k))
    }
    if (x1 > x0 && y1 > y0) {
      gl.scissor(x0, y0, x1 - x0, y1 - y0)
      gl.uniform2f(g.copyAt, ox - p.at.x, oy - p.at.y)
      gl.uniform1f(g.copyAlpha, p.it.opacity)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
    }
    if (p.it.cv.style.visibility !== 'hidden') {
      ours.add(p.it.cv)
      p.it.cv.style.visibility = 'hidden'
    }
    if (!handing.has(p.it.cv)) take(p.it.cv)
  }
  gl.disable(gl.BLEND)
  gl.disable(gl.SCISSOR_TEST)
  // Glass this scene no longer draws.
  for (const cv of g.of.keys()) if (!s.items.some((it) => it.cv === cv)) g.of.delete(cv)
  gl.bindVertexArray(null)
  s.renderer.resetState()
  if (DEV_PANEL_ENABLED) {
    const d = dev()
    d.drawn++
    if (twice) d.twice++
    d.last = all.map((p) => ({ host: p.it.host, x: p.it.box.x, y: p.it.box.y, w: p.it.box.w, h: p.it.box.h }))
  }
}

/** Development only: what the scenes drew, for the checks in scratch scripts (window.__glass3d). */
type Dev = { drawn: number; /** Of them, on a frame that had one already. */ twice: number; glasses: number; last: { host: HTMLElement; x: number; y: number; w: number; h: number }[] }
function dev(): Dev {
  const w = window as unknown as { __glass3d?: Dev }
  return (w.__glass3d ??= { drawn: 0, twice: 0, glasses: 0, last: [] })
}

// ── The frames ──────────────────────────────────────────────────────────────────────────────────────
//
// A scene makes its picture when it changed; the kit draws its glass on frames of its own. Both go out once a frame,
// together, at the end of it (`tick`, kept behind the scenes' frames and the kit's): the glass is as the kit made it
// on that very frame, and nothing is drawn twice. A scene that makes no picture (paused under a menu, say) sends its
// last one again there, when its glass changed. What comes after the end of a frame (the kit has just started on
// frames of its own, say) goes out at once, and the end is moved behind it for the next.

let ticking = 0
/** The page's time of the frame `tick` was asked for in. */
let askedAt = -1
function ask() {
  cancelAnimationFrame(ticking)
  askedAt = frameTime()
  ticking = requestAnimationFrame(tick)
}
/** Whether the end of this frame is still to come. */
const ahead = () => ticking !== 0 && askedAt !== frameTime()

function tick() {
  ticking = 0
  if (!scenes.size) return
  ask()
  const now = frameTime()
  for (const s of scenes) {
    if (s.waiting) {
      s.waiting = false
      if (due(s)) {
        s.time(() => drawScene(s, true))
        continue
      }
      // (Its glass went on this very frame: the picture alone.)
      s.drawn = 'gone'
      s.present()
    } else if (s.sent && s.sentAt !== now && changed(s)) s.present()
  }
}

let lateAsked = false
/** After any of the kit's frames that came after the end of this one: glass it drew anew goes out on this same frame. */
function late() {
  lateAsked = false
  if (ahead()) return
  for (const s of scenes) if (s.sent && changed(s)) s.present()
  if (ticking) ask()
}

function changed(s: Scene) {
  const now = frameTime()
  sort(now)
  return keyOf(s) !== s.drawn
}

/** What a scene's Post holds of the 3d glass: see sceneGlass. */
export type SceneGlass = {
  /** Whether the glass changed since it was drawn. */
  changed: () => boolean
  /** Where the scene's picture is to be drawn now: its own, for the glass to go over, or null for the canvas (no glass there). */
  under: () => THREE.WebGLRenderTarget | null
  /** After the scene's picture: it and the glass, onto the canvas, at the end of this frame. */
  draw: () => void
  /** The scene's picture as it last was, with the glass as it is now; false if it is not kept, and must be made again. */
  again: () => boolean
  release: () => void
}

/**
 * The glass over `renderer`'s canvas, drawn by it (see the top of this file). `present` sends the scene's picture
 * as it is, again: it is called when the glass changed and the scene sent nothing on that frame. `time` runs a
 * drawing of the glass, for what measures it.
 */
export function sceneGlass(renderer: THREE.WebGLRenderer, present: () => void, time: (draw: () => void) => void): SceneGlass | null {
  // (The plain look: no glass.)
  if (!GLASS_3D || typeof window === 'undefined' || !glassOn()) return null
  listen()
  const s: Scene = { renderer, canvas: renderer.domElement, present, time, sentAt: -1, drawn: '', items: [], sent: false, under: null, whole: false, waiting: false, page: null }
  scenes.add(s)
  watch(s.canvas)
  bump()
  const size = new Vector2()
  return {
    // (Till the end of the frame, that is for `tick` to see.)
    changed: () => !ahead() && changed(s),
    under: () => {
      // (At the end of the frame the glass is sorted anew: till then, whether there is any is all that counts.)
      s.whole = (ahead() && s.items.length > 0) || due(s)
      s.waiting = false
      if (!s.whole) return null
      renderer.getDrawingBufferSize(size)
      if (!s.under) s.under = new WebGLRenderTarget(size.x, size.y, { depthBuffer: false, generateMipmaps: true, minFilter: LinearMipmapLinearFilter })
      else if (s.under.width !== size.x || s.under.height !== size.y) s.under.setSize(size.x, size.y)
      return s.under
    },
    draw: () => {
      if (s.whole && ahead()) {
        s.waiting = s.sent = true
        return
      }
      time(() => drawScene(s, true))
      // (The scene's frame comes before the end of the next.)
      queueMicrotask(ask)
    },
    again: () => {
      if (!s.whole || !due(s) || s.under?.width !== renderer.getDrawingBufferSize(size).x || s.under.height !== size.y) return false
      drawScene(s, false)
      return true
    },
    release: () => {
      scenes.delete(s)
      s.canvas.removeAttribute(SKIP)
      for (const it of s.items) letGo(it.cv, it.host)
      s.under?.dispose()
      const gl = renderer.getContext() as WebGL2RenderingContext
      const g = gpus.get(gl)
      if (g) {
        for (const p of [g.rings, g.glasses]) if (p) drop(gl, p)
        g.rings = g.glasses = null
        if (g.page) gl.deleteTexture(g.page)
        g.page = null
        g.of.clear()
      }
    },
  }
}

stillTaken.fn = (cv, frame) => {
  const host = hostOf(cv)
  return !broken && scenes.size > 0 && !!host?.hasAttribute(MARK) && drawable(host, frame)
}

// The kit drew a glass anew (glassTap.ts): once the kit's frame is over, the scenes whose glass changed send their picture again.
onKitFrame.fn = () => {
  if (lateAsked || !scenes.size) return
  lateAsked = true
  queueMicrotask(late)
}
