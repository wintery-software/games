// The camera's side of the picture, the same for every game's scene (the pool hall's, stage.ts; the card
// room's, src/cards/room.ts): what a film camera and its lens do to the light that reaches them, after
// three has lit the scene. Nothing here lights the table: the ambient
// occlusion is three's, worked out from the scene's own depth and normals, and the bloom spreads only
// what the scene's lights made bright. The rest is the lens and the grade.
//
//   the scene, in HDR (4× multisampled, at every pixel ratio: without, a 3× screen still shows stairs
//     along an edge, and they crawl as the camera leans)
//   → ambient occlusion: light the room cannot reach into a ball's contact or a cushion's foot, worked
//     out at half the picture's width and height (it is soft: a quarter of the work, the same look)
//   → bloom: a lens's glow round what is brighter than the screen can show
//   → while the camera moves, a faint smear along its way (see CAMERA_SMEAR): what moves on the table
//     smears by itself, its own copies drawn along its way (room.ts, stage.ts)
//   → one pass onto the page, each pixel read once: the occlusion put in, tone mapping and sRGB (with the
//     grade's curve: below), the grade (shadows a little cool, highlights a little warm), the lens's
//     colour fringe towards the corners, and the film: (if wanted) an edge enhancement and a green
//     cast, blacks a hair above black, and fine grain, new at most FPS times a second while the
//     picture moves, and still with it (film.ts).
//
// On a phone the picture is millions of pixels, and each pass over all of them is read and written in
// memory: that, not the scene, is what a frame costs there. So every whole-picture pass that only copies
// or puts one picture over another is gone into the last one.
//
// No darkening towards the corners (a vignette): that is the lamps', their beams falling off over the
// floor round the tables.

import * as THREE from 'three'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js'
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js'
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js'
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'

import { FILM_GLSL } from './film'
import { SETTLE_MS, settleGlass, type Region } from './glassSettle'
import { OFF, devFps } from './devFps'
import { DEV_PANEL } from './devTools'
import { PASSES, gpuTimer, type Time } from './gpuTimer'
import type { RenderingKey, RenderingValues } from './rendering'
import { shareTransmission } from './transmission'

// The grade's curve, as a film camera's: AgX, which rolls bright colours off towards white as film does
// (and keeps a saturated green from going flat and electric), then an S-curve for contrast, deeper
// darks and brighter lights round an unchanged middle (how much: the setting curve). The rest of the
// grade is the grade pass's, below. (A renderer that uses it: THREE.CustomToneMapping.)
THREE.ShaderChunk.tonemapping_pars_fragment = THREE.ShaderChunk.tonemapping_pars_fragment.replace(
  'vec3 CustomToneMapping( vec3 color ) { return color; }',
  `uniform float toneCurve;
  vec3 CustomToneMapping( vec3 color ) {
    vec3 c = AgXToneMapping( color );
    vec3 g = pow( saturate( c ), vec3( 1.0 / 2.2 ) );
    g = mix( g, g * g * ( 3.0 - 2.0 * g ), toneCurve );
    return pow( g, vec3( 2.2 ) );
  }`,
)

// Its settings are rendering.ts's: the occlusion's reach (aoRadius, mm round a point) and how thick it takes
// what it finds to be (aoThickness); the bloom's strength, width (0 to 1), from how bright (bloomFrom,
// linear, before the exposure) and how far over that it takes to come in fully (bloomKnee, so that a
// highlight a little brighter or dimmer from frame to frame does not blink its glow on and off); the
// tone curve's contrast; the split toning; saturation; and how far apart the lens parts red and blue in
// its corners (fringe, of the picture's half diagonal).

/** New grain this many times a second, as film's frames. */
const FPS = 24

/**
 * The camera's own smear while it moves: this share of how far the picture goes while the shutter is
 * open (the rendering settings' shutter), and never longer than MAX_SMEAR of the picture's half
 * diagonal. Faint on purpose: a whole picture smeared as far as a moving card makes one queasy.
 */
const CAMERA_SMEAR = 0.25
const MAX_SMEAR = 0.006
/**
 * Development only: every picture drawn this many times over (`?gpu=N` in the address), so that a fast
 * GPU takes as long over a frame as a phone's does, to see the games' frame rate there without one. The
 * work is the same each time (the scene, its shadows when they are due, every pass), so N is roughly how
 * much slower that phone's GPU is than this one's. Not in the site's build (see devTools.ts).
 */
const LOAD = DEV_PANEL && typeof location !== 'undefined' ? Math.max(1, Math.min(200, Math.round(Number(new URLSearchParams(location.search).get('gpu')) || 1))) : 1
/** Taps along the smear. */
const SMEAR_TAPS = 8

const grade = {
  uniforms: {
    tDiffuse: { value: null },
    // The ambient occlusion (GTAOPass's, denoised), at half the size, and whether there is one.
    tOcclusion: { value: null },
    occlusion: { value: 0 },
    // The scene's depth (the occlusion's, half size), and while the camera moves, from a pixel's place
    // now to where the shutter saw it open: the picture's place to the world's, the world's to the
    // camera's as it was, and how much of that way the smear is (0: still).
    tDepth: { value: null },
    unproject: { value: new THREE.Matrix4() },
    reproject: { value: new THREE.Matrix4() },
    motion: { value: 0 },
    toneMappingExposure: { value: 1 },
    toneCurve: { value: 0 },
    // The picture's half width and height, over its half diagonal: a corner is 1 from the middle.
    shape: { value: new THREE.Vector2(1, 1) },
    // One device pixel, in the picture's 0 to 1.
    texel: { value: new THREE.Vector2(1, 1) },
    fringe: { value: 0 },
    split: { value: 1 },
    saturation: { value: 1 },
    tint: { value: 0 },
    sharpen: { value: 0 },
    lift: { value: 0 },
    noise: { value: 0 },
    // The frame the camera is on (whole numbers, FPS a second): the noise is new at each.
    frame: { value: 0 },
  },
  vertexShader: /* glsl */ `
    precision highp float;
    uniform mat4 modelViewMatrix;
    uniform mat4 projectionMatrix;
    attribute vec3 position;
    attribute vec2 uv;
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
    }`,
  fragmentShader: /* glsl */ `
    precision highp float;
    uniform sampler2D tDiffuse;
    uniform sampler2D tOcclusion;
    uniform float occlusion;
    uniform sampler2D tDepth;
    uniform mat4 unproject;
    uniform mat4 reproject;
    uniform float motion;
    uniform vec2 shape;
    uniform float fringe;
    uniform float split;
    uniform float saturation;
    uniform vec2 texel;
    uniform float tint;
    uniform float sharpen;
    uniform float lift;
    uniform float noise;
    uniform float frame;
    varying vec2 vUv;
    #include <tonemapping_pars_fragment>
    #include <colorspace_pars_fragment>
    ${FILM_GLSL}
    // What the screen shows of the scene's light (as three's OutputPass would have made it): tone mapped
    // (exposure and the curve) and in sRGB.
    vec3 display( vec3 light ) {
      return sRGBTransferOETF( vec4( CustomToneMapping( light ), 1.0 ) ).rgb;
    }
    // The same at uv, with the occlusion over it.
    vec3 shown( vec2 uv, float ao ) {
      return display( texture2D( tDiffuse, uv ).rgb * ao );
    }
    // How far the pixel at uv went while the shutter was open, the camera moving (in the picture's 0 to 1).
    vec2 smear( vec2 uv ) {
      vec4 p = unproject * vec4( uv * 2.0 - 1.0, texture2D( tDepth, uv ).r * 2.0 - 1.0, 1.0 );
      vec4 q = reproject * vec4( p.xyz / p.w, 1.0 );
      if ( q.w <= 0.0 ) return vec2( 0.0 );
      vec2 v = ( uv - ( q.xy / q.w * 0.5 + 0.5 ) ) * motion;
      // In the picture's half diagonals, to be held to MAX_SMEAR of it.
      float l = length( v / shape * 0.5 );
      return l > ${MAX_SMEAR.toFixed(4)} ? v * ( ${MAX_SMEAR.toFixed(4)} / l ) : v;
    }
    void main() {
      // Soft, and at half the size: one read for the pixel and the taps round it.
      float ao = occlusion > 0.5 ? texture2D( tOcclusion, vUv ).r : 1.0;
      vec2 d = ( vUv - 0.5 ) * 2.0 * shape;
      float r = length( d );
      // The lens bends red a little less than blue: towards the corners they part.
      vec2 shift = ( vUv - 0.5 ) * r * r * fringe;
      vec3 c;
      vec2 v = motion > 0.0 ? smear( vUv ) : vec2( 0.0 );
      bool smeared = length( v / texel ) > 1.0;
      if ( smeared ) {
        // The light along the pixel's way while the shutter was open, averaged as film adds it up.
        vec3 sum = vec3( 0.0 );
        for ( int i = 0; i < ${SMEAR_TAPS}; i++ ) sum += texture2D( tDiffuse, vUv + v * ( ( float( i ) + 0.5 ) / ${SMEAR_TAPS}.0 - 0.5 ) ).rgb;
        c = display( sum / ${SMEAR_TAPS}.0 * ao );
      } else c = shown( vUv, ao );
      if ( fringe > 0.0 && !smeared ) {
        c.r = shown( vUv + shift, ao ).r;
        c.b = shown( vUv - shift, ao ).b;
      }
      // The camera's edge enhancement: what differs from round it, more so.
      if ( sharpen > 0.0 ) {
        vec3 round = ( shown( vUv + vec2( texel.x * 1.5, 0.0 ), ao ) + shown( vUv - vec2( texel.x * 1.5, 0.0 ), ao )
          + shown( vUv + vec2( 0.0, texel.y * 1.5 ), ao ) + shown( vUv - vec2( 0.0, texel.y * 1.5 ), ao ) ) * 0.25;
        c = max( c + ( c - round ) * sharpen, 0.0 );
      }
      // A security camera's colour, a hair green; then the film both rooms are shot on (film.ts).
      c *= mix( vec3( 1.0 ), vec3( 0.96, 1.0, 0.99 ), tint );
      c = filmGrade( c, split, saturation, lift );
      c = filmGrain( c, floor( vUv / texel ), frame, noise );
      gl_FragColor = vec4( c, 1.0 );
    }`,
}

/** A light that casts shadows, or a thing that casts one, as castersMoved found it: its key, and for a thing where it was (an instanced mesh's instances too). */
type Caster = { key: number[]; light: boolean; world?: THREE.Matrix4; geometry?: THREE.BufferGeometry; at?: Float32Array | null }

function same(a: ArrayLike<number>, b: ArrayLike<number>) {
  if (a.length !== b.length) return false
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false
  return true
}

export class Post {
  private composer: EffectComposer
  private ao: GTAOPass
  private bloom: UnrealBloomPass
  private grade: FullScreenQuad
  private gradeMat: THREE.RawShaderMaterial
  private gl: THREE.WebGLRenderer
  private camera: THREE.Camera
  /** The camera as the last picture saw it (world to clip), and when (ms; 0: none yet). */
  private seen = new THREE.Matrix4()
  private seenAt = 0
  /** Whether the ambient occlusion is on (worked out again only when what it sees changed: see layout). */
  private occluded = true
  /**
   * What the occlusion depends on, as the picture it was last worked out for had it: the camera, and the
   * place, shape and visibility of every mesh (see layoutChanged). A picture that differs from that one only
   * in colour or light (a seat's breathing glow, a card's face) has the same occlusion, so it is not worked out
   * again for it: the last one is still in its buffer. (The shadows go by castersMoved, the same way.)
   */
  private layout: number[] = []
  /** The occlusion is to be worked out again, whatever the layout (a new size or setting). */
  private stale = true
  /** The camera's frame the picture last went out at (see present). */
  private sent = -1
  /** Whether the picture last sent out has the camera's smear over it (see present). */
  private smeared = false
  /** Reduced motion (or a picture asked to be still): the noise holds still. */
  private still: boolean
  private values: RenderingValues

  /** Where the scene is drawn: the composer's one multisampled buffer (see render). */
  private drawn: THREE.WebGLRenderTarget
  private scene: THREE.Scene
  /** Where every light that casts a shadow, and everything that casts one, was when the shadow maps were last worked out, by id (see castersMoved). */
  private casters = new Map<number, Caster>()
  /** Where on the picture what casts a shadow changed since the glass over it last read it (see castersMoved); null: anywhere, or not known. */
  private changed: Region | null | undefined

  /** Whether the camera moved since the picture before (see aim). */
  private cameraMoved = false
  /** With the occlusion off, the scene's depth for the camera's smear, drawn only while the camera moves (see drawDepth). */
  private depth: THREE.WebGLRenderTarget | null = null
  private depthOnly = new THREE.MeshBasicMaterial({ colorWrite: false })
  /** Waits for the picture to rest, for the glass over it to read it again (see glassSettle.ts). */
  private settling = 0

  /** Where the scene is drawn (for its shaders to be compiled for it: see warm.ts). */
  get target() {
    return this.drawn
  }

  /** The passes for `scene` through `camera`, with the shared settings in `values` (see rendering.ts). */
  constructor(gl: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera, values: RenderingValues, still = false) {
    this.values = values
    this.still = still || (typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches)
    // Linear light, above 1 where it is brighter than white, for the bloom and the tone mapping to work on;
    // multisampled, as the canvas itself is no longer drawn into but this.
    const target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: OFF.has('msaa') ? 0 : 4 })
    this.gl = gl
    this.camera = camera
    this.composer = new EffectComposer(gl, target)
    // Only the scene's own drawing is multisampled; the passes after it draw whole-screen quads, which have
    // no edges to smooth. So of the composer's two buffers only the one the scene goes into is, and the
    // other is a quarter of the memory (on a phone, at 2× and up, a multisampled buffer is a great deal).
    this.composer.renderTarget1.samples = 0
    this.drawn = this.composer.renderTarget2
    // Its depth is the scene's own, read by nothing after it (the occlusion draws a depth of its own): only
    // its colour is resolved out of the samples, and its samples' depth is let go once drawn (a phone's GPU,
    // which draws a tile at a time, then need not write it out to memory).
    this.drawn.resolveDepthBuffer = false
    this.drawn.resolveStencilBuffer = false
    this.drawn.storeMultisampledDepthBuffer = false
    this.scene = scene
    // What see-through things show through them is filled from the scene's own opaque things, not drawn again.
    shareTransmission(gl, scene, this.drawn)
    // The composer's picture stays in its buffer, for the grade to go over again each frame (see present).
    this.composer.renderToScreen = false
    this.composer.addPass(new RenderPass(scene, camera))
    this.ao = new GTAOPass(scene, camera, 1, 1)
    // The occlusion is only worked out here; the grade puts it into the picture (no copy of the picture
    // and no pass over it to do that), so the composer's buffers stay as they are.
    this.ao.output = GTAOPass.OUTPUT.Off
    this.ao.needsSwap = false
    this.composer.addPass(this.ao)
    this.bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0, 0, 0)
    this.composer.addPass(this.bloom)
    this.gradeMat = new THREE.RawShaderMaterial({
      ...grade,
      uniforms: THREE.UniformsUtils.clone(grade.uniforms),
      // The tone mapping is three's own (AgX and the curve, above), into sRGB, as its OutputPass has it.
      defines: { CUSTOM_TONE_MAPPING: '' },
      depthTest: false,
      depthWrite: false,
    })
    this.grade = new FullScreenQuad(this.gradeMat)
    if (PASSES) this.time = this.timed()
    // Development only: the frame rate on the page (unless turned off in the dev panel), and passes left out
    // to see what they cost (devFps.ts).
    devFps()
    if (OFF.has('grain')) this.still = true
    if (OFF.has('shadows')) gl.shadowMap.enabled = false
    for (const k of ['ao', 'aoRadius', 'bloom', 'bloomRadius', 'bloomFrom', 'bloomKnee', 'curve', 'split', 'saturation', 'fringe', 'tint', 'sharpen', 'lift', 'noise'] as const) this.tune(k)
  }

  /** Puts the setting `k` (see rendering.ts) into the picture, if it is one of the camera's. */
  tune(k: RenderingKey) {
    const t = this.values
    const g = this.gradeMat.uniforms
    this.stale = true
    switch (k) {
      case 'ao':
        this.occluded = t.ao > 0 && !OFF.has('ao')
        break
      case 'aoRadius':
      case 'aoThickness':
        this.ao.updateGtaoMaterial({ radius: t.aoRadius, thickness: t.aoThickness, distanceExponent: 1, scale: 1 })
        break
      case 'bloom':
        this.bloom.strength = t.bloom
        this.bloom.enabled = !OFF.has('bloom')
        break
      case 'bloomRadius':
        this.bloom.radius = t.bloomRadius
        break
      case 'bloomFrom':
        this.bloom.threshold = t.bloomFrom
        break
      case 'bloomKnee':
        ;(this.bloom.highPassUniforms as Record<string, THREE.IUniform<number>>).smoothWidth.value = t.bloomKnee
        break
      case 'curve':
        g.toneCurve.value = t.curve
        break
      case 'split':
      case 'saturation':
      case 'fringe':
      case 'tint':
      case 'sharpen':
      case 'lift':
      case 'noise':
        g[k].value = t[k]
        break
    }
  }

  /** The picture's size (CSS px) and device px per CSS px. */
  setSize(w: number, h: number, ratio: number) {
    this.stale = true
    this.composer.setPixelRatio(ratio)
    this.composer.setSize(w, h)
    // The occlusion at half the width and height (the composer gave it the whole picture's).
    this.ao.setSize(Math.max(1, Math.round((w * ratio) / 2)), Math.max(1, Math.round((h * ratio) / 2)))
    const diagonal = Math.hypot(w, h)
    this.gradeMat.uniforms.shape.value.set(w / diagonal, h / diagonal)
    this.gradeMat.uniforms.texel.value.set(1 / (w * ratio), 1 / (h * ratio))
  }

  /** Whether the ambient occlusion is worked out: the costliest pass, given up first on a slow GPU (see Stage.pace). */
  get occlusion() {
    return this.occluded
  }

  set occlusion(on: boolean) {
    this.occluded = on && !OFF.has('ao')
    this.stale = true
  }

  /** Development only: the GPU's time over each pass (see gpuTimer.ts). */
  private time: Time | null = null

  /** Every pass, and the shadows, timed under its name (see gpuTimer.ts); the timer. */
  private timed(): Time | null {
    const time = gpuTimer(this.gl)
    if (!time) return null
    const wrap = <T extends { render: (...a: never[]) => unknown }>(o: T, label: string) => {
      const was = o.render.bind(o) as (...a: unknown[]) => unknown
      o.render = ((...a: unknown[]) => time(label, () => was(...a))) as T['render']
    }
    const names = ['scene', 'occlusion', 'bloom']
    this.composer.passes.forEach((p, i) => wrap(p, names[i] ?? `pass ${i}`))
    wrap(this.gl.shadowMap, 'shadows')
    wrap(this.grade, 'grade')
    return time
  }

  /** The scene's picture, made again, then sent out. */
  render() {
    if (this.time) this.time('frame', () => this.draw())
    else this.draw()
  }

  private draw() {
    // The scene is drawn twice (the picture, then its normals for the occlusion), the shadows the same in
    // both: worked out for the first only, and only when a light or something that casts a shadow has
    // moved since they last were (a camera that moves, a glow that breathes, a card's face, change none:
    // the maps would come out the same).
    const shadows = this.gl.shadowMap
    const auto = shadows.autoUpdate
    shadows.autoUpdate = false
    const due = shadows.needsUpdate || (auto && this.castersMoved())
    // The occlusion only for a new layout; otherwise the last one, still in its buffer.
    this.ao.enabled = this.occluded && this.layoutChanged()
    try {
      for (let i = 0; i < LOAD; i++) {
        // The scene goes into the buffer read first (see EffectComposer's RenderPass): the multisampled one.
        if (this.composer.readBuffer !== this.drawn) this.composer.swapBuffers()
        shadows.needsUpdate = due
        this.composer.render()
      }
    } finally {
      shadows.autoUpdate = auto
    }
    this.aim()
    // The table moved (its camera, or anything that casts a shadow: cards, chips, balls): once it rests,
    // the glass over it reads it again.
    // Only the glass over the part that changed, when that is known: the casters', not the camera's, nor shadows asked for.
    if (due || this.cameraMoved) {
      if (this.cameraMoved || !auto || this.changed === undefined) this.changed = null
      clearTimeout(this.settling)
      this.settling = window.setTimeout(() => {
        const where = this.changed
        this.changed = undefined
        settleGlass(this.gl.domElement, where)
      }, SETTLE_MS)
    }
    this.send()
    this.smeared = this.gradeMat.uniforms.motion.value > 0
    // A picture sent out again is of a still camera.
    this.gradeMat.uniforms.motion.value = 0
  }

  /**
   * The camera's smear for this picture: how far it went since the last (from the depth the occlusion
   * has, or with the occlusion off a depth of its own: drawDepth), for the share of it the shutter was
   * open. None with reduced motion, or after a pause (the last picture is too old to say how fast it goes).
   */
  private aim() {
    const g = this.gradeMat.uniforms
    const now = performance.now()
    const gap = now - this.seenAt
    const cam = this.camera
    const view = new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)
    this.cameraMoved = !view.equals(this.seen)
    const moved = this.seenAt > 0 && gap < 100 && !this.still && this.cameraMoved
    g.motion.value = moved ? (CAMERA_SMEAR * Math.min(gap, 1000 / this.values.shutter)) / gap : 0
    if (moved) {
      g.tDepth.value = this.occluded ? this.ao.depthTexture : this.drawDepth()
      g.unproject.value.multiplyMatrices(cam.matrixWorld, cam.projectionMatrixInverse)
      g.reproject.value.copy(this.seen)
    }
    this.seen.copy(view)
    this.seenAt = now
  }

  /** The scene's depth, at half size (as the occlusion's): only what it hides, no colour, no shadows worked out again. */
  private drawDepth() {
    const size = this.gl.getDrawingBufferSize(new THREE.Vector2())
    const w = Math.max(1, Math.round(size.x / 2))
    const h = Math.max(1, Math.round(size.y / 2))
    if (!this.depth) this.depth = new THREE.WebGLRenderTarget(w, h, { depthTexture: new THREE.DepthTexture(w, h) })
    else if (this.depth.width !== w || this.depth.height !== h) this.depth.setSize(w, h)
    const shadows = this.gl.shadowMap
    const auto = shadows.autoUpdate
    const due = shadows.needsUpdate
    shadows.autoUpdate = false
    shadows.needsUpdate = false
    const was = this.scene.overrideMaterial
    this.scene.overrideMaterial = this.depthOnly
    this.gl.setRenderTarget(this.depth)
    this.gl.render(this.scene, this.camera)
    this.scene.overrideMaterial = was
    shadows.autoUpdate = auto
    shadows.needsUpdate = due
    return this.depth.depthTexture
  }

  /** Whether the layout (see layout) is not that of the picture the occlusion was last worked out for; now noted as it is. */
  private layoutChanged() {
    this.scene.updateMatrixWorld()
    this.camera.updateMatrixWorld()
    const was = this.layout
    let n = 0
    let changed = this.stale
    const put = (v: number) => {
      if (was[n] !== v) {
        was[n] = v
        changed = true
      }
      n++
    }
    const all = (a: ArrayLike<number>, to = a.length) => {
      put(to)
      for (let i = 0; i < to; i++) put(a[i])
    }
    all(this.camera.matrixWorld.elements)
    all(this.camera.projectionMatrix.elements)
    this.scene.traverseVisible((o) => {
      const m = o as THREE.Mesh
      if (!m.isMesh) return
      put(m.id)
      const geo = m.geometry
      put(geo.id)
      put((geo.attributes.position as THREE.BufferAttribute | undefined)?.version ?? 0)
      put(geo.drawRange.start)
      put(geo.drawRange.count)
      all(m.matrixWorld.elements)
      const i = m as THREE.InstancedMesh
      if (i.isInstancedMesh) all(i.instanceMatrix.array, i.count * 16)
    })
    if (was.length !== n) {
      was.length = n
      changed = true
    }
    this.stale = false
    return changed
  }

  /**
   * Whether the shadow maps would come out other than they last did: a light that casts shadows, or
   * something that casts one, has come, gone, moved or changed its shape, or a map is still to be made.
   * Where on the picture that was goes into `changed` (see draw): each thing that came, went, moved or
   * changed where it was and where it is now (an instanced mesh's, each instance that did), with room
   * round it for its shadow; a light, a map to be made, or anything out of the camera's sight: anywhere.
   */
  private castersMoved() {
    this.scene.updateMatrixWorld()
    const now = new Map<number, Caster>()
    let missing = false
    this.scene.traverseVisible((o) => {
      if (!o.castShadow) return
      const light = o as THREE.Light & { shadow?: THREE.LightShadow }
      if (light.isLight) {
        const k: number[] = [...o.matrixWorld.elements]
        const s = light.shadow
        if (s) {
          if (!s.map) missing = true
          const spot = light as THREE.SpotLight
          const ss = s as THREE.SpotLightShadow
          k.push(s.mapSize.x, s.mapSize.y, s.radius, s.blurSamples, ss.focus ?? 0, ss.aspect ?? 0, spot.angle ?? 0, spot.distance ?? 0, ...s.camera.projectionMatrix.elements)
          if (spot.target) k.push(...spot.target.matrixWorld.elements)
        }
        now.set(o.id, { key: k, light: true })
        return
      }
      const m = o as THREE.Mesh
      const k: number[] = [...o.matrixWorld.elements]
      if (m.geometry) k.push(m.geometry.id, (m.geometry.attributes.position as THREE.BufferAttribute | undefined)?.version ?? 0, m.geometry.drawRange.start, m.geometry.drawRange.count)
      for (const mat of Array.isArray(m.material) ? m.material : m.material ? [m.material] : []) k.push(mat.id, mat.version, mat.visible ? 1 : 0, mat.side)
      // (Each instance where it is: an instanced mesh's matrices are often sent again unchanged.)
      const inst = o as THREE.InstancedMesh
      const at = inst.isInstancedMesh ? (inst.instanceMatrix.array as Float32Array).slice(0, inst.count * 16) : null
      now.set(o.id, { key: k, light: false, world: o.matrixWorld.clone(), geometry: m.geometry, at })
    })
    const was = this.casters
    this.casters = now
    let moved = missing
    let anywhere = missing
    const parts: Region[] = []
    const all = (c: Caster) => {
      if (c.light) return (anywhere = true)
      const n = c.at ? c.at.length / 16 : 1
      for (let i = 0; i < n; i++) if (!this.place(c, i, parts)) anywhere = true
    }
    for (const [id, c] of now) {
      const w = was.get(id)
      if (!w) {
        moved = true
        all(c)
      } else if (!same(c.key, w.key)) {
        moved = true
        all(w)
        all(c)
      } else if (c.at && !same(c.at, w.at!)) {
        moved = true
        // The instances that are not where one was before, and those where none is now (the same ones, in another order, are none).
        const before = new Map<string, number[]>()
        for (let i = 0; i < w.at!.length / 16; i++) {
          const sig = w.at!.subarray(i * 16, i * 16 + 16).join()
          const list = before.get(sig)
          if (list) list.push(i)
          else before.set(sig, [i])
        }
        for (let i = 0; i < c.at.length / 16; i++) {
          const list = before.get(c.at.subarray(i * 16, i * 16 + 16).join())
          if (list?.length) list.pop()
          else if (!this.place(c, i, parts)) anywhere = true
        }
        for (const list of before.values()) for (const i of list) if (!this.place(w, i, parts)) anywhere = true
      }
    }
    for (const [id, w] of was)
      if (!now.has(id)) {
        moved = true
        all(w)
      }
    if (moved) {
      if (anywhere || this.changed === null) this.changed = null
      else for (const r of parts) this.changed = this.changed ? { left: Math.min(this.changed.left, r.left), top: Math.min(this.changed.top, r.top), right: Math.max(this.changed.right, r.right), bottom: Math.max(this.changed.bottom, r.bottom) } : r
    }
    return moved
  }

  private sphere = new THREE.Sphere()
  private corner = new THREE.Vector3()
  private instance = new THREE.Matrix4()
  private size = new THREE.Vector2()

  /**
   * Where the `i`-th instance of a caster (or it, not instanced) lies on the picture (CSS px), as the camera sees it
   * now, with its own size again all round for its shadow and the occlusion at its foot: into `parts`. False if
   * that is not known (no shape, or not all of it in front of the camera).
   */
  private place(c: Caster, i: number, parts: Region[]) {
    const g = c.geometry
    if (!g) return false
    if (!g.boundingSphere) g.computeBoundingSphere()
    const s = this.sphere.copy(g.boundingSphere!)
    if (c.at) s.applyMatrix4(this.instance.fromArray(c.at, i * 16))
    s.applyMatrix4(c.world!)
    const r = s.radius * 2
    this.gl.getSize(this.size)
    const out = { left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity }
    for (let k = 0; k < 8; k++) {
      const p = this.corner.set(s.center.x + (k & 1 ? r : -r), s.center.y + (k & 2 ? r : -r), s.center.z + (k & 4 ? r : -r))
      p.applyMatrix4(this.camera.matrixWorldInverse)
      if (p.z >= 0) return false
      p.applyMatrix4(this.camera.projectionMatrix)
      const x = ((p.x + 1) / 2) * this.size.x
      const y = ((1 - p.y) / 2) * this.size.y
      out.left = Math.min(out.left, x)
      out.right = Math.max(out.right, x)
      out.top = Math.min(out.top, y)
      out.bottom = Math.max(out.bottom, y)
    }
    parts.push(out)
    return true
  }

  /**
   * The picture as it stands, sent out once more if the camera's smear went over it, now without (the
   * camera stopped, and nothing on the table may move to draw it again); whether it was. Never for the
   * grain alone: it is new only with a new picture, not FPS times a second over a still one too. That
   * cost a whole-screen pass each time, and each one had every glass control over the canvas copy the
   * page under it again (a read of the GPU's picture, on a phone the dearest thing it does); a still
   * grain does not show.
   */
  present() {
    if (!this.smeared) return false
    this.smeared = false
    this.send()
    return true
  }

  private frame() {
    return this.still ? 0 : Math.floor((performance.now() / 1000) * FPS)
  }

  private send() {
    this.sent = this.frame()
    const g = this.gradeMat.uniforms
    g.tDiffuse.value = this.composer.readBuffer.texture
    g.tOcclusion.value = this.ao.pdRenderTarget.texture
    g.occlusion.value = this.occluded ? 1 : 0
    g.toneMappingExposure.value = this.gl.toneMappingExposure
    g.frame.value = this.sent % 1000
    this.gl.setRenderTarget(null)
    for (let i = 0; i < LOAD; i++) this.grade.render(this.gl)
  }

  dispose() {
    clearTimeout(this.settling)
    this.depth?.dispose()
    this.depthOnly.dispose()
    this.ao.dispose()
    this.bloom.dispose()
    this.grade.dispose()
    this.gradeMat.dispose()
    this.composer.dispose()
  }
}
