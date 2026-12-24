// What still burns about the town (ruin.ts): flames, the embers off them, and the smoke that goes up with the wind, some
// of it so high and thick that it is seen from streets away. The flames and the billows of smoke are films, simulated and
// rendered beforehand (vfx/weat/fire.py), all in one picture (fire.webp); a frame of a flame tells how bright it is at each
// place. Which frame is shown, and where each ember and billow is, follow from the time alone, so there is nothing to
// keep; the nearest are drawn, in three draws. Their light is of the stage's own lamps, as bright as the frame shown is.

import * as T from 'three'

import film from './fire.webp?url'
import told from './fireFrames.json'
import type { Fire } from './ruin'

/** So many burn at once in the picture, and so many columns stand over it; less on a phone. */
const FIRES = [10, 6] as const
const COLUMNS = [4, 3] as const
/** The most flames one is drawn as: a great one has others about it. */
const FLAMES_EACH = 2
const HEAP_FLAMES = 3
const PUFFS_EACH = 6
const COLUMN_PUFFS = [26, 18] as const
const EMBERS_EACH = [16, 9] as const
/** How far one is seen (m): a fire, and a column, that leans in over the picture from outside it. Farther than that it is drawn simply: one flame, half the smoke, no embers. */
const FIRE_R = 60
const COLUMN_R = 95
/** And how far off its flames are heard (m). */
const HEARD_R = 11
const SIMPLE_R = [30, 22] as const
/** How high a column goes (m), and how long its smoke takes (s). */
const COLUMN_H = 26
const COLUMN_S = 17
const PUFF_S = 4.5
/** How far the wind takes smoke, for how it blows; and how far over the flames lean with it. */
const DRIFT = 0.55
const LEAN = 0.05
/** How much hides what is behind a puff, and what is left of that right before who is looked at. */
const OPACITY = 0.62
const OPACITY_HERE = 0.15
/** How high the films are simulated as (m), and what they come out of is wide: at a size of 1. */
const WINDOW_W = 1.45
const FOOT_R = { ground: 0.75, blaze: 1.45, window: 0.45 } as const
/** Where the flames of what burns in a car are seen to begin, over it: at its windows; and how far before it they are drawn. */
const CAR_UP = 0.2
const CAR_PULL = 1.7
/** How much more its light comes and goes than how bright the film is. */
const FLICKER = 2.6
/** How steeply one looks down: a film is as high as it is seen, what stands is so much higher. */
const STANDS = 1 / Math.cos(Math.PI / 6)

type Kind = keyof typeof told.kinds
const KINDS = Object.keys(told.kinds) as Kind[]
const [TILE_W, TILE_H] = told.tile
/** So many of a film's pictures side by side; how much of the whole picture one is, across and up; and where the films begin in it. */
const { across: ACROSS, frames: FRAMES } = told
const KIND_W = (ACROSS * TILE_W) / told.w

const PARS = `
uniform sampler2D film;
/** Of a film that begins at 'from' across, its picture 'n', so large ('one'), at 'at' in it (0 to 1, up). */
float picture(float from, float n, vec2 one, vec2 at) {
  return texture2D(film, vec2(from + (mod(n, ${ACROSS}.) + at.x) * one.x, 1. - (floor(n / ${ACROSS}.) + 1. - at.y) * one.y)).r;
}`
/** 'foot': where it burns, and how far it is moved towards who looks, so that nothing it burns on cuts it. 'way': its width along the ground, its height, and how far its top leans. 'own': its film and which picture of it, how strong it is, and what of the heat it is made of is left out. */
const FLAME_VERTEX = `
attribute vec4 foot, way, own; attribute vec2 lean;
uniform vec3 toCamera;
varying vec2 vAt; varying vec4 vOwn;
void main() {
  vAt = position.xy; vOwn = own;
  float up = position.y - ${told.kinds.ground.under.toFixed(3)};
  vec3 p = foot.xyz + vec3(way.x, 0., way.y) * (position.x - .5) + vec3(lean.x, 0., lean.y) * max(0., up) * max(0., up);
  p.y += way.z * (position.y - way.w);
  gl_Position = projectionMatrix * viewMatrix * vec4(p + toCamera * foot.w, 1.);
}`
/** From a deep red at its edges, where one sees through it, by orange to a pale yellow at its heart. */
const FLAME = `
varying vec2 vAt; varying vec4 vOwn;
${PARS}
void main() {
  const vec2 one = vec2(${(TILE_W / told.w).toFixed(8)}, ${(TILE_H / told.h).toFixed(8)});
  float n = floor(vOwn.y), from = vOwn.x * ${KIND_W.toFixed(8)};
  // (It sways, more the higher it is, the same at the film's end as at its beginning: what burns at its sides goes up too straight.)
  vec2 at = vAt;
  at.x = clamp(at.x + smoothstep(.12, .7, at.y) * .035 * sin(at.y * 13. - vOwn.y * ${((2 * Math.PI * 5) / FRAMES).toFixed(5)}), .01, .99);
  float s = mix(picture(from, n, one, at), picture(from, mod(n + 1., ${FRAMES}.), one, at), vOwn.y - n) * smoothstep(1., .9, at.y);
  s = (s - vOwn.w) / (1. - vOwn.w);
  if (s < .05) discard;
  vec3 c = mix(vec3(.38, .03, .003), vec3(1., .16, .012), smoothstep(.08, .38, s));
  c = mix(c, vec3(1.7, .47, .035), smoothstep(.38, .7, s));
  c = mix(c, vec3(2.1, .9, .11), smoothstep(.7, .92, s));
  c = mix(c, vec3(2.4, 1.5, .42), smoothstep(.92, 1., s));
  float a = smoothstep(.04, .5, s) * vOwn.z;
  gl_FragColor = vec4(c * a, a * .9);
}`
/** 'place': its middle, and how large it is. 'own': how far on in its life it is, how much of it there is, how much of the fire's light falls on it from below, and which way round it is. */
const SMOKE_VERTEX = `
attribute vec4 place, own;
uniform vec3 right, up, toCamera, look;
varying vec2 vAt; varying vec3 vOwn; varying float vNear;
void main() {
  vec2 q = position.xy * 2. - 1.;
  vAt = vec2(own.w < 0. ? 1. - position.x : position.x, position.y); vOwn = own.xyz;
  float turn = (abs(own.w) - 1.) * .9;
  q = mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * q * place.w;
  vec3 p = place.xyz + right * q.x + up * q.y;
  vNear = length(vec2(dot(p - look, right), dot(p - look, up)));
  gl_Position = projectionMatrix * viewMatrix * vec4(p + toCamera * place.w * .7, 1.);
}`
const SMOKE = `
uniform float lit;
varying vec2 vAt; varying vec3 vOwn; varying float vNear;
${PARS}
void main() {
  const vec2 one = vec2(${(told.puff.tile / told.w).toFixed(8)}, ${(told.puff.tile / told.h).toFixed(8)});
  const float from = ${(KIND_W * KINDS.length).toFixed(8)};
  float at = vOwn.x * ${(told.puff.frames - 1).toFixed(1)}, n = floor(at), k = at - n, next = min(n + 1., ${(told.puff.frames - 1).toFixed(1)});
  float a = mix(picture(from, n, one, vAt), picture(from, next, one, vAt), k) * vOwn.y * ${OPACITY};
  a *= mix(${OPACITY_HERE}, 1., smoothstep(4., 13., vNear));
  if (a < .02) discard;
  float light = mix(picture(from, n + ${told.puff.frames}., one, vAt), picture(from, next + ${told.puff.frames}., one, vAt), k);
  // (Black as it leaves the fire, paler as it thins.)
  vec3 c = mix(vec3(.007, .0065, .006), mix(vec3(.05, .048, .046), vec3(.17, .165, .16), vOwn.x), light) * lit;
  c += vec3(.55, .13, .02) * vOwn.z * (1. - light * .75);
  gl_FragColor = vec4(c, a);
}`
const EMBER_VERTEX = `
attribute vec4 place;
uniform float px;
varying float vHeat;
void main() {
  vHeat = place.w;
  gl_PointSize = px;
  gl_Position = place.w > 0. ? projectionMatrix * viewMatrix * vec4(place.xyz, 1.) : vec4(2., 2., 2., 1.);
}`
const EMBER = `varying float vHeat; void main() { gl_FragColor = vec4(mix(vec3(.7, .07, .008), vec3(2.6, 1.1, .2), vHeat), 1.); }`

type Shown = { of: Fire; far: number; phase: number; kind: Kind; /** How large its film is shown. */ scale: number; isSimple: boolean; /** How much of it is seen: less as the building it is on is seen through. */ left: number }
/** How the picture is looked at: its right and up in the world, the way to the camera, and what is in its middle; and small pixels to a unit. */
type View = { right: T.Vector3; up: T.Vector3; toCamera: T.Vector3; look: T.Vector3; unit: number }
const fract = (v: number) => v - Math.floor(v)
const kindOf = (f: Fire): Kind => (f.wall ? 'window' : f.isColumn ? 'blaze' : 'ground')
const scaleOf = (f: Fire) => (f.isColumn ? f.size * 0.62 : f.size * (f.wall ? 0.75 + 0.35 * f.flame : 0.62 + 0.48 * f.flame))
/** Which picture of its film is shown at `t` (s), between two. */
const frameAt = (t: number, own: number) => ((t * told.fps * (0.88 + own * 0.2) + own * FRAMES * 7) % FRAMES + FRAMES) % FRAMES

export class Fires {
  readonly group = new T.Group()
  /** The films are here. */
  readonly ready: Promise<unknown>
  readonly film: T.Texture
  private flames: T.Mesh<T.InstancedBufferGeometry>
  private smoke: T.Mesh<T.InstancedBufferGeometry>
  private embers: T.Points
  private near: Shown[] = []
  private time = 0
  private few: 0 | 1
  private uniforms

  constructor(isPhone: boolean) {
    const few = (this.few = isPhone ? 1 : 0)
    let done = () => {}
    this.ready = new Promise<void>((ok) => (done = ok))
    this.film = new T.TextureLoader().load(film, done, undefined, done)
    // (One number for each place, as it is.)
    Object.assign(this.film, { format: T.RedFormat, colorSpace: T.NoColorSpace, minFilter: T.LinearMipmapNearestFilter, magFilter: T.LinearFilter, generateMipmaps: true })
    this.uniforms = { film: { value: this.film }, lit: { value: 1 }, px: { value: 1 }, right: { value: new T.Vector3() }, up: { value: new T.Vector3() }, toCamera: { value: new T.Vector3() }, look: { value: new T.Vector3() } }
    const made = (n: number, sizes: Record<string, number>, vertexShader: string, fragmentShader: string, premultipliedAlpha: boolean, order: number) => {
      const g = new T.InstancedBufferGeometry()
      g.setAttribute('position', new T.Float32BufferAttribute([0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0], 3)).setIndex([0, 1, 2, 0, 2, 3])
      for (const [name, size] of Object.entries(sizes)) g.setAttribute(name, new T.InstancedBufferAttribute(new Float32Array(n * size), size).setUsage(T.DynamicDrawUsage))
      g.instanceCount = 0
      const m = new T.Mesh(g, new T.ShaderMaterial({ vertexShader, fragmentShader, uniforms: this.uniforms, transparent: true, depthWrite: false, premultipliedAlpha, side: T.DoubleSide }))
      m.frustumCulled = false
      m.renderOrder = order
      this.group.add(m)
      return m
    }
    this.smoke = made(FIRES[few] * PUFFS_EACH + COLUMNS[few] * COLUMN_PUFFS[few], { place: 4, own: 4 }, SMOKE_VERTEX, SMOKE, false, 3)
    this.flames = made(FIRES[few] * FLAMES_EACH + COLUMNS[few] * HEAP_FLAMES, { foot: 4, way: 4, own: 4, lean: 2 }, FLAME_VERTEX, FLAME, true, 4)
    const embers = (FIRES[few] + COLUMNS[few] * 2) * EMBERS_EACH[few]
    const g = new T.BufferGeometry()
    for (const [name, size] of [['position', 3], ['place', 4]] as const) g.setAttribute(name, new T.BufferAttribute(new Float32Array(embers * size), size).setUsage(T.DynamicDrawUsage))
    // (Its alpha is less where a flame is, for the finished picture to draw no line there round what is behind it: stage.ts.)
    Object.assign(this.flames.material as T.Material, { blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneMinusSrcAlphaFactor })
    this.embers = new T.Points(g, new T.ShaderMaterial({ vertexShader: EMBER_VERTEX, fragmentShader: EMBER, uniforms: this.uniforms, transparent: true, depthWrite: false }))
    this.embers.frustumCulled = false
    this.embers.renderOrder = 4
    this.group.add(this.embers)
  }
  end() {
    for (const m of [this.flames, this.smoke, this.embers]) m.geometry.dispose(), (m.material as T.Material).dispose()
    this.film.dispose()
  }

  /** Those about what is looked at, of all there are. */
  choose(fires: Iterable<Fire>, columns: readonly Fire[], look: T.Vector3) {
    const nearest = (all: Iterable<Fire>, r: number, most: number) =>
      [...all].map((f) => ({ of: f, far: Math.hypot(f.x - look.x, f.z - look.z) })).filter((f) => f.far < r).sort((a, b) => a.far - b.far).slice(0, most)
        .map(({ of, far }): Shown => ({ of, far, phase: fract(of.x * 0.37 + of.z * 0.71 + of.y * 0.13), kind: kindOf(of), scale: scaleOf(of), isSimple: far > SIMPLE_R[this.few] * (of.isColumn ? 1.6 : 1), left: 0 }))
    this.near = [...nearest(fires, FIRE_R, FIRES[this.few]), ...nearest(columns, COLUMN_R, COLUMNS[this.few])]
  }
  /** Where their light comes from, and how bright it is: as much as what of the film is seen just then. */
  *lights() {
    for (const { of: f, phase, kind, scale, left } of this.near) {
      if (f.flame <= 0.2 || left < 0.01) continue
      const at = frameAt(this.time, phase)
      const all = told.kinds[kind].light
      const bright = T.MathUtils.lerp(all[Math.floor(at)], all[(Math.floor(at) + 1) % FRAMES], at % 1)
      const k = left * scale * (kind === 'blaze' ? 1.7 : 1) * Math.max(0.35, 1 + (bright - 1) * FLICKER)
      // (Before the wall it is on; and never still.)
      const [out, sway] = [f.wall ? 0.8 : 0, 0.12 * scale]
      yield { at: new T.Vector3(f.x + (f.wall?.nx ?? 0) * out + Math.sin(this.time * 9 + phase * 40) * sway, f.y + (0.55 + 0.5 * bright) * scale, f.z + (f.wall?.nz ?? 0) * out + Math.sin(this.time * 7.3 + phase * 9) * sway), k }
    }
  }

  /** The one heard best at a place, where it is and how well, to 1; null: none in earshot. (A great one is no louder than one can be.) */
  nearTo(p: { x: number; y: number; z: number }) {
    let best: { k: number; at: { x: number; y: number; z: number } } | null = null
    for (const { of: f } of this.near) {
      const k = Math.min(1, f.flame * f.size) * (1 - Math.hypot(f.x - p.x, f.y - p.y, f.z - p.z) / HEARD_R)
      if (k > (best?.k ?? 0)) best = { k, at: f }
    }
    return best
  }

  /** `day`: from 0, night, to 1; `leftAt`: how much of what is at a place is seen (veil.ts). */
  move(dt: number, wind: T.Vector2, day: number, view: View, leftAt: (x: number, y: number, z: number) => number) {
    // (Over an hour of it is an hour of it.)
    this.time = (this.time + dt) % 3600
    const { right, toCamera } = view
    for (const k of ['right', 'up', 'toCamera', 'look'] as const) this.uniforms[k].value.copy(view[k])
    this.uniforms.lit.value = 0.16 + 0.84 * day
    this.uniforms.px.value = Math.max(1, Math.round(view.unit / 22))
    const glow = 1 - 0.75 * day
    const { foot, way, own, lean } = this.flames.geometry.attributes
    const puff = this.smoke.geometry.attributes
    const ember = this.embers.geometry.attributes.place
    let [n, s, e] = [0, 0, 0]
    for (const it of this.near) {
      const { of: f, phase, kind, scale, isSimple } = it
      it.left = leftAt(f.x, f.y, f.z)
      if (it.left < 0.01) continue
      const { wide, under } = told.kinds[kind]
      const isFlaming = f.flame > 0.2
      const many = !isFlaming ? 0 : isSimple ? 1 : kind === 'blaze' ? HEAP_FLAMES : kind === 'ground' && scale > 0.7 ? FLAMES_EACH : 1
      for (let i = 0; i < many; i++) {
        const mine = fract(i * 0.618 + phase)
        const k = scale * (i === 0 ? 1 : i === 1 ? 0.52 + mine * 0.26 : 0.3 + mine * 0.18)
        // (Beside the great one the small ones, where they are seen: to its left and its right, and a little before it.)
        const [aside, before] = i ? [(i % 2 ? 1 : -1) * FOOT_R[kind] * scale * (0.55 + mine * 0.35), FOOT_R[kind] * scale * (0.2 + mine * 0.4)] : [0, 0]
        const w = wide * (f.wall ? (f.wall.w * 0.94) / WINDOW_W : k)
        const h = ((wide * TILE_H) / TILE_W) * k * STANDS
        // Across the picture; on a wall, along it, its foot on the sill.
        let [ax, az] = [right.x, right.z]
        let [x, z] = [f.x + right.x * aside + toCamera.x * before, f.z + right.z * aside + toCamera.z * before]
        // (Out of a car, over all of it: its roof would cut the flames straight across.)
        let pull = f.isInCar ? CAR_PULL : (FOOT_R[kind] * k) / Math.cos(Math.PI / 6) + 0.05
        if (f.wall) {
          const { nx, nz } = f.wall
          const along = nz * right.x - nx * right.z
          ;[ax, az] = [nz * Math.sign(along || 1), -nx * Math.sign(along || 1)]
          ;[x, z] = [f.x + nx * 0.12, f.z + nz * 0.12]
          pull = 0.15
        }
        const flip = mine > 0.5 ? -1 : 1
        foot.setXYZW(n, x, f.y + (f.isInCar ? CAR_UP : 0), z, pull)
        way.setXYZW(n, ax * w * flip, az * w * flip, h, under)
        own.setXYZW(n, KINDS.indexOf(kind), frameAt(this.time, i ? mine : phase), it.left, f.wall ? 0 : (1 - f.flame) * 0.12)
        const over = f.wall ? 0.35 : 1
        lean.setXY(n++, wind.x * LEAN * h * over, wind.y * LEAN * h * over)
      }

      const top = f.y + scale * (kind === 'blaze' ? 2.6 : isFlaming ? 1.35 : 0.4)
      const [puffs, high, life] = f.isColumn ? [COLUMN_PUFFS[this.few], COLUMN_H * (0.75 + f.size * 0.2), COLUMN_S] : [isSimple ? PUFFS_EACH / 2 : PUFFS_EACH, 5 + f.size * 4, PUFF_S]
      const [ox, oz] = f.wall ? [f.wall.nx * 0.5, f.wall.nz * 0.5] : [0, 0]
      for (let i = 0; i < puffs; i++) {
        const mine = fract(i * 0.618 + phase * 3)
        const k = fract(this.time / life + i / puffs)
        const sway = Math.sin(this.time * 0.5 + mine * 30 + k * 5) * 0.25
        // (It widens as it rises, and is thin at its end.)
        const w = f.size * (f.isColumn ? 1.3 + k * 3.5 : 0.62 + k * 1.7) * (0.8 + mine * 0.45)
        const drift = k ** 1.35 * high * DRIFT * 0.18
        puff.place.setXYZW(s, f.x + ox + wind.x * drift + (mine - 0.5 + sway) * w * 0.5, top + k * high, f.z + oz + wind.y * drift + (fract(mine * 5.3) - 0.5 - sway) * w * 0.5, w)
        puff.own.setXYZW(s++, 0.06 + 0.94 * k, Math.min(1, k * 7) * Math.min(1, (1 - k) * 1.5) * it.left, isFlaming ? glow * Math.max(0, 1 - (k * high) / (2.6 * scale + 1)) ** 2 : 0, (mine > 0.5 ? -1 : 1) * (1 + (fract(mine * 9.7) - 0.5)))
      }

      if (!isFlaming || isSimple) continue
      const sparks = EMBERS_EACH[this.few] * (f.isColumn ? 2 : 1)
      for (let i = 0; i < sparks; i++) {
        const a = fract(i * 0.618 + phase)
        const b = fract(i * 0.755 + phase * 5)
        const lives = this.time / (1.5 + b * 1.7) + a * 9
        // (Each time from another place, another way.)
        const c = fract(Math.sin(Math.floor(lives) * 12.99 + i * 78.2 + phase * 37) * 43758.5)
        const k = fract(lives)
        const r = (f.wall ? f.wall.w * 0.4 : FOOT_R[kind] * scale) * (0.2 + c * 0.7) * (1 + k * 0.6)
        const turn = c * 44 + Math.sin(k * 7 + a * 20) * 0.7
        const rise = (1.2 + 2.6 * b + (f.isColumn ? 3 : 0)) * scale * k * (1.5 - 0.5 * k)
        const [dx, dz] = f.wall ? [-f.wall.nz * Math.cos(turn) * r + f.wall.nx * (0.25 + k * 0.7), f.wall.nx * Math.cos(turn) * r + f.wall.nz * (0.25 + k * 0.7)] : [Math.cos(turn) * r, Math.sin(turn) * r]
        // (Not all the time, and going out: some flash as they turn.)
        const isSeen = c < 0.62 && Math.sin(this.time * (13 + 9 * a) + i) > -0.6
        ember.setXYZW(e++, f.x + dx + wind.x * k * k * 0.5, f.y + 0.5 * scale + rise, f.z + dz + wind.y * k * k * 0.5, isSeen ? (1 - k) * it.left : 0)
      }
    }
    this.flames.geometry.instanceCount = n
    this.smoke.geometry.instanceCount = s
    this.embers.geometry.setDrawRange(0, e)
    for (const [m, all] of [[this.flames, [foot, way, own, lean]], [this.smoke, [puff.place, puff.own]], [this.embers, [ember]]] as const) {
      m.visible = m === this.flames ? n > 0 : m === this.smoke ? s > 0 : e > 0
      for (const a of all) a.needsUpdate = true
    }
  }
}
