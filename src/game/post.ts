// The camera's side of the picture (see stage.ts): what a film camera and its lens do to the light
// that reaches them, after three has lit the scene. Nothing here lights the table: the ambient
// occlusion is three's, worked out from the scene's own depth and normals, and the bloom spreads only
// what the scene's lights made bright. The rest is the lens and the grade.
//
//   the scene, in HDR (4× multisampled)
//   → ambient occlusion: light the room cannot reach into a ball's contact or a cushion's foot
//   → bloom: a lens's glow round what is brighter than the screen can show
//   → tone mapping and sRGB (three's OutputPass, with the grade's curve: see stage.ts)
//   → the grade: shadows a little cool, highlights a little warm; and the lens's colour fringe towards
//     the corners
//
// No darkening towards the corners (a vignette): that is the lamp's, its beam falling off over the
// floor round the table (see stage.ts).

import * as THREE from 'three'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js'
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js'
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js'
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js'
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'

/** How far round a point (mm) the occlusion looks for what hides the room's light, and how thick it takes what it finds to be. */
const AO_RADIUS = 40
const AO_THICKNESS = 20
/** Bloom: how strong, how wide (0 to 1), and from how bright (linear, before the exposure). */
const BLOOM = 0.28
const BLOOM_RADIUS = 0.45
const BLOOM_FROM = 1.1
/** How far over BLOOM_FROM the glow takes to come in fully. */
const BLOOM_KNEE = 1
/** The lens: how far apart red and blue come in its corners (of the picture's half diagonal). */
const FRINGE = 0.001

const grade = {
  uniforms: {
    tDiffuse: { value: null },
    // The picture's half width and height, over its half diagonal: a corner is 1 from the middle.
    shape: { value: new THREE.Vector2(1, 1) },
    fringe: { value: FRINGE },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
    }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform vec2 shape;
    uniform float fringe;
    varying vec2 vUv;
    void main() {
      vec2 d = ( vUv - 0.5 ) * 2.0 * shape;
      float r = length( d );
      // The lens bends red a little less than blue: towards the corners they part.
      vec2 shift = ( vUv - 0.5 ) * r * r * fringe;
      vec4 c = texture2D( tDiffuse, vUv );
      c.r = texture2D( tDiffuse, vUv + shift ).r;
      c.b = texture2D( tDiffuse, vUv - shift ).b;
      // Split toning: the shadows towards teal, the highlights towards amber; then colour a little held back, as film's is.
      float l = dot( c.rgb, vec3( 0.2126, 0.7152, 0.0722 ) );
      c.rgb *= mix( vec3( 0.93, 1.0, 1.07 ), vec3( 1.06, 1.0, 0.92 ), smoothstep( 0.1, 0.75, l ) );
      c.rgb = mix( vec3( l ), c.rgb, 1.0 );
      gl_FragColor = c;
    }`,
}

export class Post {
  private composer: EffectComposer
  private ao: GTAOPass
  private bloom: UnrealBloomPass
  private grade: ShaderPass

  constructor(gl: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera) {
    // Linear light, above 1 where it is brighter than white, for the bloom and the tone mapping to work on;
    // multisampled, as the canvas itself is no longer drawn into but this.
    const target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 })
    this.composer = new EffectComposer(gl, target)
    this.composer.addPass(new RenderPass(scene, camera))
    this.ao = new GTAOPass(scene, camera, 1, 1)
    this.ao.output = GTAOPass.OUTPUT.Default
    this.ao.updateGtaoMaterial({ radius: AO_RADIUS, thickness: AO_THICKNESS, distanceExponent: 1, scale: 1 })
    this.composer.addPass(this.ao)
    this.bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), BLOOM, BLOOM_RADIUS, BLOOM_FROM)
    // Coming in softly over the threshold, not all at once: a highlight a little brighter or dimmer from
    // one frame to the next as a ball rolls should not blink its glow on and off.
    const pass = this.bloom.highPassUniforms as Record<string, THREE.IUniform<number>>
    pass.smoothWidth.value = BLOOM_KNEE
    this.composer.addPass(this.bloom)
    this.composer.addPass(new OutputPass())
    this.grade = new ShaderPass(grade)
    this.composer.addPass(this.grade)
  }

  /** The picture's size (CSS px) and device px per CSS px. */
  setSize(w: number, h: number, ratio: number) {
    this.composer.setPixelRatio(ratio)
    this.composer.setSize(w, h)
    const diagonal = Math.hypot(w, h)
    this.grade.uniforms.shape.value.set(w / diagonal, h / diagonal)
  }

  /** Whether the ambient occlusion is worked out: the costliest pass, given up first on a slow GPU (see Stage.pace). */
  get occlusion() {
    return this.ao.enabled
  }

  set occlusion(on: boolean) {
    this.ao.enabled = on
  }

  render() {
    this.composer.render()
  }

  dispose() {
    this.ao.dispose()
    this.bloom.dispose()
    this.composer.dispose()
  }
}
