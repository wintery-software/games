// The skill cards' effects on the gan deng yan table (vfx.ts), and a bomb's: one of each kind, sized by its strength and
// in its colour, the same for every card that names it. They are things in the scene: ice is crystals the lamp shines on,
// smoke and the whirlwind's dust are lit by it, a chain is metal; fire, lightning and a sigil's lines give off light of
// their own, and one lamp goes with them, where they are, that lights the table and has it cast shadows. Nothing is
// painted: no glow, no shadow.
//
// The shapes are a few instanced meshes, filled anew for each picture by whatever effects are on (Pool), so a picture
// costs the same few drawings however much goes on in it. With none on, they are hidden, and the lamp too.

import * as THREE from 'three'

import { FELT } from '../squareTable'
import { STAR_MS, WAVE_SPEED, type Look } from './acts'
import { Book, Film } from './film'
import { Flipbook } from './flipbook'
import { smooth } from './flight'
import type { VfxKind } from './vfx'
import { Whirl } from './whirl'

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z)
const UP = V(0, 1, 0)
const AHEAD = V(0, 0, 1)
/** Of a paradox's picture, the part its star is in, at its middle. */
const STAR_PART = 0.34
const { lerp, clamp } = THREE.MathUtils

/** A number from 0 to 1, the same for the same `n`. */
function chance(n: number) {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453
  return x - Math.floor(x)
}

/** Once its steps are done, an effect dies away over this long (ms), over what comes next. */
const FADE_MS = 480

/** Whom an effect reaches: where (on the baize), when (ms from the act's start), whose, and half the room their things take there (mm). */
export type Reach = { p: THREE.Vector3; at: number; seat: number; half: [x: number, z: number] }

/** Where an effect plays: all on the baize. */
export type Stage = {
  look: Look
  source: THREE.Vector3
  ends: Reach[]
  /** The middle of the baize as it is seen, and the ring a clock's face folds in to there (mm). */
  centre: THREE.Vector3
  ring: number
  deck: THREE.Vector3
  /** The play to be beaten, if any. */
  play: THREE.Vector3 | null
  /** Which way play goes round, from above. */
  spin: 1 | -1
  /** A paradox's: where its book is, facing the lens, how wide its picture is (mm), and which way right and up are on the screen; and the star of each step. */
  stand?: { p: THREE.Vector3; q: THREE.Quaternion; span: number; right: THREE.Vector3; up: THREE.Vector3 }
  stars?: Star[]
}

/** A star a paradox ends as: when it lands (ms from the act's start), where (that may move), and its colour. */
export type Star = { at: number; to: () => THREE.Vector3; colour: string }

/** A card an effect carries, now. */
export type Carried = { p: THREE.Vector3; q: THREE.Quaternion; t: number; burn: number }

// The shapes.

const m4 = new THREE.Matrix4()
const q0 = new THREE.Quaternion()
const s0 = V()
const c0 = new THREE.Color()

/** Many of one shape: filled for each picture, from none. */
class Pool {
  mesh: THREE.InstancedMesh
  private soft: THREE.InstancedBufferAttribute | null = null
  n = 0

  constructor(
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    readonly most: number,
    o: { solid?: boolean; soft?: boolean; order?: number } = {},
  ) {
    if (o.soft) {
      this.soft = new THREE.InstancedBufferAttribute(new Float32Array(most * 2), 2)
      geo.setAttribute('puff', this.soft)
    }
    this.mesh = new THREE.InstancedMesh(geo, mat, most)
    this.mesh.setColorAt(0, c0.set('#ffffff'))
    this.mesh.frustumCulled = false
    this.mesh.castShadow = this.mesh.receiveShadow = !!o.solid
    this.mesh.renderOrder = o.order ?? 0
    this.mesh.count = 0
  }

  clear() {
    this.n = 0
  }

  /** One more of it. `soft`: how much of it there is (0 to 1), and its own number. */
  put(p: THREE.Vector3, q: THREE.Quaternion, sx: number, sy: number, sz: number, colour: THREE.Color, soft = 1, seed = 0) {
    if (this.n >= this.most || sx <= 0 || sy <= 0 || sz <= 0) return
    this.mesh.setMatrixAt(this.n, m4.compose(p, q, s0.set(sx, sy, sz)))
    this.mesh.setColorAt(this.n, colour)
    this.soft?.setXY(this.n, soft, seed)
    this.n++
  }

  done() {
    const { mesh } = this
    mesh.count = this.n
    mesh.visible = this.n > 0
    if (!this.n) return
    mesh.instanceMatrix.needsUpdate = true
    mesh.instanceColor!.needsUpdate = true
    if (this.soft) this.soft.needsUpdate = true
  }
}

const NOISE = /* glsl */ `
  float fxHash( vec3 p ) { p = fract( p * 0.3183099 + 0.1 ); p *= 17.0; return fract( p.x * p.y * p.z * ( p.x + p.y + p.z ) ); }
  float fxNoise( vec3 x ) {
    vec3 i = floor( x ), f = fract( x );
    f = f * f * ( 3.0 - 2.0 * f );
    return mix( mix( mix( fxHash( i ), fxHash( i + vec3( 1, 0, 0 ) ), f.x ), mix( fxHash( i + vec3( 0, 1, 0 ) ), fxHash( i + vec3( 1, 1, 0 ) ), f.x ), f.y ),
      mix( mix( fxHash( i + vec3( 0, 0, 1 ) ), fxHash( i + vec3( 1, 0, 1 ) ), f.x ), mix( fxHash( i + vec3( 0, 1, 1 ) ), fxHash( i + vec3( 1, 1, 1 ) ), f.x ), f.y ), f.z );
  }`

/**
 * A ball of something with no edge, smoke or flame: as much of it in the way as the eye looks through (most at its
 * middle), eaten into by turbulence that goes up through it, and none of it under the baize.
 */
function gaseous<M extends THREE.Material>(mat: M, time: { value: number }, isHot: boolean) {
  mat.transparent = true
  mat.depthWrite = false
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.fxTime = time
    shader.vertexShader = shader.vertexShader
      .replace('void main() {', 'attribute vec2 puff;\nvarying vec2 vPuff;\nvarying vec3 vBall, vFacing, vTo;\nvarying float vOver;\nvoid main() {')
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
        vPuff = puff;
        vBall = position;
        vFacing = normalMatrix * ( mat3( instanceMatrix ) * normal );
        vTo = - mvPosition.xyz;
        vOver = ( instanceMatrix * vec4( position, 1.0 ) ).y;`,
      )
    shader.fragmentShader = shader.fragmentShader.replace('void main() {', `uniform float fxTime;\nvarying vec2 vPuff;\nvarying vec3 vBall, vFacing, vTo;\nvarying float vOver;\n${NOISE}\nvoid main() {`).replace(
      '#include <color_fragment>',
      `#include <color_fragment>
      float through = abs( dot( normalize( vFacing ), normalize( vTo ) ) );
      vec3 at = vBall * 1.9 + vec3( vPuff.y * 19.0, vPuff.y * 7.0 - fxTime * ${isHot ? '2.6' : '0.7'}, vPuff.y * 31.0 );
      float eaten = fxNoise( at ) * 0.65 + fxNoise( at * 2.3 ) * 0.35;
      float much = smoothstep( 0.0, 1.0, through * 1.5 - 0.35 - eaten * ${isHot ? '0.95' : '0.7'} );
      diffuseColor.a *= much * vPuff.x * smoothstep( 0.0, 16.0, vOver );
      ${isHot ? 'diffuseColor.rgb *= 0.35 + 1.9 * much * much;' : ''}
      if ( diffuseColor.a < 0.004 ) discard;`,
    )
  }
  mat.customProgramCacheKey = () => `gaseous-${isHot}`
  return mat
}

/** An ice crystal, its foot at 0 and its tip at 1: six flat sides. */
function crystal() {
  const g = new THREE.LatheGeometry([new THREE.Vector2(0.82, -0.1), new THREE.Vector2(1, 0.35), new THREE.Vector2(0.72, 0.72), new THREE.Vector2(0, 1)], 6).toNonIndexed()
  g.computeVertexNormals()
  return g
}

function rock() {
  const g = new THREE.IcosahedronGeometry(1, 2)
  const p = g.getAttribute('position')
  const v = V()
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i)
    // (By where the corner is, so the faces that share it stay together.)
    v.multiplyScalar(0.78 + 0.34 * chance(Math.round(v.x * 50) * 3 + Math.round(v.y * 50) * 7 + Math.round(v.z * 50) * 13))
    p.setXYZ(i, v.x, v.y, v.z)
  }
  g.computeVertexNormals()
  return g
}

/** A colour's light: its brightest part `k` times white (a colour too dark to give off any, a cold grey's). */
function light(colour: string, k: number, white = 0.1) {
  const c = new THREE.Color(colour)
  if (Math.max(c.r, c.g, c.b) < 0.06) c.set('#64748b')
  c.multiplyScalar(1 / Math.max(c.r, c.g, c.b))
  return c.lerp(WHITE, white).multiplyScalar(k)
}
const WHITE = new THREE.Color(1, 1, 1)
/** A flame's hottest, as a colour of light. */
const FLAME_HEART = new THREE.Color(1, 0.42, 0.08)

type Mote = { pool: 'spark' | 'smoke' | 'flame'; p: THREE.Vector3; v: THREE.Vector3; t0: number; life: number; size: number; grow: number; drag: number; rise: number; colour: THREE.Color; much: number; seed: number }

type Effect = Stage & { t0: number; seed: number; hit: number; due: number; lines: THREE.Color; ink: THREE.Color; glow: THREE.Color }

type Shock = { t0: number; at: THREE.Vector3; k: number; isBomb: boolean; isLanded: boolean }

/** A bomb's shock wave in the baize: this high and this wide (mm); and how long the table trembles after it (ms). */
const WAVE_HIGH = 11
const WAVE_WIDE = 46
export const TREMBLE_MS = 1700

export class Effects {
  /** What is solid, and what is not (smoke, flame, light: in no depth, so the occlusion finds nothing there). */
  private solid = new THREE.Group()
  private air = new THREE.Group()
  private lamp = new THREE.PointLight('#ffffff', 0, 0, 2)
  private time = { value: 0 }
  private spark: Pool
  private rod: Pool
  private smoke: Pool
  private flame: Pool
  private ice: Pool
  private link: Pool
  private stone: Pool
  private limb: Pool
  private pane: Pool
  /** Those simulated beforehand. */
  private books: Partial<Record<VfxKind, Flipbook>>
  /** The sand and dust a minion drives out from under it as it lands (one at a time: the last). */
  private dust: Film
  /** A paradox's book, and the one that holds them all. */
  private book: Book
  private bookOfAll: Book
  /** One more on its way. */
  private isLanding = false
  private landing: { at: THREE.Vector3; t0: number; size: number } | null = null
  private wave: THREE.Mesh
  private motes: Mote[] = []
  private effects: Effect[] = []
  private shocks: Shock[] = []
  /** The seats frozen over (a turn to miss): since when, and thawing since when. */
  private frozen = new Map<number, { at: Reach; t0: number; thaw: number | null; colour: string }>()
  /** The order of play turned round: a whirl round the turn's clock, and one for the clock it was round before, dying away there. */
  private whirls = [new Whirl(), new Whirl()]
  private last = 0
  private isWarm = false
  /** Something that stays has changed, to be drawn again once. */
  private isStale = false
  /** How bright the lamp is wanted, where, and in what colour, by what is on in this picture. */
  private want = { k: 0, p: V(), c: new THREE.Color() }

  constructor(
    private scene: THREE.Scene,
    baize: THREE.Material,
    gl: THREE.WebGLRenderer,
    private camera: THREE.Camera,
  ) {
    const basic = () => new THREE.MeshBasicMaterial({ color: '#ffffff' })
    const ball = () => new THREE.IcosahedronGeometry(1, 3)
    this.spark = new Pool(new THREE.OctahedronGeometry(1), basic(), 420)
    this.rod = new Pool(new THREE.CylinderGeometry(1, 1, 1, 6), basic(), 900)
    this.smoke = new Pool(ball(), gaseous(new THREE.MeshLambertMaterial(), this.time, false), 110, { soft: true, order: 20 })
    this.flame = new Pool(ball(), gaseous(new THREE.MeshBasicMaterial(), this.time, true), 130, { soft: true, order: 21 })
    this.ice = new Pool(crystal(), new THREE.MeshPhysicalMaterial({ roughness: 0.12, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.08, envMapIntensity: 2.4, transparent: true, opacity: 0.86, specularIntensity: 1 }), 190, { solid: true })
    this.link = new Pool(new THREE.TorusGeometry(1, 0.27, 7, 14), new THREE.MeshStandardMaterial({ metalness: 0.85, roughness: 0.34, envMapIntensity: 2.5 }), 110, { solid: true })
    this.stone = new Pool(rock(), new THREE.MeshStandardMaterial({ roughness: 0.95, emissive: '#ff4a12', emissiveIntensity: 0.35 }), 60, { solid: true })
    this.limb = new Pool(new THREE.CapsuleGeometry(1, 1, 5, 10).translate(0, 0.5, 0), new THREE.MeshPhysicalMaterial({ roughness: 0.6, sheen: 1, sheenRoughness: 0.4, sheenColor: '#8b5cf6' }), 40, { solid: true })
    this.pane = new Pool(new THREE.CylinderGeometry(1, 1, 1, 6).rotateX(Math.PI / 2), new THREE.MeshPhysicalMaterial({ roughness: 0.06, clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 3, transparent: true, opacity: 0.34, depthWrite: false, side: THREE.DoubleSide }), 6, { order: 10 })
    this.books = { tornado: new Flipbook('tornado', gl) }
    this.dust = new Film('dust', gl)
    this.book = new Book('paradox', gl)
    this.bookOfAll = new Book('paradox-all', gl)
    this.wave = new THREE.Mesh(waveGeometry(), baize)
    this.wave.receiveShadow = true
    this.wave.frustumCulled = false
    this.wave.visible = false
    this.solid.add(this.ice.mesh, this.link.mesh, this.stone.mesh, this.limb.mesh, this.wave)
    this.air.add(this.spark.mesh, this.rod.mesh, this.smoke.mesh, this.flame.mesh, this.pane.mesh, ...this.whirls.map((w) => w.mesh), ...Object.values(this.books).map((b) => b.group), this.dust.mesh, this.book.mesh, this.bookOfAll.mesh)
    for (const p of this.pools) p.mesh.visible = false
    this.lamp.castShadow = true
    this.lamp.shadow.mapSize.set(512, 512)
    this.lamp.shadow.camera.near = 8
    this.lamp.shadow.camera.far = 1600
    this.lamp.shadow.bias = -0.002
    this.lamp.shadow.normalBias = 1
    this.lamp.shadow.radius = 3
    this.lamp.visible = false
    scene.add(this.solid, this.air, this.lamp)
    // What gives the occlusion nothing to find is left out of its own drawing of the scene (post.ts).
    scene.onBeforeRender = () => {
      this.air.visible = this.scene.overrideMaterial === null
    }
    scene.onAfterRender = () => {
      this.air.visible = true
    }
  }

  private get pools() {
    return [this.spark, this.rod, this.smoke, this.flame, this.ice, this.link, this.stone, this.limb, this.pane]
  }

  /** The layers the lamp's shadows are of, besides the scene's own (see room.ts, SHADOW_LAYER). */
  shadowsOf(layer: number) {
    this.lamp.shadow.camera.layers.enable(0)
    this.lamp.shadow.camera.layers.enable(layer)
  }

  /** Every shader made that an effect needs, and every other thing's with the lamp on: by `compile`, with all of it in the scene. */
  warm(compile: () => void) {
    if (this.isWarm) return
    this.isWarm = true
    const shown = [...this.pools.map((p) => p.mesh), ...Object.values(this.books).flatMap((b) => b.group.children), this.dust.mesh, this.book.mesh, this.bookOfAll.mesh, this.wave, ...this.whirls.map((w) => w.mesh)]
    const was = shown.map((m) => m.visible)
    for (const m of shown) m.visible = true
    this.lamp.visible = true
    for (const b of Object.values(this.books)) b.fetch(this.steep)
    this.dust.fetch(this.steep)
    this.book.fetch()
    this.bookOfAll.fetch()
    compile()
    shown.forEach((m, i) => (m.visible = was[i]))
    this.lamp.visible = false
  }

  /** How steeply the camera looks down (rad). */
  private get steep() {
    return Math.asin(-s1.set(0, 0, -1).applyQuaternion(this.camera.quaternion).y)
  }

  // What happens.

  start(stage: Stage, t0: number) {
    const { colour, kind } = stage.look.vfx
    // (Its pictures are there by the time it rises: the card is shown first.)
    void this.books[kind]?.load(this.steep)
    const book = kind === 'paradox' ? this.bookOf(stage.look) : null
    book?.load()
    for (const b of [this.book, this.bookOfAll]) if (b !== book && !this.effects.some((e) => e.look.vfx.kind === 'paradox' && this.bookOf(e.look) === b)) b.unload()
    // (One book's at a time on the GPU: those no longer played are let go.)
    for (const [k, b] of Object.entries(this.books)) if (k !== kind && !this.effects.some((e) => e.look.vfx.kind === k)) b.unload()
    this.effects.push({ ...stage, t0, seed: chance(t0), hit: 0, due: 0, lines: light(colour, 5), ink: light(colour, 1), glow: light(colour, 9, 0.35) })
  }

  /** A shock wave from `at`: a bomb's as its cards land, or a blast's (`k`: how strong, a bomb 1). */
  shock(at: THREE.Vector3, t0: number, k: number, isBomb: boolean) {
    this.shocks.push({ at: at.clone(), t0, k, isBomb, isLanded: false })
  }

  /** A minion is on its way: what it drives out from under it made ready. */
  ready() {
    this.isLanding = true
    this.dust.load(this.steep)
  }

  /** A minion lands at `at` at `t0`, the dearer the harder (`hard`: 1 as it was filmed). */
  land(at: THREE.Vector3, t0: number, hard: number) {
    this.ready()
    this.isLanding = false
    this.landing = { at: at.clone(), t0, size: hard }
  }

  /** The seats with a turn still to miss: the rest thaw. `now` 0: at once. */
  settle(now: number, isMissing: (seat: number) => boolean) {
    this.isStale = true
    for (const [seat, f] of this.frozen) {
      if (!now) this.frozen.delete(seat)
      else if (!isMissing(seat)) f.thaw ??= now
    }
  }

  /** The order of play turned round: a whirl at `at` (mm: its middle, its turn, how far out), in the colour of the card that did it; null: none. */
  reverse(now: number, at: { p: THREE.Vector3; q: THREE.Quaternion; r: number; colour: string } | null) {
    let [on, off] = this.whirls
    if (at && on.isOn && !on.isBy(at.p, at.r)) [on, off] = this.whirls = [off, on]
    off.set(false, now)
    if (at) on.place(at)
    on.set(!!at, now)
    this.isStale = true
  }

  clear() {
    this.effects = []
    this.landing = null
    this.isLanding = false
    this.dust.unload()
    this.book.unload()
    this.bookOfAll.unload()
    this.shocks = []
    this.motes = []
    this.frozen.clear()
    this.isStale = true
  }

  /** Where a shock wave has a thing at (x, z) now: thrown up (mm), tilted and turned (rad); `i`, how high in its pile. Null: nowhere but its place. */
  joltAt(now: number, x: number, z: number, i: number, seed: number): { y: number; rx: number; ry: number; rz: number } | null {
    let out: { y: number; rx: number; ry: number; rz: number } | null = null
    for (const s of this.shocks) {
      const t = now - s.t0 - Math.hypot(x - s.at.x, z - s.at.z) / WAVE_SPEED
      if (t <= 0 || t > TREMBLE_MS) continue
      // The nearer the middle of the table, the harder.
      const near = Math.exp(-Math.hypot(x, z) / 300)
      const hard = s.k * (5 + 34 * near)
      const phase = (t / 160) * Math.PI
      const left = Math.exp(-t / 150)
      const rest = (1 - t / TREMBLE_MS) ** 2 * s.k * (0.35 + near)
      out ??= { y: 0, rx: 0, ry: 0, rz: 0 }
      const tilt = hard * 0.0052 * left
      const rx = tilt * Math.sin(phase * 1.18 + seed * 6) * (seed > 0.5 ? 1 : -1) + rest * 0.004 * Math.sin(t * 0.137 + seed * 9)
      const rz = tilt * Math.sin(phase * 0.93 + seed * 11) + rest * 0.004 * Math.sin(t * 0.151 + seed * 5)
      out.rx += rx
      out.rz += rz
      out.ry += hard * 0.004 * left * Math.sin(phase * 0.8 + seed * 4)
      // (Its corners never through the baize.)
      out.y += hard * (1 + i * 0.012) * left * Math.abs(Math.sin(phase)) + rest * 0.9 * (1 + Math.sin(t * 0.145 + seed * 8)) + (Math.abs(rx) * 49 + Math.abs(rz) * 35)
    }
    return out
  }

  /** How far the lens is shaken now (mm). */
  shudder(now: number): THREE.Vector3 | null {
    const out = V()
    let on = false
    for (const s of this.shocks) {
      const t = now - s.t0
      if (t <= 0 || t > TREMBLE_MS) continue
      on = true
      const k = s.k * (7 * Math.exp(-t / 160) + 1.1 * (1 - t / TREMBLE_MS) ** 2)
      out.x += k * 0.6 * Math.sin(t * 0.083)
      out.y += k * Math.sin(t * 0.101 + 1)
    }
    return on ? out : null
  }

  // Each picture.

  /** Everything as it is at `now`, the cards the effects carry where they are. Whether anything is still going on. */
  step(now: number, carried: Carried[]): boolean {
    const dt = clamp(now - this.last, 0, 50)
    this.last = now
    const isWhirling = this.whirls.map((w) => w.step(now)).some(Boolean)
    const isOn = isWhirling || this.effects.length > 0 || this.landing !== null || this.shocks.length > 0 || this.motes.length > 0 || [...this.frozen.values()].some((f) => f.thaw !== null || now - f.t0 < 700)
    if (!isOn && !this.lamp.visible && !this.isStale) return false
    this.isStale = false
    this.time.value = (now % 600000) / 1000
    for (const p of this.pools) p.clear()
    for (const b of Object.values(this.books)) b.hide()
    this.book.hide()
    this.bookOfAll.hide()
    this.want.k = 0

    for (const e of this.effects) this.play(e, now - e.t0, dt, now, carried)
    this.effects = this.effects.filter((e) => now - e.t0 < e.look.end + FADE_MS)
    for (const s of this.shocks) this.playShock(s, now, dt)
    this.shocks = this.shocks.filter((s) => now - s.t0 < TREMBLE_MS + 600)
    this.drawLanding(now)
    this.drawFrozen(now)
    this.drawMotes(now, dt)
    for (const p of this.pools) p.done()

    // (On while anything is, dark or not: put out between two flashes, every shader would be changed for the one without it and back.)
    const lit = this.effects.length > 0 || this.shocks.some((s) => now - s.t0 < 700)
    this.lamp.visible = lit
    this.lamp.intensity = this.want.k
    if (this.want.k > 0) {
      this.lamp.position.copy(this.want.p)
      this.lamp.color.copy(this.want.c)
    }
    return isOn || lit
  }

  /** The lamp at `p`, `k` times as bright as the room's own light is `at` mm from it. The brightest wish of the picture is the one it has. */
  private lit(p: THREE.Vector3, k: number, colour: THREE.Color, at = 170) {
    const i = k * at * at
    if (i <= this.want.k) return
    this.want.k = i
    this.want.p.copy(p)
    this.want.c.copy(colour)
  }

  private mote(pool: Mote['pool'], now: number, p: THREE.Vector3, v: THREE.Vector3, o: { life: number; size: number; colour: THREE.Color; grow?: number; drag?: number; rise?: number; much?: number }) {
    if (this.motes.length > 520) return
    this.motes.push({ pool, p: p.clone(), v, t0: now, grow: 1.6, drag: 1.6, rise: 0, much: 1, seed: Math.random(), ...o })
  }

  private drawMotes(now: number, dt: number) {
    const s = dt / 1000
    this.motes = this.motes.filter((m) => now - m.t0 < m.life)
    for (const m of this.motes) {
      const t = (now - m.t0) / m.life
      m.v.multiplyScalar(Math.exp(-m.drag * s))
      m.v.y += m.rise * s
      m.p.addScaledVector(m.v, s)
      if (m.p.y < 1.5) {
        m.p.y = 1.5
        m.v.y = Math.abs(m.v.y) * 0.3
      }
      const size = m.size * (1 + (m.grow - 1) * t)
      if (m.pool === 'spark') {
        // Drawn out along its way, as fast things are.
        const fast = m.v.length()
        const k = size * (1 - t * t)
        if (fast > 1) q0.setFromUnitVectors(UP, s0.copy(m.v).multiplyScalar(1 / fast))
        else q0.identity()
        this.spark.put(m.p, q0, k, k * (1 + fast * 0.006), k, c0.copy(m.colour).multiplyScalar(1 - t * 0.7))
      } else {
        q0.setFromAxisAngle(UP, m.seed * 6 + t)
        const much = m.much * smooth(t / 0.18) * (1 - smooth((t - 0.35) / 0.65))
        if (m.pool === 'smoke') this.smoke.put(m.p, q0, size, size * 0.8, size, m.colour, much, m.seed)
        else this.flame.put(m.p, q0, size, size * 1.45, size, c0.copy(m.colour).lerp(EMBER, smooth(t * 1.1)).multiplyScalar(1 - 0.75 * t), much, m.seed)
      }
    }
  }

  /** How many of something that comes `rate` times a second come in this picture. */
  private some(rate: number, dt: number) {
    const n = (rate * dt) / 1000
    return Math.floor(n) + (Math.random() < n % 1 ? 1 : 0)
  }

  // Lines of light.

  private line(a: THREE.Vector3, b: THREE.Vector3, r: number, colour: THREE.Color) {
    const d = s1.copy(b).sub(a)
    const l = d.length()
    // (Thinner as its light dies, to nothing: in no light at all it would be a black line.)
    r *= Math.min(1, Math.max(colour.r, colour.g, colour.b))
    if (l < 0.01 || r < 0.02) return
    q0.setFromUnitVectors(UP, d.multiplyScalar(1 / l))
    this.rod.put(p1.copy(a).add(b).multiplyScalar(0.5), q0, r, l + r, r, colour)
  }

  /** A circle flat over the baize, or an arc of one. */
  private circle(c: THREE.Vector3, rx: number, rz: number, width: number, colour: THREE.Color, n = 48, from = 0, share = 1) {
    const at = (i: number, out: THREE.Vector3) => {
      const a = from + (i / n) * 2 * Math.PI * share
      return out.set(c.x + Math.cos(a) * rx, c.y, c.z + Math.sin(a) * rz)
    }
    for (let i = 0; i < n; i++) this.line(at(i, a1), at(i + 1, a2), width, colour)
  }

  /** A jagged bolt from a to b, another every `seed`, with its branches. */
  private bolt(a: THREE.Vector3, b: THREE.Vector3, seed: number, width: number, colour: THREE.Color, jag = 0.1, branches = 3) {
    const n = 13
    const way = b.clone().sub(a)
    const l = way.length()
    const s = V(-way.z, 0, way.x).normalize()
    const points = Array.from({ length: n + 1 }, (_, i) => {
      const t = i / n
      const off = Math.sin(Math.PI * t) ** 0.5 * l * jag
      return a
        .clone()
        .addScaledVector(way, t)
        .addScaledVector(s, (chance(seed + i * 1.7) - 0.5) * 2 * off)
        .add(V(0, Math.sin(Math.PI * t) * Math.min(70, l * 0.22) + (chance(seed + i * 2.9) - 0.3) * off * 0.6, 0))
    })
    for (let i = 0; i < n; i++) this.line(points[i], points[i + 1], width * (0.7 + 0.5 * chance(seed + i)), colour)
    for (let k = 0; k < branches; k++) {
      let p = points[2 + Math.floor(chance(seed + k * 5.1) * (n - 4))]
      const turn = (chance(seed + k * 3.3) - 0.5) * 2.2
      const d = way.clone().normalize().applyAxisAngle(UP, turn)
      for (let i = 0; i < 4; i++) {
        const next = p.clone().addScaledVector(d, l * 0.045).addScaledVector(s, (chance(seed + k * 9 + i) - 0.5) * l * 0.05)
        next.y = Math.max(2, next.y - 5)
        this.line(p, next, width * 0.45, colour)
        p = next
      }
    }
  }

  /** A rune: a few strokes of its own, `size` mm, flat over the baize at p, turned `turn`. */
  private rune(p: THREE.Vector3, size: number, turn: number, id: number, width: number, colour: THREE.Color) {
    // On a grid of three by three: strokes from point to point.
    let from = Math.floor(chance(id) * 9)
    for (let k = 0; k < 3; k++) {
      const to = (from + 1 + Math.floor(chance(id * 3 + k) * 7)) % 9
      const put = (n: number, out: THREE.Vector3) =>
        out
          .set(((n % 3) - 1) * size * 0.4, 0, (Math.floor(n / 3) - 1) * size * 0.5)
          .applyAxisAngle(UP, turn)
          .add(p)
      this.line(put(from, a1), put(to, a2), width, colour)
      from = to
    }
  }

  // The kinds.

  private kinds: Record<VfxKind, (e: Effect, s: number, env: number, rise: number, dt: number, now: number, carried: Carried[]) => void> = {
    tornado: (...a) => this.tornado(...a),
    frost: (...a) => this.frost(...a),
    fire: (...a) => this.fire(...a),
    lightning: (...a) => this.lightning(...a),
    shadow: (...a) => this.shadow(...a),
    light: (...a) => this.light(...a),
    curse: (...a) => this.curse(...a),
    time: (...a) => this.wheel(...a),
    paradox: (e, s) => this.paradox(e, s),
  }

  private play(e: Effect, s: number, dt: number, now: number, carried: Carried[]) {
    const { look } = e
    if (s < look.from) return
    const rise = smooth((s - look.from) / Math.max(200, look.first - look.from + 120))
    const env = rise * (1 - smooth((s - look.end) / FADE_MS))
    this.kinds[look.vfx.kind](e, s, env, rise, dt, now, carried)
  }

  /** Each of the effect's strikes as it lands, once. */
  private landed(e: Effect, s: number, lead = 0) {
    const out: Reach[] = []
    while (e.hit < e.ends.length && s >= e.ends[e.hit].at - lead) out.push(e.ends[e.hit++])
    return out
  }

  /** How much of the picture is a paradox's book, floating before the table (0 to 1). */
  get isBefore() {
    let most = 0
    for (const { look, t0 } of this.effects) {
      const t = this.last - t0 - look.from
      if (look.vfx.kind === 'paradox') most = Math.max(most, smooth(t / 200) * (1 - smooth((t - STAR_MS.born) / 400)))
    }
    return most
  }

  private bookOf(look: Look) {
    return look.verb === 'allRules' ? this.bookOfAll : this.book
  }

  /**
   * A paradox's book over the table; then the star it has become, or, of several rules, the stars that one parts into,
   * each flying to its own place on the screen (Star), there as its step comes.
   */
  private paradox(e: Effect, s: number) {
    const { stand, stars = [] } = e
    if (!stand) return
    const book = this.bookOf(e.look)
    const isOfAll = book === this.bookOfAll
    const t = s - e.look.from
    const own = this.glowOf(e.look.vfx.colour)
    const white = WHITE
    if (!book.at(t, c1.copy(own).multiplyScalar(0.5))) return
    const { q, span } = stand
    const { born } = STAR_MS
    if (t < born || !stars.length) {
      // Out of the card as that goes: grown to its size.
      const grown = 1 - Math.exp(-t / 75) * (1 + t / 75) * 0.45
      const there = smooth(t / 130) * (1 - smooth((s - e.look.end) / FADE_MS))
      // (The star it becomes is in the card's colour.)
      const asStar = smooth((t - born + 320) / 320)
      // (Its own light in the book, the marks on its pages, less than a star's: its light is the colour's, not white.)
      book.put(stand.p, q, span * grown, 1, there, there * lerp(0.4, 1, asStar), isOfAll ? white : own, isOfAll ? 0 : asStar * 0.6)
      this.lit(p1.copy(stand.p), (0.35 + 2.4 * smooth((t - born + 420) / 300)) * there, isOfAll ? white : e.ink, 190)
      book.done()
      return
    }
    const n = stars.length
    const step = 4.5
    const trail = 26
    for (let k = 0; k < n; k++) {
      const star = stars[k]
      const colour = this.glowOf(star.colour)
      const land = star.at - e.look.from
      const leave = land - STAR_MS.flight
      const to = star.to()
      /** Where the star is `at` ms in, how large and how far round. */
      const way = (at: number, out: THREE.Vector3) => this.starAt(e, k, n, at, leave, to, out)
      const apart = n > 1 ? smooth((t - born) / (STAR_MS.part * 0.8)) : 1
      const tint = c1.copy(isOfAll ? white : colour).lerp(colour, apart)
      // (Into the pill: gone in a moment, the pill alight from it.)
      const left = 1 - smooth((t - land) / 110)
      if (left <= 0) continue
      const { size, turn } = way(t, p2)
      // The way it has just come, as the eye keeps it: the fainter the older, and none where it has stood still.
      const was = p3.copy(p2)
      for (let j = 1; j <= trail; j++) {
        const past = t - j * step
        if (past < born) break
        const { size: s1, turn: r1 } = way(past, a1)
        const moved = Math.min(1, a1.distanceTo(was) / (span * 0.009))
        was.copy(a1)
        const faint = left * 0.34 * (1 - j / (trail + 1)) ** 1.6 * moved
        if (faint > 0.004) book.put(a1, this.turned(q, r1), span * s1 * (1 - j * 0.022), STAR_PART, 0, faint, tint, 0)
      }
      book.put(p2, this.turned(q, turn), span * size * (0.6 + 0.4 * left), lerp(1, STAR_PART, smooth((t - born) / 260)), left, left * lerp(1 / n, 1, apart), tint, 0.6 * (isOfAll ? apart : 1))
      this.lit(p2, (2.75 * left) / (1 + (2 * Math.max(0, t - leave)) / STAR_MS.flight), colour, 190)
    }
    book.done()
  }

  /** The stars go round one another as they part, then each leaves as fast as it was going round, along an arc, the faster the nearer its place. */
  private starAt(e: Effect, k: number, n: number, t: number, leave: number, to: THREE.Vector3, out: THREE.Vector3) {
    const { p, span, right, up } = e.stand!
    const { born, part, flight } = STAR_MS
    const round = (at: number, put: THREE.Vector3) => {
      const s = Math.max(0, at - born)
      const r = n > 1 ? span * 0.15 * smooth(s / (part * 1.15)) : 0
      const a = Math.PI / 2 + (k / n) * 2 * Math.PI - e.spin * 0.0042 * (s - 130 * (1 - Math.exp(-s / 130)))
      return put.copy(p).addScaledVector(right, Math.cos(a) * r).addScaledVector(up, Math.sin(a) * r)
    }
    const u = clamp((t - leave) / flight, 0, 1)
    // (Each of several a smaller one.)
    const whole = n > 1 ? lerp(1, 0.72, smooth((t - born) / part)) : 1
    if (u <= 0) {
      round(t, out)
      return { size: whole, turn: 0 }
    }
    const from = round(leave, b0)
    round(leave + 1, b1).sub(from)
    // Slow at first, and there at its fastest.
    const g = 0.5 * u + 0.5 * u * u * u
    const far = b2.copy(to).sub(from).length()
    const side = n > 1 ? (k % 2 ? 1 : -1) : e.spin
    b1.multiplyScalar(flight / 1.5).add(from)
    b3.copy(to).addScaledVector(up, -far * 0.42).addScaledVector(right, side * far * 0.34)
    const v = 1 - g
    out
      .set(0, 0, 0)
      .addScaledVector(from, v * v * v)
      .addScaledVector(b1, 3 * v * v * g)
      .addScaledVector(b3, 3 * v * g * g)
      .addScaledVector(to, g * g * g)
    return { size: whole * lerp(1, 0.42, smooth(u)), turn: side * -5 * u * u }
  }

  private turned(q: THREE.Quaternion, turn: number) {
    return q0.setFromAxisAngle(AHEAD, turn).premultiply(q)
  }

  /** A colour as a light: as deep as it is, its brightest part 1. */
  private glowOf(colour: string) {
    const c = new THREE.Color(colour)
    const most = Math.max(c.r, c.g, c.b)
    // (A pale one deeper: in light it would be white.)
    return c.setRGB((c.r / most) ** 1.8, (c.g / most) ** 1.8, (c.b / most) ** 1.8)
  }

  private tornado(e: Effect, s: number, env: number, _rise: number, _dt: number, _now: number, _carried: Carried[] = []) {
    const { from, end } = e.look
    // Dust off the table, in the card's light.
    const dust = c1.copy(e.ink).lerp(WHITE, 0.28).multiplyScalar(1.2)
    this.books.tornado!.show(s - from, end - from, end - from + FADE_MS, e.centre, e.spin, dust, this.camera)
    this.lit(p1.copy(e.centre).setY(150), 1.5 * env, e.ink)
  }

  private frost(e: Effect, s: number, env: number, rise: number, _dt: number, now: number, _carried: Carried[] = []) {
    const cold = light(e.look.vfx.colour, 1, 0.5)
    const grown = (born: number) => smooth((s - born) / 190) * (1 - smooth((s - Math.max(born + 420, e.look.end - 260)) / 420))
    // A burst round where it comes from.
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * 6.28 + chance(i) * 0.2
      const r = 34 + 46 * chance(i * 3)
      this.crystal(p1.set(e.source.x + Math.cos(a) * r, 0, e.source.z + Math.sin(a) * r), 16 + 34 * chance(i * 5), a, 0.55, i, grown(e.look.from + r * 1.6), cold)
    }
    for (const end of e.ends) {
      // It runs along the baize to them.
      const way = end.p.clone().sub(e.source).setY(0)
      const l = way.length()
      const side = V(-way.z, 0, way.x).normalize()
      const from = e.look.from + 110
      const gets = Math.max(120, end.at - from)
      const n = Math.min(74, Math.round(l / 7))
      for (let i = 0; i < n; i++) {
        const t = i / n
        const off = (chance(i * 3.1) - 0.5) * 58
        p1.copy(e.source).addScaledVector(way, t).addScaledVector(side, off)
        this.crystal(p1, (14 + 36 * chance(i * 1.9)) * (1 - Math.abs(off) / 60), Math.atan2(side.z, side.x) + (off < 0 ? Math.PI : 0) + chance(i) - 0.5, 0.5, i + 60, grown(from + t * gets), cold)
      }
      const head = smooth((s - from) / gets)
      if (head > 0 && head < 1) {
        p1.copy(e.source).addScaledVector(way, head).setY(20)
        if (Math.random() < 0.8) this.mote('smoke', now, p1, V((Math.random() - 0.5) * 80, 30, (Math.random() - 0.5) * 80), { life: 700, size: 26, colour: WHITE, much: 0.35, rise: 10 })
        if (Math.random() < 0.9) this.mote('spark', now, p1, V((Math.random() - 0.5) * 240, 90 + Math.random() * 120, (Math.random() - 0.5) * 240), { life: 480, size: 2.2, colour: e.lines, rise: -420 })
      }
      this.lit(a1.copy(p1).setY(70), 0.9 * env, e.ink, 120)
    }
    for (const end of this.landed(e, s)) {
      // Their place frozen over, till the turn they miss has gone by (settle).
      if (e.look.verb === 'skip') this.frozen.set(end.seat, { at: end, t0: now, thaw: null, colour: e.look.vfx.colour })
      for (let i = 0; i < 10; i++) this.mote('smoke', now, end.p.clone().setY(14), V((Math.random() - 0.5) * 320, 20 + Math.random() * 40, (Math.random() - 0.5) * 320), { life: 900, size: 30, colour: WHITE, much: 0.34, drag: 2.4 })
    }
    if (!e.ends.length) this.lit(a1.copy(e.source).setY(80), 0.9 * env * rise, e.ink, 120)
  }

  /** A crystal standing on the baize at p, leaning out along `turn`, `k` grown. */
  private crystal(p: THREE.Vector3, tall: number, turn: number, lean: number, i: number, k: number, colour: THREE.Color) {
    if (k <= 0.01) return
    q0.setFromUnitVectors(UP, s1.set(Math.cos(turn) * lean * (0.5 + chance(i)), 1, Math.sin(turn) * lean * (0.5 + chance(i * 2))).normalize())
    const w = (3.4 + tall * 0.13) * (0.4 + 0.6 * k)
    this.ice.put(p, q0, w, tall * k, w, c0.copy(colour).multiplyScalar(0.75 + 0.35 * chance(i * 4)))
  }

  private drawLanding(now: number) {
    const l = this.landing
    if (!l) return
    const ms = now - l.t0
    // (Its way of flying is its place's: two side by side are not the same.)
    this.dust.show(ms, l.at, l.size, chance(l.at.x + l.at.z) > 0.5, this.camera, this.steep)
    if (ms < this.dust.ms) return
    this.landing = null
    if (this.isLanding) this.dust.rewind()
    else this.dust.unload()
  }

  private drawFrozen(now: number) {
    for (const [seat, f] of this.frozen) {
      const thawed = f.thaw === null ? 0 : smooth((now - f.thaw) / 650)
      if (thawed >= 1) {
        this.frozen.delete(seat)
        continue
      }
      const cold = light(f.colour, 1, 0.5)
      const [hx, hz] = f.at.half
      for (let i = 0; i < 54; i++) {
        // Round the edge of their place, leaning in over it.
        const a = (i / 54) * 6.28
        const k = 1 / Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a)))
        const out = 1 + 0.12 * (chance(i * 7) - 0.3)
        p1.set(clamp(f.at.p.x + Math.cos(a) * k * hx * out, 6 - FELT, FELT - 6), 0, clamp(f.at.p.z + Math.sin(a) * k * hz * out, 6 - FELT, FELT - 6))
        const born = smooth((now - f.t0 - chance(i * 3) * 260) / 260)
        this.crystal(p1, 12 + 30 * chance(i * 5), a + Math.PI, 0.6, i, born * (1 - thawed), cold)
      }
    }
  }

  private fire(e: Effect, s: number, env: number, rise: number, dt: number, now: number, carried: Carried[]) {
    const { look } = e
    // (A flame's body in the card's colour, its heart nearer to yellow: never white, which a red one would turn pink.)
    const hot = light(look.vfx.colour, 1, 0).lerp(FLAME_HEART, 0.4).multiplyScalar(3.4)
    const flick = 0.8 + 0.2 * Math.sin(s * 0.041) + 0.15 * Math.sin(s * 0.093)
    if (look.doing === 'strike' && look.verb === 'destroy') {
      // A rock out of the dark for each, trailing fire, down on it as the step comes.
      let low: THREE.Vector3 | null = null
      e.ends.forEach((end, i) => {
        const t = (s - (end.at - 460)) / 460
        if (t <= 0 || t >= 1) return
        const from = V(end.p.x * 0.5 + 170, 900, end.p.z * 0.5 - 420)
        // (Falling: the faster the farther.)
        const p = from.lerp(end.p, t * t * 0.55 + t * 0.45)
        q0.setFromAxisAngle(s1.set(1, 0.3, 0.2).normalize(), s * 0.011 + i)
        this.stone.put(p, q0, 21, 21, 21, STONE)
        for (let k = this.some(90, dt); k > 0; k--) this.mote('flame', now, p.clone().add(V((Math.random() - 0.5) * 16, 6, (Math.random() - 0.5) * 16)), V(20, 60, -30), { life: 300, size: 18, colour: hot, grow: 0.5, much: 0.9 })
        low = p
      })
      for (const end of this.landed(e, s)) {
        this.burst(end.p, now, hot, e.lines, 1)
        e.due = now
      }
      const flash = Math.max(0, 1 - (now - e.due) / 260)
      const at = low ?? e.ends[Math.min(e.hit, e.ends.length - 1)]?.p ?? e.source
      if (flash > 0 && e.hit) this.lit(a1.copy(e.ends[e.hit - 1].p).setY(60), 6 * flash, FIRE, 120)
      if (low) this.lit(at, 1.6, FIRE, 160)
      return
    }
    if (look.doing === 'strike' || (look.verb === 'damage' && !e.ends.length)) {
      // It counts down in flashes; then the blast, a wall of fire going out over the table.
      const until = look.first + 40
      if (s < until) {
        const beat = Math.sin(((s - look.from) / (until - look.from)) ** 1.6 * 9.4) ** 2
        this.circle(p2.copy(e.source).setY(4), 34 + 10 * beat, 34 + 10 * beat, 1.6 + beat, c1.copy(e.lines).multiplyScalar(0.25 + beat))
        this.lit(a1.copy(e.source).setY(50), 2.4 * beat, FIRE, 90)
        return
      }
      if (!e.due) {
        e.due = now
        this.burst(e.source, now, hot, e.lines, 2.2)
        this.shock(e.source, now, 0.45, false)
      }
      for (const end of this.landed(e, s)) this.burst(end.p, now, hot, e.lines, 0.45)
      const r = (now - e.due) * 0.62
      const left = 1 - r / 620
      if (left > 0)
        for (let i = this.some(230, dt); i > 0; i--) {
          const a = Math.random() * 6.28
          p1.set(e.source.x + Math.cos(a) * r, 10, e.source.z + Math.sin(a) * r)
          if (Math.abs(p1.x) < FELT && Math.abs(p1.z) < FELT) this.mote('flame', now, p1, V(Math.cos(a) * 420, 70, Math.sin(a) * 420), { life: 320, size: 24 + 10 * left, colour: hot, much: left, drag: 3 })
        }
      this.lit(a1.copy(e.source).setY(90), 7 * Math.exp(-(now - e.due) / 170), FIRE, 170)
      return
    }
    // Flames where it comes from, and about every card it carries: a column of them round one that burns.
    const ring = look.doing === 'carry' && carried.some((c) => c.burn >= 0) ? 0 : 1
    for (let i = this.some(95 * env * ring, dt); i > 0; i--) {
      const a = Math.random() * 6.28
      const r = 34 + Math.random() * 24
      this.mote('flame', now, p1.set(e.source.x + Math.cos(a) * r, 5, e.source.z + Math.sin(a) * r * 1.1), V(0, 150 + Math.random() * 130, 0), { life: 560, size: 18 + Math.random() * 13, colour: hot, grow: 0.45, much: 0.95 })
    }
    if (Math.random() < env * 0.7) this.mote('spark', now, p1.copy(e.source).add(V((Math.random() - 0.5) * 90, 10, (Math.random() - 0.5) * 90)), V((Math.random() - 0.5) * 60, 160 + Math.random() * 160, (Math.random() - 0.5) * 60), { life: 900, size: 1.7, colour: e.lines, rise: 40, drag: 0.6 })
    let at = e.source
    let much = 1.5 * env * ring
    for (const c of carried) {
      const burning = c.burn >= 0
      const held = smooth(c.t / 0.15) * (1 - smooth((c.t - 0.7) / 0.3))
      for (let i = this.some((burning ? 120 : 105) * held, dt); i > 0; i--) {
        p1.copy(c.p).add(s1.set((Math.random() - 0.5) * (burning ? 70 : 44), burning ? -34 + Math.random() * 26 : -4, (Math.random() - 0.5) * (burning ? 80 : 60)))
        this.mote('flame', now, p1, V((Math.random() - 0.5) * 30, (burning ? 190 : 70) + Math.random() * 60, (Math.random() - 0.5) * 30), { life: burning ? 420 : 360, size: burning ? 21 : 18, colour: hot, grow: 0.4, much: 0.9 })
      }
      for (let i = this.some((burning ? 34 : 14) * held, dt); i > 0; i--) this.mote('spark', now, p1.copy(c.p), V((Math.random() - 0.5) * 120, 90 + Math.random() * 130, (Math.random() - 0.5) * 120), { life: 800, size: 1.6, colour: e.lines, rise: 10, drag: 1 })
      if (burning && Math.random() < 0.25 * held) this.mote('smoke', now, p1.copy(c.p).add(V(0, 60, 0)), V(0, 90, 0), { life: 900, size: 30, colour: ASH, much: 0.4 })
      if (held * 2 > much) {
        much = held * 2
        at = c.p
      }
    }
    this.lit(a1.copy(at).add(V(0, 46, 0)), much * flick * Math.max(rise, 0.4), FIRE, 130)
  }

  /** Something going off at p: fire, sparks, smoke. */
  private burst(p: THREE.Vector3, now: number, hot: THREE.Color, sparks: THREE.Color, k: number) {
    const n = Math.sqrt(k)
    for (let i = 0; i < 9 * n; i++) {
      const a = Math.random() * 6.28
      const f = (90 + Math.random() * 200) * n
      this.mote('flame', now, p.clone().setY(12), V(Math.cos(a) * f, 60 + Math.random() * 170 * n, Math.sin(a) * f), { life: 330 + Math.random() * 160, size: 22 * n, colour: hot, grow: 1.5, drag: 4 })
    }
    for (let i = 0; i < 22 * n; i++) {
      const a = Math.random() * 6.28
      const f = 160 + Math.random() * 420 * n
      this.mote('spark', now, p.clone().setY(10), V(Math.cos(a) * f, 120 + Math.random() * 330, Math.sin(a) * f), { life: 520 + Math.random() * 400, size: 2 + Math.random() * 1.4, colour: sparks, rise: -700, drag: 1.2 })
    }
    for (let i = 0; i < 5 * n; i++) this.mote('smoke', now, p.clone().setY(22), V((Math.random() - 0.5) * 220 * n, 50 + Math.random() * 70, (Math.random() - 0.5) * 220 * n), { life: 1000, size: 34 * n, colour: ASH, much: 0.55, grow: 2.1, drag: 2.4 })
  }

  private lightning(e: Effect, s: number, env: number, _rise: number, dt: number, now: number, carried: Carried[]) {
    const { look } = e
    // (A bolt is another one every few pictures.)
    const beat = Math.floor(now / 46)
    const flick = 0.55 + 0.45 * chance(beat * 3.7)
    const a = p2.copy(e.source).setY(26).clone()
    // Where it comes from: crackling, and gathering.
    for (let i = 0; i < 4; i++) {
      const turn = chance(beat + i * 7) * 6.28
      const l = 26 + 40 * chance(beat * 2 + i)
      if (chance(beat * 5 + i) < env) this.bolt(a, V(a.x + Math.cos(turn) * l, 6, a.z + Math.sin(turn) * l), beat + i * 31, 1, e.lines, 0.22, 0)
    }
    this.lit(a1.copy(a).setY(70), 0.8 * env * flick, e.ink, 120)
    if (look.doing === 'strike' || look.verb === 'damage') {
      // Runes in a ring going out from it; a bolt on each as it is struck.
      const out = (s - look.from) / (look.end - look.from)
      const r = 50 + 330 * smooth(out * 0.9)
      const ring = c1.copy(e.lines).multiplyScalar(env * (1 - 0.6 * out))
      this.circle(p2.copy(e.source).setY(6), r, r, 1.5, ring, 60)
      this.circle(p2, r * 0.84, r * 0.84, 0.8, ring, 60)
      for (let i = 0; i < 14; i++) {
        const turn = (i / 14) * 6.28 + s * 0.0011
        this.rune(p1.set(e.source.x + Math.cos(turn) * r * 0.92, 6, e.source.z + Math.sin(turn) * r * 0.92).clone(), 17, -turn, i + 3, 1, ring)
      }
      for (const end of e.ends) {
        const t = s - end.at
        if (t < -70 || t > 190) continue
        const left = t < 0 ? 0.5 : 1 - t / 190
        this.bolt(a, p1.copy(end.p).setY(6), beat + end.at, 2.4, c1.copy(e.glow).multiplyScalar(left), 0.09, 4)
        this.lit(a2.copy(end.p).setY(56), 5 * left * flick, e.ink, 110)
      }
      for (const end of this.landed(e, s)) this.sparks(end.p, now, e.lines, 20)
      return
    }
    // A bolt to whom it reaches, alive till what it brings has come.
    e.ends.forEach((end) => {
      const t = clamp((s - look.first + 120) / 110, 0, 1)
      if (t <= 0) return
      const b = a.clone().lerp(p1.copy(end.p).setY(12), t)
      const on = env * (s < look.end - 180 ? 1 : 1 - smooth((s - look.end + 180) / 180))
      if (on <= 0.02) return
      this.bolt(a, b, beat, 2.5 * on, c1.copy(e.glow).multiplyScalar(flick), 0.09, 4)
      if (chance(beat) > 0.4) this.bolt(a, b, beat + 77, 1.2 * on, e.lines, 0.14, 2)
      for (let i = this.some(60 * on * t, dt); i > 0; i--) this.sparks(b, now, e.lines, 1)
      this.lit(a2.copy(b).setY(70), 3.4 * on * flick * t, e.ink, 130)
    })
    for (const c of carried) {
      const held = smooth(c.t / 0.1) * (1 - smooth((c.t - 0.8) / 0.2))
      for (let i = 0; i < 3; i++) {
        if (chance(beat * 1.3 + i * 17 + c.p.x) > held) continue
        const corner = (n: number) => V((chance(beat + n) - 0.5) * 74, (chance(beat * 2 + n) - 0.5) * 22, (chance(beat * 3 + n) - 0.5) * 100).applyQuaternion(c.q).add(c.p)
        this.bolt(corner(i), corner(i + 40), beat + i * 13, 0.9, e.lines, 0.2, 0)
      }
    }
  }

  private sparks(p: THREE.Vector3, now: number, colour: THREE.Color, n: number, fast = 300) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.28
      const f = fast * (0.3 + Math.random())
      this.mote('spark', now, p1.copy(p).setY(Math.max(8, p.y)), V(Math.cos(a) * f, 80 + Math.random() * 220, Math.sin(a) * f), { life: 380 + Math.random() * 260, size: 1.8, colour, rise: -800, drag: 1.4 })
    }
  }

  private shadow(e: Effect, s: number, env: number, rise: number, dt: number, now: number, carried: Carried[]) {
    const { look } = e
    const murk = c1.set(look.vfx.colour).multiplyScalar(0.16).clone()
    ;(this.limb.mesh.material as THREE.MeshPhysicalMaterial).sheenColor.copy(e.ink).multiplyScalar(1.4)
    // Smoke off the baize where it comes from, and over the place it covers if it only hides it.
    const over = look.doing === 'mark' && e.ends[0] ? e.ends[0] : null
    const p = over?.p ?? e.source
    const [hx, hz] = over?.half ?? [34, 34]
    for (let i = this.some((over ? 44 : 26) * env, dt); i > 0; i--) this.mote('smoke', now, p1.set(p.x + (Math.random() - 0.5) * 2 * hx, 16, p.z + (Math.random() - 0.5) * 2 * hz), V((Math.random() - 0.5) * 40, 26 + Math.random() * 30, (Math.random() - 0.5) * 40), { life: 900, size: 32 + Math.random() * 18, colour: murk, much: 0.8, drag: 0.9 })
    const lead = carried.find((c) => c.t < 1)
    for (const c of carried) {
      const held = smooth(c.t / 0.1) * (1 - smooth((c.t - 0.82) / 0.18))
      for (let i = this.some(58 * held, dt); i > 0; i--) this.mote('smoke', now, p1.copy(c.p).add(V((Math.random() - 0.5) * 50, 4, (Math.random() - 0.5) * 50)), V((Math.random() - 0.5) * 30, 12, (Math.random() - 0.5) * 30), { life: 620, size: 24, colour: murk, much: 0.75, grow: 1.9 })
    }
    if (over) return
    // The hand: over the card before it goes, closing on it, and with it all the way; then gone into smoke.
    const from = carried[0] ? null : p2.copy(look.verb === 'give' ? e.source : (e.ends[0]?.p ?? e.source))
    const t = lead ? lead.t : s < look.first ? 0 : 1
    const k = env * (1 - smooth((t - 0.8) / 0.2)) * (lead || s < look.first + 40 ? 1 : 0)
    if (k <= 0.02) return
    const at = lead ? a1.copy(lead.p) : a1.copy(from!).setY(10)
    const way = p3.copy(e.ends[0]?.p ?? e.centre).sub(e.source).setY(0)
    const turn = new THREE.Quaternion().setFromAxisAngle(UP, Math.atan2(-way.x, -way.z))
    this.hand(at.add(V(0, 30 + 70 * (1 - rise), 0)), turn, 1.15 * k, smooth((s - look.from) / (look.first - look.from + 160)))
    this.lit(a2.copy(at).add(V(0, 70, 0)), 0.7 * k, e.ink, 110)
  }

  /** A dark hand, palm down at p, its fingers along -z turned by q, `size` grown and `shut` closed. */
  private hand(p: THREE.Vector3, q: THREE.Quaternion, size: number, shut: number) {
    const bone = (a: THREE.Vector3, b: THREE.Vector3, r: number) => {
      const d = b.clone().sub(a)
      const l = d.length()
      const turn = q.clone().multiply(new THREE.Quaternion().setFromUnitVectors(UP, d.multiplyScalar(1 / l)))
      this.limb.put(a.clone().multiplyScalar(size).applyQuaternion(q).add(p), turn, r * size, l * size, r * size, MURK)
    }
    for (let f = 0; f < 5; f++) {
      const thumb = f === 4
      const x = thumb ? 26 : (f - 1.5) * 13
      const wide = thumb ? 0.9 : (f - 1.5) * 0.14
      let a = thumb ? V(16, 0, 18) : V(x * 0.9, 2, -8)
      if (!thumb) bone(V(x * 0.35, 4, 30), a, 8.5)
      // Each joint bent a little more than the last.
      let bend = -0.15 + 0.45 * shut
      for (let j = 0; j < 3; j++) {
        const l = (thumb ? 19 : 22) * (1 - j * 0.17)
        const b = a.clone().add(V(Math.sin(wide) * l * Math.cos(bend), -Math.sin(bend) * l, -Math.cos(wide) * l * Math.cos(bend)))
        bone(a, b, (thumb ? 6 : 5.6) - j * 1.5)
        a = b
        bend += 0.28 + 0.42 * shut
      }
    }
    // Up out of the smoke: the wrist.
    bone(V(0, 6, 34), V(0, 34, 66), 9)
  }

  private light(e: Effect, s: number, env: number, rise: number, dt: number, now: number, carried: Carried[]) {
    const { look } = e
    const bright = c1.copy(e.glow).multiplyScalar(env)
    switch (look.verb) {
      case 'guard':
      case 'cancelPlay':
      case 'reflect': {
        // A pane stands up before whom it shields, towards what comes; it flashes as that strikes it.
        const end = e.ends[0]?.p ?? e.source
        const to = p3.copy(e.look.verb === 'guard' ? e.centre : e.centre).sub(end).setY(0)
        if (to.lengthSq() < 1) to.set(0, 0, -1)
        to.normalize()
        const size = look.verb === 'guard' ? 42 : 86
        const strike = look.first
        const flash = s > strike ? Math.exp(-(s - strike) / 150) : 0
        const mat = this.pane.mesh.material as THREE.MeshPhysicalMaterial
        mat.metalness = look.verb === 'reflect' ? 0.95 : 0.1
        mat.opacity = look.verb === 'reflect' ? 0.85 : 0.4
        const c = end.clone().addScaledVector(to, size * 0.75).setY(size * 0.62 * rise + 2)
        // (Leaning back, its face to be seen from over the table.)
        const face = to.clone().setY(0.75).normalize()
        const q = new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), face)
        const k = size * (0.35 + 0.65 * rise) * (1 + 0.06 * flash)
        this.pane.put(c, q, k * env, k * env, 2, c0.copy(e.ink).multiplyScalar(0.9 + 2 * flash))
        const rim = c2.copy(e.lines).multiplyScalar(env * (0.7 + 2 * flash))
        for (let i = 0; i < 6; i++) {
          const corner = (n: number) => V(Math.sin((n / 6) * 6.283) * k, -Math.cos((n / 6) * 6.283) * k, 0).applyQuaternion(q).add(c)
          this.line(corner(i), corner(i + 1), 1.7, rim)
          // The strike's ripple through it.
          if (flash > 0.04) {
            const w = 1 - flash
            const mid = (n: number) => corner(n).lerp(c, 1 - w)
            this.line(mid(i), mid(i + 1), 1.2 * flash, rim)
          }
        }
        if (s >= strike && !e.due) {
          e.due = now
          this.sparks(c, now, e.lines, 34, 340)
        }
        this.lit(a1.copy(c).addScaledVector(to, 40), (0.9 + 4.5 * flash) * env, e.ink, 120)
        return
      }
      case 'removeTraps': {
        // An eye over the table, its rays on each whose traps it turns up, one after another.
        const eye = p2.copy(e.centre).setY(190).clone()
        const open = rise
        const i = Math.max(0, e.ends.findIndex((x) => s < x.at + 520))
        const now1 = e.ends[i]?.p ?? e.centre
        const was = e.ends[i - 1]?.p ?? e.source
        const to = was.clone().lerp(now1, smooth((s - (e.ends[i - 1] ? e.ends[i - 1].at + 520 : look.from)) / 300))
        const lid = (up: number) => {
          let last: THREE.Vector3 | null = null
          for (let n = 0; n <= 18; n++) {
            const x = (n / 18) * 2 - 1
            const next = V(eye.x + x * 105, eye.y, eye.z + up * (1 - x * x) * 52 * open * env)
            if (last) this.line(last, next, 2, bright)
            last = next
          }
        }
        lid(1)
        lid(-1)
        const gaze = to.clone().sub(eye).setY(0).clampLength(0, 22)
        const iris = eye.clone().add(gaze.multiplyScalar(open))
        this.circle(iris, 26 * open * env, 26 * open * env, 1.8, bright, 28)
        this.circle(iris, 11 * open * env, 11 * open * env, 3, bright, 18)
        for (let n = 0; n < 9; n++) {
          const a = (n / 9) * 6.283 + s * 0.002
          const foot = to.clone().add(V(Math.cos(a) * 52, 2, Math.sin(a) * 52))
          this.line(iris.clone().add(V(Math.cos(a) * 11, 0, Math.sin(a) * 11)), foot, 0.8, c2.copy(e.lines).multiplyScalar(env * 0.5))
        }
        this.circle(to.clone().setY(3), 52 * env, 52 * env, 1.4, bright, 36)
        for (const end of this.landed(e, s)) this.sparks(end.p, now, e.lines, 26)
        this.lit(a1.copy(to).setY(110), 3 * env * open, e.ink, 130)
        return
      }
      case 'leeway': {
        // The play to beat cracks with light; its splinters hang over it.
        const at = (e.play ?? e.centre).clone().setY(5)
        const grow = smooth((s - look.from) / (look.first - look.from + 160))
        for (let i = 0; i < 9; i++) {
          let a = (i / 9) * 6.283 + chance(i) * 0.5
          let p = at.clone()
          for (let k = 0; k < 5; k++) {
            if (grow * 5 < k) break
            a += (chance(i * 5 + k) - 0.5) * 1.1
            const l = (10 + 16 * chance(i + k * 3)) * Math.min(1, grow * 5 - k)
            const next = p.clone().add(V(Math.cos(a) * l, 0, Math.sin(a) * l))
            this.line(p, next, 2.1 - k * 0.32, bright)
            p = next
          }
        }
        for (let i = 0; i < 20; i++) {
          const a = chance(i) * 6.28
          const r = 18 + 64 * chance(i * 3)
          p1.set(at.x + Math.cos(a) * r, 12 + (30 + 46 * chance(i * 7)) * grow + 4 * Math.sin(s * 0.004 + i), at.z + Math.sin(a) * r)
          q0.setFromAxisAngle(s1.set(chance(i), 1, chance(i * 2)).normalize(), s * 0.0018 * (chance(i * 9) - 0.5) * 4 + i)
          const k = (4 + 5 * chance(i * 5)) * grow * env
          this.ice.put(p1, q0, k * 0.8, k * 2.2, k * 0.8, WHITE)
        }
        this.lit(a1.copy(at).setY(70), (1.4 + 3 * Math.exp(-Math.max(0, s - look.first) / 160)) * env, e.ink, 110)
        return
      }
    }
    // What it carries goes along its beams, each card drawing one after it.
    const source = p2.copy(e.source).setY(16).clone()
    for (const end of e.ends) {
      const to = end.p.clone().setY(8)
      const aim = smooth((s - look.from) / (look.first - look.from + 60))
      // A sight closing on whom it reaches.
      const r = lerp(120, 44, aim)
      const sight = c2.copy(e.lines).multiplyScalar(env * 0.9)
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * 6.283 + s * 0.0016 + aim * 1.2
        this.circle(to, r, r, 1.5, sight, 9, a, 0.17)
        this.line(V(to.x + Math.cos(a) * r * 0.75, 8, to.z + Math.sin(a) * r * 0.75), V(to.x + Math.cos(a) * r * 1.2, 8, to.z + Math.sin(a) * r * 1.2), 1.5, sight)
      }
      if (look.verb !== 'swapHands') {
        const shot = (s - look.first) / 130
        if (shot > 0) {
          const left = Math.exp(-Math.max(0, shot - 1) / 1.6)
          this.line(source, source.clone().lerp(to, Math.min(1, shot)), 2.4 * left, c2.copy(e.glow).multiplyScalar(left))
          if (shot >= 1 && !e.due) {
            e.due = now
            this.sparks(to, now, e.lines, 26)
          }
        }
      }
      this.lit(a1.copy(to).setY(80), (0.9 + 3 * Math.exp(-Math.abs(s - look.first - 130) / 130)) * env, e.ink, 120)
    }
    for (const c of carried) {
      const held = smooth(c.t / 0.12) * (1 - smooth((c.t - 0.85) / 0.15))
      for (let i = this.some(110 * held, dt); i > 0; i--) {
        p1.set((Math.random() - 0.5) * 60, 0, (Math.random() - 0.5) * 84).applyQuaternion(c.q).add(c.p)
        this.mote('spark', now, p1, V((Math.random() - 0.5) * 26, (Math.random() - 0.3) * 30, (Math.random() - 0.5) * 26), { life: 620, size: 2.3, colour: e.lines, drag: 0.8 })
      }
      // Its edges alight.
      const half = [V(-32, 0.6, -45), V(32, 0.6, -45), V(32, 0.6, 45), V(-32, 0.6, 45)].map((v) => v.applyQuaternion(c.q).add(c.p))
      if (held > 0.02) for (let i = 0; i < 4; i++) this.line(half[i], half[(i + 1) % 4], 1.1 * held, c2.copy(e.lines).multiplyScalar(held))
    }
    if (look.verb === 'swapHands' && carried.length) {
      a1.set(0, 0, 0)
      for (const c of carried) a1.add(c.p)
      this.lit(a1.multiplyScalar(1 / carried.length).add(V(0, 30, 0)), 2.6 * env, e.ink, 150)
    }
  }

  private curse(e: Effect, s: number, env: number, rise: number, dt: number, now: number, carried: Carried[]) {
    const { look } = e
    const dark = c1.set(look.vfx.colour).multiplyScalar(0.3).clone()
    const beat = 0.75 + 0.25 * Math.sin(s * 0.013)
    const points = 5 + (look.vfx.power - 1)
    for (const end of e.ends.length ? e.ends : [{ p: e.source, at: look.first }]) {
      // A sigil flares under them.
      const open = smooth((s - look.from) / (look.first - look.from + 120))
      const r = (70 + 12 * look.vfx.power) * (0.4 + 0.6 * open)
      const turn = s * 0.0012
      const c = p2.copy(end.p).setY(5).clone()
      const ink = c2.copy(e.lines).multiplyScalar(env * beat)
      this.circle(c, r, r, 1.8 * env, ink, 48)
      this.circle(c, r * 0.8, r * 0.8, 1 * env, ink, 48)
      for (let i = 0; i < points; i++) {
        const at = (n: number) => V(c.x + Math.cos(turn + (n / points) * 6.283) * r * 0.8, 5, c.z + Math.sin(turn + (n / points) * 6.283) * r * 0.8)
        this.line(at(i), at(i + (points > 5 ? 3 : 2)), 1.3 * env, ink)
        this.rune(V(c.x + Math.cos((i / points) * 6.283 - turn) * r * 0.9, 5, c.z + Math.sin((i / points) * 6.283 - turn) * r * 0.9), 12, turn - (i / points) * 6.283, i + 20, 0.9 * env, ink)
      }
      for (let i = this.some(22 * env, dt); i > 0; i--) {
        const a = Math.random() * 6.28
        this.mote('smoke', now, p1.set(c.x + Math.cos(a) * r, 14, c.z + Math.sin(a) * r), V(0, 40 + Math.random() * 40, 0), { life: 900, size: 24, colour: dark, much: 0.6 })
        this.mote('spark', now, p1, V(0, 60 + Math.random() * 90, 0), { life: 800, size: 1.6, colour: e.lines, drag: 0.4 })
      }
      this.lit(a1.copy(c).setY(64), 1.7 * env * beat * rise, e.ink, 110)
    }
    // A chain from the sigil to each card it pulls: out to it, then in with it.
    const steel = c1.copy(e.ink).lerp(WHITE, 0.4).multiplyScalar(0.7).clone()
    const reach = (from: THREE.Vector3, to: THREE.Vector3, k: number) => {
      const way = to.clone().sub(from)
      const l = way.length() * k
      const n = Math.min(44, Math.floor(l / 15))
      const along = way.clone().normalize()
      const q = new THREE.Quaternion().setFromUnitVectors(V(1, 0, 0), along)
      for (let i = 0; i < n; i++) {
        const t = (i + 0.5) / Math.max(1, way.length() / 15)
        p1.copy(from).addScaledVector(way, t)
        p1.y += Math.sin(Math.PI * Math.min(1, t / Math.max(k, 0.01))) * 16 + Math.sin(s * 0.03 + i) * 1.5
        q0.setFromAxisAngle(s1.set(1, 0, 0), i % 2 ? Math.PI / 2 : 0)
        this.link.put(p1, q0.premultiply(q), 9.5, 6, 6, steel)
      }
    }
    e.ends.forEach((end, i) => {
      const c = p2.copy(end.p).setY(8).clone()
      const mine = carried.filter((x) => x.t < 0.97 && (e.ends.length < 2 || i === Math.min(e.ends.length - 1, carried.indexOf(x))))
      for (const x of mine) reach(c, x.p, Math.max(0.2, smooth(x.t / 0.12 + 0.5)))
      if (!mine.length && s < end.at + 60 && look.doing === 'carry') reach(c, p3.copy(look.verb === 'give' ? e.source : e.deck).setY(look.verb === 'give' ? 8 : 24), smooth((s - look.from) / (end.at - look.from + 1)))
    })
    if (e.ends.length > 1) for (let i = this.some(30 * env, dt); i > 0; i--) this.mote('smoke', now, p1.copy(e.source).add(V((Math.random() - 0.5) * 40, 20, (Math.random() - 0.5) * 40)), V((Math.random() - 0.5) * 60, 130 + Math.random() * 90, (Math.random() - 0.5) * 60), { life: 1000, size: 28, colour: c1.copy(e.ink).lerp(WHITE, 0.3).clone(), much: 0.5, rise: 30 })
  }

  private wheel(e: Effect, s: number, env: number, rise: number, dt: number, now: number, carried: Carried[]) {
    const { look } = e
    const back = look.verb === 'reverse' ? -1 : 1
    const spin = e.spin * back
    // A clock's face over the table, wheeling; at the end it folds in on itself.
    const fold = smooth((s - look.end + 260) / (FADE_MS + 200))
    const r = lerp(120 + 70 * look.vfx.power, e.ring, fold) * (0.3 + 0.7 * rise)
    const high = lerp(52, 2, fold)
    const c = p2.copy(e.centre).setY(high).clone()
    const shown = Math.min(rise, 1 - fold) * (s > look.end + FADE_MS - 120 ? (look.end + FADE_MS - s) / 120 : 1)
    const ink = c2.copy(e.lines).multiplyScalar(shown).clone()
    const turn = spin * (s - look.from) * 0.0011 * (1 + 1.6 * smooth((s - look.first) / 300))
    this.circle(c, r, r, 2.1, ink, 64)
    this.circle(c, r * 0.8, r * 0.8, 1, ink, 56)
    const n = 12
    for (let i = 0; i < n; i++) {
      const a = turn + (i / n) * 6.283
      const at = (k: number, up = 0) => V(c.x + Math.cos(a) * r * k, high + up, c.z + Math.sin(a) * r * k)
      this.rune(at(0.9), r * 0.11, -a, i * 3 + look.vfx.power, 1.1, ink)
      this.line(at(0.72), at(i % 3 ? 0.76 : 0.79), i % 3 ? 1 : 2, ink)
      // The strongest have a second ring of them, the other way round, over the first.
      if (look.vfx.power === 3) this.rune(V(c.x + Math.cos(-a * 1.3) * r * 0.58, high + 34 * (1 - fold), c.z + Math.sin(-a * 1.3) * r * 0.58), r * 0.1, a, i + 50, 1, ink)
    }
    const hands = 1 - fold
    if (hands > 0.02)
      for (const [l, w, speed] of [
        [0.66, 2, 5.2],
        [0.42, 3, 0.9],
      ]) {
        const a = -1.57 + spin * (s - look.from) * 0.001 * speed * (1 + smooth((s - look.first) / 250))
        this.line(c, V(c.x + Math.cos(a) * r * l * hands, high, c.z + Math.sin(a) * r * l * hands), w, ink)
      }
    for (let i = this.some(50 * env, dt); i > 0; i--) {
      const a = Math.random() * 6.28
      this.mote('spark', now, p1.set(c.x + Math.cos(a) * r, high, c.z + Math.sin(a) * r), V(-Math.sin(a) * spin * 190, 20, Math.cos(a) * spin * 190), { life: 620, size: 1.7, colour: e.lines, drag: 1.4 })
    }
    for (const x of carried) if (Math.random() < 0.8) this.mote('spark', now, x.p, V(0, 10, 0), { life: 520, size: 2, colour: e.lines })
    this.lit(a1.copy(c).setY(high + 90), 1.6 * env * (1 - fold * 0.7), e.ink, 150)
  }

  /** A shock wave through the baize; a bomb's with its fire as it lands. */
  private playShock(s: Shock, now: number, dt: number) {
    const t = now - s.t0
    if (t < 0) return
    if (!s.isLanded) {
      s.isLanded = true
      if (s.isBomb) this.burst(s.at, now, light('#ff9a3c', 5, 0.3), light('#ffb45c', 6), 2.4)
    }
    const r = t * WAVE_SPEED
    const high = s.k * WAVE_HIGH * Math.exp(-r / 620) * smooth(r / 40)
    const isOver = r > FELT * 2.6 || high < 0.4
    // (Two at once: the last one's.)
    if (s === this.shocks.at(-1)) {
      this.wave.visible = !isOver
      if (!isOver) shapeWave(this.wave.geometry, s.at, r, high)
    }
    if (s.isBomb) {
      this.lit(a1.copy(s.at).setY(80), 9 * Math.exp(-t / 110), FIRE, 170)
      // Lint and dust thrown up off the baize as it goes by.
      if (!isOver)
        for (let i = this.some(90, dt); i > 0; i--) {
          const a = Math.random() * 6.28
          p1.set(s.at.x + Math.cos(a) * r, 8, s.at.z + Math.sin(a) * r)
          if (Math.abs(p1.x) < FELT && Math.abs(p1.z) < FELT) this.mote('smoke', now, p1, V(Math.cos(a) * 160, 50, Math.sin(a) * 160), { life: 620, size: 17, colour: DUST, much: 0.36, drag: 3 })
        }
    }
  }

  dispose() {
    for (const p of this.pools) {
      p.mesh.geometry.dispose()
      ;(p.mesh.material as THREE.Material).dispose()
      p.mesh.dispose()
    }
    this.lamp.dispose()
    for (const w of this.whirls) w.dispose()
    for (const b of Object.values(this.books)) b.dispose()
    this.dust.dispose()
    this.book.dispose()
    this.bookOfAll.dispose()
  }
}

const EMBER = new THREE.Color('#ff2a08').multiplyScalar(1.6)
const FIRE = new THREE.Color('#ff8a3a')
const ASH = new THREE.Color('#2b2725')
const DUST = new THREE.Color('#5f7a6c')
const STONE = new THREE.Color('#3a2a22')
const MURK = new THREE.Color('#0d0a14')

// (Worked with and thrown away within one drawing.)
const p1 = V()
const p2 = V()
const p3 = V()
const a1 = V()
const b0 = V()
const b1 = V()
const b2 = V()
const b3 = V()
const a2 = V()
const s1 = V()
const c1 = new THREE.Color()
const c2 = new THREE.Color()

const ROUND = 120
const ACROSS = 18

/** The swell in the baize: a ring of it, its corners moved as it goes (shapeWave). Its nap is the baize's own, by where it is. */
function waveGeometry() {
  const n = (ROUND + 1) * (ACROSS + 1)
  const g = new THREE.BufferGeometry()
  for (const [k, size] of [['position', 3], ['normal', 3], ['uv', 2]] as const) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(n * size), size).setUsage(THREE.DynamicDrawUsage))
  const at: number[] = []
  for (let i = 0; i < ROUND; i++)
    for (let j = 0; j < ACROSS; j++) {
      const a = i * (ACROSS + 1) + j
      at.push(a, a + ACROSS + 1, a + 1, a + 1, a + ACROSS + 1, a + ACROSS + 2)
    }
  g.setIndex(at)
  return g
}

function shapeWave(g: THREE.BufferGeometry, c: THREE.Vector3, r: number, high: number) {
  const p = g.getAttribute('position')
  const n = g.getAttribute('normal')
  const uv = g.getAttribute('uv')
  const edge = FELT + 4
  for (let i = 0; i <= ROUND; i++) {
    const a = (i / ROUND) * 2 * Math.PI
    const cos = Math.cos(a)
    const sin = Math.sin(a)
    for (let j = 0; j <= ACROSS; j++) {
      const k = i * (ACROSS + 1) + j
      const off = (j / ACROSS) * 2 - 1
      const d = Math.max(0, r + off * WAVE_WIDE)
      // One swell, flat at both its edges.
      const h = high * Math.cos((off * Math.PI) / 2) ** 2
      const slope = d > 0 ? (-high * Math.PI * Math.sin(off * Math.PI)) / (2 * WAVE_WIDE) : 0
      const x = clamp(c.x + cos * d, -edge, edge)
      const z = clamp(c.z + sin * d, -edge, edge)
      p.setXYZ(k, x, 0.08 + h, z)
      const l = Math.hypot(slope, 1)
      n.setXYZ(k, (-slope * cos) / l, 1 / l, (-slope * sin) / l)
      uv.setXY(k, x, -z)
    }
  }
  p.needsUpdate = n.needsUpdate = uv.needsUpdate = true
}

