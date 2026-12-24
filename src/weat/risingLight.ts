// The light on who gets up again, seen by all about them: it comes down from above as a thread, opens into a pillar as the
// blow in its sound is heard (`player/respawn`), stands about them while the sound does, and goes up from the ground; on the
// ground a rose window's tracery spreads out under them, a ring before it. The pillar is a film and the rose a picture, both
// made beforehand (vfx/weat/rise.py) and in one file (rise.webp); which frame is shown, how far out the ring is and how
// bright they are lit by it follow from the light's age alone. All of them are one draw, of which there is none while there is none.

import * as T from 'three'

import film from './rise.webp?url'
import told from './riseFrames.json'

/** So many at once; a new one takes the place of the oldest. */
const MOST = 6
/** All of it is over by then (s); the pillar's film is a little shorter. */
export const RISING_LIGHT_S = 3.4
/** When it meets the ground (s): the sound's blow. */
export const STRIKES_S = told.strikesS
/** The rose on the ground: how large it comes to be (m), how fast, and how fast it is drawn (1/s); when it begins to go (s). */
const ROSE_R = 2.5
const ROSE_K = 4.6
const ROSE_GOES_S = 1.5
/** The ring before it, how far it gets (m), and how fast. */
const RING_R = 4.6
const RING_K = 2.5
/** The pillar's half behind who stands in it is as it is; so much of the one before them is seen, for them to be seen too. */
const BEFORE = 0.3
/** The pillar is bent round them, so far from its middle (m), in so many pieces. */
const BENT_R = 0.95
const PIECES = 8
/** What is met by the ground is moved towards who looks by so much (m), for a kerb not to cut it. */
const GROUND_PULL = 0.3
const LIGHT_COLOR = new T.Color('#ffe3a6')
const LIGHT_K = 18
const LIGHT_UP = 2.1

const { across: ACROSS, frames: FRAMES, tile: [TILE_W, TILE_H] } = told

/** 'part': 0 behind them, 1 before them, 2 on the ground. 'foot': where they stand, and how old it is. */
const VERTEX = `
attribute float part; attribute vec4 foot;
uniform vec3 right, toCamera;
varying vec2 vAt; varying float vPart, vAge;
void main() {
  vAt = position.xy; vPart = part; vAge = foot.w;
  vec3 p = foot.xyz, before = normalize(vec3(toCamera.x, 0., toCamera.z));
  if (part > 1.5) p += vec3(vAt.x, 0., vAt.y) * ${RING_R.toFixed(2)} + toCamera * ${GROUND_PULL.toFixed(2)};
  else {
    float x = vAt.x * ${(told.wide / 2).toFixed(3)};
    p += right * x + before * (part > .5 ? 1. : -1.) * sqrt(max(0., ${(BENT_R * BENT_R).toFixed(4)} - x * x));
    p.y += (vAt.y * .5 + .5) * ${told.high.toFixed(2)};
  }
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
}`
const FRAGMENT = `
uniform sampler2D film; uniform float day;
varying vec2 vAt; varying float vPart, vAge;
float picture(float n, vec2 at) {
  const vec2 one = vec2(${(TILE_W / told.w).toFixed(8)}, ${(TILE_H / told.h).toFixed(8)});
  return texture2D(film, vec2((mod(n, ${ACROSS}.) + at.x) * one.x, 1. - (floor(n / ${ACROSS}.) + 1. - at.y) * one.y)).r;
}
void main() {
  float v;
  if (vPart > 1.5) {
    float r = length(vAt) * ${RING_R.toFixed(2)}, since = vAge - ${STRIKES_S.toFixed(3)};
    if (since < 0.) discard;
    float goes = 1. - smoothstep(${ROSE_GOES_S.toFixed(2)}, ${RISING_LIGHT_S.toFixed(2)}, vAge);
    // The rose, as it is drawn from its middle outwards, turning a little, slower and slower.
    float drawn = 1. - exp(-since * ${ROSE_K.toFixed(2)}), large = ${ROSE_R.toFixed(2)} * (.35 + .65 * drawn);
    float turn = .5 * drawn + .06 * vAge;
    vec2 q = mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * vAt * ${RING_R.toFixed(2)} / large;
    float line = abs(q.x) < 1. && abs(q.y) < 1. ? texture2D(film, vec2((q.x * .5 + .5) * ${(told.rose / told.w).toFixed(8)}, (q.y * .5 + .5) * ${(told.rose / told.h).toFixed(8)})).r : 0.;
    v = line * line * goes * goes * (.85 + 1.1 * exp(-since * 5.));
    // The ring before it, thinner and paler the farther it is; and the light that lies about them.
    float out_ = ${RING_R.toFixed(2)} * (1. - exp(-since * ${RING_K.toFixed(2)})), d = r - out_ * .96;
    v += exp(-pow(d / (d > 0. ? .07 : .07 + .3 * out_ / ${RING_R.toFixed(2)}), 2.)) * .95 * exp(-since * 2.1);
    v += .3 * exp(-r * r / 1.6) * goes * goes;
    v *= smoothstep(1., .93, length(vAt));
  } else {
    float n = vAge * ${told.fps.toFixed(1)};
    if (n >= ${(FRAMES - 1).toFixed(1)}) discard;
    vec2 at = clamp(vAt * .5 + .5, .01, .99);
    at.y = clamp(vAt.y * .5 + .5, .002, .998);
    v = mix(picture(floor(n), at), picture(floor(n) + 1., at), fract(n));
    v *= v * (vPart > .5 ? ${BEFORE.toFixed(2)} : 1.);
  }
  if (v < .012) discard;
  // From a deep gold where there is little of it to nearly white.
  vec3 c = mix(vec3(1., .62, .24), vec3(1., .85, .54), smoothstep(.04, .34, v));
  c = mix(c, vec3(1., .97, .88), smoothstep(.3, .85, v));
  // (By day it takes something from what is behind it, or it would not be seen before what is pale.)
  float a = min(1., v) * mix(.15, .7, day);
  gl_FragColor = vec4(c * v * mix(.95, 1.35, day), a);
}`

/** How brightly one shines who has just got up again: at once as the light meets them, then softly, as if breathing, for as long as nothing hurts them. `s`: since they got up; `left`: how much of it is left, once something does. */
export type Shine = { s: number; left: number }
const STRUCK = 0.85
const STRUCK_K = 2.6
const SOFT = 0.26
const BREATHES = 0.2
const BREATH_S = 1.7
const FADES_K = 4
export const shineOn = (o: Shine, isProof: boolean, dt: number) => {
  o.s += dt
  if (!isProof) o.left *= Math.exp(-dt * FADES_K)
  const since = o.s - STRIKES_S
  if (since < 0) return 0
  const opens = 1 - Math.exp(-since * 30)
  return o.left * opens * (STRUCK * Math.exp(-since * STRUCK_K) + SOFT * (1 + BREATHES * Math.sin((since / BREATH_S) * 2 * Math.PI)))
}

type Rising = { x: number; y: number; z: number; age: number }

export class RisingLights {
  readonly mesh: T.Mesh<T.InstancedBufferGeometry, T.ShaderMaterial>
  /** The film is here. */
  readonly ready: Promise<unknown>
  readonly film: T.Texture
  private all: Rising[] = []
  private foot: T.InstancedBufferAttribute

  constructor() {
    let done = () => {}
    this.ready = new Promise<void>((ok) => (done = ok))
    this.film = new T.TextureLoader().load(film, done, undefined, done)
    Object.assign(this.film, { format: T.RedFormat, colorSpace: T.NoColorSpace, minFilter: T.LinearFilter, magFilter: T.LinearFilter, generateMipmaps: false })
    const g = new T.InstancedBufferGeometry()
    const at = Array.from({ length: PIECES + 1 }, (_, i) => (i / PIECES) * 2 - 1)
    g.setAttribute('position', new T.Float32BufferAttribute(at.flatMap((x) => [x, -1, 0, x, 1, 0]), 3))
    g.setIndex(at.slice(1).flatMap((_, i) => [0, 2, 3, 0, 3, 1].map((k) => i * 2 + k)))
    g.setAttribute('part', new T.InstancedBufferAttribute(new Float32Array(MOST * 3).map((_, i) => [2, 0, 1][i % 3]), 1))
    g.setAttribute('foot', (this.foot = new T.InstancedBufferAttribute(new Float32Array(MOST * 12), 4).setUsage(T.DynamicDrawUsage)))
    // (Its alpha is less where it is, for the finished picture to draw no line there round what is behind it: stage.ts.)
    const uniforms = { film: { value: this.film }, day: { value: 0 }, right: { value: new T.Vector3() }, toCamera: { value: new T.Vector3() } }
    this.mesh = new T.Mesh(g, new T.ShaderMaterial({ vertexShader: VERTEX, fragmentShader: FRAGMENT, uniforms, transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneMinusSrcAlphaFactor }))
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = 5
    this.mesh.visible = false
  }
  end() {
    this.mesh.geometry.dispose()
    this.mesh.material.dispose()
    this.film.dispose()
  }

  /** Someone gets up here now. */
  add(x: number, y: number, z: number) {
    if (this.all.length === MOST) this.all.shift()
    this.all.push({ x, y, z, age: 0 })
  }
  /** One of them, for its shader to be made (Stage.compile). */
  sample() {
    this.add(0, 0, 0)
    this.mesh.geometry.instanceCount = 3
    this.mesh.visible = true
  }
  clear() {
    this.all = []
    this.mesh.visible = false
  }
  /** Each of them as a light: where it is, and how bright. */
  *lights() {
    for (const { x, y, z, age } of this.all) {
      const at = age * told.fps
      const i = Math.min(FRAMES - 1, Math.floor(at))
      const k = T.MathUtils.lerp(told.light[i], told.light[Math.min(FRAMES - 1, i + 1)], at % 1)
      if (k > 0.004) yield { at: new T.Vector3(x, y + LIGHT_UP, z), k: k * LIGHT_K, color: LIGHT_COLOR }
    }
  }
  move(dt: number, day: number, view: { right: T.Vector3; toCamera: T.Vector3 }) {
    if (!this.all.length) return void (this.mesh.visible = false)
    for (const r of this.all) r.age += dt
    this.all = this.all.filter((r) => r.age < RISING_LIGHT_S)
    this.all.forEach((r, i) => [0, 1, 2].forEach((k) => this.foot.setXYZW(i * 3 + k, r.x, r.y + 0.02, r.z, r.age)))
    this.foot.needsUpdate = true
    const { uniforms } = this.mesh.material
    uniforms.day.value = day
    uniforms.right.value.copy(view.right)
    uniforms.toCamera.value.copy(view.toCamera)
    this.mesh.geometry.instanceCount = this.all.length * 3
    this.mesh.visible = this.all.length > 0
  }
}
