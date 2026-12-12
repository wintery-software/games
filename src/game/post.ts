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

import { type Key, tuning } from './tuning'

// Its settings are tuning.ts's: the occlusion's reach (aoRadius, mm round a point) and how thick it takes
// what it finds to be (aoThickness); the bloom's strength, width (0 to 1), from how bright (bloomFrom,
// linear, before the exposure) and how far over that it takes to come in fully (bloomKnee, so that a
// highlight a little brighter or dimmer from frame to frame does not blink its glow on and off); the
// tone curve's contrast; the split toning; saturation; and how far apart the lens parts red and blue in
// its corners (fringe, of the picture's half diagonal).

const grade = {
  uniforms: {
    tDiffuse: { value: null },
    // The picture's half width and height, over its half diagonal: a corner is 1 from the middle.
    shape: { value: new THREE.Vector2(1, 1) },
    fringe: { value: 0 },
    split: { value: 1 },
    saturation: { value: 1 },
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
    uniform float split;
    uniform float saturation;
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
      c.rgb *= mix( vec3( 1.0 ), mix( vec3( 0.93, 1.0, 1.07 ), vec3( 1.06, 1.0, 0.92 ), smoothstep( 0.1, 0.75, l ) ), split );
      c.rgb = max( mix( vec3( l ), c.rgb, saturation ), 0.0 );
      gl_FragColor = c;
    }`,
}

export class Post {
  private composer: EffectComposer
  private ao: GTAOPass
  private bloom: UnrealBloomPass
  private grade: ShaderPass
  private output: OutputPass

  constructor(gl: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera) {
    // Linear light, above 1 where it is brighter than white, for the bloom and the tone mapping to work on;
    // multisampled, as the canvas itself is no longer drawn into but this.
    const target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 })
    this.composer = new EffectComposer(gl, target)
    this.composer.addPass(new RenderPass(scene, camera))
    this.ao = new GTAOPass(scene, camera, 1, 1)
    this.ao.output = GTAOPass.OUTPUT.Default
    this.composer.addPass(this.ao)
    this.bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0, 0, 0)
    this.composer.addPass(this.bloom)
    this.output = new OutputPass()
    // The tone curve's contrast (see stage.ts).
    this.output.uniforms.toneCurve = { value: 0 }
    this.composer.addPass(this.output)
    this.grade = new ShaderPass(grade)
    this.composer.addPass(this.grade)
    for (const k of ['aoRadius', 'bloom', 'bloomRadius', 'bloomFrom', 'bloomKnee', 'curve', 'split', 'saturation', 'fringe'] as const) this.tune(k)
  }

  /** Puts the setting `k` (see tuning.ts) into the picture, if it is one of the camera's. */
  tune(k: Key) {
    const t = tuning
    const g = this.grade.uniforms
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
        this.output.uniforms.toneCurve.value = t.curve
        break
      case 'split':
      case 'saturation':
      case 'fringe':
        g[k].value = t[k]
        break
    }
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
