// The light on who gets up again, seen by all about them: it comes down from above as a thread, opens into a pillar as the
// blow in its sound is heard (`player/respawn`), stands about them while the sound does, and goes up from the ground; the
// ground about their feet is bright with it, most in the middle, with no edge. The pillar is a film and the light on the ground
// a picture, both made beforehand (vfx/weat/rise.py) and in one file (rise.webp); which frame is shown, how bright the ground
// is and how bright they are lit by it follow from the light's age alone. All of them are one draw, of which there is none while there is none.

import * as T from 'three'

import film from './rise.webp?url'
import told from './riseFrames.json'

/** So many at once; a new one takes the place of the oldest. */
const MOST = 6
/** All of it is over by then (s); the pillar's film is a little shorter. */
export const RISING_LIGHT_S = 3
/** When it meets the ground (s): the sound's blow. */
export const STRIKES_S = told.strikesS
/** The light on the ground: how far it reaches (m), how much of that at once and how fast it gets the rest (1/s); how much brighter it is as it strikes, and how fast that is over (1/s); when it begins to go (s). */
const POOL_R = 3
const POOL_AT_ONCE = 0.55
const POOL_OPENS_K = 7
const POOL_STRUCK = 0.25
const POOL_STRUCK_K = 4
const POOL_GOES_S = 1.2
/** The pillar's half behind who stands in it is as it is; so much of the one before them is seen, for them to be seen too. */
const BEFORE = 0.3
/** The pillar is bent round them, so far from its middle (m), in so many pieces. */
const BENT_R = 0.95
const PIECES = 8
/** The pillar's foot comes out of the light on the ground over so much of its height (m): its round end is not seen. */
const FOOT_H = 0.35
/** What is met by the ground is moved towards who looks by so much (m), for a kerb not to cut it; but not about their feet (from, to: shares of POOL_R), which stand in it. */
const GROUND_PULL = 0.3
const FEET = [0.2, 0.5] as const
/** (Nearly white: the picture has few steps of colour, and more of it would lie on the ground as a coloured round.) */
const LIGHT_COLOR = new T.Color('#fff0d4')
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
  if (part > 1.5) p += vec3(vAt.x, 0., vAt.y) * ${POOL_R.toFixed(2)} + toCamera * mix(.02, ${GROUND_PULL.toFixed(2)}, smoothstep(${FEET[0].toFixed(2)}, ${FEET[1].toFixed(2)}, max(abs(vAt.x), abs(vAt.y))));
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
  vec3 c;
  if (vPart > 1.5) {
    float since = vAge - ${STRIKES_S.toFixed(3)};
    if (since < 0.) discard;
    vec2 q = vAt / (1. - ${(1 - POOL_AT_ONCE).toFixed(2)} * exp(-since * ${POOL_OPENS_K.toFixed(1)}));
    if (max(abs(q.x), abs(q.y)) > .96) discard;
    v = texture2D(film, (q * .5 + .5) * vec2(${(told.pool / told.w).toFixed(8)}, ${(told.pool / told.h).toFixed(8)})).r;
    v *= v * (1. + ${POOL_STRUCK.toFixed(2)} * exp(-since * ${POOL_STRUCK_K.toFixed(1)})) * (1. - exp(-since * 40.)) * (1. - smoothstep(${POOL_GOES_S.toFixed(2)}, ${RISING_LIGHT_S.toFixed(2)}, vAge));
    // (Nearly of one colour, and down to nothing: neither a rim of gold nor an edge.)
    c = mix(vec3(1., .92, .76), vec3(1., .97, .89), smoothstep(0., .7, v));
  } else {
    float n = vAge * ${told.fps.toFixed(1)};
    if (n >= ${(FRAMES - 1).toFixed(1)}) discard;
    vec2 at = clamp(vAt * .5 + .5, .01, .99);
    at.y = clamp(vAt.y * .5 + .5, .002, .998);
    v = mix(picture(floor(n), at), picture(floor(n) + 1., at), fract(n));
    v *= v * (vPart > .5 ? ${BEFORE.toFixed(2)} : 1.) * smoothstep(0., ${(FOOT_H / told.high).toFixed(4)}, vAt.y * .5 + .5);
    if (v < .012) discard;
    // From a deep gold where there is little of it to nearly white.
    c = mix(vec3(1., .62, .24), vec3(1., .85, .54), smoothstep(.04, .34, v));
    c = mix(c, vec3(1., .97, .88), smoothstep(.3, .85, v));
  }
  // (By day it takes something from what is behind it, or it would not be seen before what is pale.)
  float a = min(1., v) * mix(.15, .7, day);
  gl_FragColor = vec4(c * v * mix(.95, vPart > 1.5 ? 1. : 1.35, day), a);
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
    // (Its rows are for the light on the ground: where the feet are, and where they no longer are.)
    const rows = [-1, -FEET[1], -FEET[0], FEET[0], FEET[1], 1]
    const n = rows.length
    const at = Array.from({ length: PIECES + 1 }, (_, i) => (i / PIECES) * 2 - 1)
    g.setAttribute('position', new T.Float32BufferAttribute(at.flatMap((x) => rows.flatMap((y) => [x, y, 0])), 3))
    g.setIndex(at.slice(1).flatMap((_, i) => rows.slice(1).flatMap((_, j) => [0, n, n + 1, 0, n + 1, 1].map((k) => i * n + j + k))))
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
