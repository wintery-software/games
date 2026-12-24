// The weather over the world (weather.ts), as it is drawn: what falls (rain with its splashes, or snow), how high each
// column of the land stands to stop it (so it is dry under a roof), the snow that lies, and lightning. How dark the
// clouds make it, and the fog, are told to the stage (`now`), whose lights and picture they are.
//
// What falls is moved by the graphics card: each drop has its own numbers, and where it is follows from the time.

import * as T from 'three'

import { CHUNK, cornerOf, HEIGHT, isLand, LAND_FROM, LAND_TO, PART_STEP, type Grid } from './grid'
import { heightOf, isPlant, kindOf, treeOf } from './kinds'
import { FAIR, type Weather } from './weather'

const DROPS_MAX = 3600
/** How many fall over one square unit, at the hardest. */
const DROPS_EACH = 1.1
const FLAKES_EACH = 1.5
/** The ash that comes down where much has burnt: so much less of it. */
const ASH_EACH = 0.05
/** From how high over where it lands a drop is seen, and how fast each falls (units/s). */
const FROM_Y = 14
const RAIN_V = 21
const SNOW_V = 1.9
/** How fast the weather turns into another (1/s), and how long snow takes to cover the ground, and to melt (s). */
const TURN_K = 0.35
const WHITE_S = 30
/** How high the land stands is known for so much of it across, round the player: one place of the picture it is kept in is every so many units of the land's. A height is kept in quarters. */
const COVER = 256
const COVER_H = 63.75
/** How tall a young tree stands over its cell. */
const TREE_H = 2.4
const BOLT_SHOWN_S = 0.24
const BOLT_H = 24
const FLASH_K = 6

// Which pieces of PART_STEP there is land on: a row of them after another from north to south, a bit each, 31 to a number.
const LAND_WIDE = (LAND_TO[0] - LAND_FROM[0]) / PART_STEP
const LAND_WORDS = Math.ceil(LAND_WIDE / 31)
const LAND_BITS = Array.from({ length: ((LAND_TO[1] - LAND_FROM[1]) / PART_STEP) * LAND_WORDS }, (_, n) => {
  const [row, word] = [Math.floor(n / LAND_WORDS), n % LAND_WORDS]
  return Array.from({ length: Math.min(31, LAND_WIDE - word * 31) }, (_, i) => i).reduce((bits, i) => (isLand(LAND_FROM[0] + (word * 31 + i) * PART_STEP, LAND_FROM[1] + row * PART_STEP) ? bits | (1 << i) : bits), 0)
})

const SEEDS = /* glsl */ `
const int LAND[${LAND_BITS.length}] = int[${LAND_BITS.length}](${LAND_BITS.join()});
attribute vec4 seed; attribute float part;
uniform float time, unit; uniform vec2 at, size, wind, origin, across, away; uniform sampler2D cover;
varying float seen;
float hash(vec2 p){ p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); }
/** Where drop \`n\` of this seed lands: a place of the world's own, in the part of it that is seen (while the camera turns, they turn with it). */
vec3 landing(float n){
  vec2 s = vec2(hash(seed.xy + n * .137), hash(seed.yx + n * .311)) * size;
  vec2 p = mod(s - at, size) - size * .5 + at;
  vec2 q = origin + across * p.x + away * p.y;
  // (Over the land alone.)
  ivec2 on = ivec2(floor((q - vec2(${LAND_FROM.map((v) => v.toFixed(1)).join()})) / ${PART_STEP.toFixed(1)}));
  bool isOn = on.x >= 0 && on.y >= 0 && on.x < ${LAND_WIDE} && on.y < ${LAND_BITS.length / LAND_WORDS};
  seen = isOn && (LAND[on.y * ${LAND_WORDS} + on.x / 31] >> (on.x % 31) & 1) == 1 ? 1. : 0.;
  return vec3(q.x, texture2D(cover, q / ${COVER.toFixed(1)}).r * ${COVER_H}, q.y);
}
`
const RAIN = /* glsl */ `${SEEDS}
void main(){
  float t = time * ${(RAIN_V / FROM_Y).toFixed(4)} * .8 * (.9 + .2 * seed.z) + seed.w * 7.;
  float n = floor(t), f = fract(t) / .8;
  vec3 land = landing(n);
  vec3 way = vec3(wind.x, -${RAIN_V.toFixed(1)}, wind.y) / ${RAIN_V.toFixed(1)};
  vec3 p = land;
  if (part < 1.5) {
    // The streak: its foot, and its tail behind it.
    float up = max(0., 1. - f) * ${FROM_Y.toFixed(1)};
    p -= way * (up + part * (.45 + .35 * seed.x));
    seen *= step(f, 1.) * smoothstep(0., .35, f) * (1. - .65 * part);
  } else {
    // What springs up where it lands.
    float s = (f - 1.) * 4.;
    float a = seed.x * 6.283 + part * 2.4;
    p += vec3(cos(a) * .22 * s, .05 + .55 * s * (1. - s), sin(a) * .22 * s);
    seen *= step(1., f) * (1. - s * .6);
    gl_PointSize = max(1., floor(unit / 20. + .5));
  }
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
}`
const SNOW = /* glsl */ `${SEEDS}
void main(){
  float t = time * ${(SNOW_V / FROM_Y).toFixed(4)} * .9 * (.75 + .5 * seed.z) + seed.w * 7.;
  float n = floor(t), f = fract(t) / .9;
  vec3 land = landing(n);
  float up = max(0., 1. - f) * ${FROM_Y.toFixed(1)};
  vec3 p = land + vec3(-wind.x, ${SNOW_V.toFixed(1)}, -wind.y) / ${SNOW_V.toFixed(1)} * vec3(up * .35, up, up * .35);
  float sway = min(1., up);
  p.x += sin(time * (.8 + seed.x) + seed.y * 6.283) * .3 * sway;
  p.z += cos(time * (.7 + seed.y) + seed.x * 6.283) * .3 * sway;
  p.y += .04;
  // (Come down, it lies a moment, and is gone into the rest.)
  seen *= smoothstep(0., .12, f) * (1. - smoothstep(1.04, 1.11, f));
  gl_PointSize = max(1., floor(unit / 13. * (.55 + seed.x * .7) + .5));
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
}`
const PLAIN = 'uniform vec4 color;varying float seen;void main(){if(seen<.02)discard;gl_FragColor=vec4(color.rgb,color.a*seen);}'

/** Snow on what faces up with nothing over it, in the material's own colour: `white` of the ground is covered. */
export const SNOW_PARS = 'uniform float white; uniform sampler2D cover; varying vec3 vPlace;'
export const SNOW_LIES = /* glsl */ `
if (white > 0.) {
  vec3 n = normalize((vec4(vNormal, 0.) * viewMatrix).xyz);
  float up = n.y;
  // (A little inside the face: its own column, not the next.)
  float top = texture2D(cover, (vPlace.xz - n.xz * .02) / ${COVER.toFixed(1)}).g * ${COVER_H};
  // In small squares, as the tiles are drawn.
  vec2 q = floor(vPlace.xz * 16. + .01);
  float r = fract(sin(dot(q, vec2(12.9898, 78.233))) * 43758.5453);
  vec2 w = vPlace.xz * .9;
  float patches = .5 + .25 * sin(w.x * 1.7 + sin(w.y * 1.3) * 1.5) + .25 * sin(w.y * 1.9 + sin(w.x * 1.1) * 1.7);
  float r2 = fract(sin(floor((vPlace.x + vPlace.z) * 16.) * 78.233) * 43758.5453);
  bool isTop = up > .45 && vPlace.y > top - .3;
  bool isRim = up <= .45 && vPlace.y > top - .07 - .13 * r2 && vPlace.y < top + .01 && white > .5;
  if ((isTop && patches * .75 + r * .25 < white * 1.05) || isRim) diffuseColor.rgb = vec3(.80, .86, .92) * (.94 + .1 * r);
}`

const toward = (a: number, b: number, k: number) => a + (b - a) * k

export class Sky {
  readonly group = new T.Group()
  /** What of it is out in the open: there is none in a room. (Lightning's light is there all the same, out: with one light fewer every shader would be made again.) */
  private open = new T.Group()
  /** The weather as it is drawn now, on its way to what it is. */
  readonly now = { cloud: 0, rain: 0, snow: 0, fog: 0, storm: 0, wind: new T.Vector2() }
  /** How much of the ground snow covers; and, by column, how high the land stands: with its trees, and without. */
  readonly white = { value: 0 }
  readonly cover: { value: T.DataTexture }
  /** Lightning's light over everything. */
  private flash = new T.DirectionalLight('#cfdcff', 0)
  private bolt = new T.Mesh(new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute(9, 3)), new T.MeshBasicMaterial({ color: new T.Color(3, 3.4, 4), side: T.DoubleSide, depthWrite: false }))
  private boltS = 0
  private weather: Weather = FAIR
  private tops = new Uint8Array(COVER * COVER * 2)
  private shared: Record<string, T.IUniform>
  private rain: T.LineSegments<T.BufferGeometry, T.ShaderMaterial>
  private splashes: T.Points<T.BufferGeometry, T.ShaderMaterial>
  private snow: T.Points<T.BufferGeometry, T.ShaderMaterial>
  private ashes: T.Points<T.BufferGeometry, T.ShaderMaterial>
  /** How much ash is in the air (0 to 1). */
  ash = 0

  /** What the picture is of, and how far it has gone since the start: across, and away. */
  private look = new T.Vector3()
  private gone = new T.Vector2()

  /** `right`: the picture's right in the world, as it is now. */
  constructor(private right: T.Vector3) {
    this.cover = { value: new T.DataTexture(this.tops, COVER, COVER, T.RGFormat) }
    this.cover.value.wrapS = this.cover.value.wrapT = T.RepeatWrapping
    this.shared = { time: { value: 0 }, unit: { value: 22 }, at: { value: new T.Vector2() }, size: { value: new T.Vector2(1, 1) }, wind: { value: this.now.wind }, origin: { value: new T.Vector2() }, across: { value: new T.Vector2() }, away: { value: new T.Vector2() }, cover: this.cover }
    const material = (vertexShader: string) => new T.ShaderMaterial({ vertexShader, fragmentShader: PLAIN, uniforms: { ...this.shared, color: { value: new T.Vector4() } }, transparent: true, depthWrite: false })
    this.rain = new T.LineSegments(drops([0, 1]), material(RAIN))
    this.splashes = new T.Points(drops([2, 3]), this.rain.material)
    this.snow = new T.Points(drops([0]), material(SNOW))
    this.ashes = new T.Points(this.snow.geometry.clone(), material(SNOW))
    for (const o of [this.rain, this.splashes, this.snow, this.ashes]) (o.frustumCulled = false), (o.renderOrder = 5), (o.visible = false)
    this.bolt.visible = false
    this.bolt.frustumCulled = false
    this.flash.position.set(-10, 40, 6)
    this.open.add(this.rain, this.splashes, this.snow, this.ashes, this.bolt)
    this.group.add(this.open, this.flash, this.flash.target)
  }
  /** Under a roof, in a room, none of it is seen. */
  hide(isHidden: boolean) {
    this.open.visible = !isHidden
  }

  /** The weather from now on; at once, for a page just come. */
  set(weather: Weather, isNow: boolean) {
    this.weather = weather
    if (!isNow) return
    this.turn(1)
    this.white.value = weather.white
  }
  private turn(k: number) {
    const [w, n] = [this.weather, this.now]
    n.cloud = toward(n.cloud, w.cloud, k)
    n.rain = toward(n.rain, w.kind === 'rain' || w.kind === 'storm' ? w.fall : 0, k)
    n.snow = toward(n.snow, w.kind === 'snow' ? w.fall : 0, k)
    n.fog = toward(n.fog, Math.max(w.fog, w.fall * 0.14), k)
    n.storm = toward(n.storm, w.kind === 'storm' ? 1 : 0, k)
    n.wind.lerp(new T.Vector2(...w.wind), k)
  }

  // ── The land under it ──

  /** A square of it come near. */
  square(grid: Grid, c: number) {
    const [x0, z0] = cornerOf(c)
    for (let x = x0; x < x0 + CHUNK; x++) for (let z = z0; z < z0 + CHUNK; z++) this.column(grid, x, z)
  }
  /** How high the land stands in a column, without its trees (of a square that has come near). */
  topAt(x: number, z: number) {
    return this.tops[((z & (COVER - 1)) * COVER + (x & (COVER - 1))) * 2 + 1] / 4
  }
  column(grid: Grid, x: number, z: number) {
    let [top, tree] = [0, 0]
    for (let y = HEIGHT - 1; y >= 0 && !top; y--) {
      const cell = grid.get(x, y, z)
      const h = heightOf(cell)
      if (!h) continue
      if (isPlant(kindOf(cell))) tree ||= y + (treeOf(cell).h || TREE_H)
      else top = y + h
    }
    this.tops.set([Math.min(COVER_H, Math.max(top, tree)) * 4, Math.min(COVER_H, top) * 4], ((z & (COVER - 1)) * COVER + (x & (COVER - 1))) * 2)
    this.cover.value.needsUpdate = true
  }

  // ── A frame ──

  /** `half`: half the picture's width and height (units); `unit`: small pixels to a unit. */
  move(dt: number, look: T.Vector3, half: { w: number; h: number }, unit: number, day: number) {
    this.turn(1 - Math.exp(-dt * TURN_K))
    const to = this.weather.white
    this.white.value = this.white.value < to ? Math.min(to, this.white.value + dt / WHITE_S) : Math.max(to, this.white.value - dt / WHITE_S)
    // The part of the ground that is seen, and as much more as what falls to it is seen over: across, and away
    // (farther this way than that: what is over the ground nearer than the picture is in it).
    const size = this.shared.size.value as T.Vector2
    size.set(half.w * 2 + 4, half.h * 4 + 28)
    const [x, z] = [look.x - this.look.x, look.z - this.look.z]
    this.look.copy(look)
    const across = (this.shared.across.value as T.Vector2).set(this.right.x, this.right.z)
    const away = (this.shared.away.value as T.Vector2).set(this.right.z, -this.right.x)
    this.gone.x += x * across.x + z * across.y
    this.gone.y += x * away.x + z * away.y
    ;(this.shared.at.value as T.Vector2).set(this.gone.x, this.gone.y - 8)
    ;(this.shared.origin.value as T.Vector2).set(look.x, look.z).addScaledVector(across, -this.gone.x).addScaledVector(away, -this.gone.y)
    this.shared.time.value = (this.shared.time.value + dt) % 10_000
    this.shared.unit.value = unit
    const lit = 0.3 + 0.7 * day
    this.show(this.rain, this.now.rain, DROPS_EACH * size.x * size.y, 2)
    this.show(this.splashes, this.now.rain, DROPS_EACH * size.x * size.y, 2)
    this.show(this.snow, this.now.snow, FLAKES_EACH * size.x * size.y, 1)
    // (Rain washes it out of the air.)
    this.show(this.ashes, this.ash * (1 - Math.min(1, (this.now.rain + this.now.snow) * 3)), ASH_EACH * size.x * size.y, 1)
    ;(this.ashes.material.uniforms.color.value as T.Vector4).set(0.4 * lit, 0.39 * lit, 0.38 * lit, 0.85)
    ;(this.rain.material.uniforms.color.value as T.Vector4).set(0.55 * lit, 0.68 * lit, 0.8 * lit, 0.55)
    ;(this.snow.material.uniforms.color.value as T.Vector4).set(0.92 * lit, 0.96 * lit, lit, 0.95)
    this.flash.intensity = this.flash.intensity < 0.05 || !this.open.visible ? 0 : this.flash.intensity * Math.exp(-dt * FLASH_K)
    this.boltS = Math.max(0, this.boltS - dt)
    this.bolt.visible = this.boltS > 0
  }
  private show(o: T.LineSegments | T.Points, amount: number, most: number, each: number) {
    const n = Math.min(DROPS_MAX, Math.round(amount * most))
    o.visible = amount > 0.01 && n > 0
    o.geometry.setDrawRange(0, n * each)
  }

  /** Lightning down to (x, y, z). */
  strike(x: number, y: number, z: number) {
    const at: number[] = []
    const line = (from: T.Vector3, to: T.Vector3, n: number, wide: number, forks: number) => {
      let a = from.clone()
      for (let i = 1; i <= n; i++) {
        const b = from.clone().lerp(to, i / n)
        if (i < n) b.add(new T.Vector3((Math.random() - 0.5) * 1.6, (Math.random() - 0.5) * 0.6, (Math.random() - 0.5) * 1.6))
        const s = this.right.clone().multiplyScalar(wide * (1 - (0.5 * i) / n))
        const [p, q, r, t] = [a.clone().sub(s), a.clone().add(s), b.clone().add(s), b.clone().sub(s)]
        for (const v of [p, q, r, p, r, t]) at.push(v.x, v.y, v.z)
        if (forks && i > 2 && i < n - 1 && Math.random() < 0.35) line(b, b.clone().add(new T.Vector3((Math.random() - 0.5) * 7, -3 - Math.random() * 4, (Math.random() - 0.5) * 7)), 4, wide * 0.5, 0)
        a = b
      }
    }
    line(new T.Vector3(x + 3, y + BOLT_H, z - 2), new T.Vector3(x, y, z), 13, 0.12, 1)
    this.bolt.geometry.dispose()
    this.bolt.geometry = new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute(at, 3))
    this.boltS = BOLT_SHOWN_S
    this.flash.intensity = 5
  }

  end() {
    for (const o of [this.rain, this.splashes, this.snow, this.ashes, this.bolt]) o.geometry.dispose(), (o.material as T.Material).dispose()
    this.cover.value.dispose()
  }
}

/** The drops' own numbers, each drop's as many times as it has parts. */
function drops(parts: number[]) {
  const n = DROPS_MAX * parts.length
  const seed = new Float32Array(n * 4)
  const part = new Float32Array(n)
  for (let i = 0; i < DROPS_MAX; i++) {
    const s = [Math.random(), Math.random(), Math.random(), Math.random()]
    parts.forEach((p, k) => (seed.set(s, (i * parts.length + k) * 4), (part[i * parts.length + k] = p)))
  }
  // (three.js asks every geometry for its points; the shader makes these.)
  return new T.BufferGeometry().setAttribute('position', new T.BufferAttribute(new Float32Array(n * 3), 3)).setAttribute('seed', new T.BufferAttribute(seed, 4)).setAttribute('part', new T.BufferAttribute(part, 1))
}
