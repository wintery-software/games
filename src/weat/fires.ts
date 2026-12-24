// What still burns about the town (ruin.ts): flames, and the smoke that goes up from them with the wind, some of it so
// high and thick that it is seen from streets away. Where each flame and puff is follows from the time alone, so there is
// nothing to keep; the nearest are drawn, all in two draws, each flame and puff a flat piece turned to who looks, torn by noise. Their light is of the stage's own lamps.

import * as T from 'three'

import type { Fire } from './ruin'
import { NOISE } from './soil'

/** So many burn at once in the picture, and so many columns stand over it; less on a phone. */
const FIRES = [10, 6] as const
const COLUMNS = [4, 3] as const
const FLAMES_EACH = 3
const PUFFS_EACH = 6
const COLUMN_PUFFS = 26
/** How far one is seen (m): a fire, and a column, that leans in over the picture from outside it. */
const FIRE_R = 60
const COLUMN_R = 95
/** And how far off its flames are heard (m). */
const HEARD_R = 11
/** How high a column goes (m), and how long its smoke takes (s). */
const COLUMN_H = 26
const COLUMN_S = 17
const PUFF_S = 4.5
/** How far the wind takes smoke, for how it blows. */
const DRIFT = 0.55
/** How much hides what is behind a puff, and what is left of that right before who is looked at. */
const OPACITY = 0.55
const OPACITY_HERE = 0.15

/** A piece facing who looks, a little towards them, so that the ground does not cut it: its middle and size from its matrix. */
const FACING = `
attribute vec3 own;
varying vec2 vAt; varying vec3 vOwn; varying vec2 vView;
void main() {
  vAt = position.xy; vOwn = own;
  vec2 size = vec2(instanceMatrix[0][0], instanceMatrix[1][1]);
  vec4 p = modelViewMatrix * instanceMatrix * vec4(0., 0., 0., 1.);
  p.xy += position.xy * size;
  p.z += size.x * .7;
  vView = p.xy;
  gl_Position = projectionMatrix * p;
}`
/** 'vOwn': which one it is, and how strong. From pale yellow at its heart to a dull red at its tips, in steps. */
const FLAME = `
uniform float time;
varying vec2 vAt; varying vec3 vOwn; varying vec2 vView;
${NOISE}
void main() {
  float y = vAt.y * .5 + .5;
  vec2 p = vec2(vAt.x * 1.7 + vOwn.x * 31., y * 2.6 - time * (2.6 + vOwn.x)) ;
  float n = soilNoise(p) * .65 + soilNoise(p * 2.3 + 5.) * .35;
  float bend = (soilNoise(vec2(vOwn.x * 9., y * 1.6 - time * 1.4)) - .5) * y * .9;
  float heat = 1.02 - abs(vAt.x + bend) * (1.25 + y * .9) - y * .95 + (n - .5) * (.5 + y * 1.1);
  heat *= smoothstep(0., .1, y) * vOwn.y;
  if (heat < .16) discard;
  gl_FragColor = vec4(heat > .66 ? vec3(2.6, 1.75, .62) : heat > .46 ? vec3(2.1, .86, .12) : heat > .29 ? vec3(1.35, .33, .035) : vec3(.5, .075, .012), 1.);
}`
/** 'vOwn': which one it is, how far up it is, and how much of it there is. */
const SMOKE = `
uniform float lit;
varying vec2 vAt; varying vec3 vOwn; varying vec2 vView;
${NOISE}
void main() {
  vec2 p = vAt * 1.5 + vec2(vOwn.x * 57., vOwn.x * 23. - vOwn.y * 3.);
  float n = soilNoise(p) * .5 + soilNoise(p * 2.1 + 3.) * .3 + soilNoise(p * 4.6 + 9.) * .2;
  // (Torn at its edges, and more so the higher it is; lit from above on the side of each billow.)
  float a = smoothstep(.02, .3, 1. - length(vAt) - (.62 - n) * (1.3 + vOwn.y * 1.2)) * vOwn.z * ${OPACITY};
  a *= mix(${OPACITY_HERE}, 1., smoothstep(4., 13., length(vView)));
  if (a < .03) discard;
  float up = soilNoise(p * 2.1 + 3. + vec2(-.25, .5)) - soilNoise(p * 2.1 + 3.);
  float pale = clamp(.25 + vOwn.y * .5 - up * 1.5 + vAt.y * .25, 0., 1.);
  gl_FragColor = vec4(mix(vec3(.008, .0075, .007), vec3(.15, .145, .14), pale) * lit, a);
}`

type Shown = Fire & { far: number; phase: number; /** How much of it is seen: less as the building it is on is seen through. */ left: number }
const fract = (v: number) => v - Math.floor(v)

export class Fires {
  readonly group = new T.Group()
  private flames: T.InstancedMesh
  private smoke: T.InstancedMesh
  private near: Shown[] = []
  private high: Shown[] = []
  private time = 0
  private few: 0 | 1
  private m = new T.Matrix4()
  private now = { value: 0 }
  private lit = { value: 1 }

  constructor(isPhone: boolean) {
    this.few = isPhone ? 1 : 0
    const [flames, puffs] = [FIRES[this.few] * FLAMES_EACH + COLUMNS[this.few] * FLAMES_EACH * 2, FIRES[this.few] * PUFFS_EACH + COLUMNS[this.few] * COLUMN_PUFFS]
    const made = (n: number, fragmentShader: string, isThin: boolean) => {
      const piece = new T.PlaneGeometry(2, 2).setAttribute('own', new T.InstancedBufferAttribute(new Float32Array(n * 3), 3))
      const m = new T.InstancedMesh(piece, new T.ShaderMaterial({ vertexShader: FACING, fragmentShader, uniforms: { time: this.now, lit: this.lit }, transparent: isThin, depthWrite: !isThin }), n)
      m.frustumCulled = false
      m.count = 0
      this.group.add(m)
      return m
    }
    this.flames = made(flames, FLAME, false)
    this.smoke = made(puffs, SMOKE, true)
    this.smoke.renderOrder = 4
  }
  end() {
    for (const m of [this.flames, this.smoke]) m.geometry.dispose(), (m.material as T.Material).dispose(), m.dispose()
  }

  /** Those about what is looked at, of all there are. */
  choose(fires: Iterable<Fire>, columns: readonly Fire[], look: T.Vector3) {
    const nearest = (all: Iterable<Fire>, r: number, most: number) =>
      [...all].map((f): Shown => ({ ...f, far: Math.hypot(f.x - look.x, f.z - look.z), phase: fract(f.x * 0.37 + f.z * 0.71), left: 0 })).filter((f) => f.far < r).sort((a, b) => a.far - b.far).slice(0, most)
    this.near = nearest(fires, FIRE_R, FIRES[this.few])
    this.high = nearest(columns, COLUMN_R, COLUMNS[this.few])
  }
  /** Where their light comes from. */
  *lights() {
    for (const f of [...this.near, ...this.high]) if (f.flame > 0.2 && f.left > 0.01) yield { at: new T.Vector3(f.x, f.y + 0.5 + f.size * 0.6, f.z), k: f.left * f.size * (0.8 + 0.2 * Math.sin(this.time * 11 + f.phase * 40) * Math.sin(this.time * 7.3 + f.phase * 9)) }
  }

  /** How well the loudest of them is heard at a place, 0 (none in earshot) to 1. (A great one is no louder than one can be.) */
  nearTo(p: { x: number; y: number; z: number }) {
    return Math.max(0, ...this.near.map((f) => Math.min(1, f.flame * f.size) * (1 - Math.hypot(f.x - p.x, f.y - p.y, f.z - p.z) / HEARD_R)))
  }

  /** `day`: from 0, night, to 1; `leftAt`: how much of what is at a place is seen (veil.ts). */
  move(dt: number, wind: T.Vector2, day: number, leftAt: (x: number, y: number, z: number) => number) {
    this.time += dt
    for (const f of [...this.near, ...this.high]) f.left = leftAt(f.x, f.y, f.z)
    const t = this.time
    // (Over an hour of it a phone's shader has no fine steps left.)
    this.now.value = t % 1800
    this.lit.value = 0.16 + 0.84 * day
    let [n, s] = [0, 0]
    const put = (of: T.InstancedMesh, i: number, x: number, y: number, z: number, w: number, h: number, a: number, b: number, c: number) => {
      of.setMatrixAt(i, this.m.makeScale(w, h, w).setPosition(x, y, z))
      of.geometry.attributes.own.setXYZ(i, a, b, c)
    }
    for (const f of [...this.near, ...this.high]) {
      if (f.left < 0.01) continue
      const many = f.flame > 0.2 ? FLAMES_EACH * (f.isColumn ? 2 : 1) : 0
      for (let i = 0; i < many; i++) {
        const own = fract(i * 0.618 + f.phase)
        const out = i ? f.size * (f.isColumn ? 0.8 : 0.42) : 0
        const h = f.size * (i ? 0.62 + own * 0.5 : 1.1) * (0.75 + f.flame * 0.4)
        put(this.flames, n++, f.x + Math.cos(own * 40) * out, f.y + h * 0.9 - 0.1, f.z + Math.sin(own * 40) * out, h * 0.62, h, own, (0.85 + f.flame * 0.25) * f.left, 0)
      }
      const [puffs, high, life] = f.isColumn ? [COLUMN_PUFFS, COLUMN_H * (0.75 + f.size * 0.2), COLUMN_S] : [PUFFS_EACH, 5 + f.size * 4, PUFF_S]
      for (let i = 0; i < puffs; i++) {
        const own = fract(i * 0.618 + f.phase * 3)
        const k = fract(t / life + i / puffs)
        const sway = Math.sin(t * 0.5 + own * 30 + k * 5) * 0.25
        // (It widens as it rises, and is thin at its end.)
        const w = f.size * (f.isColumn ? 1.1 + k * 3.1 : 0.55 + k * 1.5) * (0.8 + own * 0.45)
        const drift = k ** 1.35 * high * DRIFT * 0.18
        put(this.smoke, s++, f.x + wind.x * drift + (own - 0.5 + sway) * w * 0.55, f.y + f.size * 1.1 + k * high, f.z + wind.y * drift + (fract(own * 5.3) - 0.5 - sway) * w * 0.55, w, w, own, k, Math.min(1, k * 9) * Math.min(1, (1 - k) * 1.5) * f.left)
      }
    }
    this.flames.count = n
    this.smoke.count = s
    for (const m of [this.flames, this.smoke]) (m.instanceMatrix.needsUpdate = true), (m.geometry.attributes.own.needsUpdate = true)
  }
}
