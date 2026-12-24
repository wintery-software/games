// The camera's side of the picture, the same for every game's scene (the pool hall's, stage.ts; the card
// room's, src/cards/blackjack/room.ts): what a film camera and its lens do to the light that reaches them, after
// three has lit the scene. Nothing here lights the table: the ambient
// occlusion is three's, worked out from the scene's own depth and normals, and the bloom spreads only
// what the scene's lights made bright. The rest is the lens and the grade.
//
//   the scene, in HDR (4× multisampled, at every pixel ratio: without, a 3× screen still shows stairs
//     along an edge, and they crawl as the camera leans)
//   → ambient occlusion: light the room cannot reach into a ball's contact or a cushion's foot, worked
//     out at half the picture's width and height (it is soft: a quarter of the work, the same look)
//   → bloom: a lens's glow round what is brighter than the screen can show (worked out at half the picture's
//     width and height; put in by the last pass)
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
// A picture that differs from the last only in the light some things give off (a seat's breathing glow)
// is not drawn whole again: only the box round them, over the last one (see relight).
//
// No darkening towards the corners (a vignette): that is the lamps', their beams falling off over the
// floor round the tables.

import * as THREE from 'three'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js'
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js'
import { FullScreenQuad, Pass } from 'three/examples/jsm/postprocessing/Pass.js'
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'

import { FILM_GLSL } from './film'
import { sceneGlass, type SceneGlass } from './glass3d'
import { SETTLE_MS, settleGlass, type Region } from './glassSettle'
import { OFF, devFps, devScene } from './devFps'
import { DEV_PANEL_ENABLED } from './devTools'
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
const LOAD = DEV_PANEL_ENABLED && typeof location !== 'undefined' ? Math.max(1, Math.min(200, Math.round(Number(new URLSearchParams(location.search).get('gpu')) || 1))) : 1
/** Taps along the smear. */
const SMEAR_TAPS = 8

const grade = {
  uniforms: {
    tDiffuse: { value: null },
    // The ambient occlusion (GTAOPass's, denoised), at half the size, and whether there is one.
    tOcclusion: { value: null },
    // The bloom's light, to be added to the picture's (and whether there is any).
    tBloom: { value: null },
    bloomed: { value: 0 },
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
    // A veil of big pixels over the picture (see Post.setVeil): how far on (-1: none), whether going down, its cells' side in device pixels.
    veil: { value: -1 },
    veilDown: { value: 1 },
    veilCell: { value: 24 },
    // The order the veil's columns go in (each its place, 0 to 1, see Post.setVeil), how many there are, and how much of
    // the way one takes to come down.
    veilOrder: { value: null as THREE.Texture | null },
    veilCols: { value: 1 },
    veilFall: { value: 1 },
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
    uniform sampler2D tBloom;
    uniform float bloomed;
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
    uniform float veil;
    uniform float veilDown;
    uniform float veilCell;
    uniform sampler2D veilOrder;
    uniform float veilCols;
    uniform float veilFall;
    varying vec2 vUv;
    #include <tonemapping_pars_fragment>
    #include <colorspace_pars_fragment>
    ${FILM_GLSL}
    // What the screen shows of the scene's light (as three's OutputPass would have made it): tone mapped
    // (exposure and the curve) and in sRGB.
    vec3 display( vec3 light ) {
      return sRGBTransferOETF( vec4( CustomToneMapping( light ), 1.0 ) ).rgb;
    }
    // The same at uv, with the bloom's light and the occlusion over it.
    vec3 shown( vec2 uv, float ao, vec3 glow ) {
      return display( ( texture2D( tDiffuse, uv ).rgb + glow ) * ao );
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
      // Under the veil (if there is one): a cell of it black, or the picture in one big pixel, its middle's.
      vec2 at = vUv;
      bool black = false;
      if ( veil >= 0.0 ) {
        vec2 full = 1.0 / texel;
        vec2 px = vUv * full;
        float rows = ceil( full.y / veilCell );
        float col = floor( px.x / veilCell );
        float row = floor( ( full.y - px.y ) / veilCell );
        // (Its place along the way the veil goes: from the top going down, from the bottom coming back. The columns go
        // left to right, each a little early or late, one still coming down, or back, as the next begins.)
        float along = veilDown > 0.5 ? row : rows - 1.0 - row;
        float start = texture2D( veilOrder, vec2( ( col + 0.5 ) / veilCols, 0.5 ) ).r * ( 1.0 - veilFall );
        float t = clamp( ( veil - start ) / veilFall, 0.0, 1.0 );
        float f = clamp( ( t * ( rows + 5.0 ) - along ) / 5.0, 0.0, 1.0 );
        if ( veilDown < 0.5 ) f = 1.0 - f;
        if ( f >= 0.6 ) black = true;
        else if ( f > 0.0 ) at = vec2( ( col + 0.5 ) * veilCell, full.y - ( row + 0.5 ) * veilCell ) * texel;
      }
      // Soft, and at half the size: one read for the pixel and the taps round it.
      float ao = occlusion > 0.0 ? mix( 1.0, texture2D( tOcclusion, at ).r, occlusion ) : 1.0;
      // (Softer still: the same for the taps round it.)
      vec3 glow = bloomed > 0.5 ? texture2D( tBloom, at ).rgb : vec3( 0.0 );
      vec2 d = ( at - 0.5 ) * 2.0 * shape;
      float r = length( d );
      // The lens bends red a little less than blue: towards the corners they part.
      vec2 shift = ( at - 0.5 ) * r * r * fringe;
      vec3 c;
      vec2 v = motion > 0.0 ? smear( at ) : vec2( 0.0 );
      bool smeared = length( v / texel ) > 1.0;
      if ( smeared ) {
        // The light along the pixel's way while the shutter was open, averaged as film adds it up.
        vec3 sum = vec3( 0.0 );
        for ( int i = 0; i < ${SMEAR_TAPS}; i++ ) sum += texture2D( tDiffuse, at + v * ( ( float( i ) + 0.5 ) / ${SMEAR_TAPS}.0 - 0.5 ) ).rgb;
        c = display( ( sum / ${SMEAR_TAPS}.0 + glow ) * ao );
      } else c = shown( at, ao, glow );
      if ( fringe > 0.0 && !smeared ) {
        c.r = shown( at + shift, ao, glow ).r;
        c.b = shown( at - shift, ao, glow ).b;
      }
      // The camera's edge enhancement: what differs from round it, more so.
      if ( sharpen > 0.0 ) {
        vec3 round = ( shown( at + vec2( texel.x * 1.5, 0.0 ), ao, glow ) + shown( at - vec2( texel.x * 1.5, 0.0 ), ao, glow )
          + shown( at + vec2( 0.0, texel.y * 1.5 ), ao, glow ) + shown( at - vec2( 0.0, texel.y * 1.5 ), ao, glow ) ) * 0.25;
        c = max( c + ( c - round ) * sharpen, 0.0 );
      }
      // A security camera's colour, a hair green; then the film both rooms are shot on (film.ts).
      c *= mix( vec3( 1.0 ), vec3( 0.96, 1.0, 0.99 ), tint );
      c = filmGrade( c, split, saturation, lift );
      c = filmGrain( c, floor( vUv / texel ), frame, noise );
      // (Black under the veil: set last, so that no read of the picture is skipped by a branch.)
      gl_FragColor = vec4( black ? vec3( 0.0 ) : c, 1.0 );
    }`,
}

/** How early to how late a column of the veil may come, of all the columns' time: the same on a wide picture as on a narrow one (see Post.setVeil). */
const VEIL_JITTER = 0.12

/** A shape with up to this many corners is placed on the picture by each of them (see Post.onPicture); one with more, by the box round it. */
const SHAPE_CORNERS = 20000

/** A light that casts shadows, or a thing that casts one, as castersMoved found it: its key, and for a thing where it was (an instanced mesh's instances too). */
type Caster = { key: number[]; light: boolean; world?: THREE.Matrix4; geometry?: THREE.BufferGeometry; at?: Float32Array | null; /** The matrices' version `at` is of. */ version?: number }

function same(a: ArrayLike<number>, b: ArrayLike<number>) {
  if (a.length !== b.length) return false
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false
  return true
}

type Drawn = { id: number; object: THREE.Object3D; groupOrder: number; renderOrder: number; z: number; material: THREE.Material }

/**
 * The order opaque things are drawn in: three's own (by material, then from the nearest), but materials of one shader
 * one after another. A change of shader has three send it every light, the camera and the material again, so on a
 * phone's CPU the changes cost more than the drawings; a chip's edge and faces took turns, two changes a value.
 * The picture is the same in any order: what is in front is told by the depth.
 */
function byProgram(gl: THREE.WebGLRenderer) {
  const program = (m: THREE.Material) => (gl.properties.get(m) as { currentProgram?: { id: number } }).currentProgram?.id ?? -1
  const instanced = (o: THREE.Object3D) => ((o as THREE.InstancedMesh).isInstancedMesh ? 1 : 0)
  return (a: Drawn, b: Drawn) => {
    if (a.groupOrder !== b.groupOrder) return a.groupOrder - b.groupOrder
    if (a.renderOrder !== b.renderOrder) return a.renderOrder - b.renderOrder
    // (The occlusion's own drawing has one material for all, made again for three at each turn from instanced to not.)
    const i = instanced(a.object) - instanced(b.object)
    if (i) return i
    if (a.material !== b.material) return program(a.material) - program(b.material) || a.material.id - b.material.id
    return a.z - b.z || a.id - b.id
  }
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
  /** The veil's order of columns (see setVeil), and what it was made for. */
  private veilOrder: THREE.DataTexture | null = null
  private veilKey = ''
  /** Whether the ambient occlusion is on (worked out again only when what it sees changed: see layout). */
  private occluded = true
  /**
   * What the occlusion depends on, as the picture it was last worked out for had it: the camera, and the
   * place, shape and visibility of every mesh (see layoutChanged). A picture that differs from that one only
   * in colour or light (a seat's breathing glow, a card's face) has the same occlusion, so it is not worked out
   * again for it: the last one is still in its buffer. (The shadows go by castersMoved, the same way.)
   */
  private layout: number[] = []
  /** Each instanced mesh as it is in `layout`: the version and count of its matrices, and where they start. */
  private looked = new Map<number, { version: number; count: number; n: number }>()
  // (A mesh with `userData.isOutsideShading` moves without the occlusion or the shadows being worked out again
  // for it: something small or turning on itself, whose motion changes neither, such as bits of light.)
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

  /** What gives off a light that may change from one picture to the next with nothing else (see relight). */
  glowing: THREE.Mesh[] = []
  /** The scene's picture as the last one had it, before the bloom, while something glows (see relight). */
  private kept: THREE.WebGLRenderTarget | null = null
  /** The picture in `kept` is that of the scene as it last was (none yet, or a new size: not). */
  private keptNow = false
  /** What relight draws again, and what it leaves out, worked out for the picture last drawn whole (see planned). */
  private plan: { part: THREE.Box2; away: THREE.Object3D[] }[] | null = null
  /** Whether what see-through things show is filled from the scene's own drawing (see transmission.ts). */
  private sharing: { ready: () => boolean }

  /** The glass of the controls over this scene, drawn into its picture when the glass renderer is "3d" (glass3d.ts). */
  private glass: SceneGlass | null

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
    this.glass = sceneGlass(
      gl,
      () => this.present(),
      (draw) => (this.time ? this.time('glass', draw) : draw()),
    )
    gl.setOpaqueSort(byProgram(gl))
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
    this.sharing = shareTransmission(gl, scene, this.drawn)
    // The composer's picture stays in its buffer, for the grade to go over again each frame (see present).
    this.composer.renderToScreen = false
    this.composer.addPass(new RenderPass(scene, camera))
    this.ao = new GTAOPass(scene, camera, 1, 1)
    // The occlusion is only worked out here; the grade puts it into the picture (no copy of the picture
    // and no pass over it to do that), so the composer's buffers stay as they are.
    this.ao.output = GTAOPass.OUTPUT.Off
    this.ao.needsSwap = false
    this.composer.addPass(this.ao)
    // The scene's picture kept before the bloom goes over it, while something glows (see relight).
    const post = this
    this.composer.addPass(
      new (class extends Pass {
        needsSwap = false
        render(_gl: THREE.WebGLRenderer, _write: THREE.WebGLRenderTarget, read: THREE.WebGLRenderTarget) {
          post.keep(read)
        }
      })(),
    )
    this.bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0, 0, 0)
    // Its light is only worked out here; the grade adds it to the picture (as the occlusion: no pass over the whole
    // picture to do that, its four samples a pixel read back, written and resolved again, on a phone the dearest of all).
    const quad = (this.bloom as unknown as { _fsQuad: FullScreenQuad })._fsQuad
    const draw = quad.render.bind(quad)
    quad.render = (to) => {
      if (quad.material !== this.bloom.blendMaterial) draw(to)
    }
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
    if (DEV_PANEL_ENABLED) {
      // (Counted over all of a picture's passes, not the last one's alone.)
      gl.info.autoReset = false
      this.untold = devScene(() => ({ triangles: gl.info.render.triangles, calls: gl.info.render.calls }))
    }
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
    this.keptNow = false
    this.composer.setPixelRatio(ratio)
    this.composer.setSize(w, h)
    // The occlusion at half the width and height (the composer gave it the whole picture's).
    this.ao.setSize(Math.max(1, Math.round((w * ratio) / 2)), Math.max(1, Math.round((h * ratio) / 2)))
    const diagonal = Math.hypot(w, h)
    this.gradeMat.uniforms.shape.value.set(w / diagonal, h / diagonal)
    this.gradeMat.uniforms.texel.value.set(1 / (w * ratio), 1 / (h * ratio))
  }

  /** How much of the occlusion is put in (1: all): less while something floats before the scene, that it knows nothing of. */
  shade = 1

  /** Whether the ambient occlusion is worked out: the costliest pass, given up first on a slow GPU (see Stage.pace). */
  get occlusion() {
    return this.occluded
  }

  set occlusion(on: boolean) {
    this.occluded = on && !OFF.has('ao')
    this.stale = true
  }

  /** Development only: takes back what the picture tells the readout (see devFps.ts). */
  private untold = () => {}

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
    const names = ['scene', 'occlusion', 'keep', 'bloom']
    this.composer.passes.forEach((p, i) => wrap(p, names[i] ?? `pass ${i}`))
    wrap(this.gl.shadowMap, 'shadows')
    wrap(this.grade, 'grade')
    return time
  }

  /** The scene's picture, made again, then sent out. */
  /**
   * A veil of big pixels over the picture, `k` of the way on (null: none): going down (`isDown`), from the top its
   * rows turn to big pixels, then black; coming back, from the bottom the other way. `cellPx`: a cell's side, in
   * device pixels.
   */
  /** The camera cut to somewhere else: the next picture not smeared as if it had moved there. */
  cut() {
    this.seenAt = 0
  }

  setVeil(k: number | null, isDown = true, cellPx = 24, fall = 1) {
    const g = this.gradeMat.uniforms
    g.veil.value = k === null ? -1 : k
    g.veilDown.value = isDown ? 1 : 0
    g.veilCell.value = Math.max(1, cellPx)
    g.veilFall.value = Math.min(1, Math.max(0.001, fall))
    // Each column's place in the veil's order, 0 first to 1 last: from left to right, each a little early or late at
    // random (a fresh draw for each veil, going down and coming back).
    const cols = Math.max(1, Math.ceil(1 / g.texel.value.x / g.veilCell.value))
    const key = `${cols}:${isDown}`
    if (k !== null && key !== this.veilKey) {
      this.veilKey = key
      const place = new Float32Array(cols)
      for (let i = 0; i < cols; i++) place[i] = cols > 1 ? Math.min(1, Math.max(0, i / (cols - 1) + (Math.random() - 0.5) * VEIL_JITTER)) : 0
      this.veilOrder?.dispose()
      this.veilOrder = new THREE.DataTexture(place, cols, 1, THREE.RedFormat, THREE.FloatType)
      this.veilOrder.needsUpdate = true
      g.veilOrder.value = this.veilOrder
      g.veilCols.value = cols
    }
    if (k === null) this.veilKey = ''
  }

  render() {
    if (DEV_PANEL_ENABLED) this.gl.info.reset()
    if (this.time) this.time('frame', () => this.draw())
    else this.draw()
  }

  private draw() {
    this.plan = null
    // The scene is drawn twice (the picture, then its normals for the occlusion), the shadows the same in
    // both: worked out for the first only, and only when a light or something that casts a shadow has
    // moved since they last were (a camera that moves, a glow that breathes, a card's face, change none:
    // the maps would come out the same).
    const shadows = this.gl.shadowMap
    const auto = shadows.autoUpdate
    shadows.autoUpdate = false
    const due = shadows.needsUpdate || (auto && this.castersMoved())
    // The occlusion only for a new layout; otherwise the last one, still in its buffer. (The layout noted with the
    // occlusion off too: relight goes by it.)
    const changed = this.layoutChanged()
    this.ao.enabled = this.occluded && changed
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

  /** The scene's picture, just drawn into `from`, kept before the bloom while something glows (see relight). */
  private keep(from: THREE.WebGLRenderTarget) {
    if (!this.glowing.length) {
      this.kept?.dispose()
      this.kept = null
      this.keptNow = false
      return
    }
    if (!this.kept || this.kept.width !== from.width || this.kept.height !== from.height) {
      this.kept?.dispose()
      this.kept = new THREE.WebGLRenderTarget(from.width, from.height, { type: THREE.HalfFloatType, depthBuffer: false })
    }
    this.copy(from, this.kept)
    this.keptNow = true
  }

  /** `from`'s picture (its resolved one, if multisampled) into `to`'s, all of it or within `part` (device px), as it is. */
  private copy(from: THREE.WebGLRenderTarget, to: THREE.WebGLRenderTarget, part?: THREE.Box2) {
    const gl = this.gl
    const g = gl.getContext() as WebGL2RenderingContext
    gl.initRenderTarget(from)
    gl.initRenderTarget(to)
    const fb = (t: THREE.WebGLRenderTarget) => (gl.properties.get(t) as { __webglFramebuffer: WebGLFramebuffer }).__webglFramebuffer
    const [x0, y0, x1, y1] = part ? [part.min.x, part.min.y, part.max.x, part.max.y] : [0, 0, from.width, from.height]
    // (A copy is cut to the scissor, as drawing is.)
    gl.state.setScissorTest(false)
    gl.state.bindFramebuffer(g.READ_FRAMEBUFFER, fb(from))
    gl.state.bindFramebuffer(g.DRAW_FRAMEBUFFER, fb(to))
    g.blitFramebuffer(x0, y0, x1, y1, x0, y0, x1, y1, g.COLOR_BUFFER_BIT, g.NEAREST)
    gl.state.bindFramebuffer(g.READ_FRAMEBUFFER, null)
    gl.state.bindFramebuffer(g.DRAW_FRAMEBUFFER, null)
  }

  /**
   * The picture again where only the light that `glowing` gives off has changed since the last (and what
   * that light makes of the bloom and the grade): the scene drawn again only within the box round them, into
   * the last picture as it was kept, then the bloom and the grade over all of it as ever. The same picture as
   * drawing it all again: the same camera, the same samples, each pixel where it was (what a shader works out
   * from its place on the screen, as the shadows' noise, comes out the same). Drawn whole instead where that
   * cannot be so: nothing kept, the camera or anything else moved, one of them behind the camera, or something
   * see-through over the box that would not be shown as the whole drawing shows it.
   */
  relight() {
    const whole = () => this.render()
    // (Development only: ?off=relight draws each one whole, to see what this saves.)
    if (OFF.has('relight') || !this.keptNow || !this.kept || !this.glowing.length) return whole()
    const cam = this.camera
    cam.updateMatrixWorld()
    if (!new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse).equals(this.seen)) return whole()
    const shadows = this.gl.shadowMap
    if (shadows.needsUpdate || (shadows.autoUpdate && this.castersMoved())) {
      shadows.needsUpdate = true
      return whole()
    }
    if (this.layoutChanged()) {
      this.stale = true
      return whole()
    }
    const plan = (this.plan ??= this.planned())
    if (!plan) return whole()
    // None of them on the picture: nothing on it changed.
    if (!plan.length) return
    const draw = () => {
      this.redraw(plan)
      // Then the picture kept, into the composer's other buffer, for the bloom to go over (the kept one stays as it is).
      if (this.composer.readBuffer === this.drawn) this.composer.swapBuffers()
      this.copy(this.kept!, this.composer.readBuffer)
      if (this.bloom.enabled) this.bloom.render(this.gl, this.composer.writeBuffer, this.composer.readBuffer, 0, false)
      this.send()
    }
    if (DEV_PANEL_ENABLED) this.gl.info.reset()
    if (this.time) this.time('frame', draw)
    else draw()
  }

  /**
   * For relight, while nothing but the light changes: the box on the picture round every glowing thing (device px,
   * from the foot of it as the buffer counts; drawn again in one go: on a phone's GPU each drawing reads and writes the
   * whole buffer, however little of it is drawn), and every other thing over none of it, left out as it is drawn again.
   * Null where the picture is to be drawn whole: one of them behind the camera, or something see-through over that box
   * where what it shows would not be filled from the scene's own drawing (see transmission.ts: then it is, within the box).
   */
  private planned(): { part: THREE.Box2; away: THREE.Object3D[] }[] | null {
    const size = this.gl.getDrawingBufferSize(new THREE.Vector2())
    const part = new THREE.Box2()
    for (const m of this.glowing) {
      if (!m.visible) continue
      const r = this.onPicture(m, size, true)
      if (r === undefined) return null
      if (r) part.union(r)
    }
    if (part.isEmpty()) return []
    const away: THREE.Object3D[] = []
    let whole = false
    this.scene.traverseVisible((o) => {
      const m = o as THREE.Mesh
      if (!m.isMesh || o.children.length || this.glowing.includes(m)) return
      const clear = (Array.isArray(m.material) ? m.material : [m.material]).some((mat) => (mat as THREE.MeshPhysicalMaterial).transmission > 0)
      const at = this.onPicture(m, size, clear)
      if (at === null || (at !== undefined && !part.intersectsBox(at))) away.push(m)
      else if (clear && !this.sharing.ready()) whole = true
    })
    return whole ? null : [{ part, away }]
  }

  /**
   * The scene drawn again within each part (device px) only, without what is over none of it, into the picture kept. Each
   * is cleared and drawn as the whole picture is; what see-through things show is filled within it alone (the rest of it
   * is as the last picture had it).
   */
  private redraw(plan: { part: THREE.Box2; away: THREE.Object3D[] }[]) {
    const gl = this.gl
    const t = this.drawn
    const shadows = gl.shadowMap
    const auto = shadows.autoUpdate
    const autoClear = gl.autoClear
    const was = gl.getRenderTarget()
    shadows.autoUpdate = false
    shadows.needsUpdate = false
    gl.autoClear = true
    t.scissorTest = true
    try {
      for (const { part, away } of plan) {
        t.scissor.set(part.min.x, part.min.y, part.max.x - part.min.x, part.max.y - part.min.y)
        for (const o of away) o.visible = false
        try {
          for (let i = 0; i < LOAD; i++) {
            gl.setRenderTarget(t)
            gl.render(this.scene, this.camera)
          }
        } finally {
          for (const o of away) o.visible = true
        }
        this.copy(t, this.kept!, part)
      }
    } finally {
      t.scissorTest = false
      t.scissor.set(0, 0, t.width, t.height)
      gl.autoClear = autoClear
      shadows.autoUpdate = auto
      gl.setRenderTarget(was)
    }
  }

  /**
   * Where a mesh is on the picture: a box of whole device px, from the foot of the buffer as it counts, with a
   * pixel more all round (its edge's samples); null: none of it on the picture; undefined: not known (some of it behind the camera).
   */
  private onPicture(m: THREE.Mesh, size: THREE.Vector2, close = false): THREE.Box2 | null | undefined {
    const g = m.geometry
    if (!g.boundingBox) g.computeBoundingBox()
    if (!g.boundingSphere) g.computeBoundingSphere()
    m.updateWorldMatrix(true, false)
    const out = new THREE.Box2()
    const p = new THREE.Vector3()
    const put = (q: THREE.Vector3) => {
      q.applyMatrix4(this.camera.matrixWorldInverse)
      if (q.z >= 0) return false
      q.applyMatrix4(this.camera.projectionMatrix)
      out.expandByPoint(new THREE.Vector2(((q.x + 1) / 2) * size.x, ((q.y + 1) / 2) * size.y))
      return true
    }
    const done = () => {
      out.min.set(Math.max(0, Math.floor(out.min.x) - 1), Math.max(0, Math.floor(out.min.y) - 1))
      out.max.set(Math.min(size.x, Math.ceil(out.max.x) + 1), Math.min(size.y, Math.ceil(out.max.y) + 1))
      return out.min.x >= out.max.x || out.min.y >= out.max.y ? null : out
    }
    // Where it is in the world: `close`, each corner of its shape (not too many of them: the picture of a box round it is
    // a good deal more than it covers, and two things side by side would seem to be over each other); otherwise the
    // box round it, or an instanced mesh's, the box round all its instances' (each one's sphere).
    const inst = m as THREE.InstancedMesh
    const at = g.attributes.position as THREE.BufferAttribute | undefined
    if (close && !inst.isInstancedMesh && at && at.count <= SHAPE_CORNERS) {
      for (let i = 0; i < at.count; i++) if (!put(p.fromBufferAttribute(at, i).applyMatrix4(m.matrixWorld))) return undefined
      return done()
    }
    const b = new THREE.Box3()
    if (inst.isInstancedMesh) {
      if (!inst.count) return null
      const one = new THREE.Matrix4()
      const s = new THREE.Sphere()
      const box = new THREE.Box3()
      for (let i = 0; i < inst.count; i++) {
        inst.getMatrixAt(i, one)
        b.union(s.copy(g.boundingSphere!).applyMatrix4(one.premultiply(m.matrixWorld)).getBoundingBox(box))
      }
    } else b.copy(g.boundingBox!).applyMatrix4(m.matrixWorld)
    for (let k = 0; k < 8; k++) if (!put(p.set(k & 1 ? b.max.x : b.min.x, k & 2 ? b.max.y : b.min.y, k & 4 ? b.max.z : b.min.z))) return undefined
    return done()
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
      if (!m.isMesh || o.userData.isOutsideShading) return
      put(m.id)
      const geo = m.geometry
      put(geo.id)
      put((geo.attributes.position as THREE.BufferAttribute | undefined)?.version ?? 0)
      put(geo.drawRange.start)
      put(geo.drawRange.count)
      // (What its bones move: it says so itself.)
      put(o.userData.version ?? 0)
      all(m.matrixWorld.elements)
      const i = m as THREE.InstancedMesh
      if (!i.isInstancedMesh) return
      // (Not sent again since it was last looked at here, in the same place of the list: as it was.)
      const at = this.looked.get(i.id)
      const { version } = i.instanceMatrix
      if (at?.version === version && at.count === i.count && at.n === n) n += 1 + i.count * 16
      else {
        this.looked.set(i.id, { version, count: i.count, n })
        all(i.instanceMatrix.array, i.count * 16)
      }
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
      if (!o.castShadow || o.userData.isOutsideShading) return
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
      if (m.geometry) k.push(m.geometry.id, (m.geometry.attributes.position as THREE.BufferAttribute | undefined)?.version ?? 0, m.geometry.drawRange.start, m.geometry.drawRange.count, o.userData.version ?? 0)
      for (const mat of Array.isArray(m.material) ? m.material : m.material ? [m.material] : []) k.push(mat.id, mat.version, mat.visible ? 1 : 0, mat.side)
      // (Each instance where it is: an instanced mesh's matrices may be sent again unchanged. Not sent again, they are as they were.)
      const inst = o as THREE.InstancedMesh
      const w = this.casters.get(o.id)
      const version = inst.isInstancedMesh ? inst.instanceMatrix.version : undefined
      const at = !inst.isInstancedMesh ? null : w?.at && w.version === version && w.at.length === inst.count * 16 ? w.at : (inst.instanceMatrix.array as Float32Array).slice(0, inst.count * 16)
      now.set(o.id, { key: k, light: false, world: o.matrixWorld.clone(), geometry: m.geometry, at, version })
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
      } else if (c.at && c.at !== w.at && !same(c.at, w.at!)) {
        moved = true
        // The instances that are not where one was before, and those where none is now (the same ones, in another order, are none).
        // (Those as they were, in their own place, are left out first: written out as words, the rest cost the most of this.)
        const [a, b] = [w.at!, c.at]
        const stays = (i: number) => {
          if ((i + 1) * 16 > a.length || (i + 1) * 16 > b.length) return false
          for (let k = i * 16; k < i * 16 + 16; k++) if (a[k] !== b[k]) return false
          return true
        }
        const before = new Map<string, number[]>()
        for (let i = 0; i < a.length / 16; i++) {
          if (stays(i)) continue
          const sig = a.subarray(i * 16, i * 16 + 16).join()
          const list = before.get(sig)
          if (list) list.push(i)
          else before.set(sig, [i])
        }
        for (let i = 0; i < b.length / 16; i++) {
          if (stays(i)) continue
          const list = before.get(b.subarray(i * 16, i * 16 + 16).join())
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
    // (Or once the glass over it changed, when the scene draws it: see glass3d.ts.)
    if (!this.smeared && !this.glass?.changed()) return false
    if (!this.smeared && this.glass) {
      // (The scene's picture is as it was: only its glass is drawn again over it.)
      const again = this.glass.again
      if (this.time ? this.time('frame', () => this.time!('glass again', again)) : again()) return true
    }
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
    g.occlusion.value = this.occluded ? this.shade : 0
    g.tBloom.value = this.bloom.renderTargetsHorizontal[0].texture
    g.bloomed.value = this.bloom.enabled ? 1 : 0
    g.toneMappingExposure.value = this.gl.toneMappingExposure
    g.frame.value = this.sent % 1000
    const glass = this.glass
    const under = glass?.under() ?? null
    this.gl.setRenderTarget(under)
    for (let i = 0; i < LOAD; i++) this.grade.render(this.gl)
    if (under) this.gl.setRenderTarget(null)
    glass?.draw()
  }

  dispose() {
    this.untold()
    this.glass?.release()
    clearTimeout(this.settling)
    this.kept?.dispose()
    this.depth?.dispose()
    this.depthOnly.dispose()
    this.ao.dispose()
    this.bloom.dispose()
    this.grade.dispose()
    this.gradeMat.dispose()
    this.composer.dispose()
  }
}
