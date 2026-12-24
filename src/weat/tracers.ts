// The way of each bullet as it is seen: its light, that goes from the muzzle to where it ends as fast as the real one
// does, dying away behind it; and the wisp it leaves in the air, which breaks up and is gone. All of them are one mesh,
// worked out in its shader: nothing is moved on a picture but the time.

import * as T from 'three'

const MOST = 64
/** The light of a bullet is gone from where it was so soon, and its wisp so much later (s, to a third); then nothing is left (s). */
const LIGHT_S = 0.032
const WISP_S = 0.17
const LIFE_S = 0.6
/** How much is seen of a wisp, at first. */
const WISP = 0.36
/** Whom it strikes falls at once: however far, it is there within this (s). */
const FLIGHT_MOST_S = 0.14
/** So wide (m), and no less than so many pixels of the small picture. */
const WIDE = 0.04
const WIDE_PX = 1.3

const VERTEX = `attribute vec3 a, b; attribute vec4 told; uniform vec3 toCamera; uniform float wide; varying float s; varying vec4 t;
void main() {
  vec3 d = b - a;
  s = position.x * length(d);
  t = told;
  vec3 side = cross(d, toCamera);
  gl_Position = projectionMatrix * viewMatrix * vec4(a + d * position.x + side * (position.y * wide / max(length(side), 1e-4)), 1.);
}`
// (told: when it was fired, how fast it goes, how much is seen of its wisp, and a number of its own.)
const FRAGMENT = `uniform float now, day; varying float s; varying vec4 t;
float at(float i) { return fract(sin(i * 12.9898 + t.w) * 43758.5453); }
void main() {
  float since = now - t.x - s / t.y;
  if (since < 0.) discard;
  float light = exp(-since / ${LIGHT_S});
  float i = floor(s * 1.7), f = fract(s * 1.7);
  float whole = smoothstep(0., .3, mix(at(i), at(i + 1.), f * f * (3. - 2. * f)) + .5 - since * ${(1.5 / LIFE_S).toFixed(2)});
  float wisp = t.z * exp(-since / ${WISP_S}) * whole;
  float seen = max(light, wisp);
  if (seen < .02) discard;
  gl_FragColor = vec4(mix(vec3(.62, .64, .66) * (.12 + .88 * day), vec3(1.5, 1.2, .62), light), seen);
}`

export class Tracers {
  readonly mesh: T.Mesh<T.InstancedBufferGeometry, T.ShaderMaterial>
  private uniforms = { now: { value: 0 }, day: { value: 1 }, wide: { value: WIDE }, toCamera: { value: new T.Vector3(0, 1, 0) } }
  private a = new T.InstancedBufferAttribute(new Float32Array(MOST * 3), 3)
  private b = new T.InstancedBufferAttribute(new Float32Array(MOST * 3), 3)
  private told = new T.InstancedBufferAttribute(new Float32Array(MOST * 4), 4)
  private next = 0
  /** When the last of them is gone. */
  private until = 0

  constructor() {
    const g = new T.InstancedBufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute([0, -0.5, 0, 1, -0.5, 0, 1, 0.5, 0, 0, 0.5, 0], 3)).setIndex([0, 1, 2, 0, 2, 3])
    g.setAttribute('a', this.a).setAttribute('b', this.b).setAttribute('told', this.told)
    g.instanceCount = MOST
    this.mesh = new T.Mesh(g, new T.ShaderMaterial({ vertexShader: VERTEX, fragmentShader: FRAGMENT, uniforms: this.uniforms, transparent: true, depthWrite: false, side: T.DoubleSide }))
    this.mesh.frustumCulled = false
    // (Over the line it was aimed along: aimLine.ts.)
    this.mesh.renderOrder = 20
    this.clear()
  }
  /** One fired, at `v` (m/s), one of `n` at once: how long it is on its way (s). */
  fire(from: T.Vector3, to: T.Vector3, v: number, n = 1) {
    const far = from.distanceTo(to)
    const flight = Math.min(FLIGHT_MOST_S, far / v)
    const i = this.next
    this.next = (i + 1) % MOST
    this.a.setXYZ(i, from.x, from.y, from.z)
    this.b.setXYZ(i, to.x, to.y, to.z)
    this.told.setXYZW(i, this.uniforms.now.value, far / Math.max(flight, 1e-4), WISP / Math.sqrt(n), Math.random() * 6)
    for (const x of [this.a, this.b, this.told]) x.needsUpdate = true
    this.until = Math.max(this.until, this.uniforms.now.value + flight + LIFE_S)
    this.mesh.visible = true
    return flight
  }
  /** `unit`: the picture's pixels to a metre; `day`: how light it is (0 to 1). */
  move(dt: number, toCamera: T.Vector3, unit: number, day: number) {
    if (!this.mesh.visible) return
    const { uniforms } = this
    uniforms.now.value += dt
    uniforms.day.value = day
    uniforms.wide.value = Math.max(WIDE, WIDE_PX / unit)
    uniforms.toCamera.value.copy(toCamera)
    if (uniforms.now.value > this.until) this.clear()
  }
  clear() {
    this.mesh.visible = false
    this.uniforms.now.value = this.until = 0
    // (Not fired yet, and never seen.)
    for (let i = 0; i < MOST; i++) this.told.setXYZW(i, 1e6, 1, 0, 0)
    this.told.needsUpdate = true
  }
}
