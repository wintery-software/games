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
//   → one pass onto the page, each pixel read once: the occlusion put in, tone mapping and sRGB (with the
//     grade's curve: below), the grade (shadows a little cool, highlights a little warm), the lens's
//     colour fringe towards the corners, and the film: (if wanted) an edge enhancement and a green
//     cast, blacks a hair above black, and fine grain, new FPS times a second, so this last pass runs
//     again even while the scene's picture stands (film.ts).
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
import type { RenderingKey, RenderingValues } from './rendering'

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

const grade = {
  uniforms: {
    tDiffuse: { value: null },
    // The ambient occlusion (GTAOPass's, denoised), at half the size, and whether there is one.
    tOcclusion: { value: null },
    occlusion: { value: 0 },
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
    // What the screen shows of the scene's light at uv (as three's OutputPass would have made it): the
    // occlusion over it, tone mapped (exposure and the curve) and in sRGB.
    vec3 shown( vec2 uv, float ao ) {
      vec3 c = texture2D( tDiffuse, uv ).rgb * ao;
      return sRGBTransferOETF( vec4( CustomToneMapping( c ), 1.0 ) ).rgb;
    }
    void main() {
      // Soft, and at half the size: one read for the pixel and the taps round it.
      float ao = occlusion > 0.5 ? texture2D( tOcclusion, vUv ).r : 1.0;
      vec2 d = ( vUv - 0.5 ) * 2.0 * shape;
      float r = length( d );
      // The lens bends red a little less than blue: towards the corners they part.
      vec2 shift = ( vUv - 0.5 ) * r * r * fringe;
      vec3 c = shown( vUv, ao );
      if ( fringe > 0.0 ) {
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

export class Post {
  private composer: EffectComposer
  private ao: GTAOPass
  private bloom: UnrealBloomPass
  private grade: FullScreenQuad
  private gradeMat: THREE.RawShaderMaterial
  private gl: THREE.WebGLRenderer
  /** The camera's frame the picture last went out at (see present). */
  private sent = -1
  /** Reduced motion (or a picture asked to be still): the noise holds still. */
  private still: boolean
  private values: RenderingValues

  /** Where the scene is drawn: the composer's one multisampled buffer (see render). */
  private drawn: THREE.WebGLRenderTarget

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
    const target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 })
    this.gl = gl
    this.composer = new EffectComposer(gl, target)
    // Only the scene's own drawing is multisampled; the passes after it draw whole-screen quads, which have
    // no edges to smooth. So of the composer's two buffers only the one the scene goes into is, and the
    // other is a quarter of the memory (on a phone, at 2× and up, a multisampled buffer is a great deal).
    this.composer.renderTarget1.samples = 0
    this.drawn = this.composer.renderTarget2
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
    for (const k of ['ao', 'aoRadius', 'bloom', 'bloomRadius', 'bloomFrom', 'bloomKnee', 'curve', 'split', 'saturation', 'fringe', 'tint', 'sharpen', 'lift', 'noise'] as const) this.tune(k)
  }

  /** Puts the setting `k` (see rendering.ts) into the picture, if it is one of the camera's. */
  tune(k: RenderingKey) {
    const t = this.values
    const g = this.gradeMat.uniforms
    switch (k) {
      case 'ao':
        this.ao.enabled = t.ao > 0
        break
      case 'aoRadius':
      case 'aoThickness':
        this.ao.updateGtaoMaterial({ radius: t.aoRadius, thickness: t.aoThickness, distanceExponent: 1, scale: 1 })
        break
      case 'bloom':
        this.bloom.strength = t.bloom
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
    return this.ao.enabled
  }

  set occlusion(on: boolean) {
    this.ao.enabled = on
  }

  /** The scene's picture, made again, then sent out. */
  render() {
    // The scene goes into the buffer read first (see EffectComposer's RenderPass): the multisampled one.
    if (this.composer.readBuffer !== this.drawn) this.composer.swapBuffers()
    // The scene is drawn twice (the picture, then its normals for the occlusion), the shadows the same in
    // both: worked out for the first only.
    const shadows = this.gl.shadowMap
    const auto = shadows.autoUpdate
    shadows.autoUpdate = false
    shadows.needsUpdate = auto || shadows.needsUpdate
    try {
      this.composer.render()
    } finally {
      shadows.autoUpdate = auto
    }
    this.send()
  }

  /** The picture as it stands, sent out again if the camera has come to a new frame (new noise); whether it was. */
  present() {
    if (this.still || this.frame() === this.sent) return false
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
    g.occlusion.value = this.ao.enabled ? 1 : 0
    g.toneMappingExposure.value = this.gl.toneMappingExposure
    g.frame.value = this.sent % 1000
    this.gl.setRenderTarget(null)
    this.grade.render(this.gl)
  }

  dispose() {
    this.ao.dispose()
    this.bloom.dispose()
    this.grade.dispose()
    this.gradeMat.dispose()
    this.composer.dispose()
  }
}
